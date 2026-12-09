
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';

import {createHash} from 'node:crypto';
export async function build(){
const assets={};
for(const name of ['manifest.webmanifest','sw.js','offline.html','icon-180.png','icon-192.png','icon-512.png']){
 const bytes=readFileSync('src/pwa/'+name);
 assets['/'+name]=bytes.toString(name.endsWith('.png')?'base64':'utf8');
}
const revision=createHash('sha256').update(assets['/offline.html']).digest('hex').slice(0,12);
assets['/sw.js']=assets['/sw.js'].replace('__REVISION__',revision);
const html=readFileSync('src/index.html','utf8');
const icon=readFileSync('src/favicon.svg','utf8');
const preview=readFileSync('src/compartir.png').toString('base64');
const worker=readFileSync('worker/index.mjs','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const HTML = '+JSON.stringify(html)+';\n'+'const ICON = '+JSON.stringify(icon)+';\nconst PREVIEW = '+JSON.stringify(preview)+';\n'+'const PWA = '+JSON.stringify(assets)+';\n'+worker);

// Netlify serves the app through a Function. Keep its publish directory separate from server code.
mkdirSync('dist/public',{recursive:true});
writeFileSync('dist/public/favicon.svg',icon);
}



if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file:').href) await build();
