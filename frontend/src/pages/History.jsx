import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { useApp } from '../contexts/AppContext';

export default function History() {
  const [accidents, setAccidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState(null);
  const { isAdmin, isOperator, setShowLoginModal } = useAuth();
  const { openLightbox } = useApp();

  const canDelete = isAdmin() || isOperator();

  const showToast = (text, type = 'success') => {
    setToast({ text, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const fetchAccidents = async () => {
    setLoading(true);
    let url = '/api/accidents';
    const params = new URLSearchParams();

    if (filterType === 'today') params.append('today', '1');
    else if (filterType === 'yesterday') params.append('yesterday', '1');
    else if (filterType === 'week') params.append('week', '1');

    if (vehicleFilter) params.append('vehicle', vehicleFilter);
    if (searchQuery.trim()) params.append('search', searchQuery.trim());

    if (params.toString()) {
      url += '?' + params.toString();
    }

    try {
      const res = await api(url);
      if (res.ok) {
        const data = await res.json();
        setAccidents(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccidents();
  }, [filterType, vehicleFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchAccidents();
  };

  const confirmDelete = async (id) => {
    setIsDeleting(true);
    try {
      const res = await api(`/api/accidents/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAccidents(prev => prev.filter(a => a.id !== id));
        setRecordToDelete(null);
        showToast(data.message || `Accident record #${id} deleted successfully.`, 'success');
      } else {
        if (res.status === 401) {
          setShowLoginModal(true);
          showToast('Session expired. Please log in again.', 'error');
        } else {
          showToast(data.message || `Failed to delete record #${id}.`, 'error');
        }
      }
    } catch (e) {
      showToast(`Error deleting record: ${e.message}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportPDF = () => {
    window.open('/api/report', '_blank');
  };

  return (
    <div className="space-y-6">
      {/* Header and Filter Controls */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fas fa-history text-primary"></i> Accident Log Records
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              Historical archive of all automated detections with confidence scoring and saved frames.
            </p>
          </div>

          {/* Export PDF Button */}
          <button
            onClick={handleExportPDF}
            className="px-4 py-2.5 bg-primary hover:bg-primary-600 text-white rounded-xl text-sm font-semibold flex items-center gap-2 transition-all shadow-md shadow-primary/20 w-fit"
          >
            <i className="fas fa-file-pdf"></i> Export PDF Report
          </button>
        </div>

        {/* Filter Bar */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {/* Quick Date Filters */}
          <div className="flex rounded-xl bg-gray-100 dark:bg-gray-700 p-1">
            {['all', 'today', 'yesterday', 'week'].map((tab) => (
              <button
                key={tab}
                onClick={() => setFilterType(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                  filterType === tab
                    ? 'bg-white dark:bg-gray-800 text-primary shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Vehicle Type Dropdown */}
          <select
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs font-medium border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
          >
            <option value="">All Vehicles</option>
            <option value="car">Car</option>
            <option value="truck">Truck</option>
            <option value="bus">Bus</option>
            <option value="motorcycle">Motorcycle</option>
          </select>

          {/* Search Input */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-[200px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by vehicle type or video..."
              className="w-full px-3 py-2 rounded-xl text-xs border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white outline-none"
            />
            <button
              type="submit"
              className="px-3 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold"
            >
              <i className="fas fa-search"></i>
            </button>
          </form>
        </div>
      </div>

      {/* Accidents Table */}
      <div className="card rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-gray-700 dark:text-gray-300">
            <thead className="bg-gray-50 dark:bg-gray-750 text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-5 py-3.5">ID</th>
                <th className="px-5 py-3.5">Snapshot</th>
                <th className="px-5 py-3.5">Timestamp</th>
                <th className="px-5 py-3.5">Confidence</th>
                <th className="px-5 py-3.5">Vehicle Type</th>
                <th className="px-5 py-3.5">Video Source</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-gray-400">
                    <i className="fas fa-spinner animate-spin text-xl mb-2 block"></i>
                    Loading accident records...
                  </td>
                </tr>
              ) : accidents.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-gray-400 italic">
                    No accident records found.
                  </td>
                </tr>
              ) : (
                accidents.map((acc) => (
                  <tr
                    key={acc.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-750/50 transition-colors"
                  >
                    <td className="px-5 py-3 font-semibold text-gray-900 dark:text-white">
                      #{acc.id}
                    </td>
                    <td className="px-5 py-3">
                      {acc.image_path ? (
                        <img
                          src={`/accident_frames/${acc.image_path}`}
                          alt="Thumbnail"
                          onClick={() => openLightbox(`/accident_frames/${acc.image_path}`)}
                          className="w-12 h-12 object-cover rounded-lg cursor-pointer border border-gray-200 dark:border-gray-600 hover:scale-105 transition"
                        />
                      ) : (
                        <div className="w-12 h-12 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center text-gray-400 text-xs">
                          N/A
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs">
                      {new Date(acc.timestamp).toLocaleString()}
                    </td>
                    <td className="px-5 py-3">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300">
                        {Math.round((acc.confidence || 0) * 100)}%
                      </span>
                    </td>
                    <td className="px-5 py-3 font-medium text-gray-900 dark:text-white capitalize">
                      {acc.vehicle_type || 'Unknown'}
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-500 dark:text-gray-400 max-w-[180px] truncate" title={acc.video_name}>
                      {acc.video_name || '--'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canDelete && (
                        <button
                          type="button"
                          id={`delete-btn-${acc.id}`}
                          onClick={() => setRecordToDelete(acc)}
                          className="text-danger hover:text-red-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/30 transition inline-flex items-center gap-1.5 active:scale-95"
                          title="Delete accident record"
                        >
                          <i className="fas fa-trash-alt"></i> Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Non-blocking Custom Delete Confirmation Modal */}
      {recordToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-gray-850 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 flex items-center justify-center text-lg shrink-0">
                <i className="fas fa-exclamation-triangle"></i>
              </div>
              <div>
                <h4 className="text-base font-bold text-gray-900 dark:text-white">
                  Delete Accident Record #{recordToDelete.id}?
                </h4>
                <p className="text-xs text-gray-400">
                  This will permanently delete this record and its saved collision snapshot.
                </p>
              </div>
            </div>

            {/* Record Summary Preview */}
            <div className="p-3 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 text-xs space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400">Timestamp:</span>
                <span className="font-medium text-gray-800 dark:text-gray-200">
                  {new Date(recordToDelete.timestamp).toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400">Vehicle Type:</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200 capitalize">
                  {recordToDelete.vehicle_type || 'Unknown'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500 dark:text-gray-400">Confidence:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {Math.round((recordToDelete.confidence || 0) * 100)}%
                </span>
              </div>
              {recordToDelete.video_name && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-500 dark:text-gray-400">Video Source:</span>
                  <span className="font-medium text-gray-800 dark:text-gray-200 truncate max-w-[200px]" title={recordToDelete.video_name}>
                    {recordToDelete.video_name}
                  </span>
                </div>
              )}
            </div>

            {/* Modal Action Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRecordToDelete(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                id="confirm-delete-btn"
                onClick={() => confirmDelete(recordToDelete.id)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-danger hover:bg-danger-600 text-white transition shadow-md shadow-danger/25 flex items-center gap-2 active:scale-95 disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <i className="fas fa-spinner animate-spin"></i> Deleting...
                  </>
                ) : (
                  <>
                    <i className="fas fa-trash-alt"></i> Delete Record
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 transition-all ${
            toast.type === 'error'
              ? 'bg-red-500 text-white border-red-600'
              : 'bg-emerald-600 text-white border-emerald-700'
          }`}
        >
          <i className={`fas ${toast.type === 'error' ? 'fa-exclamation-circle' : 'fa-check-circle'} text-sm`}></i>
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 hover:opacity-75"
          >
            <i className="fas fa-times"></i>
          </button>
        </div>
      )}
    </div>
  );
}
