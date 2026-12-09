'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarCheck2, Clock, RefreshCw } from 'lucide-react';
import { post, publicApi } from '@/lib/public-api';

interface SlotItem {
  _id: string;
  start: string;
  end: string;
  capacity: number;
  booked: number;
}

interface BookingReceipt {
  bookingId: string;
  slotId: string;
  status: string;
}

function formatSlotTime(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dateLabel = start.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const startTime = start.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  });
  const endTime = end.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${dateLabel} · ${startTime} – ${endTime} IST`;
}

export default function BookingClient({ token }: { token?: string }) {
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [booking, setBooking] = useState<BookingReceipt | null>(null);

  const loadSlots = useCallback(async (selectedDate: string) => {
    setLoading(true);
    setError('');
    try {
      const query = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : '';
      const items = await publicApi<SlotItem[]>(`/public/slots${query}`);
      setSlots(items);
      setSelectedSlot((current) =>
        items.some((item) => item._id === current) ? current : items[0]?._id ?? '',
      );
    } catch (err) {
      setError((err as Error).message);
      setSlots([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlots(date);
  }, [date, loadSlots]);

  async function confirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !selectedSlot) return;
    setBusy(true);
    setError('');
    try {
      const result = await post<BookingReceipt>('/public/bookings', {
        token,
        slotId: selectedSlot,
      });
      setBooking(result);
    } catch (err) {
      setError((err as Error).message);
      await loadSlots(date);
    } finally {
      setBusy(false);
    }
  }

  async function cancelCurrentBooking() {
    if (!token || !booking) return;
    setBusy(true);
    setError('');
    try {
      await post<{ bookingId: string; status: string }>(`/public/bookings/${booking.bookingId}/cancel`, {
        token,
      });
      setBooking(null);
      await loadSlots(date);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <div className="panel">
        <h2>Booking link incomplete</h2>
        <p>Please use the full site-visit booking link provided after submitting your solar enquiry.</p>
        <Link className="button button-primary" href="/solar-calculator">
          Return to solar designer
        </Link>
      </div>
    );
  }

  if (booking) {
    const chosen = slots.find((s) => s._id === booking.slotId);
    return (
      <div className="panel lead-success" role="status">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <CalendarCheck2 size={24} aria-hidden />
          <h2 style={{ margin: 0 }}>Site visit confirmed</h2>
        </div>
        <p>
          Your survey slot is reserved{chosen ? ` for ${formatSlotTime(chosen.start, chosen.end)}` : ''}. Our engineering team will review your saved roof design before visiting.
        </p>
        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}
        <div className="inline-actions">
          <button className="small-btn" type="button" onClick={cancelCurrentBooking} disabled={busy}>
            {busy ? 'Cancelling…' : 'Cancel & choose another slot'}
          </button>
          <Link href="/solar-calculator">Back to roof designer</Link>
        </div>
      </div>
    );
  }

  return (
    <form className="panel booking" onSubmit={confirmBooking}>
      <h2>Select a site survey slot</h2>
      <p>All times are shown in India Standard Time (Asia/Kolkata).</p>
      <div className="field">
        <label htmlFor="slot-date">Filter by date (optional)</label>
        <input
          id="slot-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="slot-select">Available slots</label>
        {loading ? (
          <p className="notice">Loading available slots…</p>
        ) : slots.length ? (
          <select
            id="slot-select"
            value={selectedSlot}
            onChange={(e) => setSelectedSlot(e.target.value)}
            required
          >
            {slots.map((slot) => (
              <option key={slot._id} value={slot._id}>
                {formatSlotTime(slot.start, slot.end)} ({slot.capacity - slot.booked} left)
              </option>
            ))}
          </select>
        ) : (
          <p className="notice">No open slots found for this date. Clear the date filter or try another day.</p>
        )}
      </div>
      {error && (
        <p className="error-msg" role="alert">
          {error}
        </p>
      )}
      <div className="inline-actions" style={{ marginTop: '16px' }}>
        <button className="button button-primary" type="submit" disabled={busy || loading || !selectedSlot}>
          <Clock size={17} aria-hidden />
          {busy ? 'Confirming…' : 'Confirm site visit'}
        </button>
        <button className="small-btn" type="button" onClick={() => loadSlots(date)} disabled={loading || busy}>
          <RefreshCw size={15} aria-hidden />
          Refresh slots
        </button>
      </div>
    </form>
  );
}
