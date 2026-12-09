import { area } from '@turf/area';
import polygonClipping from 'polygon-clipping';
import { roofDesignSchema, type RoofDesign } from './roof-schema.js';
export { roofDesignSchema, type RoofDesign } from './roof-schema.js';
import type { Polygon } from 'geojson';
import type { CalculatorSettings } from './settings.js';

export type RoofAnalysis = {
  grossAreaM2: number;
  grossAreaSqFt: number;
  usableAreaM2: number;
  obstacleAreaM2: number;
  theoreticalMaxPanels: number;
};

export type RoofLayout = RoofAnalysis & {
  feasiblePanels: number;
  panels: Polygon[];
  orientationDegrees: number;
  panelOrientation: 'PORTRAIT' | 'LANDSCAPE';
  algorithmVersion: string;
  workLimitReached: boolean;
  verificationStatus: 'UNVERIFIED';
};

export class RoofGeometryError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'RoofGeometryError';
  }
}

type Point = [number, number];
type LocalPolygon = Point[][];
type Box = { left: number; right: number; bottom: number; top: number };
type Segment = { start: Point; end: Point; bounds: Box };
type Shape = { rings: LocalPolygon; bounds: Box; edges: Segment[] };

const earthRadiusM = 6_371_008.8;
const radians = Math.PI / 180;
const epsilon = 1e-7;
const designRadiusM = 750;
const maxCandidatesPerTrial = 3500;
const maxPanels = 1600;
const algorithmVersion = 'local-metric-grid/1';

const distanceSquared = ([x, y]: Point, [a, b]: Point) => (x - a) ** 2 + (y - b) ** 2;

function bounds(points: Point[]): Box {
  let left = Infinity;
  let right = -Infinity;
  let bottom = Infinity;
  let top = -Infinity;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    bottom = Math.min(bottom, y);
    top = Math.max(top, y);
  }
  return { left, right, bottom, top };
}

function boxesNear(a: Box, b: Box, margin = 0): boolean {
  return a.left <= b.right + margin && a.right >= b.left - margin
    && a.bottom <= b.top + margin && a.top >= b.bottom - margin;
}

function side([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point): number {
  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return Math.abs(cross) <= epsilon ? 0 : Math.sign(cross);
}

function segmentsTouch(a: Segment, b: Segment): boolean {
  if (!boxesNear(a.bounds, b.bounds, epsilon)) return false;
  return side(a.start, a.end, b.start) * side(a.start, a.end, b.end) <= 0
    && side(b.start, b.end, a.start) * side(b.start, b.end, a.end) <= 0;
}

function ringEdges(ring: Point[]): Segment[] {
  return ring.slice(1).map((end, index) => {
    const start = ring[index];
    return { start, end, bounds: bounds([start, end]) };
  });
}

function insideRing([x, y]: Point, ring: Point[]): boolean {
  let inside = false;
  for (let index = 1; index < ring.length; index++) {
    const [ax, ay] = ring[index - 1];
    const [bx, by] = ring[index];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) {
      inside = !inside;
    }
  }
  return inside;
}

function insideShape(point: Point, rings: LocalPolygon): boolean {
  return insideRing(point, rings[0]) && !rings.slice(1).some((ring) => insideRing(point, ring));
}

function validatePolygon(rings: LocalPolygon) {
  const allEdges = rings.map(ringEdges);
  for (const edges of allEdges) {
    let twiceArea = 0;
    for (const [index, first] of edges.entries()) {
      const [ax, ay] = first.start;
      const [bx, by] = first.end;
      if (distanceSquared(first.start, first.end) < 1e-8) {
        throw new RoofGeometryError('DUPLICATE_VERTEX', 'Remove duplicate or nearly identical polygon vertices.');
      }
      twiceArea += ax * by - ay * bx;
      for (let next = index + 1; next < edges.length; next++) {
        const second = edges[next];
        if (next === index + 1 || (index === 0 && next === edges.length - 1)) {
          const shared = next === index + 1 ? first.end : first.start;
          const a = next === index + 1 ? first.start : first.end;
          const b = next === index + 1 ? second.end : second.start;
          const dot = (a[0] - shared[0]) * (b[0] - shared[0]) + (a[1] - shared[1]) * (b[1] - shared[1]);
          if (side(shared, a, b) !== 0 || dot <= 0) continue;
        } else if (!segmentsTouch(first, second)) {
          continue;
        }
        throw new RoofGeometryError('SELF_INTERSECTION', 'Polygon boundaries must not cross or fold over one another.');
      }
    }
    if (Math.abs(twiceArea) < 0.02) {
      throw new RoofGeometryError('RING_TOO_SMALL', 'Each polygon ring needs at least 0.01 m².');
    }
  }
  for (let index = 1; index < rings.length; index++) {
    const ring = rings[index];
    if (!insideRing(ring[0], rings[0])) {
      throw new RoofGeometryError('INVALID_HOLE', 'Each hole must sit entirely inside its polygon.');
    }
    for (let previous = 0; previous < index; previous++) {
      const sharedBoundary = allEdges[index].some((edge) =>
        allEdges[previous].some((other) => segmentsTouch(edge, other)));
      const nested = previous > 0
        && (insideRing(ring[0], rings[previous]) || insideRing(rings[previous][0], ring));
      if (sharedBoundary || nested) {
        throw new RoofGeometryError('INVALID_HOLE', 'Holes must be separated from polygon boundaries and other holes.');
      }
    }
  }
}

