import type { Settings } from '../preferences';
export type RGB=[number,number,number];
export const MIN_CONTRAST=3;
export function relativeLuminance(rgb:RGB){const linear=rgb.map(v=>{const c=Math.max(0,Math.min(255,v))/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});return .2126*linear[0]+.7152*linear[1]+.0722*linear[2];}
export function contrastRatio(a:RGB,b:RGB){const x=relativeLuminance(a),y=relativeLuminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function contrastingColor(rgb:RGB){return contrastRatio([0,0,0],rgb)>=contrastRatio([255,255,255],rgb)?'#000000':'#ffffff';}
/** Alpha required for the stable interior of a dot on a known solid surface. */
export function minimumOpacity(color:string,background:RGB,target=MIN_CONTRAST){
  const channel=color==='#000000'?0:255;
  let low=0,high=1;
  for(let i=0;i<16;i++){const alpha=(low+high)/2;const composite=background.map(c=>c+(channel-c)*alpha) as RGB;if(contrastRatio(composite,background)>=target)high=alpha;else low=alpha;}
  return high;
}
/** Fade out before changing polarity, avoiding a low-contrast grey colour blend. */
export class ContrastTransition {
  color:string;alpha=1;
  constructor(color:string){this.color=color;}
  step(target:string,dt:number){const step=Math.max(0,Math.min(dt,50))/120;if(target!==this.color){this.alpha=Math.max(0,this.alpha-step);if(this.alpha===0)this.color=target;}else this.alpha=Math.min(1,this.alpha+step);return {color:this.color,alpha:this.alpha};}
}
export function cueColor(s:Pick<Settings,'contrast'|'color'>,background:RGB|null){
  if(s.contrast==='black')return{color:'#000000',fallback:false};
  if(s.contrast==='white')return{color:'#ffffff',fallback:false};
  if(s.contrast==='custom')return{color:s.color,fallback:false};
  return{color:background?contrastingColor(background):'#ffffff',fallback:background===null};
}
/** Inspect our page's CSS surfaces, never screen pixels or external content. */
export function surfaceAt(x:number,y:number):RGB|null {
  let element=document.elementFromPoint(x,y);
  let rgba=[0,0,0,0];
  while(element){
    if(['IMG','VIDEO','CANVAS','IFRAME','SVG'].includes(element.tagName.toUpperCase()))return null;
    const style=getComputedStyle(element);
    if(style.backgroundImage!=='none'||style.filter!=='none'||style.mixBlendMode!=='normal'||Number(style.opacity)<1)return null;
    if(!/^rgba?\(/.test(style.backgroundColor))return null;
    const parts=style.backgroundColor.match(/[\d.]+/g)?.map(Number);
    if(parts&&parts.length>=3){
      const a=parts[3]??1,remaining=1-rgba[3];
      rgba=[rgba[0]+parts[0]*a*remaining,rgba[1]+parts[1]*a*remaining,rgba[2]+parts[2]*a*remaining,rgba[3]+a*remaining];
      if(rgba[3]>.99)return[rgba[0],rgba[1],rgba[2]];
    }
    element=element.parentElement;
  }
  return null;
}
