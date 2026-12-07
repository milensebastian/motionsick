/** Opt-in local UI test only. Never used by production. Generates synthetic motion. */
import { createServer, request } from 'node:http';
import { randomBytes } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { createApp } from '../server/app.ts';
import type { Session } from '../shared/protocol.ts';

const relay=createApp();
await new Promise<void>(resolve=>relay.http.listen(0,'127.0.0.1',resolve));
const address=relay.http.address();
if(!address||typeof address==='string')throw new Error('No relay address');
const upstream=`http://127.0.0.1:${address.port}`;
let phone:Socket|undefined,seq=0,baselineUntil=0;
function pair(session:Session){
 phone?.disconnect();seq=0;baselineUntil=Date.now()+3000;
 phone=io(upstream,{transports:['websocket'],auth:{id:session.id,role:'sensor',token:randomBytes(32).toString('base64url'),invite:session.invite}});
 phone.on('connect',()=>{phone?.emit('sensor-state','streaming');console.log('Synthetic phone connected (not physical-device evidence).');});
 phone.on('calibrate',()=>{baselineUntil=Date.now()+3000;});
}
// Capture only this test relay's fresh response in memory; never log credentials.
const proxy=createServer((req,res)=>{
 const forward=request(upstream+req.url,{method:req.method,headers:req.headers},incoming=>{
  res.writeHead(incoming.statusCode??502,incoming.headers);
  const chunks:Buffer[]=[];
  incoming.on('data',(chunk:Buffer)=>{res.write(chunk);if(req.url==='/api/desktop/sessions')chunks.push(chunk);});
  incoming.on('end',()=>{res.end();if(incoming.statusCode===201&&chunks.length)pair(JSON.parse(Buffer.concat(chunks).toString()));});
 });
 forward.on('error',()=>{res.writeHead(502);res.end();});req.pipe(forward);
});
proxy.on('upgrade',(req,socket,head)=>{
 const forward=request(upstream+req.url,{headers:req.headers});
 forward.on('upgrade',(response,remote,remoteHead)=>{
  socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(response.headers).map(([k,v])=>`${k}: ${v}`).join('\r\n')}\r\n\r\n`);
  if(head.length)remote.write(head);if(remoteHead.length)socket.write(remoteHead);
  socket.pipe(remote).pipe(socket);socket.on('error',()=>remote.destroy());remote.on('error',()=>socket.destroy());
 });forward.on('error',()=>socket.destroy());forward.end();
});
const timer=setInterval(()=>{if(phone?.connected)phone.volatile.emit('sample',{acceleration:{x:Date.now()<baselineUntil?0:Math.sin(Date.now()/1600)*2,y:0,z:0},rotation:{x:0,y:0,z:0},orientation:{alpha:0,beta:0,gamma:0},gravityIncluded:false,screenAngle:0,timestamp:Date.now(),seq:seq++});},33);
proxy.listen(3002,'127.0.0.1',()=>console.log('SYNTHETIC UI TEST: enter http://127.0.0.1:3002 in Desktop; generate QR, calibrate, then Start.'));
process.on('SIGINT',()=>{clearInterval(timer);phone?.disconnect();proxy.close();void relay.close().then(()=>process.exit());});
