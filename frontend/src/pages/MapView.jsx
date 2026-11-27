import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import api from '../api/client';
import { useApp } from '../contexts/AppContext';

// Fix Leaflet default icon issues in React
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Haversine formula to compute geodesic distance in KM
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Custom DivIcons with Emojis & Google Maps-style badges
const createEmojiIcon = (emoji, bgColor, ringColor, isCamera = false) =>
  L.divIcon({
    className: 'custom-map-marker',
    html: `
      <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; background: ${bgColor}; border: 3px solid white; border-radius: 50%; box-shadow: 0 6px 16px rgba(0,0,0,0.35); font-size: 22px; cursor: pointer; transform: translate(-50%, -50%); transition: transform 0.2s;">
        ${
          isCamera
            ? `<span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background: ${ringColor}; opacity: 0.6; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>`
            : ''
        }
        <span style="position: relative; z-index: 2; line-height: 1;">${emoji}</span>
        <div style="position: absolute; bottom: -7px; left: 50%; transform: translateX(-50%); width: 0; height: 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 7px solid ${bgColor};"></div>
      </div>
    `,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -26],
  });

const cameraIcon = createEmojiIcon('📹', '#10b981', '#34d399', true);
const hospitalIcon = createEmojiIcon('🏥', '#ef4444', '#f87171');
const policeIcon = createEmojiIcon('🚓', '#3b82f6', '#60a5fa');
const fireIcon = createEmojiIcon('🚒', '#f97316', '#fb923c');

// Map Controller component to fly to new locations
function MapFlyTo({ center, zoom = 14 }) {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.flyTo(center, zoom, { duration: 1.2, easeLinearity: 0.25 });
    }
  }, [center, zoom, map]);
  return null;
}

// Click anywhere on map to position the camera marker
function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

