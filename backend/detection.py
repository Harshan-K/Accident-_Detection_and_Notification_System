import os
import time
import threading
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor
import cv2
import numpy as np
import yt_dlp

from config import (
    VIDEO_PATH,
    OUTPUT_DIR,
    SAVE_DIR,
    UPLOAD_DIR,
    SAVE_OUTPUT_VIDEO,
    CONFIDENCE,
    PROCESS_EVERY_N_FRAMES,
    CRASH_CONFIDENCE_THRESHOLD,
    IOU_MATCH_THRESHOLD,
    MAX_LOST_FRAMES,
    get_setting
)
from database import get_db
import models

# ---------------- GLOBAL STATE & THREAD POOL ----------------
state = {
    'status': 'idle',
    'progress': 0,
    'total_frames': 0,
    'processed_frames': 0,
    'total_accidents': 0,
    'current_video': None,
    'accident_frames': [],
    'output_video': None,
    'avg_fps': 0,
    'error': None,
    'start_time': None,
    'end_time': None
}
state_lock = threading.Lock()
detection_thread = None
video_queue_thread = None
vehicle_counts_state = {'car': 0, 'truck': 0, 'bus': 0, 'motorcycle': 0, 'timestamp': None}
current_frame_bytes = None
frame_lock = threading.Lock()

# Background thread pool for non-blocking I/O (Roboflow validation, DB logging, alert dispatches)
_io_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="accident_io")

# Settings Cache with 10s TTL to prevent per-frame SQLite hits
_settings_cache = {}
_settings_last_fetch = 0.0
_settings_lock = threading.Lock()

def get_cached_setting(key, default_val=None):
    """Retrieve setting from memory cache, refreshing from SQLite at most once every 10 seconds."""
    global _settings_cache, _settings_last_fetch
    now = time.time()
    with _settings_lock:
        if (now - _settings_last_fetch) > 10.0 or not _settings_cache:
            try:
                conn = get_db()
                c = conn.cursor()
                c.execute('SELECT key, value FROM settings')
                _settings_cache = {row['key']: row['value'] for row in c.fetchall()}
                conn.close()
            except Exception:
                pass
            _settings_last_fetch = now
        return _settings_cache.get(key, default_val if default_val is not None else get_setting(key))

# ---------------- TRACKER ----------------
def compute_iou(box1, box2):
    x1 = max(box1[0], box2[0])
    y1 = max(box1[1], box2[1])
    x2 = min(box1[2], box2[2])
    y2 = min(box1[3], box2[3])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    area1 = max(0, box1[2] - box1[0]) * max(0, box1[3] - box1[1])
    area2 = max(0, box2[2] - box2[0]) * max(0, box2[3] - box2[1])
    union = area1 + area2 - inter
    return inter / union if union > 0 else 0

class OptimizedVehicleTracker:
    def __init__(self):
        self.tracks = {}
        self.next_id = 0

    def _bbox_center(self, bbox):
        """Compute center point of a bounding box."""
        return ((bbox[0] + bbox[2]) / 2.0, (bbox[1] + bbox[3]) / 2.0)

    def update(self, detections):
        iou_threshold = float(get_cached_setting('iou_match_threshold', IOU_MATCH_THRESHOLD))
        max_lost = int(get_cached_setting('max_lost_frames', MAX_LOST_FRAMES))

        updated_tracks = {}
        used_track_ids = set()
        for det in detections:
            best_iou = 0
            best_track_id = None
            for tid, track in self.tracks.items():
                if tid in used_track_ids:
                    continue
                iou = compute_iou(det[:4], track["bbox"])
                if iou > best_iou:
                    best_iou = iou
                    best_track_id = tid
            if best_track_id is not None and best_iou >= iou_threshold:
                track = self.tracks[best_track_id]
                prev_center = self._bbox_center(track["bbox"])
                new_center = self._bbox_center(det[:4])
                dx = new_center[0] - prev_center[0]
                dy = new_center[1] - prev_center[1]
                velocity = (dx * dx + dy * dy) ** 0.5

                track["prev_bbox"] = track["bbox"]
                track["bbox"] = det[:4]
                track["prev_center"] = prev_center
                track["curr_center"] = new_center
                track["dx"] = dx
                track["dy"] = dy
                track["class"] = det[4]
                track["velocity"] = velocity
                track["is_moving"] = velocity > 1.5
                track["lost"] = 0
                updated_tracks[best_track_id] = track
                used_track_ids.add(best_track_id)
            else:
                center = self._bbox_center(det[:4])
                self.tracks[self.next_id] = {
                    "bbox": det[:4],
                    "prev_bbox": det[:4],
                    "prev_center": center,
                    "curr_center": center,
                    "dx": 0.0,
                    "dy": 0.0,
                    "class": det[4],
                    "velocity": 0.0,
                    "is_moving": False,
                    "lost": 0
                }
                updated_tracks[self.next_id] = self.tracks[self.next_id]
                used_track_ids.add(self.next_id)
                self.next_id += 1
        for tid in list(self.tracks.keys()):
            if tid not in used_track_ids:
                self.tracks[tid]["lost"] += 1
                if self.tracks[tid]["lost"] <= max_lost:
                    updated_tracks[tid] = self.tracks[tid]
                else:
                    del self.tracks[tid]
        return updated_tracks

