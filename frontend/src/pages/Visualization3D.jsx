import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Text, Float, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import api from '../api/client';

// ===================== PROCEDURAL VEHICLE GEOMETRIES =====================

/** Detailed Car Model */
function CarModel({ isColliding, color = '#2563eb', severity = 'medium', deformed = false }) {
  const carColor = isColliding ? '#dc2626' : color;

  return (
    <group scale={deformed ? [1.1, 0.9, 0.9] : [1, 1, 1]}>
      {/* Lower Main Chassis */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.45, 4.2]} />
        <meshStandardMaterial
          color={carColor}
          metalness={0.8}
          roughness={0.2}
          emissive={isColliding ? '#7f1d1d' : '#000000'}
          emissiveIntensity={isColliding ? 0.6 : 0}
        />
      </mesh>

      {/* Aerodynamic Cabin / Greenhouse */}
      <mesh position={[0, 0.78, -0.2]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.45, 2.2]} />
        <meshStandardMaterial
          color={carColor}
          metalness={0.7}
          roughness={0.25}
        />
      </mesh>

      {/* Windshield */}
      <mesh position={[0, 0.78, 0.92]} rotation={[0.45, 0, 0]}>
        <planeGeometry args={[1.4, 0.55]} />
        <meshPhysicalMaterial
          color="#93c5fd"
          metalness={0.1}
          roughness={0.1}
          transparent
          opacity={0.85}
          reflectivity={0.9}
        />
      </mesh>

      {/* Rear Window */}
      <mesh position={[0, 0.78, -1.32]} rotation={[-0.45, 0, 0]}>
        <planeGeometry args={[1.4, 0.55]} />
        <meshPhysicalMaterial
          color="#93c5fd"
          metalness={0.1}
          roughness={0.1}
          transparent
          opacity={0.85}
        />
      </mesh>

      {/* Side Windows */}
      <mesh position={[-0.76, 0.78, -0.2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.9, 0.38]} />
        <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.85} roughness={0.1} />
      </mesh>
      <mesh position={[0.76, 0.78, -0.2]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[1.9, 0.38]} />
        <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.85} roughness={0.1} />
      </mesh>

      {/* Bumpers */}
      <mesh position={[0, 0.25, 2.12]} castShadow>
        <boxGeometry args={[1.84, 0.2, 0.2]} />
        <meshStandardMaterial color="#1f2937" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.25, -2.12]} castShadow>
        <boxGeometry args={[1.84, 0.2, 0.2]} />
        <meshStandardMaterial color="#1f2937" metalness={0.5} roughness={0.4} />
      </mesh>

      {/* Wheels */}
      <Wheel position={[-0.92, 0.25, 1.25]} />
      <Wheel position={[0.92, 0.25, 1.25]} />
      <Wheel position={[-0.92, 0.25, -1.25]} />
      <Wheel position={[0.92, 0.25, -1.25]} />

      {/* Dual LED Headlights */}
      <mesh position={[-0.65, 0.42, 2.11]}>
        <boxGeometry args={[0.35, 0.12, 0.05]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>
      <mesh position={[0.65, 0.42, 2.11]}>
        <boxGeometry args={[0.35, 0.12, 0.05]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>

      {/* LED Taillights */}
      <mesh position={[-0.65, 0.42, -2.11]}>
        <boxGeometry args={[0.35, 0.12, 0.05]} />
        <meshStandardMaterial emissive="#ef4444" emissiveIntensity={2.5} color="#ef4444" />
      </mesh>
      <mesh position={[0.65, 0.42, -2.11]}>
        <boxGeometry args={[0.35, 0.12, 0.05]} />
        <meshStandardMaterial emissive="#ef4444" emissiveIntensity={2.5} color="#ef4444" />
      </mesh>
    </group>
  );
}

/** Detailed Truck Model */
function TruckModel({ isColliding, color = '#0284c7', severity = 'medium', deformed = false }) {
  const truckColor = isColliding ? '#dc2626' : color;

  return (
    <group scale={deformed ? [1.05, 0.92, 0.95] : [1, 1, 1]}>
      {/* Truck Cab */}
      <mesh position={[0, 0.9, 1.6]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 1.4, 1.8]} />
        <meshStandardMaterial color={truckColor} metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Windshield */}
      <mesh position={[0, 1.1, 2.51]}>
        <planeGeometry args={[1.9, 0.7]} />
        <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.8} roughness={0.1} />
      </mesh>

      {/* Chrome Front Grille */}
      <mesh position={[0, 0.5, 2.52]}>
        <boxGeometry args={[1.6, 0.45, 0.05]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.1} />
      </mesh>

      {/* Cargo Bed / Container */}
      <mesh position={[0, 1.1, -1.0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 1.8, 3.8]} />
        <meshStandardMaterial color="#475569" metalness={0.4} roughness={0.6} />
      </mesh>

      {/* Heavy Chassis Frame */}
      <mesh position={[0, 0.35, 0]} castShadow>
        <boxGeometry args={[1.8, 0.3, 5.8]} />
        <meshStandardMaterial color="#111827" metalness={0.9} roughness={0.3} />
      </mesh>

      {/* 6 Heavy Wheels */}
      <Wheel position={[-1.12, 0.38, 1.8]} radius={0.38} width={0.25} />
      <Wheel position={[1.12, 0.38, 1.8]} radius={0.38} width={0.25} />
      <Wheel position={[-1.12, 0.38, -0.6]} radius={0.38} width={0.25} />
      <Wheel position={[1.12, 0.38, -0.6]} radius={0.38} width={0.25} />
      <Wheel position={[-1.12, 0.38, -1.8]} radius={0.38} width={0.25} />
      <Wheel position={[1.12, 0.38, -1.8]} radius={0.38} width={0.25} />

      {/* Headlights */}
      <mesh position={[-0.85, 0.45, 2.52]}>
        <sphereGeometry args={[0.15, 8, 8]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>
      <mesh position={[0.85, 0.45, 2.52]}>
        <sphereGeometry args={[0.15, 8, 8]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>
    </group>
  );
}

