import assert from 'node:assert/strict';
import handle from './netlify/functions/takiwasi.mjs';
import { netlifyBpmStore } from './scripts/netlify-bpm-store.mjs';

process.env.PUBLIC_ORIGIN='https://takiwasi.example.org';
const request=path=>new Request(process.env.PUBLIC_ORIGIN+path);
assert.equal((await handle(request('/'))).status,200);
assert.match(await(await handle(request('/sitemap.xml'))).text(),/takiwasi.example.org/);
assert.equal((await handle(new Request('https://preview.example.org/'))).status,404);

const docs=new Map();
let revision=0;
const adapter=netlifyBpmStore({
 async get(k){return docs.get(k)?.data??null;},
 async getWithMetadata(k){return structuredClone(docs.get(k)??null);},
 async setJSON(k,data,options={}){
  if((options.onlyIfNew && docs.has(k)) ||
     (options.onlyIfMatch && docs.get(k)?.etag!==options.onlyIfMatch))return {modified:false};
  docs.set(k,{data:structuredClone(data),etag:String(++revision)});
  return {modified:true};
 }
});
await adapter.ensureAccount(12,'dj');
await Promise.all([adapter.save(12,'42','pos:A1',123),adapter.save(12,'42','pos:B1',128)]);
assert.deepEqual(await adapter.list(12,'42'),{'pos:A1':123,'pos:B1':128});
assert.deepEqual(await adapter.list(13,'42'),{});
await adapter.save(12,'42','pos:A1',null);
assert.deepEqual(await adapter.list(12,'42'),{'pos:B1':128});
console.log('Netlify Function y adaptador Blobs verificados con almacenamiento simulado.');
