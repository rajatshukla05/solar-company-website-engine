'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';
import { ArrowDown, ArrowRight, Sun } from 'lucide-react';
import { createSolarPanelTexture } from '@/lib/solar-texture';

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export default function Hero3D() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [scrollPct, setScrollPct] = useState(0);

  useEffect(() => {
    const container = canvasRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#090d16', 0.028);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(8.6, 4.1, 9.8);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight('#cbd5e1', 0.6));
    scene.add(new THREE.HemisphereLight('#bae6fd', '#0f172a', 0.65));

    const sunLight = new THREE.DirectionalLight('#fde68a', 2.5);
    sunLight.position.set(7.5, 9.5, 6);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 30;
    sunLight.shadow.camera.left = -7;
    sunLight.shadow.camera.right = 7;
    sunLight.shadow.camera.top = 7;
    sunLight.shadow.camera.bottom = -7;
    sunLight.shadow.bias = -0.001;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.95);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Glowing sun sphere
    const sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
    );
    sunOrb.position.set(6.5, 7.2, 5.0);
    scene.add(sunOrb);

    // Architectural ground plane & grid
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.5, 0.2, 64),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.88, metalness: 0.15 }),
    );
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(16, 28, '#334155', '#1e293b');
    grid.position.y = 0.01;
    scene.add(grid);

    // House group
    const house = new THREE.Group();
    scene.add(house);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72, metalness: 0.06 });
    const darkTrim = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.28,
      roughness: 0.15,
      metalness: 0.85,
    });

    // Main architectural volume
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.85, 4.4), wallMat);
    mainBody.position.y = 0.925;
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;
    house.add(mainBody);

    // Side wing
    const sideWing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.45, 3.0), wallMat);
    sideWing.position.set(-3.6, 0.725, 0.4);
    sideWing.castShadow = true;
    sideWing.receiveShadow = true;
    house.add(sideWing);

    // Glowing architectural windows
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.65, 0.08), glassMat);
    frontGlass.position.set(0.2, 0.96, 2.21);
    house.add(frontGlass);

    const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 2.4), glassMat);
    rightGlass.position.set(2.91, 0.96, 0);
    house.add(rightGlass);

    const wingGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.08), glassMat);
    wingGlass.position.set(-3.6, 0.75, 1.91);
    house.add(wingGlass);

    // Roof slab & parapets
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.18, 4.6), darkTrim);
    roofSlab.position.y = 1.92;
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    house.add(roofSlab);

    const parapetMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65, metalness: 0.1 });
    const parapets: Array<[number, number, number, number, number, number]> = [
      [6.0, 0.26, 0.15, 0, 2.1, 2.22],
      [6.0, 0.26, 0.15, 0, 2.1, -2.22],
      [0.15, 0.26, 4.4, -2.92, 2.1, 0],
      [0.15, 0.26, 4.4, 2.92, 2.1, 0],
    ];
    for (const [w, h, d, x, y, z] of parapets) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), parapetMat);
      p.position.set(x, y, z);
      p.castShadow = true;
      p.receiveShadow = true;
      house.add(p);
    }

    // Roof obstacle (water tank)
    const obstacle = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.55, 0.75),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.55, metalness: 0.3 }),
    );
    obstacle.position.set(-2.1, 2.28, -1.35);
    obstacle.castShadow = true;
    obstacle.receiveShadow = true;
    house.add(obstacle);

    // Solar Panel Array (2 rows x 4 panels = 8 panels)
    const panelTexture = createSolarPanelTexture();
    const cellMat = new THREE.MeshStandardMaterial({
      map: panelTexture ?? undefined,
      color: panelTexture ? '#ffffff' : '#163b60',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.05,
      roughness: 0.2,
      metalness: 0.58,
    });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.28, metalness: 0.85 });
    const strutMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.4, metalness: 0.7 });

    const arrayGroup = new THREE.Group();
    arrayGroup.position.set(0.45, 2.02, 0.15);
    house.add(arrayGroup);

    const panelGeo = new THREE.BoxGeometry(0.98, 0.04, 1.42);
    const frameGeo = new THREE.BoxGeometry(1.04, 0.03, 1.48);
    const strutGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8);

    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const unit = new THREE.Group();
        unit.position.set((col - 1.5) * 1.12, 0.24, (row - 0.5) * 1.62);

        const tilted = new THREE.Group();
        tilted.rotation.x = 0.26;
        const frame = new THREE.Mesh(frameGeo, frameMat);
        frame.castShadow = true;
        tilted.add(frame);

        const cell = new THREE.Mesh(panelGeo, cellMat);
        cell.position.y = 0.012;
        cell.castShadow = true;
        tilted.add(cell);
        unit.add(tilted);

        const backStrut = new THREE.Mesh(strutGeo, strutMat);
        backStrut.position.set(0, -0.05, -0.38);
        unit.add(backStrut);

        arrayGroup.add(unit);
      }
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastReportedPct = -1;

    const onScroll = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      const totalScrollable = Math.max(1, stage.offsetHeight - window.innerHeight);
      const scrolled = clamp01(-rect.top / totalScrollable);
      progressRef.current = scrolled;
      const rounded = Math.round(scrolled * 100);
      if (Math.abs(rounded - lastReportedPct) >= 2) {
        lastReportedPct = rounded;
        setScrollPct(rounded);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      pointerRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    onScroll();

    let frameId = 0;
    let smoothProgress = progressRef.current;
    const clock = new THREE.Clock();

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      smoothProgress = lerp(smoothProgress, progressRef.current, reducedMotion ? 1 : 0.08);
      const p = smoothProgress;

      // 3D camera flyover: Front architectural view -> Elevated roof view -> Top-down solar array
      const camX = lerp(8.6, 0.3, Math.pow(p, 0.85)) + pointerRef.current.x * 0.45 * (1 - p * 0.5);
      const camY = lerp(4.1, 7.4, p) - pointerRef.current.y * 0.25;
      const camZ = lerp(9.8, 2.4, Math.pow(p, 0.9));
      camera.position.set(camX, camY, camZ);

      const lookX = lerp(-0.4, 0.45, p);
      const lookY = lerp(1.2, 2.15, p);
      const lookZ = lerp(0.0, 0.15, p);
      camera.lookAt(lookX, lookY, lookZ);

      // Subtle panel solar-energy highlight as camera flies over the roof
      cellMat.emissiveIntensity = lerp(0.04, 0.26, p);
      sunOrb.position.y = 7.2 + Math.sin(t * 0.8) * 0.18;

      renderer.render(scene, camera);
    };
    animate();

    const observer = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    observer.observe(container);

    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      observer.disconnect();
      panelTexture?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const showRoofPhase = scrollPct >= 38;

  return (
    <section ref={stageRef} className="scroll-3d-stage" aria-label="Interactive 3D solar house showcase">
      <div className="scroll-3d-sticky">
        <div ref={canvasRef} className="scroll-3d-canvas" />

        <div className="scroll-3d-overlay site-width">
          <div className={`scroll-3d-copy ${showRoofPhase ? 'is-dimmed' : ''}`}>
            <span className="eyebrow">
              <Sun size={15} aria-hidden /> ROOFTOP SOLAR, ENGINEERED
            </span>
            <h1>
              Make the most of <em>your roof.</em>
            </h1>
            <p>
              Scroll to fly over the 3D solar rooftop, then map your own roof from satellite imagery for a 25-year savings estimate.
            </p>
            <div className="hero-actions">
              <Link className="button button-amber" href="/solar-calculator">
                Design your solar roof <ArrowRight size={17} aria-hidden />
              </Link>
              <a className="text-link" href="#services">
                Scroll to explore <ArrowDown size={16} aria-hidden />
              </a>
            </div>
          </div>

          <div className={`scroll-3d-roof-card ${showRoofPhase ? 'is-visible' : ''}`}>
            <span className="eyebrow">ROOFTOP ARRAY VIEW</span>
            <h2>8-Panel Solar Array · 4.32 kW</h2>
            <p>
              Obstacle-aware layout with edge clearance, tilted monocrystalline modules, and real-time shadow modeling.
            </p>
            <div className="scroll-3d-metrics">
              <div>
                <small>Estimated Output</small>
                <strong>~6,307 kWh/yr</strong>
              </div>
              <div>
                <small>Payback Target</small>
                <strong>~4.0 Years</strong>
              </div>
            </div>
            <Link className="button button-amber" href="/solar-calculator">
              Map your own roof <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
        </div>

        <div className="scroll-3d-cue" aria-hidden="true">
          <span>{showRoofPhase ? 'Keep scrolling to enter platform' : 'Scroll to fly over the roof'}</span>
          <div className="scroll-3d-track">
            <div className="scroll-3d-fill" style={{ width: `${Math.max(8, scrollPct)}%` }} />
          </div>
        </div>
      </div>
    </section>
  );
}