/** Detailed Bus Model */
function BusModel({ isColliding, color = '#10b981', severity = 'medium', deformed = false }) {
  const busColor = isColliding ? '#dc2626' : color;

  return (
    <group scale={deformed ? [1.05, 0.95, 0.95] : [1, 1, 1]}>
      {/* Main Bus Body */}
      <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 1.9, 7.5]} />
        <meshStandardMaterial color={busColor} metalness={0.5} roughness={0.35} />
      </mesh>

      {/* Large Front Windshield */}
      <mesh position={[0, 1.3, 3.76]}>
        <planeGeometry args={[2.1, 1.1]} />
        <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.8} roughness={0.1} />
      </mesh>

      {/* Continuous Side Glass Strip */}
      <mesh position={[-1.21, 1.4, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[6.8, 0.75]} />
        <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.8} roughness={0.1} />
      </mesh>
      <mesh position={[1.21, 1.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[6.8, 0.75]} />
        <meshPhysicalMaterial color="#93c5fd" transparent opacity={0.8} roughness={0.1} />
      </mesh>

      {/* Roof Air Cond Units */}
      <mesh position={[0, 2.22, 1.0]} castShadow>
        <boxGeometry args={[1.4, 0.18, 1.5]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.8} />
      </mesh>
      <mesh position={[0, 2.22, -1.5]} castShadow>
        <boxGeometry args={[1.4, 0.18, 1.5]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.8} />
      </mesh>

      {/* Wheels */}
      <Wheel position={[-1.22, 0.35, 2.4]} radius={0.35} width={0.22} />
      <Wheel position={[1.22, 0.35, 2.4]} radius={0.35} width={0.22} />
      <Wheel position={[-1.22, 0.35, -2.4]} radius={0.35} width={0.22} />
      <Wheel position={[1.22, 0.35, -2.4]} radius={0.35} width={0.22} />

      {/* Headlights */}
      <mesh position={[-0.8, 0.45, 3.76]}>
        <boxGeometry args={[0.3, 0.15, 0.05]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>
      <mesh position={[0.8, 0.45, 3.76]}>
        <boxGeometry args={[0.3, 0.15, 0.05]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>
    </group>
  );
}

/** Detailed Motorcycle Model */
function MotorcycleModel({ isColliding, color = '#f97316', severity = 'medium', deformed = false }) {
  const bikeColor = isColliding ? '#dc2626' : color;

  return (
    <group scale={deformed ? [1.2, 0.7, 0.85] : [1, 1, 1]} rotation={isColliding ? [0.6, 0.3, 0.8] : [0, 0, 0]}>
      {/* Frame Tube */}
      <mesh position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[0.25, 0.35, 1.6]} />
        <meshStandardMaterial color="#111827" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* Fuel Tank */}
      <mesh position={[0, 0.82, 0.25]} castShadow>
        <boxGeometry args={[0.45, 0.35, 0.7]} />
        <meshStandardMaterial color={bikeColor} metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Rider Seat */}
      <mesh position={[0, 0.75, -0.35]} castShadow>
        <boxGeometry args={[0.35, 0.15, 0.6]} />
        <meshStandardMaterial color="#1f2937" roughness={0.8} />
      </mesh>

      {/* Engine Block */}
      <mesh position={[0, 0.4, 0.05]} castShadow>
        <boxGeometry args={[0.4, 0.4, 0.5]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.15} />
      </mesh>

      {/* Chrome Exhaust Pipe */}
      <mesh position={[0.22, 0.3, -0.4]} rotation={[0.1, 0, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 1.1, 8]} />
        <meshStandardMaterial color="#f1f5f9" metalness={0.95} roughness={0.1} />
      </mesh>

      {/* Handlebars */}
      <mesh position={[0, 0.98, 0.65]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, 0.85, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.1} />
      </mesh>

      {/* 2 Spoke Wheels */}
      <Wheel position={[0, 0.35, 0.95]} radius={0.35} width={0.12} />
      <Wheel position={[0, 0.35, -0.95]} radius={0.35} width={0.12} />

      {/* Circular Headlight */}
      <mesh position={[0, 0.85, 0.88]}>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial emissive="#fef08a" emissiveIntensity={3} color="#fef08a" />
      </mesh>
    </group>
  );
}

