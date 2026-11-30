// Mirrors localStorage "burner.*" keys to the bridge (burner_bridge.py /store) so settings survive a
// different browser profile (the fullscreen app has its own). Runs first and synchronously.
// The bridge wins for keys it has; keys only this browser has are uploaded (that is the migration).
// Without a bridge (GitHub Pages, file://) it does nothing and localStorage works as before.
(()=>{
  const mine=k=>typeof k==='string' && k.startsWith('burner.');
  let pend={}, timer=0;
  const send=(items,keep)=>{ try{ fetch('/store/set',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items}),keepalive:!!keep}).catch(()=>{}); }catch{} };
  const flush=keep=>{ clearTimeout(timer); timer=0; const it=pend; pend={}; if(Object.keys(it).length) send(it,keep); };
  try{
    const x=new XMLHttpRequest(); x.open('GET','/store',false); x.send();
    if(x.status!==200) return;
    const srv=JSON.parse(x.responseText), up={};
    for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(mine(k) && !(k in srv)) up[k]=localStorage.getItem(k); }
    for(const k in srv) if(mine(k)) localStorage.setItem(k, srv[k]);
    if(Object.keys(up).length) send(up,false);
  }catch{ return; }
  const _set=Storage.prototype.setItem, _del=Storage.prototype.removeItem;
  Storage.prototype.setItem=function(k,v){ _set.call(this,k,v); if(this===localStorage && mine(k)){ pend[k]=String(v); clearTimeout(timer); timer=setTimeout(()=>flush(false),400); } };
  Storage.prototype.removeItem=function(k){ _del.call(this,k); if(this===localStorage && mine(k)){ pend[k]=null; clearTimeout(timer); timer=setTimeout(()=>flush(false),400); } };
  addEventListener('pagehide',()=>flush(true));
})();
