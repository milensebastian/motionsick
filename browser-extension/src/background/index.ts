import {ExtensionSession,type Saved} from '../shared/session';
import {website,controlPage} from '../shared/policy';
import {parsePreferences,settingsSchema} from '../../../src/preferences';
import {relayOrigin} from '../../../src/desktop/model';
import {DEFAULT_RELAY,savedRelay} from '../shared/config';

const run=crypto.randomUUID();let selection=0;let wasActive=false;let seq=0,enabled=false,activeTab:number|undefined,error='',origin=DEFAULT_RELAY;
const ports=new Map<chrome.runtime.Port,number>();
const sessionStore=chrome.storage.session;
const session=new ExtensionSession(async value=>{if(sessionStore)await sessionStore.set({session:value});});
const loaded=(async()=>{
 if(sessionStore?.setAccessLevel)await sessionStore.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
 const saved=await chrome.storage.local.get(['settings','enabled','origin']);enabled=saved.enabled===true;origin=savedRelay(saved.origin);session.engine.settings=parsePreferences(saved.settings);
 if(sessionStore){const previous=(await sessionStore.get('session')).session as Saved|undefined;if(previous&&await chrome.permissions.contains({origins:[`${relayOrigin(previous.origin)}/*`]}))session.restore(previous);}
 await selectTab();
})().catch(()=>{error='Saved session unavailable. Pair again.';});
function frame(active:boolean){const e=session.engine;return {type:'frame',run,seq:++seq,sentAt:Date.now(),active,cue:e.cue,settings:e.settings};}
function broadcast(force=false){const e=session.engine;const active=enabled&&e.active;if(!force&&!active&&!wasActive)return;wasActive=active;const packet=frame(active);for(const [port,id] of ports){try{port.postMessage({...packet,active:packet.active&&id===activeTab});}catch{ports.delete(port);}}}
async function selectTab(){const ticket=++selection;const [tab]=await chrome.tabs.query({active:true,lastFocusedWindow:true});if(ticket!==selection)return;activeTab=tab?.id;broadcast(true);}
async function inject(tab:chrome.tabs.Tab){if(!enabled||tab.id===undefined||!tab.url||!website(tab.url))return;try{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['content.js']});}catch{/* Restricted or ungranted tabs intentionally receive no overlay. */}}
async function configureScripts(){
 await chrome.scripting.unregisterContentScripts({ids:['motion-sickness']}).catch(()=>{});
 if(enabled){await chrome.scripting.registerContentScripts([{id:'motion-sickness',matches:['http://*/*','https://*/*'],js:['content.js'],runAt:'document_idle',allFrames:false,persistAcrossSessions:true}]);for(const tab of await chrome.tabs.query({}))await inject(tab);}
}
chrome.runtime.onConnect.addListener(port=>{
 if(port.name!=='motion-overlay'||port.sender?.id!==chrome.runtime.id||port.sender.frameId!==0||port.sender.tab?.id===undefined)return;
 ports.set(port,port.sender.tab.id);port.onDisconnect.addListener(()=>ports.delete(port));void loaded.then(()=>broadcast(true));
});
chrome.tabs.onActivated.addListener(()=>void selectTab());
chrome.windows.onFocusChanged.addListener(()=>void selectTab());
chrome.tabs.onUpdated.addListener((_id,change,tab)=>{if(change.status==='complete')void loaded.then(()=>inject(tab));});
chrome.tabs.onRemoved.addListener(id=>{for(const [port,tabId] of ports)if(tabId===id){ports.delete(port);port.disconnect();}});
chrome.permissions.onRemoved.addListener(()=>{session.disconnect();enabled=false;broadcast();void chrome.storage.local.set({enabled:false});void configureScripts();});
chrome.commands.onCommand.addListener(command=>{if(command==='stop'){session.engine.stop();broadcast(true);}});
function state(){const e=session.engine;return {enabled,origin,error,link:e.link,message:e.message,active:e.active,ready:e.ready,sensor:e.sensor,progress:e.filter.progress,settings:e.settings,pairing:session.pairing,tabSupported:[...ports.values()].includes(activeTab??-1)};}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(sender.id!==chrome.runtime.id)return false;
 // Webpage content scripts can only stop cues, never access pairing data or issue Start.
 if(!controlPage(sender.url,chrome.runtime.getURL(''))){if(sender.tab&&message?.type==='stop'){session.engine.stop();broadcast(true);reply({ok:true});}return false;}
 void (async()=>{
  await loaded;if(message?.type!=='state')error='';
  switch(message?.type){
   case 'state':break;
   case 'pair':origin=relayOrigin(message.origin);if(!await chrome.permissions.contains({origins:[`${origin}/*`]}))throw new Error('Grant access to this relay first.');await chrome.storage.local.set({origin});await session.pair(origin);break;
   case 'enable':
    if(message.enabled&&!await chrome.permissions.contains({origins:['http://*/*','https://*/*']}))throw new Error('Webpage permission is required to draw cues.');
    enabled=message.enabled===true;session.engine.stop();broadcast();await chrome.storage.local.set({enabled});await configureScripts();break;
   case 'start':session.tick();if(!enabled)throw new Error('Enable webpage overlays first.');if(!session.engine.start())throw new Error('Enable phone sensors, receive fresh readings and calibrate first.');break;
   case 'pause':session.engine.pause();break;
   case 'stop':session.engine.stop();break;
   case 'calibrate':session.calibrate();break;
   case 'disconnect':session.disconnect();break;
   case 'settings':session.engine.settings=settingsSchema.parse(message.settings);await chrome.storage.local.set({settings:session.engine.settings});break;
   default:throw new Error('Unknown action');
  }
  broadcast(message?.type!=='state');reply(state());
 })().catch(e=>{error=e instanceof Error?e.message:'Action failed';reply({...state(),error});});return true;
});
// Live WebSocket traffic normally keeps Chromium 116+ workers awake. Suspension is
// still permitted: content leases expire, and any new worker starts uncalibrated/off.
setInterval(()=>{session.tick();broadcast();},100);
setInterval(()=>{if(session.socket?.connected)session.socket.timeout(3000).emit('ping-check',()=>{});},20000);



