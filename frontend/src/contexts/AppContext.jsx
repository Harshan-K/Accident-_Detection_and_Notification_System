import React, { createContext, useContext, useState, useEffect, useRef } from 'react';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const [timelineEvents, setTimelineEvents] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [sirenActive, setSirenActive] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const addNotification = (message, type = 'info') => {
    const newNotif = {
      id: Date.now() + Math.random(),
      message,
      type,
      time: new Date().toLocaleTimeString(),
    };
    setNotifications(prev => [newNotif, ...prev.slice(0, 49)]);

    if (type === 'danger' && soundEnabled) {
      playSiren();
    }
  };

  const addTimelineEvent = (title, type = 'info') => {
    const newEvent = {
      id: Date.now() + Math.random(),
      title,
      type,
      time: new Date().toLocaleTimeString(),
    };
    setTimelineEvents(prev => [newEvent, ...prev.slice(0, 49)]);
  };

  const playSiren = () => {
    if (sirenActive) return;
    setSirenActive(true);
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = 780;
      gain.gain.value = 0.15;
      osc.start();

      let up = true;
      const t = setInterval(() => {
        if (up && osc.frequency.value < 1560) osc.frequency.value += 60;
        else if (!up && osc.frequency.value > 220) osc.frequency.value -= 60;
        else up = !up;
      }, 200);

      setTimeout(() => {
        clearInterval(t);
        try {
          osc.stop();
          ctx.close();
        } catch (err) {}
        setSirenActive(false);
      }, 5000);
    } catch (e) {
      console.error('Audio error', e);
      setSirenActive(false);
    }
  };

  const openLightbox = (src) => setLightboxSrc(src);
  const closeLightbox = () => setLightboxSrc(null);

  return (
    <AppContext.Provider
      value={{
        notifications,
        addNotification,
        timelineEvents,
        addTimelineEvent,
        soundEnabled,
        setSoundEnabled,
        sirenActive,
        playSiren,
        lightboxSrc,
        openLightbox,
        closeLightbox,
        backendOnline,
        setBackendOnline,
        theme,
        toggleTheme,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
}