function makeProjection([originLng, originLat]: Point) {
  const longitudeScale = radians * earthRadiusM * Math.cos(originLat * radians);
  const latitudeScale = radians * earthRadiusM;
  return {
    project([lng, lat]: Point): Point {
      const deltaLng = ((lng - originLng + 540) % 360) - 180;
      const point: Point = [deltaLng * longitudeScale, (lat - originLat) * latitudeScale];
      if (distanceSquared(point, [0, 0]) > designRadiusM ** 2) {
        throw new RoofGeometryError('DESIGN_TOO_LARGE', 'Keep the design within 750 m of its first roof vertex.');
      }
      if (Math.abs(lng - originLng) > 180) {
        throw new RoofGeometryError('ANTIMERIDIAN', 'Designs crossing the antimeridian are unsupported.');
      }
      return point;
    },
    unproject([x, y]: Point): Point {
      return [originLng + x / longitudeScale, originLat + y / latitudeScale];
    },
  };
}

function prepareDesign(input: RoofDesign, settings: CalculatorSettings) {
  const design = roofDesignSchema.parse(input);
  const projection = makeProjection(design.roofs[0].coordinates[0][0]);
  const prepare = ({ coordinates }: RoofDesign['roofs'][number]): LocalPolygon => {
    const rings = coordinates.map((ring) => ring.map(projection.project));
    validatePolygon(rings);
    return rings;
  };
  const roofs = design.roofs.map(prepare);
  const obstacles = design.obstacles.map(prepare);

  for (const [index, roof] of roofs.entries()) {
    for (const other of roofs.slice(0, index)) {
      if (polygonClipping.intersection(roof, other).length > 0) {
        throw new RoofGeometryError('OVERLAPPING_ROOFS', 'Draw roof sections without overlapping area.');
      }
    }
  }

  const grossAreaM2 = design.roofs.reduce((sum, roof) => sum + area(roof), 0);
  const usableAreaM2 = grossAreaM2 * settings.usableFactor;
  const obstacleUnion = obstacles.length ? polygonClipping.union(obstacles[0], ...obstacles.slice(1)) : [];
  const obstacleAreaM2 = obstacleUnion.length
    ? roofs.reduce((sum, roof) => sum + polygonClipping.intersection(roof, obstacleUnion)
      .reduce((total, polygon) => total + area({
        type: 'Polygon',
        coordinates: polygon.map((ring) => ring.map(projection.unproject)),
      }), 0), 0)
    : 0;

  return {
    design, projection, roofs, obstacles,
    analysis: {
      grossAreaM2,
      grossAreaSqFt: grossAreaM2 * 10.7639104167,
      usableAreaM2,
      obstacleAreaM2,
      theoreticalMaxPanels: Math.floor(usableAreaM2 / settings.panelFootprintM2),
    },
  };
}

export function analyzeRoof(input: RoofDesign, settings: CalculatorSettings): RoofAnalysis {
  return prepareDesign(input, settings).analysis;
}

function makeRotation(degrees: number) {
  const cosine = Math.cos(degrees * radians);
  const sine = Math.sin(degrees * radians);
  return {
    align: ([x, y]: Point): Point => [x * cosine + y * sine, -x * sine + y * cosine],
    restore: ([x, y]: Point): Point => [x * cosine - y * sine, x * sine + y * cosine],
  };
}

function makeShape(polygon: LocalPolygon, align: (point: Point) => Point): Shape {
  const rings = polygon.map((ring) => ring.map(align));
  return { rings, bounds: bounds(rings[0]), edges: rings.flatMap(ringEdges) };
}

function boxRing({ left, right, bottom, top }: Box): Point[] {
  return [[left, bottom], [right, bottom], [right, top], [left, top], [left, bottom]];
}

function pointSegmentDistanceSquared(point: Point, { start, end }: Segment): number {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const fraction = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / (dx ** 2 + dy ** 2);
  const t = Math.min(1, Math.max(0, fraction));
  return distanceSquared(point, [start[0] + t * dx, start[1] + t * dy]);
}