# ---------------- ACCIDENT ANALYZER (ENHANCED & ASYNC-AWARE) ----------------
class OptimizedAccidentAnalyzer:
    """Enhanced accident analyzer with multi-frame temporal confirmation,
    vehicle trajectory approach angle analysis, asynchronous Roboflow validation,
    and calibrated multi-signal confidence scoring."""

    def __init__(self, crash_model=None):
        self.crash_model = crash_model
        # Temporal confirmation: require N consecutive detections before confirming
        self._pending_accidents = {}   # key: (tid1, tid2) -> consecutive_count
        self._confirmation_frames = 2
        # Roboflow async prediction cache: pair_key -> (conf, timestamp)
        self._rf_cache = {}
        self._rf_lock = threading.Lock()

    def _nms_accidents(self, accidents, iou_thresh=0.45):
        """Non-Maximum Suppression to remove duplicate overlapping accident detections."""
        if len(accidents) <= 1:
            return accidents
        accidents = sorted(accidents, key=lambda a: a['confidence'], reverse=True)
        keep = []
        for acc in accidents:
            should_keep = True
            for kept in keep:
                if compute_iou(acc['bbox'], kept['bbox']) > iou_thresh:
                    should_keep = False
                    break
            if should_keep:
                keep.append(acc)
        return keep

    def _fetch_roboflow_async(self, crop, pair_key):
        """Async worker function to validate crash crop via Roboflow API without blocking video thread."""
        try:
            if self.crash_model is None or crop is None or crop.size == 0:
                return
            pred = self.crash_model.predict(crop, confidence=10).json()
            max_c = 0.0
            for p in pred.get("predictions", []):
                if p.get("class", "").lower() in ("crash", "accident"):
                    max_c = max(max_c, float(p.get("confidence", 0.0)))
            with self._rf_lock:
                self._rf_cache[pair_key] = (max_c, time.time())
        except Exception:
            pass

    def analyze_accidents(self, frame, tracks, frame_number):
        raw_accidents = []
        seen_pairs = set()

        if len(tracks) < 2:
            self._pending_accidents.clear()
            return []

        track_items = list(tracks.items())
        for i in range(len(track_items)):
            for j in range(i + 1, len(track_items)):
                tid1, t1 = track_items[i]
                tid2, t2 = track_items[j]
                pair_key = (min(tid1, tid2), max(tid1, tid2))

                # 1. Bounding box geometric overlap & scale
                a1 = (t1["bbox"][2] - t1["bbox"][0]) * (t1["bbox"][3] - t1["bbox"][1])
                a2 = (t2["bbox"][2] - t2["bbox"][0]) * (t2["bbox"][3] - t2["bbox"][1])
                min_area = min(a1, a2)

                # Skip distant or minuscule detections that cause perspective false alarms
                if min_area < 1200:
                    continue

                x1 = max(t1["bbox"][0], t2["bbox"][0])
                y1 = max(t1["bbox"][1], t2["bbox"][1])
                x2 = min(t1["bbox"][2], t2["bbox"][2])
                y2 = min(t1["bbox"][3], t2["bbox"][3])
                inter = max(0, x2 - x1) * max(0, y2 - y1)
                
                overlap_ratio = inter / min_area if min_area > 0 else 0.0
                union = a1 + a2 - inter
                iou = inter / union if union > 0 else 0.0

                if overlap_ratio < 0.12 and iou < 0.08:
                    continue

                # 2. Dynamics & Approach Trajectory (Dot Product / Distance Delta)
                vel1 = t1.get('velocity', 0.0)
                vel2 = t2.get('velocity', 0.0)
                combined_velocity = vel1 + vel2

                c1 = t1.get("curr_center", (0, 0))
                c2 = t2.get("curr_center", (0, 0))
                p1 = t1.get("prev_center", c1)
                p2 = t2.get("prev_center", c2)

                prev_dist = ((p1[0] - p2[0])**2 + (p1[1] - p2[1])**2) ** 0.5
                curr_dist = ((c1[0] - c2[0])**2 + (c1[1] - c2[1])**2) ** 0.5
                is_closing = (curr_dist < prev_dist - 0.5)

                # 3. Refined Collision Heuristic
                is_collision = (
                    (overlap_ratio > 0.25 and combined_velocity > 2.0 and is_closing) or
                    (iou > 0.16 and combined_velocity > 1.8) or
                    (overlap_ratio > 0.45 and combined_velocity > 0.8)
                )

                if not is_collision:
                    continue

                # Interaction bounding box
                bx1 = max(0, int(min(t1["bbox"][0], t2["bbox"][0])) - 15)
                by1 = max(0, int(min(t1["bbox"][1], t2["bbox"][1])) - 15)
                bx2 = min(frame.shape[1], int(max(t1["bbox"][2], t2["bbox"][2])) + 15)
                by2 = min(frame.shape[0], int(max(t1["bbox"][3], t2["bbox"][3])) + 15)

                # 4. Asynchronous Debounced Roboflow API Integration
                crash_conf = 0.0
                should_fetch_rf = False
                with self._rf_lock:
                    cached = self._rf_cache.get(pair_key)
                    if cached:
                        val, ts = cached
                        if (time.time() - ts) < 8.0:
                            crash_conf = val
                        else:
                            del self._rf_cache[pair_key]
                    if pair_key not in self._rf_cache and self.crash_model is not None:
                        self._rf_cache[pair_key] = (0.0, time.time())
                        should_fetch_rf = True

                if should_fetch_rf:
                    crop = frame[by1:by2, bx1:bx2].copy()
                    if crop.size > 0:
                        _io_executor.submit(self._fetch_roboflow_async, crop, pair_key)

                # 5. Calibrated Multi-Signal Confidence Scoring
                kinematic_score = (overlap_ratio * 0.45) + (min(combined_velocity, 25.0) / 25.0 * 0.35) + (0.15 if is_closing else 0.0)
                if crash_conf > 0.1:
                    final_conf = (crash_conf * 0.55) + (kinematic_score * 0.45)
                else:
                    final_conf = kinematic_score

                final_conf = min(0.96, max(0.25, final_conf))

                seen_pairs.add(pair_key)
                self._pending_accidents[pair_key] = self._pending_accidents.get(pair_key, 0) + 1

                # 6. Multi-frame Temporal Confirmation Check
                if self._pending_accidents[pair_key] >= self._confirmation_frames:
                    raw_accidents.append({
                        "bbox": (bx1, by1, bx2, by2),
                        "confidence": round(float(final_conf), 4),
                        "type": f"{t1['class']}-{t2['class']}",
                        "velocity": round(float(combined_velocity), 2),
                        "severity": "high" if combined_velocity > 15 or overlap_ratio > 0.65 else "medium" if combined_velocity > 6 or overlap_ratio > 0.35 else "low"
                    })

        # Decay inactive pairs
        for pair_key in list(self._pending_accidents.keys()):
            if pair_key not in seen_pairs:
                self._pending_accidents[pair_key] = max(0, self._pending_accidents[pair_key] - 1)
                if self._pending_accidents[pair_key] == 0:
                    del self._pending_accidents[pair_key]

        return self._nms_accidents(raw_accidents)

