import mongoose, { Schema } from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { objectId, pageSchema, pagination, requireFound, send, text } from './http.js';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100);
const base = { slug, published: z.boolean().default(false), seoTitle: text(160).optional(), seoDescription: text(500).optional() };
const image = z.string().trim().max(2048).refine((value) => (
  value.startsWith('https://')
  || /^\/api\/v1\/public\/uploads\/[0-9a-f-]+\.(jpg|jpeg|png|webp)$/i.test(value)
  || (process.env.NODE_ENV !== 'production' && value.startsWith('http://localhost:'))
), 'Use an uploaded image path or an https:// image URL.');
const schemas = {
  projects: z.object({ ...base, title: text(180), city: text(100), kw: z.number().positive().max(100000), type: text(60),
    images: z.array(image).max(12).default([]), savingsPerYear: z.number().nonnegative().optional(), description: text(14000), featured: z.boolean().default(false) }).strict(),
  posts: z.object({ ...base, title: text(180), excerpt: text(500).optional(), coverImage: image.optional(), body: text(30000) }).strict(),
  faqs: z.object({ ...base, question: text(250), answer: text(2500) }).strict(),
  testimonials: z.object({ ...base, authorName: text(120), quote: text(2000), verified: z.boolean().default(false), consent: z.boolean().default(false) }).strict(),
};
type Kind = keyof typeof schemas;
export const kinds = Object.keys(schemas) as Kind[];
function contentModel(kind: Kind) {
  const schema = new Schema({ slug: { type: String, unique: true, required: true }, published: Boolean, seoTitle: String, seoDescription: String,
    title: String, city: String, kw: Number, type: { type: String }, images: { type: [String], default: undefined }, savingsPerYear: Number,
    description: String, featured: Boolean, excerpt: String, coverImage: String, body: String, question: String, answer: String, authorName: String,
    quote: String, verified: Boolean, consent: Boolean }, { timestamps: true, collection: kind });
  return mongoose.model('Content_' + kind, schema);
}
export const contentModels = Object.fromEntries(kinds.map(k => [k, contentModel(k)])) as Record<Kind, ReturnType<typeof contentModel>>;
export const cityNames = ['Mathura','Agra','New Delhi'];
const questions = [
  ['How do I know if my roof is suitable for solar panels?', 'Use our interactive Roof Mapper to locate your property, measure your rooftop area, and visualize potential solar panel placement. Our technical team will confirm suitability during a physical site survey.'],
  ['How much does a rooftop solar system cost?', 'The cost depends on the system capacity, panel specifications, roof type, installation requirements, and applicable subsidies. Use our Solar Savings Calculator to get a personalized cost estimate.'],
  ['How much can I save on my electricity bill with solar?', 'Your savings depend on electricity consumption, local tariffs, system capacity, sunlight availability, and net metering policies. Our calculator provides estimated annual savings and a 25-year savings projection.'],
  ['Am I eligible for a government solar subsidy?', 'Eligible residential consumers may receive government subsidies under applicable rooftop solar schemes. Eligibility and subsidy amounts depend on current government guidelines, system capacity, and other conditions.'],
  ['How many solar panels do I need for my home?', 'The number of panels depends on your electricity consumption, available rooftop space, and individual panel capacity. Our Roof Mapper and Savings Calculator help recommend a suitable system size.'],
  ['How long does it take to recover my solar investment?', 'The payback period depends on installation costs, applicable subsidies, electricity generation, and annual savings. Our calculator provides an estimated payback period based on your inputs.'],
  ['Do solar panels work during cloudy or rainy weather?', 'Yes. Solar panels generate electricity from available daylight, although their output is generally lower during cloudy or rainy conditions compared to bright, sunny days.'],
  ['Will my solar system work during a power cut?', 'Standard grid-connected solar systems automatically shut down during power outages for safety reasons. A compatible hybrid system with battery backup can provide electricity during outages.'],
  ['What is the lifespan of solar panels, and do they require maintenance?', 'Solar panels typically have a useful lifespan of 25 years or more. Periodic cleaning, electrical inspections, and system monitoring help maintain performance. Actual warranties depend on the manufacturer and equipment selected.'],
  ['How can I book a solar installation site visit?', 'Submit your details through our website, select an available site-visit slot, and receive a booking confirmation. Our team will assess your rooftop, verify your requirements, and prepare a personalized quotation.'],
];
export const demoContent: Record<Kind, Record<string, unknown>[]> = {
 projects: Array.from({length:8},(_,i)=>({ slug:'demo-rooftop-'+(i+1), title:'Demo · '+cityNames[i%3]+' '+['courtyard home','workshop','warehouse'][i%3]+' '+(i+1), city:cityNames[i%3],kw:[3.24,8.64,18.36][i%3],type:['Residential','Commercial','Industrial'][i%3],description:'Illustrative project for comparing roof capacity and system sizing. This example represents a fictional site.',featured:i<3,published:true,images:[] })),
 faqs:questions.map(([question,answer],i)=>({slug:'roof-planning-'+(i+1),question,answer,published:true})),
 posts:[['Reading your electricity bill','The monthly units line gives your actual consumption. Use it in the calculator when available to avoid approximating units from a bill total.'],['Mapping roof obstacles','Outline the roof first. Then mark tanks and service areas as exclusion polygons. Check the panel overlay before requesting a survey.'],['Preparing for a site survey','Gather a recent bill, confirm roof access and note any seasonal shade. The survey team can then compare the preliminary layout with onsite conditions.']].map(([title,body],i)=>({slug:'solar-guide-'+(i+1),title,body,excerpt:body,published:true})),
 testimonials:[],
};
export const publicContent = Router();
export const adminContent = Router();
for (const k of kinds) {
 const model = contentModels[k];
 const publicFilter = k==='testimonials' ? {published:true,consent:true,verified:true} : {published:true};
 publicContent.get('/'+k,async(req,res)=>{
   const {page,limit}=pageSchema.parse(req.query);
   if (!process.env.MONGO_URI && process.env.NODE_ENV !== 'production' && mongoose.connection.readyState!==1) {
     const all=demoContent[k];return void send(res,pagination(all.slice((page-1)*limit,page*limit),page,limit,all.length));
   }
   const [items,total]=await Promise.all([model.find(publicFilter).sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),model.countDocuments(publicFilter)]);
   send(res,pagination(items,page,limit,total));
 });
 publicContent.get('/'+k+'/:slug',async(req,res)=>{
   const key=slug.parse(req.params.slug);
   const row= !process.env.MONGO_URI && process.env.NODE_ENV!=='production' && mongoose.connection.readyState!==1
     ? demoContent[k].find(item=>item.slug===key) : await model.findOne({...publicFilter,slug:key}).lean();
   send(res,requireFound(row));
 });
 adminContent.get('/'+k,async(req,res)=>{const {page,limit}=pageSchema.parse(req.query);const [items,total]=await Promise.all([model.find().sort({createdAt:-1}).skip((page-1)*limit).limit(limit).lean(),model.countDocuments()]);send(res,pagination(items,page,limit,total));});
 adminContent.post('/'+k,async(req,res)=>{send(res,await model.create(schemas[k].parse(req.body)),201);});
 adminContent.get('/'+k+'/:id',async(req,res)=>{send(res,requireFound(await model.findById(objectId(req.params.id)).lean()));});
 adminContent.patch('/'+k+'/:id',async(req,res)=>{
   const record=requireFound(await model.findById(objectId(req.params.id)));
   const existing=schemas[k].strip().parse(record.toObject());
   const changes=schemas[k].partial().parse(req.body);
   record.set(schemas[k].parse({...existing,...changes}));send(res,await record.save());
 });
 adminContent.delete('/'+k+'/:id',async(req,res)=>{requireFound(await model.findByIdAndDelete(objectId(req.params.id)));send(res,{deleted:true});});
}

