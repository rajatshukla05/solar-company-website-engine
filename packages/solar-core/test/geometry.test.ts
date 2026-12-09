import assert from 'node:assert/strict';
import { test } from 'node:test';
import polygonClipping from 'polygon-clipping';
import type { Polygon } from 'geojson';
import {
  analyzeRoof, calculate, layoutRoof, RoofGeometryError, roofDesignSchema, sampleSettings, type RoofDesign,
} from '../src/index.js';

type Point = [number, number];
const anchor: Point = [77.6737, 27.4924];
const metreLatitude = 6_371_008.8 * Math.PI / 180;
const metreLongitude = metreLatitude * Math.cos(anchor[1] * Math.PI / 180);

function geo([x, y]: Point): Point {
  return [anchor[0] + x / metreLongitude, anchor[1] + y / metreLatitude];
}

function metric([lng, lat]: number[]): Point {
  return [(lng - anchor[0]) * metreLongitude, (lat - anchor[1]) * metreLatitude];
}

function polygon(...rings: Point[][]): RoofDesign['roofs'][number] {
  return { type: 'Polygon', coordinates: rings.map((ring) => [...ring, ring[0]].map(geo)) };
}

function rectangle(x: number, y: number, w: number, h: number): Point[] {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}

const toClipper = (shape: Polygon) => shape.coordinates.map((ring) => ring.map(metric));

test('places physically dimensioned panels inside a roof with configured clearance and spacing', () => {
  const roof = polygon(rectangle(0, 0, 10, 6));
  const result = layoutRoof({ roofs: [roof], obstacles: [], orientationDegrees: 0 }, sampleSettings);
  assert.ok(Math.abs(result.grossAreaM2 - 60) < 0.001);
  assert.equal(result.theoreticalMaxPanels, 17);
  assert.ok(result.feasiblePanels >= 8);
  assert.equal(result.panels.length, result.feasiblePanels);
  assert.equal(result.orientationDegrees, 0);
  const [first, second, third] = result.panels[0].coordinates[0].map(metric);
  const lengths = [
    Math.hypot(first[0] - second[0], first[1] - second[1]),
    Math.hypot(second[0] - third[0], second[1] - third[1]),
  ].sort((a, b) => a - b);
  assert.ok(Math.abs(lengths[0] - sampleSettings.panelWidthM) < 0.000001);
  assert.ok(Math.abs(lengths[1] - sampleSettings.panelLengthM) < 0.000001);
  for (const panel of result.panels) {
    for (const [x, y] of panel.coordinates[0].map(metric)) {
      assert.ok(x >= 0.29999 && x <= 9.70001);
      assert.ok(y >= 0.29999 && y <= 5.70001);
    }
  }
});

test('never covers concave cutouts, roof holes, obstacles, other panels, or the obstacle gap', () => {
  const shell: Point[] = [[0, 0], [14, 0], [14, 7], [8, 7], [8, 14], [0, 14]];
  const roof = polygon(shell, rectangle(1, 6, 2.2, 3.1));
  const obstacles = [polygon(rectangle(7, 3, 1.5, 2.5)), polygon(rectangle(7.5, 4, 1.5, 2.5))];
  const layout = layoutRoof({ roofs: [roof], obstacles, orientationDegrees: 23 }, sampleSettings);
  assert.equal(layout.orientationDegrees, 23);
  assert.ok(layout.feasiblePanels > 10);
  assert.ok(Math.abs(layout.obstacleAreaM2 - 6) < 0.001);
  const roofClipper = toClipper(roof);
  const obstaclesWithGap = [
    polygon(rectangle(6.76, 3, 1.98, 2.5)),
    polygon(rectangle(7, 2.76, 1.5, 2.98)),
    polygon(rectangle(7.26, 4, 1.98, 2.5)),
    polygon(rectangle(7.5, 3.76, 1.5, 2.98)),
  ].map(toClipper);
  for (const [index, panel] of layout.panels.entries()) {
    const panelClipper = toClipper(panel);
    assert.deepEqual(polygonClipping.difference(panelClipper, roofClipper), []);
    for (const obstacle of obstaclesWithGap) {
      assert.deepEqual(polygonClipping.intersection(panelClipper, obstacle), []);
    }
    for (const previousPanel of layout.panels.slice(0, index)) {
      assert.deepEqual(polygonClipping.intersection(panelClipper, toClipper(previousPanel)), []);
    }
  }
});

test('rejects crossing edges, overlapping roofs, bad holes, and out-of-range coordinates', () => {
  const validRoof = polygon(rectangle(0, 0, 8, 8));
  const cases: [RoofDesign['roofs'], string][] = [
    [[polygon([[0, 0], [8, 8], [0, 8], [8, 0]])], 'SELF_INTERSECTION'],
    [[validRoof, polygon(rectangle(3, 3, 8, 8))], 'OVERLAPPING_ROOFS'],
    [[polygon(rectangle(0, 0, 8, 8), rectangle(7, 3, 2, 2))], 'INVALID_HOLE'],
    [[validRoof, polygon(rectangle(800, 0, 8, 8))], 'DESIGN_TOO_LARGE'],
  ];
  for (const [roofs, code] of cases) {
    assert.throws(() => analyzeRoof({ roofs, obstacles: [] }, sampleSettings),
      (error) => error instanceof RoofGeometryError && error.code === code);
  }
  const invalid = structuredClone(validRoof);
  invalid.coordinates[0][0][0] = Infinity;
  assert.equal(roofDesignSchema.safeParse({ roofs: [invalid], obstacles: [] }).success, false);
});

test('accepts adjoining roof sections without double-counting coverage', () => {
  const left = polygon(rectangle(0, 0, 10, 6));
  const right = polygon(rectangle(10, 0, 10, 6));
  const { grossAreaM2 } = analyzeRoof({ roofs: [left, right], obstacles: [] }, sampleSettings);
  assert.ok(Math.abs(grossAreaM2 - 120) < 0.002);
});

test('honors manual orientation and stores only panels from the selected configuration', () => {
  const design = { roofs: [polygon(rectangle(0, 0, 10, 6))], obstacles: [] };
  const estimate = calculate({
    city: 'Mathura', monthlyBillPaise: 300_000, propertyType: 'RESIDENTIAL', roofType: 'FLAT',
    roof: { ...design, orientationDegrees: 12 },
  }, sampleSettings);
  assert.ok(estimate.layout);
  assert.equal(estimate.layout.orientationDegrees, 12);
  assert.equal(estimate.layout.panels.length, estimate.chosenPanels);
  assert.ok(estimate.chosenPanels <= estimate.layout.feasiblePanels);
  const revised = layoutRoof({ ...design, orientationDegrees: 42 }, sampleSettings);
  assert.equal(revised.orientationDegrees, 42);
  assert.notDeepEqual(revised.panels, estimate.layout.panels);
});

test('returns no payback when geometry permits no panels even if the theoretical capacity is positive', () => {
  const roof = polygon(rectangle(0, 0, 15, 0.5));
  const estimate = calculate({
    city: 'Mathura', monthlyUnits: 300, propertyType: 'RESIDENTIAL', roofType: 'FLAT',
    roof: { roofs: [roof], obstacles: [] },
  }, sampleSettings);
  assert.ok(estimate.theoreticalMaxPanels! > 0);
  assert.equal(estimate.feasiblePanels, 0);
  assert.equal(estimate.recommendedPanels, 0);
  assert.equal(estimate.simplePaybackYears, null);
});
