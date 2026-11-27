from flask import Blueprint, jsonify, request
from flask_login import login_user, logout_user, login_required, current_user
from database import get_db
from models import User

auth_bp = Blueprint('auth', __name__)

@auth_bp.route('/api/login', methods=['POST'])
def api_login():
    data = request.get_json(silent=True) or {}
    username = data.get('username')
    password = data.get('password')
    if not username or not password:
        return jsonify({'status': 'error', 'message': 'Username and password required'}), 400

    conn = get_db()
    c = conn.cursor()
    c.execute('SELECT * FROM users WHERE username = ? AND password = ?', (username, password))
    row = c.fetchone()
    conn.close()
    if row:
        user = User(row['id'], row['username'], row['role'], row['email'], row['phone'])
        login_user(user)
        return jsonify({'status': 'success', 'username': user.username, 'role': user.role})
    return jsonify({'status': 'error', 'message': 'Invalid credentials'}), 401

@auth_bp.route('/api/logout', methods=['POST'])
@login_required
def api_logout():
    logout_user()
    return jsonify({'status': 'logged_out'})

@auth_bp.route('/api/user', methods=['GET'])
@login_required
def api_current_user():
    return jsonify({'username': current_user.username, 'role': current_user.role})
