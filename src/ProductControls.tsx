import { useEffect, useRef, useState } from 'react';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import type { Settings } from './preferences';
import type { Cue } from './motion';
import Cues from './cues/Cues';

export function Range({label,value,min,max,unit,onChange}:{label:string;value:number;min:number;max:number;unit:string;onChange:(v:number)=>void}){
  return <label className="slider-label"><span>{label}<b>{value}{unit}</b></span><input aria-label={label} type="range" min={min} max={max} value={value} style={{'--range':`${(value-min)/(max-min)*100}%`} as React.CSSProperties} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
export function FlowControls({settings,onChange}:{settings:Settings;onChange:(s:Settings)=>void}){
  const set=<K extends keyof Settings>(key:K,value:Settings[K])=>onChange({...settings,[key]:value});
  return <div className="flow-controls"><div className="section-heading"><h2>Motion & flow</h2><SlidersHorizontal size={17}/></div>
    <Range label="Travel speed" min={10} max={150} value={settings.speed} unit=" px/s" onChange={v=>set('speed',v)}/>
    <Range label="Indicator spacing" min={35} max={150} value={settings.spacing} unit=" px" onChange={v=>set('spacing',v)}/>
    <Range label="Animation smoothing" min={40} max={400} value={settings.smoothing} unit=" ms" onChange={v=>set('smoothing',v)}/>
    <p className="control-hint">More smoothing softens changes but adds response delay. Travel speed scales with your phone’s motion signal; stationary readings settle to rest.</p>
    <label className="select-label">Indicator positions<select aria-label="Indicator positions" value={settings.position} onChange={e=>set('position',e.target.value as Settings['position'])}><option value="sides">Left & right edges</option><option value="top-bottom">Top & bottom edges</option><option value="all">All four edges</option></select></label>
    <label className="checkbox-label"><input type="checkbox" checked={settings.horizon} onChange={e=>set('horizon',e.target.checked)}/> Subtle horizon reference</label>
    <label className="checkbox-label"><input type="checkbox" checked={settings.avoidText} onChange={e=>set('avoidText',e.target.checked)}/> Avoid text in the reading workspace</label>
    <p className="control-hint">Dots fade before text and notes, keeping their original paths along empty edges. This also hides the horizon in Reading. Only this app’s reading content is detected; external pages and other apps are not inspected.</p>
    <div className="section-heading contrast-heading"><h2>Smart Contrast</h2><span className="experimental">ON-PAGE ONLY</span></div>
    <label className="select-label">Indicator colour<select aria-label="Indicator colour" value={settings.contrast} onChange={e=>set('contrast',e.target.value as Settings['contrast'])}><option value="auto">Automatic</option><option value="black">Always Black</option><option value="white">Always White</option><option value="custom">Custom Colour</option></select></label>
    {settings.contrast==='custom'&&<label className="select-label">Custom colour<input aria-label="Custom indicator colour" type="color" value={settings.color} onChange={e=>set('color',e.target.value)}/></label>}
    <p className="control-hint">Automatic compares black and white on solid CSS backgrounds and raises core opacity toward a 3:1 contrast target. Intentional fades, colour transitions and the horizon may fall below this target. Unknown surfaces use outlined white dots without a contrast guarantee. Manual colours and zero intensity are respected. No screen capture is used.</p>
  </div>;
}
const paragraphs=[
  'There is a certain quiet to watching a landscape pass. Fields give way to small towns, sunlight traces the window, and the horizon holds its place in the distance. You do not need to follow every detail. Sometimes it is enough to notice the larger rhythm.',
  'A comfortable workspace begins with a little room. Room between lines, room around an idea, room to pause when your attention needs a change. Here, the centre of the page belongs to the words. Small visual references remain at the edges.',
  'Try each reading surface and adjust the dots until they are easy to notice without becoming the focus. The lighter surface gives black indicators a place to stand out. On the darker surface, white indicators offer the same reference. Mixed content lets both meet on one page.',
  'The phone provides a reference for motion, not a measurement of the vehicle or laptop. Keep it securely positioned, calibrate after moving it, and choose a low intensity to begin. If the experience feels uncomfortable, stop the cues immediately.',
  'There is no finish line for this page. Read a little, look up, and take a break. A useful tool should leave space for your judgment, including the choice to put the screen away for a while.',
];
export function ReadingSpace({cue,settings,active,reading,onReading,fullscreen,onFullscreen,onDemo,demo,native=false}:{cue:Cue;settings:Settings;active:boolean;reading:string;onReading:(value:string)=>void;fullscreen:boolean;onFullscreen:()=>void;onDemo:()=>void;demo:boolean;native?:boolean}){
  const textRoot=useRef<HTMLDivElement>(null);
  const [theme,setTheme]=useState<'dark'|'light'|'mixed'>('light'),[size,setSize]=useState(19),[notes,setNotes]=useState(false);
  return <section className="panel reading-lab"><div className="section-heading"><div><h2>Reading surface</h2></div><button className="text-button" onClick={onFullscreen}>{fullscreen?'Exit fullscreen':'Fullscreen'}</button></div>
    <div className="reading-toolbar"><div className="segmented" aria-label="Reading background">{(['light','dark','mixed'] as const).map(t=><button key={t} aria-pressed={theme===t} onClick={()=>setTheme(t)}>{t}</button>)}</div><label>Text size <input aria-label="Reading font size" type="range" min="15" max="26" value={size} onChange={e=>setSize(Number(e.target.value))}/><span>{size}px</span></label></div>
    <div className="reading-actions"><button className="text-button" onClick={()=>setNotes(!notes)}>{notes?'Read sample article':'Write or paste your text'}</button><button className="text-button" onClick={onDemo}>{native?(active?'Pause cues':'Start calibrated cues'):demo?'Stop demo':'Preview with simulated motion'} <ArrowRight size={13}/></button></div>
    <div ref={textRoot} className={`reading-surface ${theme}`} style={{fontSize:size}}><Cues cue={cue} settings={settings} active={active} preview textRoot={textRoot}/>
      {notes?<div className="reading-block"><textarea aria-label="Your reading and notes" placeholder="Paste an article or write a little here…" value={reading} onChange={e=>onReading(e.target.value)}/></div>:<article><div className="reading-block"><span className="article-kicker">SAMPLE TEXT</span><h3>A quieter journey</h3><p className="article-deck">Use this article to test your preferred cue settings.</p></div>{[...paragraphs,...paragraphs.slice(0,3)].map((text,i)=><div className="reading-block" key={i}>{i===2&&<h4>Let the edges do a little work.</h4>}{i===5&&<h4>Make room for a pause.</h4>}<p>{text}</p></div>)}</article>}
    </div><div className="reading-caption"><span><span className={`status-dot ${active?'green':''}`}/>{active?(demo?'Simulated motion preview':'Live phone reference'):'Cues off · start a demo or connect your phone'}</span><span>Notes save only in this browser.</span></div>
  </section>;
}
export function Countdown({until,label='Session'}:{until:number;label?:string}){const [now,setNow]=useState(Date.now());useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t);},[]);const seconds=Math.max(0,Math.ceil((until-now)/1000));return <span className="countdown">{label} {seconds?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')} remaining`:'expired · connect again'}</span>;}
export function Troubleshooting(){return <div className="troubleshooting"><h2>Troubleshooting</h2>{[
  ['My phone cannot open the pairing link','Open the public HTTPS tunnel address on your laptop before generating a QR. localhost points to the device viewing it. Keep the server and tunnel running; after a server restart, generate a new pairing code.'],
  ['iPhone asks for motion permission','Open the link directly in Safari and tap Enable motion sensors. Permission must be requested from that tap. If denied, allow Motion & Orientation access in Safari’s site settings and reload.'],
  ['The phone connects, but there is no movement','Keep the phone page visible and unlocked. Enable sensors, hold still, calibrate on the laptop, and press Start. Recalibrate after changing screen orientation. Some browsers do not supply sensor data.'],
  ['Dots move in the wrong direction','Check Preferences → Phone axis mapping. Reverse a direction or choose another axis. Phone motion is only a configurable reference; it does not measure your laptop or vehicle.'],
  ['The connection drops or the session expires','The app stops cues when readings become stale. After a network change it reconnects using the same phone credential. Enable sensors and resume manually. Expired sessions require a new QR code.'],
  ['Automatic contrast cannot identify the background','Smart Contrast reads solid CSS surfaces within this page. It cannot inspect arbitrary pixels, images, gradients, or other apps. Those surfaces use outlined white dots; choose a manual colour if needed.'],
].map(([title,body])=><details key={title}><summary>{title}</summary><p>{body}</p></details>)}<div className="about-product"><span className="eyebrow">ABOUT COMFORT ZONE</span><p>An experimental, browser-based motion reference for reading in transit. Inspired by peripheral motion cues, with no claim to reproduce Apple’s algorithm or to treat motion sickness. Phone sensor readings are relayed live, never recorded. Contrast analysis stays inside your browser; no screenshots are captured or sent.</p><p>Physical iPhone Safari and Android Chrome compatibility, network performance, and symptom reduction remain subject to real-device testing.</p></div></div>;}

