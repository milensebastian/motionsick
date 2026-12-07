import type { Sample } from '../shared/protocol';
export type Axis = 'x'|'y'|'z';
import type { Settings } from './preferences';
export { defaults, type Settings } from './preferences';
export type Cue = {x:number;y:number;roll:number};
export const zero:Cue={x:0,y:0,roll:0};
const clamp=(n:number,limit=1)=>Math.max(-limit,Math.min(limit,n));
const angleDiff=(a:number,b:number)=>((a-b+540)%360)-180;
export function rotateXY(x:number,y:number,degrees:number){const r=degrees*Math.PI/180;return{x:x*Math.cos(r)-y*Math.sin(r),y:x*Math.sin(r)+y*Math.cos(r)};}

export class MotionFilter {
  private baseline={x:0,y:0,z:0,beta:0,gamma:0};
  private sum={x:0,y:0,z:0,beta:0,gamma:0};
  private first={beta:0,gamma:0};
  private count=0;
  private lastTime=0;
  private screenAngle:number|null=null;
  private gravityIncluded:boolean|null=null;
  private orientationBaseline=false;
  private collecting=false;
  private filtered:Cue={...zero};
  calibrated=false;
  progress=0;
  calibrate(){this.collecting=true;this.calibrated=false;this.count=0;this.lastTime=0;this.progress=0;this.sum={x:0,y:0,z:0,beta:0,gamma:0};this.filtered={...zero};}
  reset(){this.calibrated=false;this.collecting=false;this.progress=0;this.lastTime=0;this.screenAngle=null;this.gravityIncluded=null;this.filtered={...zero};}
  process(s:Sample,settings:Settings,now:number):Cue {
    const angle=((s.screenAngle%360)+360)%360;
    if((this.screenAngle!==null && this.screenAngle!==angle)||(this.gravityIncluded!==null&&this.gravityIncluded!==s.gravityIncluded)){this.reset();}
    this.screenAngle=angle;this.gravityIncluded=s.gravityIncluded;
    const xy=rotateXY(s.acceleration.x,s.acceleration.y,s.screenAngle);
    const v={...xy,z:s.acceleration.z};
    const beta=s.orientation.beta??0,gamma=s.orientation.gamma??0;
    if(this.collecting){
      if(this.count===0){this.first={beta,gamma};this.orientationBaseline=true;}
      this.orientationBaseline=this.orientationBaseline&&s.orientation.beta!==null&&s.orientation.gamma!==null;
      this.sum.x+=v.x;this.sum.y+=v.y;this.sum.z+=v.z;
      this.sum.beta+=angleDiff(beta,this.first.beta);this.sum.gamma+=angleDiff(gamma,this.first.gamma);
      this.count++;this.progress=Math.min(1,this.count/40);
      if(this.count>=40){this.baseline={x:this.sum.x/40,y:this.sum.y/40,z:this.sum.z/40,beta:this.first.beta+this.sum.beta/40,gamma:this.first.gamma+this.sum.gamma/40};this.collecting=false;this.calibrated=true;}
      return {...zero};
    }
    if(!this.calibrated)return {...zero};
    const a={x:v.x-this.baseline.x,y:v.y-this.baseline.y,z:v.z-this.baseline.z};
    const tilt=rotateXY(!this.orientationBaseline||s.orientation.gamma===null?0:angleDiff(gamma,this.baseline.gamma),!this.orientationBaseline||s.orientation.beta===null?0:angleDiff(beta,this.baseline.beta),s.screenAngle);
    const rotation={...rotateXY(s.rotation.y,s.rotation.x,s.screenAngle),z:s.rotation.z};
    const gain=.35+settings.sensitivity/35;
    const deadzone=(n:number)=>Math.abs(n)<.025?0:n;
    const target={x:clamp(deadzone((a[settings.horizontal]/7+rotation[settings.horizontal]/450)*gain))*(settings.invertX?-1:1),y:clamp(deadzone((a[settings.vertical]/7+rotation[settings.vertical]/450)*gain))*(settings.invertY?-1:1),roll:clamp(tilt.x/50)*8*(settings.invertX?-1:1)};
    const dt=this.lastTime?clamp(now-this.lastTime,200):40;this.lastTime=now;
    const alpha=1-Math.exp(-Math.max(0,dt)/settings.smoothing);
    this.filtered={x:this.filtered.x+(target.x-this.filtered.x)*alpha,y:this.filtered.y+(target.y-this.filtered.y)*alpha,roll:this.filtered.roll+(target.roll-this.filtered.roll)*alpha};
    return this.filtered;
  }
}
