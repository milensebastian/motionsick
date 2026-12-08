// Capture the real packaged extension in an isolated test profile. Never uses a user's browser profile.
import {chromium} from '@playwright/test';
import {mkdir,mkdtemp,copyFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const out=resolve('browser-extension/store/assets');await mkdir(out,{recursive:true});
const extension=resolve('browser-extension/dist/chrome');
const profile=await mkdtemp(resolve('.tools/store-preview-'));
const context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,viewport:{width:1280,height:800},deviceScaleFactor:1,args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
try{
 const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
 const page=await context.newPage();await page.goto(`chrome-extension://${new URL(worker.url()).host}/options.html`);
 await page.getByRole('heading',{name:'Motion Sickness',exact:true}).waitFor();
 await page.screenshot({path:resolve(out,'01-settings-1280x800.png')});
 await copyFile(resolve(extension,'icons/128.png'),resolve(out,'icon-128.png'));
 const icon=(await readFile(resolve(out,'icon-128.png'))).toString('base64');
 await page.setViewportSize({width:440,height:280});
 await page.goto('about:blank');
 await page.setContent(`<html><body style="margin:0;background:#101923;color:#e7eff5;font:16px system-ui"><main style="padding:30px"><img src="data:image/png;base64,${icon}" width="58" height="58" style="border-radius:12px"><h1 style="font-size:31px;letter-spacing:-1px;margin:16px 0 8px">Motion Sickness</h1><p style="color:#afc1cd;margin:0;max-width:330px;line-height:1.5">Phone-driven motion cues.<br>At the edge of your webpage.</p><p style="font-size:11px;color:#8c9ba8;margin-top:17px">Experimental assistance · Not medical treatment</p></main></body></html>`);
 await page.screenshot({path:resolve(out,'promo-440x280.png')});
}finally{await context.close();}
