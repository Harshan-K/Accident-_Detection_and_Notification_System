import { useState, useEffect } from 'react';
import api from '../api/client';

export function usePreview(isActive, intervalMs = 200) {
  const [frameData, setFrameData] = useState(null);

  useEffect(() => {
    if (!isActive) {
      setFrameData(null);
      return;
    }

    let isMounted = true;

    const fetchFrame = async () => {
      try {
        const res = await api('/api/frame');
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted) {
          if (data && data.frame) {
            setFrameData('data:image/jpeg;base64,' + data.frame);
          } else {
            setFrameData(null);
          }
        }
      } catch (e) {
        // ignore frame fetch errors
      }
    };

    fetchFrame();
    const interval = setInterval(fetchFrame, intervalMs);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [isActive, intervalMs]);

  return frameData;
}
