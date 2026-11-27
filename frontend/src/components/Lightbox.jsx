import React from 'react';
import { useApp } from '../contexts/AppContext';

export default function Lightbox() {
  const { lightboxSrc, closeLightbox } = useApp();

  if (!lightboxSrc) return null;

  return (
    <div
      id="lightbox"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md animate-fade-in p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeLightbox();
      }}
    >
      <div className="relative max-w-5xl max-h-[90vh] flex flex-col items-center">
        <button
          onClick={closeLightbox}
          className="absolute -top-12 right-0 text-white hover:text-red-400 text-2xl p-2 transition-colors"
          title="Close"
        >
          <i className="fas fa-times"></i>
        </button>
        <img
          src={lightboxSrc}
          alt="Accident Frame"
          className="max-w-[92vw] max-h-[85vh] object-contain rounded-xl shadow-2xl border border-gray-700"
        />
        <div className="mt-3 text-center text-sm text-gray-300">
          Click outside or close button to dismiss
        </div>
      </div>
    </div>
  );
}
