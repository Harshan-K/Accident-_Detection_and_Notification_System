import { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useApp } from '../contexts/AppContext';

export function usePolling(intervalMs = 3000) {
  const [status, setStatus] = useState({
    status: 'idle',
    progress: 0,
    total_frames: 0,
    processed_frames: 0,
    total_accidents: 0,
    current_video: null,
    accident_frames: [],
    output_video: null,
    avg_fps: 0,
    error: null,
    start_time: null,
    end_time: null,
  });

  const [vehicleCounts, setVehicleCounts] = useState({
    car: 0,
    truck: 0,
    bus: 0,
    motorcycle: 0,
    timestamp: null,
  });

  const [accidents, setAccidents] = useState([]);
  const [lastAccidentCount, setLastAccidentCount] = useState(0);

  const { addNotification, addTimelineEvent, setBackendOnline } = useApp();
  const prevAccidentsRef = useRef([]);
  const prevStatusRef = useRef('idle');

  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      try {
        const [statusRes, countsRes, accidentsRes] = await Promise.all([
          api('/api/status'),
          api('/api/vehicle/counts'),
          api('/api/accidents'),
        ]);

        if (!isMounted) return;

        if (statusRes.ok) {
          const statusData = await statusRes.json();
          setStatus(statusData);
          setBackendOnline(true);

          if (prevStatusRef.current !== statusData.status) {
            if (statusData.status === 'processing') {
              addTimelineEvent(`Detection started: ${statusData.current_video || 'Stream'}`, 'info');
            } else if (statusData.status === 'complete') {
              addTimelineEvent(`Detection complete. Total accidents: ${statusData.total_accidents}`, 'success');
              addNotification(`Detection completed for ${statusData.current_video}`, 'success');
            } else if (statusData.status === 'error') {
              addTimelineEvent(`Detection error: ${statusData.error}`, 'accident');
              addNotification(`Detection error: ${statusData.error}`, 'danger');
            }
            prevStatusRef.current = statusData.status;
          }
        } else {
          setBackendOnline(false);
        }

        if (countsRes.ok) {
          const countsData = await countsRes.json();
          setVehicleCounts(countsData);
        }

        if (accidentsRes.ok) {
          const accidentsData = await accidentsRes.json();
          setAccidents(accidentsData);

          // Detect new accidents for alert notifications
          if (prevAccidentsRef.current.length > 0 && accidentsData.length > prevAccidentsRef.current.length) {
            const newCount = accidentsData.length - prevAccidentsRef.current.length;
            const latest = accidentsData[0];
            addNotification(`🚨 New Accident Detected! (${latest.vehicle_type || 'Vehicle'} - ${Math.round((latest.confidence || 0) * 100)}%)`, 'danger');
            addTimelineEvent(`🚨 Accident detected: Frame ${latest.frame_number}`, 'accident');
          }
          prevAccidentsRef.current = accidentsData;
        }
      } catch (err) {
        if (isMounted) setBackendOnline(false);
      }
    };

    fetchData();
    const timer = setInterval(fetchData, intervalMs);

    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, [intervalMs]);

  return {
    status,
    vehicleCounts,
    accidents,
    setAccidents,
  };
}
