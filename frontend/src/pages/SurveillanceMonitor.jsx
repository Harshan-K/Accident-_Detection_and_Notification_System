import React, { useState, useEffect, useRef } from 'react';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { usePolling } from '../hooks/usePolling';
import { usePreview } from '../hooks/usePreview';

export default function SurveillanceMonitor() {
  const { user, isViewer } = useAuth();
  const { status } = usePolling(1000);

  const isProcessing = status.status === 'processing';
  const liveFrame = usePreview(isProcessing, 150);

  const [viewMode, setViewMode] = useState('auto'); // 'auto' | 'ai' | 'source' | 'dual' | 'pip'
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState(null);
  const [streamUrl, setStreamUrl] = useState('');
  const [sourceType, setSourceType] = useState('upload');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const prevAccidentsRef = useRef(0);

  // Generate object URL for uploaded video
  useEffect(() => {
    if (selectedFile) {
      const url = URL.createObjectURL(selectedFile);
      setVideoPreviewUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setVideoPreviewUrl(null);
    }
  }, [selectedFile]);

  // Audio alert chime when new accidents are detected
  useEffect(() => {
    if (status.total_accidents > prevAccidentsRef.current && soundEnabled) {
      try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
        osc.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.3);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      } catch (e) {
        // audio context blocked or unsupported
      }
    }
    prevAccidentsRef.current = status.total_accidents || 0;
  }, [status.total_accidents, soundEnabled]);

  // Fullscreen change listener
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (containerRef.current?.requestFullscreen) {
        containerRef.current.requestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setStatusMessage(`Loaded: ${file.name}`);
    }
  };

  const handleStart = async () => {
    if (isViewer()) {
      setStatusMessage('Viewer role: Read-only access.');
      return;
    }
    setLoading(true);
    setStatusMessage('Starting high-speed inference engine...');

    try {
      let res;
      if (sourceType === 'upload') {
        if (!selectedFile) {
          setStatusMessage('Please select a video file first');
          setLoading(false);
          return;
        }
        const formData = new FormData();
        formData.append('video', selectedFile);
        res = await api('/api/detect', { method: 'POST', body: formData });
      } else {
        if (!streamUrl.trim()) {
          setStatusMessage('Please enter a valid RTSP/Camera stream URL');
          setLoading(false);
          return;
        }
        res = await api('/api/detect', {
          method: 'POST',
          body: JSON.stringify({ source: streamUrl.trim() }),
        });
      }

      if (res.ok) {
        const data = await res.json();
        setStatusMessage(data.message || 'Detection running.');
      } else {
        const err = await res.json().catch(() => ({ message: 'Failed to start detection' }));
        setStatusMessage(err.message || 'Error starting detection');
      }
    } catch (e) {
      setStatusMessage(`Error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    setStatusMessage('Stopping inference engine...');
    try {
      const res = await api('/api/detect/stop', { method: 'POST' });
      if (res.ok) {
        setStatusMessage('Inference stopped.');
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage(err.message || 'Stopped.');
      }
    } catch (e) {
      setStatusMessage('Stop requested: ' + e.message);
    }
  };

  // Determine active view mode
  const activeMode =
    viewMode === 'auto'
      ? isProcessing || liveFrame
        ? 'ai'
        : videoPreviewUrl
        ? 'source'
        : 'none'
      : viewMode;

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col transition-all bg-gray-950 text-white rounded-2xl overflow-hidden border border-gray-800 ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none h-screen w-screen border-none' : 'min-h-[820px]'
      }`}
    >
      {/* ================= TOP COMMAND BAR ================= */}
      <div className="bg-gray-900/90 backdrop-blur-md border-b border-gray-800 px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 z-20">
        {/* Left: Title & Live Indicators */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/20 border border-primary/40 flex items-center justify-center text-primary">
            <i className="fas fa-shield-alt text-lg"></i>
          </div>
          <div>
            <h2 className="text-base font-bold flex items-center gap-2 tracking-wide">
              Full-Screen AI Surveillance Monitor
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-widest ${
                  isProcessing
                    ? 'bg-red-500 text-white animate-pulse'
                    : videoPreviewUrl
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-gray-700 text-gray-300'
                }`}
              >
                {isProcessing ? 'LIVE INFERENCE' : videoPreviewUrl ? 'SOURCE READY' : 'STANDBY'}
              </span>
            </h2>
            <p className="text-xs text-gray-400">
              High-Speed Model Validation & Crash Detection Engine
            </p>
          </div>
        </div>

        {/* Center: View Mode Segmented Controls */}
        <div className="flex items-center bg-gray-850 p-1 rounded-xl border border-gray-750 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setViewMode('auto')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              viewMode === 'auto' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            <i className="fas fa-magic"></i> Auto
          </button>
          <button
            type="button"
            onClick={() => setViewMode('ai')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              viewMode === 'ai' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            <i className="fas fa-robot"></i> AI Stream
          </button>
          {videoPreviewUrl && (
            <button
              type="button"
              onClick={() => setViewMode('source')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                viewMode === 'source' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              <i className="fas fa-film"></i> Uploaded Video
            </button>
          )}
          {videoPreviewUrl && (
            <button
              type="button"
              onClick={() => setViewMode('dual')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                viewMode === 'dual' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              <i className="fas fa-columns"></i> Dual View
            </button>
          )}
          {videoPreviewUrl && (
            <button
              type="button"
              onClick={() => setViewMode('pip')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                viewMode === 'pip' ? 'bg-primary text-white shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              <i className="fas fa-clone"></i> PiP Inset
            </button>
          )}
        </div>

        {/* Right: Actions & Fullscreen Toggle */}
        <div className="flex items-center gap-2.5">
          {/* Audio Chime Toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`p-2 rounded-xl text-xs font-semibold border transition-all ${
              soundEnabled
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                : 'bg-gray-800 border-gray-700 text-gray-500 hover:text-gray-300'
            }`}
            title={soundEnabled ? 'Crash Audio Alert On' : 'Crash Audio Alert Muted'}
          >
            <i className={`fas ${soundEnabled ? 'fa-volume-up' : 'fa-volume-mute'}`}></i>
          </button>

          {/* Start/Stop Button */}
          {!isProcessing ? (
            <button
              type="button"
              onClick={handleStart}
              disabled={loading || isViewer()}
              className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-md flex items-center gap-2 ${
                isViewer()
                  ? 'bg-gray-700 opacity-50 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-500 active:scale-95 shadow-emerald-900/30'
              }`}
            >
              {loading ? (
                <>
                  <i className="fas fa-spinner animate-spin"></i> Initializing...
                </>
              ) : (
                <>
                  <i className="fas fa-play"></i> Start Inference
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStop}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-danger hover:bg-danger-600 transition-all shadow-md shadow-red-900/30 flex items-center gap-2 active:scale-95"
            >
              <i className="fas fa-stop"></i> Stop Inference
            </button>
          )}

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gray-800 hover:bg-gray-750 border border-gray-700 text-gray-200 transition-all flex items-center gap-2"
            title="Toggle True Fullscreen (Esc to exit)"
          >
            <i className={`fas ${isFullscreen ? 'fa-compress' : 'fa-expand'}`}></i>
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
      </div>

      {/* ================= MAIN VIDEO STAGE ================= */}
      <div className="flex-1 relative flex items-center justify-center bg-black overflow-hidden select-none">
        {/* MODE: DUAL VIEW (SIDE-BY-SIDE 50/50) */}
        {activeMode === 'dual' && videoPreviewUrl && (
          <div className="w-full h-full grid grid-cols-1 md:grid-cols-2 gap-3 p-4 bg-gray-950">
            {/* Left: Source Video */}
            <div className="relative flex items-center justify-center bg-black rounded-xl overflow-hidden border border-gray-800 shadow-2xl">
              <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded bg-black/80 backdrop-blur-md text-xs font-bold text-blue-400 border border-blue-500/20 flex items-center gap-1.5">
                <i className="fas fa-film"></i> RAW SOURCE VIDEO
              </div>
              <video
                src={videoPreviewUrl}
                controls
                autoPlay
                loop
                muted
                className="w-full h-full object-contain"
              />
            </div>

            {/* Right: AI Live Detection Feed */}
            <div className="relative flex items-center justify-center bg-black rounded-xl overflow-hidden border border-gray-800 shadow-2xl">
              <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded bg-black/80 backdrop-blur-md text-xs font-bold text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                <span>AI LIVE PROCESSED STREAM</span>
              </div>
              {liveFrame ? (
                <img
                  src={liveFrame}
                  alt="Live Inference Feed"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center p-8 text-gray-500 space-y-2">
                  <i className="fas fa-satellite-dish text-3xl animate-pulse text-primary mb-2"></i>
                  <p className="text-sm font-semibold text-gray-300">Awaiting Inference Feed</p>
                  <p className="text-xs text-gray-500">Click "Start Inference" to monitor real-time AI bounding boxes</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE: PICTURE-IN-PICTURE (PIP) */}
        {activeMode === 'pip' && videoPreviewUrl && (
          <div className="w-full h-full relative flex items-center justify-center">
            {/* Background: AI Stream */}
            {liveFrame ? (
              <img
                src={liveFrame}
                alt="Main AI Feed"
                className="w-full h-full object-contain"
              />
            ) : (
              <video
                src={videoPreviewUrl}
                controls
                autoPlay
                loop
                className="w-full h-full object-contain"
              />
            )}

            {/* Inset Mini Player */}
            <div className="absolute bottom-6 right-6 w-80 h-48 bg-black/90 rounded-xl overflow-hidden border-2 border-primary/50 shadow-2xl z-30 transition-all hover:scale-105">
              <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-black/80 text-[10px] font-bold text-gray-200 border border-white/10">
                {liveFrame ? 'SOURCE FEED' : 'AI FEED'}
              </div>
              {liveFrame ? (
                <video
                  src={videoPreviewUrl}
                  controls
                  autoPlay
                  loop
                  muted
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-gray-400">
                  Awaiting inference
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE: SOURCE VIDEO */}
        {activeMode === 'source' && videoPreviewUrl && (
          <div className="w-full h-full flex items-center justify-center relative">
            <div className="absolute top-4 left-4 z-10 px-3 py-1 rounded-lg bg-black/80 backdrop-blur-md text-xs font-bold text-gray-200 border border-white/15 flex items-center gap-2">
              <i className="fas fa-file-video text-blue-400"></i>
              <span>{selectedFile ? selectedFile.name : 'Uploaded Source Video'}</span>
            </div>
            <video
              ref={videoRef}
              src={videoPreviewUrl}
              controls
              autoPlay
              loop
              className="w-full h-full object-contain"
            />
          </div>
        )}

        {/* MODE: AI STREAM */}
        {activeMode === 'ai' && liveFrame && (
          <div className="w-full h-full flex items-center justify-center relative">
            <div className="absolute top-4 left-4 z-10 px-3 py-1 rounded-lg bg-black/80 backdrop-blur-md text-xs font-bold text-emerald-400 border border-emerald-500/30 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
              <span>AI REAL-TIME INFERENCE STREAM</span>
            </div>
            <img
              src={liveFrame}
              alt="Live AI Inference Stream"
              className="w-full h-full object-contain"
            />
          </div>
        )}

        {/* STANDBY PLACEHOLDER */}
        {(activeMode === 'none' || (activeMode === 'ai' && !liveFrame)) && (
          <div className="text-center p-8 space-y-4 max-w-lg">
            <div className="w-20 h-20 mx-auto rounded-3xl bg-gray-900 border border-gray-800 flex items-center justify-center text-gray-600 text-4xl shadow-inner">
              <i className="fas fa-video-slash"></i>
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-200 mb-1">
                {selectedFile ? 'Video Loaded & Ready for High-Speed Inference' : 'No Active Surveillance Stream'}
              </h3>
              <p className="text-xs text-gray-400 leading-relaxed">
                {selectedFile
                  ? `"${selectedFile.name}" is staged. Click "Start Inference" to validate accidents at 25-30+ FPS, or switch to "Uploaded Video" above.`
                  : 'Select a video file or enter an RTSP / webcam stream below to initiate high-speed AI detection.'}
              </p>
            </div>

            {/* Quick Upload Button on Canvas */}
            <div className="pt-2">
              <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-600 text-white text-xs font-bold transition-all shadow-lg shadow-primary/20 cursor-pointer">
                <i className="fas fa-cloud-upload-alt"></i> Select Source Video
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        )}

        {/* ACCIDENT DETECTED ALERT BANNER */}
        {status.total_accidents > 0 && isProcessing && (
          <div className="absolute top-4 right-4 z-30 px-4 py-2 rounded-xl bg-red-600/90 backdrop-blur-md text-white text-xs font-extrabold shadow-2xl border border-red-400 flex items-center gap-2 animate-bounce">
            <i className="fas fa-exclamation-triangle"></i>
            <span>ACCIDENT DETECTED! ({status.total_accidents} Events)</span>
          </div>
        )}
      </div>

      {/* ================= BOTTOM TELEMETRY FOOTER ================= */}
      <div className="bg-gray-900/95 backdrop-blur-md border-t border-gray-800 px-6 py-4 grid grid-cols-2 md:grid-cols-5 gap-4 text-xs z-20">
        <div className="p-3 rounded-xl bg-gray-850 border border-gray-750">
          <span className="text-gray-400 block mb-1 text-[11px]">Analyzed Frames</span>
          <span className="font-extrabold text-gray-100 text-base">
            {status.processed_frames || 0}{' '}
            <span className="text-xs text-gray-500 font-normal">/ {status.total_frames || 0}</span>
          </span>
        </div>

        <div className="p-3 rounded-xl bg-gray-850 border border-gray-750">
          <span className="text-gray-400 block mb-1 text-[11px]">Processing Speed</span>
          <span className="font-extrabold text-primary text-base flex items-center gap-1">
            {(status.avg_fps || 0).toFixed(1)}{' '}
            <span className="text-xs text-gray-400 font-normal">FPS</span>
          </span>
        </div>

        <div className="p-3 rounded-xl bg-gray-850 border border-gray-750">
          <span className="text-gray-400 block mb-1 text-[11px]">Accidents Flagged</span>
          <span className="font-extrabold text-danger text-base">
            {status.total_accidents || 0}
          </span>
        </div>

        <div className="p-3 rounded-xl bg-gray-850 border border-gray-750">
          <span className="text-gray-400 block mb-1 text-[11px]">Pipeline Progress</span>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 bg-gray-750 rounded-full h-2 overflow-hidden">
              <div
                className="bg-primary h-full transition-all duration-300"
                style={{ width: `${status.progress || 0}%` }}
              ></div>
            </div>
            <span className="font-bold text-gray-200">{status.progress || 0}%</span>
          </div>
        </div>

        <div className="col-span-2 md:col-span-1 p-3 rounded-xl bg-gray-850 border border-gray-750 flex flex-col justify-center">
          <span className="text-gray-400 block text-[11px] mb-0.5">Quick Source Switch</span>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-primary hover:underline cursor-pointer flex items-center gap-1">
              <i className="fas fa-folder-open"></i> Upload Video
              <input
                type="file"
                accept="video/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <span className="text-gray-600">|</span>
            <span className="text-[10px] text-gray-400 truncate">
              {selectedFile ? selectedFile.name : 'No file'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
