import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';

export default function LoginOverlay() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username || !password) {
      setError('Please enter username and password');
      return;
    }
    setError('');
    setSubmitting(true);
    const result = await login(username, password);
    setSubmitting(false);
    if (!result.success) {
      setError(result.message || 'Invalid credentials');
    }
  };

  const handleDemoFill = (u, p) => {
    setUsername(u);
    setPassword(p);
  };

  return (
    <div
      id="login-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
    >
      <div className="bg-white dark:bg-gray-800 p-6 sm:p-8 rounded-2xl shadow-2xl w-full max-w-md border border-gray-200 dark:border-gray-700">
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-3 text-primary text-3xl">
            <i className="fas fa-shield-alt"></i>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard Login</h2>
          <p className="text-gray-500 dark:text-gray-400 text-sm mt-1">
            Enter your credentials to access the AI Accident Detection system
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary outline-none transition"
              placeholder="e.g. admin"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary outline-none transition"
              placeholder="••••••••"
              required
            />
          </div>

          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-900/30 text-danger text-sm rounded-lg flex items-center gap-2">
              <i className="fas fa-exclamation-circle"></i>
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-primary hover:bg-primary-600 text-white font-semibold py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-50"
          >
            {submitting ? (
              <>
                <i className="fas fa-spinner animate-spin"></i>
                Authenticating...
              </>
            ) : (
              <>
                <i className="fas fa-sign-in-alt"></i>
                Login
              </>
            )}
          </button>
        </form>

        <div className="mt-6 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">
          <p className="font-semibold text-gray-700 dark:text-gray-300 mb-1.5 flex items-center gap-1.5">
            <i className="fas fa-key text-primary"></i> Quick Demo Access:
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleDemoFill('admin', 'admin123')}
              className="px-2.5 py-1 bg-white dark:bg-gray-600 rounded hover:bg-primary-50 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-500 transition text-[11px]"
            >
              admin
            </button>
            <button
              type="button"
              onClick={() => handleDemoFill('operator', 'operator123')}
              className="px-2.5 py-1 bg-white dark:bg-gray-600 rounded hover:bg-primary-50 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-500 transition text-[11px]"
            >
              operator
            </button>
            <button
              type="button"
              onClick={() => handleDemoFill('viewer', 'viewer123')}
              className="px-2.5 py-1 bg-white dark:bg-gray-600 rounded hover:bg-primary-50 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-500 transition text-[11px]"
            >
              viewer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
