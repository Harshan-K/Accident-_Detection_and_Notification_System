import React from 'react';

export default function About() {
  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Hero Banner */}
      <div className="card p-8 rounded-3xl bg-gradient-to-br from-primary-900/40 via-gray-800 to-gray-900 border border-primary/20 text-white relative overflow-hidden">
        <div className="relative z-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/20 text-primary text-xs font-bold uppercase tracking-wider">
            <i className="fas fa-shield-alt"></i> Next-Gen AI Surveillance
          </div>
          <h2 className="text-3xl font-black tracking-tight">
            Accident Detection & Emergency Dispatch AI
          </h2>
          <p className="text-gray-300 text-sm max-w-2xl leading-relaxed">
            An end-to-end intelligent road safety infrastructure combining real-time YOLOv8 vehicle tracking, deep learning collision detection via Roboflow, and automated multi-channel dispatch.
          </p>
        </div>
      </div>

      {/* 3 Core Architecture Pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-500 flex items-center justify-center text-xl">
            <i className="fas fa-eye"></i>
          </div>
          <h4 className="font-bold text-gray-900 dark:text-white">YOLOv8 Computer Vision</h4>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
            Detects and tracks multiple vehicle classes (cars, trucks, buses, motorcycles) across dense traffic feeds with sub-pixel bounding box accuracy.
          </p>
        </div>

        <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-900/30 text-danger flex items-center justify-center text-xl">
            <i className="fas fa-car-crash"></i>
          </div>
          <h4 className="font-bold text-gray-900 dark:text-white">Roboflow Crash Model</h4>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
            Specialized crash classification model triggered when overlapping trajectory vectors and sudden velocity shifts are computed.
          </p>
        </div>

        <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-3">
          <div className="w-12 h-12 rounded-xl bg-green-50 dark:bg-green-900/30 text-primary flex items-center justify-center text-xl">
            <i className="fas fa-satellite"></i>
          </div>
          <h4 className="font-bold text-gray-900 dark:text-white">Multi-Channel Alerts</h4>
          <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
            Instantaneous emergency triggers via SMTP email broadcasts, Twilio SMS, and WhatsApp alerts for first responders.
          </p>
        </div>
      </div>

      {/* Technical Specifications */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-4">
        <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <i className="fas fa-cogs text-primary"></i> System Stack & Frameworks
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="p-3 bg-gray-50 dark:bg-gray-750 rounded-xl border border-gray-100 dark:border-gray-700">
            <span className="text-gray-400 block mb-1">Frontend</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">React 18 + Vite</span>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-750 rounded-xl border border-gray-100 dark:border-gray-700">
            <span className="text-gray-400 block mb-1">Styling</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">TailwindCSS v3</span>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-750 rounded-xl border border-gray-100 dark:border-gray-700">
            <span className="text-gray-400 block mb-1">Backend API</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">Flask + Flask-Login</span>
          </div>
          <div className="p-3 bg-gray-50 dark:bg-gray-750 rounded-xl border border-gray-100 dark:border-gray-700">
            <span className="text-gray-400 block mb-1">Data Layer</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">SQLite3</span>
          </div>
        </div>
      </div>

      {/* Role Access Matrix */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 space-y-4">
        <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <i className="fas fa-users-cog text-primary"></i> Role Access Matrix
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-gray-700 dark:text-gray-300">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700 text-gray-400 uppercase">
                <th className="py-2.5">Feature</th>
                <th className="py-2.5">Admin</th>
                <th className="py-2.5">Operator</th>
                <th className="py-2.5">Viewer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              <tr>
                <td className="py-2.5 font-medium">View Dashboard & Analytics</td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
              </tr>
              <tr>
                <td className="py-2.5 font-medium">Start / Stop Detection Engine</td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-red-400"><i className="fas fa-times"></i></td>
              </tr>
              <tr>
                <td className="py-2.5 font-medium">Modify System Settings</td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-red-400"><i className="fas fa-times"></i></td>
              </tr>
              <tr>
                <td className="py-2.5 font-medium">Delete Incident Records & Logs</td>
                <td className="py-2.5 text-primary"><i className="fas fa-check"></i></td>
                <td className="py-2.5 text-red-400"><i className="fas fa-times"></i></td>
                <td className="py-2.5 text-red-400"><i className="fas fa-times"></i></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
