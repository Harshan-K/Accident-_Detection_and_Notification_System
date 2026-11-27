import os
import warnings
from dotenv import load_dotenv
from flask import Flask
from flask_cors import CORS
from flask_login import LoginManager

warnings.filterwarnings('ignore')
load_dotenv()

from database import init_db
from models import load_user
from detection import start_queue_processor
from routes.auth import auth_bp
from routes.detection import detection_bp
from routes.data import data_bp
from routes.static import static_bp

# ---------------- FLASK APP INITIALIZATION ----------------
app = Flask(__name__)
app.secret_key = os.getenv('SECRET_KEY', os.urandom(24).hex())

# Allow cross-origin requests from Vite dev server with credentials (cookies)
CORS(app, supports_credentials=True, origins=[
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000"
])

# ---------------- LOGIN MANAGER ----------------
login_manager = LoginManager(app)
login_manager.user_loader(load_user)

@login_manager.unauthorized_handler
def unauthorized_callback():
    return {"status": "error", "message": "Authentication required. Please log in."}, 401

# ---------------- REGISTER BLUEPRINTS ----------------
app.register_blueprint(auth_bp)
app.register_blueprint(detection_bp)
app.register_blueprint(data_bp)
app.register_blueprint(static_bp)

if __name__ == '__main__':
    init_db()
    start_queue_processor()
    port = int(os.getenv('PORT', '5000'))
    print(f"[INFO] Starting Accident Detection AI Backend on port {port}...")
    app.run(host='0.0.0.0', port=port, debug=False, threaded=True)
