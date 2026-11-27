import io
from datetime import datetime, timedelta
from flask import Blueprint, jsonify, request, send_file
from flask_login import login_required, current_user
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors

from database import get_db
import detection
from notifiers import email_notifier, sms_notifier, whatsapp_notifier
from config import get_setting

data_bp = Blueprint('data', __name__)

@data_bp.route('/api/accidents', methods=['GET', 'POST'])
@login_required
def api_accidents():
    conn = get_db()
    c = conn.cursor()
    if request.method == 'GET':
        query = 'SELECT * FROM accidents WHERE 1=1'
        params = []

        if request.args.get('today'):
            today_str = datetime.now().strftime('%Y-%m-%d')
            query += ' AND date(timestamp) = ?'
            params.append(today_str)
        elif request.args.get('yesterday'):
            yesterday_str = (datetime.now() - timedelta(days=1)).strftime('%Y-%m-%d')
            query += ' AND date(timestamp) = ?'
            params.append(yesterday_str)
        elif request.args.get('week'):
            week_ago_str = (datetime.now() - timedelta(days=7)).strftime('%Y-%m-%d')
            query += ' AND date(timestamp) >= ?'
            params.append(week_ago_str)

        if request.args.get('vehicle'):
            vehicle = request.args.get('vehicle')
            query += ' AND vehicle_type LIKE ?'
            params.append(f"%{vehicle}%")

        if request.args.get('search'):
            search = request.args.get('search')
            query += ' AND (vehicle_type LIKE ? OR video_name LIKE ?)'
            params.extend([f"%{search}%", f"%{search}%"])

        query += ' ORDER BY timestamp DESC LIMIT 100'
        c.execute(query, params)
        accidents = [dict(row) for row in c.fetchall()]
        conn.close()
        return jsonify(accidents)

    elif request.method == 'POST':
        data = request.json or {}
        c.execute('INSERT INTO accidents (frame_number, timestamp, confidence, vehicle_type, bbox, image_path, video_name) VALUES (?, ?, ?, ?, ?, ?, ?)',
                  (data.get('frame_number'), datetime.now().isoformat(),
                   data.get('confidence'), data.get('vehicle_type'),
                   data.get('bbox'), data.get('image_path'), data.get('video_name')))
        conn.commit()
        accident_id = c.lastrowid
        conn.close()
        return jsonify({'id': accident_id, 'status': 'created'}), 201

@data_bp.route('/api/accidents/<int:accident_id>', methods=['DELETE'])
@login_required
def api_accident_delete(accident_id):
    if current_user.role not in ['admin', 'operator']:
        return jsonify({'status': 'error', 'message': 'Admin or Operator access required to delete records.'}), 403

    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT image_path FROM accidents WHERE id = ?', (accident_id,))
    row = c.fetchone()
    if not row:
        conn.close()
        return jsonify({'status': 'error', 'message': f'Record #{accident_id} not found.'}), 404

    image_path = row['image_path']
    c.execute('DELETE FROM accidents WHERE id = ?', (accident_id,))
    conn.commit()
    conn.close()

    # Clean up associated keyframe image on disk if it exists
    if image_path:
        import os
        from config import SAVE_DIR
        file_name = os.path.basename(image_path)
        disk_path = os.path.join(SAVE_DIR, file_name)
        if os.path.exists(disk_path):
            try:
                os.remove(disk_path)
            except Exception as e:
                print(f"[WARNING] Failed to remove image {disk_path}: {e}")

    return jsonify({'status': 'deleted', 'id': accident_id, 'message': f'Accident record #{accident_id} deleted successfully.'})

