import os
import time
import base64
import cv2
import numpy as np
from flask import Blueprint, jsonify, request
from flask_login import login_required, current_user
from werkzeug.utils import secure_filename
from config import UPLOAD_DIR, CONFIDENCE, CRASH_CONFIDENCE_THRESHOLD, get_setting
import detection
import models

detection_bp = Blueprint('detection', __name__)

# Singleton tracker & analyzer for browser webcam frame-by-frame analysis
_webcam_tracker = None
_webcam_analyzer = None

def _get_webcam_pipeline():
    """Lazy-init tracker and analyzer for browser webcam analysis."""
    global _webcam_tracker, _webcam_analyzer
    if _webcam_tracker is None:
        _webcam_tracker = detection.OptimizedVehicleTracker()
    if _webcam_analyzer is None:
        _webcam_analyzer = detection.OptimizedAccidentAnalyzer(models.crash_model)
    return _webcam_tracker, _webcam_analyzer

@detection_bp.route('/api/status')
def api_status():
    with detection.state_lock:
        status_data = dict(detection.state)
    return jsonify(status_data)

@detection_bp.route('/api/frame')
def api_frame():
    with detection.frame_lock:
        if detection.current_frame_bytes is None:
            return jsonify({'frame': None})
        encoded = base64.b64encode(detection.current_frame_bytes).decode('utf-8')
    return jsonify({'frame': encoded})

@detection_bp.route('/api/detect', methods=['POST'])
@login_required
def api_detect():
    if current_user.role not in ['admin', 'operator']:
        return jsonify({'status': 'error', 'message': 'Access denied. Admin or Operator role required.'}), 403

    video_path = None
    source_type = 'file'

    if 'video' in request.files:
        file = request.files['video']
        if file.filename:
            filename = secure_filename(file.filename)
            video_path = os.path.join(UPLOAD_DIR, f"{int(time.time())}_{filename}")
            file.save(video_path)
            source_type = 'upload'
    elif request.is_json and 'source' in request.json:
        raw_source = str(request.json['source']).strip()
        if not raw_source:
            return jsonify({'status': 'error', 'message': 'No video source provided'}), 400

        # 1. Local Webcam Device Index (0, 1, 2, ...)
        if raw_source.isdigit():
            video_path = int(raw_source)
            source_type = 'webcam'
            with detection.state_lock:
                detection.state['current_video'] = f"Webcam Device #{video_path}"

        # 2. RTSP / RTSPS / RTMP Live Surveillance Feeds
        elif raw_source.startswith(('rtsp://', 'rtsps://', 'rtmp://')):
            video_path = raw_source
            source_type = 'rtsp'
            with detection.state_lock:
                detection.state['current_video'] = f"RTSP Feed ({raw_source[:35]}...)"

        # 3. YouTube Stream / Video
        elif 'youtube.com' in raw_source or 'youtu.be' in raw_source:
            print(f"[INFO] Resolving YouTube stream: {raw_source}")
            stream_url, title, err = detection.get_youtube_stream_info(raw_source)
            if stream_url:
                video_path = stream_url
                source_type = 'youtube'
                with detection.state_lock:
                    detection.state['current_video'] = title
                print(f"[INFO] YouTube stream URL resolved: {title}")
            else:
                # Fallback to local video-only download
                print(f"[WARNING] Stream URL extraction failed ({err}), falling back to background download...")
                download_path = os.path.join(UPLOAD_DIR, f"youtube_{int(time.time())}.mp4")
                success, dl_err = detection.download_youtube_video(raw_source, download_path)
                if success:
                    video_path = download_path
                    source_type = 'file'
                    with detection.state_lock:
                        detection.state['current_video'] = os.path.basename(download_path)
                else:
                    return jsonify({'status': 'error', 'message': f'Failed to connect to YouTube video: {err or dl_err}'}), 400

        # 4. HTTP / HTTPS Video Stream or Remote Accident Feed
        elif raw_source.startswith(('http://', 'https://')):
            # Test direct OpenCV connectivity
            test_cap = cv2.VideoCapture(raw_source)
            if test_cap.isOpened():
                test_cap.release()
                video_path = raw_source
                source_type = 'ip_camera'
                with detection.state_lock:
                    detection.state['current_video'] = f"IP Camera Stream ({raw_source[:35]}...)"
            else:
                test_cap.release()
                # Check if it's a downloadable video file (e.g. server blocks OpenCV user-agent)
                clean_url = raw_source.split('?')[0].lower()
                if clean_url.endswith(('.mp4', '.avi', '.mov', '.mkv', '.webm')):
                    try:
                        import requests
                        print(f"[INFO] Downloading remote video file with browser headers: {raw_source[:60]}...")
                        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
                        r = requests.get(raw_source, headers=headers, stream=True, timeout=15)
                        if r.status_code == 200:
                            download_path = os.path.join(UPLOAD_DIR, f"remote_{int(time.time())}.mp4")
                            with open(download_path, 'wb') as f:
                                for chunk in r.iter_content(chunk_size=65536):
                                    if chunk:
                                        f.write(chunk)
                            video_path = download_path
                            source_type = 'file'
                            with detection.state_lock:
                                detection.state['current_video'] = os.path.basename(download_path)
                        else:
                            return jsonify({'status': 'error', 'message': f'Remote server returned HTTP {r.status_code}'}), 400
                    except Exception as e:
                        return jsonify({'status': 'error', 'message': f'Could not open HTTP video stream: {e}'}), 400
                else:
                    return jsonify({'status': 'error', 'message': f'Could not connect to camera stream: {raw_source}'}), 400

        # 5. Local File Path
        elif os.path.exists(raw_source):
            video_path = raw_source
            source_type = 'file'
        else:
            return jsonify({
                'status': 'error',
                'message': f'Invalid source: "{raw_source}". Enter 0 for webcam, a valid RTSP stream URL, YouTube link, or HTTP camera feed.'
            }), 400

    if video_path is None:
        return jsonify({'status': 'error', 'message': 'No video source provided'}), 400

    success, message = detection.start_detection_thread(video_path, source_type)
    if success:
        return jsonify({
            'status': 'started',
            'message': message,
            'source_type': source_type,
            'current_video': detection.state.get('current_video') or str(video_path)
        })
    else:
        return jsonify({'status': 'error', 'message': message}), 400

