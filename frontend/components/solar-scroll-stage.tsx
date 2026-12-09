'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { ArrowRight, MapPinned, PanelsTopLeft, ShieldCheck } from 'lucide-react';
import { createSolarPanelTexture } from '@/lib/solar-texture';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const slides = [
  {
    icon: MapPinned,
    eyebrow: '01 · SATELLITE MAPPING',
    title: 'Locate & outline your exact roof.',
    body: 'Search your address on satellite imagery, draw multiple roof polygons, and mark water tanks or shaded obstructions so nothing gets double-counted.',
  },
  {
    icon: PanelsTopLeft,
    eyebrow: '02 · METRIC PANEL ENGINEERING',
    title: 'Physically scaled panel placement.',
    body: 'We project your roof into local metric coordinates, apply edge and obstacle clearances, and test orientations to fit real 540W panels.',
  },
  {
    icon: ShieldCheck,
    eyebrow: '03 · VERIFIED FINANCIAL CLARITY',
    title: '25-year savings before your survey.',
    body: 'Review gross cost, illustrative residential subsidy, net cost, and 25-year degradation-adjusted savings, then book an engineering site visit.',
  },
] as const;

export default function SolarScrollStage() {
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
    scene.fog = new THREE.FogExp2('#090d16', 0.032);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(-4.8, 2.2, 5.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.65));
    scene.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.6));

    const sunLight = new THREE.DirectionalLight('#fde68a', 2.6);
    sunLight.position.set(6, 9, 5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.0);
    rimLight.position.set(-7, 4, -5);
    scene.add(rimLight);

    // Architectural concrete roof deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.3, 8.5),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.78, metalness: 0.15 }),
    );
    deck.position.y = -0.15;
    deck.receiveShadow = true;
    scene.add(deck);

    const grid = new THREE.GridHelper(18, 28, '#334155', '#0f172a');
    grid.position.y = 0.01;
    scene.add(grid);

    // Full-scale 6x2 solar array with mounting rails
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
    const railMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.4, metalness: 0.75 });

    const arrayGroup = new THREE.Group();
    arrayGroup.position.set(1.2, 0, 0);
    scene.add(arrayGroup);

    const panelGeo = new THREE.BoxGeometry(1.12, 0.04, 1.82);
    const frameGeo = new THREE.BoxGeometry(1.18, 0.03, 1.88);
    const strutGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.52, 8);

    for (let row = 0; row < 2; row++) {
      // Horizontal mounting rail per row
      const rail = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.05, 0.06), railMat);
      rail.position.set(0, 0.42, (row - 0.5) * 2.3);
      arrayGroup.add(rail);

      for (let col = 0; col < 6; col++) {
        const unit = new THREE.Group();
        unit.position.set((col - 2.5) * 1.28, 0.46, (row - 0.5) * 2.3);

        const tilted = new THREE.Group();
        tilted.rotation.x = 0.32;
        const frame = new THREE.Mesh(frameGeo, frameMat);
        frame.castShadow = true;
        tilted.add(frame);

        const cell = new THREE.Mesh(panelGeo, cellMat);
        cell.position.y = 0.012;
        cell.castShadow = true;
        tilted.add(cell);
        unit.add(tilted);

        const strut = new THREE.Mesh(strutGeo, railMat);
        strut.position.set(0, -0.22, -0.35);
        unit.add(strut);

        arrayGroup.add(unit);
      }
    }

    // Glowing golden energy conduit along front of array
    const pulseGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const pulseMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    const pulses: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(pulseGeo, pulseMat);
      p.position.set(-3.5, 0.14, 1.9);
      arrayGroup.add(p);
      pulses.push(p);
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

      // Glide camera smoothly along & above the solar array as user scrolls
      const camX = lerp(-4.8, 5.2, smoothP);
      const camY = lerp(2.0, 5.4, Math.sin(smoothP * Math.PI * 0.65));
      const camZ = lerp(5.4, 3.8, smoothP);
      camera.position.set(camX, camY, camZ);
      camera.lookAt(lerp(0.2, 2.2, smoothP), 0.45, 0);

      cellMat.emissiveIntensity = lerp(0.06, 0.24, Math.sin(smoothP * Math.PI));

      // Animate energy pulses flowing along the array conduit
      pulses.forEach((pulse, i) => {
        const phase = ((t * 0.45 + i / pulses.length) % 1);
        pulse.position.x = lerp(-3.8, 4.2, phase);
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
      pulseGeo.dispose();
      pulseMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section ref={stageRef} className="scroll-3d-stage solar-array-stage" aria-label="3D solar engineering walkthrough">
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
                  <Link className="button button-amber" href="/solar-calculator">
                    Open roof designer <ArrowRight size={17} aria-hidden />
                  </Link>
                </article>
              );
            })}
          </div>
        </div>

        <div className="scroll-3d-cue" aria-hidden="true">
          <span>Step {activeSlide + 1} of 3 · Scroll through solar engineering</span>
          <div className="scroll-3d-track">
            <div className="scroll-3d-fill" style={{ width: `${Math.max(10, scrollPct)}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}
