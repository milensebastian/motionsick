import { z } from 'zod';
import { sampleSchema } from '../../shared/protocol';
import { MotionFilter, zero, type Cue } from '../motion';
import { defaults, settingsSchema, type Settings } from '../preferences';
import { linkStatus } from '../../shared/link';
import type { SensorState } from '../../shared/protocol';
export const relayOrigin=(value:string)=>{const u=new URL(value);if(u.username||u.password||u.search||u.hash||u.pathname!=='/')throw new Error('Enter only the relay origin, without a path or credentials.');if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw new Error('Use a public HTTPS relay; HTTP is permitted only for local development.');return u.origin;};
export const sessionSchema=z.object({id:z.string().regex(/^[\w-]{16}$/),token:z.string().regex(/^[\w-]{43}$/),invite:z.string().regex(/^[\w-]{43}$/),expiresAt:z.number().finite(),inviteExpiresAt:z.number().finite()});
export const actionSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('pair'),origin:z.string().max(2048)}),z.object({type:z.literal('settings'),settings:settingsSchema}),
 ...(['start','pause','stop','calibrate','disconnect','invalidate','sync'] as const).map(type=>z.object({type:z.literal(type)})),
]);
export type Action=z.infer<typeof actionSchema>;
/** Recover missed native lifecycle events without replaying Start or accepting old ticks. */
export function synchronizeEpoch(engine:DesktopMotion,current:number,incoming:number){
 if(Number.isSafeInteger(incoming)&&incoming>current){engine.invalidate('Desktop ready. Connect a phone, calibrate and start.');return incoming;}
 return current;
}
export class DesktopMotion {
 sensorState:SensorState='idle';expired=false;reconnecting=false;interrupted=false;
 get link(){return linkStatus({connected:this.connected,phone:this.sensor,sensorState:this.sensorState,fresh:this.lastSample>0,ready:this.ready,expired:this.expired,reconnecting:this.reconnecting,interrupted:this.interrupted});}
 sensorStatus(state:SensorState){this.sensorState=state;if(state!=='streaming')this.invalidate(state==='hidden'?'Phone page suspended. Return to it, enable sensors, then recalibrate and Resume.':'Sensors inactive. Enable sensors on the phone, recalibrate and Resume.');}
 filter=new MotionFilter();settings:Settings={...defaults};cue:Cue={...zero};connected=false;sensor=false;active=false;calibrating=false;lastSample=0;lastSeq=-1;expiresAt=0;message='Connect a phone to begin.';status='stopped';calStarted=0;
 get ready(){return this.connected&&this.sensor&&this.filter.calibrated&&this.lastSample>0;}
 invalidate(message='Calibrate and start again.'){this.active=false;this.status='paused';this.filter.reset();this.calibrating=false;this.lastSample=0;this.cue={...zero};this.message=message;}
 connection(connected:boolean){this.connected=connected;this.sensor=false;this.sensorState="idle";this.interrupted=!connected;if(connected){this.expired=false;this.reconnecting=false;}this.lastSeq=-1;this.invalidate(connected?'Enable phone sensors, then calibrate.':'Relay disconnected. Reconnecting automatically; calibrate and start again.');}
 presence(sensor:boolean){if(sensor!==this.sensor)this.lastSeq=-1;if(!sensor&&this.sensor)this.invalidate('Phone disconnected. Reconnect, calibrate and start again.');this.sensor=sensor;}
 sample(raw:unknown,now:number){const parsed=sampleSchema.safeParse(raw);if(!parsed.success||!this.connected||!this.sensor||parsed.data.seq<=this.lastSeq)return false;this.lastSeq=parsed.data.seq;this.sensorState="streaming";this.lastSample=now;const was=this.filter.calibrated;this.cue=this.filter.process(parsed.data,this.settings,now);if(was&&!this.filter.calibrated)this.invalidate('Phone orientation or sensor source changed. Recalibrate.');if(this.calibrating&&this.filter.calibrated){this.calibrating=false;this.message='Calibrated. Start when ready.';}return true;}
 tick(now:number,wall:number){if(this.expiresAt&&wall>=this.expiresAt){this.connected=false;this.sensor=false;this.expiresAt=0;this.expired=true;this.invalidate('Session expired. Generate a fresh QR code.');return;}if(this.lastSample&&now-this.lastSample>1500)this.invalidate('Phone readings stopped. Keep its page visible, recalibrate and start again.');if(this.calibrating&&now-this.calStarted>6000)this.invalidate('Calibration timed out. Enable phone sensors and try again.');}
 calibrate(now:number){if(!this.connected||!this.sensor||!this.lastSample)return false;this.active=false;this.status='stopped';this.filter.calibrate();this.calibrating=true;this.calStarted=now;this.message='Hold the phone still for 40 readings.';return true;}
 start(){if(!this.ready)return false;this.active=true;this.status='running';this.message='';return true;}
 pause(){this.active=false;this.status='paused';}
 stop(){this.active=false;this.status='stopped';this.cue={...zero};this.message='Stopped.';}
 shutdown(){this.expired=false;this.reconnecting=false;this.interrupted=false;this.sensorState="idle";this.connected=false;this.sensor=false;this.expiresAt=0;this.invalidate('Disconnected.');this.status='stopped';}
}
export type Snapshot={link?:string;epoch:number;active:boolean;cue:Cue;settings:Settings;status:string;ready:boolean;connected:boolean;sensor:boolean;progress:number;message:string;latency:number|null;expiresAt:number};
export const initial:Snapshot={epoch:0,active:false,cue:{...zero},settings:{...defaults},status:'stopped',ready:false,connected:false,sensor:false,progress:0,message:'Connecting to desktop controller…',latency:null,expiresAt:0};