# ---------------- VISUALIZATION ----------------
def draw_optimized_visualization(frame, tracks, accidents, frame_number):
    for track_id, track in tracks.items():
        x1, y1, x2, y2 = map(int, track['bbox'])
        color = (0, 230, 115)
        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        label = f"{track.get('class', 'veh')} #{track_id}"
        cv2.putText(frame, label, (x1, max(15, y1 - 6)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1)

    for accident in accidents:
        x1, y1, x2, y2 = map(int, accident['bbox'])
        cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 0, 255), 3)
        label = f"ACCIDENT ({accident['confidence']:.2f}) {accident.get('type', '')}"
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.5, 2)
        cv2.rectangle(frame, (x1, max(0, y1 - 24)), (x1 + tw + 8, max(20, y1)), (0, 0, 255), -1)
        cv2.putText(frame, label, (x1 + 4, max(16, y1 - 6)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 2)

    # Top telemetry HUD bar
    hud_bg = (18, 24, 38)
    cv2.rectangle(frame, (0, 0), (frame.shape[1], 32), hud_bg, -1)
    status_text = f"Frame: {frame_number} | Monitored Targets: {len(tracks)}"
    cv2.putText(frame, status_text, (12, 21),
                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (220, 220, 220), 1)

    if accidents:
        alert_text = f"CRASH DETECTED ({len(accidents)})"
        cv2.putText(frame, alert_text, (frame.shape[1] - 250, 21),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 80, 255), 2)

    return frame

