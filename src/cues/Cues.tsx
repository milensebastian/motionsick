import { useEffect, useRef, type RefObject } from 'react';
import type { Cue } from '../motion';
import type { Settings } from '../preferences';
import { approach, CueEngine } from './engine';
import { ContrastTransition, cueColor, minimumOpacity, surfaceAt } from './contrast';
import { readTextRegions, textVisibility, type TextRegion } from './text';

export default function Cues({cue,settings,active,preview=false,textRoot,unknownBackground=false}:{cue:Cue;settings:Settings;active:boolean;preview?:boolean;textRoot?:RefObject<HTMLDivElement|null>;unknownBackground?:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const current=useRef({cue,settings,active});current.current={cue,settings,active};
  useEffect(()=>{
    const el=canvas.current;if(!el)return;
    const ctx=el.getContext('2d');if(!ctx)return;
    const engine=new CueEngine();let frame=0,last=0,width=0,height=0,lastContrast=0;
    const colors:ReturnType<typeof cueColor>[]=[],transitions:ContrastTransition[]=[],minimums:number[]=[];
    let lastMode='',bounds=el.getBoundingClientRect(),horizon=0,roll=0,regions:TextRegion[]=[],dirty=true,lastText=0;
    let visible=true,disposed=false;
    const invalidate=()=>{dirty=true;lastContrast=0;};
    const resize=()=>{const rect=el.getBoundingClientRect();width=rect.width;height=rect.height;const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(4_000_000/Math.max(1,width*height)));el.width=Math.round(width*dpr);el.height=Math.round(height*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);invalidate();};
    const observer=new ResizeObserver(resize);observer.observe(el);resize();
    const root=textRoot?.current;
    const mutations=new MutationObserver(invalidate);
    if(root){observer.observe(root);mutations.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class','style']});}
    document.fonts?.addEventListener('loadingdone',invalidate);
    const resume=()=>{cancelAnimationFrame(frame);last=0;if(!disposed&&visible&&!document.hidden)frame=requestAnimationFrame(draw);else ctx.clearRect(0,0,width,height);};
    const intersection=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;resume();});intersection.observe(el);
    document.addEventListener('visibilitychange',resume);
    const scroll=()=>{lastContrast=0;};
    window.addEventListener('scroll',scroll,true);
    function draw(now:number){
      const {cue,settings:s,active}=current.current;
      const dt=last?now-last:16.67;last=now;
      ctx!.clearRect(0,0,width,height);
      if(document.hidden||!visible){last=0;return;}
      if(root&&s.avoidText&&dirty&&(!lastText||now-lastText>150)){regions=readTextRegions(root);dirty=false;lastText=now;}
      const dots=engine.frame(cue,s,width,height,dt,active);
      const refresh=now-lastContrast>200||lastMode!==`${s.contrast}:${s.color}`;
      if(refresh){bounds=el!.getBoundingClientRect();lastContrast=now;lastMode=`${s.contrast}:${s.color}`;}
      dots.forEach((dot,i)=>{
        if(dot.opacity<.002)return;
        if(refresh||!colors[i]){const background=s.contrast==='auto'&&!unknownBackground?surfaceAt(bounds.left+dot.x,bounds.top+dot.y):null;colors[i]=cueColor(s,background);minimums[i]=background?minimumOpacity(colors[i].color,background):0;}
        const color=colors[i];
        transitions[i]??=new ContrastTransition(color.color);
        const transition=transitions[i].step(color.color,dt);
        const mask=root&&s.avoidText?(dirty?0:textVisibility(dot.x,dot.y,dot.radius*(s.style==='dashes'?1.5:1)+2,regions)):1;
        const alpha=s.contrast==='auto'&&s.intensity>0?dot.opacity*Math.max(s.intensity/100,minimums[i])/(s.intensity/100):dot.opacity;
        ctx!.globalAlpha=alpha*mask*transition.alpha;ctx!.fillStyle=transition.color;ctx!.strokeStyle=transition.color;ctx!.lineWidth=1.5;
        ctx!.beginPath();
        if(s.style==='dashes'){ctx!.roundRect(dot.x-dot.radius*1.5,dot.y-1.5,dot.radius*3,3,1.5);}
        else ctx!.arc(dot.x,dot.y,dot.radius,0,Math.PI*2);
        if(color.fallback){ctx!.save();ctx!.strokeStyle='#101622';ctx!.lineWidth=3;ctx!.stroke();ctx!.restore();}
        if(s.style==='rings')ctx!.stroke();else ctx!.fill();
      });
      horizon=approach(horizon,active&&s.horizon&&s.mode!=='minimal'?s.intensity/400:0,Math.min(dt,50),240);
      roll=approach(roll,cue.roll,Math.min(dt,50),s.smoothing);
      // The optional horizon is suppressed in text-aware reading mode as it spans multiple regions.
      if(horizon>.001&&!(root&&s.avoidText)){ctx!.save();ctx!.globalAlpha=horizon;ctx!.translate(width/2,height/2);ctx!.rotate(roll*Math.PI/180);ctx!.strokeStyle=colors[0]?.color??'#ffffff';ctx!.lineWidth=1;ctx!.beginPath();ctx!.moveTo(-width/2,0);ctx!.lineTo(-width/2+22,0);ctx!.moveTo(width/2-22,0);ctx!.lineTo(width/2,0);ctx!.stroke();ctx!.restore();}
      ctx!.globalAlpha=1;
      if(active)frame=requestAnimationFrame(draw);
    }
    frame=requestAnimationFrame(draw);
    return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();mutations.disconnect();intersection.disconnect();document.fonts?.removeEventListener('loadingdone',invalidate);document.removeEventListener('visibilitychange',resume);window.removeEventListener('scroll',scroll,true);engine.stop();ctx.clearRect(0,0,width,height);};
  },[active,textRoot,unknownBackground]);
  return <canvas ref={canvas} className={`flow-canvas ${preview?'flow-preview':'flow-screen'}`} aria-hidden="true"/>;
}
