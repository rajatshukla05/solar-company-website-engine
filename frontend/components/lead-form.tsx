'use client';
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import Script from 'next/script';
import type { EstimateInput } from '@solar/core';
import {apiUrl,post} from '@/lib/public-api';

type Receipt={leadId:string;bookingToken:string;reportToken?:string};
type Widget={render:(node:HTMLElement,options:Record<string,unknown>)=>string;remove:(id:string)=>void;reset:(id:string)=>void};
declare global {interface Window {turnstile?:Widget}}
export default function LeadForm({estimate}:{estimate?:EstimateInput & {settingsVersion:number}}) {
  const [receipt,setReceipt]=useState<Receipt>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [ready,setReady]=useState(false),[captcha,setCaptcha]=useState('');
  const widget=useRef<HTMLDivElement>(null),widgetId=useRef<string|undefined>(undefined);
  const key=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  useEffect(()=>{if(!ready||!widget.current||!window.turnstile||!key)return;
    widgetId.current=window.turnstile.render(widget.current,{sitekey:key,callback:setCaptcha,'expired-callback':()=>setCaptcha('')});
    return ()=>{if(widgetId.current)window.turnstile?.remove(widgetId.current)};
  },[ready,key]);
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();const form=new FormData(e.currentTarget);setError('');setBusy(true);
    const utm=Object.fromEntries([...new URLSearchParams(location.search)].filter(([k])=>['utm_source','utm_campaign','utm_medium','utm_term','utm_content'].includes(k)));
    try{setReceipt(await post<Receipt>('/public/leads',{name:form.get('name'),email:form.get('email'),phone:form.get('phone'),...(estimate?{}:{city:form.get('city')||undefined,propertyType:form.get('propertyType')||undefined}),message:form.get('message')??'',website:form.get('website'),consent:form.has('consent'),estimate,utm,referrer:document.referrer?new URL(document.referrer).origin:undefined,captchaToken:captcha||undefined}))}
    catch(err){setError((err as Error).message);if(widgetId.current){window.turnstile?.reset(widgetId.current);setCaptcha('')}}finally{setBusy(false)}}
  if(receipt)return <section className="panel lead-success" role="status"><h2>Your enquiry is saved.</h2><p>Choose a survey slot to continue.</p><div className="inline-actions"><Link href={'/book/'+receipt.leadId+'?token='+encodeURIComponent(receipt.bookingToken)}>Book a site visit</Link>{receipt.reportToken&&<a referrerPolicy="no-referrer" href={apiUrl+'/public/report/'+receipt.leadId+'.pdf?token='+encodeURIComponent(receipt.reportToken)}>Download estimate PDF</a>}{process.env.NEXT_PUBLIC_WHATSAPP_NUMBER&&<a href={'https://wa.me/'+process.env.NEXT_PUBLIC_WHATSAPP_NUMBER.replace(/\D/g,'')+'?text='+encodeURIComponent('I would like to discuss my rooftop solar enquiry'+(estimate?' for '+estimate.city:'')+'.')}>WhatsApp</a>}</div></section>;
  return <section className="panel" id="enquiry"><h2>{estimate?'Save your estimate and request a survey':'Request a callback'}</h2><form className="form-grid" onSubmit={submit}>
    <label>Your name<input autoComplete="name" name="name" required maxLength={100}/></label><label>Phone number<input autoComplete="tel" name="phone" type="tel" required maxLength={32}/></label>
    {!estimate&&<><label>City<input autoComplete="address-level2" name="city" maxLength={100} placeholder="e.g. Mathura"/></label><label>Property type<select name="propertyType" defaultValue="RESIDENTIAL"><option value="RESIDENTIAL">Residential</option><option value="COMMERCIAL">Commercial</option><option value="INDUSTRIAL">Industrial</option></select></label></>}
    <label className="wide">Email (optional)<input name="email" type="email" autoComplete="email" maxLength={200}/></label>
    <label className="wide">Anything we should know? (optional)<textarea name="message" rows={3} maxLength={2000}/></label>
    <label className="honey" aria-hidden>Website<input tabIndex={-1} autoComplete="off" name="website"/></label>
    <label className="wide check"><input name="consent" type="checkbox" required/>I agree to be contacted about this enquiry.</label>
    {key?<><Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={()=>setReady(true)}/><div ref={widget}/></>:process.env.NODE_ENV==='development'&&<small className="wide">Development mode · CAPTCHA credentials are unconfigured.</small>}
    {error&&<p className="error-msg wide" role="alert">{error}</p>}<button className="button button-primary" disabled={busy||Boolean(key&&!captcha)}>{busy?'Saving…':'Submit enquiry'}</button>
  </form></section>
}

