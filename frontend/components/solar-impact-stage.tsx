'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { ArrowRight, Building2, Factory, House } from 'lucide-react';
import { createSolarPanelTexture } from '@/lib/solar-texture';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const slides = [
  {
    icon: House,
    eyebrow: 'RESIDENTIAL · SUBSIDY & NET METERING',
    title: 'Lower your home electricity bill from day one.',
    body: 'Applicable residential subsidy slabs and net-metering export credits are modeled transparently against your city tariff.',
    href: '/subsidy',
    cta: 'Explore subsidy options',
  },
  {
    icon: Building2,
    eyebrow: 'COMMERCIAL & INDUSTRIAL · DAYTIME LOAD',
    title: 'Built for offices, institutions, and warehouses.',
    body: 'High-capacity roof layouts align daytime solar generation with your commercial meter demand and sanctioned load.',
    href: '/services/commercial',
    cta: 'Commercial solutions',
  },
  {
    icon: Factory,
    eyebrow: '25-YEAR IMPACT · VERIFIED SNAPSHOT',
    title: 'Track cumulative savings and CO₂ offset.',
    body: 'Every calculation models annual degradation and tariff escalation, then locks your exact roof geometry for site survey.',
    href: '/solar-calculator',
    cta: 'Calculate your roof',
  },
] as const;

