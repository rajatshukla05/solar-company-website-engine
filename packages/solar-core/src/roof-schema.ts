import { z } from 'zod';

const coordinateSchema = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-85).max(85),
]);

const ringSchema = z.array(coordinateSchema).min(4).max(160).superRefine((ring, context) => {
  if (ring.length < 4) return;
  const [firstX, firstY] = ring[0];
  const [lastX, lastY] = ring[ring.length - 1];
  if (firstX !== lastX || firstY !== lastY) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Close each polygon ring.' });
  }
});

const polygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(ringSchema).min(1).max(9),
}).strict();

export const roofDesignSchema = z.object({
  roofs: z.array(polygonSchema).min(1).max(12),
  obstacles: z.array(polygonSchema).max(24),
  orientationDegrees: z.number().finite().min(0).lt(180).optional(),
}).strict().superRefine((design, context) => {
  const vertexCount = [...design.roofs, ...design.obstacles].reduce(
    (sum, polygon) => sum + polygon.coordinates.reduce((count, ring) => count + ring.length, 0), 0,
  );
  if (vertexCount > 512) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'Limit the design to 512 vertices.' });
  }
});

export type RoofDesign = z.infer<typeof roofDesignSchema>;
