'use client';

import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { GeoJsonObject } from 'geojson';
import type { Estimate } from './lead-types';
import 'leaflet/dist/leaflet.css';

function geometries(source: unknown): GeoJsonObject[] {
  if (Array.isArray(source)) return source.flatMap(geometries);
  if (!source || typeof source !== 'object') return [];
  const shape = source as Record<string, unknown>;
  if (shape.type === 'Feature' || shape.type === 'FeatureCollection' || shape.type === 'Polygon' || shape.type === 'MultiPolygon') return [shape as unknown as GeoJsonObject];
  return geometries(shape.geometry ?? shape.polygon ?? shape.geojson);
}

export default function SavedMap({ estimate }: { estimate: Estimate }) {
  const canvas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const shape = estimate.geometry as { roofs?: unknown; obstacles?: unknown } | undefined;
    const layout = estimate.layout as { panels?: unknown } | undefined;
    const roofs = geometries(shape?.roofs ?? shape);
    if (!roofs.length) return;
    const map = L.map(canvas.current, { scrollWheelZoom: false, maxZoom: 22 });
    L.tileLayer(process.env.NEXT_PUBLIC_TILE_URL || 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: process.env.NEXT_PUBLIC_TILE_ATTRIBUTION || 'Imagery © Esri',
      maxNativeZoom: 18,
      maxZoom: 22,
    }).addTo(map);
    const roofLayer = L.geoJSON(roofs, { style: { color: '#74d9a5', weight: 2, fillOpacity: 0.15 } }).addTo(map);
    L.geoJSON(geometries(shape?.obstacles), { style: { color: '#ffc578', weight: 2, fillOpacity: 0.35 } }).addTo(map);
    L.geoJSON(geometries(layout?.panels ?? layout), { style: { color: '#a7cff4', weight: 1, fillColor: '#112b49', fillOpacity: 0.9 } }).addTo(map);
    const bounds = roofLayer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { maxZoom: 21, padding: [18, 18] });
    else map.setView([27.49, 77.67], 15);
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(canvas.current);
    return () => {
      observer.disconnect();
      map.remove();
    };
  }, [estimate]);
  return <div className="ad-map" ref={canvas} role="region" aria-label="Satellite map of saved roof, obstacles, and panels" />;
}
