import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showLoginModal, setShowLoginModal] = useState(false);

  const checkAuth = async () => {
    try {
      const res = await api('/api/user');
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        setShowLoginModal(false);
      } else {
        setUser(null);
        setShowLoginModal(true);
      }
    } catch (e) {
      setUser(null);
      setShowLoginModal(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();

    const handleUnauthorized = () => {
      setUser(null);
      setShowLoginModal(true);
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const login = async (username, password) => {
    const res = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) {
      const data = await res.json();
      setUser({ username: data.username || username, role: data.role });
      setShowLoginModal(false);
      return { success: true, data };
    } else {
      const errorData = await res.json().catch(() => ({ message: 'Login failed' }));
      return { success: false, message: errorData.message || 'Invalid credentials' };
    }
  };

  const logout = async () => {
    try {
      await api('/api/logout', { method: 'POST' });
    } catch (e) {
      console.error(e);
    }
    setUser(null);
    setShowLoginModal(true);
  };

  const isAdmin = () => user?.role === 'admin';
  const isOperator = () => user?.role === 'operator' || user?.role === 'admin';
  const isViewer = () => user?.role === 'viewer';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        showLoginModal,
        setShowLoginModal,
        login,
        logout,
        checkAuth,
        isAdmin,
        isOperator,
        isViewer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
