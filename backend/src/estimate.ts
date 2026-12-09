import mongoose, { Types } from 'mongoose';
import { calculate, estimateInputSchema, sampleSettings, settingsSchema, type CalculatorSettings } from '@solar/core';
import { z } from 'zod';
import { duplicateKey, HttpError, requireDatabase } from './http.js';
import { Settings, type EstimateSnapshot } from './models.js';

const settingsVersion = z.number().int().min(1).max(1_000_000);
export const requestedVersionSchema = z.object({ settingsVersion: settingsVersion.optional() });
export const estimateRequest = z.preprocess((body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  const { settingsVersion: version, ...inputs } = body as Record<string, unknown>;
  return { inputs, settingsVersion: version };
}, z.object({ inputs: estimateInputSchema, settingsVersion: settingsVersion.optional() }))
  .transform(({ inputs, settingsVersion }) => ({ ...inputs, settingsVersion }));

export async function getSettings(version?: number) {
  if (mongoose.connection.readyState !== 1) {
    if (process.env.MONGO_URI || process.env.NODE_ENV === 'production') requireDatabase();
    if (version === undefined || version === sampleSettings.version) return sampleSettings;
  } else {
    const settings = await Settings.findOne(version === undefined ? {} : { version }).sort({ version: -1 }).lean();
    if (settings) return settings.values;
  }
  throw version === undefined
    ? new HttpError(503, 'SETTINGS_UNAVAILABLE', 'Calculator settings have not been configured.')
    : new HttpError(409, 'ESTIMATE_REFRESH_REQUIRED', 'Refresh the estimate to use available calculator settings.');
}

export async function insertSettings(next: CalculatorSettings, actorId: Types.ObjectId) {
  const current = await getSettings();
  if (next.version !== current.version) throw new HttpError(409, 'SETTINGS_CONFLICT', 'Settings changed. Load the latest version and try again.');
  const nextCities = new Set(next.cities.map((city) => city.name.trim().toLowerCase()));
  if (current.cities.some((city) => !nextCities.has(city.name.trim().toLowerCase()))) {
    throw new HttpError(400, 'CITY_DEACTIVATION_REQUIRED', 'Deactivate existing cities to preserve their names in settings history.');
  }
  const values = settingsSchema.parse({ ...next, version: next.version + 1 });
  try {
    const row = await Settings.create({ version: values.version, values, updatedBy: actorId });
    return { ...values, updatedBy: row.updatedBy, updatedAt: row.createdAt };
  } catch (error) {
    if (duplicateKey(error)) throw new HttpError(409, 'SETTINGS_CONFLICT', 'Settings changed. Load the latest version and try again.');
    throw error;
  }
}

async function calculateEstimate(body: z.infer<typeof estimateRequest>) {
  const { settingsVersion: version, ...inputs } = body;
  const settings = await getSettings(version);
  return { inputs, result: calculate(inputs, settings), version: settings.version };
}

export async function calculatePublic(input: unknown) {
  return (await calculateEstimate(estimateRequest.parse(input))).result;
}

export async function makeSnapshot(input: z.infer<typeof estimateRequest>): Promise<EstimateSnapshot> {
  if (input.settingsVersion === undefined) {
    throw new HttpError(409, 'ESTIMATE_REFRESH_REQUIRED', 'Generate an estimate before saving it.');
  }
  const estimate = await calculateEstimate(input);
  return {
    _id: new Types.ObjectId(), inputs: estimate.inputs, result: estimate.result, geometry: estimate.inputs.roof,
    layout: estimate.result.layout, settingsVersion: estimate.version, verificationStatus: 'UNVERIFIED', createdAt: new Date(),
  };
}
