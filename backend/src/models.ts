import mongoose, { Schema, Types } from 'mongoose';
import type { CalculatorSettings, EstimateInput, EstimateResult } from '@solar/core';

export const stages = ['NEW', 'CONTACTED', 'SITE_VISIT_SCHEDULED', 'QUOTED', 'WON', 'LOST'] as const;
export type Stage = (typeof stages)[number];
export const roles = ['ADMIN', 'SALES'] as const;
export type Role = (typeof roles)[number];

export const User = mongoose.model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: String,
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, required: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true }));

export interface EstimateSnapshot {
  _id: Types.ObjectId;
  inputs: EstimateInput;
  result: EstimateResult;
  geometry?: EstimateInput['roof'];
  layout?: EstimateResult['layout'];
  settingsVersion: number;
  verificationStatus: 'UNVERIFIED';
  createdAt: Date;
}

interface TimelineEvent {
  type: string;
  text: string;
  by?: Types.ObjectId;
  at: Date;
}

export interface LeadRecord {
  name: string;
  email?: string;
  phone: string;
  normalizedPhone: string;
  city?: string;
  propertyType?: string;
  message?: string;
  source?: string;
  utm?: Record<string, string>;
  referrer?: string;
  consentAt: Date;
  estimates: EstimateSnapshot[];
  stage: Stage;
  assignedTo?: Types.ObjectId;
  lostReason?: string;
  nextFollowUpAt?: Date;
  slotId?: Types.ObjectId;
  quote?: { amountPaise: number; assetId: string; pdfUrl: string };
  wonValuePaise?: number;
  finalSystemKw?: number;
  timeline: TimelineEvent[];
  createdAt: Date;
  updatedAt: Date;
}

const snapshotSchema = new Schema<EstimateSnapshot>({
  inputs: { type: Schema.Types.Mixed, required: true },
  result: { type: Schema.Types.Mixed, required: true },
  geometry: Schema.Types.Mixed,
  layout: Schema.Types.Mixed,
  settingsVersion: { type: Number, required: true },
  verificationStatus: { type: String, enum: ['UNVERIFIED'], required: true },
  createdAt: { type: Date, required: true },
});

const timelineSchema = new Schema<TimelineEvent>({
  type: { type: String, required: true },
  text: { type: String, required: true },
  by: { type: Schema.Types.ObjectId, ref: 'User' },
  at: { type: Date, required: true },
}, { _id: false });

const leadSchema = new Schema<LeadRecord>({
  name: { type: String, required: true }, email: String, phone: { type: String, required: true },
  normalizedPhone: { type: String, required: true }, city: String, propertyType: String,
  message: String, source: String, utm: Schema.Types.Mixed, referrer: String,
  consentAt: { type: Date, required: true },
  estimates: { type: [snapshotSchema], default: [] },
  stage: { type: String, enum: stages, default: 'NEW' },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'User' }, lostReason: String, nextFollowUpAt: Date,
  slotId: { type: Schema.Types.ObjectId, ref: 'Slot' },
  quote: { amountPaise: Number, assetId: String, pdfUrl: String }, wonValuePaise: Number, finalSystemKw: Number,
  timeline: { type: [timelineSchema], default: [] },
}, { timestamps: true });
leadSchema.index({ normalizedPhone: 1, createdAt: -1 });
leadSchema.index({ assignedTo: 1, stage: 1, createdAt: -1 });
leadSchema.index({ nextFollowUpAt: 1 });
leadSchema.index({ stage: 1, createdAt: -1 });
export const Lead = mongoose.model('Lead', leadSchema);

export const Settings = mongoose.model('Settings', new Schema<{ version: number; values: CalculatorSettings; updatedBy?: Types.ObjectId; createdAt: Date }>({
  version: { type: Number, required: true, unique: true, immutable: true },
  values: { type: Schema.Types.Mixed, required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', immutable: true },
}, { timestamps: { createdAt: true, updatedAt: false }, collection: 'settings' }));

const slotSchema = new Schema({
  start: { type: Date, required: true }, end: { type: Date, required: true },
  capacity: { type: Number, required: true }, booked: { type: Number, default: 0, required: true },
  salesUserId: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
slotSchema.index({ start: 1 });
export const Slot = mongoose.model('Slot', slotSchema);

const bookingSchema = new Schema({
  leadId: { type: Schema.Types.ObjectId, ref: 'Lead', required: true },
  slotId: { type: Schema.Types.ObjectId, ref: 'Slot', required: true },
  status: { type: String, enum: ['CONFIRMED', 'CANCELLED', 'DONE'], required: true },
}, { timestamps: true });
bookingSchema.index({ slotId: 1, leadId: 1 }, { unique: true });
bookingSchema.index({ leadId: 1, status: 1 });
export const Booking = mongoose.model('Booking', bookingSchema);

export const PhoneGuard = mongoose.model('PhoneGuard', new Schema({
  _id: { type: String, required: true },
  updatedAt: { type: Date, required: true },
}));

export const Counter = mongoose.model('Counter', new Schema({
  _id: { type: String, required: true }, value: { type: Number, required: true, default: 0 },
}));

export const AuditEvent = mongoose.model('AuditEvent', new Schema({
  type: { type: String, required: true }, by: { type: Schema.Types.ObjectId, required: true },
}, { timestamps: true }));

export const RevokedSession = mongoose.model('RevokedSession', new Schema({
  _id: { type: String, required: true }, expiresAt: { type: Date, required: true, expires: 0 },
}));

export async function initializeIndexes() {
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}