@data_bp.route('/api/dashboard/summary')
def api_dashboard_summary():
    import os
    conn = get_db()
    c = conn.cursor()
    
    # 1. Total accidents in DB
    c.execute('SELECT COUNT(*) as count FROM accidents')
    total_accidents = c.fetchone()['count'] or 0
    
    # 2. Total unique videos processed
    c.execute('SELECT COUNT(DISTINCT video_name) as count FROM accidents')
    total_videos = c.fetchone()['count'] or 0
    
    # 3. Maximum or sum of processed frames
    c.execute('SELECT MAX(frame_number) as max_frame FROM accidents')
    max_frame = c.fetchone()['max_frame'] or 0
    
    # 4. Average confidence
    c.execute('SELECT AVG(confidence) as avg_conf FROM accidents')
    avg_conf = c.fetchone()['avg_conf'] or 0.0
    
    # 5. Last processed video name
    c.execute('SELECT video_name, timestamp FROM accidents ORDER BY timestamp DESC LIMIT 1')
    last_row = c.fetchone()
    last_video = last_row['video_name'] if last_row and last_row['video_name'] else 'Surveillance Feed'
    last_timestamp = last_row['timestamp'] if last_row else None
    
    # 6. Cumulative vehicle counts extracted from vehicle_type in accidents
    c.execute('SELECT vehicle_type FROM accidents')
    vehicle_totals = {'car': 0, 'truck': 0, 'bus': 0, 'motorcycle': 0}
    for row in c.fetchall():
        vtype = (row['vehicle_type'] or '').lower().replace('/', '-')
        parts = [p.strip() for p in vtype.split('-') if p.strip()]
        for p in parts:
            if 'car' in p: vehicle_totals['car'] += 1
            elif 'truck' in p: vehicle_totals['truck'] += 1
            elif 'bus' in p: vehicle_totals['bus'] += 1
            elif 'motorcycle' in p or 'bike' in p or 'scooter' in p: vehicle_totals['motorcycle'] += 1
    
    # 7. Recent activity timeline items
    c.execute('SELECT id, frame_number, timestamp, confidence, vehicle_type, video_name FROM accidents ORDER BY timestamp DESC LIMIT 10')
    recent_accidents = [dict(r) for r in c.fetchall()]
    
    # 8. Recent emergency notifications & dispatches
    c.execute('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 10')
    recent_notifications = [dict(r) for r in c.fetchall()]
    
    conn.close()
    
    # Check live detection state
    with detection.state_lock:
        live_state = dict(detection.state)
    with detection.frame_lock:
        live_counts = dict(detection.vehicle_counts_state)
    
    is_live = live_state.get('status') == 'processing'
    
    # Calculate activity index (0-100%)
    activity_index = min(100, max(15, int((avg_conf * 100) if total_accidents > 0 else 0)))
    
    return jsonify({
        'is_live': is_live,
        'live_state': live_state,
        'live_counts': live_counts,
        'summary': {
            'total_accidents': total_accidents,
            'total_videos': total_videos,
            'total_frames_analyzed': live_state.get('total_frames') if (live_state.get('total_frames') or 0) > 0 else (max_frame * 2 if max_frame > 0 else 0),
            'processed_frames': live_state.get('processed_frames') if (live_state.get('processed_frames') or 0) > 0 else max_frame,
            'avg_confidence': round(avg_conf, 3),
            'last_video': os.path.basename(last_video) if last_video else 'Surveillance Feed',
            'last_timestamp': last_timestamp,
            'vehicle_totals': vehicle_totals,
            'recent_accidents': recent_accidents,
            'recent_notifications': recent_notifications,
            'activity_index': activity_index
        }
    })

@data_bp.route('/api/analytics/performance')
@login_required
def api_analytics_performance():
    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT * FROM detection_runs ORDER BY start_time DESC LIMIT 20')
    runs = [dict(r) for r in c.fetchall()]
    conn.close()
    return jsonify(runs)

@data_bp.route('/api/analytics')
@login_required
def api_analytics():
    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT date(timestamp) as day, count(*) as count FROM accidents GROUP BY date(timestamp) ORDER BY day DESC LIMIT 30')
    accidents_per_day = {row['day']: row['count'] for row in c.fetchall()}
    c.execute('SELECT strftime("%H", timestamp) as hour, count(*) as count FROM accidents GROUP BY hour ORDER BY hour')
    accidents_per_hour = {row['hour']: row['count'] for row in c.fetchall()}
    c.execute('SELECT vehicle_type, count(*) as count FROM accidents GROUP BY vehicle_type')
    vehicle_type_counts = {row['vehicle_type']: row['count'] for row in c.fetchall()}
    c.execute('SELECT avg(confidence) as avg_conf FROM accidents')
    avg_confidence = c.fetchone()['avg_conf'] or 0
    conn.close()
    return jsonify({
        'accidents_per_day': accidents_per_day,
        'accidents_per_hour': accidents_per_hour,
        'vehicle_type_counts': vehicle_type_counts,
        'avg_confidence': round(avg_confidence, 2)
    })

