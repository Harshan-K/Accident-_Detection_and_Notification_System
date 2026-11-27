import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { usePolling } from '../hooks/usePolling';
import { usePreview } from '../hooks/usePreview';
import BrowserWebcam from '../components/BrowserWebcam';

export default function Detection() {
  const { user, isViewer } = useAuth();
  const { status } = usePolling(1200);

  const isProcessing = status.status === 'processing';
  const liveFrame = usePreview(isProcessing, 200);

  const [sourceType, setSourceType] = useState('upload');
  const [selectedFile, setSelectedFile] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState(null);
  const [viewMode, setViewMode] = useState('auto'); // 'auto' | 'ai' | 'source' | 'dual'
  const [streamUrl, setStreamUrl] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const videoRef = useRef(null);

  // Generate object URL for immediate local preview of uploaded video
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

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setStatusMessage(`Selected: ${file.name} (${(file.size / (1024 * 1024)).toFixed(2)} MB)`);
    }
  };

  const handleStart = async () => {
    if (isViewer()) {
      setStatusMessage('Viewer role: Read-only access. Only Admin or Operator can start detection.');
      return;
    }

    setLoading(true);
    setStatusMessage('Initiating detection engine...');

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
          setStatusMessage('Please enter a valid camera URL or stream');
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
        if (sourceType === 'stream') {
          setViewMode('ai');
        }
        setStatusMessage(data.message || 'Detection started successfully. Processing frames...');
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
    setStatusMessage('Stopping detection engine...');
    try {
      const res = await api('/api/detect/stop', { method: 'POST' });
      if (res.ok) {
        setStatusMessage('Detection stopped successfully.');
      } else {
        const err = await res.json().catch(() => ({}));
        setStatusMessage(err.message || 'Detection stopped.');
      }
    } catch (e) {
      setStatusMessage('Stop requested: ' + e.message);
    }
  };

  // Determine active display mode
  const currentMode =
    viewMode === 'auto'
      ? isProcessing || liveFrame
        ? 'ai'
        : videoPreviewUrl
        ? 'source'
        : 'none'
      : viewMode;

  return (
    <div className="space-y-6">
      {/* Control Panel + Live Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Source Configuration & Controls */}
        <div className="lg:col-span-5 space-y-6">
          <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm">
            <h3 className="text-lg font-bold mb-4 flex items-center gap-2 text-gray-900 dark:text-white">
              <i className="fas fa-sliders-h text-primary"></i> Detection Source
            </h3>

            {/* Source Type Selector */}
            <div className="grid grid-cols-2 gap-3 mb-6">
              <button
                type="button"
                onClick={() => setSourceType('upload')}
                className={`py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all border ${
                  sourceType === 'upload'
                    ? 'bg-primary text-white border-primary shadow-md shadow-primary/20'
                    : 'bg-gray-50 dark:bg-gray-750 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-100'
                }`}
              >
                <i className="fas fa-file-video"></i> Video File
              </button>
              <button
                type="button"
                onClick={() => setSourceType('stream')}
                className={`py-2.5 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all border ${
                  sourceType === 'stream'
                    ? 'bg-primary text-white border-primary shadow-md shadow-primary/20'
                    : 'bg-gray-50 dark:bg-gray-750 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-100'
                }`}
              >
                <i className="fas fa-satellite-dish"></i> RTSP / URL / Webcam
              </button>
            </div>

            {/* Input fields based on source type */}
            {sourceType === 'upload' ? (
              <div className="space-y-3">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Select Video File (.mp4, .avi, .mov)
                </label>
                <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl p-6 text-center hover:border-primary transition-colors cursor-pointer relative bg-gray-50/50 dark:bg-gray-750/50">
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleFileChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <div className="text-primary text-3xl mb-2">
                    <i className="fas fa-cloud-upload-alt"></i>
                  </div>
                  <div className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    {selectedFile ? selectedFile.name : 'Click or drag video file here'}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">
                    {selectedFile ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB` : 'Supports MP4, AVI, MOV up to 500MB'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Camera Feed URL / YouTube / RTSP / Webcam Index
                </label>
                <input
                  type="text"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="rtsp://... or https://youtube.com/... or 0"
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white focus:ring-2 focus:ring-primary outline-none"
                />
                <div className="text-xs text-gray-400">
                  Enter <code>0</code> for default webcam, or full RTSP/HTTP/YouTube video stream URL.
                </div>

                {/* Quick Presets for Instant Testing */}
                <div className="pt-2">
                  <div className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mb-1.5 flex items-center gap-1">
                    <i className="fas fa-bolt text-amber-500"></i> Quick Test Presets:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setStreamUrl('http://127.0.0.1:5000/uploads/1788872978_video1.mp4');
                        setStatusMessage('Selected: Live Accident Video Stream');
                      }}
                      className="px-2.5 py-1 text-xs rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/50 transition-colors flex items-center gap-1.5 font-medium"
                    >
                      <i className="fas fa-car-crash text-red-500"></i> Live Accident Feed
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStreamUrl('0');
                        setStatusMessage('Selected: Local Webcam Index 0');
                      }}
                      className="px-2.5 py-1 text-xs rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/50 transition-colors flex items-center gap-1.5"
                    >
                      <i className="fas fa-camera text-blue-500"></i> Webcam (0)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStreamUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
                        setStatusMessage('Selected: YouTube Stream (Live)');
                      }}
                      className="px-2.5 py-1 text-xs rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-600 transition-colors flex items-center gap-1.5"
                    >
                      <i className="fab fa-youtube text-red-600"></i> YouTube
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Role Notice */}
            {isViewer() && (
              <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/30 border border-yellow-200 dark:border-yellow-800 rounded-xl text-xs text-yellow-800 dark:text-yellow-200 flex items-center gap-2">
                <i className="fas fa-lock text-yellow-600"></i>
                <span>You are logged in as <b>Viewer</b>. Admin or Operator credentials required to trigger detection.</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-6 flex items-center gap-3">
              {!isProcessing ? (
                <button
                  type="button"
                  id="start-detection-btn"
                  onClick={handleStart}
                  disabled={loading || isViewer()}
                  className={`flex-1 py-3 px-4 rounded-xl font-bold text-white transition-all shadow-lg flex items-center justify-center gap-2 ${
                    isViewer()
                      ? 'bg-gray-400 cursor-not-allowed opacity-60'
                      : 'bg-primary hover:bg-primary-600 shadow-primary/25 active:scale-[0.98]'
                  }`}
                >
                  {loading ? (
                    <>
                      <i className="fas fa-spinner animate-spin"></i> Initializing Engine...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-play"></i> Start Accident Detection
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  id="stop-detection-btn"
                  onClick={handleStop}
                  className="flex-1 py-3 px-4 rounded-xl font-bold text-white bg-danger hover:bg-danger-600 transition-all shadow-lg shadow-danger/25 flex items-center justify-center gap-2 active:scale-[0.98]"
                >
                  <i className="fas fa-stop"></i> Stop Detection
                </button>
              )}
            </div>

            {/* Launch Full-Screen Theater Button */}
            <Link
              to="/surveillance"
              className="w-full mt-3 py-2.5 px-4 rounded-xl text-xs font-bold text-center bg-gray-100 hover:bg-gray-200 dark:bg-gray-750 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 border border-gray-300 dark:border-gray-650 transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              <i className="fas fa-expand text-primary"></i> Launch Full-Screen Theater Monitor
            </Link>

            {/* Status Message Text */}
            <div
              id="detection-status"
              className="mt-4 text-xs font-medium text-gray-600 dark:text-gray-300 p-3 rounded-lg bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700"
            >
              Status: {statusMessage || (isProcessing ? 'Detection in progress...' : 'Ready for analysis')}
            </div>
          </div>
        </div>

        {/* Right Column: Live Processed Feed + Video Preview */}
        <div className="lg:col-span-7 space-y-6">
          <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 h-full flex flex-col shadow-sm">
            {/* Header with Title and Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold flex items-center gap-2 text-gray-900 dark:text-white">
                  <i className="fas fa-tv text-primary"></i> Live Processed Feed
                </h3>
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isProcessing ? 'bg-red-500 animate-pulse' : 'bg-emerald-500'
                  }`}
                ></span>
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  {isProcessing ? 'LIVE INFERENCE' : videoPreviewUrl ? 'SOURCE READY' : 'STANDBY'}
                </span>
              </div>

              {/* View Mode Toggle Controls */}
              <div className="flex items-center bg-gray-100 dark:bg-gray-750 p-1 rounded-xl text-xs font-medium border border-gray-200 dark:border-gray-650">
                <button
                  type="button"
                  onClick={() => setViewMode('auto')}
                  className={`px-2.5 py-1.5 rounded-lg transition-all ${
                    viewMode === 'auto'
                      ? 'bg-primary text-white shadow-sm font-semibold'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900'
                  }`}
                  title="Auto switches to AI Feed when processing, or Source Video when uploaded"
                >
                  <i className="fas fa-magic mr-1"></i> Auto
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('ai')}
                  className={`px-2.5 py-1.5 rounded-lg transition-all ${
                    viewMode === 'ai'
                      ? 'bg-primary text-white shadow-sm font-semibold'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900'
                  }`}
                >
                  <i className="fas fa-robot mr-1"></i> AI Stream
                </button>
                {videoPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setViewMode('source')}
                    className={`px-2.5 py-1.5 rounded-lg transition-all ${
                      viewMode === 'source'
                        ? 'bg-primary text-white shadow-sm font-semibold'
                        : 'text-gray-600 dark:text-gray-300 hover:text-gray-900'
                    }`}
                  >
                    <i className="fas fa-video mr-1"></i> Uploaded Video
                  </button>
                )}
                {videoPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => setViewMode('dual')}
                    className={`px-2.5 py-1.5 rounded-lg transition-all ${
                      viewMode === 'dual'
                        ? 'bg-primary text-white shadow-sm font-semibold'
                        : 'text-gray-600 dark:text-gray-300 hover:text-gray-900'
                    }`}
                  >
                    <i className="fas fa-columns mr-1"></i> Dual View
                  </button>
                )}
              </div>
            </div>

            {/* Video / AI Stream Display Container */}
            <div className="flex-1 bg-black rounded-xl overflow-hidden min-h-[380px] relative flex items-center justify-center border border-gray-800">
              {/* DUAL VIEW MODE */}
              {currentMode === 'dual' && videoPreviewUrl && (
                <div className="w-full h-full grid grid-cols-1 md:grid-cols-2 gap-2 p-2 bg-gray-950">
                  {/* Left: Uploaded Source Video */}
                  <div className="relative flex flex-col items-center justify-center bg-black rounded-lg overflow-hidden border border-gray-800">
                    <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[10px] font-bold text-gray-200 border border-white/10">
                      <i className="fas fa-film text-blue-400 mr-1"></i> SOURCE VIDEO
                    </div>
                    <video
                      src={videoPreviewUrl}
                      controls
                      autoPlay
                      loop
                      muted
                      className="w-full h-full object-contain max-h-[350px]"
                    />
                  </div>

                  {/* Right: AI Live Detection Processed Stream */}
                  <div className="relative flex flex-col items-center justify-center bg-black rounded-lg overflow-hidden border border-gray-800">
                    <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded bg-black/70 backdrop-blur-sm text-[10px] font-bold text-emerald-400 border border-emerald-500/20">
                      <i className="fas fa-crosshairs mr-1"></i> AI PROCESSED FEED
                    </div>
                    {liveFrame ? (
                      <img
                        src={liveFrame}
                        alt="AI Detection Stream"
                        className="w-full h-full object-contain max-h-[350px]"
                      />
                    ) : (
                      <div className="text-center p-6 text-gray-500 space-y-2">
                        <i className="fas fa-microchip text-2xl animate-pulse text-primary"></i>
                        <p className="text-xs">Click "Start Accident Detection" to stream real-time bounding boxes</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SOURCE VIDEO ONLY MODE */}
              {currentMode === 'source' && videoPreviewUrl && (
                <div className="w-full h-full flex flex-col items-center justify-center relative bg-black">
                  <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-sm text-xs font-semibold text-gray-200 border border-white/15 flex items-center gap-2">
                    <i className="fas fa-file-video text-blue-400"></i>
                    <span>{selectedFile ? selectedFile.name : 'Uploaded Video Preview'}</span>
                  </div>
                  <video
                    ref={videoRef}
                    src={videoPreviewUrl}
                    controls
                    autoPlay
                    loop
                    className="w-full h-full object-contain max-h-[420px]"
                  />
                </div>
              )}

              {/* AI PROCESSED FEED MODE */}
              {currentMode === 'ai' && liveFrame && (
                <div className="w-full h-full flex items-center justify-center relative bg-black">
                  <div className="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-black/75 backdrop-blur-sm text-xs font-semibold text-emerald-400 border border-emerald-500/30 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                    <span>AI LIVE INFERENCE STREAM</span>
                  </div>
                  <img
                    id="preview-img"
                    src={liveFrame}
                    alt="Live Detection Stream"
                    className="w-full h-full object-contain max-h-[420px]"
                  />
                </div>
              )}

              {/* STANDBY PLACEHOLDER */}
              {((currentMode === 'none') || (currentMode === 'ai' && !liveFrame)) && (
                <div
                  id="preview-placeholder"
                  className="text-center p-8 space-y-3 text-gray-500 max-w-md"
                >
                  <div className="text-5xl text-gray-600 mb-2">
                    <i className="fas fa-video-slash"></i>
                  </div>
                  <div className="text-base font-semibold text-gray-300">
                    {selectedFile ? 'Video Loaded - Ready for Inference' : 'No active stream'}
                  </div>
                  <p className="text-xs text-gray-400">
                    {selectedFile
                      ? `"${selectedFile.name}" is loaded. Click "Start Accident Detection" to analyze vehicle collisions in real time, or switch to "Uploaded Video" view above.`
                      : 'Select a video file or camera stream on the left, then start detection to monitor bounding boxes and crash analysis.'}
                  </p>
                </div>
              )}
            </div>

            {/* Real-time Stats Overlay Footer */}
            <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs">
              <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700">
                <span className="text-gray-400 block mb-0.5">Analyzed Frames</span>
                <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                  {status.processed_frames || 0} / {status.total_frames || 0}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700">
                <span className="text-gray-400 block mb-0.5">Inference Speed</span>
                <span className="font-bold text-primary text-sm">
                  {(status.avg_fps || 0).toFixed(1)} <span className="text-[10px] text-gray-400 font-normal">FPS</span>
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-100 dark:border-gray-700">
                <span className="text-gray-400 block mb-0.5">Accidents Detected</span>
                <span className="font-bold text-danger text-sm">
                  {status.total_accidents || 0}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ============ BROWSER CAMERA SECTION ============ */}
      <BrowserWebcam />
    </div>
  );
}
