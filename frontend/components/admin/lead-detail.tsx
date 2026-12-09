'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState, type FormEvent } from 'react';
import { apiBase, change, dateTime, message, request, rupees, toIndiaInput, toUTC } from './api';
import { Dialog } from './dialog';
import { allowedStages, ownerName, stageLabels, type Estimate, type Lead, type Stage, type TeamUser } from './lead-types';
import { Feedback, useSession } from './shell';

const SavedMap = dynamic(() => import('./saved-map'), { ssr: false, loading: () => <div className="ad-map ad-empty">Loading the roof map…</div> });

function Snapshot({ estimate }: { estimate: Estimate }) {
  const result = estimate.result ?? {};
  const values = [
    ['System size', result.systemKw, 'kW'],
    ['Recommended panels', result.recommendedPanels, ''],
    ['Year-one generation', result.annualGenerationUnits, 'kWh'],
    ['Roof area', result.grossAreaM2 ?? result.roofAreaM2, 'm²'],
    ['Gross cost', result.grossCostPaise ?? result.costPaise, 'money'],
    ['Subsidy', result.subsidyPaise, 'money'],
    ['Net cost', result.netCostPaise, 'money'],
    ['Year-one savings', result.annualSavingsPaise ?? result.firstYearSavingsPaise, 'money'],
    ['Simple payback', result.paybackYears ?? result.simplePaybackYears, 'years'],
  ] as const;
  return <>
    {estimate.geometry != null && <SavedMap estimate={estimate} />}
    <dl className="ad-lead-meta">
      <div><dt>Settings version</dt><dd>{estimate.settingsVersion}</dd></div>
      {values.map(([label, value, unit]) => typeof value === 'number' && <div key={label}><dt>{label}</dt><dd>{unit === 'money' ? rupees(value) : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value) + (unit ? ' ' + unit : '')}</dd></div>)}
    </dl>
    <p className="ad-muted">Estimate · final values after site survey</p>
  </>;
}

