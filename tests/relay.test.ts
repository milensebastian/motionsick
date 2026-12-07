import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { io, type Socket } from 'socket.io-client';
import { createApp } from '../server/app.ts';
import type { Sample, Session } from '../shared/protocol.ts';
import { sendLiveSample } from '../src/transmission.ts';
const sample:Sample={acceleration:{x:1,y:2,z:3},rotation:{x:0,y:0,z:0},orientation:{alpha:0,beta:0,gamma:0},gravityIncluded:false,screenAngle:0,timestamp:Date.now(),seq:1};
const token=()=>randomBytes(32).toString('base64url');
function event<T=unknown>(s:Socket,name:string):Promise<T>{return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{s.off(name,listener);reject(new Error(`Timed out waiting for ${name}`));},2500);function listener(value:T){clearTimeout(timer);resolve(value);}s.once(name,listener);});}
async function fixture(options:Parameters<typeof createApp>[0]={}){
  const server=createApp(options);await new Promise<void>(r=>server.http.listen(0,'127.0.0.1',r));
  const address=server.http.address();assert(address&&typeof address!=='string');const url=`http://127.0.0.1:${address.port}`;
  const sockets:Socket[]=[];
  const create=async()=>{const response=await fetch(`${url}/api/sessions`,{method:'POST'});assert.equal(response.status,201);return await response.json() as Session;};
  const connect=(auth:Record<string,unknown>)=>{const s=io(url,{auth,autoConnect:false,reconnection:false,transports:['websocket']});sockets.push(s);return s;};
  return{server,url,create,connect,close:async()=>{sockets.forEach(s=>s.disconnect());await server.close();}};
}
test('real relay: single-use pairing, live samples, reconnect, isolation, teardown',async()=>{
  const f=await fixture();try{
    const session=await f.create();const display=f.connect({id:session.id,role:'display',token:session.token});let done=event(display,'connect');display.connect();await done;
    const phoneToken=token();const phone=f.connect({id:session.id,role:'sensor',token:phoneToken,invite:session.invite});done=event(phone,'connect');phone.connect();await done;
    const received=event<Sample>(display,'sample');phone.emit('sample',sample);assert.deepEqual(await received,sample);
    const rejected=f.connect({id:session.id,role:'sensor',token:token(),invite:session.invite});const rejection=event<Error>(rejected,'connect_error');rejected.connect();assert.match((await rejection).message,/already paired/);
    const intruder=f.connect({id:session.id,role:'display',token:token()});const denied=event<Error>(intruder,'connect_error');intruder.connect();assert.match((await denied).message,/Invalid display/);
    const otherSession=await f.create();const other=f.connect({id:otherSession.id,role:'display',token:otherSession.token});done=event(other,'connect');other.connect();await done;
    let leak=false;other.on('sample',()=>{leak=true;});
    const presence=event<{sensor:boolean}>(display,'presence');phone.disconnect();assert.equal((await presence).sensor,false);
    const resumed=f.connect({id:session.id,role:'sensor',token:phoneToken});done=event(resumed,'connect');resumed.connect();await done;
    await new Promise(r=>setTimeout(r,50));const recovered=event<Sample>(display,'sample');resumed.emit('sample',{...sample,seq:2});assert.equal((await recovered).seq,2);assert.equal(leak,false);
    const cal=event(resumed,'calibrate');display.emit('calibrate');await cal;
    const end=event<string>(resumed,'ended');display.emit('end');assert.match(await end,/disconnected/);
    const expired=f.connect({id:session.id,role:'display',token:session.token});const missing=event<Error>(expired,'connect_error');expired.connect();assert.match((await missing).message,/not found/);
  }finally{await f.close();}
});
test('rejects invalid, duplicate and role-spoofed samples',async()=>{
  const f=await fixture();try{
    const s=await f.create();const d=f.connect({id:s.id,role:'display',token:s.token});let connected=event(d,'connect');d.connect();await connected;
    const p=f.connect({id:s.id,role:'sensor',token:token(),invite:s.invite});connected=event(p,'connect');p.connect();await connected;
    let count=0;d.on('sample',()=>count++);
    p.emit('sample',{...sample,acceleration:{x:'bad',y:0,z:0}});d.emit('sample',sample);
    await new Promise(r=>setTimeout(r,80));assert.equal(count,0);
    const received=event(d,'sample');p.emit('sample',sample);await received;
    await new Promise(r=>setTimeout(r,50));p.emit('sample',sample);
    await new Promise(r=>setTimeout(r,80));assert.equal(count,1);
  }finally{await f.close();}
});
test('expires invitations and sessions; rejects cross-origin creation',async()=>{
  const f=await fixture({inviteMs:10,sessionMs:100});try{
    const s=await f.create();await new Promise(r=>setTimeout(r,30));
    const p=f.connect({id:s.id,role:'sensor',token:token(),invite:s.invite});const err=event<Error>(p,'connect_error');p.connect();assert.match((await err).message,/expired/);
    await new Promise(r=>setTimeout(r,100));const d=f.connect({id:s.id,role:'display',token:s.token});const expired=event<Error>(d,'connect_error');d.connect();assert.match((await expired).message,/expired/);
    const response=await fetch(`${f.url}/api/sessions`,{method:'POST',headers:{Origin:'https://evil.example'}});assert.equal(response.status,403);
  }finally{await f.close();}
});
test('an active session broadcasts expiration and closes sockets',async()=>{
  const f=await fixture({sessionMs:100});try{const s=await f.create();const d=f.connect({id:s.id,role:'display',token:s.token});const connected=event(d,'connect');d.connect();await connected;assert.match(await event<string>(d,'ended'),/expired/);}finally{await f.close();}
});
test('authenticated reconnect replaces a transport that has not timed out yet',async()=>{
  const f=await fixture();try{
    const s=await f.create(),resume=token();const first=f.connect({id:s.id,role:'sensor',token:resume,invite:s.invite});let connected=event(first,'connect');first.connect();await connected;
    const disconnected=event(first,'disconnect');const replacement=f.connect({id:s.id,role:'sensor',token:resume});connected=event(replacement,'connect');replacement.connect();await connected;await disconnected;assert.equal(replacement.connected,true);assert.equal(first.connected,false);
  }finally{await f.close();}
});