/** Detailed Bicycle Model */
function BicycleModel({ isColliding, color = '#8b5cf6', severity = 'medium', deformed = false }) {
  const bikeColor = isColliding ? '#dc2626' : color;

  return (
    <group scale={deformed ? [1.3, 0.6, 0.8] : [1, 1, 1]} rotation={isColliding ? [0.8, 0.4, 1.2] : [0, 0, 0]}>
      {/* Frame Triangle */}
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[0.06, 0.4, 1.1]} />
        <meshStandardMaterial color={bikeColor} metalness={0.7} roughness={0.3} />
      </mesh>

      {/* Handlebars */}
      <mesh position={[0, 0.85, 0.45]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.02, 0.02, 0.6, 8]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.9} />
      </mesh>

      {/* Saddle */}
      <mesh position={[0, 0.78, -0.2]}>
        <boxGeometry args={[0.18, 0.06, 0.25]} />
        <meshStandardMaterial color="#111827" />
      </mesh>

      {/* Thin Wheels */}
      <Wheel position={[0, 0.32, 0.6]} radius={0.32} width={0.05} />
      <Wheel position={[0, 0.32, -0.6]} radius={0.32} width={0.05} />
    </group>
  );
}

/** Generic Wheel Component */
function Wheel({ position, radius = 0.28, width = 0.18 }) {
  return (
    <group position={position}>
      {/* Rubber Tire */}
      <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[radius, radius, width, 16]} />
        <meshStandardMaterial color="#111827" roughness={0.9} metalness={0.1} />
      </mesh>
      {/* Metal Rim */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[radius * 0.6, radius * 0.6, width * 1.05, 12]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.1} />
      </mesh>
    </group>
  );
}

/** Vehicle Dispatcher Component */
function VehicleRenderer({ type, ...props }) {
  const normType = (type || 'car').toLowerCase();
  if (normType.includes('truck')) return <TruckModel {...props} />;
  if (normType.includes('bus')) return <BusModel {...props} />;
  if (normType.includes('motorcycle') || normType.includes('bike') || normType.includes('scooter')) return <MotorcycleModel {...props} />;
  if (normType.includes('bicycle')) return <BicycleModel {...props} />;
  return <CarModel {...props} />;
}

// ===================== ENVIRONMENT & SCENERY =====================