@detection_bp.route('/api/detect/stop', methods=['POST'])
def api_detect_stop():
    success, message = detection.stop_detection()
    return jsonify({'status': 'stopped', 'message': message})


# ======================== BROWSER WEBCAM ANALYSIS ========================

@detection_bp.route('/api/detect/webcam-frame', methods=['POST'])
@login_required
def api_webcam_frame():
    """Accept a single base64-encoded JPEG frame from the browser's getUserMedia,
    run vehicle detection + crash analysis, and return results as JSON.
    This does NOT interfere with the main video detection pipeline."""
    if current_user.role not in ['admin', 'operator']:
        return jsonify({'status': 'error', 'message': 'Access denied'}), 403

    data = request.get_json(silent=True) or {}
    frame_b64 = data.get('frame')
    if not frame_b64:
        return jsonify({'status': 'error', 'message': 'No frame data provided'}), 400

    try:
        # Decode base64 JPEG to numpy array
        img_bytes = base64.b64decode(frame_b64)
        nparr = np.frombuffer(img_bytes, np.uint8)
        frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if frame is None:
            return jsonify({'status': 'error', 'message': 'Invalid image data'}), 400
    except Exception as e:
        return jsonify({'status': 'error', 'message': f'Frame decode failed: {e}'}), 400

    tracker, analyzer = _get_webcam_pipeline()
    conf_thresh = float(get_setting('confidence_threshold', CONFIDENCE))

    # --- YOLO vehicle detection ---
    detections_list = []
    vehicle_counts = {'car': 0, 'truck': 0, 'bus': 0, 'motorcycle': 0}
    try:
        if models.yolo_model is not None:
            results = models.yolo_model(frame, conf=conf_thresh, imgsz=640, verbose=False)[0]
            if hasattr(results, 'boxes') and len(results.boxes) > 0:
                boxes = results.boxes.xyxy.cpu().numpy()
                classes = results.boxes.cls.cpu().numpy().astype(int)
                for box, cls in zip(boxes, classes):
                    class_name = models.yolo_model.names[int(cls)]
                    if class_name in {'car', 'truck', 'bus', 'motorcycle', 'bicycle'}:
                        x1, y1, x2, y2 = map(int, box)
                        if (x2 - x1) * (y2 - y1) > 1000:
                            detections_list.append((x1, y1, x2, y2, class_name))
                            vehicle_counts[class_name] = vehicle_counts.get(class_name, 0) + 1
    except Exception as e:
        print(f"[WEBCAM] Detection error: {e}")

    # --- Track & Analyze ---
    tracks = tracker.update(detections_list)
    accidents = analyzer.analyze_accidents(frame, tracks, int(time.time() * 1000))

    # --- Build response ---
    vehicles = []
    for tid, t in tracks.items():
        vehicles.append({
            'id': tid,
            'bbox': list(map(int, t['bbox'])),
            'class': t['class'],
            'velocity': round(t.get('velocity', 0), 2),
            'is_moving': t.get('is_moving', False)
        })

    accident_results = []
    for acc in accidents:
        accident_results.append({
            'bbox': list(map(int, acc['bbox'])),
            'confidence': acc['confidence'],
            'type': acc['type'],
            'severity': acc.get('severity', 'unknown')
        })

    # --- Draw annotations and return annotated frame ---
    annotated = detection.draw_optimized_visualization(frame.copy(), tracks, accidents, 0)
    _, buf = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, 70])
    annotated_b64 = base64.b64encode(buf.tobytes()).decode('utf-8')

    return jsonify({
        'status': 'ok',
        'vehicles': vehicles,
        'vehicle_counts': vehicle_counts,
        'accidents': accident_results,
        'annotated_frame': annotated_b64,
        'total_vehicles': len(vehicles),
        'total_accidents': len(accident_results)
    })


@detection_bp.route('/api/detect/webcam-reset', methods=['POST'])
@login_required
def api_webcam_reset():
    """Reset the browser webcam tracker state (e.g. when user stops the camera)."""
    global _webcam_tracker, _webcam_analyzer
    _webcam_tracker = None
    _webcam_analyzer = None
    return jsonify({'status': 'ok', 'message': 'Webcam pipeline reset'})