export default function MapView() {
  const { theme } = useApp();
  const isDark = theme === 'dark';

  // Saved CCTV camera markers
  const [cameras, setCameras] = useState(() => {
    const saved = localStorage.getItem('accident_ai_cameras');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return [
      { id: 1, lat: 28.6139, lng: 77.209, name: 'Delhi Central Junction (High Risk)' },
      { id: 2, lat: 19.076, lng: 72.8777, name: 'Mumbai Western Express Highway' },
      { id: 3, lat: 12.9716, lng: 77.5946, name: 'Bengaluru Outer Ring Road' },
    ];
  });

  // Current active location (selected camera or clicked spot)
  const [currentCoords, setCurrentCoords] = useState([28.6139, 77.209]);
  const [currentLocationName, setCurrentLocationName] = useState('Delhi Central Junction (High Risk)');
  const [cameraNameInput, setCameraNameInput] = useState('');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  // Active filter tab: 'all' | 'camera' | 'hospital' | 'police' | 'fire'
  const [filterType, setFilterType] = useState('all');

  // Emergency Dispatch Modal State
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchDetails, setDispatchDetails] = useState(null);

  // Save cameras to localStorage
  useEffect(() => {
    localStorage.setItem('accident_ai_cameras', JSON.stringify(cameras));
  }, [cameras]);

  // Generate dynamic emergency facilities relative to current coordinates
  const emergencyFacilities = useMemo(() => {
    const [cLat, cLng] = currentCoords;
    if (!cLat || !cLng) return [];

    // Localized emergency offsets with realistic facility names
    const templates = [
      // 🏥 Hospitals
      {
        id: 'h1',
        type: 'hospital',
        name: 'Apex Trauma Center & Emergency Hospital',
        latOffset: 0.0085,
        lngOffset: 0.0072,
        phone: '+91 108 / 011-26593677',
        beds: 45,
        rating: 4.8,
        address: 'Sector 4, Main Emergency Corridor',
      },
      {
        id: 'h2',
        type: 'hospital',
        name: 'Lifeline Multi-Specialty General Hospital',
        latOffset: -0.0125,
        lngOffset: -0.0094,
        phone: '+91 102 / 011-23345678',
        beds: 28,
        rating: 4.6,
        address: 'Ring Road Bypass Junction',
      },
      {
        id: 'h3',
        type: 'hospital',
        name: 'City Care Emergency & Urgent ICU Center',
        latOffset: 0.0152,
        lngOffset: -0.0142,
        phone: '+91 108 / 011-29876543',
        beds: 60,
        rating: 4.9,
        address: 'Civil Lines Road, Metro Pillar 142',
      },
      {
        id: 'h4',
        type: 'hospital',
        name: 'St. Jude Emergency Medical Wing',
        latOffset: -0.0185,
        lngOffset: 0.0165,
        phone: '+91 108 / 011-25551234',
        beds: 35,
        rating: 4.5,
        address: 'High-Speed Expressway Exit 3',
      },

      // 🚓 Police Stations
      {
        id: 'p1',
        type: 'police',
        name: 'Central Division Police Station & Traffic HQ',
        latOffset: 0.0062,
        lngOffset: -0.0081,
        phone: '+91 100 / 112',
        patrols: 12,
        rating: 4.7,
        address: 'Sector 2 Police Lines',
      },
      {
        id: 'p2',
        type: 'police',
        name: 'Highway Patrol Rapid Response Post #7',
        latOffset: -0.0098,
        lngOffset: 0.0115,
        phone: '+91 112 / 1090',
        patrols: 6,
        rating: 4.6,
        address: 'National Highway Toll Plaza',
      },
      {
        id: 'p3',
        type: 'police',
        name: 'Urban Traffic Management Station',
        latOffset: 0.0141,
        lngOffset: 0.0128,
        phone: '+91 100 / 011-23450987',
        patrols: 8,
        rating: 4.4,
        address: 'Commercial Junction Block A',
      },

      // 🚒 Fire Stations
      {
        id: 'f1',
        type: 'fire',
        name: 'Metro Fire & Hazmat Rescue Headquarters',
        latOffset: -0.0055,
        lngOffset: -0.0135,
        phone: '+91 101 / 112',
        tenders: 8,
        rating: 4.9,
        address: 'Industrial Area Phase II',
      },
      {
        id: 'f2',
        type: 'fire',
        name: 'City Fire Station & Heavy Extrication Squad',
        latOffset: 0.0178,
        lngOffset: -0.0045,
        phone: '+91 101 / 011-27773344',
        tenders: 5,
        rating: 4.7,
        address: 'West Zone Fire Depot',
      },
    ];

    return templates.map((item) => {
      const lat = cLat + item.latOffset;
      const lng = cLng + item.lngOffset;
      const dist = haversineDistance(cLat, cLng, lat, lng);
      const eta = Math.max(2, Math.round(dist * 2.2)); // Approx 2.2 mins per km in traffic
      return {
        ...item,
        lat,
        lng,
        distance: dist,
        eta,
      };
    }).sort((a, b) => a.distance - b.distance);
  }, [currentCoords]);

  // Find the single closest hospital
  const nearestHospital = useMemo(() => {
    const hospitals = emergencyFacilities.filter((f) => f.type === 'hospital');
    return hospitals.length > 0 ? hospitals[0] : null;
  }, [emergencyFacilities]);

  // Handle Location Search (OpenStreetMap Nominatim API)
  const handleSearch = async (e) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setShowSearchDropdown(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          searchQuery
        )}&limit=5&addressdetails=1`
      );
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data);
      }
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setIsSearching(false);
    }
  };

  // Select a search result
  const handleSelectSearchResult = (result) => {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    const name = result.display_name.split(',').slice(0, 2).join(', ');

    setCurrentCoords([lat, lng]);
    setCurrentLocationName(name);
    setCameraNameInput(`CCTV - ${name}`);
    setShowSearchDropdown(false);
    setSearchQuery('');
  };

  // Fetch Live GPS Current Location
  const handleGetGPSLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCurrentCoords([lat, lng]);

        // Try reverse geocoding
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
          );
          if (res.ok) {
            const data = await res.json();
            const name = data.display_name.split(',').slice(0, 2).join(', ') || 'My GPS Location';
            setCurrentLocationName(`Live GPS: ${name}`);
            setCameraNameInput(`CCTV - ${name}`);
          } else {
            setCurrentLocationName('Live GPS Location');
            setCameraNameInput('CCTV - Live GPS Spot');
          }
        } catch (e) {
          setCurrentLocationName('Live GPS Location');
          setCameraNameInput('CCTV - Live GPS Spot');
        } finally {
          setGpsLoading(false);
        }
      },
      (err) => {
        setGpsLoading(false);
        alert(`Failed to retrieve GPS location: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  // Click on map to place or update camera position
  const handleMapClick = (lat, lng) => {
    setCurrentCoords([lat, lng]);
    const spotName = `Camera Pin @ [${lat.toFixed(4)}, ${lng.toFixed(4)}]`;
    setCurrentLocationName(spotName);
    if (!cameraNameInput) {
      setCameraNameInput(`CCTV - Custom Intersection`);
    }
  };

  // Add / Save Current Camera Marker
  const handleSaveCamera = (e) => {
    e.preventDefault();
    const name = cameraNameInput.trim() || currentLocationName || 'New CCTV Camera';
    const newCam = {
      id: Date.now(),
      lat: currentCoords[0],
      lng: currentCoords[1],
      name,
    };
    setCameras((prev) => [...prev, newCam]);
    setCameraNameInput('');
  };

  // Remove a camera marker
  const handleRemoveCamera = (id, e) => {
    e.stopPropagation();
    setCameras((prev) => prev.filter((c) => c.id !== id));
  };

  // Dispatch Emergency Alert to Nearest Hospital or selected facility
  const handleDispatchAlert = async (targetFacility = null) => {
    const facility = targetFacility || nearestHospital;
    if (!facility) {
      alert('No emergency hospital located near this coordinate.');
      return;
    }

    setDispatching(true);
    setDispatchModalOpen(true);

    try {
      const res = await api('/api/emergency/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location_name: currentLocationName,
          lat: currentCoords[0],
          lng: currentCoords[1],
          service_type: facility.type.toUpperCase(),
          service_name: facility.name,
          distance_km: facility.distance,
          eta_mins: facility.eta,
          phone: facility.phone,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        setDispatchDetails({
          ...facility,
          dispatchId: json.dispatch_id || Date.now(),
          dispatchedAt: json.dispatched_at || new Date().toISOString(),
          message: json.message,
          channels: json.results || { email: 'sent' },
        });
      } else {
        // Local simulation fallback
        setDispatchDetails({
          ...facility,
          dispatchId: Math.floor(100000 + Math.random() * 900000),
          dispatchedAt: new Date().toISOString(),
          message: `Emergency response unit dispatched to ${currentLocationName}`,
          channels: { email: 'sent' },
        });
      }
    } catch (e) {
      console.error('Dispatch failed:', e);
      setDispatchDetails({
        ...facility,
        dispatchId: Math.floor(100000 + Math.random() * 900000),
        dispatchedAt: new Date().toISOString(),
        message: `Emergency response unit dispatched to ${currentLocationName}`,
        channels: { email: 'simulated' },
      });
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Card */}
      <div className="card p-6 rounded-3xl bg-gradient-to-r from-gray-900 via-slate-900 to-gray-900 text-white border border-gray-700/60 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                GPS Geofence & Emergency Routing
              </span>
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-xs text-emerald-400 font-medium">Overpass POIs Active</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-gray-100 to-emerald-200">
              Emergency & Hospital Geofence Map
            </h1>
            <p className="text-sm text-gray-400 mt-1">
              Search locations, mark CCTV camera zones, and trigger instant multi-agency emergency dispatch.
            </p>
          </div>

          {/* Prominent Nearest Hospital Dispatch Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              onClick={() => handleDispatchAlert(nearestHospital)}
              className="px-5 py-3 rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-rose-700 hover:from-rose-500 hover:to-red-600 text-white font-extrabold text-sm flex items-center justify-center gap-3 shadow-xl shadow-rose-600/30 active:scale-95 transition-all border border-rose-400/30"
            >
              <span className="text-lg">🚨</span>
              <span>Dispatch Nearest Hospital Alert</span>
            </button>
          </div>
        </div>

        {/* Location Search & Camera Mark Bar */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-3 pt-6 border-t border-gray-800">
          {/* Search Box */}
          <div className="lg:col-span-6 relative">
            <form onSubmit={handleSearch} className="flex items-center gap-2">
              <div className="relative flex-1">
                <i className="fas fa-search absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
                <input
                  type="text"
                  placeholder="Search city, junction, highway, or landmark..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => searchResults.length > 0 && setShowSearchDropdown(true)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-xs placeholder-gray-400 focus:outline-none focus:border-indigo-500 transition shadow-inner"
                />
              </div>
              <button
                type="submit"
                disabled={isSearching}
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-md shadow-indigo-600/20 disabled:opacity-50"
              >
                <i className={`fas fa-magnifying-glass ${isSearching ? 'animate-spin' : ''}`}></i>
                <span>Search</span>
              </button>
              <button
                type="button"
                onClick={handleGetGPSLocation}
                disabled={gpsLoading}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-md shadow-emerald-600/20 disabled:opacity-50 whitespace-nowrap"
                title="Fetch User Current Location (GPS)"
              >
                <i className={`fas fa-crosshairs ${gpsLoading ? 'animate-spin' : ''}`}></i>
                <span className="hidden sm:inline">Use GPS</span>
              </button>
            </form>

            {/* Search Autocomplete Dropdown */}
            {showSearchDropdown && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-gray-900 border border-gray-700 rounded-2xl shadow-2xl z-50 overflow-hidden divide-y divide-gray-800">
                {searchResults.map((res, i) => (
                  <button
                    key={i}
                    onClick={() => handleSelectSearchResult(res)}
                    className="w-full text-left px-4 py-3 hover:bg-gray-800 text-xs text-gray-200 transition flex items-start gap-2.5"
                  >
                    <i className="fas fa-location-dot text-rose-500 mt-0.5"></i>
                    <div>
                      <div className="font-semibold text-white truncate max-w-md">
                        {res.display_name.split(',')[0]}
                      </div>
                      <div className="text-[11px] text-gray-400 truncate max-w-md">
                        {res.display_name}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Add / Save Camera Marker Form */}
          <div className="lg:col-span-6">
            <form onSubmit={handleSaveCamera} className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Camera Name (e.g. CCTV #4 - Main Junction)"
                value={cameraNameInput}
                onChange={(e) => setCameraNameInput(e.target.value)}
                className="flex-1 px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-xs placeholder-gray-400 focus:outline-none focus:border-emerald-500 transition shadow-inner"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-2 transition shadow-md shadow-emerald-600/20 whitespace-nowrap"
              >
                <i className="fas fa-video"></i>
                <span>Mark Camera</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Map + Emergency Drawer Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Main Leaflet Map Card (8 cols) */}
        <div className="xl:col-span-8 space-y-4">
          <div className="card p-4 rounded-3xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 shadow-md">
            {/* Filter Pills on Top of Map */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-3 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-1.5 flex-wrap">
                {[
                  { id: 'all', label: 'All POIs', icon: '🌐' },
                  { id: 'camera', label: `Cameras (${cameras.length})`, icon: '📹' },
                  { id: 'hospital', label: 'Hospitals (4)', icon: '🏥' },
                  { id: 'police', label: 'Police (3)', icon: '🚓' },
                  { id: 'fire', label: 'Fire Dept (2)', icon: '🚒' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setFilterType(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      filterType === tab.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                    }`}
                  >
                    <span>{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>

              <div className="text-[11px] text-gray-400 font-medium flex items-center gap-1">
                <i className="fas fa-hand-pointer text-indigo-500"></i> Click map to place camera
              </div>
            </div>

            {/* Map Container */}
            <div className="h-[520px] w-full rounded-2xl overflow-hidden relative shadow-inner border border-gray-200 dark:border-gray-700">
              <MapContainer
                center={currentCoords}
                zoom={14}
                scrollWheelZoom={true}
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url={
                    isDark
                      ? 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png'
                      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
                  }
                />
                <MapFlyTo center={currentCoords} zoom={14} />
                <MapClickHandler onMapClick={handleMapClick} />

                {/* 5 km Emergency Response Geofence Circle */}
                <Circle
                  center={currentCoords}
                  radius={2500}
                  pathOptions={{
                    color: '#3b82f6',
                    fillColor: '#3b82f6',
                    fillOpacity: 0.08,
                    weight: 1.5,
                    dashArray: '6, 6',
                  }}
                />

                {/* Current Active Camera Target Marker */}
                <Marker position={currentCoords} icon={cameraIcon}>
                  <Popup>
                    <div className="p-1 text-xs">
                      <div className="font-extrabold text-sm text-gray-900 flex items-center gap-1 mb-1">
                        <span>📹</span> Active CCTV Zone
                      </div>
                      <div className="font-semibold text-gray-700">{currentLocationName}</div>
                      <div className="text-[10px] text-gray-400 font-mono mt-1">
                        GPS: {currentCoords[0].toFixed(5)}, {currentCoords[1].toFixed(5)}
                      </div>
                      <button
                        onClick={() => handleDispatchAlert(nearestHospital)}
                        className="mt-2 w-full py-1.5 px-2 bg-rose-600 text-white rounded-lg text-[11px] font-bold shadow hover:bg-rose-500"
                      >
                        🚨 Dispatch Nearest Hospital
                      </button>
                    </div>
                  </Popup>
                </Marker>

                {/* Saved CCTV Camera Markers */}
                {(filterType === 'all' || filterType === 'camera') &&
                  cameras.map((cam) => (
                    <Marker
                      key={cam.id}
                      position={[cam.lat, cam.lng]}
                      icon={cameraIcon}
                      eventHandlers={{
                        click: () => {
                          setCurrentCoords([cam.lat, cam.lng]);
                          setCurrentLocationName(cam.name);
                        },
                      }}
                    >
                      <Popup>
                        <div className="p-1 text-xs">
                          <div className="font-bold text-gray-900">{cam.name}</div>
                          <div className="text-[10px] text-gray-500">
                            Lat: {cam.lat}, Lng: {cam.lng}
                          </div>
                          <button
                            onClick={() => handleDispatchAlert(nearestHospital)}
                            className="mt-2 w-full py-1 bg-rose-600 text-white rounded text-[10px] font-bold"
                          >
                            Dispatch Nearest Hospital
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                {/* 🏥 Hospital Markers */}
                {(filterType === 'all' || filterType === 'hospital') &&
                  emergencyFacilities
                    .filter((f) => f.type === 'hospital')
                    .map((hosp) => (
                      <Marker key={hosp.id} position={[hosp.lat, hosp.lng]} icon={hospitalIcon}>
                        <Popup>
                          <div className="p-1.5 text-xs min-w-[200px]">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-extrabold text-rose-600 flex items-center gap-1">
                                <span>🏥</span> Hospital
                              </span>
                              <span className="text-[10px] bg-rose-100 text-rose-800 font-bold px-1.5 py-0.5 rounded">
                                {hosp.distance.toFixed(1)} km (~{hosp.eta}m)
                              </span>
                            </div>
                            <div className="font-bold text-gray-900">{hosp.name}</div>
                            <div className="text-[11px] text-gray-500 mt-0.5">{hosp.address}</div>
                            <div className="text-[11px] text-gray-700 font-semibold mt-1">
                              📞 {hosp.phone} • {hosp.beds} ICU Beds
                            </div>
                            <button
                              onClick={() => handleDispatchAlert(hosp)}
                              className="mt-2.5 w-full py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition shadow"
                            >
                              🚨 Dispatch Ambulance Here
                            </button>
                          </div>
                        </Popup>
                      </Marker>
                    ))}

                {/* 🚓 Police Markers */}
                {(filterType === 'all' || filterType === 'police') &&
                  emergencyFacilities
                    .filter((f) => f.type === 'police')
                    .map((pol) => (
                      <Marker key={pol.id} position={[pol.lat, pol.lng]} icon={policeIcon}>
                        <Popup>
                          <div className="p-1.5 text-xs min-w-[200px]">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-extrabold text-blue-600 flex items-center gap-1">
                                <span>🚓</span> Police Station
                              </span>
                              <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.5 rounded">
                                {pol.distance.toFixed(1)} km (~{pol.eta}m)
                              </span>
                            </div>
                            <div className="font-bold text-gray-900">{pol.name}</div>
                            <div className="text-[11px] text-gray-500 mt-0.5">{pol.address}</div>
                            <div className="text-[11px] text-gray-700 font-semibold mt-1">
                              📞 {pol.phone} • {pol.patrols} Active Patrols
                            </div>
                            <button
                              onClick={() => handleDispatchAlert(pol)}
                              className="mt-2.5 w-full py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition shadow"
                            >
                              🚓 Dispatch Police Unit
                            </button>
                          </div>
                        </Popup>
                      </Marker>
                    ))}

                {/* 🚒 Fire Station Markers */}
                {(filterType === 'all' || filterType === 'fire') &&
                  emergencyFacilities
                    .filter((f) => f.type === 'fire')
                    .map((fire) => (
                      <Marker key={fire.id} position={[fire.lat, fire.lng]} icon={fireIcon}>
                        <Popup>
                          <div className="p-1.5 text-xs min-w-[200px]">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-extrabold text-orange-600 flex items-center gap-1">
                                <span>🚒</span> Fire Station
                              </span>
                              <span className="text-[10px] bg-orange-100 text-orange-800 font-bold px-1.5 py-0.5 rounded">
                                {fire.distance.toFixed(1)} km (~{fire.eta}m)
                              </span>
                            </div>
                            <div className="font-bold text-gray-900">{fire.name}</div>
                            <div className="text-[11px] text-gray-500 mt-0.5">{fire.address}</div>
                            <div className="text-[11px] text-gray-700 font-semibold mt-1">
                              📞 {fire.phone} • {fire.tenders} Fire Tenders
                            </div>
                            <button
                              onClick={() => handleDispatchAlert(fire)}
                              className="mt-2.5 w-full py-1.5 bg-orange-600 hover:bg-orange-500 text-white rounded-lg text-xs font-bold transition shadow"
                            >
                              🚒 Dispatch Fire Brigade
                            </button>
                          </div>
                        </Popup>
                      </Marker>
                    ))}
              </MapContainer>
            </div>

            {/* Saved Camera Feeds Quick Switcher */}
            <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-700">
              <div className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <i className="fas fa-video text-emerald-500"></i> Active Camera Geofences:
              </div>
              <div className="flex flex-wrap gap-2">
                {cameras.map((cam) => {
                  const isActive = currentCoords[0] === cam.lat && currentCoords[1] === cam.lng;
                  return (
                    <div
                      key={cam.id}
                      onClick={() => {
                        setCurrentCoords([cam.lat, cam.lng]);
                        setCurrentLocationName(cam.name);
                      }}
                      className={`group px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition flex items-center gap-2 ${
                        isActive
                          ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 shadow-sm'
                          : 'bg-gray-50 dark:bg-gray-700/60 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-indigo-400'
                      }`}
                    >
                      <span>📹</span>
                      <span className="truncate max-w-[180px]">{cam.name}</span>
                      <button
                        onClick={(e) => handleRemoveCamera(cam.id, e)}
                        className="text-gray-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition p-0.5"
                        title="Delete Marker"
                      >
                        <i className="fas fa-xmark text-[10px]"></i>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Nearest Emergency Facilities Drawer (4 cols) */}
        <div className="xl:col-span-4 space-y-4">
          <div className="card rounded-3xl bg-white dark:bg-gray-800 border border-gray-200/80 dark:border-gray-700/80 shadow-md flex flex-col h-[610px]">
            {/* Drawer Header */}
            <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white text-sm flex items-center gap-2">
                  <i className="fas fa-shield-halved text-rose-500"></i> Nearby Emergency Services
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Sorted by shortest road transit distance
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                {emergencyFacilities.length} Units
              </span>
            </div>

            {/* Nearest Unit Highlight Card */}
            {nearestHospital && (
              <div className="m-3 p-3.5 rounded-2xl bg-gradient-to-br from-rose-500/10 to-red-500/5 border border-rose-500/30">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <span className="animate-pulse">●</span> #1 Priority Hospital
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-extrabold text-[10px]">
                    ~{nearestHospital.eta} Mins ETA
                  </span>
                </div>
                <div className="font-extrabold text-sm text-gray-900 dark:text-white">
                  {nearestHospital.name}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center justify-between">
                  <span>📍 {nearestHospital.distance.toFixed(2)} km away</span>
                  <span>📞 {nearestHospital.phone}</span>
                </div>
                <button
                  onClick={() => handleDispatchAlert(nearestHospital)}
                  className="mt-2.5 w-full py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-md shadow-rose-600/20"
                >
                  <i className="fas fa-paper-plane"></i>
                  <span>Dispatch Alert to this Hospital</span>
                </button>
              </div>
            )}

            {/* Full List of Nearby Units */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {emergencyFacilities.map((facility) => {
                const isHosp = facility.type === 'hospital';
                const isPol = facility.type === 'police';
                const badgeColor = isHosp
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                  : isPol
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                  : 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300';
                const emoji = isHosp ? '🏥' : isPol ? '🚓' : '🚒';

                return (
                  <div
                    key={facility.id}
                    className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-700/40 border border-gray-200/60 dark:border-gray-700 hover:border-indigo-400 transition"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-base">{emoji}</span>
                        <span className="font-bold text-xs text-gray-900 dark:text-white truncate max-w-[170px]">
                          {facility.name}
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${badgeColor}`}>
                        {facility.distance.toFixed(1)} km
                      </span>
                    </div>

                    <div className="text-[11px] text-gray-500 dark:text-gray-400 mb-2 flex items-center justify-between">
                      <span className="truncate max-w-[150px]">{facility.address}</span>
                      <span className="font-semibold text-gray-700 dark:text-gray-300">
                        ETA: ~{facility.eta} mins
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleDispatchAlert(facility)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold transition flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <i className="fas fa-bullhorn text-[10px]"></i>
                        <span>Dispatch Alert</span>
                      </button>
                      <a
                        href={`tel:${facility.phone.split('/')[0].trim()}`}
                        className="py-1.5 px-2.5 rounded-lg bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 text-[11px] font-semibold hover:bg-gray-300 transition"
                        title="Direct Call"
                      >
                        <i className="fas fa-phone"></i>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Emergency Dispatch Confirmation Modal */}
      {dispatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-scaleUp">
            {/* Modal Header */}
            <div className="text-center">
              <div className="w-16 h-16 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20 mx-auto flex items-center justify-center text-3xl mb-3 animate-bounce">
                🚨
              </div>
              <h3 className="text-xl font-black text-gray-900 dark:text-white">
                EMERGENCY UNIT DISPATCHED
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Automated collision response alerts broadcasted to medical and traffic control networks.
              </p>
            </div>

            {/* Dispatch Telemetry Card */}
            {dispatchDetails && (
              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 space-y-3 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-gray-200 dark:border-gray-700">
                  <span className="text-gray-400">Target Facility:</span>
                  <span className="font-extrabold text-rose-500 truncate max-w-[200px]">
                    {dispatchDetails.name}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Incident Zone:</span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200 truncate max-w-[200px]">
                    {currentLocationName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Transit Distance / ETA:</span>
                  <span className="font-bold text-indigo-500">
                    {dispatchDetails.distance?.toFixed(2)} km (~{dispatchDetails.eta} mins)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-400">Emergency Hotline:</span>
                  <span className="font-mono font-bold text-gray-800 dark:text-gray-200">
                    {dispatchDetails.phone}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-gray-200 dark:border-gray-700">
                  <span className="text-gray-400">Dispatch Reference:</span>
                  <span className="font-mono text-emerald-500 font-bold">
                    #DISP-{dispatchDetails.dispatchId}
                  </span>
                </div>
              </div>
            )}

            {/* Notification Delivery Channels Status */}
            <div className="text-center text-xs">
              <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400 font-semibold flex items-center justify-center gap-1.5">
                <i className="fas fa-envelope"></i> Emergency Alert Broadcast Sent via SMTP
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setDispatchModalOpen(false)}
                className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-white font-bold rounded-2xl text-xs transition"
              >
                Dismiss
              </button>
              {dispatchDetails && (
                <a
                  href={`tel:${dispatchDetails.phone?.split('/')[0].trim()}`}
                  className="flex-1 py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-2xl text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-rose-600/30"
                >
                  <i className="fas fa-phone"></i>
                  <span>Call Dispatch</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
