import React, { useState, useRef, useCallback, useEffect } from 'react';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';

/**
 * BrowserWebcam: Uses getUserMedia to access the user's laptop camera,
 * captures frames, sends them to /api/detect/webcam-frame for real-time
 * vehicle detection and crash analysis.
 *
 * This is completely independent of the main video detection pipeline.
 */
export default function BrowserWebcam() {
  const { isViewer } = useAuth();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const intervalRef = useRef(null);
  const streamRef = useRef(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState(null);
  const [annotatedFrame, setAnnotatedFrame] = useState(null);
  const [showAnnotated, setShowAnnotated] = useState(true);
  const [fps, setFps] = useState(0);
  const [error, setError] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const lastTime = useRef(Date.now());
  const frameCount = useRef(0);

  // Enumerate available cameras
  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then(devs => {
      const cams = devs.filter(d => d.kind === 'videoinput');
      setDevices(cams);
      if (cams.length > 0 && !selectedDevice) {
        setSelectedDevice(cams[0].deviceId);
      }
    }).catch(() => {});
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    try {
      const constraints = {
        video: selectedDevice
          ? { deviceId: { exact: selectedDevice }, width: { ideal: 640 }, height: { ideal: 480 } }
          : { width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setIsStreaming(true);
    } catch (err) {
      setError(`Camera access denied or unavailable: ${err.message}`);
    }
  }, [selectedDevice]);

  const stopCamera = useCallback(async () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsStreaming(false);
    setIsAnalyzing(false);
    setResults(null);
    setAnnotatedFrame(null);
    setFps(0);

    // Reset backend tracker state
    try {
      await api('/api/detect/webcam-reset', { method: 'POST' });
    } catch (e) { /* ignore */ }
  }, []);

  const captureAndAnalyze = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current || videoRef.current.readyState < 2) return;

    const canvas = canvasRef.current;
    const video = videoRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);

    // Convert to base64 JPEG
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    const b64 = dataUrl.split(',')[1];

    try {
      const res = await api('/api/detect/webcam-frame', {
        method: 'POST',
        body: JSON.stringify({ frame: b64 }),
      });
      if (res.ok) {
        const data = await res.json();
        setResults(data);
        if (data.annotated_frame) {
          setAnnotatedFrame(`data:image/jpeg;base64,${data.annotated_frame}`);
        }
        // Calculate FPS
        frameCount.current += 1;
        const now = Date.now();
        if (now - lastTime.current >= 1000) {
          setFps(frameCount.current);
          frameCount.current = 0;
          lastTime.current = now;
        }
      }
    } catch (e) {
      console.error('Webcam analysis error:', e);
    }
  }, []);

  const startAnalysis = useCallback(() => {
    if (!isStreaming) return;
    setIsAnalyzing(true);
    // Capture every 300ms (~3.3 fps analysis rate)
    intervalRef.current = setInterval(captureAndAnalyze, 300);
  }, [isStreaming, captureAndAnalyze]);

  const stopAnalysis = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsAnalyzing(false);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    };
  }, []);

  return (
    <div className="card rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between flex-wrap gap-3">
        <h3 className="text-lg font-bold flex items-center gap-2 text-gray-900 dark:text-white">
          <span className="bg-gradient-to-r from-blue-500 to-cyan-500 text-white px-2.5 py-1 rounded-lg text-sm">
            <i className="fas fa-camera"></i>
          </span>
          Browser Camera Detection
        </h3>
        <div className="flex items-center gap-2">
          {isStreaming && (
            <span className="flex items-center gap-1.5 text-xs font-semibold text-green-600 dark:text-green-400">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
              CAMERA ACTIVE
            </span>
          )}
          {isAnalyzing && (
            <span className="px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-300 text-[10px] font-bold uppercase tracking-wider animate-pulse">
              AI ANALYZING
            </span>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Camera selector + Controls */}
        <div className="flex items-center gap-3 flex-wrap">
          {devices.length > 1 && (
            <select
              value={selectedDevice}
              onChange={e => setSelectedDevice(e.target.value)}
              disabled={isStreaming}
              className="px-3 py-2 text-sm rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white"
            >
              {devices.map(d => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera ${devices.indexOf(d) + 1}`}
                </option>
              ))}
            </select>
          )}

          {!isStreaming ? (
            <button
              onClick={startCamera}
              disabled={isViewer()}
              className={`px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 transition-all shadow-md ${
                isViewer()
                  ? 'bg-gray-400 text-white cursor-not-allowed'
                  : 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white hover:shadow-lg hover:shadow-blue-500/25'
              }`}
            >
              <i className="fas fa-video"></i> Start Camera
            </button>
          ) : (
            <>
              {!isAnalyzing ? (
                <button
                  onClick={startAnalysis}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-green-500 to-emerald-500 text-white flex items-center gap-2 shadow-md hover:shadow-lg hover:shadow-green-500/25 transition-all"
                >
                  <i className="fas fa-brain"></i> Start AI Analysis
                </button>
              ) : (
                <button
                  onClick={stopAnalysis}
                  className="px-4 py-2 rounded-xl text-sm font-bold bg-orange-500 text-white flex items-center gap-2 shadow-md hover:shadow-lg transition-all"
                >
                  <i className="fas fa-pause"></i> Pause Analysis
                </button>
              )}
              <button
                onClick={stopCamera}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-red-500 text-white flex items-center gap-2 shadow-md hover:shadow-lg transition-all"
              >
                <i className="fas fa-stop"></i> Stop Camera
              </button>
            </>
          )}

          {isAnalyzing && (
            <button
              onClick={() => setShowAnnotated(!showAnnotated)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
                showAnnotated
                  ? 'bg-primary/10 border-primary/30 text-primary'
                  : 'bg-gray-50 dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'
              }`}
            >
              <i className="fas fa-eye mr-1"></i> {showAnnotated ? 'Annotated' : 'Raw'}
            </button>
          )}
        </div>

        {/* Error display */}
        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-200 flex items-center gap-2">
            <i className="fas fa-exclamation-triangle"></i> {error}
          </div>
        )}

        {/* Video / Annotated display */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="relative bg-black rounded-xl overflow-hidden" style={{ minHeight: '280px' }}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-contain ${isAnalyzing && showAnnotated ? 'opacity-30' : ''}`}
              style={{ display: isStreaming ? 'block' : 'none' }}
            />
            {/* Show annotated overlay */}
            {isAnalyzing && showAnnotated && annotatedFrame && (
              <img
                src={annotatedFrame}
                alt="AI Annotated"
                className="absolute inset-0 w-full h-full object-contain"
              />
            )}
            {!isStreaming && (
              <div className="flex items-center justify-center h-full text-gray-500 text-center p-6 absolute inset-0">
                <div>
                  <i className="fas fa-camera text-4xl opacity-30 mb-3 block"></i>
                  <div className="text-sm font-medium">Camera not started</div>
                  <p className="text-xs text-gray-400 mt-1">Click "Start Camera" to access your device camera</p>
                </div>
              </div>
            )}
            {/* FPS badge */}
            {isAnalyzing && (
              <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-sm text-white px-2.5 py-1 rounded-lg text-xs font-bold">
                {fps} FPS
              </div>
            )}
          </div>

          {/* Stats panel */}
          <div className="space-y-3">
            {/* Vehicle counts */}
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700">
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">
                <i className="fas fa-car mr-1"></i> Detected Vehicles
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                {['car', 'truck', 'bus', 'motorcycle'].map(type => (
                  <div key={type} className="p-2 rounded-lg bg-white dark:bg-gray-800">
                    <div className="text-lg font-extrabold text-primary">
                      {results?.vehicle_counts?.[type] || 0}
                    </div>
                    <div className="text-[10px] text-gray-400 capitalize">{type}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Accident alerts */}
            <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700">
              <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">
                <i className="fas fa-car-crash mr-1"></i> Accident Detection
              </div>
              {results?.accidents?.length > 0 ? (
                <div className="space-y-2">
                  {results.accidents.map((acc, i) => (
                    <div
                      key={i}
                      className="p-2 rounded-lg bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-red-700 dark:text-red-300">
                          <i className="fas fa-exclamation-triangle mr-1"></i>
                          {acc.type}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          acc.severity === 'high'
                            ? 'bg-red-200 text-red-800'
                            : acc.severity === 'medium'
                            ? 'bg-orange-200 text-orange-800'
                            : 'bg-yellow-200 text-yellow-800'
                        }`}>
                          {acc.severity}
                        </span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-400 mt-1">
                        Confidence: {(acc.confidence * 100).toFixed(1)}%
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4 text-gray-400 text-xs">
                  {isAnalyzing ? (
                    <><i className="fas fa-shield-alt text-green-500 mr-1"></i> No collisions detected</>
                  ) : (
                    <><i className="fas fa-info-circle mr-1"></i> Start AI analysis to detect accidents</>
                  )}
                </div>
              )}
            </div>

            {/* Tracked vehicles list */}
            {results?.vehicles?.length > 0 && (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700">
                <div className="text-xs font-semibold text-gray-500 dark:text-gray-400 mb-2 uppercase tracking-wider">
                  <i className="fas fa-route mr-1"></i> Active Tracks ({results.total_vehicles})
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {results.vehicles.map(v => (
                    <div key={v.id} className="flex items-center justify-between text-[11px] p-1.5 rounded-lg bg-white dark:bg-gray-800">
                      <span className="font-mono font-bold text-gray-700 dark:text-gray-300">
                        ID:{v.id}
                      </span>
                      <span className="capitalize text-gray-500">{v.class}</span>
                      <span className={`${v.is_moving ? 'text-green-500' : 'text-gray-400'}`}>
                        {v.is_moving ? `↗ ${v.velocity}px/f` : '◉ stopped'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Hidden canvas for frame capture */}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
