'use client';
import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculate,
  sampleSettings,
  type CalculatorSettings,
  type EstimateInput,
  type EstimateResult,
} from '@solar/core';
import type { Drawing } from './roof-map';
import { formatRupees, post, publicApi } from '@/lib/public-api';
import LeadForm from './lead-form';

const Map = dynamic(() => import('./roof-map'), {
  ssr: false,
  loading: () => <div className="map-canvas notice">Loading roof map…</div>,
});
const empty: Drawing = { roofs: [], obstacles: [] };

export default function Designer({
  initialProperty,
}: {
  initialProperty?: EstimateInput['propertyType'];
}) {
  const [history, setHistory] = useState<Drawing[]>([empty]);
  const [city, setCity] = useState('Mathura');
  const [mode, setMode] = useState('bill');
  const [usage, setUsage] = useState('3000');
  const [propertyType, setProperty] = useState<EstimateInput['propertyType']>(
    initialProperty ?? 'RESIDENTIAL',
  );
  const [roofType, setRoofType] = useState<EstimateInput['roofType']>('FLAT');
  const [configuration, setConfig] = useState<EstimateInput['configuration']>('RECOMMENDED');
  const [angle, setAngle] = useState('auto');
  const [settings, setSettings] = useState<CalculatorSettings>();
  const [offlinePreview, setOfflinePreview] = useState(false);
  const [cityNotice, setCityNotice] = useState('');
  const [result, setResult] = useState<{ input: EstimateInput; value: EstimateResult }>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const drawing = history[history.length - 1];

  useEffect(() => {
    let live = true;
    publicApi<CalculatorSettings>('/public/settings/calculator')
      .then((s) => {
        if (!live) return;
        setSettings(s);
        setOfflinePreview(false);
        setError('');
        setCity((c) => (s.cities.some((v) => v.active && v.name === c) ? c : s.defaultCity));
      })
      .catch(() => {
        if (!live) return;
        setSettings(sampleSettings);
        setOfflinePreview(true);
      });
    return () => {
      live = false;
    };
  }, [retry]);

  const input = useMemo<EstimateInput>(
    () => ({
      city,
      propertyType,
      roofType,
      configuration,
      ...(mode === 'bill'
        ? { monthlyBillPaise: Math.round(Number(usage) * 100) }
        : { monthlyUnits: Number(usage) }),
      ...(drawing.roofs.length
        ? {
            roof: {
              ...drawing,
              ...(angle === 'auto' ? {} : { orientationDegrees: Number(angle) }),
            },
          }
        : {}),
    }),
    [city, propertyType, roofType, configuration, mode, usage, drawing, angle],
  );

  useEffect(() => {
    if (!settings) return;
    if (offlinePreview) {
      try {
        setError('');
        setResult({ input, value: calculate(input, settings) });
      } catch (err) {
        setError((err as Error).message);
      }
      return;
    }
    const controller = new AbortController();
    setError('');
    const timer = setTimeout(() => {
      post<EstimateResult>(
        '/public/calculate',
        { ...input, settingsVersion: settings.version },
        controller.signal,
      )
        .then((value) => {
          if (!controller.signal.aborted) setResult({ input, value });
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError((e as Error).message);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input, settings, offlinePreview, retry]);

  const r = result?.input === input ? result.value : undefined;
  const chartData = useMemo(
    () =>
      r?.yearly.map((y) => ({
        year: `Y${y.year}`,
        cumulative: Math.round(y.cumulativeSavingsPaise / 100),
      })) ?? [],
    [r],
  );

  function handleLocationSelect(label: string) {
    if (!settings) return;
    const lower = label.toLowerCase();
    const matched = settings.cities.find(
      (c) => c.active && lower.includes(c.name.trim().toLowerCase()),
    );
    if (matched) {
      setCity(matched.name);
      setCityNotice(`Tariff city switched to ${matched.name}.`);
    } else {
      const place = label.split(',')[0]?.trim() || label;
      setCityNotice(
        `Map moved to ${place}. Only Admin-configured cities appear in Tariff city, so estimate uses ${city} rates.`,
      );
    }
  }

  function change(d: Drawing) {
    setHistory((h) => [...h.slice(-19), d]);
  }

  return (
    <div className="site-width designer">
      <span className="eyebrow">ROOFTOP PLANNER</span>
      <h1>Design your solar roof.</h1>
      <p className="intro">
        Outline your roof on the satellite map to see real-scale panel placement, or estimate directly from your monthly electricity bill.
      </p>
      {offlinePreview && (
        <p className="notice" role="status">
          Preview mode (database offline) — using illustrative sample rates and local panel calculation. Connect MongoDB to save enquiries.{' '}
          <button type="button" className="small-btn" onClick={() => setRetry((i) => i + 1)}>
            Reconnect
          </button>
        </p>
      )}
      <div className="design-grid">
        <div>
          <Map
            drawing={drawing}
            change={change}
            undo={() => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h))}
            canUndo={history.length > 1}
            layout={r?.layout}
            onLocationSelect={handleLocationSelect}
          />
          <div className="map-tools">
            <label>
              Grid rotation{' '}
              <select value={angle} onChange={(e) => setAngle(e.target.value)}>
                {['auto', '0', '15', '30', '45', '60', '75', '90', '105', '120', '135', '150', '165'].map((a) => (
                  <option key={a} value={a}>
                    {a === 'auto' ? 'Automatic' : `${a}°`}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!drawing.roofs.length && !drawing.obstacles.length}
              onClick={() => {
                if (confirm('Clear all roof and obstacle outlines?')) change(empty);
              }}
            >
              Reset drawing
            </button>
          </div>
        </div>
        <aside className="design-aside">
          <section className="settings-panel">
            <h2>Electricity &amp; property</h2>
            <div className="form-grid">
              <label>
                Tariff city
                <select value={city} onChange={(e) => setCity(e.target.value)}>
                  {(settings?.cities.filter((c) => c.active).map((c) => c.name) ?? [city]).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Estimate from
                <select
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value);
                    setUsage('');
                  }}
                >
                  <option value="bill">Monthly bill</option>
                  <option value="units">Monthly usage</option>
                </select>
              </label>
              <label>
                {mode === 'bill' ? 'Monthly bill (₹)' : 'Monthly usage (kWh)'}
                <input
                  type="number"
                  min=".01"
                  step="any"
                  value={usage}
                  onChange={(e) => setUsage(e.target.value)}
                />
              </label>
              <label>
                Property
                <select
                  value={propertyType}
                  onChange={(e) => setProperty(e.target.value as typeof propertyType)}
                >
                  {['RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL'].map((x) => (
                    <option value={x} key={x}>
                      {x.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Roof type
                <select
                  value={roofType}
                  onChange={(e) => setRoofType(e.target.value as typeof roofType)}
                >
                  {['FLAT', 'SLOPED', 'OTHER'].map((x) => (
                    <option value={x} key={x}>
                      {x.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Configuration
                <select
                  value={configuration}
                  onChange={(e) => setConfig(e.target.value as typeof configuration)}
                >
                  {['BUDGET', 'RECOMMENDED', ...(drawing.roofs.length ? ['MAX'] : [])].map((x) => (
                    <option value={x} key={x}>
                      {x.toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          {cityNotice && (
            <p className="notice" role="status">
              {cityNotice}
            </p>
          )}
          {error ? (
            <div role="alert" className="error-msg">
              {error}{' '}
              <button type="button" className="small-btn" onClick={() => setRetry((i) => i + 1)}>
                Retry
              </button>
            </div>
          ) : (
            !r && (
              <p className="notice" role="status">
                Updating estimate…
              </p>
            )
          )}
          {r && (
            <section className="results-panel">
              <h2>Your estimate</h2>
              <div className="metrics">
                {[
                  ['Selected system', `${r.systemKw.toFixed(2)} kW`],
                  ['Selected panels', r.chosenPanels],
                  ['Annual savings', formatRupees(r.annualSavingsPaise)],
                  [
                    'Simple payback',
                    r.simplePaybackYears == null ? '—' : `${r.simplePaybackYears.toFixed(1)} years`,
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <div className="ledger">
                {[
                  ['Drawn roof area', r.roofAreaM2 != null ? `${r.roofAreaM2.toFixed(1)} m²` : 'Bill-only'],
                  ['Recommended panels', r.recommendedPanels],
                  ['Area-based capacity', r.theoreticalMaxPanels ?? 'Draw a roof'],
                  ['Feasible roof layout', r.feasiblePanels ?? 'Draw a roof'],
                  ['Gross cost', formatRupees(r.grossCostPaise)],
                  ['Illustrative subsidy', formatRupees(r.subsidyPaise)],
                  ['Net cost', formatRupees(r.netCostPaise)],
                  ['Annual CO₂ offset', `${Math.round(r.annualCo2Kg)} kg/yr`],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <details open>
                <summary>25-year cumulative savings</summary>
                <div style={{ width: '100%', height: 170, marginTop: 10 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="year" tick={{ fontSize: 11 }} interval={4} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        width={54}
                        tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
                      />
                      <Tooltip
                        formatter={(value) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Cumulative savings']}
                      />
                      <Area
                        type="monotone"
                        dataKey="cumulative"
                        stroke="#0b3d2e"
                        fill="#d6eadf"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <p>
                  Year 1 · {formatRupees(r.annualSavingsPaise)}
                  <br />
                  Year 25 cumulative · {formatRupees(r.cumulativeSavingsPaise)}
                </p>
              </details>
              <details>
                <summary>Assumptions and site checks</summary>
                <p>
                  Settings v{r.settingsVersion}. Tariff ₹{r.tariffPaise / 100}/kWh. Export ₹
                  {r.exportRatePaise / 100}/kWh. Generation {r.generationPerKwPerDay} kWh/kW/day. Grid rotation controls panel placement. A survey checks tilt, shading, structure and wiring.
                </p>
                {r.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </details>
              <p className="notice">Estimate — final values after site survey.</p>
              <a className="button button-primary mobile-lead-link" href="#enquiry">
                Request a site survey
              </a>
            </section>
          )}
        </aside>
      </div>
      {r && <LeadForm estimate={{ ...input, settingsVersion: r.settingsVersion }} />}
    </div>
  );
}
