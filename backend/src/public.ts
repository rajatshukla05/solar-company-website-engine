import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { analyzeRoof, layoutRoof, roofDesignSchema } from '@solar/core';
import { publicToken, readPublicToken } from './auth.js';
import { createBooking, cancelBooking } from './booking.js';
import { env } from './config.js';
import { publicContent } from './content.js';
import { calculatePublic, getSettings, requestedVersionSchema } from './estimate.js';
import { HttpError, id, objectId, requireDatabase, requireFound, send, text } from './http.js';
import { geocode, sendNotification, uploadsDir } from './integrations.js';
import { captureLead } from './leads.js';
import { Lead, Slot } from './models.js';

export const publicRouter = Router();
publicRouter.get('/uploads/:file', async (req, res) => {
  const file = req.params.file;
  if (!/^[0-9a-f-]+\.(jpg|jpeg|png|webp)$/i.test(file)) throw new HttpError(404, 'NOT_FOUND', 'Image not found.');
  const fullPath = join(uploadsDir, file);
  const info = await stat(fullPath).catch(() => null);
  if (!info?.isFile()) throw new HttpError(404, 'NOT_FOUND', 'Image not found.');
  const ext = file.split('.').pop()?.toLowerCase();
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.type(ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg');
  createReadStream(fullPath).pipe(res);
});
publicRouter.use(publicContent);
publicRouter.get('/settings/calculator',async(_req,res)=>{send(res,await getSettings());});
publicRouter.get('/geocode',async(req,res)=>{send(res,await geocode(text(250).min(3).parse(req.query.q)));});
for(const [path,compute] of [['analyze',analyzeRoof],['layout',layoutRoof]] as const) {
  publicRouter.post('/roof/'+path,async(req,res)=>{
    const {roof,settingsVersion}=requestedVersionSchema.extend({roof:roofDesignSchema}).strict().parse(req.body);
    send(res,compute(roof,await getSettings(settingsVersion)));
  });
}
publicRouter.post('/calculate',async(req,res)=>{send(res,await calculatePublic(req.body));});
publicRouter.post('/leads',async(req,res)=>{
  requireDatabase();
  const {leadId,snapshotId}=await captureLead(req.body,req.ip);
  void sendNotification(env.adminNotifyEmail,'New solar enquiry','An enquiry is ready in the CRM.','lead-created');
  send(res,{leadId,bookingToken:publicToken(leadId,'booking'),reportToken:snapshotId?publicToken(leadId,'report',snapshotId):undefined},201);
});
export const dateOnly=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.valueOf()) && d.toISOString().startsWith(v);});
export function dayRange(day:string) {
  const start=new Date(day+'T00:00:00+05:30');
  return {$gte:start,$lt:new Date(+start+86400000)};
}
publicRouter.get('/slots',async(req,res)=>{
  requireDatabase();
  const day=dateOnly.optional().parse(req.query.date);
  send(res,await Slot.find({start:{...(day?dayRange(day):{}),$gt:new Date()},$expr:{$lt:['$booked','$capacity']}},'_id start end capacity booked').sort({start:1}).limit(100).lean());
});
publicRouter.post('/bookings',async(req,res)=>{
  const {token,slotId}=z.object({token:text(2048),slotId:id}).strict().parse(req.body);
  const {leadId}=readPublicToken(token,'booking');
  const row=await createBooking(objectId(leadId),objectId(slotId));
  const contact=await Lead.findById(leadId,'email').lean();
  void sendNotification(contact?.email,'Your solar site visit','Your site visit has been confirmed.','booking-confirmed');
  send(res,{bookingId:row._id,slotId:row.slotId,status:row.status},201);
});
publicRouter.post('/bookings/:id/cancel',async(req,res)=>{
  const {token}=z.object({token:text(2048)}).strict().parse(req.body);
  const {leadId}=readPublicToken(token,'booking');
  const row=await cancelBooking(objectId(leadId),objectId(req.params.id));
  send(res,{bookingId:row._id,status:row.status});
});
function buildSimplePdf(title: string, subtitle: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[^\x20-\x7E]/g, ' ').replace(/([\\()])/g, '\\$1');
  const streamLines = [
    'BT',
    '/F1 20 Tf',
    '54 760 Td',
    `(${esc(title)}) Tj`,
    '0 -24 Td',
    '/F1 13 Tf',
    `(${esc(subtitle)}) Tj`,
    '0 -24 Td',
    '/F1 10.5 Tf',
    ...lines.flatMap((line) => [`(${esc(line)}) Tj`, '0 -18 Td']),
    'ET',
  ];
  const stream = streamLines.join('\n');
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(out, 'ascii'));
    out += obj;
  }
  const xrefOffset = Buffer.byteLength(out, 'ascii');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(out, 'ascii');
}

publicRouter.get('/report/:leadId.pdf',async(req,res)=>{
  const claims=readPublicToken(text(2048).parse(req.query.token),'report');
  if(claims.leadId!==req.params.leadId || !claims.snapshotId) throw new HttpError(401,'INVALID_LINK','This report link is invalid.');
  requireDatabase();
  const lead=requireFound(await Lead.findById(objectId(claims.leadId),'estimates').lean());
  const snap=requireFound(lead.estimates.find(s=>String(s._id)===claims.snapshotId));
  const result=snap.result;
  const money=(p:number)=>'INR '+(p/100).toLocaleString('en-IN',{maximumFractionDigits:0});
  const lines = [
    'Estimate - final values after site survey',
    'City: '+result.city,
    'Rate version: '+snap.settingsVersion,
    'System size: '+result.systemKw+' kW',
    'Panels: '+result.chosenPanels,
    'Gross cost: '+money(result.grossCostPaise),
    'Illustrative subsidy: '+money(result.subsidyPaise),
    'Net cost: '+money(result.netCostPaise),
    'Projected first-year generation: '+(result.annualGenerationUnits??0).toFixed(1)+' kWh',
    'Projected first-year savings: '+money(result.annualSavingsPaise),
    'Simple payback: '+(result.simplePaybackYears?.toFixed(2)??'unavailable')+' years',
    ...(result.warnings??[]),
  ];
  res.type('application/pdf').attachment('solar-estimate.pdf');
  try {
    const {default:PDFDocument}=await import('pdfkit');
    const doc=new PDFDocument({size:'A4',margin:54});doc.pipe(res);
    doc.fillColor('#090D16').fontSize(24).text(env.brandName).moveDown(0.3).fillColor('#D97706').fontSize(15).text('Rooftop Solar Estimate');
    doc.moveDown().fontSize(11).fillColor('#0F172A');
    for (const line of lines) doc.text(line).moveDown(0.35);
    doc.end();
  } catch {
    res.send(buildSimplePdf(env.brandName, 'Rooftop Solar Estimate', lines));
  }
});

