
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const html=readFileSync('src/index.html','utf8');
const worker=readFileSync('worker/index.mjs','utf8');
mkdirSync('dist/server',{recursive:true});
writeFileSync('dist/server/index.js','const HTML = '+JSON.stringify(html)+';\n'+worker);

