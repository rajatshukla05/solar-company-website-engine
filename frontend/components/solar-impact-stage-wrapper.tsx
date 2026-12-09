'use client';

import dynamic from 'next/dynamic';

const SolarImpactStage = dynamic(() => import('./solar-impact-stage'), {
  ssr: false,
  loading: () => (
    <section className="scroll-3d-stage scroll-3d-fallback">
      <div className="scroll-3d-sticky">
        <div className="scroll-3d-overlay site-width">
          <div className="solar-stage-card is-active">
            <span className="eyebrow">SOLAR ECOSYSTEM</span>
            <h2>Loading 3D solar impact view…</h2>
          </div>
        </div>
      </div>
    </section>
  ),
});

export default function SolarImpactStageWrapper() {
  return <SolarImpactStage />;
}
