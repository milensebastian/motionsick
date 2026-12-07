import { smoothstep } from './engine';
export type TextRegion={left:number;top:number;right:number;bottom:number};

/** Preserve trajectories: fade before a protected region, never steer or teleport. */
export function textVisibility(x:number,y:number,radius:number,regions:TextRegion[]){
  let visibility=1;
  for(const r of regions){
    const dx=Math.max(r.left-x,0,x-r.right),dy=Math.max(r.top-y,0,y-r.bottom);
    visibility=Math.min(visibility,smoothstep((Math.hypot(dx,dy)-radius-4)/14));
    if(visibility===0)break;
  }
  return visibility;
}

/** Only inspect text owned by our reading surface. No iframe or external DOM access. */
export function readTextRegions(root:HTMLElement):TextRegion[]{
  const bounds=root.getBoundingClientRect(),regions:TextRegion[]=[];
  const add=(rect:DOMRect)=>{if(rect.width&&rect.height)regions.push({left:rect.left-bounds.left,top:rect.top-bounds.top,right:rect.right-bounds.left,bottom:rect.bottom-bounds.top});};
  root.querySelectorAll('textarea,input').forEach(el=>add(el.getBoundingClientRect()));
  const article=root.querySelector('article');if(!article)return regions;
  const walker=document.createTreeWalker(article,NodeFilter.SHOW_TEXT);
  const range=document.createRange();let node:Node|null;
  while((node=walker.nextNode())){
    if(!node.textContent?.trim())continue;
    range.selectNodeContents(node);
    for(const rect of range.getClientRects())add(rect);
    // Bound layout/masking work for unusually large content; protect the whole article.
    if(regions.length>1200){regions.length=0;add(article.getBoundingClientRect());break;}
  }
  return regions;
}