export function LeadDetail({ id, onClose, onLeadChanged, onStage, people }: {
  id: string;
  onClose: () => void;
  onLeadChanged: (lead: Lead) => void;
  onStage: (lead: Lead, stage: Stage) => void;
  people: TeamUser[];
}) {
  const { token, user } = useSession();
  const [lead, setLead] = useState<Lead>();
  const [snapshot, setSnapshot] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    request<Lead>('/admin/leads/' + id, { signal: controller.signal }, token).then(setLead)
      .catch((failure: unknown) => { if (!controller.signal.aborted) setError(message(failure)); });
    return () => controller.abort();
  }, [id, token]);

  async function update(path: string, method: string, body: unknown, savedMessage: string, form?: HTMLFormElement) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request('/admin/leads/' + id + path, change(method, body), token);
      const updated = await request<Lead>('/admin/leads/' + id, {}, token);
      setLead(updated);
      onLeadChanged(updated);
      setNotice(savedMessage);
      form?.reset();
    } catch (failure) {
      setError(message(failure));
    } finally {
      setBusy(false);
    }
  }

  function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void update('/notes', 'POST', { text: form.get('text') }, 'Note saved.', event.currentTarget);
  }

  function saveReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void update('/reminders', 'POST', { nextFollowUpAt: toUTC(String(form.get('nextFollowUpAt'))), text: form.get('text') || undefined }, 'Reminder saved.');
  }

  function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void update('', 'PATCH', { assignedTo: form.get('assignedTo') || null }, 'Assignment updated.');
  }

  async function downloadQuote() {
    setError('');
    try {
      const response = await fetch(apiBase + '/admin/leads/' + id + '/quote.pdf', { headers: { Authorization: 'Bearer ' + token } });
      if (!response.ok) throw new Error('The quote could not be downloaded.');
      const file = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = file;
      link.download = 'solar-quote.pdf';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(file), 5_000);
    } catch (failure) {
      setError(message(failure));
    }
  }

  const estimates = lead?.estimates ?? [];
  return <Dialog title={lead?.name ?? 'Lead details'} onClose={onClose}>
    <Feedback loading={!lead && !error} error={error} success={notice} />
    {lead && <>
      <section className="ad-panel ad-stack">
        <div className="ad-actions"><span className="ad-tag" data-stage={lead.stage}>{stageLabels[lead.stage]}</span>
          {lead.nextFollowUpAt && Date.parse(lead.nextFollowUpAt) < Date.now() && lead.stage !== 'WON' && lead.stage !== 'LOST' && <span className="ad-tag is-overdue">Follow-up overdue</span>}
        </div>
        <dl className="ad-lead-meta">
          <div><dt>Phone</dt><dd>{lead.phone ? <a href={'tel:' + lead.phone}>{lead.phone}</a> : '—'}</dd></div>
          <div><dt>Email</dt><dd>{lead.email ? <a href={'mailto:' + lead.email}>{lead.email}</a> : '—'}</dd></div>
          <div><dt>City</dt><dd>{lead.city || '—'}</dd></div>
          <div><dt>Property</dt><dd>{lead.propertyType || '—'}</dd></div>
          <div><dt>Owner</dt><dd>{ownerName(lead.assignedTo, people)}</dd></div>
          <div><dt>Enquired</dt><dd>{dateTime(lead.createdAt)}</dd></div>
          {lead.nextFollowUpAt && <div><dt>Follow-up</dt><dd>{dateTime(lead.nextFollowUpAt)}</dd></div>}
          {lead.quote && <div><dt>Quote</dt><dd>{rupees(lead.quote.amountPaise)} {lead.quote.pdfUrl && <button className="ad-row-button" onClick={() => void downloadQuote()}>Download PDF</button>}</dd></div>}
          {lead.wonValuePaise !== undefined && lead.stage === 'WON' && <div><dt>Contract value</dt><dd>{rupees(lead.wonValuePaise)}</dd></div>}
          {lead.finalSystemKw !== undefined && lead.stage === 'WON' && <div><dt>Final system size</dt><dd>{lead.finalSystemKw} kW</dd></div>}
          {lead.lostReason && <div><dt>Lost reason</dt><dd>{lead.lostReason}</dd></div>}
          {lead.message && <div><dt>Message</dt><dd>{lead.message}</dd></div>}
        </dl>
        {!!allowedStages(lead.stage).length && <div className="ad-actions">
          {allowedStages(lead.stage).map((stage) => <button type="button" key={stage} className={'ad-button' + (stage === 'LOST' ? ' ad-danger' : ' ad-primary')} onClick={() => onStage(lead, stage)}>{stage === 'LOST' ? 'Mark lost' : 'Move to ' + stageLabels[stage].toLowerCase()}</button>)}
        </div>}
      </section>
      {!!estimates.length && <section className="ad-panel ad-form">
        <h2>Saved estimate</h2>
        {estimates.length > 1 && <label>Enquiry snapshot<select value={snapshot} onChange={(event) => setSnapshot(Number(event.currentTarget.value))}>
          {estimates.map((entry, index) => <option key={index} value={index}>{index === 0 ? 'Original enquiry' : 'Repeat enquiry ' + index}{entry.createdAt ? ' · ' + dateTime(entry.createdAt) : ''}</option>)}
        </select></label>}
        <Snapshot estimate={estimates[snapshot] ?? estimates[0]} />
      </section>}
      {user.role === 'ADMIN' && <form className="ad-panel ad-form" onSubmit={saveAssignment}>
        <label>Assigned sales team member<select name="assignedTo" key={ownerName(lead.assignedTo, people)} defaultValue={typeof lead.assignedTo === 'object' ? lead.assignedTo?._id ?? '' : lead.assignedTo ?? ''}>
          <option value="">Unassigned</option>
          {people.filter((person) => person.role === 'SALES' && (person.isActive || person._id === lead.assignedTo)).map((person) => <option value={person._id} key={person._id}>{person.name}</option>)}
        </select></label>
        <div><button className="ad-button" disabled={busy}>Save assignment</button></div>
      </form>}
      <form className="ad-panel ad-form" onSubmit={saveNote}>
        <label>Add a note<textarea name="text" required maxLength={3000} /></label>
        <div><button className="ad-button" disabled={busy}>Save note</button></div>
      </form>
      <form className="ad-panel ad-form" onSubmit={saveReminder}>
        <label>Next follow-up (IST)<input key={lead.nextFollowUpAt} name="nextFollowUpAt" type="datetime-local" defaultValue={toIndiaInput(lead.nextFollowUpAt)} required /></label>
        <label>Reminder note<input name="text" maxLength={500} /></label>
        <div><button className="ad-button" disabled={busy}>Save reminder</button></div>
      </form>
      <section className="ad-panel">
        <h2>Activity</h2>
        {lead.timeline?.length ? <ul className="ad-list">{[...lead.timeline].reverse().map((event, index) => <li key={event._id ?? index}>
          <strong>{event.type.replaceAll('_', ' ').toLowerCase()}</strong>
          {event.text && <div>{event.text}</div>}<span className="ad-muted">{dateTime(event.at)}{typeof event.by === 'object' && ' · ' + event.by.name}</span>
        </li>)}</ul> : <p className="ad-muted">No activity recorded.</p>}
      </section>
    </>}
  </Dialog>;
}
