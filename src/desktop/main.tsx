import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { QRCodeSVG } from 'qrcode.react';
import Cues from '../cues/Cues';
import { FlowControls, Range, ReadingSpace, Troubleshooting } from '../ProductControls';
import { initial, relayOrigin, type Action, type Snapshot } from './model';
import { runController } from './controller';
import '../styles.css';
import '../minimal.css';
import './native.css';
const label=getCurrentWindow().label;
const action=(a:Action)=>invoke('desktop_action',{action:a});
function useDesktop(){
 const [state,setState]=useState(initial),[pairing,setPairing]=useState<string|null>(null),[error,setError]=useState('');
 useEffect(()=>{let disposed=false;const cleanups:(()=>void)[]=[];
  const start=async()=>{for(const [name,handler] of [['desktop-state',(e:{payload:Snapshot})=>setState(e.payload)],['desktop-pairing',(e:{payload:string|null})=>setPairing(e.payload)],['desktop-error',(e:{payload:string})=>setError(e.payload)]] as const){const un=await listen(name,handler as never);if(disposed)un();else cleanups.push(un);}
   const boot=await invoke<{snapshot:Snapshot|null;pairing:string|null;error:string|null}>('desktop_bootstrap');if(!disposed){if(boot.snapshot)setState(boot.snapshot);setPairing(boot.pairing);if(boot.error)setError(boot.error);}
  };void start().catch(()=>setError('Desktop communication failed. Stop from the tray and restart the app.'));
  return()=>{disposed=true;cleanups.forEach(fn=>fn());};
 },[]);
 const send=(a:Action)=>{void action(a).catch(e=>setError(String(e)));};
 return {state,pairing,error,send};
}
function Overlay(){const {state}=useDesktop();
 useEffect(()=>{if(state.active)void invoke('overlay_ready',{epoch:state.epoch}).catch(()=>{});},[state.active,state.epoch]);
 return <Cues cue={state.cue} settings={state.settings} active={state.active} unknownBackground/>;
}
function Controls(){const {state:s,send,error}=useDesktop();return <main className="native-controls"><span role="status">{error||(s.active?'Running':s.link||s.status)}</span><div><button className="button stop-button" onClick={()=>send({type:'stop'})}>Stop</button><button className="button secondary" disabled={!s.active&&!s.ready} onClick={()=>send({type:s.active?'pause':'start'})}>{s.active?'Pause':'Resume'}</button><button className="text-button" onClick={()=>void invoke('show_dashboard')}>Dashboard</button></div></main>;}
function Dashboard(){
 const {state:s,pairing,error,send}=useDesktop();const [tab,setTab]=useState('Motion');const [origin,setOrigin]=useState(()=>localStorage.getItem('cz-relay-origin')??import.meta.env.VITE_DESKTOP_RELAY_ORIGIN??'');
 const [shortcut,setShortcut]=useState('CommandOrControl+Shift+X'),[notice,setNotice]=useState('');const [reading,setReading]=useState(()=>localStorage.getItem('cz-desktop-reading')??'');
 useEffect(()=>{void invoke<{shortcut:string}>('desktop_bootstrap').then(b=>setShortcut(b.shortcut));},[]);
 const settings=s.settings;const set=<K extends keyof typeof settings>(key:K,value:typeof settings[K])=>send({type:'settings',settings:{...settings,[key]:value}});
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key==='Escape')send({type:'stop'});};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
 return <div className="app-shell native-dashboard"><header className="sidebar"><strong className="brand">Comfort Zone <small>Desktop</small></strong><nav>{['Motion','Reading','Settings','Help'].map(t=><button className={`nav-item ${tab===t?'selected':''}`} key={t} onClick={()=>setTab(t)}>{t}</button>)}</nav></header><main className="dashboard">
 <div className="page-heading"><h1>{tab}</h1><span role="status">{s.active?'Running':s.status}</span></div>
 {tab==='Motion'&&<><section className="connection-line"><div><strong>{s.link||'Phone disconnected'}</strong><p>{s.latency===null?'':`${s.latency} ms relay RTT`}</p></div><button className="text-button" onClick={()=>send({type:'disconnect'})}>Disconnect</button></section><label className="native-field">Hosted relay address<input type="url" placeholder="https://your-relay.example" value={origin} onChange={e=>setOrigin(e.target.value)}/></label><button className="button primary" onClick={()=>{try{const safe=relayOrigin(origin);send({type:'pair',origin:safe});localStorage.setItem('cz-relay-origin',safe);}catch(e){setNotice(e instanceof Error?e.message:'Invalid relay address.');}}}>Generate pairing QR</button>{pairing&&<div className="native-qr"><QRCodeSVG value={pairing} size={220} marginSize={3}/><p>Scan with your phone. Enable sensors, then calibrate here. Invitation expires after 10 minutes.</p></div>}<p className="explanation">The relay is your hosted Comfort Zone service. Desktop users do not need Node.js or Rust. Each desktop pairing creates a separate session from the browser app.</p><section className="quick-controls"><Range label="Sensitivity" min={0} max={100} value={settings.sensitivity} unit="%" onChange={v=>set('sensitivity',v)}/><Range label="Intensity" min={0} max={100} value={settings.intensity} unit="%" onChange={v=>set('intensity',v)}/></section></>}
 {tab==='Settings'&&<div className="preferences-grid"><section><label className="select-label">Mode<select value={settings.mode} onChange={e=>set('mode',e.target.value as typeof settings.mode)}>{['minimal','balanced','immersive'].map(v=><option key={v}>{v}</option>)}</select></label><label className="select-label">Shape<select value={settings.style} onChange={e=>set('style',e.target.value as typeof settings.style)}>{['dots','rings','dashes'].map(v=><option key={v}>{v}</option>)}</select></label><Range label="Indicator size" min={3} max={14} value={settings.size} unit=" px" onChange={v=>set('size',v)}/><FlowControls settings={settings} onChange={settings=>send({type:'settings',settings})}/></section><section><h2>Desktop behaviour</h2><p className="explanation">Automatic desktop contrast uses outlined white indicators. The desktop underneath is never captured or inspected. Text avoidance applies only to Reading inside this dashboard.</p><label className="select-label">Displays<select defaultValue="all" onChange={e=>void invoke('set_monitors',{mode:e.target.value}).catch(e=>setNotice(String(e)))}><option value="all">All displays</option><option value="primary">Primary display</option></select></label><label className="native-field">Global Stop shortcut<input value={shortcut} onChange={e=>setShortcut(e.target.value)}/></label><button className="button secondary" onClick={()=>void invoke('set_stop_shortcut',{shortcut}).then(()=>setNotice('Global Stop shortcut saved.')).catch(e=>setNotice(String(e)))}>Save shortcut</button>{(['horizontal','vertical'] as const).map(key=><label className="select-label" key={key}>{key} axis<select value={settings[key]} onChange={e=>set(key,e.target.value as 'x'|'y'|'z')}>{['x','y','z'].map(v=><option key={v}>{v}</option>)}</select></label>)}<label className="checkbox-label"><input type="checkbox" checked={settings.invertX} onChange={e=>set('invertX',e.target.checked)}/> Reverse horizontal</label><label className="checkbox-label"><input type="checkbox" checked={settings.invertY} onChange={e=>set('invertY',e.target.checked)}/> Reverse vertical</label><button className="button secondary" onClick={()=>void invoke('hide_dashboard')}>Hide to tray</button></section></div>}
 {tab==='Reading'&&<ReadingSpace cue={s.cue} settings={settings} active={s.active} reading={reading} onReading={value=>{setReading(value);try{localStorage.setItem('cz-desktop-reading',value);}catch{}}} fullscreen={false} onFullscreen={()=>void getCurrentWindow().isFullscreen().then(v=>getCurrentWindow().setFullscreen(!v))} onDemo={()=>send({type:s.active?'pause':'start'})} demo={false} native/>}
 {tab==='Help'&&<><p className="explanation">Close or minimize the dashboard to keep cues running independently. Use the floating control window, tray Stop, or your global Stop shortcut. Exclusive full-screen and protected/anti-cheat applications may hide overlays; use borderless-windowed mode. No game injection or bypass is used.</p><Troubleshooting/></>}
 <section className="session-bar"><span>{s.progress>0&&s.progress<1?`Calibrating ${Math.round(s.progress*100)}%`:s.ready?'Calibrated':s.sensor?'Enable readings and calibrate':'Connect phone'}</span><div className="session-actions"><button className="button secondary" disabled={!s.sensor} onClick={()=>send({type:'calibrate'})}>Calibrate</button><button className="button primary" disabled={!s.ready&&!s.active} onClick={()=>send({type:s.active?'pause':'start'})}>{s.active?'Pause':'Start / Resume'}</button><button className="button stop-button" onClick={()=>send({type:'stop'})}>Stop</button></div></section><p className="status-message" role="status">{error||notice||s.message}</p><footer className="dashboard-footer">No screen capture. Motion is relayed, never recorded. Stop if uncomfortable.</footer>
 </main></div>;
}
if(label==='controller'){document.documentElement.classList.add('native-transparent');void runController().catch(error=>{console.error(error);void invoke("controller_error",{stage:"initialization"});});}
else{if(label.startsWith('overlay-'))document.documentElement.classList.add('native-transparent');ReactDOM.createRoot(document.getElementById('root')!).render(label.startsWith('overlay-')?<Overlay/>:label==='controls'?<Controls/>:<Dashboard/>);}



