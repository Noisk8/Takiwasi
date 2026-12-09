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
const blobStore={
 async get(k){return docs.get(k)?.data??null;},
 async getWithMetadata(k){return structuredClone(docs.get(k)??null);},
 async setJSON(k,data,options={}){
  if((options.onlyIfNew && docs.has(k)) ||
     (options.onlyIfMatch && docs.get(k)?.etag!==options.onlyIfMatch))return {modified:false};
  docs.set(k,{data:structuredClone(data),etag:String(++revision)});
  return {modified:true};
 },
 list({prefix='',paginate=false}={}){
  const blobs=[...docs.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key,etag:docs.get(key)?.etag??''}));
  if(paginate)return (async function*(){yield {blobs};})();
  return Promise.resolve({blobs});
 }
};
const adapter=netlifyBpmStore(blobStore);
await adapter.ensureAccount(12,'dj');
await Promise.all([adapter.save(12,'42','pos:A1',123),adapter.save(12,'42','pos:B1',128)]);
assert.deepEqual(await adapter.list(12,'42'),{'pos:A1':123,'pos:B1':128});
assert.deepEqual(await adapter.list(13,'42'),{});
await adapter.save(12,'42','pos:A1',null);
assert.deepEqual(await adapter.list(12,'42'),{'pos:B1':128});

await adapter.save(12,'50','pos:A1',118,{title:'Uno',artist:'A',position:'A1'});
await adapter.save(12,'50','pos:B1',125,{title:'Dos',artist:'A',position:'B1'});
const entries=(await adapter.entries(12)).map(row=>[row.release,row.track,row.bpm,row.title]).sort();
assert.deepEqual(entries,[['42','pos:B1',128,''],['50','pos:A1',118,'Uno'],['50','pos:B1',125,'Dos']]);
assert.deepEqual(await adapter.entries(13),[]);
// A document written by an earlier version has no metadata and must stay readable.
docs.set('accounts/12/releases/77',{data:{'pos:C1':101},etag:String(++revision)});
const legacy=(await adapter.entries(12)).find(row=>row.release==='77');
assert.deepEqual(legacy,{release:'77',track:'pos:C1',bpm:101,title:'',artist:'',position:''});
assert.deepEqual(await adapter.playlists(12),[]);
const lists=[{id:'warm',name:'Warm',tracks:[{release:'50',track:'pos:A1',title:'Uno',artist:'A',position:'A1'}]}];
await adapter.savePlaylists(12,lists);
assert.deepEqual(await adapter.playlists(12),lists);
assert.deepEqual(await adapter.playlists(13),[]);
lists[0].tracks.push({release:'50',track:'pos:B1',title:'Dos',artist:'A',position:'B1'});
await adapter.savePlaylists(12,lists);
assert.deepEqual((await adapter.playlists(12))[0].tracks.map(t=>t.track),['pos:A1','pos:B1']);
console.log('Netlify Function y adaptador Blobs verificados con almacenamiento simulado.');

const manifestResponse=await handle(request('/manifest.webmanifest'));
assert.equal(manifestResponse.headers.get('content-type'),'application/manifest+json');
const manifest=await manifestResponse.json();
assert.equal(manifest.display,'standalone');
assert.equal(manifest.start_url,'/');
for(const size of [180,192,512]){
 const image=Buffer.from(await(await handle(request('/icon-'+size+'.png'))).arrayBuffer());
 assert.equal(image.readUInt32BE(16),size);
 assert.equal(image.readUInt32BE(20),size);
}
const {runInNewContext}=await import('node:vm');
const listeners=new Map(),stored=[];
const cache={async add(path){stored.push(path);},async match(path){return stored.includes(path)?'offline':undefined;}};
const service=await(await handle(request('/sw.js'))).text();
runInNewContext(service,{self:{location:new URL(process.env.PUBLIC_ORIGIN),addEventListener:(name,fn)=>listeners.set(name,fn)},URL,caches:{open:async()=>cache},fetch:async()=>{throw Error('offline');}});
let pending;
listeners.get('install')({waitUntil:work=>{pending=work;}});
await pending;
assert.deepEqual(stored,['/offline.html']);
for(const [path,expected] of [['/','offline'],['/api/discogs/status',undefined],['/?discogs=connected',undefined]]){
 pending=undefined;
 listeners.get('fetch')({request:{url:request(path).url,mode:'navigate',method:'GET'},respondWith:work=>{pending=work;}});
 assert.equal(await pending,expected);
}
console.log('PWA: manifiesto, iconos y arranque sin conexión verificados.');
