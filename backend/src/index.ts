import mongoose from 'mongoose';
import {env} from './config.js';
import {app} from './app.js';
import {initializeIndexes} from './models.js';

mongoose.set('bufferCommands',false);
if(env.mongoUri){
 try {await mongoose.connect(env.mongoUri,{serverSelectionTimeoutMS:5000});await initializeIndexes();}
 catch {console.error('MongoDB initialization failed. Check the replica set URI and network access.');process.exit(1);}
}else console.warn('Development estimate mode. Connect MongoDB for account, enquiry and booking storage.');
const server=app.listen(env.port,()=>console.info('Solar API listening on port',env.port));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>{void mongoose.disconnect();}));

