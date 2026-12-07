import type { Cue } from '../motion';
import type { Settings } from '../preferences';

export const wrap=(value:number,length:number)=>((value%length)+length)%length;
export function smoothstep(value:number){const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);}
export function edgeFade(position:number,length:number,fade:number){return smoothstep(Math.min(position,length-position)/fade);}
export function approach(value:number,target:number,dt:number,tau:number){return value+(target-value)*(1-Math.exp(-dt/tau));}
type Particle={u:number;v:number;opacity:number;edge:number;index:number};
export type Dot={x:number;y:number;radius:number;opacity:number};
const fractions=(i:number)=>{let f=.5,value=0;while(i>0){value+=f*(i%2);i=Math.floor(i/2);f/=2;}return value;};

/** Rendering-only motion reference. No vehicle velocity is inferred or integrated. */
export class CueEngine {
  private particles:Particle[]=Array.from({length:80},(_,i)=>({edge:Math.floor(i/20),index:i%20,u:.2+fractions(i%20+1)*.6,v:fractions(i%20+1),opacity:0}));
  private vx=0;private vy=0;private radius=4;
  stop(){this.vx=0;this.vy=0;for(const p of this.particles)p.opacity=0;}
  frame(cue:Cue,s:Settings,width:number,height:number,elapsed:number,active:boolean):Dot[]{
    if(!active||width<=0||height<=0||![width,height,elapsed,cue.x,cue.y].every(Number.isFinite)){this.stop();return [];}
    // Cap gaps so switching tabs or a stalled frame never teleports a dot.
    const dt=Math.min(50,Math.max(0,elapsed));
    const targetX=cue.x*s.speed,targetY=cue.y*s.speed;
    // Exact integral of the exponential velocity response: independent of refresh rate.
    const decay=1-Math.exp(-dt/s.smoothing);
    const dx=(targetX*dt+(this.vx-targetX)*s.smoothing*decay)/1000;
    const dy=(targetY*dt+(this.vy-targetY)*s.smoothing*decay)/1000;
    this.vx=approach(this.vx,targetX,dt,s.smoothing);
    this.vy=approach(this.vy,targetY,dt,s.smoothing);
    this.radius=approach(this.radius,s.size/2*(s.mode==='immersive'?1.25:1),dt,200);
    const band=Math.min(72,width*.12,height*.16);
    const density=s.mode==='minimal'?.65:s.mode==='immersive'?1.4:1;
    return this.particles.map(p=>{
      const side=p.edge<2,length=side?height:width;
      const enabled=s.position==='all'||(s.position==='sides'?side:!side);
      const count=Math.min(20,Math.max(3,Math.round(length/s.spacing*density)));
      p.opacity=approach(p.opacity,enabled&&p.index<count?1:0,dt,240);
      // Travel beyond the visible strip before recycling. The padded interval keeps
      // both the departing and replacement dot completely invisible during the reset.
      const padding=16;
      const acrossRange=band+padding*2,alongRange=length+padding*2;
      p.u=wrap(p.u+(side?dx:dy)/acrossRange,1);
      p.v=wrap(p.v+(side?dy:dx)/alongRange,1);
      const across=p.u*acrossRange-padding,along=p.v*alongRange-padding;
      const x=side?(p.edge===0?across:width-band+across):along;
      const y=side?along:(p.edge===2?across:height-band+across);
      const opacity=p.opacity*edgeFade(across,band,band*.24)*edgeFade(along,length,Math.min(40,length*.15))*s.intensity/100;
      return{x,y,radius:this.radius,opacity};
    });
  }
}

