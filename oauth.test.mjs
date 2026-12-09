
import { openBpmStore } from './scripts/bpm-store.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const source=readFileSync('dist/server/index.js','utf8');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
const host='https://surco-estanteria-vinilos.springyhorse7.chatgpt.site';
const env={TAKIWASI_SESSION_KEY:Buffer.alloc(32,7).toString('base64url'),DISCOGS_CONSUMER_KEY:'key123',DISCOGS_CONSUMER_SECRET:'secretXYZ'};
const req=(path,{method='GET',user='a',origin=host,cookie}={})=>new Request(host+path,{method,headers:{...(user?{'oai-authenticated-user-id':user}:{}),Origin:origin,...(cookie?{Cookie:cookie}:{})}});
const go=(path,args,config=env)=>worker.fetch(req(path,args),config);
const setCookies=res=>res.headers.getSetCookie().map(x=>x.split(';')[0]);
let expectedCallback=host+'/api/discogs/callback';
let identity={username:'vinyl-user',id:414};
let seen=[];
globalThis.fetch=async(url,opts)=>{
 const u=new URL(url);assert.equal(u.origin,'https://api.discogs.com');assert.equal(opts.redirect,'error');assert.match(opts.headers.Authorization,/oauth_nonce=/);
 seen.push([u.pathname,opts.method,opts.headers.Authorization]);
 if(u.pathname==='/oauth/request_token'){assert.ok(opts.headers.Authorization.includes('oauth_callback="'+encodeURIComponent(expectedCallback)+'"'));return new Response('oauth_token=pending&oauth_token_secret=flowSecret&oauth_callback_confirmed=true');}
 if(u.pathname==='/oauth/access_token'){assert.equal(opts.method,'POST');assert.match(opts.headers.Authorization,/oauth_verifier="verifier"/);return new Response('oauth_token=access&oauth_token_secret=accessSecret');}
 if(u.pathname==='/oauth/identity')return Response.json(identity);
 if(u.pathname==='/users/vinyl-user/collection/folders')return Response.json({folders:[{id:0,name:'All'},{id:9,name:'Tango'}]});
 if(u.pathname==='/users/vinyl-user/collection/folders/0/releases')return Response.json({releases:[{id:Number(u.searchParams.get('page')),folder_id:9,rating:4,notes:['private'],basic_information:{id:42,title:'Example'}}],pagination:{pages:2}});
 if(u.pathname==='/releases/42')return Response.json({id:42,tracklist:[{title:'Example track',position:'A1',duration:'6:42'}]});
 throw Error('Unexpected host call');
};
assert.equal((await go('/api/discogs/status',{},{})).status,200);
assert.deepEqual(await (await go('/api/discogs/status',{},{})).json(),{configured:false,connected:false});
assert.equal((await go('/api/discogs/status',{user:''})).status,401);
assert.equal((await go('/api/discogs/start',{method:'POST',origin:'https://other.example'})).status,403);
const home=await go('/');
assert.equal(home.headers.get('referrer-policy'),'same-origin');
assert.doesNotMatch(await home.text(),/<meta[^>]+name=["']referrer["']/i);
assert.equal((await go('/api/discogs/start',{method:'POST',origin:'null'})).status,403);
let start=await go('/api/discogs/start',{method:'POST'});
assert.equal(start.headers.get('location'),'https://www.discogs.com/oauth/authorize?oauth_token=pending');
assert.equal(start.headers.get('referrer-policy'),'no-referrer');
let pending=setCookies(start)[0];assert.ok(!pending.includes('flowSecret'));assert.match(start.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Lax/);
assert.equal((await go('/api/discogs/callback?oauth_token=bad&oauth_verifier=verifier',{cookie:pending})).headers.get('location'),'/?discogs=expired');
assert.equal((await go('/api/discogs/callback?oauth_token=pending&oauth_verifier=verifier',{cookie:pending,user:'b'})).headers.get('location'),'/?discogs=expired');
assert.equal((await go('/api/discogs/callback?denied=pending',{cookie:pending})).headers.get('location'),'/?discogs=denied');
const ok=await go('/api/discogs/callback?oauth_token=pending&oauth_verifier=verifier',{cookie:pending});
assert.equal(ok.headers.get('location'),'/?discogs=connected');
const session=setCookies(ok)[1];assert.ok(!session.includes('accessSecret'));assert.match(session,/^__Host-surco-session=/);
const status=await(await go('/api/discogs/status',{cookie:session})).json();
assert.ok(status.expiresAt>Date.now());
assert.equal(status.username,'vinyl-user');
assert.equal(status.connected,true);
assert.equal((await go('/api/discogs/collection?page=0',{cookie:session})).status,400);
assert.equal((await go('/api/discogs/collection',{cookie:session,user:'b'})).status,401);
const collection=await(await go('/api/discogs/collection?page=1',{cookie:session})).json();
assert.equal(collection.releases[0].basic_information.title,'Example');
assert.equal('notes' in collection.releases[0],false);
const release=await(await go('/api/discogs/release/42',{cookie:session})).json();
assert.equal(release.tracklist[0].position,'A1');
assert.equal((await go('/api/discogs/release/42',{cookie:session+'tampered'})).status,401);
const logout=await go('/api/discogs/logout',{method:'POST',cookie:session});
assert.equal(logout.headers.get('location'),'/?discogs=disconnected');
assert.ok(logout.headers.getSetCookie().every(c=>c.includes('Max-Age=0')));
assert.equal(seen.length,5);
console.log('OAuth flow, gated reads, CSRF protection, encrypted sessions and logout passed with mocked Discogs.');

const now=Date.now;
try {
 Date.now=()=>now()+3600001;
 assert.equal((await go('/api/discogs/collection',{cookie:session})).status,401);
 assert.equal((await go('/api/discogs/callback?oauth_token=pending&oauth_verifier=verifier',{cookie:pending})).headers.get('location'),'/?discogs=expired');
} finally {Date.now=now;}

const origin='https://takiwasi.example.org';
expectedCallback=origin+'/api/discogs/callback';
const standalone={...env,PUBLIC_ORIGIN:origin,DISCOGS_ALLOWED_USERS:'tester,Vinyl-User'};
const jar=new Map();
async function visit(path,method='GET',edit){
 const headers={origin,cookie:[...jar.values()].join('; '),'oai-authenticated-user-id':'other-user'};
 if(edit)headers['content-type']='application/json';
 const result=await worker.fetch(new Request(origin+path,{method,headers,body:edit?JSON.stringify(edit):undefined}),standalone);
 for(const cookie of result.headers.getSetCookie()){
  const pair=cookie.split(';')[0], name=pair.split('=')[0];
  if(cookie.includes('Max-Age=0'))jar.delete(name);
  else jar.set(name,pair);
 }
 return result;
}
const callback='/api/discogs/callback?oauth_token=pending&oauth_verifier=verifier';
await visit('/api/discogs/start','POST');
assert.equal((await visit(callback)).headers.get('location'),'/?discogs=connected');
assert.equal((await visit(callback)).headers.get('location'),'/?discogs=expired');
assert.equal((await visit('/api/discogs/collection?username=other-user')).status,200);
assert.equal(seen.at(-1)[0],'/users/vinyl-user/collection/folders/0/releases');

// Run the collection loader shipped in the HTML against the Worker routes.
const html=await(await visit('/')).text();
const loader=html.slice(html.indexOf('async function loadCollection()'),html.indexOf('async function initOAuth()'));
const pages=[],elements=new Map();
let loaded;
const ui={
 oauth:await(await visit('/api/discogs/status')).json(),
 AbortController,AbortSignal,request:null,abortRequest(){},message(){},
 $:id=>{if(!elements.has(id))elements.set(id,{classList:{toggle(){}}});return elements.get(id);},
 fetch:async path=>{pages.push(path);return visit(path);},
 mapRelease:r=>r.id,setRecords:rows=>{loaded=Array.from(rows);}
};
await runInNewContext(loader+';loadCollection()',ui);
assert.deepEqual(pages,['/api/discogs/collection?page=1','/api/discogs/collection?page=2','/api/discogs/folders']);
assert.deepEqual(loaded,[1,2]);
assert.deepEqual(await(await visit('/api/discogs/folders?username=other-user')).json(),{folders:[{id:9,name:'Tango'}]});
standalone.DISCOGS_ALLOWED_USERS='other-user';
assert.equal((await visit('/api/discogs/collection')).status,403);
await visit('/api/discogs/start','POST');
assert.equal((await visit(callback)).headers.get('location'),'/?discogs=forbidden');
assert.equal((await visit('/api/discogs/status')).status,200);
standalone.DISCOGS_ALLOWED_USERS='vinyl-user';
await visit('/api/discogs/start','POST');
await visit(callback);
await visit('/api/discogs/logout','POST');
assert.equal(jar.size,0);
assert.equal((await visit('/api/discogs/collection')).status,401);
assert.equal(seen.some(([path,method])=>method!=='GET'&&path!=='/oauth/access_token'),false);
console.log('Standalone callback, expiry, private access, paginated UI loading and logout passed.');

const dir=mkdtempSync(join(tmpdir(),'takiwasi-bpm-'));
const dbPath=join(dir,'test.sqlite');
const endpoint='/api/discogs/bpms/42';
const edit={track:'pos:A1',bpm:123.45};
async function login(){
 await visit('/api/discogs/start','POST');
 assert.equal((await visit(callback)).headers.get('location'),'/?discogs=connected');
}
try {
 await login();
 standalone.bpmStore=openBpmStore(dbPath);
 // Resume a pre-database session and link it to the verified account.
 assert.equal((await(await visit('/api/discogs/status')).json()).accountBpms,true);
 assert.equal((await visit(endpoint,'POST',edit)).status,200);
 assert.equal((await visit(endpoint,'POST',{...edit,bpm:351})).status,400);
 assert.deepEqual(await(await visit('/api/discogs/bpms/43')).json(),{});
 standalone.bpmStore.close();
 standalone.bpmStore=openBpmStore(dbPath);
 assert.deepEqual(await(await visit(endpoint)).json(),{'pos:A1':123.45});
 await visit('/api/discogs/logout','POST');
 assert.equal((await visit(endpoint,'POST',edit)).status,401);
 identity={username:'second',id:415};
 standalone.DISCOGS_ALLOWED_USERS='';
 await login();
 assert.deepEqual(await(await visit(endpoint+'?account_id=414')).json(),{});
 assert.equal((await visit(endpoint,'POST',{...edit,bpm:99,account_id:414})).status,200);
 await visit('/api/discogs/logout','POST');
 identity={username:'renamed',id:414};
 await login();
 assert.deepEqual(await(await visit(endpoint)).json(),{'pos:A1':123.45});
 assert.equal((await visit(endpoint,'POST',{...edit,bpm:null})).status,200);
 assert.deepEqual(await(await visit(endpoint)).json(),{});
} finally {
 standalone.bpmStore?.close();
 rmSync(dir,{recursive:true,force:true});
}
console.log('SQLite BPM verified across restart, account switches, rename, update validation and deletion.');

const production={PUBLIC_ORIGIN:'https://vinilos.example.org',NODE_ENV:'production'};
const publicPage=(path,method='GET',config=production)=>worker.fetch(new Request('https://alias.example.org'+path,{method}),config);
const homePage=await publicPage('/');
const markup=await homePage.text();
assert.equal(homePage.headers.get('x-robots-tag'),null);
assert.ok(markup.includes('rel="canonical" href="https://vinilos.example.org/"'));
const structured=JSON.parse(markup.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
assert.equal(structured.url,production.PUBLIC_ORIGIN+'/');
assert.equal(structured.name,'Takiwasi');
assert.match(await(await publicPage('/robots.txt')).text(),/Sitemap: https:\/\/vinilos.example.org\/sitemap.xml/);
const sitemap=await(await publicPage('/sitemap.xml')).text();
assert.equal(sitemap.match(/<loc>/g).length,1);
assert.ok(sitemap.includes('<loc>'+production.PUBLIC_ORIGIN+'/</loc>'));
for(const path of ['/?discogs=connected','/api/discogs/status','/api/discogs/collection','/no-existe']){
 assert.equal((await publicPage(path)).headers.get('x-robots-tag'),'noindex');
}
const dev={PUBLIC_ORIGIN:'http://localhost:3000'};
assert.equal((await publicPage('/','GET',dev)).headers.get('x-robots-tag'),'noindex');
assert.equal((await publicPage('/sitemap.xml','GET',dev)).status,404);
for(const [path,type] of [['/compartir.png','image/png'],['/favicon.svg','image/svg+xml']]){
 const asset=await publicPage(path);
 assert.equal(asset.headers.get('content-type'),type);
 assert.ok((await asset.arrayBuffer()).byteLength>0);
 assert.equal(await(await publicPage(path,'HEAD')).text(),'');
}
console.log('SEO verificado en producción y desarrollo, incluidas las rutas privadas.');