export default function SolarImpactStage() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const [activeSlide, setActiveSlide] = useState(0);
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#090d16', 0.026);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(-6.5, 4.2, 8.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.6));
    scene.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.65));

    const sun = new THREE.DirectionalLight('#fde68a', 2.4);
    sun.position.set(7, 9, 6);
    sun.castShadow = true;
    scene.add(sun);

    const rim = new THREE.DirectionalLight('#38bdf8', 1.1);
    rim.position.set(-7, 5, -5);
    scene.add(rim);

    // Architectural base platform
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(8.2, 8.6, 0.24, 64),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85, metalness: 0.2 }),
    );
    platform.position.y = -0.12;
    platform.receiveShadow = true;
    scene.add(platform);

    const grid = new THREE.GridHelper(18, 28, '#334155', '#1e293b');
    grid.position.y = 0.01;
    scene.add(grid);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.7, metalness: 0.08 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.3 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.26,
      roughness: 0.16,
      metalness: 0.85,
    });

    const cellTex = createSolarPanelTexture();
    const cellMat = new THREE.MeshStandardMaterial({
      map: cellTex ?? undefined,
      color: cellTex ? '#ffffff' : '#163b60',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.08,
      roughness: 0.18,
      metalness: 0.62,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85 });
    const strutMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.4, metalness: 0.75 });
    const amberGlowMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });

    const cluster = new THREE.Group();
    cluster.position.set(1.4, 0, 0);
    scene.add(cluster);

    // 3 Property Archetypes with real framed multi-panel arrays + windows
    const buildings: Array<{ x: number; z: number; w: number; h: number; d: number; cols: number; rows: number }> = [
      { x: -2.6, z: 1.5, w: 2.3, h: 1.25, d: 1.9, cols: 3, rows: 1 },
      { x: 0.8, z: -1.4, w: 2.8, h: 2.25, d: 2.3, cols: 3, rows: 2 },
      { x: 3.7, z: 1.2, w: 3.4, h: 1.55, d: 2.7, cols: 4, rows: 2 },
    ];

    for (const b of buildings) {
      const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), wallMat);
      body.position.set(b.x, b.h / 2, b.z);
      body.castShadow = true;
      body.receiveShadow = true;
      cluster.add(body);

      const windowBand = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.74, 0.34, b.d + 0.04), glassMat);
      windowBand.position.set(b.x, b.h * 0.55, b.z);
      cluster.add(windowBand);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.14, 0.12, b.d + 0.14), roofMat);
      roof.position.set(b.x, b.h + 0.06, b.z);
      cluster.add(roof);

      // Framed individual solar panels on each roof
      const panelW = (b.w * 0.78) / b.cols;
      const panelD = (b.d * 0.68) / b.rows;
      for (let r = 0; r < b.rows; r++) {
        for (let c = 0; c < b.cols; c++) {
          const unit = new THREE.Group();
          const px = b.x + (c - (b.cols - 1) / 2) * (panelW + 0.06);
          const pz = b.z + (r - (b.rows - 1) / 2) * (panelD + 0.12);
          unit.position.set(px, b.h + 0.24, pz);

          const tilted = new THREE.Group();
          tilted.rotation.x = 0.28;
          tilted.add(new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.03, panelD), frameMat));

          const cell = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.04, 0.04, panelD - 0.04), cellMat);
          cell.position.y = 0.008;
          tilted.add(cell);
          unit.add(tilted);

          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), strutMat);
          strut.position.set(0, -0.09, -panelD * 0.25);
          unit.add(strut);

          cluster.add(unit);
        }
      }
    }

    // Rising 3D savings bars behind the skyline
    const bars: THREE.Mesh[] = [];
    for (let i = 0; i < 7; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1, 0.36), amberGlowMat);
      const targetH = 0.7 + i * 0.38;
      bar.position.set(-2.4 + i * 0.9, targetH / 2, -3.4);
      bar.scale.y = targetH;
      cluster.add(bar);
      bars.push(bar);
    }

    // Glowing energy orbs orbiting between buildings
    const orbGeo = new THREE.SphereGeometry(0.1, 14, 14);
    const orbMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const orbs: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(0, 0.4, 0);
      cluster.add(orb);
      orbs.push(orb);
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastSlide = -1;
    let lastPct = -1;

    const onScroll = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const total = Math.max(1, stage.offsetHeight - window.innerHeight);
      const p = clamp01(-rect.top / total);
      progressRef.current = p;

      const idx = p < 0.34 ? 0 : p < 0.68 ? 1 : 2;
      if (idx !== lastSlide) {
        lastSlide = idx;
        setActiveSlide(idx);
      }
      const pct = Math.round(p * 100);
      if (Math.abs(pct - lastPct) >= 2) {
        lastPct = pct;
        setScrollPct(pct);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    let isVisible = true;
    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 },
    );
    io.observe(stageRef.current!);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let frameId = 0;
    let smoothP = progressRef.current;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      if (!isVisible) return;
      const t = clock.getElapsedTime();
      smoothP = lerp(smoothP, progressRef.current, reducedMotion ? 1 : 0.08);

      const angle = lerp(-0.85, 0.75, smoothP);
      const radius = lerp(9.4, 8.2, smoothP);
      camera.position.set(
        Math.sin(angle) * radius + 0.8,
        lerp(3.8, 5.8, smoothP),
        Math.cos(angle) * radius,
      );
      camera.lookAt(1.0, 1.1, -0.4);

      bars.forEach((bar, i) => {
        const baseH = 0.7 + i * 0.38;
        const grow = clamp01(smoothP * 1.4 - i * 0.06);
        const h = Math.max(0.2, baseH * (0.35 + grow * 0.65));
        bar.scale.y = h;
        bar.position.y = h / 2;
      });

      orbs.forEach((orb, i) => {
        const a = t * 0.7 + (i * Math.PI * 2) / orbs.length;
        orb.position.set(Math.cos(a) * 3.2, 0.35 + Math.sin(t * 2 + i) * 0.15, Math.sin(a) * 2.1);
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', onScroll);
      io.disconnect();
      ro.disconnect();
      cellTex?.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section ref={stageRef} className="scroll-3d-stage solar-array-stage" aria-label="3D solar savings and grid ecosystem">
      <div className="scroll-3d-sticky">
        <div ref={canvasRef} className="scroll-3d-canvas" />

        <div className="scroll-3d-overlay site-width">
          <div className="solar-stage-slides">
            {slides.map((slide, idx) => {
              const Icon = slide.icon;
              const isActive = idx === activeSlide;
              return (
                <article
                  key={slide.eyebrow}
                  className={`solar-stage-card ${isActive ? 'is-active' : ''}`}
                  aria-hidden={!isActive}
                >
                  <span className="eyebrow">
                    <Icon size={15} aria-hidden /> {slide.eyebrow}
                  </span>
                  <h2>{slide.title}</h2>
                  <p>{slide.body}</p>
                  <Link className="button button-amber" href={slide.href}>
                    {slide.cta} <ArrowRight size={17} aria-hidden />
                  </Link>
                </article>
              );
            })}
          </div>
        </div>

        <div className="scroll-3d-cue" aria-hidden="true">
          <span>Impact {activeSlide + 1} of 3 · Scroll to explore solar scale</span>
          <div className="scroll-3d-track">
            <div className="scroll-3d-fill" style={{ width: `${Math.max(10, scrollPct)}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}
