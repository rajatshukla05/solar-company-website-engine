import type { ErrorRequestHandler, Request, Response } from 'express';
import { MulterError } from 'multer';
import mongoose, { Types } from 'mongoose';
import { ZodError, z } from 'zod';
import { RoofGeometryError } from '@solar/core';

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function send(res: Response, data: unknown, status = 200) {
  return res.status(status).json({ success: true, data });
}

export function requireDatabase() {
  if (mongoose.connection.readyState !== 1) {
    throw new HttpError(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable. Please try again later.');
  }
}

export const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
export const objectId = (value: unknown) => new Types.ObjectId(id.parse(value));
export const dateTime = z.string().datetime({ offset: true }).transform((value) => new Date(value));
export const text = (max: number) => z.string().trim().min(1).max(max);
export const money = z.number().int().min(0).max(1_000_000_000_000);
export const positiveMoney = money.min(1);
export const cleanEmail = z.string().trim().email().max(254).transform((email) => email.toLowerCase());
export const password = z.string().min(12).refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must fit within 72 bytes');
export const pageSchema = z.object({ page: z.coerce.number().int().min(1).max(1000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25) });
export const escapedRegex = (value: string) => new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

export function pagination<T>(items: T[], page: number, limit: number, total: number) {
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export function requireFound<T>(record: T): NonNullable<T> {
  if (record == null) throw new HttpError(404, 'NOT_FOUND', 'The requested record could not be found.');
  return record;
}

export async function transaction<T>(run: (session: mongoose.ClientSession) => Promise<T>) {
  requireDatabase();
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => run(session));
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 20) {
      throw new HttpError(503, 'TRANSACTIONS_UNAVAILABLE', 'This operation needs a MongoDB replica set.');
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export const duplicateKey = (error: unknown) => error instanceof mongoose.mongo.MongoServerError && error.code === 11000;

export const notFound = (_req: Request, _res: Response, next: (error: Error) => void) => {
  next(new HttpError(404, 'NOT_FOUND', 'This endpoint does not exist.'));
};

export const errors: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'The request could not be completed.';
  let details: unknown;
  if (error instanceof HttpError) {
    ({ status, code, message } = error);
  } else if (error instanceof ZodError) {
    status = 400;
    code = 'INVALID_INPUT';
    message = 'Check the submitted fields and try again.';
    details = error.issues.map((issue) => ({ path: issue.path, message: issue.message }));
  } else if (error instanceof RoofGeometryError) {
    status = 400;
    code = error.code;
    message = error.message;
  } else if (error instanceof MulterError) {
    status = 400;
    code = 'INVALID_UPLOAD';
    message = 'Upload one PDF file of up to 8 MB.';
  } else if (duplicateKey(error)) {
    status = 409;
    code = 'CONFLICT';
    message = 'A matching record already exists. Refresh and try again.';
  } else if (error?.type === 'entity.too.large') {
    status = 413;
    code = 'REQUEST_TOO_LARGE';
    message = 'The request is too large.';
  } else if (error instanceof SyntaxError && 'body' in error) {
    status = 400;
    code = 'INVALID_JSON';
    message = 'The request body is not valid JSON.';
  }
  if (status >= 500) console.error('API request failed', { status, code });
  res.status(status).json({ success: false, error: { code, message, details } });
};
