import express from 'express';
import { createServer } from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import { Server } from 'socket.io';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { sampleSchema, type SensorState } from '../shared/protocol.ts';

type Room = {id:string;owner:string;invite:string;phone?:string;displaySocket?:string;sensorSocket?:string;expiresAt:number;inviteExpiresAt:number;lastPacket:number;lastSeq:number};
const secret = () => randomBytes(32).toString('base64url');
const hash = (s:string) => createHash('sha256').update(s).digest('hex');
const matches = (s:unknown,h?:string) => typeof s==='string' && s.length<=128 && !!h && timingSafeEqual(Buffer.from(hash(s)),Buffer.from(h));

export const extensionOrigin=(origin:string|undefined)=>!!origin&&(/^(chrome-extension:\/\/[a-p]{32}|moz-extension:\/\/[0-9a-f-]{36})$/.test(origin));

export function createApp(options:{origin?:string;sessionMs?:number;inviteMs?:number;staticDir?:string}={}) {
  const app=express();
  // Configure the exact number of trusted reverse proxies for your host.
  if(process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'","data:"],connectSrc:["'self'","ws:","wss:"],fontSrc:["'self'"],frameAncestors:["'none'"]}},referrerPolicy:{policy:'no-referrer'}}));
  app.use((_req,res,next)=>{res.setHeader('Permissions-Policy','accelerometer=(self), gyroscope=(self), magnetometer=(self)');next();});
  const http=createServer(app);
  const originOK=(origin:string|undefined,host:string|undefined)=>!origin || (options.origin ? origin===options.origin : (()=>{try{return new URL(origin).host===host;}catch{return false;}})());
  // These local app origins are transport permissions, never substitutes for session authentication.
  const desktopOrigin=(origin:string|undefined)=>!!origin&&(['tauri://localhost','http://tauri.localhost','https://tauri.localhost'].includes(origin)||(process.env.NODE_ENV!=='production'&&origin==='http://127.0.0.1:1420'));
  const io=new Server(http,{maxHttpBufferSize:4096,pingInterval:5000,pingTimeout:7000,allowRequest:(req,cb)=>cb(null,originOK(req.headers.origin,req.headers.host)||desktopOrigin(req.headers.origin)||extensionOrigin(req.headers.origin))});
  const rooms=new Map<string,Room>();
  const presence=(r:Room)=>({display:!!r.displaySocket,sensor:!!r.sensorSocket,expiresAt:r.expiresAt});
  const announce=(r:Room)=>io.to(r.id).emit('presence',presence(r));
  function end(r:Room,reason:string){io.to(r.id).emit('ended',reason);io.in(r.id).disconnectSockets(true);rooms.delete(r.id);}
  const cleanup=setInterval(()=>{for(const r of rooms.values()) if(Date.now()>r.expiresAt) end(r,'Session expired. Connect again to start a fresh session.');},1000);
  cleanup.unref();
  app.get('/api/health',(_req,res)=>res.json({ok:true}));
  app.use(['/api/desktop/sessions','/api/extension/sessions'],(req,res,next)=>{if(!(req.originalUrl.split('?')[0]==="/api/extension/sessions"?extensionOrigin(req.headers.origin):desktopOrigin(req.headers.origin)))return res.status(403).json({error:'Origin not allowed'});res.setHeader('Access-Control-Allow-Origin',req.headers.origin!);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');if(req.method==='OPTIONS')return res.sendStatus(204);next();});
  app.post(['/api/sessions','/api/desktop/sessions','/api/extension/sessions'],rateLimit({windowMs:60_000,limit:12,standardHeaders:'draft-8',legacyHeaders:false}), (req,res)=>{
    if(!originOK(req.headers.origin,req.headers.host)&&!((req.path==='/api/desktop/sessions'&&desktopOrigin(req.headers.origin))||(req.path==='/api/extension/sessions'&&extensionOrigin(req.headers.origin)))) return res.status(403).json({error:'Origin not allowed'});
    if(rooms.size>=1000) return res.status(503).json({error:'Relay at capacity. Try again shortly.'});
    const id=randomBytes(12).toString('base64url'),token=secret(),invite=secret(),now=Date.now();
    const r:Room={id,owner:hash(token),invite:hash(invite),expiresAt:now+(options.sessionMs??2*60*60_000),inviteExpiresAt:now+(options.inviteMs??10*60_000),lastPacket:0,lastSeq:-1};
    rooms.set(id,r);res.setHeader('Cache-Control','no-store');res.status(201).json({id,token,invite,expiresAt:r.expiresAt,inviteExpiresAt:r.inviteExpiresAt});
  });
  io.use((socket,next)=>{
    const a=socket.handshake.auth??{};
    const r=typeof a.id==='string'?rooms.get(a.id):undefined;
    if(!r || Date.now()>r.expiresAt) return next(new Error('Session expired or not found. Scan a new QR code.'));
    if(a.role==='display'){
      if(!matches(a.token,r.owner)) return next(new Error('Invalid display credentials.'));
      // A refresh or network switch can arrive before the old transport times out.
      // Only the same authenticated device may replace its own stale connection.
      if(r.displaySocket)io.sockets.sockets.get(r.displaySocket)?.disconnect(true);
      r.displaySocket=socket.id;
    } else if(a.role==='sensor'){
      if(typeof a.token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(a.token)) return next(new Error('Invalid device credential.'));
      if(r.phone){if(!matches(a.token,r.phone)) return next(new Error('This session is already paired to another phone.'));}
      else {
        if(Date.now()>r.inviteExpiresAt || !matches(a.invite,r.invite)) return next(new Error('Pairing link expired or invalid. Generate a new QR code.'));
        r.phone=hash(a.token);r.invite='';
      }
      if(r.sensorSocket)io.sockets.sockets.get(r.sensorSocket)?.disconnect(true);
      r.sensorSocket=socket.id;r.lastSeq=-1;r.lastPacket=0;
    } else return next(new Error('Unknown device role.'));
    socket.data.room=r;socket.data.role=a.role;next();
  });
  io.on('connection',socket=>{
    const r:Room=socket.data.room;socket.join(r.id);announce(r);
    socket.on('ping-check',(ack:unknown)=>{if(typeof ack==='function')ack();});
    let windowStart=Date.now(),events=0,lastCalibration=0;
    socket.use((_packet,next)=>{
      const now=Date.now();if(now-windowStart>=1000){windowStart=now;events=0;}
      if(++events>100){socket.emit('ended','Too many requests. Close duplicate tabs and connect again.');socket.disconnect(true);return;}
      if(now>r.expiresAt||!rooms.has(r.id)){end(r,'Session expired. Connect again to start a fresh session.');return;}
      next();
    });
    socket.on('sensor-state',(state:SensorState)=>{
      if(socket.data.role==='sensor' && ['idle','streaming','hidden','denied','unsupported'].includes(state)){io.to(r.displaySocket??'none').emit('sensor-state',state);}
    });
    socket.on('sample',(raw:unknown)=>{
      if(socket.data.role!=='sensor'||r.sensorSocket!==socket.id||Date.now()>r.expiresAt)return;
      const now=Date.now();if(now-r.lastPacket<25)return;r.lastPacket=now;
      const parsed=sampleSchema.safeParse(raw);if(!parsed.success||parsed.data.seq<=r.lastSeq)return;
      r.lastPacket=now;r.lastSeq=parsed.data.seq;
      // Volatile forwarding: never persist or replay stale motion samples.
      if(r.displaySocket)io.to(r.displaySocket).volatile.emit('sample',parsed.data);
    });
    socket.on('calibrate',()=>{if(socket.data.role==='display'&&r.sensorSocket&&Date.now()-lastCalibration>500){lastCalibration=Date.now();io.to(r.sensorSocket).emit('calibrate');}});
    socket.on('end',()=>end(r,'Session disconnected. Connect again when you are ready.'));
    socket.on('disconnect',()=>{
      if(r.displaySocket===socket.id)r.displaySocket=undefined;
      if(r.sensorSocket===socket.id)r.sensorSocket=undefined;
      if(rooms.has(r.id))announce(r);
    });
  });
  const staticDir=options.staticDir??resolve('dist');
  app.use(express.static(staticDir,{index:false}));
  app.get('/{*path}',(req,res)=>{if(req.path.startsWith('/api/'))return res.status(404).json({error:'Not found'});res.setHeader('Cache-Control','no-cache');res.sendFile(resolve(staticDir,'index.html'));});
  return {app,http,io,close:async()=>{clearInterval(cleanup);await new Promise<void>(resolve=>io.close(()=>resolve()));}};
}


