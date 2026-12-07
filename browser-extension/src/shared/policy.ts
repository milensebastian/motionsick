export const website=(url:string)=>/^https?:\/\//.test(url)&&!/^https:\/\/(chromewebstore\.google\.com|addons\.mozilla\.org|microsoftedge\.microsoft\.com)\//.test(url);
export const controlPage=(url:string|undefined,base:string)=>url===base+'popup.html'||url===base+'options.html';
export class FrameLease {
 run='';seq=-1;until=0;
 accept(frame:{run:string;seq:number;sentAt:number;active:boolean},now:number){
  if(!Number.isSafeInteger(frame.seq)||!Number.isFinite(frame.sentAt)||frame.sentAt>now+100||now-frame.sentAt>750)return false;
  if(frame.run!==this.run){this.run=frame.run;this.seq=-1;}
  if(frame.seq<=this.seq)return false;this.seq=frame.seq;this.until=frame.active?now+1200:0;return true;
 }
 live(now:number){return this.until>now;}
 stop(){this.until=0;}
}