def dispatch_detection_alerts(accidents, frame_number, video_name):
    """Safely dispatch alerts via configured SMS, WhatsApp, and Email without blocking."""
    try:
        from notifiers import email_notifier, sms_notifier, whatsapp_notifier
        emergency_email = get_cached_setting('emergency_email', '')
        emergency_phone = get_cached_setting('emergency_phone', '')

        acc_types = ", ".join([a.get('type', 'vehicle') for a in accidents])
        max_conf = max([a.get('confidence', 0) for a in accidents]) if accidents else 0
        subject = f"🚨 ACCIDENT DETECTED - Frame #{frame_number}"
        message = f"🚨 Accident Alert!\nSource: {video_name}\nFrame #{frame_number}\nVehicles: {acc_types}\nConfidence: {max_conf:.2f}\nTime: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"

        if emergency_email and email_notifier.is_configured():
            email_notifier.send_alert(emergency_email, subject, message)
        if emergency_phone and sms_notifier.is_configured():
            sms_notifier.send_alert(emergency_phone, message)
        if emergency_phone and whatsapp_notifier.is_configured():
            whatsapp_notifier.send_alert(emergency_phone, message)
    except Exception as e:
        print(f"[WARNING] Alert dispatch encountered non-fatal error: {e}")

def _async_log_accident_to_db(frame_number, timestamp, confidence, vehicle_type, bbox_str, image_filename, video_name):
    """Save accident entry into SQLite in a background thread."""
    try:
        conn = get_db()
        c = conn.cursor()
        c.execute('INSERT INTO accidents (frame_number, timestamp, confidence, vehicle_type, bbox, image_path, video_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
                  (frame_number, timestamp, confidence, vehicle_type, bbox_str, image_filename, video_name))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[WARNING] Async accident log failed: {e}")

def _async_log_detection_run(video_name, source_type, total_frames, processed_frames, total_accidents, avg_fps, avg_inf_ms, start_time, end_time):
    """Save run summary to detection_runs table."""
    try:
        conn = get_db()
        c = conn.cursor()
        c.execute('''INSERT INTO detection_runs (video_name, source_type, total_frames, processed_frames, total_accidents, avg_fps, avg_inference_ms, start_time, end_time)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)''',
                  (video_name, source_type, total_frames, processed_frames, total_accidents, avg_fps, avg_inf_ms, start_time, end_time))
        conn.commit()
        conn.close()
    except Exception as e:
        print(f"[WARNING] Async run log failed: {e}")

