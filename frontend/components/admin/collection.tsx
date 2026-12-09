'use client';
import { useState, useEffect, type FormEvent } from 'react';
import { Plus, Pencil, Upload } from 'lucide-react';
import { resolveMediaUrl } from '@/lib/public-api';
import { change, dateTime, message, request, toIndiaInput, toUTC, type AdminRecord, type Page } from './api';
import { Dialog } from './dialog';
import type { TeamUser } from './lead-types';
import { AdminOnly, Feedback, PageHeading, useSession } from './shell';

type Field = {key:string;label:string; kind?:'textarea'|'flag'|'number'|'urls'|'image'|'datetime'|'password'|'email'|'select';choices?:string[]; required?:boolean};
type Collection = {title:string;single:string;description:string;fields:Field[];columns:string[]};
const titleField:Field={key:'title',label:'Title',required:true};
const slug:Field={key:'slug',label:'URL slug',required:true};
const published:Field={key:'published',label:'Publish on the website',kind:'flag'};
const seo:Field[]=[{key:'seoTitle',label:'Search title'},{key:'seoDescription',label:'Search description'}];
export const collections:Record<string,Collection> = {
  projects:{title:'Projects',single:'project',description:'Maintain the project details and imagery shown on your website.',columns:['title','city','kw','published'],fields:[titleField,slug,{key:'city',label:'City',required:true},{key:'kw',label:'System size (kW)',kind:'number',required:true},{key:'type',label:'Property type',kind:'select',choices:['RESIDENTIAL','COMMERCIAL','INDUSTRIAL']},{key:'savingsPerYear',label:'Estimated annual savings (₹)',kind:'number'},{key:'description',label:'Project description',kind:'textarea',required:true},{key:'images',label:'Image URLs, one per line',kind:'urls'},{key:'featured',label:'Feature on home page',kind:'flag'},published,...seo]},
  posts:{title:'Blog posts',single:'post',description:'Write and publish resources for prospective solar customers.',columns:['title','slug','published'],fields:[titleField,slug,{key:'excerpt',label:'Summary',kind:'textarea',required:true},{key:'coverImage',label:'Cover image URL',kind:'image'},{key:'body',label:'Article',kind:'textarea',required:true},published,...seo]},
  faqs:{title:'FAQs',single:'question',description:'Answer the questions customers ask before planning a roof.',columns:['question','published'],fields:[slug,{key:'question',label:'Question',required:true},{key:'answer',label:'Answer',kind:'textarea',required:true},published]},
  testimonials:{title:'Testimonials',single:'testimonial',description:'Publish customer statements with verification and recorded consent.',columns:['authorName','verified','consent','published'],fields:[slug,{key:'authorName',label:'Customer name',required:true},{key:'quote',label:'Statement',kind:'textarea',required:true},{key:'verified',label:'Customer statement verified',kind:'flag'},{key:'consent',label:'Customer consent recorded',kind:'flag'},published]},
  users:{title:'Team',single:'team member',description:'Manage access for sales staff and administrators.',columns:['name','email','role','isActive'],fields:[{key:'name',label:'Full name',required:true},{key:'email',label:'Work email',kind:'email',required:true},{key:'phone',label:'Phone'},{key:'role',label:'Role',kind:'select',choices:['SALES','ADMIN']},{key:'password',label:'Password (12+ characters)',kind:'password'},{key:'isActive',label:'Active account',kind:'flag'}]},
  slots:{title:'Site visit calendar',single:'visit slot',description:'Schedule visits and manage available capacity. Times shown in India Standard Time.',columns:['start','end','capacity','booked'],fields:[{key:'start',label:'Start (IST)',kind:'datetime',required:true},{key:'end',label:'End (IST)',kind:'datetime',required:true},{key:'capacity',label:'Visit capacity',kind:'number',required:true}]}
};