@data_bp.route('/api/analytics/advanced')
@login_required
def api_analytics_advanced():
    import os
    from collections import defaultdict
    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT * FROM accidents ORDER BY timestamp ASC')
    rows = [dict(r) for r in c.fetchall()]
    conn.close()

    total_accidents = len(rows)
    confidences = [float(r['confidence']) for r in rows if r.get('confidence') is not None]
    avg_confidence = (sum(confidences) / len(confidences)) if confidences else 0.0

    # 1. Confidence Distribution Bins (0-0.2, 0.2-0.4, 0.4-0.6, 0.6-0.8, 0.8-1.0)
    conf_bins = {'0.0-0.2': 0, '0.2-0.4': 0, '0.4-0.6': 0, '0.6-0.8': 0, '0.8-1.0': 0}
    for conf in confidences:
        if conf < 0.2:
            conf_bins['0.0-0.2'] += 1
        elif conf < 0.4:
            conf_bins['0.2-0.4'] += 1
        elif conf < 0.6:
            conf_bins['0.4-0.6'] += 1
        elif conf < 0.8:
            conf_bins['0.6-0.8'] += 1
        else:
            conf_bins['0.8-1.0'] += 1

    # 2. Confidence Over Time
    confidence_over_time = []
    for r in rows:
        confidence_over_time.append({
            'id': r['id'],
            'timestamp': r['timestamp'],
            'confidence': round(float(r['confidence'] or 0), 3),
            'vehicle_type': r.get('vehicle_type', 'unknown')
        })

    # 3. Severity Breakdown (Low: < 0.4, Med: 0.4 - 0.7, High: >= 0.7)
    severity_breakdown = {'Low (<40%)': 0, 'Medium (40-70%)': 0, 'High (≥70%)': 0}
    for conf in confidences:
        if conf < 0.4:
            severity_breakdown['Low (<40%)'] += 1
        elif conf < 0.7:
            severity_breakdown['Medium (40-70%)'] += 1
        else:
            severity_breakdown['High (≥70%)'] += 1

    # 4. Vehicle Pair Matrix & Collision Type Counts
    pair_counts = defaultdict(int)
    individual_vehicle_counts = defaultdict(int)
    conf_by_pair = defaultdict(list)
    for r in rows:
        vtype = (r.get('vehicle_type') or 'unknown').strip()
        pair_counts[vtype] += 1
        if r.get('confidence') is not None:
            conf_by_pair[vtype].append(float(r['confidence']))

        # Parse individual vehicles
        parts = [p.strip().lower() for p in vtype.replace('/', '-').split('-') if p.strip()]
        for p in parts:
            individual_vehicle_counts[p] += 1

    avg_conf_by_type = {
        k: round(sum(v) / len(v), 3) for k, v in conf_by_pair.items() if v
    }

    # Generate pairwise matrix for standard types
    std_types = ['car', 'motorcycle', 'truck', 'bus', 'bicycle']
    matrix_grid = [[0 for _ in range(len(std_types))] for _ in range(len(std_types))]
    for vtype, count in pair_counts.items():
        parts = [p.strip().lower() for p in vtype.replace('/', '-').split('-') if p.strip()]
        if len(parts) >= 2:
            t1, t2 = parts[0], parts[1]
            if t1 in std_types and t2 in std_types:
                i1, i2 = std_types.index(t1), std_types.index(t2)
                matrix_grid[i1][i2] += count
                if i1 != i2:
                    matrix_grid[i2][i1] += count
        elif len(parts) == 1 and parts[0] in std_types:
            i1 = std_types.index(parts[0])
            matrix_grid[i1][i1] += count

    # 5. BBox Area Distribution
    bbox_bins = {'< 10k px²': 0, '10k-25k px²': 0, '25k-50k px²': 0, '50k-100k px²': 0, '> 100k px²': 0}
    bbox_details = []
    for r in rows:
        bbox_str = r.get('bbox')
        area = 0
        if bbox_str:
            try:
                coords = [float(x.strip()) for x in bbox_str.split(',') if x.strip()]
                if len(coords) >= 4:
                    w = max(0.0, coords[2] - coords[0])
                    h = max(0.0, coords[3] - coords[1])
                    area = round(w * h, 1)
            except Exception:
                area = 0
        
        if area > 0:
            bbox_details.append({'id': r['id'], 'area': area, 'confidence': round(float(r.get('confidence') or 0), 2)})
            if area < 10000:
                bbox_bins['< 10k px²'] += 1
            elif area < 25000:
                bbox_bins['10k-25k px²'] += 1
            elif area < 50000:
                bbox_bins['25k-50k px²'] += 1
            elif area < 100000:
                bbox_bins['50k-100k px²'] += 1
            else:
                bbox_bins['> 100k px²'] += 1

    # 6. Detections Per Video Source
    video_counts = defaultdict(int)
    for r in rows:
        vname = r.get('video_name') or 'Live / Webcam'
        base_name = os.path.basename(vname)
        if len(base_name) > 25:
            base_name = base_name[:22] + '...'
        video_counts[base_name] += 1

    # 7. Frame Position Distribution
    frame_bins = {'0-200': 0, '200-500': 0, '500-1000': 0, '1000-2000': 0, '2000+': 0}
    for r in rows:
        fnum = r.get('frame_number') or 0
        if fnum < 200:
            frame_bins['0-200'] += 1
        elif fnum < 500:
            frame_bins['200-500'] += 1
        elif fnum < 1000:
            frame_bins['500-1000'] += 1
        elif fnum < 2000:
            frame_bins['1000-2000'] += 1
        else:
            frame_bins['2000+'] += 1

    # 8. Hourly x Day-of-Week Heatmap (7 days x 24 hours)
    # Days: 0=Sun, 1=Mon, ..., 6=Sat
    heatmap_grid = [[0 for _ in range(24)] for _ in range(7)]
    for r in rows:
        ts_str = r.get('timestamp')
        if ts_str:
            try:
                dt = datetime.fromisoformat(ts_str.replace('Z', ''))
                dow = int(dt.strftime('%w'))  # 0=Sunday
                hr = dt.hour
                heatmap_grid[dow][hr] += 1
            except Exception:
                pass

    # 9. Cumulative Detections Timeline
    cumulative_detections = []
    running_total = 0
    for r in rows:
        running_total += 1
        cumulative_detections.append({
            'timestamp': r['timestamp'],
            'count': running_total,
            'confidence': round(float(r.get('confidence') or 0), 2)
        })

    # 10. Inter-Accident Intervals (in minutes/seconds)
    inter_accident_intervals = []
    prev_dt = None
    for r in rows:
        ts_str = r.get('timestamp')
        if ts_str:
            try:
                dt = datetime.fromisoformat(ts_str.replace('Z', ''))
                if prev_dt is not None:
                    delta_sec = max(0, (dt - prev_dt).total_seconds())
                    inter_accident_intervals.append({
                        'id': r['id'],
                        'delta_minutes': round(delta_sec / 60.0, 2),
                        'timestamp': r['timestamp']
                    })
                prev_dt = dt
            except Exception:
                pass

    # 11. Model Configuration & Parameters
    from config import (
        CONFIDENCE, IOU_MATCH_THRESHOLD, CRASH_CONFIDENCE_THRESHOLD,
        PROCESS_EVERY_N_FRAMES, MAX_LOST_FRAMES, DETECTION_SPEED
    )
    model_config = {
        'yolo_confidence': float(get_setting('confidence_threshold', CONFIDENCE)),
        'crash_confidence_threshold': float(get_setting('crash_confidence_threshold', CRASH_CONFIDENCE_THRESHOLD)),
        'iou_match_threshold': float(get_setting('iou_match_threshold', IOU_MATCH_THRESHOLD)),
        'process_every_n_frames': int(get_setting('process_every_n_frames', PROCESS_EVERY_N_FRAMES)),
        'max_lost_frames': int(get_setting('max_lost_frames', MAX_LOST_FRAMES)),
        'detection_speed': get_setting('detection_speed', DETECTION_SPEED),
        'image_size': 640,
        'temporal_confirmation_frames': 2,
        'model_architecture': 'YOLOv8n + Spatial IoU Tracking'
    }

    # Summary KPIs
    most_common_type = max(pair_counts.items(), key=lambda x: x[1])[0] if pair_counts else 'None'
    high_sev_count = severity_breakdown['High (≥70%)']

    return jsonify({
        'kpis': {
            'total_accidents': total_accidents,
            'avg_confidence': round(avg_confidence, 3),
            'total_videos': len(video_counts),
            'most_common_type': most_common_type,
            'high_severity_count': high_sev_count,
            'active_model_params': len(model_config)
        },
        'confidence_distribution': conf_bins,
        'confidence_over_time': confidence_over_time,
        'severity_breakdown': severity_breakdown,
        'vehicle_pair_matrix': {
            'labels': std_types,
            'matrix': matrix_grid,
            'pairs': dict(pair_counts)
        },
        'bbox_area_distribution': {
            'bins': bbox_bins,
            'samples': bbox_details[:30]
        },
        'detections_per_video': dict(video_counts),
        'frame_position_analysis': frame_bins,
        'hourly_heatmap': heatmap_grid,
        'collision_type_counts': dict(individual_vehicle_counts),
        'avg_confidence_by_type': avg_conf_by_type,
        'cumulative_detections': cumulative_detections,
        'inter_accident_intervals': inter_accident_intervals,
        'model_config': model_config
    })


