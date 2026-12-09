'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, Sun } from 'lucide-react';
import { brand } from '@/lib/public-api';

const Hero3D = dynamic(() => import('./hero-3d'), {
  ssr: false,
  loading: () => (
    <section className="scroll-3d-stage scroll-3d-fallback">
      <div className="scroll-3d-sticky">
        <div className="scroll-3d-overlay site-width">
          <div className="scroll-3d-copy">
            <span className="eyebrow">
              <Sun size={15} aria-hidden /> ROOFTOP SOLAR, ENGINEERED
            </span>
            <h1>
              Make the most of <em>your roof.</em>
            </h1>
            <p>Preparing interactive 3D solar rooftop…</p>
            <div className="hero-actions">
              <Link className="button button-amber" href="/solar-calculator">
                Design your solar roof <ArrowRight size={17} aria-hidden />
              </Link>
            </div>
          </div>
          <div className="hero-3d-inline-loader" aria-hidden="true">
            <div className="intro-solar-ring" style={{ width: 120, height: 120 }}>
              <svg viewBox="0 0 180 180" className="intro-ring-svg">
                <defs>
                  <linearGradient id="solarHeroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#38bdf8" />
                  </linearGradient>
                </defs>
                <circle cx="90" cy="90" r="82" className="intro-ring-track" />
                <circle cx="90" cy="90" r="64" className="intro-ring-inner" />
              </svg>
            </div>
            <small className="intro-credit-row" style={{ marginTop: 10 }}>
              <span>{brand}</span> · <strong>The Angaar Labs</strong>
            </small>
          </div>
        </div>
      </div>
    </section>
  ),
});

export default function Hero3DWrapper() {
  return <Hero3D />;
}
