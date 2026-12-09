import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { z } from 'zod';
import { settingsSchema } from '@solar/core';
import { authenticated, adminOnly } from './auth.js';
import { adminContent } from './content.js';
import { crm } from './crm.js';
import { getSettings, insertSettings } from './estimate.js';
import { cleanEmail, dateTime, HttpError, id, objectId, pageSchema, pagination, password, requireFound, send, text } from './http.js';
import { uploadPublicImage } from './integrations.js';
import { Settings, Slot, User, roles } from './models.js';
import { dateOnly, dayRange } from './public.js';

const imageUpload = multer({ storage: multer.memoryStorage(), limits: { files: 1, fields: 1, fileSize: 5 * 1024 * 1024 } });

export const admin=Router();
admin.use(authenticated,crm,adminOnly,adminContent);
admin.post('/upload-image', imageUpload.single('image'), async (req, res) => {
  if (!req.file) throw new HttpError(400, 'INVALID_UPLOAD', 'Choose an image file to upload.');
  const url = await uploadPublicImage(req.file.buffer);
  send(res, { url }, 201);
});
admin.get('/settings',async(_req,res)=>{
 const [current,rows]=await Promise.all([getSettings(),Settings.find().sort({version:-1}).limit(100).lean()]);
 send(res,{current,history:rows.map(row=>({version:row.version,updatedBy:row.updatedBy,updatedAt:row.createdAt,values:row.values}))});
});
admin.put('/settings',async(req,res)=>{send(res,await insertSettings(settingsSchema.parse(req.body),objectId(req.actor!.id)));});
const userSchema=z.object({name:text(100),email:cleanEmail,phone:text(32).optional(),role:z.enum(roles),password,isActive:z.boolean().default(true)}).strict();
admin.get('/users',async(req,res)=>{const {page,limit}=pageSchema.parse(req.query);send(res,pagination(await User.find().sort({name:1}).skip((page-1)*limit).limit(limit).lean(),page,limit,await User.countDocuments()));});
admin.get('/users/:id',async(req,res)=>{send(res,requireFound(await User.findById(objectId(req.params.id)).lean()));});
admin.post('/users',async(req,res)=>{const {password:plain,...fields}=userSchema.parse(req.body);const record=await User.create({...fields,passwordHash:await bcrypt.hash(plain,12)});send(res,await User.findById(record._id).lean(),201);});
admin.patch('/users/:id',async(req,res)=>{
 const {password:plain,...fields}=userSchema.partial().parse(req.body);
 if(req.actor!.id===req.params.id && (fields.isActive===false || fields.role==='SALES'))throw new HttpError(409,'SELF_DEACTIVATION','Keep your administrator account active.');
 const update=plain?{...fields,passwordHash:await bcrypt.hash(plain,12)}:fields;
 send(res,requireFound(await User.findByIdAndUpdate(objectId(req.params.id),{$set:update},{new:true}).lean()));
});
admin.delete('/users/:id',async(req,res)=>{
 if(req.actor!.id===req.params.id)throw new HttpError(409,'SELF_DEACTIVATION','Keep your administrator account active.');
 send(res,requireFound(await User.findByIdAndUpdate(objectId(req.params.id),{isActive:false},{new:true}).lean()));
});
const slotSchema=z.object({start:dateTime,end:dateTime,capacity:z.number().int().min(1).max(100),salesUserId:id.optional()}).strict();
async function validateSlot(start:Date,end:Date,owner?:string){
 if(+start<=Date.now() || +end<=+start)throw new HttpError(400,'INVALID_SLOT','Choose a future start and a later end.');
 if(owner)requireFound(await User.exists({_id:objectId(owner),role:'SALES',isActive:true}));
}
admin.get('/slots',async(req,res)=>{
 const {page,limit}=pageSchema.parse(req.query);const day=dateOnly.optional().parse(req.query.date);
 const filter={start:day?dayRange(day):{$gte:new Date()}};
 send(res,pagination(await Slot.find(filter).sort({start:1}).skip((page-1)*limit).limit(limit).lean(),page,limit,await Slot.countDocuments(filter)));
});
admin.get('/slots/:id',async(req,res)=>{send(res,requireFound(await Slot.findById(objectId(req.params.id)).lean()));});
admin.post('/slots',async(req,res)=>{const v=slotSchema.parse(req.body);await validateSlot(v.start,v.end,v.salesUserId);send(res,await Slot.create(v),201);});
admin.patch('/slots/:id',async(req,res)=>{
 const v=slotSchema.partial().parse(req.body);const row=requireFound(await Slot.findById(objectId(req.params.id)).lean());
 await validateSlot(v.start??row.start,v.end??row.end,v.salesUserId);
 const changeTime=v.start!==undefined || v.end!==undefined || v.salesUserId!==undefined;
 const updated=await Slot.findOneAndUpdate({_id:row._id,booked:changeTime?0:{$lte:v.capacity??row.capacity},updatedAt:row.updatedAt},{$set:v},{new:true});
 if(!updated)throw new HttpError(409,'SLOT_CHANGED','Bookings or another edit prevent this change.');send(res,updated);
});
admin.delete('/slots/:id',async(req,res)=>{const row=await Slot.findOneAndDelete({_id:objectId(req.params.id),booked:0});if(!row)throw new HttpError(409,'SLOT_UNAVAILABLE','Only an empty slot can be deleted.');send(res,{deleted:true});});

