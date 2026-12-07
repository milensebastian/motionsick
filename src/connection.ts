import { io, type Socket } from 'socket.io-client';
import { useEffect, useState } from 'react';
import type { Credentials, Presence, SensorState } from '../shared/protocol';
export function useConnection(credentials:Credentials|null){
  const [socket,setSocket]=useState<Socket|null>(null);
  const [connected,setConnected]=useState(false);
  const [presence,setPresence]=useState<Presence|null>(null);
  const [error,setError]=useState('');
  const [latency,setLatency]=useState<number|null>(null);
  const [expired,setExpired]=useState(false),[reconnecting,setReconnecting]=useState(false),[interrupted,setInterrupted]=useState(false);
  const [sensorState,setSensorState]=useState<SensorState>('idle');
  useEffect(()=>{
    setExpired(false);setReconnecting(false);setInterrupted(false);setPresence(null);setError('');setConnected(false);setLatency(null);setSensorState('idle');
    if(!credentials){setSocket(null);return;}
    let disposed=false;
    const s=io({auth:credentials,reconnection:true,reconnectionDelay:1000,reconnectionDelayMax:5000,timeout:10000});setSocket(s);
    s.on('connect',()=>{setConnected(true);setExpired(false);setReconnecting(false);setInterrupted(false);setSensorState('idle');setError('');});
    s.on('disconnect',(reason:string)=>{setConnected(false);setInterrupted(true);setSensorState('idle');setPresence(null);setLatency(null);if(reason==='io server disconnect')setError('This connection has closed. It may have been replaced by another tab; reconnect from the laptop if needed.');});
    s.io.on('reconnect_attempt',()=>setReconnecting(true));
    s.on('connect_error',(e:Error)=>{setExpired(/expired|not found/i.test(e.message));setReconnecting(!/expired|not found|Invalid/i.test(e.message));setError(/xhr|websocket|timeout|transport/i.test(e.message)?'Cannot reach the relay. Keep the server and HTTPS tunnel running. Open the same public HTTPS address on the laptop and scan a fresh QR code. Retrying automatically…':e.message);});
    s.on('presence',setPresence);s.on('sensor-state',setSensorState);s.on('sample',()=>setSensorState('streaming'));
    s.on('ended',(reason:string)=>{setExpired(/expired/i.test(reason));setReconnecting(false);setError(reason);setPresence(null);setConnected(false);s.disconnect();});
    const ping=setInterval(()=>{if(s.connected){const start=performance.now();s.timeout(3000).emit('ping-check',(err:Error|null)=>{if(!disposed&&s.connected)setLatency(err?null:Math.round(performance.now()-start));});}},2000);
    return()=>{disposed=true;clearInterval(ping);s.removeAllListeners();s.disconnect();};
  },[credentials]);
  return {socket,connected,presence,error,latency,sensorState,expired,reconnecting,interrupted};
}
export function randomToken(){const b=new Uint8Array(32);crypto.getRandomValues(b);return btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');}
export function readStored<T>(key:string,fallback:T):T{try{return JSON.parse(sessionStorage.getItem(key)??'null')??fallback;}catch{return fallback;}}
export function store(key:string,value:unknown){try{if(value===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,JSON.stringify(value));}catch{/* Private browsing can disable storage. */}}