stop_requested = False

def stop_detection():
    global stop_requested
    stop_requested = True
    with state_lock:
        state['status'] = 'stopped'
    return True, "Detection stopped successfully"

# ---------------- CORE DETECTION FUNCTION ----------------
def run_detection(video_path=None, source_type='file'):
    global state, vehicle_counts_state, current_frame_bytes, stop_requested
    stop_requested = False
    if video_path is None:
        video_path = VIDEO_PATH

    # Normalize source & identify webcams / live streams
    is_webcam = False
    if source_type == 'webcam' or isinstance(video_path, int) or (isinstance(video_path, str) and video_path.strip().isdigit()):
        is_webcam = True
        cam_idx = int(video_path)
        video_path = cam_idx
        source_type = 'webcam'
        display_name = f"Webcam Device #{cam_idx}"
    elif isinstance(video_path, str) and video_path.startswith(('http://', 'https://', 'rtsp://', 'rtsps://', 'rtmp://')):
        display_name = state.get('current_video') or (video_path[:45] + '...' if len(video_path) > 45 else video_path)
    else:
        display_name = os.path.basename(str(video_path))

    start_iso = datetime.now().isoformat()
    with state_lock:
        state['status'] = 'processing'
        state['progress'] = 0
        state['total_frames'] = 0
        state['processed_frames'] = 0
        state['total_accidents'] = 0
        state['current_video'] = display_name
        state['accident_frames'] = []
        state['output_video'] = None
        state['avg_fps'] = 0
        state['error'] = None
        state['start_time'] = start_iso
        state['end_time'] = None

    if source_type == 'file' and not is_webcam and not os.path.exists(str(video_path)):
        with state_lock:
            state['status'] = 'error'
            state['error'] = f"Video file not found: {video_path}"
        return

    # Open VideoCapture with source-specific configurations
    if is_webcam:
        # DirectShow on Windows for instant connection, fallback to default
        cap = cv2.VideoCapture(video_path, cv2.CAP_DSHOW)
        if not cap.isOpened():
            cap = cv2.VideoCapture(video_path)
    elif source_type in ['rtsp', 'ip_camera']:
        os.environ["OPENCV_FFMPEG_CAPTURE_OPTIONS"] = "rtsp_transport;tcp|timeout;5000000"
        cap = cv2.VideoCapture(video_path)
    else:
        cap = cv2.VideoCapture(video_path)

    if not cap.isOpened():
        with state_lock:
            state['status'] = 'error'
            state['error'] = f"Could not connect to video source: {display_name}"
        return

    raw_total = cap.get(cv2.CAP_PROP_FRAME_COUNT)
    total_frames = int(raw_total) if raw_total and raw_total > 0 else 0
    fps = int(cap.get(cv2.CAP_PROP_FPS)) or 30
    if fps <= 0 or fps > 120:
        fps = 30
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 0
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 0
    with state_lock:
        state['total_frames'] = total_frames

    tracker = OptimizedVehicleTracker()
    analyzer = OptimizedAccidentAnalyzer(models.crash_model)
    video_writer = None
    output_path = None

    raw_process_n = int(get_cached_setting('process_every_n_frames', 2))
    process_n = max(1, min(3, raw_process_n))
    raw_conf = float(get_cached_setting('confidence_threshold', 0.28))
    conf_thresh = max(0.20, min(0.38, raw_conf))

    if SAVE_OUTPUT_VIDEO and width > 0 and height > 0:
        output_fps = max(1, int(fps / max(1, process_n)))
        fourcc = cv2.VideoWriter_fourcc(*'mp4v')
        output_path = os.path.join(OUTPUT_DIR, f"detection_output_{int(time.time())}.mp4")
        video_writer = cv2.VideoWriter(output_path, fourcc, output_fps, (width, height))
        if not video_writer.isOpened():
            print(f"[WARNING] Could not initialize VideoWriter for {output_path}")
            video_writer = None

    frame_number, processed_frames, total_accidents = 0, 0, 0
    processing_times = []
    inference_times = []
    last_saved_accidents = {}
    print(f"[INFO] Detection active for {display_name}: conf={conf_thresh:.2f}, step={process_n}, total_frames={total_frames}...")

    while True:
        if stop_requested:
            print("[INFO] Detection stopped by user request.")
            break

        start_time = time.time()
        ret, frame = cap.read()
        if not ret:
            # Handle transient frame drops on live streams or webcams
            if source_type in ['webcam', 'rtsp', 'ip_camera', 'youtube']:
                retries = 0
                while retries < 10 and not ret and not stop_requested:
                    time.sleep(0.05)
                    ret, frame = cap.read()
                    retries += 1
                if not ret:
                    print(f"[INFO] Stream '{display_name}' finished or disconnected.")
                    break
            else:
                break

        # Lazy init VideoWriter if dimensions weren't available upfront
        if video_writer is None and SAVE_OUTPUT_VIDEO:
            h_init, w_init = frame.shape[:2]
            output_fps = max(1, int(fps / max(1, process_n)))
            fourcc = cv2.VideoWriter_fourcc(*'mp4v')
            output_path = os.path.join(OUTPUT_DIR, f"detection_output_{int(time.time())}.mp4")
            video_writer = cv2.VideoWriter(output_path, fourcc, output_fps, (w_init, h_init))

        frame_number += 1
        if frame_number % process_n != 0:
            continue
        processed_frames += 1
        with state_lock:
            state['processed_frames'] = processed_frames
            if total_frames > 0:
                state['progress'] = int((frame_number / total_frames) * 100)
            else:
                state['progress'] = (processed_frames % 100) + 1

        # High-Speed 320x320 scaled tensor inference
        h, w = frame.shape[:2]
        infer_w, infer_h = 320, 320
        scale_x = w / infer_w
        scale_y = h / infer_h
        frame_resized = cv2.resize(frame, (infer_w, infer_h))

        detections = []
        vehicle_counts = {'car': 0, 'truck': 0, 'bus': 0, 'motorcycle': 0}
        try:
            if models.yolo_model is None:
                print("[ERROR] YOLO model not loaded")
                break
            inf_t0 = time.time()
            results = models.yolo_model(frame_resized, conf=conf_thresh, imgsz=320, verbose=False)[0]
            inference_times.append(time.time() - inf_t0)
            if hasattr(results, 'boxes') and len(results.boxes) > 0:
                boxes = results.boxes.xyxy.cpu().numpy()
                classes = results.boxes.cls.cpu().numpy().astype(int)
                for box, cls in zip(boxes, classes):
                    class_name = models.yolo_model.names[int(cls)]
                    if class_name in {'car', 'truck', 'bus', 'motorcycle', 'bicycle', 'person'}:
                        x1 = int(box[0] * scale_x)
                        y1 = int(box[1] * scale_y)
                        x2 = int(box[2] * scale_x)
                        y2 = int(box[3] * scale_y)
                        if (x2 - x1) * (y2 - y1) > 250:
                            detections.append((x1, y1, x2, y2, class_name))
                            if class_name in vehicle_counts:
                                vehicle_counts[class_name] = vehicle_counts.get(class_name, 0) + 1
        except Exception as e:
            print(f"[WARNING] Detection failed on frame {frame_number}: {e}")

        with state_lock:
            vehicle_counts_state['car'] = vehicle_counts.get('car', 0)
            vehicle_counts_state['truck'] = vehicle_counts.get('truck', 0)
            vehicle_counts_state['bus'] = vehicle_counts.get('bus', 0)
            vehicle_counts_state['motorcycle'] = vehicle_counts.get('motorcycle', 0)
            vehicle_counts_state['timestamp'] = datetime.now().isoformat()

        tracks = tracker.update(detections)
        accidents = analyzer.analyze_accidents(frame, tracks, frame_number)
        if accidents:
            total_accidents += len(accidents)
            # Dispatch notifications non-blocking in background pool
            _io_executor.submit(dispatch_detection_alerts, accidents, frame_number, state.get('current_video', 'Live Feed'))
            
            # Keyframe accident saving with 2.5s cooldown per event type
            curr_t = time.time()
            for idx, accident in enumerate(accidents):
                acc_type = accident.get('type', 'vehicle-crash')
                last_t = last_saved_accidents.get(acc_type, 0)
                if (curr_t - last_t) > 2.5:
                    last_saved_accidents[acc_type] = curr_t
                    x1, y1, x2, y2 = map(int, accident['bbox'])
                    try:
                        annotated_frame = frame.copy()
                        cv2.rectangle(annotated_frame, (x1, y1), (x2, y2), (0, 0, 255), 4)
                        label = f"ACCIDENT! ({accident['confidence']:.2f}) {acc_type}"
                        cv2.putText(annotated_frame, label, (x1, max(20, y1 - 15)),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 255), 2)
                        cv2.putText(annotated_frame, f"Frame: {frame_number}", (10, 30),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
                        
                        img_filename = f"accident_frame_{frame_number}_{idx}.jpg"
                        save_path = os.path.join(SAVE_DIR, img_filename)

                        with state_lock:
                            state['accident_frames'].append({
                                'path': f"/accident_frames/{img_filename}",
                                'frame': frame_number,
                                'confidence': round(float(accident['confidence']), 2),
                                'type': accident['type']
                            })

                        def _save_accident_job(path, img, fnum, ts, conf, vtype, bbox_str, ifn, vn):
                            try:
                                cv2.imwrite(path, img)
                                _async_log_accident_to_db(fnum, ts, conf, vtype, bbox_str, ifn, vn)
                            except Exception as ex:
                                print(f"[WARNING] Async accident save failed: {ex}")

                        # Async non-blocking disk and DB log
                        _io_executor.submit(
                            _save_accident_job,
                            save_path,
                            annotated_frame,
                            frame_number,
                            datetime.now().isoformat(),
                            accident['confidence'],
                            accident['type'],
                            f"{accident['bbox'][0]},{accident['bbox'][1]},{accident['bbox'][2]},{accident['bbox'][3]}",
                            img_filename,
                            state['current_video']
                        )
                    except Exception as e:
                        print(f"[WARNING] Failed to save accident frame: {e}")

        frame = draw_optimized_visualization(frame, tracks, accidents, frame_number)
        
        # Optimize stream JPEG encoding (scale preview if 1080p+)
        preview_frame = frame
        if width > 1280:
            preview_frame = cv2.resize(frame, (1280, int(height * (1280 / width))))
        _, buf = cv2.imencode('.jpg', preview_frame, [cv2.IMWRITE_JPEG_QUALITY, 55])
        with frame_lock:
            current_frame_bytes = buf.tobytes()

        if video_writer:
            video_writer.write(frame)
        elapsed = time.time() - start_time
        processing_times.append(elapsed)
        current_fps = 1.0 / max(0.001, elapsed)
        with state_lock:
            state['avg_fps'] = round(float(current_fps), 1)
            state['total_accidents'] = total_accidents

    avg_time = np.mean(processing_times) if processing_times else 0
    avg_fps = 1.0 / avg_time if avg_time > 0 else 0.0
    avg_inf_ms = round(float(np.mean(inference_times) * 1000.0), 1) if inference_times else 0.0
    end_iso = datetime.now().isoformat()

    cap.release()
    if video_writer:
        video_writer.release()
    try:
        cv2.destroyAllWindows()
    except Exception:
        pass

    with state_lock:
        if state['status'] != 'stopped':
            state['status'] = 'complete'
        state['progress'] = 100
        state['total_accidents'] = total_accidents
        state['avg_fps'] = round(float(avg_fps), 2)
        state['end_time'] = end_iso
        if video_writer:
            state['output_video'] = os.path.basename(output_path)

    # Async log detection run summary
    _io_executor.submit(
        _async_log_detection_run,
        state.get('current_video', 'Video'),
        source_type,
        total_frames,
        processed_frames,
        total_accidents,
        round(avg_fps, 2),
        avg_inf_ms,
        start_iso,
        end_iso
    )

    print("[INFO] Processing complete.")
    print(f"[STATS] Total frames processed: {processed_frames}")
    print(f"[STATS] Total accidents detected: {total_accidents}")
    print(f"[STATS] Average FPS: {avg_fps:.2f} (Inference: {avg_inf_ms} ms/frame)")

    with frame_lock:
        current_frame_bytes = None

def get_youtube_stream_info(youtube_url):
    """Extract direct streaming URL and title from YouTube video or live stream using yt-dlp."""
    try:
        ydl_opts = {
            'format': 'bestvideo[ext=mp4][height<=720]/bestvideo[height<=720]/best[height<=720]/best',
            'quiet': True,
            'no_warnings': True,
            'js_runtimes': {'node': {}}
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(youtube_url, download=False)
            stream_url = info.get('url')
            if not stream_url:
                for f in reversed(info.get('formats', [])):
                    if f.get('vcodec') != 'none' and f.get('url'):
                        stream_url = f['url']
                        break
            title = info.get('title', 'YouTube Live Feed')
            return stream_url, title, None
    except Exception as e:
        return None, None, str(e)

def download_youtube_video(url, output_path):
    """Download video from YouTube using yt-dlp (video-only format, no ffmpeg required)"""
    try:
        ydl_opts = {
            'format': 'bestvideo[ext=mp4][height<=480]/bestvideo[height<=480]/best',
            'outtmpl': output_path,
            'quiet': True,
            'no_warnings': True,
            'js_runtimes': {'node': {}}
        }
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])
        return True, None
    except Exception as e:
        return False, str(e)

