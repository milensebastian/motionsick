import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CueEngine, edgeFade, wrap } from '../src/cues/engine.ts';
import { contrastingColor, cueColor } from '../src/cues/contrast.ts';
import { defaults, parsePreferences } from '../src/preferences.ts';
import { MotionFilter } from '../src/motion.ts';
import type { Sample } from '../shared/protocol.ts';
const moving={x:.6,y:.3,roll:0};
test('dots leave their strip invisibly before replacement enters from the other edge',()=>{
 const engine=new CueEngine();let previous=engine.frame({x:1,y:0,roll:0},defaults,1200,800,16,true);let outside=0,recycled=0;
 for(let i=0;i<600;i++){
  const dots=engine.frame({x:1,y:0,roll:0},defaults,1200,800,16,true);
  dots.slice(0,20).forEach((dot,j)=>{if(dot.x<0||dot.x>72){outside++;assert.equal(dot.opacity,0);}if(dot.x<previous[j].x-30){recycled++;assert.equal(dot.opacity,0);assert.equal(previous[j].opacity,0);}});
  previous=dots;
 }
 assert(outside>0);assert(recycled>0);
});
test('dots travel continuously, stay peripheral, and wrap only through a faded edge',()=>{
  const engine=new CueEngine();let previous=engine.frame(moving,defaults,1200,800,16,true),wraps=0;
  for(let frame=0;frame<1000;frame++){
    const dots=engine.frame(moving,defaults,1200,800,16,true);
    dots.slice(0,40).forEach((dot,i)=>{if(dot.opacity>.001){assert(dot.x<=72||dot.x>=1128);assert(dot.y>=0&&dot.y<=800);}if(Math.abs(dot.x-previous[i].x)>30){wraps++;assert(dot.opacity<.02);assert(previous[i].opacity<.02);}});
    previous=dots;
  }
  assert(wraps>0);assert.equal(edgeFade(0,72,16),0);assert.equal(edgeFade(72,72,16),0);assert.equal(wrap(-1,72),71);
});
test('stationary reference does not invent movement',()=>{const e=new CueEngine();const first=e.frame({x:0,y:0,roll:0},defaults,1000,700,16,true);for(let i=0;i<100;i++)e.frame({x:0,y:0,roll:0},defaults,1000,700,16,true);const last=e.frame({x:0,y:0,roll:0},defaults,1000,700,16,true);assert.deepEqual(first.map(p=>[p.x,p.y]),last.map(p=>[p.x,p.y]));});
test('stop immediately empties the renderer and restart fades in',()=>{const e=new CueEngine();for(let i=0;i<50;i++)e.frame(moving,defaults,1000,700,16,true);assert.deepEqual(e.frame(moving,defaults,1000,700,16,false),[]);const dots=e.frame(moving,defaults,1000,700,16,true);assert(dots.every(p=>p.opacity<.04));});
test('mode switching preserves positions and transitions visibility without teleporting',()=>{const e=new CueEngine();for(let i=0;i<100;i++)e.frame({x:0,y:0,roll:0},defaults,1000,700,16,true);const before=e.frame({x:0,y:0,roll:0},defaults,1000,700,16,true);const after=e.frame({x:0,y:0,roll:0},{...defaults,mode:'immersive',position:'all'},1000,700,16,true);assert.deepEqual(before.map(p=>[p.x,p.y]),after.map(p=>[p.x,p.y]));assert(after.every((p,i)=>Math.abs(p.opacity-before[i].opacity)<.04));});
test('frame gaps and direction reversals stay bounded',()=>{const e=new CueEngine();for(let i=0;i<60;i++)e.frame(moving,defaults,1000,700,16,true);const before=e.frame(moving,defaults,1000,700,16,true);const after=e.frame({x:-1,y:-1,roll:0},defaults,1000,700,5000,true);assert(Math.abs(after[0].x-before[0].x)<4);});
test('contrast chooses stronger black or white and has an honest unknown-surface fallback',()=>{assert.equal(contrastingColor([255,255,255]),'#000000');assert.equal(contrastingColor([10,18,30]),'#ffffff');assert.equal(contrastingColor([128,128,128]),'#000000');assert.equal(contrastingColor([90,90,90]),'#ffffff');assert.deepEqual(cueColor(defaults,null),{color:'#ffffff',fallback:true});assert.equal(cueColor({...defaults,contrast:'custom',color:'#123456'},null).color,'#123456');assert.equal(cueColor({...defaults,contrast:'black'},null).fallback,false);});
test('preferences validate corrupt storage without losing valid values',()=>{const s=parsePreferences({size:999,sensitivity:75,contrast:'invalid',color:'red',speed:NaN,horizon:true});assert.equal(s.size,defaults.size);assert.equal(s.sensitivity,75);assert.equal(s.contrast,'auto');assert.equal(s.color,defaults.color);assert.equal(s.speed,defaults.speed);assert.equal(s.horizon,true);});
test('higher smoothing reduces an abrupt sensor step',()=>{const base:Sample={acceleration:{x:0,y:0,z:0},gravityIncluded:false,rotation:{x:0,y:0,z:0},orientation:{alpha:0,beta:0,gamma:0},screenAngle:0,timestamp:0,seq:0};const fast=new MotionFilter(),slow=new MotionFilter();for(const f of [fast,slow]){f.calibrate();for(let i=0;i<40;i++)f.process(base,defaults,i*40);}const moved={...base,acceleration:{x:3,y:0,z:0}};assert(fast.process(moved,{...defaults,smoothing:40},1600).x>slow.process(moved,{...defaults,smoothing:400},1600).x);});

