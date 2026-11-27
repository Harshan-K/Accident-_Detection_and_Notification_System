import React from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../../contexts/AppContext';
import { useAuth } from '../../contexts/AuthContext';

const TITLE_MAP = {
  '/': 'Dashboard',
  '/detection': 'Detection Control',
  '/history': 'Accident History',
  '/gallery': 'Accident Gallery',
  '/analytics': 'Analytics & Reports',
  '/map': 'Emergency & Hospital Map',
  '/queue': 'Video Processing Queue',
  '/settings': 'System Settings',
  '/about': 'About Accident Detection AI',
};

export default function Header({ toggleSidebar }) {
  const location = useLocation();
  const { theme, toggleTheme, soundEnabled, setSoundEnabled, backendOnline } = useApp();
  const { user } = useAuth();

  const title = TITLE_MAP[location.pathname] || 'Dashboard';

  return (
    <header className="bg-white/80 dark:bg-gray-800/80 backdrop-blur border-b border-gray-200 dark:border-gray-700 h-16 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <button
          onClick={toggleSidebar}
          className="md:hidden p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
          aria-label="Toggle Navigation"
        >
          <i className="fas fa-bars text-xl"></i>
        </button>
        <h2 className="text-xl font-bold text-gray-800 dark:text-white">{title}</h2>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Dark / Light theme toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300"
          title="Toggle Theme"
        >
          {theme === 'dark' ? (
            <i className="fas fa-sun text-warning"></i>
          ) : (
            <i className="fas fa-moon"></i>
          )}
        </button>

        {/* Sound toggle */}
        <button
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
          title={soundEnabled ? 'Siren Enabled (Click to mute)' : 'Siren Muted (Click to enable)'}
        >
          <i
            className={`fas ${
              soundEnabled ? 'fa-volume-up text-primary' : 'fa-volume-mute text-gray-400'
            }`}
          ></i>
        </button>

        {/* Backend online status */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-700 text-xs font-medium">
          <span
            className={`w-2 h-2 rounded-full ${
              backendOnline ? 'bg-green-500' : 'bg-red-500 animate-pulse'
            }`}
          ></span>
          <span className="text-gray-700 dark:text-gray-300">
            {backendOnline ? 'API Connected' : 'Disconnected'}
          </span>
        </div>

        {/* User Info */}
        <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-gray-200 dark:border-gray-700">
          <div className="w-8 h-8 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs uppercase">
            {user ? user.username.charAt(0) : 'G'}
          </div>
          <div className="text-xs">
            <div className="font-semibold text-gray-800 dark:text-gray-200 leading-tight">
              {user ? user.username : 'Guest'}
            </div>
            <div className="text-gray-400 capitalize text-[10px]">
              {user ? user.role : 'No role'}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
