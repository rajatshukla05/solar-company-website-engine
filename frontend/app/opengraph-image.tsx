import { ImageResponse } from 'next/og';
import { brand } from '@/lib/public-api';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 84px',
          background: 'linear-gradient(135deg, #090d16 0%, #0f172a 65%, #1e293b 100%)',
          color: '#ffffff',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#090d16',
              fontWeight: 800,
              fontSize: 22,
            }}
          >
            ☀
          </div>
          <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em' }}>{brand}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <span style={{ fontSize: 20, letterSpacing: '0.18em', color: '#fbbf24', fontWeight: 700 }}>
            ROOFTOP SOLAR DESIGNER &amp; LEAD ENGINE
          </span>
          <div style={{ fontSize: 66, fontWeight: 700, lineHeight: 1.06, letterSpacing: '-0.04em' }}>
            Map your roof. Estimate 25-year solar savings.
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22, color: '#94a3b8' }}>
          <span>Satellite Roof Mapping · Real-Scale Panel Layout</span>
          <span style={{ color: '#38bdf8' }}>Designed by The Angaar Labs</span>
        </div>
      </div>
    ),
    size,
  );
}
