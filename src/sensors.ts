import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { Sample, SensorState } from '../shared/protocol';
import { sendLiveSample } from './transmission';
type PermissionEvent = {requestPermission?:()=>Promise<string>};
const n=(value:number|null|undefined)=>Number.isFinite(value)?value!:0;
export function useSensors(socket:Socket|null,paired:boolean){
  const [state,setState]=useState<SensorState>('idle');
  const [message,setMessage]=useState('Your motion sensors stay off until you enable them.');
  const [sample,setSample]=useState<Sample|null>(null);
  const [enabled,setEnabled]=useState(false);
  const lastData=useRef(0);
  const stateRef=useRef<SensorState>('idle');
  const seq=useRef(0);
  const update=(next:SensorState)=>{stateRef.current=next;setState(next);if(socket?.connected)socket.emit('sensor-state',next);};
  async function enable(){
    if(!window.isSecureContext){setMessage('Motion sensors require HTTPS. Open the secure deployed URL on your phone.');update('unsupported');return;}
    if(!('DeviceMotionEvent' in window)){setMessage('This browser does not expose motion sensors. Try Safari on iPhone or Chrome on Android.');update('unsupported');return;}
    try{
      // Start both permission requests in the click handler, before any await (iOS gesture requirement).
      const motion=DeviceMotionEvent as unknown as PermissionEvent;
      const orientation=window.DeviceOrientationEvent as unknown as PermissionEvent|undefined;
      const motionPermission=motion.requestPermission?.()??Promise.resolve('granted');
      const orientationPermission=orientation?.requestPermission?.().catch(()=> 'denied')??Promise.resolve('granted');
      const [m,o]=await Promise.all([motionPermission,orientationPermission]);
      if(m!=='granted'){update('denied');setMessage('Motion access was denied. Allow Motion & Orientation access in your browser settings, then reload.');return;}
      setEnabled(true);lastData.current=performance.now();update('idle');setMessage(o==='granted'?'Waiting for the first sensor reading…':'Orientation unavailable. Acceleration cues still work.');
    }catch{update('denied');setMessage('Motion permission could not be requested. Open this page directly in Safari or Chrome and try again.');}
  }
  const stop=()=>{setEnabled(false);update('idle');setMessage('Sensors paused. Tap Enable sensors to resume.');};
  useEffect(()=>{
    if(!enabled||!paired||!socket){setSample(null);return;}
    lastData.current=performance.now();update(document.hidden?'hidden':'idle');
    let lastSent=0,lastUI=0;
    let orientation:Sample['orientation']={alpha:null,beta:null,gamma:null};
    const onOrientation=(e:DeviceOrientationEvent)=>{const finite=(v:number|null)=>typeof v==='number'&&Number.isFinite(v)?v:null;orientation={alpha:finite(e.alpha),beta:finite(e.beta),gamma:finite(e.gamma)};};
    const onMotion=(e:DeviceMotionEvent)=>{
      const now=performance.now();if(document.hidden||now-lastSent<40)return;
      const linear=e.acceleration;
      const hasLinear=linear!=null&&[linear.x,linear.y,linear.z].every(x=>typeof x==='number'&&Number.isFinite(x));
      const a=hasLinear?linear:e.accelerationIncludingGravity;
      if(!a||![a.x,a.y,a.z].every(x=>typeof x==='number'&&Number.isFinite(x)))return;
      const r=e.rotationRate;
      const data:Sample={acceleration:{x:n(a.x),y:n(a.y),z:n(a.z)},gravityIncluded:!hasLinear,rotation:{x:n(r?.beta),y:n(r?.gamma),z:n(r?.alpha)},orientation,screenAngle:screen.orientation?.angle??(window as unknown as {orientation?:number}).orientation??0,timestamp:Date.now(),seq:seq.current++};
      lastSent=now;lastData.current=now;
      sendLiveSample(socket,data);
      if(stateRef.current!=='streaming')update('streaming');
      if(now-lastUI>200){setSample(data);lastUI=now;}
    };
    const onVisibility=()=>{if(document.hidden){update('hidden');setMessage('Keep this page visible to transmit motion.');}else{lastData.current=performance.now();setEnabled(false);setSample(null);update('idle');setMessage('Page restored. Enable sensors again, then recalibrate and Resume on your display.');}};
    const leaving=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};const hide=()=>{update('hidden');setSample(null);};window.addEventListener('beforeunload',leaving);window.addEventListener('pagehide',hide);
    window.addEventListener('devicemotion',onMotion);window.addEventListener('deviceorientation',onOrientation);document.addEventListener('visibilitychange',onVisibility);
    const watch=setInterval(()=>{if(!document.hidden&&performance.now()-lastData.current>4000){update('unsupported');setMessage('No motion readings received. Check browser sensor access and keep this page open.');}},2000);
    return()=>{window.removeEventListener('beforeunload',leaving);window.removeEventListener('pagehide',hide);window.removeEventListener('devicemotion',onMotion);window.removeEventListener('deviceorientation',onOrientation);document.removeEventListener('visibilitychange',onVisibility);clearInterval(watch);};
  },[enabled,paired,socket]);
  useEffect(()=>{if(!enabled||!paired||!('wakeLock' in navigator))return;let lock:WakeLockSentinel|undefined;let disposed=false,pending=false;
    const request=async()=>{if(pending||(lock&&!lock.released))return;pending=true;try{if(!document.hidden){const acquired=await navigator.wakeLock.request('screen');if(disposed)await acquired.release();else lock=acquired;}}catch{/* Wake lock is optional. */}finally{pending=false;}};
    void request();document.addEventListener('visibilitychange',request);
    return()=>{disposed=true;document.removeEventListener('visibilitychange',request);void lock?.release();};
  },[enabled,paired]);
  return {state,message,sample,enabled,enable,stop};
}

