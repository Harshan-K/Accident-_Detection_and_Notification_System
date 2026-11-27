import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

const NAV_ITEMS = [
  { path: '/', label: 'Dashboard', icon: 'fa-chart-line' },
  { path: '/detection', label: 'Detection', icon: 'fa-video' },
  { path: '/surveillance', label: 'Live Monitor', icon: 'fa-expand' },
  { path: '/history', label: 'History', icon: 'fa-history' },
  { path: '/gallery', label: 'Gallery', icon: 'fa-images' },
  { path: '/analytics', label: 'Analytics', icon: 'fa-chart-bar' },
  { path: '/map', label: 'Map', icon: 'fa-map-marker-alt' },
  { path: '/visualization', label: '3D Visualization', icon: 'fa-cube' },
  { path: '/queue', label: 'Queue', icon: 'fa-list-ol' },
  { path: '/settings', label: 'Settings', icon: 'fa-cog' },
  { path: '/about', label: 'About', icon: 'fa-info-circle' },
];

export default function Sidebar({ isOpen, setIsOpen }) {
  const { logout, user } = useAuth();

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-20 md:hidden backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        />
      )}

      <nav
        id="sidebar"
        className={`bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 w-64 flex-shrink-0 flex flex-col transition-transform duration-300 z-30 fixed md:sticky inset-y-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
          <h1 className="text-xl font-bold text-primary flex items-center gap-2">
            <i className="fas fa-car-crash"></i> Accident.AI
          </h1>
          <button
            className="md:hidden text-gray-400 hover:text-gray-600 dark:hover:text-white"
            onClick={() => setIsOpen(false)}
          >
            <i className="fas fa-times"></i>
          </button>
        </div>

        <ul className="p-3 space-y-1 flex-1 overflow-y-auto">
          {NAV_ITEMS.map(item => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                end={item.path === '/'}
                onClick={() => setIsOpen(false)}
                className={({ isActive }) =>
                  `nav-link flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'active text-primary bg-primary-50 dark:bg-primary/10'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                  }`
                }
              >
                <i className={`fas ${item.icon} w-5`}></i>
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* User Info & Logout */}
        <div className="p-3 border-t border-gray-200 dark:border-gray-700">
          {user && (
            <div className="px-3 py-2 mb-2 bg-gray-50 dark:bg-gray-750 rounded-lg text-xs">
              <div className="font-semibold text-gray-800 dark:text-gray-200">{user.username}</div>
              <div className="text-gray-500 dark:text-gray-400 capitalize">Role: {user.role}</div>
            </div>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-danger hover:bg-red-50 dark:hover:bg-red-900/30 text-sm font-medium transition-colors"
          >
            <i className="fas fa-sign-out-alt w-5"></i>
            Logout
          </button>
        </div>
      </nav>
    </>
  );
}
