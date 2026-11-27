import os
import sqlite3
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# ---------------- DIRECTORIES & PATHS ----------------
VIDEO_PATH = os.path.join(BASE_DIR, "Ford Figo crashes into Tata Punch, impact flips SUV dramatically on wet slippery road#bharat #in.mp4")
if not os.path.exists(VIDEO_PATH):
    fallback_video = os.path.join(BASE_DIR, "uploads", "1788872978_video1.mp4")
    if os.path.exists(fallback_video):
        VIDEO_PATH = fallback_video
OUTPUT_DIR = os.path.join(BASE_DIR, "output")
os.makedirs(OUTPUT_DIR, exist_ok=True)

SAVE_DIR = os.path.join(BASE_DIR, "accident_frames")
os.makedirs(SAVE_DIR, exist_ok=True)

UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

DB_PATH = os.path.join(BASE_DIR, "accident_dashboard.db")
MODEL_PATH = os.path.join(BASE_DIR, "yolov8n.pt")

DISPLAY_VIDEO = False
SAVE_OUTPUT_VIDEO = True

def get_setting(key, default=None):
    try:
        if os.path.exists(DB_PATH):
            conn = sqlite3.connect(DB_PATH)
            conn.row_factory = sqlite3.Row
            c = conn.cursor()
            c.execute('SELECT value FROM settings WHERE key = ?', (key,))
            row = c.fetchone()
            conn.close()
            if row and row['value'] is not None:
                return row['value']
    except Exception:
        pass

    env_mappings = {
        'roboflow_api_key': 'ROBOFLOW_API_KEY',
        'roboflow_workspace': 'ROBOFLOW_WORKSPACE',
        'roboflow_project': 'ROBOFLOW_PROJECT',
        'confidence_threshold': 'CONFIDENCE',
        'notification_cooldown': 'NOTIFICATION_COOLDOWN',
        'process_every_n_frames': 'PROCESS_EVERY_N_FRAMES',
        'crash_confidence_threshold': 'CRASH_CONFIDENCE_THRESHOLD',
        'iou_match_threshold': 'IOU_MATCH_THRESHOLD',
        'max_lost_frames': 'MAX_LOST_FRAMES',
        'detection_speed': 'DETECTION_SPEED',
    }
    env_key = env_mappings.get(key, key.upper())
    env_value = os.getenv(env_key, default)
    if env_value is not None:
        return str(env_value)
    return default

NOTIFICATION_COOLDOWN = int(get_setting('notification_cooldown', 60))

# ---------------- ROBOFLOW CONFIGURATION ----------------
ROBOFLOW_API_KEY = get_setting('roboflow_api_key', '')
ROBOFLOW_WORKSPACE = get_setting('roboflow_workspace', '')
ROBOFLOW_PROJECT = get_setting('roboflow_project', '')
ROBOFLOW_VERSION = int(get_setting('roboflow_version', 1))

# ---------------- DETECTION PARAMETERS ----------------
CONFIDENCE = float(get_setting('confidence_threshold', 0.5))
PROCESS_EVERY_N_FRAMES = int(get_setting('process_every_n_frames', 2))
CRASH_CONFIDENCE_THRESHOLD = float(get_setting('crash_confidence_threshold', 0.5))
IOU_MATCH_THRESHOLD = float(get_setting('iou_match_threshold', 0.3))
MAX_LOST_FRAMES = int(get_setting('max_lost_frames', 5))
DETECTION_SPEED = get_setting('detection_speed', 'normal')
