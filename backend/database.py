import sqlite3
from config import DB_PATH

def get_db():
    conn = sqlite3.connect(DB_PATH, timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA journal_mode=WAL;')
    conn.execute('PRAGMA busy_timeout=5000;')
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()
    c.execute('''CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'viewer',
        email TEXT,
        phone TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS accidents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        frame_number INTEGER,
        timestamp TEXT,
        confidence REAL,
        vehicle_type TEXT,
        bbox TEXT,
        image_path TEXT,
        video_name TEXT
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT,
        recipient TEXT,
        message TEXT,
        status TEXT DEFAULT 'pending',
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS video_queue (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        video_path TEXT,
        source_type TEXT,
        status TEXT DEFAULT 'queued',
        priority INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS vehicle_counts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        car_count INTEGER DEFAULT 0,
        truck_count INTEGER DEFAULT 0,
        bus_count INTEGER DEFAULT 0,
        motorcycle_count INTEGER DEFAULT 0,
        timestamp TEXT DEFAULT CURRENT_TIMESTAMP
    )''')
    c.execute('''CREATE TABLE IF NOT EXISTS detection_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        video_name TEXT,
        source_type TEXT,
        total_frames INTEGER DEFAULT 0,
        processed_frames INTEGER DEFAULT 0,
        total_accidents INTEGER DEFAULT 0,
        avg_fps REAL DEFAULT 0.0,
        avg_inference_ms REAL DEFAULT 0.0,
        start_time TEXT DEFAULT CURRENT_TIMESTAMP,
        end_time TEXT
    )''')
    c.execute('INSERT OR IGNORE INTO users (username, password, role) VALUES (?, ?, ?)', ('admin', 'admin123', 'admin'))
    c.execute('INSERT OR IGNORE INTO users (username, password, role) VALUES (?, ?, ?)', ('operator', 'operator123', 'operator'))
    c.execute('INSERT OR IGNORE INTO users (username, password, role) VALUES (?, ?, ?)', ('viewer', 'viewer123', 'viewer'))
    conn.commit()
    conn.close()
