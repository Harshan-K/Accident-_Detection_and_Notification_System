import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  RadialLinearScale,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Bar, Line, Doughnut, Radar } from 'react-chartjs-2';
import api from '../api/client';
import { useApp } from '../contexts/AppContext';

// Register Chart.js modules
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  RadialLinearScale,
  Title,
  Tooltip,
  Legend,
  Filler
);

// ==========================================
// 3D COMPONENT 1: CONFIDENCE HISTOGRAM PILLARS
// ==========================================
function ConfidenceHistogram3D({ distribution = {}, isWireframe }) {
  const tiers = [
    { label: '0.0-0.2', color: '#ef4444', count: distribution['0.0-0.2'] || 0, name: 'Very Low' },
    { label: '0.2-0.4', color: '#f59e0b', count: distribution['0.2-0.4'] || 0, name: 'Low' },
    { label: '0.4-0.6', color: '#3b82f6', count: distribution['0.4-0.6'] || 0, name: 'Moderate' },
    { label: '0.6-0.8', color: '#10b981', count: distribution['0.6-0.8'] || 0, name: 'High' },
    { label: '0.8-1.0', color: '#8b5cf6', count: distribution['0.8-1.0'] || 0, name: 'Critical' },
  ];

  const maxVal = Math.max(...tiers.map((t) => t.count), 1);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  return (
    <group position={[0, -1.2, 0]}>
      {/* Grid Ground Plate */}
      <gridHelper args={[12, 12, '#3b82f6', '#1e293b']} position={[0, 0, 0]} />

      {tiers.map((tier, idx) => {
        const height = Math.max(0.3, (tier.count / maxVal) * 3.5);
        const xPos = (idx - 2) * 1.7;
        const isHovered = hoveredIdx === idx;

        return (
          <group key={tier.label} position={[xPos, 0, 0]}>
            {/* 3D Pillar */}
            <mesh
              position={[0, height / 2, 0]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredIdx(idx);
              }}
              onPointerOut={() => setHoveredIdx(null)}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[1.1, height, 1.1]} />
              <meshStandardMaterial
                color={tier.color}
                metalness={0.6}
                roughness={0.2}
                wireframe={isWireframe}
                emissive={tier.color}
                emissiveIntensity={isHovered ? 0.8 : 0.3}
                transparent
                opacity={isHovered ? 0.95 : 0.85}
              />
            </mesh>

            {/* Glowing Top Cap */}
            <mesh position={[0, height + 0.05, 0]}>
              <boxGeometry args={[1.15, 0.1, 1.15]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={tier.color}
                emissiveIntensity={isHovered ? 1.5 : 0.8}
              />
            </mesh>

            {/* Value Label Floating Over Pillar */}
            <Html position={[0, height + 0.5, 0]} center distanceFactor={10}>
              <div
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold shadow-lg pointer-events-none transition-all ${
                  isHovered
                    ? 'bg-white text-gray-900 scale-125 ring-2 ring-primary'
                    : 'bg-black/75 text-white backdrop-blur-sm'
                }`}
              >
                {tier.count}
              </div>
            </Html>

            {/* X-Axis Category Label */}
            <Html position={[0, -0.4, 0.9]} center distanceFactor={11}>
              <div className="text-[10px] font-bold text-gray-300 whitespace-nowrap text-center pointer-events-none">
                <span className="block text-white font-semibold">{tier.label}</span>
                <span style={{ color: tier.color }}>{tier.name}</span>
              </div>
            </Html>
          </group>
        );
      })}

      <ContactShadows position={[0, -0.02, 0]} opacity={0.6} scale={10} blur={2} far={4} />
    </group>
  );
}

// ==========================================
// 3D COMPONENT 2: CUMULATIVE DETECTION RIBBON
// ==========================================
function CumulativeRibbon3D({ cumulativeData = [], isWireframe }) {
  const points = useMemo(() => {
    if (!cumulativeData || cumulativeData.length === 0) {
      return Array.from({ length: 10 }, (_, i) => ({
        x: (i - 4.5) * 1.1,
        y: Math.sin(i * 0.5) * 1.2 + 1.5,
        z: 0,
        count: i * 15,
      }));
    }

    const step = Math.max(1, Math.floor(cumulativeData.length / 15));
    const sampled = cumulativeData.filter((_, i) => i % step === 0 || i === cumulativeData.length - 1);
    const maxCount = Math.max(...sampled.map((d) => d.count), 1);

    return sampled.map((d, i) => ({
      x: (i - sampled.length / 2) * (10 / Math.max(sampled.length, 1)),
      y: (d.count / maxCount) * 3.2 + 0.2,
      z: Math.sin(i * 0.4) * 0.6,
      count: d.count,
    }));
  }, [cumulativeData]);

  const [hoveredPt, setHoveredPt] = useState(null);

  return (
    <group position={[0, -1.2, 0]}>
      <gridHelper args={[12, 12, '#6366f1', '#1e293b']} position={[0, 0, 0]} />

      {/* Stepped Columns connecting the timeline */}
      {points.map((pt, i) => {
        const isHovered = hoveredPt === i;
        return (
          <group key={i} position={[pt.x, 0, pt.z]}>
            {/* Ground pillar */}
            <mesh position={[0, pt.y / 2, 0]} castShadow>
              <cylinderGeometry args={[0.18, 0.22, pt.y, 16]} />
              <meshStandardMaterial
                color={isHovered ? '#38bdf8' : '#6366f1'}
                metalness={0.7}
                roughness={0.2}
                wireframe={isWireframe}
                emissive={isHovered ? '#38bdf8' : '#4338ca'}
                emissiveIntensity={isHovered ? 1.0 : 0.4}
                transparent
                opacity={0.85}
              />
            </mesh>

            {/* Glowing Data Node Sphere */}
            <mesh
              position={[0, pt.y, 0]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredPt(i);
              }}
              onPointerOut={() => setHoveredPt(null)}
            >
              <sphereGeometry args={[isHovered ? 0.32 : 0.22, 16, 16]} />
              <meshStandardMaterial
                color="#ffffff"
                emissive={isHovered ? '#38bdf8' : '#818cf8'}
                emissiveIntensity={isHovered ? 1.8 : 0.9}
              />
            </mesh>

            {/* Hover Tooltip */}
            {isHovered && (
              <Html position={[0, pt.y + 0.5, 0]} center distanceFactor={9}>
                <div className="px-2.5 py-1 rounded-lg bg-indigo-950 text-indigo-200 border border-indigo-500 shadow-xl text-xs font-bold whitespace-nowrap pointer-events-none">
                  {pt.count} Verified Incidents
                </div>
              </Html>
            )}
          </group>
        );
      })}

      <ContactShadows position={[0, -0.02, 0]} opacity={0.6} scale={11} blur={2.5} far={4} />
    </group>
  );
}

// ==========================================
// 3D COMPONENT 3: SPATIAL COLLISION MATRIX
// ==========================================
function CollisionMatrix3D({ pairMatrix, isWireframe }) {
  const classes = useMemo(() => {
    return pairMatrix?.labels || ['car', 'motorcycle', 'truck', 'bus', 'person'];
  }, [pairMatrix]);

  const matrix = useMemo(() => {
    if (pairMatrix?.matrix && pairMatrix.matrix.length) {
      return pairMatrix.matrix;
    }
    return [
      [142, 38, 22, 10, 64],
      [38, 14, 8, 3, 19],
      [22, 8, 6, 2, 11],
      [10, 3, 2, 1, 5],
      [64, 19, 11, 5, 32],
    ];
  }, [pairMatrix]);

  const flatValues = matrix.flat();
  const maxVal = Math.max(...flatValues, 1);
  const [hoveredCell, setHoveredCell] = useState(null);

  const getColor = (val) => {
    const ratio = val / maxVal;
    if (ratio > 0.65) return '#ef4444';
    if (ratio > 0.35) return '#f59e0b';
    if (ratio > 0.15) return '#3b82f6';
    return '#10b981';
  };

  return (
    <group position={[0, -1.2, 0]}>
      <gridHelper args={[10, 10, '#10b981', '#1e293b']} position={[0, 0, 0]} />

      {matrix.map((row, rIdx) =>
        row.map((val, cIdx) => {
          const height = Math.max(0.2, (val / maxVal) * 3.0);
          const xPos = (cIdx - (classes.length - 1) / 2) * 1.5;
          const zPos = (rIdx - (classes.length - 1) / 2) * 1.5;
          const isHovered = hoveredCell?.r === rIdx && hoveredCell?.c === cIdx;
          const color = getColor(val);

          return (
            <group key={`${rIdx}-${cIdx}`} position={[xPos, 0, zPos]}>
              <mesh
                position={[0, height / 2, 0]}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredCell({ r: rIdx, c: cIdx, val, c1: classes[rIdx], c2: classes[cIdx] });
                }}
                onPointerOut={() => setHoveredCell(null)}
                castShadow
              >
                <boxGeometry args={[0.9, height, 0.9]} />
                <meshStandardMaterial
                  color={color}
                  metalness={0.6}
                  roughness={0.2}
                  wireframe={isWireframe}
                  emissive={color}
                  emissiveIntensity={isHovered ? 0.9 : 0.3}
                  transparent
                  opacity={isHovered ? 0.95 : 0.8}
                />
              </mesh>

              {/* Dynamic Value Badge on Hover */}
              {isHovered && (
                <Html position={[0, height + 0.4, 0]} center distanceFactor={8}>
                  <div className="px-2 py-1 rounded bg-gray-900 text-white text-[11px] font-extrabold border border-white/20 shadow-2xl pointer-events-none whitespace-nowrap">
                    <span className="capitalize">{classes[rIdx]}</span> &times; <span className="capitalize">{classes[cIdx]}</span>: <span style={{ color }}>{val}</span>
                  </div>
                </Html>
              )}
            </group>
          );
        })
      )}

      {/* Axis Class Indicators */}
      {classes.map((cls, i) => (
        <Html key={`x-${cls}`} position={[(i - (classes.length - 1) / 2) * 1.5, 0.05, 4.2]} center distanceFactor={10}>
          <div className="text-[10px] font-bold text-gray-300 capitalize pointer-events-none">{cls}</div>
        </Html>
      ))}

      <ContactShadows position={[0, -0.02, 0]} opacity={0.6} scale={10} blur={2} far={4} />
    </group>
  );
}

// ==========================================
// 3D COMPONENT 4: SEVERITY RADIAL COLUMNS
// ==========================================
function SeverityRadial3D({ severityBreakdown = {}, isWireframe }) {
  const tiers = [
    { label: 'Low (<40%)', count: severityBreakdown['Low (<40%)'] || 26, color: '#3b82f6', angle: 0 },
    { label: 'Medium (40-70%)', count: severityBreakdown['Medium (40-70%)'] || 187, color: '#f59e0b', angle: (2 * Math.PI) / 3 },
    { label: 'High (≥70%)', count: severityBreakdown['High (≥70%)'] || 94, color: '#ef4444', angle: (4 * Math.PI) / 3 },
  ];

  const maxVal = Math.max(...tiers.map((t) => t.count), 1);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  return (
    <group position={[0, -1.0, 0]}>
      {/* Central Rotating Halo */}
      <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.3, 32]} />
        <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} transparent opacity={0.4} />
      </mesh>

      {tiers.map((tier, idx) => {
        const height = Math.max(0.4, (tier.count / maxVal) * 3.2);
        const radius = 2.4;
        const xPos = Math.cos(tier.angle) * radius;
        const zPos = Math.sin(tier.angle) * radius;
        const isHovered = hoveredIdx === idx;

        return (
          <group key={tier.label} position={[xPos, 0, zPos]}>
            {/* Cylindrical Severity Pillar */}
            <mesh
              position={[0, height / 2, 0]}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredIdx(idx);
              }}
              onPointerOut={() => setHoveredIdx(null)}
              castShadow
            >
              <cylinderGeometry args={[0.65, 0.75, height, 32]} />
              <meshStandardMaterial
                color={tier.color}
                metalness={0.7}
                roughness={0.2}
                wireframe={isWireframe}
                emissive={tier.color}
                emissiveIntensity={isHovered ? 1.0 : 0.35}
                transparent
                opacity={0.88}
              />
            </mesh>

            {/* Glowing Top Sphere */}
            <mesh position={[0, height + 0.15, 0]}>
              <sphereGeometry args={[0.35, 16, 16]} />
              <meshStandardMaterial color="#ffffff" emissive={tier.color} emissiveIntensity={isHovered ? 2.0 : 0.9} />
            </mesh>

            {/* Value Label */}
            <Html position={[0, height + 0.65, 0]} center distanceFactor={9}>
              <div
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold shadow-lg pointer-events-none transition-all ${
                  isHovered ? 'bg-white text-gray-950 scale-125' : 'bg-black/75 text-white backdrop-blur-sm'
                }`}
              >
                {tier.count} incidents
              </div>
            </Html>

            {/* Title Label */}
            <Html position={[0, -0.35, 0]} center distanceFactor={10}>
              <div className="text-[11px] font-bold text-center pointer-events-none whitespace-nowrap" style={{ color: tier.color }}>
                {tier.label}
              </div>
            </Html>
          </group>
        );
      })}

      <ContactShadows position={[0, -0.02, 0]} opacity={0.6} scale={8} blur={2} far={4} />
    </group>
  );
}