@data_bp.route('/api/settings', methods=['GET', 'PUT'])
@login_required
def api_settings():
    if current_user.role not in ('admin', 'operator'):
        return jsonify({'status': 'error', 'message': 'Access denied'}), 403
    conn = get_db()
    if request.method == 'GET':
        c = conn.cursor()
        c.execute('SELECT * FROM settings')
        settings = {row['key']: row['value'] for row in c.fetchall()}
        conn.close()
        return jsonify(settings)
    elif request.method == 'PUT':
        data = request.json or {}
        c = conn.cursor()
        for key, value in data.items():
            c.execute('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', (key, str(value)))
        conn.commit()
        conn.close()
        return jsonify({'status': 'updated'})

@data_bp.route('/api/vehicle/counts')
@login_required
def api_vehicle_counts():
    with detection.state_lock:
        return jsonify(detection.vehicle_counts_state)

@data_bp.route('/api/report', methods=['GET'])
@login_required
def api_report():
    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT * FROM accidents ORDER BY timestamp DESC LIMIT 50')
    accidents = [dict(row) for row in c.fetchall()]
    c.execute('SELECT avg(confidence) as avg_conf FROM accidents')
    avg_conf = c.fetchone()['avg_conf'] or 0
    c.execute('SELECT count(*) as total FROM accidents')
    total = c.fetchone()['total'] or 0
    conn.close()

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    styles = getSampleStyleSheet()
    elements = []
    elements.append(Paragraph("AI Accident Detection Report", styles['Title']))
    elements.append(Spacer(1, 12))
    elements.append(Paragraph(f"Generated: {datetime.now().isoformat()}", styles['Normal']))
    elements.append(Spacer(1, 12))
    elements.append(Paragraph(f"Total Accidents: {total}", styles['Heading2']))
    elements.append(Paragraph(f"Average Confidence: {avg_conf:.2f}", styles['Normal']))
    elements.append(Spacer(1, 12))
    if accidents:
        data = [['Frame', 'Timestamp', 'Type', 'Confidence']]
        for acc in accidents[:20]:
            data.append([str(acc.get('frame_number', '')), str(acc.get('timestamp', '')), str(acc.get('vehicle_type', '')), str(acc.get('confidence', ''))])
        table = Table(data)
        table.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
            ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 12),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
            ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
            ('GRID', (0, 0), (-1, -1), 1, colors.black)
        ]))
        elements.append(table)
    doc.build(elements)
    buffer.seek(0)
    return send_file(buffer, as_attachment=True, download_name='accident_report.pdf', mimetype='application/pdf')

