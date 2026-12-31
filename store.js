/* Keeps every entry and file on this device (IndexedDB). Nothing is sent anywhere. */
(()=>{
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const opened=new Promise((ok,no)=>{
  const r=indexedDB.open('notebook-2027',1);
  r.onupgradeneeded=()=>{r.result.createObjectStore('docs');r.result.createObjectStore('files')};
  r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
});
async function tx(stores,mode,fn){
  const d=await opened,t=d.transaction(stores,mode);
  const end=new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=t.onerror=()=>no(t.error)});
  const out=await fn(t);await end;return out;
}
const all=(s)=>tx([s],'readonly',async t=>{const o=t.objectStore(s),[k,v]=await Promise.all([req(o.getAllKeys()),req(o.getAll())]);return k.map((x,i)=>[x,v[i]])});
const urls={},toBlob=f=>new Blob([f.data],{type:f.type});
const filesIn=all('files').then(l=>l.forEach(([id,f])=>urls[id]=URL.createObjectURL(toBlob(f))));
const fail=e=>{throw {code:e?.name==='QuotaExceededError'?'quota_exceeded':'unavailable',message:e?.message||'Storage error'}};
const db={
  doc:p=>({set:v=>tx(['docs'],'readwrite',t=>req(t.objectStore('docs').put(v,p))).catch(fail)}),
  collection:c=>({onSnapshot(next,error){
    Promise.all([all('docs'),filesIn]).then(([l])=>next({metadata:{fromCache:false},docs:l.filter(([k])=>k.startsWith(c+'/')).map(([k,v])=>({id:k.slice(c.length+1),data:()=>v}))})).catch(e=>error?.(e));
  }})
};
const assets={
  async upload(b){
    const id='f'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),f={type:b.type,data:await b.arrayBuffer()};
    await tx(['files'],'readwrite',t=>req(t.objectStore('files').put(f,id))).catch(fail);
    urls[id]=URL.createObjectURL(b);navigator.storage?.persist?.();return {id};
  },
  delete:id=>tx(['files'],'readwrite',t=>req(t.objectStore('files').delete(id))).then(()=>{URL.revokeObjectURL(urls[id]);delete urls[id]})
};
window.claude={use:async n=>{try{await opened}catch(e){return null}return n==='db'?db:n==='assets'?assets:null}};
/* backup file: NB27, 12-digit header length, JSON header, then the files one after another */
window.nbStore={
  url:id=>urls[id]||'',
  cover:async()=>{await filesIn;return urls.cover},
  async setCover(b){
    const im=new Image(),u=URL.createObjectURL(b);im.src=u;await im.decode();
    const f={type:b.type,data:await b.arrayBuffer()};
    await tx(['files'],'readwrite',t=>req(t.objectStore('files').put(f,'cover')));
    if(urls.cover)URL.revokeObjectURL(urls.cover);return urls.cover=u;
  },
  lastBackup:()=>+localStorage.getItem('nb-backup')||0,
  async pack(){
    const docs=await all('docs'),files=await all('files');
    const head=new TextEncoder().encode(JSON.stringify({made:new Date().toISOString(),docs,files:files.map(([id,f])=>({id,type:f.type,size:f.data.byteLength}))}));
    return new File(['NB27'+String(head.length).padStart(12,'0'),head,...files.map(([,f])=>f.data)],'Notebook-2027-'+new Date().toISOString().slice(0,10)+'.nb27',{type:'application/octet-stream'});
  },
  async hand(f){
    if(navigator.canShare?.({files:[f]}))await navigator.share({files:[f]});
    else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
    localStorage.setItem('nb-backup',Date.now());
  },
  async open(f){
    if(await f.slice(0,4).text()!=='NB27')throw Error('format');
    const n=+await f.slice(4,16).text(),h=JSON.parse(await f.slice(16,16+n).text());let at=16+n;
    if(!Array.isArray(h.docs)||!Array.isArray(h.files))throw Error('format');
    if(f.size!==at+h.files.reduce((a,x)=>a+x.size,0))throw Error('incomplete');
    for(const x of h.files){x.part=f.slice(at,at+x.size);at+=x.size}
    return h;
  },
  async load(h){
    const files=[];for(const x of h.files)files.push([x.id,{type:x.type,data:await x.part.arrayBuffer()}]);
    await tx(['docs','files'],'readwrite',async t=>{
      const d=t.objectStore('docs'),f=t.objectStore('files');d.clear();f.clear();
      h.docs.forEach(([k,v])=>d.put(v,k));files.forEach(([k,v])=>f.put(v,k));
    });
    localStorage.setItem('nb-backup',Date.parse(h.made)||Date.now());
  }
};
navigator.storage?.persist?.();
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
})();