test('transport interruption reconnects with the same credential and only relays new samples',async()=>{
  const f=await fixture();try{
    const s=await f.create();const d=f.connect({id:s.id,role:'display',token:s.token});let ready=event(d,'connect');d.connect();await ready;
    const p=f.connect({id:s.id,role:'sensor',token:token(),invite:s.invite});p.io.reconnection(true);p.io.reconnectionDelay(50);p.io.reconnectionDelayMax(100);ready=event(p,'connect');p.connect();await ready;
    const first=event<Sample>(d,'sample');p.volatile.emit('sample',sample);await first;
    let count=0;d.on('sample',()=>count++);const resumed=event(p,'connect'),lost=event(p,'disconnect');p.io.engine.close();await lost;assert.equal(sendLiveSample(p,{...sample,seq:2}),false);assert.equal(p.sendBuffer.length,0);await resumed;
    await new Promise(r=>setTimeout(r,80));assert.equal(count,0);
    const received=event<Sample>(d,'sample');assert.equal(sendLiveSample(p,{...sample,seq:3}),true);assert.equal((await received).seq,3);
  }finally{await f.close();}
});
test('rapid suspension status is delivered immediately after streaming',async()=>{
  const f=await fixture();try{
    const s=await f.create();const d=f.connect({id:s.id,role:'display',token:s.token});let ready=event(d,'connect');d.connect();await ready;
    const p=f.connect({id:s.id,role:'sensor',token:token(),invite:s.invite});ready=event(p,'connect');p.connect();await ready;
    const states:string[]=[];d.on('sensor-state',state=>states.push(state));p.emit('sensor-state','streaming');p.emit('sensor-state','hidden');
    await new Promise(r=>setTimeout(r,100));assert.deepEqual(states,['streaming','hidden']);
  }finally{await f.close();}
});
test('a restarted relay rejects old credentials and accepts a fresh session',async()=>{
  const old=await fixture();const s=await old.create();await old.close();
  const f=await fixture();try{const stale=f.connect({id:s.id,role:'display',token:s.token});const rejected=event<Error>(stale,'connect_error');stale.connect();assert.match((await rejected).message,/expired or not found/);
    const fresh=await f.create();const d=f.connect({id:fresh.id,role:'display',token:fresh.token});const ready=event(d,'connect');d.connect();await ready;assert(d.connected);
  }finally{await f.close();}
});
test('security headers, malformed vectors and event flood protection',async()=>{
  const f=await fixture();try{
    const health=await fetch(`${f.url}/api/health`);assert.match(health.headers.get('content-security-policy')??'',/frame-ancestors 'none'/);assert.equal(health.headers.get('referrer-policy'),'no-referrer');
    const s=await f.create();const p=f.connect({id:s.id,role:'sensor',token:token(),invite:s.invite});const ready=event(p,'connect');p.connect();await ready;
    const ended=event<string>(p,'ended');for(let i=0;i<110;i++)p.emit('sample',{...sample,acceleration:{x:null,y:Infinity,z:1e10},seq:i});assert.match(await ended,/Too many requests/);
  }finally{await f.close();}
});

test('native origin can create isolated sessions without weakening browser origin checks',async()=>{
 const f=await fixture();try{
  const response=await fetch(`${f.url}/api/desktop/sessions`,{method:'POST',headers:{Origin:'http://tauri.localhost'}});assert.equal(response.status,201);assert.equal(response.headers.get('access-control-allow-origin'),'http://tauri.localhost');const native=await response.json() as Session;
  const browser=await f.create();assert.notEqual(native.id,browser.id);
  const bad=await fetch(`${f.url}/api/desktop/sessions`,{method:'POST',headers:{Origin:'https://evil.example'}});assert.equal(bad.status,403);
  const d=f.connect({id:native.id,role:'display',token:browser.token});const rejection=event<Error>(d,'connect_error');d.connect();assert.match((await rejection).message,/Invalid display/);
 }finally{await f.close();}
});