@data_bp.route('/api/notifications/test', methods=['POST'])
@login_required
def api_test_notification():
    if current_user.role != 'admin':
        return jsonify({'status': 'error', 'message': 'Admin access required'}), 403
    data = request.json or {}
    results = {}
    details = {}

    # Email test
    if data.get('email'):
        to_email = data.get('email')
        email_overrides = {}
        if data.get('smtp_host'): email_overrides['host'] = data['smtp_host']
        if data.get('smtp_port'): email_overrides['port'] = data['smtp_port']
        if data.get('smtp_user'): email_overrides['user'] = data['smtp_user']
        if data.get('smtp_password'): email_overrides['password'] = data['smtp_password']
        if data.get('from_email'): email_overrides['from_email'] = data['from_email']
        
        ok, msg = email_notifier.send_alert(
            to_email,
            '🚨 Test Alert - AI Accident Detection System',
            'This is a test notification from the AI Accident Detection System. Your SMTP email configuration is active and working properly.',
            **email_overrides
        )
        results['email'] = 'sent' if ok else 'failed'
        details['email'] = msg

    # SMS test
    if data.get('sms'):
        to_phone = data.get('recipient_phone') or data.get('sms')
        sms_overrides = {}
        if data.get('twilio_account_sid'): sms_overrides['account_sid'] = data['twilio_account_sid']
        if data.get('twilio_auth_token'): sms_overrides['auth_token'] = data['twilio_auth_token']
        if data.get('twilio_from_phone'): sms_overrides['from_phone'] = data['twilio_from_phone']

        ok, msg = sms_notifier.send_alert(
            to_phone,
            '🚨 AI Accident Detection: Test SMS alert. Emergency dispatch channel active.',
            **sms_overrides
        )
        results['sms'] = 'sent' if ok else 'failed'
        details['sms'] = msg

    # WhatsApp test
    if data.get('whatsapp'):
        to_wa = data.get('recipient_whatsapp') or data.get('recipient_phone') or data.get('whatsapp')
        wa_overrides = {}
        if data.get('twilio_account_sid'): wa_overrides['account_sid'] = data['twilio_account_sid']
        if data.get('twilio_auth_token'): wa_overrides['auth_token'] = data['twilio_auth_token']
        if data.get('twilio_from_whatsapp'): wa_overrides['from_whatsapp'] = data['twilio_from_whatsapp']

        ok, msg = whatsapp_notifier.send_alert(
            to_wa,
            '🚨 *AI Accident Detection System*\n\nTest WhatsApp alert verified. Emergency automated response channel active.',
            **wa_overrides
        )
        results['whatsapp'] = 'sent' if ok else 'failed'
        details['whatsapp'] = msg

    return jsonify({'status': 'completed', 'results': results, 'details': details})

