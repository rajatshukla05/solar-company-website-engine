import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import mongoose from 'mongoose';
import { env } from './config.js';
import { authenticated, authRouter } from './auth.js';
import { admin } from './admin.js';
import { publicRouter } from './public.js';
import { errors, HttpError, notFound } from './http.js';

export const app=express();
app.disable('x-powered-by');
app.set('trust proxy',env.trustProxy);
app.use(helmet(),cors({origin:env.clientOrigins,methods:['GET','POST','PUT','PATCH','DELETE','OPTIONS']}),express.json({limit:'160kb'}));
app.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
app.get('/health',(_req,res)=>{
 const ready=mongoose.connection.readyState===1;
 res.status(ready?200:503).json({ready,database:ready?'connected':'unavailable'});
});
app.use('/api/v1/auth',authRouter);
app.use('/api/v1/public',rateLimit({windowMs:60000,limit:120,standardHeaders:'draft-7',legacyHeaders:false,handler:(_req,_res,next)=>next(new HttpError(429,'RATE_LIMITED','Too many requests. Please wait a minute.'))}),publicRouter);
app.use('/api/v1/admin',admin);
app.use(notFound,errors);

