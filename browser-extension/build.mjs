import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises';
const base=new URL('./',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('manifest.json',base),'utf8'));
for(const browser of ['chrome','firefox']){
 const dir=new URL(`dist/${browser}/`,base);await mkdir(new URL('icons/',dir),{recursive:true});
 const config=structuredClone(manifest);
 if(browser==='firefox'){delete config.minimum_chrome_version;config.background={scripts:['background.js'],persistent:false};config.browser_specific_settings={gecko:{id:'motion-sickness@comfort-zone.local',strict_min_version:'140.0',data_collection_permissions:{required:['none']}}};}
 await writeFile(new URL('manifest.json',dir),JSON.stringify(config,null,2));
 for(const name of ['popup','options'])await writeFile(new URL(`${name}.html`,dir),`<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Motion Sickness${name==='options'?' settings':''}</title><link rel="stylesheet" href="ui.css"></head><body><div id="root"></div><script src="ui.js"></script></body></html>`);
 for(const size of [32,128])await copyFile(new URL(`../src-tauri/icons/${size}x${size}.png`,base),new URL(`icons/${size}.png`,dir));
 await build({entryPoints:{background:fileURLToPath(new URL("src/background/index.ts",base)),content:fileURLToPath(new URL("src/content/index.tsx",base)),ui:fileURLToPath(new URL("src/popup/ui.tsx",base))},outdir:fileURLToPath(dir),bundle:true,format:"iife",target:"chrome116",minify:true,define:{"process.env.NODE_ENV":"\"production\""},logLevel:"info"});
}