@data_bp.route('/api/emergency/dispatch', methods=['POST'])
@login_required
def api_emergency_dispatch():
    data = request.json or {}
    location_name = data.get('location_name', 'Accident Incident Zone')
    lat = data.get('lat', 0.0)
    lng = data.get('lng', 0.0)
    service_type = data.get('service_type', 'Hospital')
    service_name = data.get('service_name', 'City Trauma Center & Emergency Hospital')
    distance_km = float(data.get('distance_km', 2.4))
    eta_mins = int(data.get('eta_mins', 6))
    phone = data.get('phone', '+91 108 / 112')

    alert_message = (
        f"🚨 EMERGENCY DISPATCH ALERT 🚨\n\n"
        f"📍 Location: {location_name}\n"
        f"🌐 GPS: {lat:.5f}, {lng:.5f}\n"
        f"🏥 Unit: {service_name} ({service_type})\n"
        f"📏 Distance: {distance_km:.2f} km (~{eta_mins} mins ETA)\n"
        f"📞 Contact: {phone}\n"
        f"⏰ Dispatched: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}\n"
        f"Status: Emergency Response Team Mobilized."
    )

    results = {}
    admin_email = get_setting('from_email', '') or get_setting('alert_email', '')
    if admin_email and email_notifier.is_configured():
        try:
            email_result, _ = email_notifier.send_alert(admin_email, f'🚨 DISPATCH: {service_name} -> {location_name}', alert_message)
            results['email'] = 'sent' if email_result else 'failed'
        except Exception:
            results['email'] = 'failed'

    recipient_phone = get_setting('alert_recipient_phone', '')
    if recipient_phone:
        if sms_notifier.is_configured():
            try:
                ok_sms, _ = sms_notifier.send_alert(recipient_phone, alert_message)
                results['sms'] = 'sent' if ok_sms else 'failed'
            except Exception:
                results['sms'] = 'failed'

        if whatsapp_notifier.is_configured():
            try:
                ok_wa, _ = whatsapp_notifier.send_alert(recipient_phone, alert_message)
                results['whatsapp'] = 'sent' if ok_wa else 'failed'
            except Exception:
                results['whatsapp'] = 'failed'

    return jsonify({
        'status': 'dispatched',
        'message': alert_message,
        'results': results,
        'dispatch_id': int(datetime.now().timestamp()),
        'dispatched_at': datetime.now().isoformat()
    })

@data_bp.route('/api/video/queue', methods=['GET', 'POST'])
@login_required
def api_video_queue():
    conn = get_db()
    c = conn.cursor()
    if request.method == 'GET':
        c.execute('SELECT * FROM video_queue ORDER BY created_at DESC')
        queue = [dict(row) for row in c.fetchall()]
        conn.close()
        return jsonify(queue)
    elif request.method == 'POST':
        data = request.json or {}
        c.execute('INSERT INTO video_queue (video_path, source_type, priority) VALUES (?, ?, ?)',
                  (data.get('video_path'), data.get('source_type'), data.get('priority', 0)))
        conn.commit()
        conn.close()
        return jsonify({'status': 'queued'}), 201

@data_bp.route('/api/video/queue/<int:queue_id>', methods=['DELETE'])
@login_required
def api_video_queue_delete(queue_id):
    conn = get_db()
    c = conn.cursor()
    c.execute('DELETE FROM video_queue WHERE id = ?', (queue_id,))
    conn.commit()
    conn.close()
    return jsonify({'status': 'deleted'})
