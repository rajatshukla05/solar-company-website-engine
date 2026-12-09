'use client';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet-draw';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import { Ban, Layers, LocateFixed, ScanLine, Search, Undo2 } from 'lucide-react';
import type { RoofDesign, RoofLayout } from '@solar/core';
import { publicApi } from '@/lib/public-api';

type Shape = RoofDesign['roofs'][number];
export type Drawing = Pick<RoofDesign, 'roofs' | 'obstacles'>;
type Props = {
  drawing: Drawing;
  change: (drawing: Drawing) => void;
  undo: () => void;
  canUndo: boolean;
  layout?: RoofLayout | null;
  onLocationSelect?: (label: string) => void;
};

const colors = { roofs: '#a7ef8f', obstacles: '#ff925c' };
const satelliteAttribution = 'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community';
const streetAttribution = '© OpenStreetMap contributors';

export default function RoofMap(props: Props) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const shapes = useRef<L.FeatureGroup | null>(null);
  const satLayer = useRef<L.TileLayer | null>(null);
  const streetLayer = useRef<L.TileLayer | null>(null);
  const locationLayer = useRef<L.LayerGroup | null>(null);
  const layerKinds = useRef(new WeakMap<L.Layer, keyof Drawing>());
  const tool = useRef<L.Draw.Polygon | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const kind = useRef<keyof Drawing>('roofs');

  const [active, setActive] = useState('');
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ lat: number; lon: number; label: string }[]>([]);
  const [message, setMessage] = useState('');
  const [tileError, setTileError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(true);
  const [basemap, setBasemap] = useState<'satellite' | 'street'>('satellite');

  useEffect(() => {
    if (!node.current) return;
    const m = L.map(node.current, { maxZoom: 22, scrollWheelZoom: false }).setView([27.4924, 77.6737], 18);
    map.current = m;

    const sat = L.tileLayer(
      process.env.NEXT_PUBLIC_TILE_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxNativeZoom: 18,
        maxZoom: 22,
        attribution: process.env.NEXT_PUBLIC_TILE_ATTRIBUTION || satelliteAttribution,
      },
    ).addTo(m);
    sat.on('tileerror', () => setTileError(true));
    satLayer.current = sat;

    const street = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxNativeZoom: 19,
      maxZoom: 22,
      attribution: streetAttribution,
    });
    streetLayer.current = street;

    const group = L.featureGroup().addTo(m);
    shapes.current = group;
    locationLayer.current = L.layerGroup().addTo(m);

    m.addControl(
      new L.Control.Draw({
        position: 'topright',
        draw: false as unknown as L.Control.DrawConstructorOptions['draw'],
        edit: { featureGroup: group },
      }),
    );

    function sync() {
      const value: Drawing = { roofs: [], obstacles: [] };
      group.eachLayer((layer) => {
        if (layer instanceof L.Polygon) {
          value[layerKinds.current.get(layer) ?? 'roofs'].push(layer.toGeoJSON(9).geometry as Shape);
        }
      });
      latest.current.change(value);
    }

    m.on('draw:created', (event) => {
      const layer = (event as L.DrawEvents.Created).layer;
      layerKinds.current.set(layer, kind.current);
      group.addLayer(layer);
      sync();
    });
    m.on('draw:edited draw:deleted', sync);
    m.on('draw:drawstop', () => setActive(''));

    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(node.current);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
      shapes.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !satLayer.current || !streetLayer.current) return;
    if (basemap === 'satellite') {
      if (m.hasLayer(streetLayer.current)) m.removeLayer(streetLayer.current);
      if (!m.hasLayer(satLayer.current)) satLayer.current.addTo(m);
    } else {
      if (m.hasLayer(satLayer.current)) m.removeLayer(satLayer.current);
      if (!m.hasLayer(streetLayer.current)) streetLayer.current.addTo(m);
    }
  }, [basemap]);

  useEffect(() => {
    const group = shapes.current;
    if (!group) return;
    group.clearLayers();
    for (const key of ['roofs', 'obstacles'] as const) {
      for (const polygon of props.drawing[key]) {
        const layer = L.polygon(
          polygon.coordinates.map((r) => r.map(([lon, lat]) => L.latLng(lat, lon))),
          { color: colors[key], weight: 2, fillOpacity: 0.16 },
        );
        layerKinds.current.set(layer, key);
        group.addLayer(layer);
      }
    }
  }, [props.drawing]);

  useEffect(() => {
    const m = map.current;
    if (!m || !visible || !props.layout) return;
    const group = L.layerGroup().addTo(m);
    const panels = props.layout.panels;
    function render() {
      group.clearLayers();
      for (const panel of panels) {
        const ring = panel.coordinates[0];
        L.polygon(ring.map(([x, y]) => [y, x] as L.LatLngTuple), {
          color: '#b4cce1',
          weight: 0.8,
          fillColor: '#163b60',
          fillOpacity: 0.94,
          interactive: false,
        }).addTo(group);
        if (m!.getZoom() >= 20 && panels.length < 500) {
          for (const t of [0.25, 0.5, 0.75]) {
            const a = ring[0], b = ring[1], c = ring[2], d = ring[3];
            L.polyline(
              [
                [a[1] + (b[1] - a[1]) * t, a[0] + (b[0] - a[0]) * t],
                [d[1] + (c[1] - d[1]) * t, d[0] + (c[0] - d[0]) * t],
              ],
              { weight: 0.5, color: '#bac8e1', interactive: false },
            ).addTo(group);
          }
        }
      }
    }
    render();
    m.on('zoomend', render);
    return () => {
      m.off('zoomend', render);
      group.remove();
    };
  }, [props.layout, visible]);

  function draw(key: keyof Drawing) {
    if (!map.current) return;
    tool.current?.disable();
    kind.current = key;
    const handler = new L.Draw.Polygon(map.current as L.DrawMap, {
      allowIntersection: false,
      shapeOptions: { color: colors[key] },
    });
    tool.current = handler;
    handler.enable();
    setActive(key);
  }

  async function search(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setHits([]);
    try {
      const rows = await publicApi<typeof hits>('/public/geocode?q=' + encodeURIComponent(query.trim()));
      setHits(rows);
      if (!rows.length) setMessage('No matching address. Try a nearby landmark or switch to Street view.');
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setMessage('Location is unavailable in this browser.');
      return;
    }
    setMessage('Finding your high-accuracy location…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { latitude, longitude, accuracy } = p.coords;
        const m = map.current;
        if (m) {
          m.setView([latitude, longitude], 19);
          const loc = locationLayer.current;
          if (loc) {
            loc.clearLayers();
            L.circle([latitude, longitude], {
              radius: Math.min(accuracy, 500),
              color: '#38bdf8',
              weight: 1.5,
              fillColor: '#38bdf8',
              fillOpacity: 0.14,
              interactive: false,
            }).addTo(loc);
            L.circleMarker([latitude, longitude], {
              radius: 7,
              color: '#ffffff',
              weight: 2.5,
              fillColor: '#0284c7',
              fillOpacity: 1,
            })
              .bindPopup(`Detected position (±${Math.round(accuracy)} m)`)
              .addTo(loc)
              .openPopup();
          }
        }
        if (accuracy > 150) {
          setMessage(
            `Browser location accuracy is ±${Math.round(accuracy)} m (Wi-Fi/IP estimate). Switch to Street map or search your street/colony to pinpoint your exact roof.`,
          );
        } else {
          setMessage(`Centered on your location (±${Math.round(accuracy)} m). Click "Draw roof" to outline your roof.`);
        }
      },
      () => setMessage('Location permission denied or unavailable. Search for a landmark or pan the map.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  return (
    <section className="map-panel" aria-label="Satellite roof drawing">
      <form className="map-search" onSubmit={search}>
        <input
          aria-label="Address or landmark"
          placeholder="Search city, street, or landmark (e.g. Mathura)"
          required
          minLength={3}
          maxLength={180}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button disabled={busy} aria-label="Search address" title="Search address">
          <Search size={17} /> Search
        </button>
        <button type="button" onClick={locate} aria-label="Locate my device" title="Center map on my current location">
          <LocateFixed size={17} /> Locate me
        </button>
      </form>
      {hits.length > 0 && (
        <div className="search-results">
          {hits.map((h, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                locationLayer.current?.clearLayers();
                map.current?.setView([h.lat, h.lon], 19);
                setHits([]);
                setQuery(h.label);
                props.onLocationSelect?.(h.label);
              }}
            >
              {h.label}
            </button>
          ))}
        </div>
      )}
      <div className="map-tools">
        <button type="button" className={active === 'roofs' ? 'active' : ''} onClick={() => draw('roofs')}>
          <ScanLine size={16} /> Draw roof
        </button>
        <button type="button" className={active === 'obstacles' ? 'active' : ''} onClick={() => draw('obstacles')}>
          <Ban size={16} /> Exclude obstacle
        </button>
        <button type="button" disabled={!props.canUndo} onClick={props.undo}>
          <Undo2 size={15} /> Undo
        </button>
        <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)}>
          {visible ? 'Hide' : 'Show'} panels
        </button>
        <button
          type="button"
          onClick={() => setBasemap((b) => (b === 'satellite' ? 'street' : 'satellite'))}
          title="Switch between Satellite imagery and Street map"
        >
          <Layers size={15} /> {basemap === 'satellite' ? 'Street map' : 'Satellite'}
        </button>
        {active && (
          <button type="button" onClick={() => tool.current?.disable()}>
            Cancel draw
          </button>
        )}
      </div>
      <p className="notice" style={{ margin: '0 15px 10px' }}>
        {active
          ? 'Click each corner of the area on the map, then click the first point to finish.'
          : 'Step 1: Search or locate your building. Step 2: Click "Draw roof" and outline your roof. Step 3: Optionally exclude tanks or shade.'}
      </p>
      <div className="map-canvas" ref={node} aria-label="Interactive satellite map" />
      <div className="legend">
        <span><i style={{ background: colors.roofs }} />Roof</span>
        <span><i style={{ background: colors.obstacles }} />Exclusion</span>
        <span><i style={{ background: '#163b60' }} />Panel</span>
        {props.layout && (
          <strong>
            {props.layout.grossAreaM2.toFixed(1)} m² · {Math.round(props.layout.grossAreaSqFt)} sq ft
          </strong>
        )}
      </div>
      {tileError && (
        <p className="notice">
          Satellite imagery failed to load at this location. Switch to Street map or estimate directly from your electricity bill.
        </p>
      )}
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
