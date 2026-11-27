import React, { useState, useEffect } from 'react';
import api from '../api/client';

export default function Queue() {
  const [queue, setQueue] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pathInput, setPathInput] = useState('');
  const [typeInput, setTypeInput] = useState('file');
  const [priorityInput, setPriorityInput] = useState('0');

  const fetchQueue = async () => {
    try {
      const res = await api('/api/video/queue');
      if (res.ok) {
        const data = await res.json();
        setQueue(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
    const interval = setInterval(fetchQueue, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleAddToQueue = async (e) => {
    e.preventDefault();
    if (!pathInput.trim()) return;

    let detectedType = typeInput;
    if (pathInput.includes('youtube.com') || pathInput.includes('youtu.be')) {
      detectedType = 'youtube';
    }

    try {
      const res = await api('/api/video/queue', {
        method: 'POST',
        body: JSON.stringify({
          video_path: pathInput.trim(),
          source_type: detectedType,
          priority: parseInt(priorityInput, 10) || 0,
        }),
      });

      if (res.ok) {
        setPathInput('');
        fetchQueue();
      } else {
        alert('Failed to add video to queue');
      }
    } catch (e) {
      alert(`Error: ${e.message}`);
    }
  };

  const handleRemove = async (id) => {
    try {
      const res = await api(`/api/video/queue/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setQueue(prev => prev.filter(item => item.id !== id));
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add to Queue Card */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
          <i className="fas fa-list-ol text-primary"></i> Batch Video Processing Queue
        </h3>
        <p className="text-xs text-gray-400 mb-6">
          Enqueue batch video files, YouTube streams, or RTSP surveillance feeds for sequential automated analysis.
        </p>

        <form onSubmit={handleAddToQueue} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <input
              type="text"
              placeholder="Video path or YouTube URL or RTSP endpoint..."
              value={pathInput}
              onChange={(e) => setPathInput(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
              required
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={typeInput}
              onChange={(e) => setTypeInput(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
            >
              <option value="file">Local File</option>
              <option value="youtube">YouTube Stream</option>
              <option value="rtsp">RTSP Surveillance</option>
              <option value="ip_camera">IP Camera Feed</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-primary hover:bg-primary-600 text-white rounded-xl text-xs font-bold transition shadow-md shadow-primary/20 flex items-center justify-center gap-2"
            >
              <i className="fas fa-plus"></i> Enqueue Video
            </button>
          </div>
        </form>
      </div>

      {/* Queue Items Table */}
      <div className="card rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-700 dark:text-gray-300">
            <thead className="bg-gray-50 dark:bg-gray-750 text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-5 py-3.5">#</th>
                <th className="px-5 py-3.5">Video Source</th>
                <th className="px-5 py-3.5">Type</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-5 py-12 text-center text-gray-400">
                    <i className="fas fa-spinner animate-spin text-xl mb-2 block"></i>
                    Loading queue items...
                  </td>
                </tr>
              ) : queue.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-5 py-12 text-center text-gray-400 italic">
                    Queue is currently empty. Add videos above for batch processing.
                  </td>
                </tr>
              ) : (
                queue.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-750/50 transition-colors"
                  >
                    <td className="px-5 py-3 font-semibold text-gray-900 dark:text-white">
                      {idx + 1}
                    </td>
                    <td className="px-5 py-3 text-xs max-w-[280px] truncate" title={item.video_path}>
                      {item.video_path}
                    </td>
                    <td className="px-5 py-3 text-xs capitalize font-medium">
                      {item.source_type}
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                          item.status === 'processing'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 animate-pulse'
                            : item.status === 'completed'
                            ? 'bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300'
                            : item.status === 'error'
                            ? 'bg-red-100 text-danger dark:bg-red-900/40'
                            : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleRemove(item.id)}
                        className="text-danger hover:text-red-700 text-xs font-semibold px-2 py-1 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition"
                      >
                        <i className="fas fa-trash-alt mr-1"></i> Remove
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
