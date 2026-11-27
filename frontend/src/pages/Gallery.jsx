import React, { useState, useEffect } from 'react';
import api from '../api/client';
import { useApp } from '../contexts/AppContext';

export default function Gallery() {
  const [items, setItems] = useState([]);
  const [filteredItems, setFilteredItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const { openLightbox } = useApp();

  useEffect(() => {
    const fetchGallery = async () => {
      setLoading(true);
      try {
        const res = await api('/api/accidents');
        if (res.ok) {
          const data = await res.json();
          const valid = (data || []).filter(item => item.image_path);
          setItems(valid);
          setFilteredItems(valid);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchGallery();
  }, []);

  const handleFilter = (category) => {
    setActiveCategory(category);
    if (category === 'all') {
      setFilteredItems(items);
    } else {
      setFilteredItems(items.filter(item => (item.vehicle_type || '').toLowerCase().includes(category.toLowerCase())));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Category Filters */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <i className="fas fa-images text-primary"></i> Accident Evidence Gallery
            </h3>
            <p className="text-xs text-gray-400 mt-1">
              High-resolution annotated snapshots captured at the exact moment of collision.
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {['all', 'car', 'truck', 'bus', 'motorcycle'].map((cat) => (
              <button
                key={cat}
                onClick={() => handleFilter(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition ${
                  activeCategory === cat
                    ? 'bg-primary text-white shadow-md shadow-primary/20'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Image Grid */}
      {loading ? (
        <div className="card p-12 text-center text-gray-400 rounded-2xl bg-white dark:bg-gray-800">
          <i className="fas fa-spinner animate-spin text-2xl mb-2 block text-primary"></i>
          Loading accident evidence gallery...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="card p-12 text-center text-gray-400 italic rounded-2xl bg-white dark:bg-gray-800">
          No accident snapshots found in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              onClick={() => openLightbox(`/accident_frames/${item.image_path}`)}
              className="gallery-item group rounded-2xl overflow-hidden bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm hover:shadow-xl transition-all cursor-pointer flex flex-col"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                <img
                  src={`/accident_frames/${item.image_path}`}
                  alt={`Accident ${item.id}`}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[11px] font-bold bg-black/60 text-white backdrop-blur-sm">
                  {Math.round((item.confidence || 0) * 100)}% Match
                </div>
              </div>

              <div className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-gray-900 dark:text-white capitalize truncate">
                    {item.vehicle_type || 'Vehicle Collision'}
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Frame #{item.frame_number}
                  </div>
                </div>
                <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs group-hover:bg-primary group-hover:text-white transition-colors">
                  <i className="fas fa-expand-alt"></i>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