/** Detailed Multi-Lane Intersection & Asphalt Road */
function RealisticRoad() {
  return (
    <group position={[0, 0, 0]}>
      {/* Main Asphalt Surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 90]} />
        <meshStandardMaterial color="#1e242b" roughness={0.88} metalness={0.08} />
      </mesh>

      {/* Center Yellow Double Lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.15, 0.015, 0]}>
        <planeGeometry args={[0.12, 90]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.2} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.15, 0.015, 0]}>
        <planeGeometry args={[0.12, 90]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.2} />
      </mesh>

      {/* White Broken Lane Markers */}
      {Array.from({ length: 24 }).map((_, i) => (
        <React.Fragment key={`lane-stripes-${i}`}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4.5, 0.015, -42 + i * 3.8]}>
            <planeGeometry args={[0.15, 1.8]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4.5, 0.015, -42 + i * 3.8]}>
            <planeGeometry args={[0.15, 1.8]} />
            <meshStandardMaterial color="#ffffff" />
          </mesh>
        </React.Fragment>
      ))}

      {/* Solid Edge Shoulder Lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-9.5, 0.015, 0]}>
        <planeGeometry args={[0.2, 90]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9.5, 0.015, 0]}>
        <planeGeometry args={[0.2, 90]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>

      {/* Concrete Curbs */}
      <mesh position={[-10.4, 0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.4, 0.2, 90]} />
        <meshStandardMaterial color="#64748b" roughness={0.9} />
      </mesh>
      <mesh position={[10.4, 0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[1.4, 0.2, 90]} />
        <meshStandardMaterial color="#64748b" roughness={0.9} />
      </mesh>

      {/* Sidewalk Surfaces */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-13.5, 0.02, 0]} receiveShadow>
        <planeGeometry args={[5, 90]} />
        <meshStandardMaterial color="#475569" roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[13.5, 0.02, 0]} receiveShadow>
        <planeGeometry args={[5, 90]} />
        <meshStandardMaterial color="#475569" roughness={0.95} />
      </mesh>

      {/* Guard Rails */}
      <mesh position={[-10.8, 0.55, 0]} castShadow>
        <boxGeometry args={[0.1, 0.25, 90]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[10.8, 0.55, 0]} castShadow>
        <boxGeometry args={[0.1, 0.25, 90]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

/** Modern Street Lights */
function ModernStreetLight({ position }) {
  return (
    <group position={position}>
      {/* Tall Pole */}
      <mesh position={[0, 4, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.14, 8, 12]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.2} />
      </mesh>
      {/* Horizontal Light Arm */}
      <mesh position={[0.7, 7.8, 0]} rotation={[0, 0, -Math.PI / 6]}>
        <cylinderGeometry args={[0.06, 0.06, 1.6, 8]} />
        <meshStandardMaterial color="#334155" metalness={0.8} />
      </mesh>
      {/* Light Head Fixture */}
      <mesh position={[1.4, 7.5, 0]}>
        <boxGeometry args={[0.5, 0.12, 0.3]} />
        <meshStandardMaterial emissive="#fed7aa" emissiveIntensity={3} color="#fed7aa" />
      </mesh>
      <pointLight position={[1.4, 7.2, 0]} color="#ffedd5" intensity={12} distance={22} decay={2} />
    </group>
  );
}

// ===================== MULTI-SYSTEM PARTICLES & EFFECTS =====================

/** Sparks, Glass, Smoke & Fire Physics Particles */
function CollisionParticleDynamics({ impactPoint, isColliding, severity, confidence }) {
  const sparksRef = useRef();
  const glassRef = useRef();
  const smokeRef = useRef();
  const fireRef = useRef();

  const sparkCount = severity === 'high' ? 120 : severity === 'medium' ? 70 : 40;
  const glassCount = severity === 'high' ? 60 : 30;
  const smokeCount = 35;
  const fireCount = severity === 'high' ? 45 : 0;

  // Initialize randomized particle buffers
  const [sparkPos, sparkVel] = useMemo(() => {
    const pos = new Float32Array(sparkCount * 3);
    const vel = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      pos[i * 3] = impactPoint[0];
      pos[i * 3 + 1] = impactPoint[1] + 0.3;
      pos[i * 3 + 2] = impactPoint[2];

      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 8 * (confidence || 0.6);
      vel[i * 3] = Math.cos(angle) * speed;
      vel[i * 3 + 1] = 2 + Math.random() * 6;
      vel[i * 3 + 2] = Math.sin(angle) * speed;
    }
    return [pos, vel];
  }, [sparkCount, impactPoint, confidence]);

  const [glassPos, glassVel] = useMemo(() => {
    const pos = new Float32Array(glassCount * 3);
    const vel = new Float32Array(glassCount * 3);
    for (let i = 0; i < glassCount; i++) {
      pos[i * 3] = impactPoint[0];
      pos[i * 3 + 1] = impactPoint[1] + 0.6;
      pos[i * 3 + 2] = impactPoint[2];

      vel[i * 3] = (Math.random() - 0.5) * 6;
      vel[i * 3 + 1] = 1 + Math.random() * 4;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    return [pos, vel];
  }, [glassCount, impactPoint]);

  const smokePos = useMemo(() => {
    const pos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      pos[i * 3] = impactPoint[0] + (Math.random() - 0.5) * 0.8;
      pos[i * 3 + 1] = impactPoint[1] + Math.random() * 3;
      pos[i * 3 + 2] = impactPoint[2] + (Math.random() - 0.5) * 0.8;
    }
    return pos;
  }, [smokeCount, impactPoint]);

  useFrame((_, delta) => {
    if (!isColliding) return;

    // Animate Sparks
    if (sparksRef.current) {
      const positions = sparksRef.current.geometry.attributes.position.array;
      for (let i = 0; i < sparkCount; i++) {
        positions[i * 3] += sparkVel[i * 3] * delta;
        positions[i * 3 + 1] += sparkVel[i * 3 + 1] * delta;
        positions[i * 3 + 2] += sparkVel[i * 3 + 2] * delta;
        sparkVel[i * 3 + 1] -= 9.8 * delta; // Gravity

        // Ground bounce
        if (positions[i * 3 + 1] < 0.05) {
          positions[i * 3 + 1] = 0.05;
          sparkVel[i * 3 + 1] *= -0.4;
          sparkVel[i * 3] *= 0.7;
          sparkVel[i * 3 + 2] *= 0.7;
        }
      }
      sparksRef.current.geometry.attributes.position.needsUpdate = true;
    }

    // Animate Glass Shards
    if (glassRef.current) {
      const positions = glassRef.current.geometry.attributes.position.array;
      for (let i = 0; i < glassCount; i++) {
        positions[i * 3] += glassVel[i * 3] * delta;
        positions[i * 3 + 1] += glassVel[i * 3 + 1] * delta;
        positions[i * 3 + 2] += glassVel[i * 3 + 2] * delta;
        glassVel[i * 3 + 1] -= 9.8 * delta;
        if (positions[i * 3 + 1] < 0.02) {
          positions[i * 3 + 1] = 0.02;
          glassVel[i * 3 + 1] = 0;
          glassVel[i * 3] = 0;
          glassVel[i * 3 + 2] = 0;
        }
      }
      glassRef.current.geometry.attributes.position.needsUpdate = true;
    }

    // Animate Smoke
    if (smokeRef.current) {
      const positions = smokeRef.current.geometry.attributes.position.array;
      for (let i = 0; i < smokeCount; i++) {
        positions[i * 3 + 1] += 0.8 * delta;
        positions[i * 3] += Math.sin(Date.now() * 0.002 + i) * 0.4 * delta;
        if (positions[i * 3 + 1] > 4.5) {
          positions[i * 3 + 1] = impactPoint[1] + 0.2;
          positions[i * 3] = impactPoint[0] + (Math.random() - 0.5) * 0.6;
          positions[i * 3 + 2] = impactPoint[2] + (Math.random() - 0.5) * 0.6;
        }
      }
      smokeRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  if (!isColliding) return null;

  return (
    <group>
      {/* 1. Sparks Points */}
      <points ref={sparksRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={sparkCount} array={sparkPos} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial size={0.16} color="#fbbf24" emissive="#f59e0b" transparent opacity={0.9} />
      </points>

      {/* 2. Glass Shards Points */}
      <points ref={glassRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={glassCount} array={glassPos} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial size={0.12} color="#93c5fd" transparent opacity={0.7} />
      </points>

      {/* 3. Smoke Volumetric Puffs */}
      <points ref={smokeRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={smokeCount} array={smokePos} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial size={0.75} color="#475569" transparent opacity={0.45} depthWrite={false} />
      </points>

      {/* 4. Shockwave Energy Pulse Ring */}
      <mesh position={[impactPoint[0], 0.03, impactPoint[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.8, 2.6, 32]} />
        <meshStandardMaterial
          color={severity === 'high' ? '#ef4444' : '#f59e0b'}
          emissive={severity === 'high' ? '#ef4444' : '#f59e0b'}
          emissiveIntensity={3}
          transparent
          opacity={0.65}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 5. Explosive Impact Light Flash */}
      <pointLight position={[impactPoint[0], 1.2, impactPoint[2]]} color="#f97316" intensity={25} distance={14} />
    </group>
  );
}

/** Skid Mark Trail on Asphalt */
function SkidMarks({ isColliding, p1, p2 }) {
  if (!isColliding) return null;
  return (
    <group>
      <mesh position={[p1[0] - 0.4, 0.02, p1[2] + 1.2]} rotation={[-Math.PI / 2, 0, 0.15]}>
        <planeGeometry args={[0.22, 4.5]} />
        <meshBasicMaterial color="#090d16" transparent opacity={0.75} />
      </mesh>
      <mesh position={[p1[0] + 0.4, 0.02, p1[2] + 1.2]} rotation={[-Math.PI / 2, 0, 0.15]}>
        <planeGeometry args={[0.22, 4.5]} />
        <meshBasicMaterial color="#090d16" transparent opacity={0.75} />
      </mesh>
      <mesh position={[p2[0] - 0.4, 0.02, p2[2] - 1.2]} rotation={[-Math.PI / 2, 0, -0.2]}>
        <planeGeometry args={[0.22, 4.0]} />
        <meshBasicMaterial color="#090d16" transparent opacity={0.75} />
      </mesh>
      <mesh position={[p2[0] + 0.4, 0.02, p2[2] - 1.2]} rotation={[-Math.PI / 2, 0, -0.2]}>
        <planeGeometry args={[0.22, 4.0]} />
        <meshBasicMaterial color="#090d16" transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

// ===================== DYNAMIC CAMERA CONTROLLER =====================

function CameraController({ preset, target = [0, 1.5, 0] }) {
  const { camera } = useThree();

  useEffect(() => {
    if (preset === 'birds_eye') {
      camera.position.set(0, 32, 0.1);
    } else if (preset === 'street') {
      camera.position.set(10, 1.8, 12);
    } else if (preset === 'chase') {
      camera.position.set(-2, 3.5, 14);
    } else if (preset === 'impact') {
      camera.position.set(4, 2.2, 4);
    } else {
      camera.position.set(14, 11, 16);
    }
    camera.lookAt(new THREE.Vector3(...target));
  }, [preset, camera, target]);

  return null;
}

// ===================== ACCIDENT 3D SCENE ORCHESTRATOR =====================

function AccidentScene({ accident, isPlaying, progress, playbackSpeed, cameraPreset }) {
  const severity = accident.severity || 'medium';
  const confidence = accident.confidence || 0.5;

  // Parse Vehicle Types from DB string (e.g. "motorcycle-car", "car-truck")
  const rawType = accident.vehicle_type || accident.type || 'car-car';
  const parts = rawType.split('-');
  const type1 = parts[0] || 'car';
  const type2 = parts[1] || 'car';

  // Compute collision impact center based on Bounding Box from database
  const impactPoint = useMemo(() => {
    let xOffset = 0;
    let zOffset = 0;
    if (accident.bbox) {
      try {
        const coords = accident.bbox.split(',').map((v) => parseFloat(v.trim()));
        if (coords.length >= 4) {
          const cx = (coords[0] + coords[2]) / 2.0;
          const cy = (coords[1] + coords[3]) / 2.0;
          // Map 640x480 frame coordinates to 3D world plane [-6, 6] x [-10, 10]
          xOffset = ((cx - 320) / 320) * 5.5;
          zOffset = ((cy - 240) / 240) * 6.5;
        }
      } catch (e) {
        xOffset = 0;
        zOffset = 0;
      }
    }
    return [xOffset, 0.3, zOffset];
  }, [accident.bbox]);

  // Interpolated physics positions based on animation progress [0, 1]
  const isCollided = progress >= 0.5;

  // Approach vector calculations
  const p1 = useMemo(() => {
    if (progress < 0.5) {
      const alpha = progress / 0.5;
      return [
        impactPoint[0] - 4.5 * (1 - alpha),
        0,
        impactPoint[2] + 14 * (1 - alpha),
      ];
    } else {
      // Post-collision displacement & spin slide
      const postAlpha = (progress - 0.5) / 0.5;
      return [
        impactPoint[0] + (type1 === 'motorcycle' || type1 === 'bicycle' ? 2.5 : 0.8) * postAlpha,
        0,
        impactPoint[2] - 1.2 * postAlpha,
      ];
    }
  }, [progress, impactPoint, type1]);

  const p2 = useMemo(() => {
    if (progress < 0.5) {
      const alpha = progress / 0.5;
      return [
        impactPoint[0] + 3.8 * (1 - alpha),
        0,
        impactPoint[2] - 15 * (1 - alpha),
      ];
    } else {
      const postAlpha = (progress - 0.5) / 0.5;
      return [
        impactPoint[0] - (type2 === 'motorcycle' || type2 === 'bicycle' ? 2.8 : 0.9) * postAlpha,
        0,
        impactPoint[2] + 1.4 * postAlpha,
      ];
    }
  }, [progress, impactPoint, type2]);

  // Rotations
  const rot1 = useMemo(() => {
    if (progress < 0.5) return [0, -0.15, 0];
    const postAlpha = (progress - 0.5) / 0.5;
    return [0, -0.15 + postAlpha * 0.9, 0];
  }, [progress]);

  const rot2 = useMemo(() => {
    if (progress < 0.5) return [0, Math.PI - 0.2, 0];
    const postAlpha = (progress - 0.5) / 0.5;
    return [0, Math.PI - 0.2 - postAlpha * 1.1, 0];
  }, [progress]);

  return (
    <>
      <ambientLight intensity={0.4} color="#94a3b8" />
      <directionalLight
        position={[18, 24, 12]}
        intensity={1.5}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={60}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
      />
      <hemisphereLight args={['#38bdf8', '#0f172a', 0.5]} />

      <RealisticRoad />

      {/* Street Lighting Posts */}
      <ModernStreetLight position={[-11.5, 0, -18]} />
      <ModernStreetLight position={[-11.5, 0, 0]} />
      <ModernStreetLight position={[-11.5, 0, 18]} />
      <ModernStreetLight position={[11.5, 0, -18]} />
      <ModernStreetLight position={[11.5, 0, 0]} />
      <ModernStreetLight position={[11.5, 0, 18]} />

      {/* Skid Marks on Road Surface */}
      <SkidMarks isColliding={isCollided} p1={p1} p2={p2} />

      {/* Vehicle 1 */}
      <group position={p1} rotation={rot1}>
        <VehicleRenderer
          type={type1}
          isColliding={isCollided}
          color="#3b82f6"
          severity={severity}
          deformed={isCollided}
        />
      </group>

      {/* Vehicle 2 */}
      <group position={p2} rotation={rot2}>
        <VehicleRenderer
          type={type2}
          isColliding={isCollided}
          color="#f59e0b"
          severity={severity}
          deformed={isCollided}
        />
      </group>

      {/* Particle Effects & Sparks at Impact Site */}
      <CollisionParticleDynamics
        impactPoint={impactPoint}
        isColliding={isCollided}
        severity={severity}
        confidence={confidence}
      />

      {/* Floating 3D Telemetry Banner */}
      {isCollided && (
        <Float speed={2} rotationIntensity={0.08} floatIntensity={0.4}>
          <Text
            position={[impactPoint[0], 4.8, impactPoint[2]]}
            fontSize={0.65}
            color={severity === 'high' ? '#ef4444' : severity === 'medium' ? '#f59e0b' : '#3b82f6'}
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.04}
            outlineColor="#000000"
          >
            {`⚠ ${severity.toUpperCase()} IMPACT (${(confidence * 100).toFixed(0)}% CONFIDENCE) ⚠`}
          </Text>
          <Text
            position={[impactPoint[0], 4.0, impactPoint[2]]}
            fontSize={0.4}
            color="#ffffff"
            anchorX="center"
            anchorY="middle"
            outlineWidth={0.03}
            outlineColor="#111827"
          >
            {`${type1.toUpperCase()} ↔ ${type2.toUpperCase()} | FRAME #${accident.frame_number || 'N/A'}`}
          </Text>
        </Float>
      )}

      <ContactShadows position={[0, 0.01, 0]} opacity={0.65} scale={45} blur={2.2} far={15} />

      <CameraController preset={cameraPreset} target={impactPoint} />
    </>
  );
}

// ===================== MAIN REACT PAGE COMPONENT =====================

export default function Visualization3D() {
  const [accidents, setAccidents] = useState([]);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [cameraPreset, setCameraPreset] = useState('orbit');
  const [loading, setLoading] = useState(true);

  const canvasRef = useRef();

  useEffect(() => {
    const fetchAccidents = async () => {
      try {
        const res = await api('/api/accidents');
        if (res.ok) {
          const data = await res.json();
          const enriched = (data || []).map((a, i) => ({
            ...a,
            id: a.id || i,
            severity: a.severity || (a.confidence >= 0.7 ? 'high' : a.confidence >= 0.4 ? 'medium' : 'low'),
            type: a.vehicle_type || a.type || 'car-car',
          }));
          setAccidents(enriched);
        }
      } catch (e) {
        console.error('Failed to fetch accidents:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchAccidents();
  }, []);

  // Animation Loop for Timeline Progress Scrubber
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setProgress((prev) => {
        const next = prev + 0.008 * speed;
        return next >= 1.0 ? 0 : next;
      });
    }, 16);
    return () => clearInterval(interval);
  }, [isPlaying, speed]);

  const current = accidents[selectedIdx] || null;

  const handleCaptureScreenshot = () => {
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `accident_3d_frame_${current?.frame_number || 'capture'}.png`;
      link.href = dataUrl;
      link.click();
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-gray-900 via-slate-900 to-gray-900 text-white p-6 rounded-3xl shadow-xl border border-gray-700/60">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
              3D Physics Reconstruction
            </span>
            <span className="text-xs text-gray-400 font-medium">Database Model Output Synchronized</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-gray-100 to-rose-200">
            Spatial Collision Reconstruction
          </h1>
          <p className="text-sm text-gray-400 mt-1">
            Physics-driven vehicle approach kinematics, impact momentum deformation, and debris dispersion based on logged bounding boxes.
          </p>
        </div>

        {/* Global Quick Actions */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm transition-all shadow-lg active:scale-95 ${
              isPlaying
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/30'
            }`}
          >
            <i className={`fas ${isPlaying ? 'fa-pause' : 'fa-play'}`}></i>
            {isPlaying ? 'Pause Sim' : 'Play Sim'}
          </button>
          <button
            onClick={handleCaptureScreenshot}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm font-medium border border-gray-600 shadow-sm active:scale-95"
            title="Export 3D View as PNG"
          >
            <i className="fas fa-camera"></i>
            <span className="hidden sm:inline">Snapshot</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* 3D Viewport Column (9 Cols) */}
        <div className="xl:col-span-9 space-y-4">
          <div className="card rounded-3xl overflow-hidden bg-gray-950 border border-gray-800 relative shadow-2xl" style={{ height: '580px' }}>
            {loading ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-3">
                <div className="w-12 h-12 border-4 border-rose-500 border-t-transparent rounded-full animate-spin"></div>
                <div className="text-sm font-medium">Reconstructing 3D spatial collision mesh...</div>
              </div>
            ) : current ? (
              <>
                <Canvas ref={canvasRef} shadows camera={{ position: [14, 11, 16], fov: 52 }}>
                  <Suspense fallback={null}>
                    <color attach="background" args={['#070a12']} />
                    <fog attach="fog" args={['#070a12', 30, 75]} />
                    <AccidentScene
                      accident={current}
                      isPlaying={isPlaying}
                      progress={progress}
                      playbackSpeed={speed}
                      cameraPreset={cameraPreset}
                    />
                    {cameraPreset === 'orbit' && (
                      <OrbitControls
                        enablePan
                        enableZoom
                        enableRotate
                        maxPolarAngle={Math.PI / 2.05}
                        minDistance={4}
                        maxDistance={45}
                      />
                    )}
                  </Suspense>
                </Canvas>

                {/* Top HUD Overlay */}
                <div className="absolute top-4 left-4 right-4 flex justify-between items-start pointer-events-none">
                  <div className="bg-black/75 backdrop-blur-md rounded-2xl p-3.5 text-white border border-white/10 space-y-1 shadow-lg pointer-events-auto">
                    <div className="flex items-center gap-2">
                      <span className={`w-2.5 h-2.5 rounded-full ${isPlaying ? 'bg-rose-500 animate-ping' : 'bg-gray-500'}`}></span>
                      <span className="font-bold text-xs uppercase tracking-wider text-gray-200">
                        {isPlaying ? 'Simulation Running' : 'Simulation Paused'}
                      </span>
                    </div>
                    <div className="text-xs text-gray-300 flex items-center gap-3">
                      <span><i className="fas fa-video text-rose-400 mr-1"></i> Frame #{current.frame_number || 'N/A'}</span>
                      <span><i className="fas fa-bullseye text-indigo-400 mr-1"></i> Conf: {((current.confidence || 0) * 100).toFixed(1)}%</span>
                    </div>
                    {current.bbox && (
                      <div className="text-[10px] text-gray-400 font-mono">
                        BBox: [{current.bbox}]
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span className={`px-3 py-1.5 rounded-xl text-xs font-extrabold uppercase tracking-wider shadow-lg ${
                      current.severity === 'high'
                        ? 'bg-rose-600 text-white'
                        : current.severity === 'medium'
                        ? 'bg-amber-600 text-white'
                        : 'bg-blue-600 text-white'
                    }`}>
                      {current.severity} Severity
                    </span>
                    <span className="bg-black/60 backdrop-blur-md px-3 py-1 rounded-lg text-[11px] text-gray-300 border border-white/10">
                      {current.type || 'car-car'}
                    </span>
                  </div>
                </div>

                {/* Bottom Interactive Control HUD */}
                <div className="absolute bottom-4 left-4 right-4 bg-gray-900/85 backdrop-blur-md rounded-2xl p-3.5 border border-white/10 shadow-2xl flex flex-col md:flex-row items-center gap-4">
                  {/* Playback Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setProgress(0)}
                      className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs transition"
                      title="Rewind to Start"
                    >
                      <i className="fas fa-backward-step"></i>
                    </button>
                    <button
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="p-2 w-8 h-8 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs flex items-center justify-center transition"
                    >
                      <i className={`fas ${isPlaying ? 'fa-pause' : 'fa-play'}`}></i>
                    </button>
                    <span className="text-xs text-gray-300 font-mono w-10 text-right">
                      {Math.round(progress * 100)}%
                    </span>
                  </div>

                  {/* Timeline Scrubber */}
                  <div className="flex-1 w-full flex items-center gap-2">
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.005"
                      value={progress}
                      onChange={(e) => {
                        setIsPlaying(false);
                        setProgress(parseFloat(e.target.value));
                      }}
                      className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-rose-500"
                    />
                  </div>

                  {/* Playback Speed Selector */}
                  <div className="flex items-center gap-1 bg-gray-800/80 p-1 rounded-xl border border-gray-700">
                    {[0.25, 0.5, 1, 2].map((s) => (
                      <button
                        key={s}
                        onClick={() => setSpeed(s)}
                        className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition ${
                          speed === s ? 'bg-indigo-600 text-white' : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        {s}x
                      </button>
                    ))}
                  </div>

                  {/* Camera Presets Selector */}
                  <div className="flex items-center gap-1 bg-gray-800/80 p-1 rounded-xl border border-gray-700">
                    {[
                      { id: 'orbit', label: 'Free Orbit', icon: 'fa-globe' },
                      { id: 'birds_eye', label: "Bird's Eye", icon: 'fa-arrow-down' },
                      { id: 'street', label: 'Street Level', icon: 'fa-road' },
                      { id: 'impact', label: 'Impact Focus', icon: 'fa-crosshairs' },
                    ].map((p) => (
                      <button
                        key={p.id}
                        onClick={() => setCameraPreset(p.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                          cameraPreset === p.id
                            ? 'bg-rose-600 text-white'
                            : 'text-gray-400 hover:text-white'
                        }`}
                        title={p.label}
                      >
                        <i className={`fas ${p.icon}`}></i>
                        <span className="hidden sm:inline">{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-gray-500 p-8 text-center">
                <i className="fas fa-cube text-5xl mb-3 opacity-40"></i>
                <div className="text-lg font-bold text-gray-300">No Accident Selected</div>
                <p className="text-xs text-gray-400 max-w-sm mt-1">
                  Select a recorded collision incident from the sidebar to inspect the 3D physics reconstruction.
                </p>
              </div>
            )}
          </div>

          {/* Quick Scene Controls Description Bar */}
          <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 px-2">
            <div className="flex items-center gap-4">
              <span><i className="fas fa-hand-pointer mr-1"></i> Left-Click Drag: Orbit</span>
              <span><i className="fas fa-arrows-up-down-left-right mr-1"></i> Right-Click: Pan</span>
              <span><i className="fas fa-magnifying-glass-plus mr-1"></i> Scroll: Zoom</span>
            </div>
            <span>Procedural Shader Materials + Contact Shadows</span>
          </div>
        </div>

        {/* Accident Feed & Telemetry Sidebar (3 Cols) */}
        <div className="xl:col-span-3 space-y-4">
          <div className="card rounded-3xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-sm flex flex-col h-[580px]">
            <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white text-sm flex items-center gap-2">
                  <i className="fas fa-database text-rose-500"></i> Collision Records
                </h3>
                <p className="text-[11px] text-gray-400">Click any incident to simulate</p>
              </div>
              <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-700 font-bold text-gray-600 dark:text-gray-300">
                {accidents.length} Logged
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {accidents.length === 0 ? (
                <div className="p-6 text-center text-gray-400 text-xs">
                  No accident records in database. Run a video detection first.
                </div>
              ) : (
                accidents.map((acc, idx) => (
                  <button
                    key={acc.id || idx}
                    onClick={() => {
                      setSelectedIdx(idx);
                      setProgress(0);
                    }}
                    className={`w-full text-left p-3 rounded-2xl transition-all text-xs border ${
                      selectedIdx === idx
                        ? 'bg-rose-500/10 border-rose-500/40 dark:bg-rose-500/20 shadow-sm'
                        : 'bg-gray-50 dark:bg-gray-700/40 border-transparent hover:bg-gray-100 dark:hover:bg-gray-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-extrabold text-gray-900 dark:text-white">
                        Incident #{acc.id || idx + 1}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                        acc.severity === 'high'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                          : acc.severity === 'medium'
                          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                          : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
                      }`}>
                        {acc.severity}
                      </span>
                    </div>

                    <div className="space-y-1 text-gray-600 dark:text-gray-300">
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Participants:</span>
                        <span className="font-semibold text-rose-500 truncate max-w-[130px]">
                          {acc.type || 'car-car'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Confidence:</span>
                        <span className="font-mono font-bold text-indigo-500">
                          {((acc.confidence || 0) * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-gray-400">Frame #:</span>
                        <span className="font-mono">{acc.frame_number || 'N/A'}</span>
                      </div>
                      {acc.timestamp && (
                        <div className="text-[10px] text-gray-400 pt-1 border-t border-gray-200 dark:border-gray-600 truncate">
                          {new Date(acc.timestamp).toLocaleTimeString()}
                        </div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