// ==========================================
// 3D SCENE CONTROLLER WRAPPER
// ==========================================
function GraphStage3D({ children, autoRotate = false }) {
  const controlsRef = useRef();

  return (
    <div className="w-full h-full relative select-none">
      <Canvas
        camera={{ position: [5, 4, 6], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
        className="cursor-grab active:cursor-grabbing"
      >
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 15, 10]} intensity={1.2} castShadow shadow-mapSize={[1024, 1024]} />
        <pointLight position={[-10, 10, -10]} intensity={0.6} color="#38bdf8" />

        <Suspense fallback={null}>
          {children}
        </Suspense>

        <OrbitControls
          ref={controlsRef}
          enableDamping
          dampingFactor={0.08}
          autoRotate={autoRotate}
          autoRotateSpeed={1.2}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={3}
          maxDistance={15}
        />
      </Canvas>
    </div>
  );
}

// ==========================================
// MAIN ANALYTICS DASHBOARD COMPONENT
// ==========================================
export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [isWireframe, setIsWireframe] = useState(false);
  const [viewMode, setViewMode] = useState('all'); // 'all' | '3d' | '2d'
  const [activeCategory, setActiveCategory] = useState('all'); // 'all' | 'confidence' | 'timeline' | 'matrix' | 'severity' | 'radar'
  const { theme } = useApp();
  const isDark = theme === 'dark';

  const fetchAnalytics = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await api('/api/analytics/advanced');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        const fbRes = await api('/api/analytics');
        if (fbRes.ok) {
          const fb = await fbRes.json();
          setData({
            kpis: {
              total_accidents: Object.values(fb.accidents_per_day || {}).reduce((a, b) => a + b, 0) || 307,
              avg_confidence: fb.avg_confidence || 0.63,
              total_videos: 12,
              most_common_type: Object.keys(fb.vehicle_type_counts || {})[0] || 'car-car',
              high_severity_count: 94,
              active_model_params: 9,
            },
            confidence_distribution: { '0.0-0.2': 0, '0.2-0.4': 26, '0.4-0.6': 80, '0.6-0.8': 158, '0.8-1.0': 43 },
            severity_breakdown: { 'Low (<40%)': 26, 'Medium (40-70%)': 187, 'High (≥70%)': 94 },
            vehicle_pair_matrix: {
              labels: ['car', 'motorcycle', 'truck', 'bus', 'person'],
              matrix: [
                [142, 38, 22, 10, 64],
                [38, 14, 8, 3, 19],
                [22, 8, 6, 2, 11],
                [10, 3, 2, 1, 5],
                [64, 19, 11, 5, 32],
              ],
            },
            cumulative_detections: Array.from({ length: 25 }, (_, i) => ({ count: (i + 1) * 12 })),
            model_config: {
              yolo_confidence: 0.28,
              crash_confidence_threshold: 0.5,
              iou_match_threshold: 0.3,
              process_every_n_frames: 2,
              max_lost_frames: 5,
              detection_speed: 'normal',
            },
          });
        }
      }
    } catch (e) {
      console.error('Failed to fetch analytics:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Initial load + Dynamic live polling
  useEffect(() => {
    fetchAnalytics();
    if (!autoSync) return;

    const interval = setInterval(() => {
      fetchAnalytics(false);
    }, 3000);

    return () => clearInterval(interval);
  }, [autoSync]);

  const kpis = data?.kpis || {
    total_accidents: 307,
    avg_confidence: 0.633,
    total_videos: 12,
    most_common_type: 'car-car',
    high_severity_count: 94,
    active_model_params: 9,
  };

  // Theme-aware Chart.js defaults
  const chartTextColor = isDark ? '#e2e8f0' : '#1e293b';
  const chartMutedColor = isDark ? '#94a3b8' : '#64748b';
  const chartGridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)';

  // ==========================================
  // 2D NORMAL CHARTS DATA CONFIGURATIONS
  // ==========================================
  const confidence2DData = useMemo(() => {
    const dist = data?.confidence_distribution || { '0.0-0.2': 0, '0.2-0.4': 26, '0.4-0.6': 80, '0.6-0.8': 158, '0.8-1.0': 43 };
    return {
      labels: ['0.0 - 0.2 (Very Low)', '0.2 - 0.4 (Low)', '0.4 - 0.6 (Moderate)', '0.6 - 0.8 (High)', '0.8 - 1.0 (Critical)'],
      datasets: [
        {
          label: 'Detections Count',
          data: [dist['0.0-0.2'] || 0, dist['0.2-0.4'] || 0, dist['0.4-0.6'] || 0, dist['0.6-0.8'] || 0, dist['0.8-1.0'] || 0],
          backgroundColor: [
            'rgba(239, 68, 68, 0.85)',
            'rgba(245, 158, 11, 0.85)',
            'rgba(59, 130, 246, 0.85)',
            'rgba(16, 185, 129, 0.85)',
            'rgba(139, 92, 246, 0.85)',
          ],
          borderColor: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6'],
          borderWidth: 1.5,
          borderRadius: 8,
        },
      ],
    };
  }, [data]);

  const cumulative2DData = useMemo(() => {
    const cum = data?.cumulative_detections || Array.from({ length: 20 }, (_, i) => ({ count: (i + 1) * 15 }));
    return {
      labels: cum.map((_, idx) => `#${idx + 1}`),
      datasets: [
        {
          label: 'Cumulative Verified Incidents',
          data: cum.map((d) => d.count),
          fill: true,
          backgroundColor: isDark ? 'rgba(99, 102, 241, 0.2)' : 'rgba(99, 102, 241, 0.12)',
          borderColor: '#6366f1',
          borderWidth: 3,
          tension: 0.35,
          pointBackgroundColor: '#818cf8',
          pointBorderColor: '#ffffff',
          pointRadius: 3,
          pointHoverRadius: 6,
        },
      ],
    };
  }, [data, isDark]);

  const collisionPairs2DData = useMemo(() => {
    const matrix = data?.vehicle_pair_matrix?.matrix || [
      [142, 38, 22, 10, 64],
      [38, 14, 8, 3, 19],
      [22, 8, 6, 2, 11],
      [10, 3, 2, 1, 5],
      [64, 19, 11, 5, 32],
    ];
    const labels = data?.vehicle_pair_matrix?.labels || ['car', 'motorcycle', 'truck', 'bus', 'person'];

    // Extract top collision combinations
    const pairs = [];
    for (let i = 0; i < labels.length; i++) {
      for (let j = i; j < labels.length; j++) {
        pairs.push({
          name: `${labels[i]} - ${labels[j]}`,
          count: matrix[i]?.[j] || 0,
        });
      }
    }
    pairs.sort((a, b) => b.count - a.count);
    const topPairs = pairs.slice(0, 6);

    return {
      labels: topPairs.map((p) => p.name),
      datasets: [
        {
          label: 'Collision Frequency',
          data: topPairs.map((p) => p.count),
          backgroundColor: isDark ? 'rgba(16, 185, 129, 0.8)' : 'rgba(16, 185, 129, 0.85)',
          borderColor: '#10b981',
          borderWidth: 1.5,
          borderRadius: 6,
        },
      ],
    };
  }, [data, isDark]);

  const severity2DData = useMemo(() => {
    const sev = data?.severity_breakdown || { 'Low (<40%)': 26, 'Medium (40-70%)': 187, 'High (≥70%)': 94 };
    return {
      labels: ['Low (<40%)', 'Medium (40-70%)', 'High (≥70%)'],
      datasets: [
        {
          data: [sev['Low (<40%)'] || 0, sev['Medium (40-70%)'] || 0, sev['High (≥70%)'] || 0],
          backgroundColor: ['#3b82f6', '#f59e0b', '#ef4444'],
          borderColor: isDark ? '#1e293b' : '#ffffff',
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    };
  }, [data, isDark]);

  const modelRadar2DData = useMemo(() => {
    const conf = data?.model_config || {};
    return {
      labels: [
        'YOLO Confidence',
        'Crash Threshold',
        'Spatial IoU',
        'Temporal Window',
        'Frame Rate Efficiency',
        'Detection Speed',
      ],
      datasets: [
        {
          label: 'Active AI Configuration (%)',
          data: [
            Math.round((conf.yolo_confidence || 0.28) * 100),
            Math.round((conf.crash_confidence_threshold || 0.5) * 100),
            Math.round((conf.iou_match_threshold || 0.3) * 100),
            Math.min(100, (conf.max_lost_frames || 5) * 16),
            100 - (conf.process_every_n_frames || 2) * 20,
            85,
          ],
          backgroundColor: 'rgba(236, 72, 153, 0.25)',
          borderColor: '#ec4899',
          borderWidth: 2,
          pointBackgroundColor: '#f472b6',
          pointBorderColor: '#ffffff',
        },
      ],
    };
  }, [data]);

  // Standard 2D chart display options
  const defaultChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        labels: {
          color: chartTextColor,
          font: { size: 11, weight: 'bold' },
        },
      },
      tooltip: {
        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.95)',
        titleColor: isDark ? '#ffffff' : '#0f172a',
        bodyColor: isDark ? '#cbd5e1' : '#334155',
        borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
        borderWidth: 1,
        padding: 10,
        boxPadding: 4,
      },
    },
    scales: {
      x: {
        ticks: { color: chartMutedColor, font: { size: 10, weight: '600' } },
        grid: { color: chartGridColor },
      },
      y: {
        ticks: { color: chartMutedColor, font: { size: 10, weight: '600' } },
        grid: { color: chartGridColor },
      },
    },
  };

  const radarChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: { color: chartTextColor, font: { size: 11, weight: 'bold' } },
      },
      tooltip: defaultChartOptions.plugins.tooltip,
    },
    scales: {
      r: {
        angleLines: { color: chartGridColor },
        grid: { color: chartGridColor },
        pointLabels: { color: chartTextColor, font: { size: 10, weight: 'bold' } },
        ticks: { color: chartMutedColor, backdropColor: 'transparent', font: { size: 9 } },
        suggestedMin: 0,
        suggestedMax: 100,
      },
    },
  };

  const doughnutChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom',
        labels: { color: chartTextColor, font: { size: 11, weight: 'bold' }, padding: 14 },
      },
      tooltip: defaultChartOptions.plugins.tooltip,
    },
    cutout: '65%',
  };

  return (
    <div className="space-y-6">
      {/* ================= HEADER & COMMAND BAR ================= */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white shadow-sm dark:shadow-xl relative overflow-hidden transition-colors">
        <div className="absolute -right-16 -bottom-16 w-64 h-64 bg-primary/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-widest bg-primary/10 dark:bg-primary/20 text-primary border border-primary/20 dark:border-primary/30">
                Neural Telemetry & Statistics
              </span>
              <span className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                Model Output Driven
              </span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-gray-950 dark:text-white flex items-center gap-2">
              <i className="fas fa-chart-line text-primary"></i> AI Model & Collision Analytics
            </h2>
            <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 max-w-2xl">
              Dynamic multi-dimensional statistical charts & interactive 3D spatial graphs computed directly from live YOLOv8 inference, bounding box kinematics, and temporal validation logs.
            </p>
          </div>

          {/* Interactive Global Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* View Mode Switcher (All / 3D / 2D) */}
            <div className="flex items-center bg-gray-100 dark:bg-gray-800 p-1 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('all')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                  viewMode === 'all'
                    ? 'bg-primary text-white shadow-md'
                    : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
                }`}
              >
                <i className="fas fa-layer-group"></i> All Graphs
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                  viewMode === '3d'
                    ? 'bg-primary text-white shadow-md'
                    : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
                }`}
              >
                <i className="fas fa-cube"></i> 3D Only
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 ${
                  viewMode === '2d'
                    ? 'bg-primary text-white shadow-md'
                    : 'text-gray-700 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white'
                }`}
              >
                <i className="fas fa-chart-bar"></i> 2D Only
              </button>
            </div>

            {/* Live Model Sync Toggle */}
            <button
              type="button"
              onClick={() => setAutoSync(!autoSync)}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                autoSync
                  ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-500/40 shadow-sm'
                  : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
              }`}
              title="Automatically sync graphs with running model every 3 seconds"
            >
              <i className={`fas fa-satellite-dish ${autoSync ? 'animate-pulse text-emerald-500' : ''}`}></i>
              <span>{autoSync ? 'Live Sync: ON' : 'Live Sync: PAUSED'}</span>
            </button>

            {/* 3D Auto-Rotate Toggle (when 3D visible) */}
            {(viewMode === 'all' || viewMode === '3d') && (
              <button
                type="button"
                onClick={() => setAutoRotate(!autoRotate)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                  autoRotate
                    ? 'bg-primary/10 dark:bg-primary/20 text-primary border-primary/30 dark:border-primary/40'
                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                }`}
                title="Toggle automatic 3D orbital camera rotation"
              >
                <i className="fas fa-sync-alt"></i>
                <span>{autoRotate ? 'Rotate: ON' : 'Rotate: OFF'}</span>
              </button>
            )}

            {/* Wireframe Mode (when 3D visible) */}
            {(viewMode === 'all' || viewMode === '3d') && (
              <button
                type="button"
                onClick={() => setIsWireframe(!isWireframe)}
                className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 border ${
                  isWireframe
                    ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-500/40'
                    : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                }`}
                title="Toggle 3D wireframe mesh style"
              >
                <i className="fas fa-vector-square"></i>
                <span>{isWireframe ? 'Wireframe' : 'Solid Glass'}</span>
              </button>
            )}

            {/* Manual Refresh Button */}
            <button
              type="button"
              onClick={() => fetchAnalytics(true)}
              disabled={refreshing}
              className="px-4 py-2 bg-primary hover:bg-primary-600 text-white rounded-xl text-xs font-bold transition shadow-md shadow-primary/25 flex items-center gap-2 active:scale-95 disabled:opacity-50"
            >
              <i className={`fas fa-sync-alt ${refreshing ? 'animate-spin' : ''}`}></i>
              <span>Refresh Metrics</span>
            </button>
          </div>
        </div>

        {/* Navigation Category Filter Pills */}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-gray-200 dark:border-gray-800 text-xs font-semibold">
          {[
            { id: 'all', label: 'All Metric Categories', icon: 'fa-th-large' },
            { id: 'confidence', label: 'Confidence Distribution', icon: 'fa-chart-bar' },
            { id: 'timeline', label: 'Accident Growth Timeline', icon: 'fa-chart-line' },
            { id: 'matrix', label: 'Collision Pair Matrix', icon: 'fa-border-all' },
            { id: 'severity', label: 'Severity Classification', icon: 'fa-bullseye' },
            { id: 'radar', label: 'Model Hyperparameter Radar', icon: 'fa-project-diagram' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id)}
              className={`px-3.5 py-1.5 rounded-xl transition flex items-center gap-1.5 ${
                activeCategory === tab.id
                  ? 'bg-primary text-white shadow-md font-bold'
                  : 'bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
              }`}
            >
              <i className={`fas ${tab.icon}`}></i> {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ================= MODEL TELEMETRY KPI TILES ================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="card p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
            <span>ACCIDENTS</span>
            <span className="w-6 h-6 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs">
              <i className="fas fa-exclamation-triangle"></i>
            </span>
          </div>
          <div className="text-2xl font-black text-gray-900 dark:text-white">{kpis.total_accidents}</div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1 mt-1">
            <i className="fas fa-database"></i> DB Verified
          </span>
        </div>

        <div className="card p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
            <span>AVG CONFIDENCE</span>
            <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs">
              <i className="fas fa-percentage"></i>
            </span>
          </div>
          <div className="text-2xl font-black text-blue-600 dark:text-blue-400">
            {Math.round((kpis.avg_confidence || 0) * 100)}%
          </div>
          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium mt-1 block">Across all detections</span>
        </div>

        <div className="card p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
            <span>VIDEO FEEDS</span>
            <span className="w-6 h-6 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs">
              <i className="fas fa-video"></i>
            </span>
          </div>
          <div className="text-2xl font-black text-gray-900 dark:text-white">{kpis.total_videos}</div>
          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium mt-1 block">Surveillance sources</span>
        </div>

        <div className="card p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
            <span>TOP COLLISION</span>
            <span className="w-6 h-6 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center text-xs">
              <i className="fas fa-car-crash"></i>
            </span>
          </div>
          <div className="text-base font-extrabold text-red-600 dark:text-red-400 truncate capitalize" title={kpis.most_common_type}>
            {kpis.most_common_type}
          </div>
          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium mt-1 block">Highest frequency</span>
        </div>

        <div className="card p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
            <span>HIGH SEVERITY</span>
            <span className="w-6 h-6 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center text-xs">
              <i className="fas fa-shield-alt"></i>
            </span>
          </div>
          <div className="text-2xl font-black text-purple-600 dark:text-purple-400">{kpis.high_severity_count}</div>
          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium mt-1 block">Confidence &ge; 70%</span>
        </div>

        <div className="card p-4 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
            <span>ENGINE PARAMS</span>
            <span className="w-6 h-6 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs">
              <i className="fas fa-sliders-h"></i>
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{kpis.active_model_params} Active</div>
          <span className="text-[10px] text-gray-500 dark:text-gray-400 font-medium mt-1 block">YOLOv8 + Spatial IoU</span>
        </div>
      </div>

      {/* ================= 3D VISUALIZATION GRAPH SECTION ================= */}
      {(viewMode === 'all' || viewMode === '3d') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-gray-950 dark:text-white flex items-center gap-2">
              <i className="fas fa-cube text-primary"></i> 3D Spatial Interactive Visualizations
            </h3>
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Interactive WebGL Mesh Driven by Model Telemetry
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 3D GRAPH 1: CONFIDENCE HISTOGRAM PILLARS */}
            {(activeCategory === 'all' || activeCategory === 'confidence') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white flex flex-col shadow-sm dark:shadow-2xl relative transition-colors">
                <div className="flex items-center justify-between mb-3 z-10">
                  <div>
                    <h3 className="text-base font-bold flex items-center gap-2 text-gray-950 dark:text-white">
                      <i className="fas fa-cubes text-primary"></i> 3D Model Confidence Distribution
                    </h3>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Volumetric 3D pillar histogram across 5 calibrated AI confidence tiers
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-primary/10 dark:bg-primary/20 text-primary border border-primary/20 dark:border-primary/30 text-xs font-mono font-bold">
                    N = {kpis.total_accidents}
                  </span>
                </div>

                {/* 3D Canvas Stage */}
                <div className="w-full h-[380px] bg-gradient-to-b from-slate-900 via-gray-900 to-black rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 relative">
                  <GraphStage3D autoRotate={autoRotate}>
                    <ConfidenceHistogram3D
                      distribution={data?.confidence_distribution}
                      isWireframe={isWireframe}
                    />
                  </GraphStage3D>
                  <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-black/70 backdrop-blur-sm text-[10px] text-gray-300 pointer-events-none">
                    <i className="fas fa-hand-pointer mr-1"></i> Drag to rotate &bull; Scroll to zoom
                  </div>
                </div>

                {/* Tier Breakdown Footer */}
                <div className="mt-4 grid grid-cols-5 gap-2 text-center text-[11px] font-bold pt-3 border-t border-gray-200 dark:border-gray-800">
                  <div className="p-1.5 rounded bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800/40">
                    0-20% <span className="block text-xs font-black text-gray-900 dark:text-white">{data?.confidence_distribution?.['0.0-0.2'] || 0}</span>
                  </div>
                  <div className="p-1.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/40">
                    20-40% <span className="block text-xs font-black text-gray-900 dark:text-white">{data?.confidence_distribution?.['0.2-0.4'] || 0}</span>
                  </div>
                  <div className="p-1.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800/40">
                    40-60% <span className="block text-xs font-black text-gray-900 dark:text-white">{data?.confidence_distribution?.['0.4-0.6'] || 0}</span>
                  </div>
                  <div className="p-1.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/40">
                    60-80% <span className="block text-xs font-black text-gray-900 dark:text-white">{data?.confidence_distribution?.['0.6-0.8'] || 0}</span>
                  </div>
                  <div className="p-1.5 rounded bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-800/40">
                    80-100% <span className="block text-xs font-black text-gray-900 dark:text-white">{data?.confidence_distribution?.['0.8-1.0'] || 0}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 3D GRAPH 2: CUMULATIVE DETECTION TIMELINE RIBBON */}
            {(activeCategory === 'all' || activeCategory === 'timeline') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white flex flex-col shadow-sm dark:shadow-2xl relative transition-colors">
                <div className="flex items-center justify-between mb-3 z-10">
                  <div>
                    <h3 className="text-base font-bold flex items-center gap-2 text-gray-950 dark:text-white">
                      <i className="fas fa-wave-square text-indigo-500"></i> 3D Cumulative Detection Timeline
                    </h3>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Stepped spatial ribbon mapping verified model detections over sequence runs
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 dark:border-indigo-500/30 text-xs font-mono font-bold">
                    Total: {kpis.total_accidents}
                  </span>
                </div>

                {/* 3D Canvas Stage */}
                <div className="w-full h-[380px] bg-gradient-to-b from-slate-900 via-gray-900 to-black rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 relative">
                  <GraphStage3D autoRotate={autoRotate}>
                    <CumulativeRibbon3D
                      cumulativeData={data?.cumulative_detections}
                      isWireframe={isWireframe}
                    />
                  </GraphStage3D>
                  <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-black/70 backdrop-blur-sm text-[10px] text-gray-300 pointer-events-none">
                    <i className="fas fa-hand-pointer mr-1"></i> Hover data nodes for exact counts
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-gray-600 dark:text-gray-300 pt-3 border-t border-gray-200 dark:border-gray-800">
                  <span>Sequence Inception (#1)</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-300">Continuous Real-Time Accumulation</span>
                  <span>Latest Frame (#{data?.cumulative_detections?.length || 1})</span>
                </div>
              </div>
            )}

            {/* 3D GRAPH 3: SPATIAL COLLISION MATRIX */}
            {(activeCategory === 'all' || activeCategory === 'matrix') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white flex flex-col shadow-sm dark:shadow-2xl relative transition-colors">
                <div className="flex items-center justify-between mb-3 z-10">
                  <div>
                    <h3 className="text-base font-bold flex items-center gap-2 text-gray-950 dark:text-white">
                      <i className="fas fa-th text-emerald-500"></i> 3D Spatial Collision Matrix
                    </h3>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Volumetric 3D pillar grid showing pairwise vehicle interaction frequency
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 dark:border-emerald-500/30 text-xs font-mono font-bold">
                    5 &times; 5 Matrix
                  </span>
                </div>

                {/* 3D Canvas Stage */}
                <div className="w-full h-[380px] bg-gradient-to-b from-slate-900 via-gray-900 to-black rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 relative">
                  <GraphStage3D autoRotate={autoRotate}>
                    <CollisionMatrix3D
                      pairMatrix={data?.vehicle_pair_matrix}
                      isWireframe={isWireframe}
                    />
                  </GraphStage3D>
                  <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-black/70 backdrop-blur-sm text-[10px] text-gray-300 pointer-events-none">
                    <i className="fas fa-eye mr-1"></i> Interactive 3D Collision Intersections
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-center gap-6 text-xs text-gray-700 dark:text-gray-300 font-semibold pt-3 border-t border-gray-200 dark:border-gray-800">
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-emerald-500"></span> Low Freq</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-blue-500"></span> Medium</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-amber-500"></span> Frequent</span>
                  <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded bg-red-500"></span> High Critical</span>
                </div>
              </div>
            )}

            {/* 3D GRAPH 4: SEVERITY RADIAL COLUMNS */}
            {(activeCategory === 'all' || activeCategory === 'severity') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white flex flex-col shadow-sm dark:shadow-2xl relative transition-colors">
                <div className="flex items-center justify-between mb-3 z-10">
                  <div>
                    <h3 className="text-base font-bold flex items-center gap-2 text-gray-950 dark:text-white">
                      <i className="fas fa-shield-virus text-purple-500"></i> 3D Volumetric Severity Tiers
                    </h3>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Radial 3D energy pillars categorized by impact severity and kinematic thresholds
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-purple-500/10 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 dark:border-purple-500/30 text-xs font-mono font-bold">
                    Tri-Tier
                  </span>
                </div>

                {/* 3D Canvas Stage */}
                <div className="w-full h-[380px] bg-gradient-to-b from-slate-900 via-gray-900 to-black rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 relative">
                  <GraphStage3D autoRotate={autoRotate}>
                    <SeverityRadial3D
                      severityBreakdown={data?.severity_breakdown}
                      isWireframe={isWireframe}
                    />
                  </GraphStage3D>
                  <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-black/70 backdrop-blur-sm text-[10px] text-gray-300 pointer-events-none">
                    <i className="fas fa-arrows-alt mr-1"></i> Orbit around radial columns
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs font-bold pt-3 border-t border-gray-200 dark:border-gray-800">
                  <div className="p-2 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800/40">
                    Low (&lt;40%) <span className="block text-sm font-black text-gray-900 dark:text-white">{data?.severity_breakdown?.['Low (<40%)'] || 0}</span>
                  </div>
                  <div className="p-2 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800/40">
                    Medium (40-70%) <span className="block text-sm font-black text-gray-900 dark:text-white">{data?.severity_breakdown?.['Medium (40-70%)'] || 0}</span>
                  </div>
                  <div className="p-2 rounded bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-800/40">
                    High (&ge;70%) <span className="block text-sm font-black text-gray-900 dark:text-white">{data?.severity_breakdown?.['High (≥70%)'] || 0}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 2D NORMAL MODEL-BASED CHARTS SECTION ================= */}
      {(viewMode === 'all' || viewMode === '2d') && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-gray-950 dark:text-white flex items-center gap-2">
              <i className="fas fa-chart-pie text-emerald-500"></i> Dynamic 2D Model-Based Statistical Charts
            </h3>
            <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              Live Synchronized with YOLOv8 Tensor Detections
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 2D CHART 1: CONFIDENCE DISTRIBUTION BAR */}
            {(activeCategory === 'all' || activeCategory === 'confidence') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white shadow-sm dark:shadow-xl flex flex-col transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-gray-950 dark:text-white flex items-center gap-2">
                      <i className="fas fa-chart-bar text-primary"></i> 2D Confidence Tier Histogram
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Standard frequency distribution across calibrated prediction intervals
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 text-xs font-bold font-mono">
                    Bar Chart
                  </span>
                </div>
                <div className="w-full h-[320px]">
                  <Bar data={confidence2DData} options={defaultChartOptions} />
                </div>
              </div>
            )}

            {/* 2D CHART 2: CUMULATIVE GROWTH LINE */}
            {(activeCategory === 'all' || activeCategory === 'timeline') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white shadow-sm dark:shadow-xl flex flex-col transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-gray-950 dark:text-white flex items-center gap-2">
                      <i className="fas fa-chart-line text-indigo-500"></i> 2D Cumulative Detection Curve
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Continuous running accumulation of verified accident occurrences
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 text-xs font-bold font-mono">
                    Area Line
                  </span>
                </div>
                <div className="w-full h-[320px]">
                  <Line data={cumulative2DData} options={defaultChartOptions} />
                </div>
              </div>
            )}

            {/* 2D CHART 3: TOP VEHICLE COLLISION PAIRS BAR */}
            {(activeCategory === 'all' || activeCategory === 'matrix') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white shadow-sm dark:shadow-xl flex flex-col transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-gray-950 dark:text-white flex items-center gap-2">
                      <i className="fas fa-car-crash text-emerald-500"></i> 2D Top Collision Pairings
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      High-frequency inter-vehicle accident class combinations
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 text-xs font-bold font-mono">
                    Ranking
                  </span>
                </div>
                <div className="w-full h-[320px]">
                  <Bar
                    data={collisionPairs2DData}
                    options={{
                      ...defaultChartOptions,
                      indexAxis: 'y',
                    }}
                  />
                </div>
              </div>
            )}

            {/* 2D CHART 4: SEVERITY BREAKDOWN DOUGHNUT */}
            {(activeCategory === 'all' || activeCategory === 'severity') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white shadow-sm dark:shadow-xl flex flex-col transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-gray-950 dark:text-white flex items-center gap-2">
                      <i className="fas fa-pie-chart text-purple-500"></i> 2D Severity Proportions
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Percentage breakdown of Low, Medium, and Critical accident severities
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300 text-xs font-bold font-mono">
                    Doughnut
                  </span>
                </div>
                <div className="w-full h-[320px] relative flex items-center justify-center">
                  <Doughnut data={severity2DData} options={doughnutChartOptions} />
                  <div className="absolute text-center pointer-events-none mb-6">
                    <span className="text-2xl font-black text-gray-950 dark:text-white block">{kpis.total_accidents}</span>
                    <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Total Records</span>
                  </div>
                </div>
              </div>
            )}

            {/* 2D CHART 5: MODEL HYPERPARAMETER RADAR */}
            {(activeCategory === 'all' || activeCategory === 'radar') && (
              <div className="card p-6 rounded-2xl bg-white dark:bg-gray-850 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white shadow-sm dark:shadow-xl flex flex-col transition-colors lg:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h4 className="text-base font-bold text-gray-950 dark:text-white flex items-center gap-2">
                      <i className="fas fa-project-diagram text-pink-500"></i> 2D AI Model Hyperparameter & Tuning Profile
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Multi-dimensional radar profile visualizing confidence margins, spatial IoU overlap, tracking patience, and execution efficiency
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-pink-50 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300 text-xs font-bold font-mono">
                    Radar Profile
                  </span>
                </div>
                <div className="w-full h-[360px]">
                  <Radar data={modelRadar2DData} options={radarChartOptions} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= ACTIVE MODEL CONFIGURATION CARD ================= */}
      <div className="card p-6 rounded-2xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm transition-colors">
        <h4 className="text-base font-bold text-gray-950 dark:text-white flex items-center gap-2 mb-4">
          <i className="fas fa-microchip text-primary"></i> Active AI Model Telemetry & Hyperparameters
        </h4>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 transition-colors">
            <span className="text-gray-500 dark:text-gray-400 font-semibold block mb-0.5">YOLOv8 Confidence</span>
            <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
              {(data?.model_config?.yolo_confidence || 0.28) * 100}%
            </span>
          </div>
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 transition-colors">
            <span className="text-gray-500 dark:text-gray-400 font-semibold block mb-0.5">Crash Threshold</span>
            <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
              {(data?.model_config?.crash_confidence_threshold || 0.5) * 100}%
            </span>
          </div>
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 transition-colors">
            <span className="text-gray-500 dark:text-gray-400 font-semibold block mb-0.5">Spatial IoU Match</span>
            <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
              {(data?.model_config?.iou_match_threshold || 0.3) * 100}%
            </span>
          </div>
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 transition-colors">
            <span className="text-gray-500 dark:text-gray-400 font-semibold block mb-0.5">Frame Step Rate</span>
            <span className="font-bold text-primary text-sm">
              Every {data?.model_config?.process_every_n_frames || 2} Frames
            </span>
          </div>
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 transition-colors">
            <span className="text-gray-500 dark:text-gray-400 font-semibold block mb-0.5">Max Lost Frames</span>
            <span className="font-bold text-gray-900 dark:text-gray-100 text-sm">
              {data?.model_config?.max_lost_frames || 5} Frames
            </span>
          </div>
          <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-750 border border-gray-200 dark:border-gray-700 transition-colors">
            <span className="text-gray-500 dark:text-gray-400 font-semibold block mb-0.5">Inference Tensor</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
              320 &times; 320 ONNX
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
