import {test,expect,chromium,type BrowserContext,type Worker} from '@playwright/test';
import {cp,mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {io,type Socket} from 'socket.io-client';
import {createApp} from '../../server/app';

test('packaged extension: pairing, real tabs, reload, Stop, worker restart and lost phone',async()=>{
 const temp=await mkdtemp(resolve('.tools/extension-test-')),extension=resolve(temp,'extension'),pages=resolve(temp,'pages');
 await cp(resolve('browser-extension/dist/chrome'),extension,{recursive:true});await mkdir(pages);
 // Deterministic test-only equivalent of the user granting optional webpage access.
 // Built JS is unchanged; this manifest is never distributed or installed in a user profile.
 const manifest=JSON.parse(await readFile(resolve(extension,'manifest.json'),'utf8'));manifest.host_permissions=['http://*/*','https://*/*'];await writeFile(resolve(extension,'manifest.json'),JSON.stringify(manifest));
 await writeFile(resolve(pages,'index.html'),'<html><body style="margin:0;background:#fafafa;color:#111;min-height:200vh"><h1>Overlay test page</h1><button style="position:fixed;left:3px;top:150px">Click me</button><div style="position:absolute;left:50%;width:50%;height:100vh;background:#172330"></div><script src="/fixture.js"></script></body></html>');
 await writeFile(resolve(pages,'fixture.js'),"document.querySelector('button').addEventListener('click',event=>event.target.textContent='Clicked through overlay');");
 const relay=createApp({staticDir:pages});await new Promise<void>(r=>relay.http.listen(0,'127.0.0.1',r));const address=relay.http.address();if(!address||typeof address==='string')throw new Error('No relay');const origin=`http://127.0.0.1:${address.port}`;
 let context:BrowserContext|undefined,phone:Socket|undefined,timer:ReturnType<typeof setInterval>|undefined;
 try{
  context=await chromium.launchPersistentContext(resolve(temp,'profile'),{channel:'chromium',headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
  let worker:Worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');const id=new URL(worker.url()).host;
  const ui=await context.newPage();await ui.goto(`chrome-extension://${id}/options.html`);await expect(ui.getByRole('heading',{name:'Motion Sickness',exact:true})).toBeVisible();
  await ui.getByRole('button',{name:'Enable webpage overlays',exact:true}).click();await expect(ui.getByRole('button',{name:'Disable webpage overlays'})).toBeVisible();
  await ui.getByLabel('Relay HTTPS address').fill(origin);await ui.getByRole('button',{name:'Pair phone / Generate QR'}).click();await expect(ui.locator('.qr svg')).toBeVisible();
  const saved=await worker.evaluate(async()=> (await chrome.storage.session.get('session')).session);
  expect(saved.session.token).toHaveLength(43);expect(await ui.textContent('body')).not.toContain(saved.session.token);
  phone=io(origin,{auth:{id:saved.session.id,token:randomBytes(32).toString('base64url'),invite:saved.session.invite,role:'sensor'},transports:['websocket']});await new Promise<void>(r=>phone!.once('connect',r));
  let seq=0,baseline=Date.now()+3000;phone.on('calibrate',()=>{baseline=Date.now()+3000;});
  timer=setInterval(()=>{if(phone?.connected)phone.volatile.emit('sample',{acceleration:{x:Date.now()<baseline?0:Math.sin(Date.now()/500)*2,y:0,z:0},rotation:{x:0,y:0,z:0},orientation:{alpha:0,beta:0,gamma:0},screenAngle:0,gravityIncluded:false,timestamp:Date.now(),seq:seq++});},40);
  await expect(ui.getByRole('button',{name:'Calibrate',exact:true})).toBeEnabled();await ui.getByRole('button',{name:'Calibrate',exact:true}).click();await expect(ui.getByRole('button',{name:'Start / Resume'})).toBeEnabled();await ui.getByRole('button',{name:'Start / Resume'}).click();
  const first=await context.newPage();await first.goto(origin+'/index.html?tab=a');await first.bringToFront();await expect(first.locator('[data-motion-sickness]')).toHaveCount(1);
  await first.getByRole('button',{name:'Click me',exact:true}).click();await expect(first.getByRole('button',{name:'Clicked through overlay'})).toBeVisible();
  const second=await context.newPage();await second.goto(origin+'/index.html?tab=b');await second.bringToFront();await expect(second.locator('[data-motion-sickness]')).toHaveCount(1);await expect(first.locator('[data-motion-sickness]')).toHaveCount(0);
  await second.reload();await expect(second.locator('[data-motion-sickness]')).toHaveCount(1);
  await second.screenshot({path:resolve(temp,'overlay.png')});
  await second.keyboard.press('Escape');await expect(second.locator('[data-motion-sickness]')).toHaveCount(0);await expect(ui.getByRole('button',{name:'Start / Resume'})).toBeEnabled();
  await ui.bringToFront();await ui.getByRole('button',{name:'Start / Resume'}).click();await second.bringToFront();await expect(second.locator('[data-motion-sickness]')).toHaveCount(1);
  const cdp=await context.newCDPSession(second);await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');
  await expect(second.locator('[data-motion-sickness]')).toHaveCount(0,{timeout:10000});await ui.bringToFront();await expect(ui.getByRole('button',{name:'Start / Resume'})).toBeDisabled();
  await expect(ui.getByRole('button',{name:'Calibrate',exact:true})).toBeEnabled({timeout:15000});await ui.getByRole('button',{name:'Calibrate',exact:true}).click();await expect(ui.getByRole('button',{name:'Start / Resume'})).toBeEnabled();await ui.getByRole('button',{name:'Start / Resume'}).click();await second.bringToFront();await expect(second.locator('[data-motion-sickness]')).toHaveCount(1);
  phone.disconnect();await expect(second.locator('[data-motion-sickness]')).toHaveCount(0);await expect(ui.locator('.status')).toContainText('Phone disconnected');
  await ui.bringToFront();await ui.getByRole('button',{name:'Disable webpage overlays'}).click();await expect(ui.getByRole('button',{name:'Enable webpage overlays',exact:true})).toBeVisible();
 }finally{if(timer)clearInterval(timer);phone?.disconnect();await context?.close();await relay.close();}
});

test('unmodified package starts with optional permissions ungranted and cannot Start',async()=>{
 const profile=await mkdtemp(resolve('.tools/extension-permission-'));const extension=resolve('browser-extension/dist/chrome');
 const context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
 try{const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');const page=await context.newPage();await page.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);await expect(page.getByRole('heading',{name:'Motion Sickness',exact:true})).toBeVisible();expect(await worker.evaluate(()=>chrome.permissions.contains({origins:['https://*/*']}))).toBe(false);await expect(page.getByRole('button',{name:'Start / Resume'})).toBeDisabled();await expect(page.getByLabel('Relay HTTPS address')).toHaveValue('https://motionsick.onrender.com');await expect(page.getByRole('link',{name:'Privacy',exact:true})).toHaveAttribute('href','https://motionsick.onrender.com/privacy.html');}finally{await context.close();}
});


