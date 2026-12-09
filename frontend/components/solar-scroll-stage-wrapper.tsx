'use client';

import dynamic from 'next/dynamic';

const SolarScrollStage = dynamic(() => import('./solar-scroll-stage'), {
  ssr: false,
  loading: () => (
    <section className="scroll-3d-stage scroll-3d-fallback">
      <div className="scroll-3d-sticky">
        <div className="scroll-3d-overlay site-width">
          <div className="solar-stage-card is-active">
            <span className="eyebrow">01 · SATELLITE MAPPING</span>
            <h2>Loading 3D solar array walkthrough…</h2>
          </div>
        </div>
      </div>
    </section>
  ),
});

export default function SolarScrollStageWrapper() {
  return <SolarScrollStage />;
}