function pointBoxDistanceSquared([x, y]: Point, box: Box): number {
  const dx = Math.max(0, box.left - x, x - box.right);
  const dy = Math.max(0, box.bottom - y, y - box.top);
  return dx ** 2 + dy ** 2;
}

function touchesBoundary(
  box: Box,
  corners: Point[],
  boxEdges: Segment[],
  edges: Segment[],
  clearance: number,
): boolean {
  const margin = Math.max(0, clearance - epsilon);
  const threshold = margin ** 2;
  return edges.some((edge) => {
    if (!boxesNear(edge.bounds, box, clearance + epsilon)) return false;
    const startDistance = pointBoxDistanceSquared(edge.start, box);
    const endDistance = pointBoxDistanceSquared(edge.end, box);
    if (startDistance === 0 || endDistance === 0 || startDistance < threshold || endDistance < threshold) {
      return true;
    }
    if (boxEdges.some((boxEdge) => segmentsTouch(edge, boxEdge))) return true;
    return margin > 0 && corners.some((corner) => pointSegmentDistanceSquared(corner, edge) < threshold);
  });
}

function trial(
  roofs: Shape[],
  obstacles: Shape[],
  width: number,
  length: number,
  offset: Point,
  settings: CalculatorSettings,
) {
  const spacing = settings.panelSpacingM;
  const clearance = settings.edgeClearanceM;
  const obstacleClearance = settings.obstacleClearanceM;
  const panels: Box[] = [];
  let candidates = 0;
  for (const roof of roofs) {
    const nearby = obstacles.filter((obstacle) => boxesNear(roof.bounds, obstacle.bounds, obstacleClearance));
    const xStep = width + spacing;
    const yStep = length + spacing;
    const startX = roof.bounds.left + clearance + xStep * offset[0] + epsilon;
    const startY = roof.bounds.bottom + clearance + yStep * offset[1] + epsilon;
    const endX = roof.bounds.right - clearance - width + epsilon;
    const endY = roof.bounds.top - clearance - length + epsilon;
    for (let y = startY; y <= endY; y += yStep) {
      for (let x = startX; x <= endX; x += xStep) {
        if (candidates >= maxCandidatesPerTrial || panels.length >= maxPanels) {
          return { panels, capped: true };
        }
        candidates++;
        const box = { left: x, right: x + width, bottom: y, top: y + length };
        const first: Point = [x, y];
        if (!insideShape(first, roof.rings)) continue;
        const corners = boxRing(box);
        const edges = ringEdges(corners);
        if (touchesBoundary(box, corners, edges, roof.edges, clearance)) continue;
        const blocked = nearby.some((obstacle) => boxesNear(box, obstacle.bounds, obstacleClearance)
          && (insideShape(first, obstacle.rings)
            || touchesBoundary(box, corners, edges, obstacle.edges, obstacleClearance)));
        if (!blocked) panels.push(box);
      }
    }
  }
  return { panels, capped: false };
}

export function layoutRoof(input: RoofDesign, settings: CalculatorSettings): RoofLayout {
  const { design, projection, roofs, obstacles, analysis } = prepareDesign(input, settings);
  const angles = design.orientationDegrees === undefined ? [0, 30, 60, 90] : [design.orientationDegrees];
  const orientations = [
    { label: 'PORTRAIT', width: settings.panelWidthM, length: settings.panelLengthM },
    { label: 'LANDSCAPE', width: settings.panelLengthM, length: settings.panelWidthM },
  ] as const;
  const offsets: Point[] = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]];
  let panels: Polygon[] = [];
  let bestAngle = angles[0];
  let bestOrientation: RoofLayout['panelOrientation'] = 'PORTRAIT';
  let workLimitReached = false;

  for (const angle of angles) {
    const rotation = makeRotation(angle);
    const alignedRoofs = roofs.map((roof) => makeShape(roof, rotation.align));
    const alignedObstacles = obstacles.map((obstacle) => makeShape(obstacle, rotation.align));
    for (const orientation of orientations) {
      for (const offset of offsets) {
        const candidate = trial(alignedRoofs, alignedObstacles, orientation.width, orientation.length, offset, settings);
        workLimitReached ||= candidate.capped;
        if (candidate.panels.length <= panels.length) continue;
        panels = candidate.panels.map((box) => ({
          type: 'Polygon',
          coordinates: [boxRing(box).map((point) => projection.unproject(rotation.restore(point)))],
        }));
        bestAngle = angle;
        bestOrientation = orientation.label;
      }
    }
  }

  return {
    ...analysis,
    panels,
    feasiblePanels: panels.length,
    orientationDegrees: bestAngle,
    panelOrientation: bestOrientation,
    algorithmVersion,
    workLimitReached,
    verificationStatus: 'UNVERIFIED',
  };
}