function AdminCollection({type}:{type:string}){
  const def=collections[type]; const path='/admin/'+type;
  const {token}=useSession();
  const [data,setData]=useState<Page<AdminRecord>>();
  const [page,setPage]=useState(1),[rev,setRev]=useState(0),[loading,setLoading]=useState(true);
  const [edit,setEdit]=useState<Partial<AdminRecord> | null>(null);
  const [removing,setRemoving]=useState(false),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false);
  const [error,setError]=useState(''),[formError,setFormError]=useState(''),[notice,setNotice]=useState('');
  const [date,setDate]=useState('');
  const [agents,setAgents]=useState<TeamUser[]>([]);
  useEffect(()=>{
    if(type!=='slots')return;
    const abort=new AbortController();
    request<Page<TeamUser>>('/admin/users?limit=100',{signal:abort.signal},token).then(r=>setAgents(r.items.filter(p=>p.role==='SALES' && p.isActive))).catch(e=>{if(!abort.signal.aborted)setError(message(e))});
    return ()=>abort.abort();
  },[type,token]);
  useEffect(()=>{
    const abort=new AbortController();
    setLoading(true);setError('');
    request<Page<AdminRecord>>(path+'?limit=25&page='+page+(date?'&date='+date:''),{signal:abort.signal},token).then(setData).catch(e=>{if(!abort.signal.aborted)setError(message(e))}).finally(()=>{if(!abort.signal.aborted)setLoading(false)});
    return ()=>abort.abort();
  },[path,token,rev,page,date]);
  function open(row:Partial<AdminRecord>){setEdit(row);setRemoving(false);setFormError('');setNotice('')}
  function close(){if(!busy)setEdit(null)}
  function done(text:string){setEdit(null);setRev(n=>n+1);setNotice(text)}
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget), payload:Record<string,unknown>={};
    setBusy(true);setFormError('');
    try{
      for(const field of def.fields){
        const value=String(form.get(field.key)??'').trim();
        if(field.kind==='flag'){payload[field.key]=form.has(field.key);continue}
        if(field.kind==='password' && !value && edit?._id)continue;
        if(field.kind==='urls'){payload[field.key]=value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);continue}
        if(!value && !field.required && edit?.[field.key]===undefined)continue;
        payload[field.key]=field.kind==='datetime'?toUTC(value):field.kind==='number'?Number(value):value;
      }
      if(type==='slots'){
        const owner=form.get('salesUserId');
        if(owner && owner!==edit?.salesUserId)payload.salesUserId=owner;
        if(edit?._id){
          for(const key of ['start','end']){
            if(typeof edit[key]==='string' && Date.parse(String(payload[key]))===Date.parse(String(edit[key])))delete payload[key];
          }
        }
      }
      if(type==='testimonials' && payload.published && (!payload.verified || !payload.consent))throw new Error('Verify the statement and record consent before publishing.');
      await request(path+(edit?._id?'/'+edit._id:''),change(edit?._id?'PATCH':'POST',payload),token);
      done('Changes saved.');
    }catch(e){setFormError(message(e))}finally{setBusy(false)}
  }
  async function uploadImageFile(fieldKey: string, mode: 'urls' | 'image', file?: File) {
    if (!file) return;
    setUploading(true);
    setFormError('');
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await request<{ url: string }>('/admin/upload-image', { method: 'POST', body: fd }, token);
      setEdit((prev) => {
        if (!prev) return prev;
        if (mode === 'urls') {
          const existing = Array.isArray(prev[fieldKey]) ? prev[fieldKey] as string[] : String(prev[fieldKey] ?? '').split(/\r?\n/).filter(Boolean);
          return { ...prev, [fieldKey]: [...existing, res.url] };
        }
        return { ...prev, [fieldKey]: res.url };
      });
    } catch (e) {
      setFormError(message(e));
    } finally {
      setUploading(false);
    }
  }
  async function remove(){
    if(!edit?._id)return;
    setBusy(true);setFormError('');
    try{await request(path+'/'+edit._id,change('DELETE'),token);done('Record removed.')}catch(e){setFormError(message(e))}finally{setBusy(false)}
  }
  function render(row:AdminRecord,key:string){
    const value=row[key];
    if(typeof value==='boolean')return value?'Yes':'No';
    if(def.fields.find(f=>f.key===key)?.kind==='datetime' && typeof value==='string')return dateTime(value);
    return String(value??'—');
  }
  return <><PageHeading title={def.title} description={def.description}><button className="ad-button ad-primary" onClick={()=>open({})}><Plus size={16}/> Add {def.single}</button></PageHeading>
    {type==='slots' && <div className="ad-filter"><label>Visit date (IST)<input type="date" value={date} onChange={e=>{setDate(e.target.value);setPage(1)}}/></label></div>}
    <Feedback loading={loading} error={error} success={notice}/>
    {!loading && data && <>{data.items.length?<div className="ad-table-wrap"><table className="ad-table"><thead><tr>{def.columns.map(key=><th key={key}>{def.fields.find(f=>f.key===key)?.label.replace('Publish on the website','Published')??'Booked'}</th>)}<th>Edit</th></tr></thead><tbody>
      {data.items.map(row=><tr key={row._id}>{def.columns.map(key=><td key={key}>{render(row,key)}</td>)}<td><button className="ad-icon" aria-label={'Edit '+render(row,def.columns[0])} onClick={()=>open(row)}><Pencil size={16}/></button></td></tr>)}</tbody></table></div>:<div className="ad-empty"><h2>No records for this view</h2><p>Add a {def.single} to get started.</p></div>}
      <div className="ad-paging"><span>{data.total} records · page {page}</span><div className="ad-actions"><button className="ad-button" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><button className="ad-button" disabled={page>=data.totalPages} onClick={()=>setPage(page+1)}>Next</button></div></div></>}
    {edit && <Dialog title={(edit._id?'Edit ':'Add ')+def.single} onClose={close}><Feedback error={formError}/><form onSubmit={save} className="ad-form ad-panel">
      {def.fields.map(f=>{
        const current=edit[f.key];
        const value=Array.isArray(current)?current.join('\n'):String(current??'');
        if(f.kind==='flag')return <label key={f.key} className="ad-check"><input type="checkbox" name={f.key} defaultChecked={!!(current??(f.key==='isActive'))}/>{f.label}</label>;
        if(f.kind==='urls'||f.kind==='image'){
          const list=f.kind==='urls'?value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):(value?[value]:[]);
          return <div key={f.key} style={{display:'grid',gap:'8px'}}>
            <label>{f.label}{f.kind==='urls'?<textarea name={f.key} value={value} onChange={e=>setEdit(p=>p?{...p,[f.key]:e.target.value.split(/\r?\n/)}:p)}/>:<input name={f.key} type="text" value={value} onChange={e=>setEdit(p=>p?{...p,[f.key]:e.target.value}:p)} placeholder="https://... or upload below"/>}</label>
            <div className="ad-actions">
              <label className="ad-button" style={{display:'inline-flex',cursor:'pointer'}}>
                <Upload size={15}/> {uploading?'Uploading…':'Upload image'}
                <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={uploading} onChange={e=>{const file=e.target.files?.[0];e.target.value='';void uploadImageFile(f.key,f.kind==='urls'?'urls':'image',file)}}/>
              </label>
            </div>
            {list.length>0 && <div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}>{list.map((u,idx)=><img key={idx} src={resolveMediaUrl(u)} alt="" style={{width:68,height:52,objectFit:'cover',borderRadius:6,border:'1px solid var(--ad-line)'}}/>)}</div>}
          </div>;
        }
        return <label key={f.key}>{f.label}{f.kind==='textarea'?<textarea name={f.key} required={f.required} defaultValue={value}/>:f.kind==='select'?<select name={f.key} defaultValue={value||f.choices?.[0]}>{f.choices?.map(c=><option key={c}>{c}</option>)}</select>:
          <input name={f.key} type={f.kind==='datetime'?'datetime-local':f.kind??'text'} defaultValue={f.kind==='datetime'?toIndiaInput(value):value} required={f.required || (f.kind==='password'&&!edit._id)} min={f.key==='capacity'?1:f.key==='savingsPerYear'?0:f.kind==='number'?'0.001':undefined} step={f.key==='capacity'?'1':'any'} minLength={f.kind==='password'?12:undefined} autoComplete={f.kind==='password'?'new-password':undefined}/>}</label>
      })}
      {type==='slots' && <label>Sales team member<select name="salesUserId" defaultValue={String(edit.salesUserId??'')}><option value="">Unassigned</option>{agents.map(a=><option key={a._id} value={a._id}>{a.name}</option>)}</select></label>}
      <div className="ad-actions"><button className="ad-button ad-primary" disabled={busy}>Save changes</button><button type="button" className="ad-button" onClick={close}>Cancel</button>
      {edit._id && type!=='users' && <button type="button" className="ad-button ad-danger" onClick={()=>setRemoving(true)}>Delete</button>}</div></form>
      {removing && <div className="ad-panel ad-stack"><strong>Delete this {def.single}?</strong><div className="ad-actions"><button className="ad-button ad-danger" onClick={remove} disabled={busy}>Confirm deletion</button><button className="ad-button" onClick={()=>setRemoving(false)}>Keep record</button></div></div>}</Dialog>}
  </>
}
export function Collection({type}:{type:string}){return <AdminOnly><AdminCollection key={type} type={type}/></AdminOnly>}

