import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { Types, type FilterQuery } from 'mongoose';
import { z } from 'zod';
import { estimateRequest, makeSnapshot } from './estimate.js';
import { cleanEmail, duplicateKey, HttpError, id, money, objectId, requireFound, text, transaction } from './http.js';
import { verifyCaptcha } from './integrations.js';
import { Counter, Lead, PhoneGuard, User, stages, type LeadRecord, type Stage } from './models.js';
import { reserveSlot } from './booking.js';

const propertyType = z.enum(['RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL']);
const sevenDays = 7 * 24 * 60 * 60_000;
const optionalText = (max: number) => z.string().trim().max(max).optional();
const utmKeys = ['source', 'medium', 'campaign', 'term', 'content', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;

export const leadInput = z.object({
  name: text(100), email: cleanEmail.optional().or(z.literal('')).transform((email) => email || undefined),
  phone: text(32), city: optionalText(100), propertyType: propertyType.optional(), message: optionalText(2000),
  utm: z.record(z.enum(utmKeys), z.string().trim().max(200)).optional(), referrer: optionalText(500),
  consent: z.literal(true), website: optionalText(100), captchaToken: optionalText(2048), estimate: estimateRequest.optional(),
}).strict();

export function normalizePhone(input: string) {
  const parsed = parsePhoneNumberFromString(input, { defaultCountry: 'IN', extract: false });
  if (!parsed?.isValid() || parsed.ext) throw new HttpError(400, 'INVALID_PHONE', 'Enter a valid phone number with its country code if outside India.');
  return parsed.number;
}

export async function captureLead(body: unknown, ip?: string) {
  const input = leadInput.parse(body);
  if (input.website) throw new HttpError(400, 'INVALID_ENQUIRY', 'The enquiry could not be accepted.');
  await verifyCaptcha(input.captchaToken, ip);
  const normalizedPhone = normalizePhone(input.phone);
  const snapshot = input.estimate ? await makeSnapshot(input.estimate) : undefined;
  const now = new Date();
  try {
    await PhoneGuard.updateOne({ _id: normalizedPhone }, { $setOnInsert: { updatedAt: now } }, { upsert: true });
  } catch (error) {
    if (!duplicateKey(error)) throw error;
  }
  try {
    await Counter.updateOne({ _id: 'lead-assignment' }, { $setOnInsert: { value: 0 } }, { upsert: true });
  } catch (error) {
    if (!duplicateKey(error)) throw error;
  }

  const leadId = await transaction(async (session) => {
    await PhoneGuard.updateOne({ _id: normalizedPhone }, { $currentDate: { updatedAt: true } }, { session });
    const previous = await Lead.findOne({ normalizedPhone, createdAt: { $gte: new Date(now.valueOf() - sevenDays) } })
      .sort({ createdAt: -1 }).session(session);
    if (previous) {
      if (snapshot) previous.estimates.push(snapshot);
      previous.timeline.push({ type: 'ENQUIRY', text: input.message || 'Repeat enquiry received.', at: now });
      await previous.save({ session });
      return previous._id;
    }

    const agents = await User.find({ role: 'SALES', isActive: true }, { _id: 1 }).sort({ _id: 1 }).limit(1000).session(session).lean();
    const counter = agents.length ? await Counter.findByIdAndUpdate('lead-assignment', { $inc: { value: 1 } }, { session, new: true }).lean() : null;
    const assignedTo = counter ? agents[(counter.value - 1) % agents.length]._id : undefined;
    const lead = new Lead({
      name: input.name, email: input.email, phone: input.phone, normalizedPhone,
      city: input.estimate?.city ?? input.city, propertyType: input.estimate?.propertyType ?? input.propertyType,
      message: input.message, source: input.utm?.utm_source || input.utm?.source || (input.referrer ? 'referral' : 'direct'),
      utm: input.utm, referrer: input.referrer, consentAt: now, assignedTo,
      estimates: snapshot ? [snapshot] : [], timeline: [{ type: 'ENQUIRY', text: 'Enquiry received.', at: now }],
    });
    await lead.save({ session });
    return lead._id;
  });

  return { leadId: String(leadId), snapshotId: snapshot && String(snapshot._id) };
}

export const stageInput = z.object({
  stage: z.enum(stages).optional(), expectedStage: z.enum(stages).optional(), callNote: text(2000).optional(),
  slotId: id.optional(), lostReason: text(500).optional(), finalSystemKw: z.number().finite().positive().max(100_000).optional(),
  wonValuePaise: money.optional(), assignedTo: id.nullable().optional(),
}).strict();

type StageInput = z.infer<typeof stageInput>;
const nextStage: Partial<Record<Stage, Stage>> = { NEW: 'CONTACTED', CONTACTED: 'SITE_VISIT_SCHEDULED', SITE_VISIT_SCHEDULED: 'QUOTED', QUOTED: 'WON' };

export function checkStageChange(current: Stage, input: StageInput, hasQuote: boolean, savedSlot: boolean) {
  const target = input.stage;
  if (input.expectedStage && input.expectedStage !== current) {
    throw new HttpError(409, 'STALE_STAGE', 'This stage changed. Refresh and try again.');
  }
  if (!target || target === current) return;
  if (!nextStage[current] || (target !== 'LOST' && target !== nextStage[current])) {
    throw new HttpError(409, 'INVALID_STAGE', 'This stage transition is not available.');
  }
  const requirements = {
    CONTACTED: input.callNote,
    SITE_VISIT_SCHEDULED: input.slotId || savedSlot,
    QUOTED: hasQuote,
    WON: input.finalSystemKw !== undefined && input.wonValuePaise !== undefined,
    LOST: input.lostReason,
  };
  const messages = {
    CONTACTED: 'Add a call note.', SITE_VISIT_SCHEDULED: 'Select a site visit slot.', QUOTED: 'Upload a quote and enter its amount.',
    WON: 'Enter the final system capacity and contract value.', LOST: 'Add a reason for closing the lead.',
  };
  if (target !== 'NEW' && !requirements[target]) throw new HttpError(400, 'STAGE_REQUIREMENTS', messages[target]);
}

export async function updateLead(scope: FilterQuery<LeadRecord>, input: StageInput, actor: { id: string; role: string }) {
  if (input.assignedTo !== undefined && actor.role !== 'ADMIN') throw new HttpError(403, 'FORBIDDEN', 'Only administrators can reassign leads.');
  const current = requireFound(await Lead.findOne(scope).lean());
  checkStageChange(current.stage, input, !!current.quote?.assetId, !!current.slotId);
  const by = objectId(actor.id);
  const changes: Partial<LeadRecord> = {};
  const unset: Record<string, 1> = {};
  const events: LeadRecord['timeline'] = [];
  if (input.assignedTo === null) {
    if (current.assignedTo) {
      unset.assignedTo = 1;
      events.push({ type: 'ASSIGNMENT', text: 'Sales assignment removed.', by, at: new Date() });
    }
  } else if (input.assignedTo && !current.assignedTo?.equals(input.assignedTo)) {
    const agent = requireFound(await User.findOne({ _id: objectId(input.assignedTo), role: 'SALES', isActive: true }).lean());
    changes.assignedTo = agent._id;
    events.push({ type: 'ASSIGNMENT', text: `Assigned to ${agent.name}.`, by, at: new Date() });
  }
  if (input.stage && input.stage !== current.stage) {
    changes.stage = input.stage;
    if (input.stage === 'WON') {
      changes.finalSystemKw = input.finalSystemKw;
      changes.wonValuePaise = input.wonValuePaise;
    }
    if (input.stage === 'LOST') changes.lostReason = input.lostReason;
    const note = input.stage === 'CONTACTED' ? input.callNote : input.stage === 'LOST' ? input.lostReason : undefined;
    events.push({ type: 'STAGE_CHANGE', text: `${current.stage} → ${input.stage}${note ? `. ${note}` : ''}`, by, at: new Date() });
  }
  if (!events.length) return current;
  const filter = { ...scope, stage: current.stage };
  const update = { $set: changes, $unset: unset, $push: { timeline: { $each: events } } };
  const options = { new: true, runValidators: true };
  const updated = changes.stage === 'SITE_VISIT_SCHEDULED'
    ? await transaction(async (session) => {
        const existing = await Lead.findOne(filter).session(session).lean();
        if (!existing) return null;
        const slotId = input.slotId ? objectId(input.slotId) : existing.slotId;
        if (!slotId) throw new HttpError(409, 'SLOT_UNAVAILABLE', 'Select another visit slot.');
        await reserveSlot(existing._id, slotId, session);
        return Lead.findOneAndUpdate(filter, update, { ...options, session }).lean();
      })
    : await Lead.findOneAndUpdate(filter, update, options).lean();
  if (!updated) throw new HttpError(409, 'STALE_STAGE', 'This lead changed. Refresh and try again.');
  return updated;
}
