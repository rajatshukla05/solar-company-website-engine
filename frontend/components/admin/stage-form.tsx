'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { change, dateTime, items, message, request, type Page } from './api';
import { Dialog } from './dialog';
import { type Lead, type Stage, type Slot, stageLabels } from './lead-types';
import { Feedback, useSession } from './shell';

export function StageForm({lead, stage, onClose, onPending, onComplete, onRollback}: {
  lead: Lead; stage: Stage; onClose: () => void; onPending: () => void; onComplete: () => void; onRollback: () => void;
}) {
  const {token} = useSession();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [day, setDay] = useState(new Date(Date.now() + 330 * 60_000).toISOString().slice(0,10));
  useEffect(() => {
    if(stage !== 'SITE_VISIT_SCHEDULED') return;
    const abort = new AbortController();
    setSlots([]);
    request<Page<Slot> | Slot[]>('/public/slots?date=' + day, {signal:abort.signal}).then(result=>setSlots(items(result)))
      .catch(e=>{if(!abort.signal.aborted) setError(message(e))});
    return ()=>abort.abort();
  },[day,stage]);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const payload:Record<string,unknown> = {expectedStage: lead.stage, stage};
    for(const field of ['callNote','slotId','lostReason']) if(data.get(field)) payload[field] = data.get(field);
    if(stage === 'WON') {
      payload.finalSystemKw = Number(data.get('finalSystemKw'));
      payload.wonValuePaise = Math.round(Number(data.get('value'))*100);
    }
    setBusy(true);
    setError('');
    onPending();
    try{
      if(stage === 'QUOTED') {
        const quote = new FormData();
        quote.append('pdf',data.get('pdf') as File);
        quote.append('amountPaise',String(Math.round(Number(data.get('amount'))*100)));
        await request('/admin/leads/'+lead._id+'/quote', {method:'POST',body:quote},token);
      }
      await request('/admin/leads/'+lead._id, change('PATCH',payload),token);
      onComplete();
    }catch(e){setError(message(e));onRollback()}finally{setBusy(false)}
  }
  return <Dialog title={'Move to '+stageLabels[stage].toLowerCase()} modal onClose={()=>{if(!busy)onClose()}}>
    <div><strong>{lead.name}</strong><p className="ad-muted">{stageLabels[lead.stage]} → {stageLabels[stage]}</p></div>
    <Feedback error={error}/><form className="ad-form" onSubmit={submit}>
      {stage === 'CONTACTED' && <label>Call note<textarea name="callNote" required maxLength={2000}/></label>}
      {stage === 'SITE_VISIT_SCHEDULED' && <><label>Visit date (IST)<input type="date" value={day} onChange={e=>setDay(e.target.value)} required/></label><label>Available slot<select name="slotId" required={!lead.slotId} defaultValue=""><option value="">{lead.slotId ? 'Keep confirmed booking' : 'Select a time'}</option>{slots.map(s=><option key={s._id} value={s._id}>{dateTime(s.start)}</option>)}</select></label></>}
      {stage === 'QUOTED' && <><label>Quote amount (₹)<input type="number" name="amount" min=".01" step=".01" required/></label><label>Quote PDF<input type="file" name="pdf" accept="application/pdf" required/></label></>}
      {stage === 'WON' && <><label>Final system size (kW)<input type="number" name="finalSystemKw" min=".001" step="any" required/></label><label>Contract value (₹)<input type="number" name="value" min=".01" step=".01" required/></label></>}
      {stage === 'LOST' && <label>Lost reason<textarea name="lostReason" required maxLength={500}/></label>}
      <button className="ad-button ad-primary" disabled={busy}>{busy?'Saving…':'Confirm stage change'}</button>
    </form></Dialog>
}
