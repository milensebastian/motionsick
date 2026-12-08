import {io,type Socket} from 'socket.io-client';
import {DesktopMotion,relayOrigin,sessionSchema} from '../../../src/desktop/model';
import type {Session,SensorState} from '../../../shared/protocol';
export type Saved={origin:string;session:Session};
/** One owner per extension background lifetime. Tabs never create sessions. */
export class ExtensionSession {
 engine=new DesktopMotion();socket:Socket|null=null;pairing:string|null=null;saved:Saved|null=null;
 private generation=0;private pending:Promise<void>|null=null;
 constructor(private save:(value:Saved|null)=>Promise<void>=async()=>{}){}
 pair(value:string){
  if(this.pending)return this.pending;
  this.pending=this.create(value).finally(()=>{this.pending=null;});return this.pending;
 }
 private async create(value:string){
  const origin=relayOrigin(value);this.disconnect();const generation=this.generation;
  // A free hosted relay can take about a minute to wake after inactivity.
  let response:Response;
  try{response=await fetch(`${origin}/api/extension/sessions`,{method:'POST',signal:AbortSignal.timeout(90000)});}
  catch{throw new Error('The relay did not respond. Open its HTTPS address, wait for it to wake, then generate a new QR. Check your internet connection if it still fails.');}
  if(!response.ok)throw new Error(response.status===404?'Update the relay to support extensions.':'Pairing failed. Check relay address and permissions.');
  const session=sessionSchema.parse(await response.json());if(generation!==this.generation)return;
  this.saved={origin,session};await this.save(this.saved);if(generation!==this.generation)return;
  this.pairing=`${origin}/phone?session=${session.id}#key=${session.invite}`;this.connect(this.saved);
 }
 restore(saved:Saved){
  try{const origin=relayOrigin(saved.origin),session=sessionSchema.parse(saved.session);if(session.expiresAt<=Date.now())return;this.saved={origin,session};this.connect(this.saved);}catch{this.engine.message='Previous session unavailable. Generate a new QR.';}
 }
 private connect({origin,session}:Saved){
  this.socket?.disconnect();this.engine.expiresAt=session.expiresAt;
  const s=io(origin,{auth:{id:session.id,token:session.token,role:'display'},transports:['websocket'],reconnectionDelay:1000,reconnectionDelayMax:5000,timeout:10000});this.socket=s;
  s.on('connect',()=>this.engine.connection(true));
  s.on('disconnect',()=>this.engine.connection(false));
  s.io.on('reconnect_attempt',()=>{this.engine.reconnecting=true;});
  s.on('connect_error',(e:Error)=>{this.engine.connection(false);this.engine.expired=/expired|not found|Invalid/i.test(e.message);this.engine.reconnecting=!this.engine.expired;this.engine.message=this.engine.expired?'Session unavailable. Generate a fresh QR.':'Network interrupted. Retrying; keep the relay running.';if(this.engine.expired){s.disconnect();void this.save(null);}});
  s.on('presence',(p:unknown)=>{if(!p||typeof p!=='object')return;const v=p as Record<string,unknown>;if(typeof v.sensor==='boolean'){this.engine.presence(v.sensor);if(v.sensor)this.pairing=null;}});
  s.on('sensor-state',(state:SensorState)=>{if(['streaming','idle','hidden','denied','unsupported'].includes(state))this.engine.sensorStatus(state);});
  s.on('sample',(raw:unknown)=>this.engine.sample(raw,performance.now()));
  s.on('ended',(reason:unknown)=>{this.disconnect();this.engine.expired=String(reason).toLowerCase().includes('expired');this.engine.message='Session ended. Generate a fresh QR.';});
 }
 tick(){this.engine.tick(performance.now(),Date.now());}
 calibrate(){if(this.engine.calibrate(performance.now()))this.socket?.emit('calibrate');}
 disconnect(){this.generation++;if(this.socket?.connected)this.socket.emit('end');this.socket?.removeAllListeners();this.socket?.disconnect();this.socket=null;this.pairing=null;this.saved=null;this.engine.shutdown();void this.save(null);}
}