import { contrastRatio, relativeLuminance, minimumOpacity, ContrastTransition } from '../src/cues/contrast.ts';
import { textVisibility } from '../src/cues/text.ts';
test('text masks protect line bounds and dot radius with a continuous peripheral fade',()=>{
  const regions=[{left:40,top:100,right:300,bottom:125}];
  assert.equal(textVisibility(60,110,4,regions),0);
  assert.equal(textVisibility(35,110,4,regions),0);
  assert.equal(textVisibility(5,110,4,regions),1);
  const values=[10,15,20,25,30,35].map(x=>textVisibility(x,110,4,regions));
  assert(values.some(x=>x>0&&x<1));assert(values.every((v,i)=>i===0||v<=values[i-1]));
  assert.equal(textVisibility(60,110,4,[]),1);
});
test('automatic opacity meets 3:1 on light, dark, grey and alternating mixed surfaces',()=>{
  assert.equal(relativeLuminance([0,0,0]),0);assert.equal(relativeLuminance([255,255,255]),1);
  assert.equal(contrastRatio([0,0,0],[255,255,255]),21);
  for(const bg of [[255,255,255],[10,18,30],[128,128,128],[90,90,90],[230,210,180],[255,255,255],[20,20,20]] as [number,number,number][]){
    const color=contrastingColor(bg),alpha=minimumOpacity(color,bg),channel=color==='#000000'?0:255;
    assert(contrastRatio(bg.map(c=>c+(channel-c)*alpha) as [number,number,number],bg)>=3);
    assert(alpha>0&&alpha<=1);
  }
});
test('polarity transitions fade through zero, never interpolate through grey',()=>{
  const t=new ContrastTransition('#000000');let previous=t.alpha,swapped=false;
  for(let i=0;i<30;i++){const next=t.step('#ffffff',16);assert(Math.abs(next.alpha-previous)<=16/120+1e-9);if(!swapped&&next.color==='#ffffff'){assert.equal(next.alpha,0);swapped=true;}previous=next.alpha;}
  assert(swapped);assert.equal(t.alpha,1);
});
test('60 Hz and 120 Hz produce equal travel over equal time',()=>{
  const a=new CueEngine(),b=new CueEngine();let x:ReturnType<CueEngine['frame']>=[],y:typeof x=[];
  for(let i=0;i<120;i++)x=a.frame(moving,defaults,1000,700,1000/60,true);
  for(let i=0;i<240;i++)y=b.frame(moving,defaults,1000,700,1000/120,true);
  x.forEach((p,i)=>{assert(Math.abs(p.x-y[i].x)<1e-8);assert(Math.abs(p.y-y[i].y)<1e-8);});
});
test('invalid frame inputs fail closed and recover without poisoned state',()=>{
  const e=new CueEngine();assert.deepEqual(e.frame({...moving,x:NaN},defaults,1000,700,16,true),[]);
  assert(e.frame(moving,defaults,1000,700,16,true).every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
});

