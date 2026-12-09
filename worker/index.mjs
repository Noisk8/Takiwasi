
const HOST='https://surco-estanteria-vinilos.springyhorse7.chatgpt.site';
const API='https://api.discogs.com';
const CALLBACK='/api/discogs/callback';
const SESSION='__Host-surco-session';
const REQUEST='__Host-surco-oauth';
const UA='Takiwasi/1.2';
const SECONDS=3600;
const enc=new TextEncoder(),dec=new TextDecoder();
const encode64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const percent=s=>encodeURIComponent(String(s)).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const validUser=s=>typeof s==='string'&&/^[a-z0-9_.-]{1,40}$/i.test(s);
const validToken=s=>typeof s==='string'&&/^[a-z0-9_-]{1,256}$/i.test(s);
const bodyText=(s,n=180)=>typeof s==='string'?s.slice(0,n):'';
const take=(a,n)=>Array.isArray(a)?a.slice(0,n):[];
const value=(a,n)=>take(a,n).map(x=>bodyText(x)).filter(Boolean);
const sessionKey=env=>env.TAKIWASI_SESSION_KEY ?? env.SURCO_SESSION_KEY;
const configured=e=>!!(e.DISCOGS_CONSUMER_KEY&&e.DISCOGS_CONSUMER_SECRET&&/^[a-z0-9_-]{43}$/i.test(sessionKey(e)??''));
function allowed(env,username){
 const names=env.DISCOGS_ALLOWED_USERS?.trim();
 return !names || names.split(',').some(name=>name.trim().toLowerCase()===username.toLowerCase());
}
const paramsOf=req=>new URL(req.url).searchParams;
function baseHeaders(){
 return new Headers({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'});
}
function json(data,status=200){
 const headers=baseHeaders();headers.set('Content-Type','application/json; charset=utf-8');
 return new Response(JSON.stringify(data),{headers,status});
}
function redirect(dest,cookies=[]){
 const headers=baseHeaders();headers.set('Location',dest);
 for(const c of cookies)headers.append('Set-Cookie',c);
 return new Response(null,{headers,status:303});
}
function cookie(name,value,age){return name+'='+value+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax';}
function readCookie(req,name){
 const prefix=name+'=';
 return (req.headers.get('cookie')??'').split(';').map(s=>s.trim()).find(s=>s.startsWith(prefix))?.slice(prefix.length)??'';
}
async function cookieKey(env){return crypto.subtle.importKey('raw',decode64(sessionKey(env)),{name:'AES-GCM'},false,['encrypt','decrypt']);}
async function seal(env,name,data){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},await cookieKey(env),enc.encode(JSON.stringify(data)));
 return encode64(iv)+'.'+encode64(new Uint8Array(cipher));
}
async function unseal(env,req,name,user){
 const raw=readCookie(req,name);
 if(!raw||raw.length>3900||!/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/.test(raw))return null;
 try{
  const [iv,cipher]=raw.split('.').map(decode64);
  const data=JSON.parse(dec.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},await cookieKey(env),cipher)));
  if(data.user!==user||!Number.isSafeInteger(data.exp)||Date.now()>=data.exp)return null;
  return data;
 }catch{return null;}
}
function author(env,oauth,secret){
 const fields={oauth_consumer_key:env.DISCOGS_CONSUMER_KEY,oauth_signature_method:'PLAINTEXT',
  oauth_timestamp:Math.floor(Date.now()/1000),oauth_nonce:encode64(crypto.getRandomValues(new Uint8Array(20))),oauth_version:'1.0',
  ...oauth,oauth_signature:percent(env.DISCOGS_CONSUMER_SECRET)+'&'+percent(secret??'')};
 return 'OAuth '+Object.entries(fields).map(([k,v])=>k+'="'+percent(v)+'"').join(', ');
}
function discogs(env,path,options={}){
 const {method='GET',oauth={},secret=''}=options;
 const headers={'User-Agent':UA,'Authorization':author(env,oauth,secret),'Accept':path.startsWith('/oauth/')?'*/*':'application/json'};
 if(method==='POST')headers['Content-Type']='application/x-www-form-urlencoded';
 return fetch(API+path,{method,headers,redirect:'error',cache:'no-store',...(method==='POST'?{body:''}:{}),signal:AbortSignal.timeout(11000)});
}
async function requestFields(response){
 if(!response.ok)throw new Error('OAuth exchange failed');
 const text=await response.text();
 if(text.length>4096)throw new Error('Unexpected OAuth response');
 return new URLSearchParams(text);
}
function projectRelease(d){
 const names=(a)=>take(a,30).map(x=>({name:bodyText(x?.name)}));
 function tracks(a,depth=0){
  return depth>3?[]:take(a,500).filter(x=>x&&typeof x==='object').map(t=>({
   type_:bodyText(t.type_,12),title:bodyText(t.title),position:bodyText(t.position,30),duration:bodyText(t.duration,16),artists:names(t.artists),
   bpm:typeof t.bpm==='number'?t.bpm:bodyText(t.bpm,8),sub_tracks:tracks(t.sub_tracks,depth+1)
  }));
 }
 const images=take(d.images,100);
 const front=images.find(image=>image?.type==='primary');
 const secondary=images.find(image=>image?.type==='secondary' && image.uri && image.uri!==front?.uri);
 const identifiers=take(d.identifiers,100).filter(x=>x&&typeof x==='object');
 const pick=pattern=>identifiers.filter(x=>pattern.test(String(x.type??''))).map(x=>bodyText(x.value,140)).filter(Boolean).slice(0,10);
 return {id:d.id,secondaryImage:bodyText(secondary?.uri,2000),country:bodyText(d.country,60),genres:value(d.genres,20),styles:value(d.styles,30),
  labels:take(d.labels,30).map(x=>({name:bodyText(x?.name),catno:bodyText(x?.catno,60)})),
  notes:bodyText(d.notes,1400),tracklist:tracks(d.tracklist),
  videos:take(d.videos,50).filter(v=>v&&typeof v==='object').map(v=>({uri:bodyText(v.uri,2000),title:bodyText(v.title,180)})).filter(v=>/^https:\/\//i.test(v.uri)),
  barcodes:pick(/barcode/i),runouts:pick(/runout|matrix/i)};
}
function projectCollection(d){
 const names=a=>take(a,16).map(x=>({name:bodyText(x?.name)}));
 return {pagination:{pages:Number(d.pagination?.pages)||1},releases:take(d.releases,100).map(x=>{
  const b=x?.basic_information??{};
  return {id:x?.id,folder_id:x?.folder_id,rating:x?.rating,date_added:bodyText(x?.date_added,32),basic_information:{genres:value(b.genres,30),styles:value(b.styles,60),id:b.id,title:bodyText(b.title),year:b.year,artists:names(b.artists),labels:names(b.labels),formats:names(b.formats),cover_image:bodyText(b.cover_image,1500),thumb:bodyText(b.thumb,1500)}};
 })};
}
function projectWishlist(d){
 return {pagination:{pages:Number(d.pagination?.pages)||1},items:take(d.wishes,100).map(x=>{
  const b=x?.basic_information??{};
  const first=a=>Array.isArray(a)&&a[0]?.name?bodyText(a[0].name):'';
  return {id:b.id??x?.id,date_added:bodyText(x?.date_added,32),notes:bodyText(x?.notes,500),title:bodyText(b.title),year:b.year,
   artist:first(b.artists),label:first(b.labels),format:first(b.formats),cover:bodyText(b.cover_image,1500)||bodyText(b.thumb,1500)};
 }).filter(x=>x.id)};
}
function projectSearch(d){
 return {pagination:{pages:Number(d.pagination?.pages)||1},results:take(d.results,50).map(x=>({
  id:Number(x?.id)||0,title:bodyText(x?.title),year:x?.year,artist:bodyText(x?.artist),label:bodyText(x?.label,180),
  format:bodyText(x?.format,180),catno:bodyText(x?.catno,60),cover:bodyText(x?.cover_image,1500)||bodyText(x?.thumb,1500)
 })).filter(x=>Number.isSafeInteger(x.id)&&x.id>0)};
}
function validPlaylists(input){
 if(!Array.isArray(input)||input.length>100)throw Error('Listas inválidas.');
 const ids=new Set();
 return input.map(p=>{
  const id=typeof p?.id==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/i.test(p.id)?p.id:'';
  const name=bodyText(p?.name,80).trim();
  if(!id||!name||ids.has(id))throw Error('Lista inválida.');
  ids.add(id);
  const tracks=Array.isArray(p.tracks)?p.tracks.slice(0,500).map(t=>{
   const release=typeof t?.release==='string'&&/^[1-9][0-9]{0,11}$/.test(t.release)?t.release:'';
   const track=typeof t?.track==='string'&&t.track.trim()&&t.track.length<=256?t.track:'';
   if(!release||!track)throw Error('Pista inválida.');
   return {release,track,title:bodyText(t.title),artist:bodyText(t.artist),position:bodyText(t.position,30)};
  }):[];
  return {id,name,tracks};
 });
}
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname;
 const host=new URL(env.PUBLIC_ORIGIN || HOST).origin;
 const publicSite=host.startsWith('https://') && (env.NODE_ENV==='production' || !env.PUBLIC_ORIGIN);
 const read=req.method==='GET'||req.method==='HEAD';
 if(read && Object.hasOwn(PWA,path)){
  const png=path.endsWith('.png');
  const type=png?'image/png':{'/manifest.webmanifest':'application/manifest+json','/sw.js':'text/javascript','/offline.html':'text/html; charset=utf-8'}[path];
  const headers={'Content-Type':type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'};
  const body=req.method==='HEAD'?null:png?Uint8Array.from(atob(PWA[path]),c=>c.charCodeAt(0)):PWA[path];
  return new Response(body,{headers});
 }
 if(read && ['/robots.txt','/sitemap.xml','/favicon.svg','/compartir.png'].includes(path)){
  const headers=new Headers({'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=3600'});
  let content;
  if(path==='/robots.txt'){
   headers.set('Content-Type','text/plain; charset=utf-8');
   content=publicSite?'User-agent: *\nAllow: /\nSitemap: '+host+'/sitemap.xml\n':'User-agent: *\nDisallow: /\n';
  }else if(path==='/sitemap.xml'){
   if(!publicSite)return json({error:'No encontrado.'},404);
   headers.set('Content-Type','application/xml; charset=utf-8');
   content='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>'+host+'/</loc></url></urlset>';
  }else if(path==='/favicon.svg'){
   headers.set('Content-Type','image/svg+xml');
   content=ICON;
  }else{
   headers.set('Content-Type','image/png');
   if(req.method==='GET')content=Uint8Array.from(atob(PREVIEW),c=>c.charCodeAt(0));
  }
  return new Response(req.method==='HEAD'?null:content,{headers});
 }
 if(path==='/'&&read){
  const headers=baseHeaders();
  // Same-origin form POSTs need their Origin for the CSRF check.
  headers.set('Referrer-Policy','same-origin');
  headers.set('content-type','text/html; charset=utf-8');headers.set('X-Frame-Options','SAMEORIGIN');
  if(publicSite && !url.searchParams.has('discogs'))headers.delete('X-Robots-Tag');
  return new Response(req.method==='HEAD'?null:HTML.replaceAll('__PUBLIC_ORIGIN__',()=>host),{headers});
 }
 if(!path.startsWith('/api/discogs/'))return json({error:'No encontrado.'},404);
 // Standalone sessions authenticate through the sealed Discogs cookies.
 const user=env.PUBLIC_ORIGIN ? 'discogs-oauth' : req.headers.get('oai-authenticated-user-id')??'';
 if(!user)return json({error:'Abre el sitio desde tu cuenta de ChatGPT.'},401);
 if(path==='/api/discogs/status'&&req.method==='GET'){
  if(!configured(env))return json({configured:false,connected:false});
  const s=await unseal(env,req,SESSION,user);
  if(!s || !allowed(env,s.username))return json({configured:true,connected:false});
  const status=json({configured:true,connected:true,username:s.username,expiresAt:s.exp,accountBpms:!!env.bpmStore});
  // Sessions issued before account storage lack the immutable Discogs id.
  if(env.bpmStore && !s.id){
   try{
    const response=await discogs(env,'/oauth/identity',{oauth:{oauth_token:s.access},secret:s.secret});
    if(!response.ok)return json({error:'Vuelve a conectar Discogs para activar tus BPM.'},401);
    const identity=await response.json();
    if(identity.username!==s.username||!Number.isSafeInteger(identity.id)||identity.id<=0)return json({error:'Vuelve a conectar Discogs.'},401);
    await env.bpmStore.ensureAccount(identity.id,s.username);
    const sealed=await seal(env,SESSION,{...s,id:identity.id});
    status.headers.append('Set-Cookie',cookie(SESSION,sealed,Math.max(0,Math.floor((s.exp-Date.now())/1000))));
   }catch{return json({error:'No se pudo verificar tu identidad en Discogs.'},503);}
  }
  return status;
 }
 if(url.origin!==host)return json({error:'Abre Takiwasi en su dirección publicada.'},400);
 if(['POST','PUT'].includes(req.method)&&req.headers.get('origin')!==host)return json({error:'Solicitud de otro origen.'},403);
 if(path==='/api/discogs/logout'&&req.method==='POST')return redirect('/?discogs=disconnected',[cookie(SESSION,'',0),cookie(REQUEST,'',0)]);
 if(path==='/api/discogs/start'&&req.method==='POST'){
  if(!configured(env))return redirect('/?discogs=setup');
  try{
   const f=await requestFields(await discogs(env,'/oauth/request_token',{oauth:{oauth_callback:host+CALLBACK}}));
   const token=f.get('oauth_token'),secret=f.get('oauth_token_secret');
   if(!validToken(token)||!validToken(secret)||f.get('oauth_callback_confirmed')!=='true')throw Error('Request not confirmed');
   const sealed=await seal(env,REQUEST,{user,token,secret,exp:Date.now()+10*60*1000});
   return redirect('https://www.discogs.com/oauth/authorize?oauth_token='+percent(token),[cookie(REQUEST,sealed,600)]);
  }catch{return redirect('/?discogs=error',[cookie(REQUEST,'',0)]);}
 }
 if(path===CALLBACK&&req.method==='GET'){
  const cleared=cookie(REQUEST,'',0);
  if(!configured(env))return redirect('/?discogs=setup',[cleared]);
  if(paramsOf(req).has('denied'))return redirect('/?discogs=denied',[cleared]);
  const pending=await unseal(env,req,REQUEST,user);
  const token=url.searchParams.get('oauth_token'),verifier=url.searchParams.get('oauth_verifier');
  if(!pending||!validToken(token)||!validToken(verifier)||pending.token!==token)return redirect('/?discogs=expired',[cleared]);
  try{
   const f=await requestFields(await discogs(env,'/oauth/access_token',{method:'POST',oauth:{oauth_token:pending.token,oauth_verifier:verifier},secret:pending.secret}));
   const access=f.get('oauth_token'),secret=f.get('oauth_token_secret');
   if(!validToken(access)||!validToken(secret))throw Error('Invalid access token');
   const identity=await discogs(env,'/oauth/identity',{oauth:{oauth_token:access},secret});
   if(!identity.ok)throw Error('No identity');
   const {username,id}=await identity.json();if(!validUser(username))throw Error('No username');
   if(!allowed(env,username))return redirect('/?discogs=forbidden',[cleared,cookie(SESSION,'',0)]);
   if(env.bpmStore){
    if(!Number.isSafeInteger(id)||id<=0)throw Error('Invalid Discogs identity');
    await env.bpmStore.ensureAccount(id,username);
   }
   const sealed=await seal(env,SESSION,{user,access,secret,username,id:env.bpmStore?id:undefined,exp:Date.now()+SECONDS*1000});
   return redirect('/?discogs=connected',[cleared,cookie(SESSION,sealed,SECONDS)]);
  }catch{return redirect('/?discogs=error',[cleared]);}
 }
 const isCollection=path==='/api/discogs/collection';
 const isFolders=path==='/api/discogs/folders';
 const isWishlist=path==='/api/discogs/wishlist';
 const isSearch=path==='/api/discogs/search';
 const release=/^\/api\/discogs\/release\/([0-9]{1,12})$/.exec(path);
 const bpms=/^\/api\/discogs\/bpms\/([1-9][0-9]{0,11})$/.exec(path);
 const bpmRequest=env.bpmStore && bpms && ['GET','POST'].includes(req.method);
 const entriesRequest=env.bpmStore && path==='/api/discogs/bpm-entries' && req.method==='GET';
 const playlistsRequest=env.bpmStore && path==='/api/discogs/playlists' && ['GET','PUT'].includes(req.method);
 const readRequest=req.method==='GET' && (isCollection||isFolders||isWishlist||isSearch||release);
 if(!readRequest && !bpmRequest && !entriesRequest && !playlistsRequest)return json({error:'No encontrado.'},404);
 if(!configured(env))return json({error:'El acceso con Discogs aún no está configurado.'},503);
 const s=await unseal(env,req,SESSION,user);
 if(!s||!validUser(s.username)||!validToken(s.access)||!validToken(s.secret))return json({error:'Conecta tu cuenta de Discogs para continuar.'},401);
 if(!allowed(env,s.username))return json({error:'Esta cuenta no tiene acceso a Takiwasi.'},403);
 if(entriesRequest||playlistsRequest){
  if(!Number.isSafeInteger(s.id)||s.id<=0)return json({error:'Desconecta y vuelve a conectar Discogs para activar tus datos por cuenta.'},409);
  if(entriesRequest)return json({entries:await env.bpmStore.entries(s.id)});
  if(req.method==='GET')return json({playlists:await env.bpmStore.playlists(s.id)});
  if(req.headers.get('content-type')!=='application/json')return json({error:'Se requiere JSON.'},415);
  const payload=await req.json().catch(()=>null);
  let list;
  try{list=validPlaylists(payload?.playlists);}catch{return json({error:'Listas inválidas.'},400);}
  await env.bpmStore.savePlaylists(s.id,list);
  return json({saved:true});
 }
 if(bpmRequest){
  if(!Number.isSafeInteger(s.id)||s.id<=0)return json({error:'Desconecta y vuelve a conectar Discogs para activar tus BPM por cuenta.'},409);
  const releaseId=bpms[1];
  if(req.method==='GET')return json(await env.bpmStore.list(s.id,releaseId));
  if(req.headers.get('content-type')!=='application/json')return json({error:'Se requiere JSON.'},415);
  const edit=await req.json().catch(()=>null);
  if(!edit || typeof edit.track!=='string' || !edit.track.trim() || edit.track.length>256 ||
     !(edit.bpm===null || (typeof edit.bpm==='number' && edit.bpm>=20 && edit.bpm<=350 &&
       /^\d+(?:\.\d{1,2})?$/.test(String(edit.bpm)))))return json({error:'Pista o BPM inválido.'},400);
  await env.bpmStore.save(s.id,releaseId,edit.track,edit.bpm,{title:bodyText(edit.title,180),artist:bodyText(edit.artist,180),position:bodyText(edit.position,30)});
  return json({saved:true});
 }
 const page=Number(url.searchParams.get('page')??1);
 if((isCollection||isWishlist||isSearch)&&(!Number.isSafeInteger(page)||page<1))return json({error:'Página fuera de rango.'},400);
 let upstream;
 if(isFolders)upstream='/users/'+percent(s.username)+'/collection/folders';
 else if(isCollection)upstream='/users/'+percent(s.username)+'/collection/folders/0/releases?per_page=100&page='+page;
 else if(isWishlist)upstream='/users/'+percent(s.username)+'/wishlist?per_page=100&page='+page+'&sort=added&sort_order=desc';
 else if(isSearch){
  const type=url.searchParams.get('type')??'q';
  const q=bodyText(url.searchParams.get('q')??'',200).trim();
  if(!q)return json({error:'Escribe un número de catálogo, código de barras o matriz.'},400);
  const param=type==='barcode'?'barcode':type==='catno'?'catno':'q';
  upstream='/database/search?'+param+'='+encodeURIComponent(q)+'&per_page=25&page='+page;
 }else upstream='/releases/'+release[1];
 try{
  const response=await discogs(env,upstream,{oauth:{oauth_token:s.access},secret:s.secret});
  const messages={401:'La autorización venció o fue revocada. Desconecta y vuelve a conectar Discogs.',403:'Discogs no autorizó esta consulta.',404:'Discogs no encontró ese recurso.',429:'Discogs limitó temporalmente las consultas. Intenta más tarde.'};
  if(!response.ok)return json({error:messages[response.status]??'Discogs no pudo completar la consulta.'},messages[response.status]?response.status:502);
  const d=await response.json();
  if(isFolders){
   if(!Array.isArray(d.folders))return json({error:'No se pudieron leer las carpetas.'},502);
   return json({folders:d.folders.filter(f=>Number.isSafeInteger(f?.id)&&f.id>0).map(f=>({id:f.id,name:bodyText(f.name)}))});
  }
  if(isCollection&&!Array.isArray(d.releases))return json({error:'Respuesta inesperada de Discogs.'},502);
  if(isWishlist&&!Array.isArray(d.wishes))return json({error:'Respuesta inesperada de Discogs.'},502);
  if(isSearch&&!Array.isArray(d.results))return json({error:'Respuesta inesperada de Discogs.'},502);
  if(isCollection)return json(projectCollection(d));
  if(isWishlist)return json(projectWishlist(d));
  if(isSearch)return json(projectSearch(d));
  return json(projectRelease(d));
 }catch{return json({error:'No se pudo consultar Discogs. Intenta de nuevo.'},502);}
}};
