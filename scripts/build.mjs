
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const html=readFileSync('src/index.html','utf8');
const icon=readFileSync('src/favicon.svg','utf8');
const preview=readFileSync('src/compartir.png').toString('base64');
const worker=readFileSync('worker/index.mjs','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const HTML = '+JSON.stringify(html)+';\n'+'const ICON = '+JSON.stringify(icon)+';\nconst PREVIEW = '+JSON.stringify(preview)+';\n'+worker);

// Netlify serves the app through a Function. Keep its publish directory separate from server code.
mkdirSync('dist/public',{recursive:true});
writeFileSync('dist/public/favicon.svg',icon);
