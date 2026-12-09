import { Router, type Request } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { FilterQuery } from 'mongoose';
import { adminOnly } from './auth.js';
import { dateTime, escapedRegex, HttpError, id, objectId, pageSchema, pagination, positiveMoney, requireFound, send, text } from './http.js';
import { discardQuote, quoteDownload, uploadQuote } from './integrations.js';
import { stageInput, updateLead } from './leads.js';
import { AuditEvent, Lead, stages, type LeadRecord } from './models.js';

const router=Router();
const upload=multer({storage:multer.memoryStorage(),limits:{files:1,fields:1,fileSize:8*1024*1024,fieldSize:128}});
const scope=(req:Request):FilterQuery<LeadRecord>=>req.actor!.role==='SALES'?{assignedTo:objectId(req.actor!.id)}:{};
const detail=(req:Request)=>({...scope(req),_id:objectId(req.params.id)});
const listQuery=pageSchema.extend({stage:z.enum(stages).optional(),city:text(100).optional(),assignedTo:id.optional(),search:text(100).optional(),from:text(40).optional(),to:text(40).optional()});
function filters(req:Request) {
 const {stage,city,assignedTo,search,from,to}=listQuery.parse(req.query);
 const filter=scope(req);
 if(stage)filter.stage=stage;
 if(city)filter.city=city;
 if(assignedTo && req.actor!.role==='ADMIN') filter.assignedTo=objectId(assignedTo);
 if(search){const pattern=escapedRegex(search);filter.$or=[{name:pattern},{normalizedPhone:pattern},{email:pattern}];}
 if(from || to){
   const parse=(s:string,end:boolean)=>dateTime.parse(/^\d{4}-\d{2}-\d{2}$/.test(s)?s+(end?'T23:59:59.999+05:30':'T00:00:00+05:30'):s);
   filter.createdAt={...(from?{$gte:parse(from,false)}:{}),...(to?{$lte:parse(to,true)}:{})};
 }
 return filter;
}
export function csvCell(value:unknown){
 const s=String(value??'');return '"'+(/^[\s]*[=+@-]|^[\t\r\n]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"';
}
router.get('/leads/export.csv',adminOnly,async(req,res)=>{
 const filter=filters(req);await AuditEvent.create({type:'LEAD_EXPORT',by:objectId(req.actor!.id)});
 const columns=['name','phone','email','city','stage','source','createdAt'] as const;
 res.attachment('solar-leads.csv').type('text/csv');res.write(columns.join(',')+'\r\n');
 const cursor=Lead.find(filter).select(columns.join(' ')).sort({createdAt:-1}).lean().cursor();
 try{for await(const item of cursor){if(res.destroyed)break;res.write(columns.map(k=>csvCell(item[k])).join(',')+'\r\n');}}finally{await cursor.close();}
 res.end();
});
router.get('/leads',async(req,res)=>{
 const filter=filters(req);const {page,limit}=listQuery.parse(req.query);
 const [items,total]=await Promise.all([Lead.find(filter).select('-estimates -timeline').sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),Lead.countDocuments(filter)]);
 send(res,pagination(items,page,limit,total));
});
router.get('/leads/:id',async(req,res)=>{send(res,requireFound(await Lead.findOne(detail(req)).lean()));});
router.patch('/leads/:id',async(req,res)=>{send(res,await updateLead(detail(req),stageInput.parse(req.body),req.actor!));});
router.post('/leads/:id/notes',async(req,res)=>{
 const body=z.object({text:text(3000)}).strict().parse(req.body);
 send(res,requireFound(await Lead.findOneAndUpdate(detail(req),{$push:{timeline:{type:'NOTE',text:body.text,by:objectId(req.actor!.id),at:new Date()}}},{new:true})));
});
router.post('/leads/:id/reminders',async(req,res)=>{
 const body=z.object({nextFollowUpAt:dateTime,text:text(500).optional()}).strict().parse(req.body);
 send(res,requireFound(await Lead.findOneAndUpdate(detail(req),{$set:{nextFollowUpAt:body.nextFollowUpAt},$push:{timeline:{type:'REMINDER',text:body.text||'Follow-up scheduled.',by:objectId(req.actor!.id),at:new Date()}}},{new:true})));
});
router.post('/leads/:id/quote',async(req,_res,next)=>{requireFound(await Lead.exists(detail(req)));next();},upload.single('pdf'),async(req,res)=>{
 const amountPaise=positiveMoney.parse(Number(req.body.amountPaise));
 if(!req.file || req.file.mimetype!=='application/pdf')throw new HttpError(400,'INVALID_UPLOAD','Choose a PDF quote.');
 const filter={...detail(req),stage:'SITE_VISIT_SCHEDULED' as const};
 const previous=requireFound(await Lead.findOne(filter).lean());
 const assetId=await uploadQuote(req.file.buffer);
 const quote={amountPaise,assetId,pdfUrl:'/api/v1/admin/leads/'+String(previous._id)+'/quote.pdf'};
 try{
  const saved=await Lead.findOneAndUpdate({...filter,'quote.assetId':previous.quote?.assetId??{$exists:false}},{$set:{quote},$push:{timeline:{type:'QUOTE',text:'Quote uploaded.',by:objectId(req.actor!.id),at:new Date()}}},{new:true});
  if(!saved)throw new HttpError(409,'LEAD_CHANGED','Refresh the lead before saving a quote.');
  if(previous.quote?.assetId)void discardQuote(previous.quote.assetId);
  send(res,saved);
 }catch(error){await discardQuote(assetId);throw error;}
});
router.get('/leads/:id/quote.pdf',async(req,res)=>{
 const lead=requireFound(await Lead.findOne(detail(req),'quote').lean());
 const asset=requireFound(lead.quote?.assetId);
 const response=await fetch(quoteDownload(asset),{signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw new HttpError(502,'QUOTE_UNAVAILABLE','The quote file could not be retrieved.');
 res.attachment('solar-quote.pdf').type('application/pdf').send(Buffer.from(await response.arrayBuffer()));
});
router.get('/analytics',adminOnly,async(_req,res)=>{
 const by=async(field:string)=>Lead.aggregate([{$group:{_id:{$ifNull:['$'+field,'Unspecified']},count:{$sum:1}}},{$sort:{count:-1}},{$limit:100},{$project:{_id:0,name:'$_id',count:1}}]);
 const [byStage,bySource,byCity,totals]=await Promise.all([by('stage'),by('source'),by('city'),Lead.aggregate([{$group:{_id:null,totalLeads:{$sum:1},wonLeads:{$sum:{$cond:[{$eq:['$stage','WON']},1,0]}},pipelineValuePaise:{$sum:{$cond:[{$in:['$stage',['NEW','CONTACTED','SITE_VISIT_SCHEDULED','QUOTED']]},{$ifNull:['$quote.amountPaise',0]},0]}},averageSystemKw:{$avg:{$arrayElemAt:['$estimates.result.systemKw',-1]}}}}])]);
 const {totalLeads=0,wonLeads=0,pipelineValuePaise=0,averageSystemKw=0}=totals[0]??{};
 send(res,{byStage,bySource,byCity,totalLeads,wonLeads,pipelineValuePaise,averageSystemKw:averageSystemKw??0,conversionRate:totalLeads?wonLeads/totalLeads:0});
});
export const crm=router;

