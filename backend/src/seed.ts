import mongoose, { Types } from 'mongoose';
import bcrypt from 'bcryptjs';
import { sampleSettings, calculate } from '@solar/core';
import { env } from './config.js';
import { cityNames, contentModels, demoContent, kinds } from './content.js';
import { cleanEmail, password } from './http.js';
import { initializeIndexes, Lead, Settings, Slot, stages, User } from './models.js';

async function seed() {
 if(!env.mongoUri)throw new Error('Set MONGO_URI to an Atlas or replica set connection string.');
 const adminEmail=cleanEmail.parse(process.env.SEED_ADMIN_EMAIL);
 const adminPassword=password.parse(process.env.SEED_ADMIN_PASSWORD);
 const examples=process.env.SEED_DEMO==='true';
 if(examples && env.production)throw new Error('Seed demo data in a development database.');
 const salesPassword=examples?password.parse(process.env.SEED_SALES_PASSWORD):undefined;
 await mongoose.connect(env.mongoUri,{serverSelectionTimeoutMS:5000});await initializeIndexes();
 const admin=await User.findOneAndUpdate({email:adminEmail},{$setOnInsert:{name:'Administrator',email:adminEmail,role:'ADMIN',isActive:true,passwordHash:await bcrypt.hash(adminPassword,12)}},{upsert:true,new:true});
 await Settings.updateOne({version:1},{$setOnInsert:{version:1,values:sampleSettings,updatedBy:admin._id}},{upsert:true});
 if(!examples || !salesPassword)return;
 const agents=[];
 for(const n of [1,2]){
  const email='sales'+n+'@example.test';
  agents.push(await User.findOneAndUpdate({email},{$setOnInsert:{name:'Demo sales '+n,email,role:'SALES',isActive:true,passwordHash:await bcrypt.hash(salesPassword,12)}},{new:true,upsert:true}));
 }
 for(const kind of kinds)for(const values of demoContent[kind])await contentModels[kind].updateOne({slug:values.slug},{$setOnInsert:values},{upsert:true});
 for(let i=0;i<25;i++){
   const name='Demo enquiry '+String(i+1).padStart(2,'0'), stage=stages[i%stages.length];
   const normalizedPhone='demo-'+String(i+1).padStart(3,'0');
   const inputs={city:cityNames[i%3],monthlyBillPaise:250000+i*10000,propertyType:'RESIDENTIAL' as const,roofType:'FLAT' as const};
   const result=calculate(inputs,sampleSettings),now=new Date();
   await Lead.updateOne({normalizedPhone},{$setOnInsert:{name,phone:'Synthetic contact '+(i+1),normalizedPhone,email:'example'+(i+1)+'@example.test',city:inputs.city,propertyType:inputs.propertyType,consentAt:now,assignedTo:agents[i%2]._id,stage,source:'demo',estimates:[{_id:new Types.ObjectId(),inputs,result,settingsVersion:1,verificationStatus:'UNVERIFIED',createdAt:now}],timeline:[{type:'DEMO',text:'Synthetic lead for demonstration.',at:now}],...(stage==='WON'?{finalSystemKw:result.systemKw,wonValuePaise:result.netCostPaise}:{}),...(stage==='LOST'?{lostReason:'Synthetic closed example'}:{})}},{upsert:true});
 }
 const today=new Date(Date.now()+330*60000).toISOString().slice(0,10);
 for(let day=1;day<=14;day++){
  for(const [index,time] of ['10:00','15:00'].entries()){
   const start=new Date(Date.parse(today+'T'+time+':00+05:30')+day*86400000), end=new Date(+start+3600000);
   const salesUserId=agents[index]._id;
   await Slot.updateOne({start,salesUserId},{$setOnInsert:{start,end,salesUserId,capacity:2,booked:0}},{upsert:true});
  }
 }
}
try{await seed();console.log('Seed completed.');}catch(error){console.error('Seed failed:',error instanceof Error?error.message:'Check database configuration.');process.exitCode=1;}finally{await mongoose.disconnect();}

