import type { ClientSession, FilterQuery, Types } from 'mongoose';
import { Booking, Lead, Slot, type LeadRecord } from './models.js';
import { HttpError, requireFound, transaction } from './http.js';

const booked = () => new HttpError(409, 'SLOT_UNAVAILABLE', 'This slot is no longer available. Choose another time.');
const visitStages = ['NEW', 'CONTACTED', 'SITE_VISIT_SCHEDULED'];

export async function reserveSlot(leadId: Types.ObjectId, slotId: Types.ObjectId, session: ClientSession) {
  const active = await Booking.findOne({ leadId, status: 'CONFIRMED' }).session(session).lean();
  if (active) {
    if (active.slotId.equals(slotId)) return active;
    throw new HttpError(409, 'ALREADY_BOOKED', 'This enquiry already has a confirmed visit.');
  }
  const lead = requireFound(await Lead.findOne({ _id: leadId, stage: { $in: visitStages } }).session(session));
  const slot = await Slot.findOneAndUpdate({
    _id: slotId, start: { $gt: new Date() }, $expr: { $lt: ['$booked', '$capacity'] },
  }, { $inc: { booked: 1 } }, { session, new: true });
  if (!slot) throw booked();

  const anyPrevious = await Booking.findOne({ leadId, slotId }).session(session);
  if (anyPrevious?.status === 'DONE') throw booked();
  const booking = anyPrevious ?? new Booking({ leadId, slotId });
  booking.status = 'CONFIRMED';
  await booking.save({ session });

  lead.slotId = slotId;
  lead.timeline.push({ type: 'BOOKING_CONFIRMED', text: 'Site visit booked.', at: new Date() });
  await lead.save({ session });
  return booking.toObject();
}

export async function createBooking(leadId: Types.ObjectId, slotId: Types.ObjectId) {
  return transaction((session) => reserveSlot(leadId, slotId, session));
}

export async function cancelBooking(leadId: Types.ObjectId, bookingId: Types.ObjectId) {
  return transaction(async (session) => {
    const booking = requireFound(await Booking.findOne({ _id: bookingId, leadId }).session(session));
    if (booking.status === 'CANCELLED') return booking.toObject();
    const slot = await Slot.findOne({ _id: booking.slotId, start: { $gt: new Date() } }).session(session);
    const lead = await Lead.findOne({ _id: leadId, stage: { $in: visitStages } }).session(session);
    if (booking.status !== 'CONFIRMED' || !slot || !lead) {
      throw new HttpError(409, 'CANCELLATION_UNAVAILABLE', 'This visit can no longer be cancelled online.');
    }
    const update = await Slot.updateOne({ _id: slot._id, booked: { $gt: 0 } }, { $inc: { booked: -1 } }, { session });
    if (!update.modifiedCount) throw booked();
    booking.status = 'CANCELLED';
    await booking.save({ session });
    const updateLead: FilterQuery<LeadRecord> = { _id: leadId, slotId: booking.slotId };
    await Lead.updateOne(updateLead, { $unset: { slotId: 1 }, $push: { timeline: { type: 'BOOKING_CANCELLED', text: 'Site visit cancelled.', at: new Date() } } }, { session });
    return booking.toObject();
  });
}
