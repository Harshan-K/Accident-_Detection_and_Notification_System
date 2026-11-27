import os
import torch
from flask_login import UserMixin
from ultralytics import YOLO
from roboflow import Roboflow
from database import get_db
from config import (
    MODEL_PATH,
    ROBOFLOW_API_KEY,
    ROBOFLOW_WORKSPACE,
    ROBOFLOW_PROJECT,
    ROBOFLOW_VERSION
)

try:
    torch.set_num_threads(min(8, os.cpu_count() or 4))
except Exception:
    pass

class User(UserMixin):
    def __init__(self, id_, username, role, email=None, phone=None):
        self.id = id_
        self.username = username
        self.role = role
        self.email = email or ''
        self.phone = phone or ''

def load_user(user_id):
    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT * FROM users WHERE id = ?', (user_id,))
    row = c.fetchone()
    conn.close()
    if row:
        return User(row['id'], row['username'], row['role'], row['email'], row['phone'])
    return None

yolo_model = None
crash_model = None

def init_models():
    global yolo_model, crash_model
    onnx_path = os.path.splitext(MODEL_PATH)[0] + '.onnx'
    if os.path.exists(onnx_path):
        print(f"[INFO] Loading optimized ONNX YOLO model from {onnx_path}...")
        try:
            yolo_model = YOLO(onnx_path, task='detect')
            yolo_model.overrides['verbose'] = False
            print("[INFO] ONNX YOLO model loaded successfully!")
        except Exception as e:
            print(f"[WARNING] Failed to load ONNX model ({e}), falling back to PyTorch...")
            yolo_model = None

    if yolo_model is None:
        if os.path.exists(MODEL_PATH):
            print(f"[INFO] Loading PyTorch YOLO model from {MODEL_PATH}...")
            try:
                yolo_model = YOLO(MODEL_PATH, verbose=False)
                yolo_model.overrides['verbose'] = False
                print("[INFO] PyTorch YOLO model loaded successfully!")
            except Exception as e:
                print(f"[ERROR] Failed to load YOLO model: {e}")
        else:
            print(f"[WARNING] YOLO model not found at {MODEL_PATH}")

    if ROBOFLOW_API_KEY and ROBOFLOW_WORKSPACE and ROBOFLOW_PROJECT:
        try:
            rf = Roboflow(api_key=ROBOFLOW_API_KEY)
            project = rf.workspace(ROBOFLOW_WORKSPACE).project(ROBOFLOW_PROJECT)
            crash_model = project.version(ROBOFLOW_VERSION).model
            print("[INFO] Roboflow crash detection model loaded successfully!")
        except Exception as e:
            print(f"[WARNING] Failed to load Roboflow model: {e}")
    else:
        print("[INFO] Roboflow credentials not fully set; running in fallback mode.")

    return yolo_model, crash_model

# Initialize models on module import
init_models()
