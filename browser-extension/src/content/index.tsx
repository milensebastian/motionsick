import React from 'react';
import {createRoot,type Root} from 'react-dom/client';
import Cues from '../../../src/cues/Cues';
import {FrameLease} from '../shared/policy';
import {settingsSchema} from '../../../src/preferences';
import type {Cue} from '../../../src/motion';

const scope=globalThis as typeof globalThis&{__motionSickness?:boolean};
if(!scope.__motionSickness){scope.__motionSickness=true;install();}
function install(){
 const lease=new FrameLease();let awaitingStop=false;let host:HTMLElement|null=null,root:Root|null=null,watch:ReturnType<typeof setInterval>|undefined,port:chrome.runtime.Port|null=null;
 const stop=()=>{lease.stop();if(watch)clearInterval(watch);watch=undefined;root?.unmount();root=null;host?.remove();host=null;};
 const connect=()=>{try{port=chrome.runtime.connect({name:'motion-overlay'});port.onMessage.addListener(receive);port.onDisconnect.addListener(()=>{stop();port=null;try{if(chrome.runtime.id)setTimeout(connect,1000);}catch{}});}catch{stop();}};
 function receive(raw:unknown){
  if(!raw||typeof raw!=='object')return;const f=raw as {type:string;run:string;seq:number;sentAt:number;active:boolean;settings:unknown;cue:Cue};
  if(f.type!=='frame'||typeof f.run!=='string'||typeof f.active!=='boolean'||!lease.accept(f,Date.now()))return;
  if(!f.active){awaitingStop=false;stop();return;}if(awaitingStop||document.hidden){stop();return;}
  const settings=settingsSchema.safeParse(f.settings);
  if(!settings.success||!f.cue||![f.cue.x,f.cue.y,f.cue.roll].every(Number.isFinite)||Math.abs(f.cue.x)>1||Math.abs(f.cue.y)>1||Math.abs(f.cue.roll)>8){stop();return;}
  if(!host){
   host=document.createElement('div');host.setAttribute('data-motion-sickness','');host.setAttribute('aria-hidden','true');
   host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;overflow:hidden!important;background:transparent!important;contain:strict!important;';
   const shadow=host.attachShadow({mode:'closed'}),style=document.createElement('style');style.textContent=':host{pointer-events:none}canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;background:transparent}';shadow.append(style);const mount=document.createElement('div');shadow.append(mount);document.documentElement.append(host);root=createRoot(mount);
   watch=setInterval(()=>{if(!lease.live(Date.now())||!host?.isConnected)stop();},200);
  }
  root!.render(<Cues cue={f.cue} settings={{...settings.data,avoidText:false}} active/>);
 }
 const visibility=()=>{if(document.hidden)stop();};document.addEventListener('visibilitychange',visibility);
 const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){awaitingStop=true;stop();try{void chrome.runtime.sendMessage({type:'stop'});}catch{}}};window.addEventListener('keydown',key);
 window.addEventListener('pagehide',()=>{stop();},{capture:true});
 window.addEventListener('pageshow',()=>{if(!port)connect();});connect();
}

