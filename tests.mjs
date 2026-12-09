import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const script=readFileSync(new URL('./src/index.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0];
new Function(script);
const pure=script.slice(0,script.indexOf('function el(tag'));
const ctx={URL};runInNewContext(pure+'; this.p={parseCSV,mapRelease,normalized,coverUrl,listenUrl,bpmOf,trackRows,csvCell,bpmCsv};',ctx);
const {parseCSV,mapRelease,normalized,coverUrl,listenUrl,bpmOf,trackRows,csvCell,bpmCsv}=ctx.p;
const [a,b]=parseCSV('\uFEFFArtist,Title,Label,Released,Format,release_id\r\nA,"Hola, ""Luna""",S,1986,Vinyl,10\r\nB,"Línea\nNueva",,0,CD,11');
assert.equal(a.title,'Hola, "Luna"');assert.equal(a.year,1986);assert.equal(b.title,'Línea\nNueva');assert.equal(b.id,'11');
assert.equal(parseCSV('Artista;Título;Año\nA;Día;1982')[0].year,1982);
assert.throws(()=>parseCSV('Author,name\nA,B'),/Title/);
assert.throws(()=>parseCSV('Title\n"x'),/comilla/);
assert.equal(normalized(' Órbita '),'orbita');
assert.equal(coverUrl('https://i.discogs.com/a.jpeg'),'https://i.discogs.com/a.jpeg');
assert.equal(coverUrl('https://i.discogs.com.evil.example/a.jpeg'),'');
const r=mapRelease({basic_information:{id:9,title:'Track',artists:[{name:'DJ'}],labels:[{name:'Label'}],formats:[{name:'Vinyl'}],year:1992,cover_image:'https://i.discogs.com/test'}},0);
assert.equal(r.artist,'DJ');assert.equal(r.id,'9');assert.equal(r.cover,'https://i.discogs.com/test');

assert.equal(bpmOf('124,5'),124.5);
assert.equal(bpmOf(112),112);
assert.equal(bpmOf('n/a'),null);
assert.equal(bpmOf(351),null);
assert.equal(bpmOf(''),null);
const tracks=trackRows([{type_:'heading',title:'Lado A'},{type_:'track',title:'Original Mix',position:'A1',duration:'6:21',artists:[{name:'Test'}]},{type_:'index',title:'Suite',sub_tracks:[{title:'Parte I',position:'B1.1',duration:'3:11',bpm:115},{title:'Parte II',position:'B1.2'}]}]);
assert.equal(tracks.length,5);
assert.equal(tracks[0].heading,true);
assert.equal(tracks[1].position,'A1');
assert.equal(tracks[1].artist,'Test');
assert.equal(tracks[1].duration,'6:21');
assert.equal(tracks[1].bpm,null);
assert.equal(tracks[2].heading,true);
assert.equal(tracks[3].position,'B1.1');
assert.equal(tracks[3].bpm,115);
assert.equal(tracks[4].duration,'');
assert.equal(csvCell('Hola, "Luna"'),'"Hola, ""Luna"""');
assert.equal(csvCell('=HYPERLINK("x")'),'"\'=HYPERLINK(""x"")"');
assert.equal(csvCell('+1'),"'+1");
assert.equal(csvCell('-2'),"'-2");
assert.equal(csvCell('@cmd'),"'@cmd");
assert.equal(csvCell('Línea\nNueva'),'Línea Nueva');
const csv=bpmCsv([{edition:'Disco, Uno',artist:'DJ "X"',track:'=Peligro',position:'A1',bpm:123}]);
assert.ok(csv.startsWith('Edición,Artista,Pista,Posición,BPM\r\n'));
assert.match(csv,/"Disco, Uno"/);
assert.match(csv,/"DJ ""X"""/);
assert.ok(csv.includes("'=Peligro"));
assert.equal(listenUrl('https://example.org/video'),'https://example.org/video');
assert.equal(listenUrl('http://example.org/video'),'');
assert.equal(listenUrl('javascript:alert(1)'),'');
const linkCtx={el:(tag,cls)=>({tag,cls,children:[],append(...items){this.children.push(...items);}})};
runInNewContext(script.slice(script.indexOf('function trackSearchLinks'),script.indexOf('function renderTrackTable'))+';this.t=trackSearchLinks;',linkCtx);
const links=linkCtx.t('DJ Test','Track & One');
assert.equal(links.children.length,2);
assert.ok(links.children.every(link=>link.href.startsWith('https://')));
assert.ok(links.children[0].href.includes(encodeURIComponent('DJ Test Track & One')));
assert.match(links.children[0].title,/búsqueda/);
assert.ok(linkCtx.t('','Only title').children[1].href.includes(encodeURIComponent('Only title')));
const fields={'mibpm-search':'','mibpm-min':'115','mibpm-max':'125','mibpm-sort':'bpm-asc'};
const bpmCtx={
 records:[{id:'42',title:'Disco',artist:'Artista'}],
 releaseCache:new Map([['42',{data:{tracklist:[{title:'Tema',position:'A1'}]}}]]),
 bpmEntries:[{release:'42',track:'pos:A1',bpm:120},{release:'9',track:'pos:B2',bpm:130,title:'',artist:'',position:''}],
 normalized,bpmOf,collator:new Intl.Collator('es'),
 $:id=>({value:fields[id]??''}),
 trackRows:()=>[{title:'Tema',position:'A1'}]
};
runInNewContext(script.slice(script.indexOf('function findRecord'),script.indexOf('function renderMibpm'))+';this.v={entryView,filteredBpm};',bpmCtx);
assert.deepEqual(JSON.parse(JSON.stringify(bpmCtx.v.entryView(bpmCtx.bpmEntries[0]))),{release:'42',record:bpmCtx.records[0],edition:'Disco',artist:'Artista',track:'Tema',position:'A1',bpm:120});
const orphan=bpmCtx.v.entryView(bpmCtx.bpmEntries[1]);
assert.equal(orphan.edition,'Edición 9');
assert.equal(orphan.track,'Posición B2');
assert.equal(orphan.artist,'');
assert.deepEqual(bpmCtx.v.filteredBpm().map(row=>row.bpm),[120]);
fields['mibpm-max']='';fields['mibpm-sort']='bpm-desc';
assert.deepEqual(bpmCtx.v.filteredBpm().map(row=>row.bpm),[130,120]);
console.log('27 checks passed (CSV, metadata mapping, track positions and BPM).');

// Exercise the actual BPM input handlers across track and release changes.
const values=new Map(),inputs=[];
function element(tag){
 const item={append(){},replaceChildren(){},setAttribute(){},removeAttribute(){},
  addEventListener(event,fn){this[event]=fn;}};
 if(tag==='input')inputs.push(item);
 return item;
}
const bpmUI={bpmOf,el:element,$:element,localStorage:{
 getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)
}};
runInNewContext(script.slice(script.indexOf('function localBpmKey'),script.indexOf('function showRelease')),bpmUI);
function field(id,position){
 bpmUI.renderTrackTable({id},[{title:'Pista',key:position,position,bpm:null}]);
 return inputs.at(-1);
}
const input=field('42','A1');
input.value='122,5';input.change();
assert.equal(field('42','A1').value,'122.5');
assert.equal(field('43','A1').value,'');
assert.equal(field('42','B1').value,'');
input.value='';input.change();
assert.equal(values.size,0);
console.log('Local BPM edit, persistence, isolation and deletion passed.');

let savedRequest;
bpmUI.fetch=async(path,options)=>{
 savedRequest={path,edit:JSON.parse(options.body)};
 return {ok:true};
};
const notes={'pos:A1':126};
bpmUI.renderTrackTable({id:'42'},[{title:'Pista',key:'0',position:'A1',bpm:null}],notes);
const personalField=inputs.at(-1);
assert.equal(personalField.value,126);
personalField.value='128,5';
await personalField.change();
assert.deepEqual(savedRequest,{path:'/api/discogs/bpms/42',edit:{track:'pos:A1',bpm:128.5,title:'Pista',position:'A1'}});
assert.equal(notes['pos:A1'],128.5);
assert.equal(values.size,0);
console.log('Account BPM field loads and writes the release annotation.');

const flipSource=script.slice(script.indexOf('async function flipSleeve'),script.indexOf('function renderCards'));
const face={dataset:{},replaceChildren(img){this.img=img;}};
const attrs=new Set();
const card={isConnected:true,hasAttribute:k=>attrs.has(k),setAttribute:k=>attrs.add(k),removeAttribute:k=>attrs.delete(k),querySelector:()=>face};
const flipUI={card,record:{id:'42',title:'Edición'},oauth:{connected:true},releaseCache:new Map(),coverUrl,idOf:String,AbortSignal,el:()=>({}),
 fetch:async()=>Response.json({id:42,secondaryImage:'https://i.discogs.com/back.jpg'})};
await runInNewContext(flipSource+';flipSleeve(card,record)',flipUI);
assert.ok(attrs.has('data-back'));
assert.equal(face.img.src,'https://i.discogs.com/back.jpg');
await flipUI.flipSleeve(card,flipUI.record);
assert.equal(attrs.has('data-back'),false);
delete face.dataset.ready;
flipUI.releaseCache.get('42').data.secondaryImage='';
await flipUI.flipSleeve(card,flipUI.record);
assert.match(face.textContent,/no tiene una contraportada/);
console.log('Giro, imagen secundaria y edición sin imagen verificados.');

const facetUI={};
runInNewContext(script.slice(script.indexOf('function facetValues'),script.indexOf('function buildFilters')),facetUI);
const copy=mapRelease({folder_id:9,rating:4,basic_information:{id:42,title:'Disco',genres:['Latin'],styles:['Tango','Milonga'],artists:[{name:'Trío, Sur'}]}},0,new Map([[9,'Mis tangos']]));
assert.equal(facetUI.matchesFacets(copy,[['folder','Mis tangos'],['artists','Trío, Sur'],['styles','Milonga'],['rating','4 ★']]),true);
assert.equal(facetUI.matchesFacets(copy,[['folder','Otra carpeta']]),false);
const [csvCopy]=parseCSV('Title,CollectionFolder,Genre,Style,Rating\nDisco,Mis tangos,Latin,Tango,5');
assert.equal(facetUI.matchesFacets(csvCopy,[['folder','Mis tangos'],['genres','Latin'],['rating','5 ★']]),true);
console.log('Filtros combinados de carpeta, metadatos y valoración verificados en API y CSV.');
