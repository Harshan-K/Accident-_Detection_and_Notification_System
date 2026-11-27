# Accident Detection AI System

A comprehensive AI-powered accident detection system for real-time vehicle accident detection using deep learning models. The system processes video feeds from multiple sources, detects accidents, and triggers multi-channel emergency notifications.

---

## 🚀 Features

- **Real-time Accident Detection**: Uses YOLOv8 for vehicle detection and Roboflow for crash detection
- **Multi-Source Video Processing**: Support for video files, RTSP streams, webcams, IP cameras, and YouTube links
- **Vehicle Tracking**: Advanced vehicle tracking with classification (car, truck, bus, motorcycle)
- **Multi-Channel Notifications**: Emergency alerts via Telegram, Email, SMS, and WhatsApp
- **Modern React Dashboard**: React 18 + Vite frontend with TailwindCSS, dark/light modes, live video streaming, and responsive design
- **Role-Based Access Control**: Secure authentication with `admin`, `operator`, and `viewer` roles
- **Analytics & Reporting**: Detailed charts, KPI metrics, and automated PDF export reports
- **Interactive Map**: Geofenced camera locations and hospital routing
- **Background Queue Processing**: Batch processing of surveillance feeds and video files

---

## 📁 Project Structure

```
accident-detection-ai/
├── backend/                        # Flask Backend API
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── auth.py                 # Authentication endpoints (/api/login, /api/logout, /api/user)
│   │   ├── detection.py            # Detection endpoints (/api/detect, /api/status, /api/frame)
│   │   ├── data.py                 # Data endpoints (accidents, analytics, queue, settings, report)
│   │   └── static.py               # Static media and frontend build serving
│   ├── app.py                      # Flask main entrypoint
│   ├── config.py                   # Configuration & environment loader
│   ├── database.py                 # SQLite database schema and helper functions
│   ├── models.py                   # User model, YOLOv8 & Roboflow model initializers
│   ├── notifiers.py                # Telegram, Email (SMTP), Twilio (SMS/WhatsApp) alerts
│   ├── detection.py                # YOLO tracking, IOU collision analysis & frame streamer
│   ├── bot.py                      # Telegram bot integration
│   ├── get_chat_id.py              # Telegram chat ID utility
│   ├── accident_detection.py       # Standalone detection script
│   ├── requirements.txt            # Python dependencies
│   ├── .env                        # API keys and environment configuration
│   ├── accident_dashboard.db       # SQLite database file
│   ├── yolov8n.pt                  # YOLOv8 pre-trained model weights
│   ├── accident_frames/            # Saved collision snapshot frames
│   ├── uploads/                    # Uploaded and downloaded video files
│   └── output/                     # Processed video output files
│
├── frontend/                       # React 18 + Vite Frontend
│   ├── src/
│   │   ├── api/                    # Centralized API fetch client
│   │   ├── contexts/               # AuthContext and AppContext
│   │   ├── hooks/                  # usePolling and usePreview custom hooks
│   │   ├── components/
│   │   │   ├── Layout/             # Sidebar, Header, MainLayout
│   │   │   ├── LoginOverlay.jsx    # Authentication modal
│   │   │   └── Lightbox.jsx        # Fullscreen frame preview modal
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx       # Real-time metrics, tracker counts, timeline
│   │   │   ├── Detection.jsx       # Stream source picker & live video preview
│   │   │   ├── History.jsx         # Accident log table, search & PDF export
│   │   │   ├── Gallery.jsx         # Categorized snapshot gallery
│   │   │   ├── Analytics.jsx       # 4 Chart.js visualization panels
│   │   │   ├── MapView.jsx         # Leaflet interactive geofencing map
│   │   │   ├── Queue.jsx           # Background video queue manager
│   │   │   ├── Settings.jsx        # AI thresholds & notification test tools
│   │   │   └── About.jsx           # System specifications & role matrix
│   │   ├── App.jsx                 # Route configurations
│   │   ├── main.jsx                # React root bootstrap
│   │   └── index.css               # TailwindCSS & custom animation tokens
│   ├── package.json
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── vite.config.js              # Dev server with proxy to backend port 5000
│
├── README.md
└── .gitignore
```

---

## 🛠️ Prerequisites

- **Python**: 3.10+ (tested with Python 3.12)
- **Node.js**: ≥ 18.0.0 (tested with Node.js v22)
- **npm**: ≥ 9.0.0

---

## ⚡ Quick Start

### 1. Setup & Run Backend

```bash
cd backend

# (Optional) Create and activate a virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
# source venv/bin/activate

# Install backend dependencies
pip install -r requirements.txt

# Start the Flask API server
python app.py
```
> The backend will start on **`http://localhost:5000`**.

### 2. Setup & Run Frontend

In a separate terminal:

```bash
cd frontend

# Install Node dependencies
npm install

# Start Vite development server
npm run dev
```
> Open your browser at **`http://localhost:5173`**.

---

## 🔑 Default Login Credentials

| Role | Username | Password | Permissions |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | Full access (Start/Stop detection, manage settings, delete records) |
| **Operator** | `operator` | `operator123` | Operational access (Start/Stop detection, manage settings, view logs) |
| **Viewer** | `viewer` | `viewer123` | Read-only access (View dashboard, history, gallery, analytics) |

---

## ⚙️ Configuration (`backend/.env`)

Create or update `backend/.env`:

```env
# Flask
SECRET_KEY=your-random-secret-key
PORT=5000

# Telegram Alerts
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_CHAT_ID=your_telegram_chat_id

# Roboflow AI Crash Detection
ROBOFLOW_API_KEY=your_roboflow_api_key
ROBOFLOW_WORKSPACE=your_workspace_name
ROBOFLOW_PROJECT=your_project_name
ROBOFLOW_VERSION=1

# Detection Parameters
CONFIDENCE=0.5
PROCESS_EVERY_N_FRAMES=2
NOTIFICATION_COOLDOWN=60
```

---

## 📡 API Endpoints

### Authentication
- `POST /api/login` - Authenticate user session
- `POST /api/logout` - Invalidate current session
- `GET /api/user` - Retrieve active session user and role

### Detection & Streaming
- `GET /api/status` - Real-time pipeline status (FPS, progress, frame counts)
- `GET /api/frame` - Stream latest processed base64 JPEG frame
- `POST /api/detect` - Initiate detection from video file, YouTube URL, or RTSP stream

### Data & Management
- `GET /api/accidents` - Fetch accident records with query filters (`today`, `yesterday`, `week`, `vehicle`, `search`)
- `POST /api/accidents` - Log new accident incident
- `DELETE /api/accidents/<id>` - Delete incident record (Admin only)
- `GET /api/vehicle/counts` - Live counts of tracked vehicles by category
- `GET /api/analytics` - Aggregated accident data for analytics charts
- `GET /api/report` - Generate and download PDF incident summary report
- `GET /api/settings` / `PUT /api/settings` - Retrieve and update system configuration
- `POST /api/notifications/test` - Trigger test alerts on selected communication channels
- `GET /api/video/queue` / `POST /api/video/queue` / `DELETE /api/video/queue/<id>` - Video batch queue operations

---

## 🚀 Production Build

To build the frontend and serve it directly through the Flask backend:

```bash
# 1. Build the React production bundle
cd frontend
npm run build

# 2. Run the backend (it automatically serves frontend/dist/)
cd ../backend
python app.py
```
> Access the complete application at `http://localhost:5000`.

---

## 📄 License

MIT License. Designed for smart cities, emergency services, and highway traffic management systems.
