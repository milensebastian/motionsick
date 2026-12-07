import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { io, type Socket } from 'socket.io-client';
import { DesktopMotion, synchronizeEpoch, actionSchema, relayOrigin, sessionSchema, type Snapshot } from './model';
import { parsePreferences } from '../preferences';

/** Dedicated background webview. No dashboard lifecycle or document.visibility dependency. */
export async function runController(){
 const engine=new DesktopMotion();let socket:Socket|null=null,epoch=0,pairing:string|null=null,latency:number|null=null,generation=0,publishing=false,dirty=false,closed=false,lastTick=performance.now();
 try{engine.settings=parsePreferences(JSON.parse(localStorage.getItem('cz-desktop-settings')??'{}'));}catch{}
 const boot=await invoke<{epoch:number}>('desktop_bootstrap');epoch=boot.epoch;
 const publish=async()=>{dirty=true;if(publishing||closed)return;publishing=true;try{while(dirty&&!closed){dirty=false;const snapshot:Snapshot={link:engine.link,epoch,active:engine.active,cue:engine.cue,settings:engine.settings,status:engine.status,ready:engine.ready,connected:engine.connected,sensor:engine.sensor,progress:engine.filter.progress,message:engine.message,latency,expiresAt:engine.expiresAt};await invoke('desktop_publish',{snapshot,pairing});}}catch(error){engine.stop();console.error(error);void invoke("controller_error",{stage:"state publication"});}finally{publishing=false;}};
 const disconnect=()=>{generation++;if(socket?.connected)socket.emit('end');socket?.removeAllListeners();socket?.disconnect();socket=null;pairing=null;latency=null;engine.shutdown();};
 const unlisten=await listen<{epoch:number;action:unknown}>('desktop-action',async e=>{
  if(e.payload.epoch<epoch)return;epoch=e.payload.epoch;const action=actionSchema.safeParse(e.payload.action);if(!action.success)return;
  const a=action.data;
  if(a.type==='pair'){
   disconnect();const id=generation;
   try{
    const origin=relayOrigin(a.origin);engine.message='Creating a secure session…';void publish();
    const response=await fetch(`${origin}/api/desktop/sessions`,{method:'POST',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error(response.status===404?'Relay needs the desktop-compatible update.':'Could not create a session. Check the relay URL and retry.');
    const session=sessionSchema.parse(await response.json());if(id!==generation)return;
    engine.expiresAt=session.expiresAt;pairing=`${origin}/phone?session=${session.id}#key=${session.invite}`;
    const s=io(origin,{auth:{id:session.id,token:session.token,role:'display'},transports:['websocket'],reconnection:true,reconnectionDelay:1000,reconnectionDelayMax:5000,timeout:10000});socket=s;
    s.on('connect',()=>{engine.connection(true);void publish();});
    s.io.on('reconnect_attempt',()=>{engine.reconnecting=true;void publish();});
    s.on('disconnect',()=>{engine.connection(false);latency=null;void publish();});
    s.on('connect_error',(error:Error)=>{engine.connection(false);engine.expired=/expired|not found|Invalid/.test(error.message);engine.reconnecting=!engine.expired;engine.message=/expired|not found|Invalid/.test(error.message)?'Session unavailable. Generate a fresh QR code.':'Cannot reach relay. Check HTTPS address and network; retrying automatically.';void publish();});
    s.on('presence',(p:unknown)=>{if(!p||typeof p!=='object')return;const v=p as Record<string,unknown>;if(typeof v.sensor==='boolean'&&typeof v.expiresAt==='number'&&Number.isFinite(v.expiresAt)){engine.presence(v.sensor);engine.expiresAt=v.expiresAt;if(v.sensor)pairing=null;void publish();}});
    s.on('sample',(raw:unknown)=>{engine.sample(raw,performance.now());void publish();});
    s.on('sensor-state',(state:unknown)=>{if(['idle','hidden','denied','unsupported'].includes(String(state))){engine.sensorStatus(state as 'idle'|'hidden'|'denied'|'unsupported');void publish();}});
    s.on('ended',(reason:unknown)=>{disconnect();engine.expired=/expired/i.test(String(reason));engine.message='Session ended or expired. Generate a fresh QR code.';void publish();});
    // Invitations are display-only QR data, never included in overlay or HUD messages.
   }catch(error){if(id===generation){engine.invalidate(error instanceof Error&&error.message.length<200?error.message:'Pairing failed. Check the relay address.');}}
  }else if(a.type==='settings'){engine.settings=a.settings;try{localStorage.setItem('cz-desktop-settings',JSON.stringify(a.settings));}catch{}}
  else if(a.type==='start'){engine.tick(performance.now(),Date.now());if(!engine.start())engine.message='Receive fresh readings and calibrate before starting.';}
  else if(a.type==='pause')engine.pause();
  else if(a.type==='stop')engine.stop();
  else if(a.type==='calibrate'){if(engine.calibrate(performance.now())&&socket?.connected)socket.emit('calibrate');}
  else if(a.type==='disconnect')disconnect();
  else if(a.type==='invalidate')engine.invalidate('Display, sleep/wake or controller interruption. Calibrate and start again.');
  void publish();
 });
 const tick=await listen<number>('desktop-tick',e=>{epoch=synchronizeEpoch(engine,epoch,e.payload);const now=performance.now();if(now-lastTick>2500)engine.invalidate('System resumed. Calibrate and start again.');lastTick=now;engine.tick(now,Date.now());void publish();});
 const ping=setInterval(()=>{const s=socket;if(!s?.connected)return;const start=performance.now();s.timeout(3000).emit('ping-check',(err:unknown)=>{if(socket!==s||closed)return;latency=err?null:Math.round(performance.now()-start);void publish();});},2000);
 const cleanup=()=>{closed=true;disconnect();unlisten();tick();clearInterval(ping);};window.addEventListener('beforeunload',cleanup,{once:true});void publish();
}




