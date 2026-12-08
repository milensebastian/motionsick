import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {io} from 'socket.io-client';
import {createApp,extensionOrigin} from '../server/app.ts';
import {ExtensionSession,type Saved} from '../browser-extension/src/shared/session.ts';
import {FrameLease,website,controlPage} from '../browser-extension/src/shared/policy.ts';
import {linkStatus} from '../shared/link.ts';
import {DesktopMotion} from '../src/desktop/model.ts';
const origin='chrome-extension://'+'a'.repeat(32);
test('only packaged popup and options may read QR data or issue control actions',()=>{const base=origin+'/';assert(controlPage(base+'popup.html',base));assert(controlPage(base+'options.html',base));assert(!controlPage('https://example.com/popup.html',base));assert(!controlPage(base+'content.js',base));assert(!controlPage(undefined,base));});
test('extension origin admission is separate from normal websites',()=>{assert(extensionOrigin(origin));assert(extensionOrigin('moz-extension://12345678-1234-1234-1234-123456789abc'));for(const value of ['https://evil.example',origin+'.evil.example',origin+'/path','null',undefined])assert(!extensionOrigin(value));});
test('connection labels distinguish suspension, inactive sensors, transport and calibration',()=>{
 const base={connected:true,phone:true,sensorState:'streaming' as const,fresh:true,ready:true};
 assert.equal(linkStatus(base),'Connected and receiving sensors');
 assert.equal(linkStatus({...base,ready:false}),'Calibration required');
 assert.equal(linkStatus({...base,sensorState:'hidden',fresh:false}),'Phone page suspended');
 assert.equal(linkStatus({...base,fresh:false}),'Connected but sensors inactive');
 assert.equal(linkStatus({...base,connected:false,interrupted:true}),'Network interrupted');
 assert.equal(linkStatus({...base,connected:false,reconnecting:true}),'Reconnecting');
 assert.equal(linkStatus({...base,expired:true}),'Session expired');
 assert.equal(linkStatus({...base,phone:false}),'Phone disconnected');
});
test('background frame lease rejects replay and expires after worker loss',()=>{const lease=new FrameLease(),frame={run:'worker1',seq:1,sentAt:1000,active:true};assert(lease.accept(frame,1000));assert(lease.live(1500));assert(!lease.accept(frame,1100));assert(!lease.live(2300));assert(!lease.accept({...frame,seq:2},2400));assert(lease.accept({...frame,run:'worker2',seq:0,sentAt:2500,active:false},2500));assert(!lease.live(2500));});
test('Stop and inactive tab frames cannot retain a live lease',()=>{const lease=new FrameLease();lease.accept({run:'1',seq:1,sentAt:100,active:true},100);lease.accept({run:'1',seq:2,sentAt:101,active:false},101);assert(!lease.live(101));assert(!lease.accept({run:'1',seq:1,sentAt:100,active:true},102));});
test('restricted browser pages are never injection targets',()=>{for(const url of ['chrome://settings','edge://extensions','about:blank','file:///private.txt','https://chromewebstore.google.com/detail/test'])assert(!website(url));assert(website('https://example.com/article'));});
test('suspension invalidates calibration without ending the authenticated session',()=>{const engine=new DesktopMotion();engine.connection(true);engine.presence(true);engine.sensorStatus('hidden');assert.equal(engine.link,'Phone page suspended');assert(engine.connected);assert(engine.sensor);assert(!engine.ready);assert(!engine.start());});
test('real extension pairing deduplicates requests, authenticates and restores stopped',async()=>{
 const relay=createApp();await new Promise<void>(r=>relay.http.listen(0,'127.0.0.1',r));const addr=relay.http.address();assert(addr&&typeof addr!=='string');const url=`http://127.0.0.1:${addr.port}`;
 const fetchOriginal=globalThis.fetch;let requests=0,saved:Saved|null=null;
 globalThis.fetch=((input,options)=>{requests++;return fetchOriginal(input,{...options,headers:{Origin:origin}});}) as typeof fetch;
 const client=new ExtensionSession(async value=>{saved=value;});let restored:ExtensionSession|undefined;let phone:ReturnType<typeof io>|undefined;
 try{
  const first=client.pair(url);assert.equal(client.pair(url),first);await first;assert.equal(requests,1);assert(saved);
  const credentials=client.saved!;assert.match(client.pairing!,/#key=/);assert(!client.pairing!.includes(credentials.session.token));
  const response=await fetchOriginal(`${url}/api/extension/sessions`,{method:'POST',headers:{Origin:'https://evil.example'}});assert.equal(response.status,403);
  await new Promise<void>(resolve=>client.socket!.connected?resolve():client.socket!.once('connect',resolve));
  phone=io(url,{auth:{id:credentials.session.id,role:'sensor',invite:credentials.session.invite,token:randomBytes(32).toString('base64url')},transports:['websocket']});await new Promise<void>(resolve=>phone!.once('connect',resolve));
  await new Promise(r=>setTimeout(r,40));assert(client.engine.sensor);assert.equal(client.pairing,null);
  client.socket!.disconnect();restored=new ExtensionSession();restored.restore(credentials);await new Promise<void>(resolve=>restored!.socket!.once('connect',resolve));assert(!restored.engine.active);assert(!restored.engine.ready);
  restored.engine.sensorStatus('hidden');assert(!restored.engine.start());
 }finally{globalThis.fetch=fetchOriginal;phone?.disconnect();restored?.disconnect();client.disconnect();await relay.close();}
});

import {DEFAULT_RELAY,savedRelay} from '../browser-extension/src/shared/config.ts';
test('new installs use the hosted relay and preserve an existing custom relay',()=>{for(const value of [undefined,null,'','  ',123])assert.equal(savedRelay(value),DEFAULT_RELAY);assert.equal(savedRelay('https://custom.example'),'https://custom.example');});
