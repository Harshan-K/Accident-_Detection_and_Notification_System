import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { AppProvider } from './contexts/AppContext';

import MainLayout from './components/Layout/MainLayout';
import Dashboard from './pages/Dashboard';
import Detection from './pages/Detection';
import History from './pages/History';
import Gallery from './pages/Gallery';
import Analytics from './pages/Analytics';
import MapView from './pages/MapView';
import Queue from './pages/Queue';
import Settings from './pages/Settings';
import About from './pages/About';
import Visualization3D from './pages/Visualization3D';
import SurveillanceMonitor from './pages/SurveillanceMonitor';

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<MainLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="detection" element={<Detection />} />
              <Route path="surveillance" element={<SurveillanceMonitor />} />
              <Route path="history" element={<History />} />
              <Route path="gallery" element={<Gallery />} />
              <Route path="analytics" element={<Analytics />} />
              <Route path="map" element={<MapView />} />
              <Route path="queue" element={<Queue />} />
              <Route path="settings" element={<Settings />} />
              <Route path="about" element={<About />} />
              <Route path="visualization" element={<Visualization3D />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </AuthProvider>
  );
}