def process_queue():
    global video_queue_thread
    while True:
        try:
            conn = get_db()
            c = conn.cursor()
            c.execute('SELECT * FROM video_queue WHERE status = "queued" ORDER BY priority DESC, created_at ASC LIMIT 1')
            row = c.fetchone()
            if row:
                c.execute('UPDATE video_queue SET status = "processing" WHERE id = ?', (row['id'],))
                conn.commit()
                conn.close()

                video_path = row['video_path']
                source_type = row['source_type']

                if source_type == 'youtube' or 'youtube.com' in video_path or 'youtu.be' in video_path:
                    print(f"[INFO] Downloading YouTube video: {video_path}")
                    download_path = os.path.join(UPLOAD_DIR, f"youtube_{int(time.time())}.mp4")
                    success, error = download_youtube_video(video_path, download_path)
                    if success:
                        video_path = download_path
                        source_type = 'file'
                        print(f"[INFO] YouTube video downloaded successfully")
                    else:
                        print(f"[ERROR] Failed to download YouTube video: {error}")
                        conn = get_db()
                        c = conn.cursor()
                        c.execute('UPDATE video_queue SET status = "error" WHERE id = ?', (row['id'],))
                        conn.commit()
                        conn.close()
                        time.sleep(2)
                        continue

                run_detection(video_path, source_type)

                if source_type == 'file' and video_path.startswith(os.path.join(UPLOAD_DIR, 'youtube_')):
                    try:
                        if os.path.exists(video_path):
                            os.remove(video_path)
                            print(f"[INFO] Cleaned up downloaded YouTube video")
                    except Exception as e:
                        print(f"[WARNING] Failed to clean up downloaded video: {e}")

                conn = get_db()
                c = conn.cursor()
                c.execute('UPDATE video_queue SET status = "completed" WHERE id = ?', (row['id'],))
                conn.commit()
                conn.close()
            else:
                conn.close()
        except Exception as e:
            print(f"[ERROR] Queue processing error: {e}")
        time.sleep(2)

def start_queue_processor():
    global video_queue_thread
    if video_queue_thread is None or not video_queue_thread.is_alive():
        video_queue_thread = threading.Thread(target=process_queue, daemon=True)
        video_queue_thread.start()

def start_detection_thread(video_path=None, source_type='file'):
    global detection_thread
    if detection_thread and detection_thread.is_alive():
        return False, "Detection already in progress"
    detection_thread = threading.Thread(target=run_detection, args=(video_path, source_type), daemon=True)
    detection_thread.start()
    return True, "Detection started"
