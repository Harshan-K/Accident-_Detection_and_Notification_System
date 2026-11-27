import os
from flask import Blueprint, send_from_directory
from config import OUTPUT_DIR, SAVE_DIR, UPLOAD_DIR, BASE_DIR

static_bp = Blueprint('static_files', __name__)

FRONTEND_DIST = os.path.abspath(os.path.join(BASE_DIR, '..', 'frontend', 'dist'))

@static_bp.route('/output/<path:filename>')
def serve_output(filename):
    return send_from_directory(OUTPUT_DIR, filename)

@static_bp.route('/accident_frames/<path:filename>')
def serve_accident_frames(filename):
    return send_from_directory(SAVE_DIR, filename)

@static_bp.route('/uploads/<path:filename>')
def serve_uploads(filename):
    return send_from_directory(UPLOAD_DIR, filename)

# Serve built frontend in production
@static_bp.route('/', defaults={'path': ''})
@static_bp.route('/<path:path>')
def serve_frontend(path):
    if path.startswith('api/'):
        return {"error": "API route not found"}, 404
    if path != "" and os.path.exists(os.path.join(FRONTEND_DIST, path)):
        return send_from_directory(FRONTEND_DIST, path)
    elif os.path.exists(os.path.join(FRONTEND_DIST, 'index.html')):
        return send_from_directory(FRONTEND_DIST, 'index.html')
    else:
        return {
            "status": "online",
            "message": "Accident Detection AI Backend API is running. Start the React frontend on http://localhost:5173 for development or build it with 'npm run build'."
        }
