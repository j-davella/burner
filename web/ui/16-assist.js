// ---------- Ask Claude: plain-English tweaks to the current material ----------
// The bridge runs Sonnet with no tools and returns proposed changes; nothing is applied until
// you press Apply, and every ask / apply / dismiss is written to the audit log (link below the box).
(()=>{
  const FIELD={power:'power',feed:'speed',passes:'passes',interval:'line gap'}, OPN={score:'Etch',fill:'Fill',cut:'Cut'}, UNIT={power:'%',feed:' mm/s',passes:'',interval:' mm'};
  const out=$('asOut'); let pending=null;
  const post=(url,body)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); });
  function show(html){ out.hidden=false; out.innerHTML=html; }
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  async function ask(){
    const text=$('asText').value.trim(); if(!text) return;
    const snap=Material.snapshot();
    if(!snap.material){ show('Pick a material first. Changes are saved to that material.'); return; }
    $('asBtn').disabled=true; show('Asking Claude...'); pending=null;
    try{
      const r=await post('/assist',{material:snap.material, request:text, state:{ops:snap.ops}});
      if(!r.ok){ show(esc(r.error||'Something went wrong.')); return; }
      pending={id:r.id, material:snap.material, changes:r.changes};
      let h='<div>'+esc(r.say)+'</div>';
      if(r.changes.length){
        h+='<ul class="aslist">'+r.changes.map(c=>'<li><b>'+OPN[c.op]+' '+FIELD[c.field]+'</b> '+c.from+UNIT[c.field]+' &rarr; <b>'+c.to+UNIT[c.field]+'</b></li>').join('')+'</ul>'+
           '<div class="row"><button id="asApply" class="pri">Apply</button><button id="asNo">Dismiss</button></div>';
      }
      show(h);
      if(r.changes.length){ $('asApply').onclick=apply; $('asNo').onclick=dismiss; }
    }catch(e){ show('Could not reach the helper ('+esc(e.message)+'). It needs the Burner bridge and the Claude command-line tool.'); }
    finally{ $('asBtn').disabled=false; }
  }
  function apply(){
    if(!pending) return; const p=pending; pending=null;
    if(Material.current()!==p.material){ show('The material changed. Ask again.'); return; }
    Material.applyChanges(p.changes);
    post('/assist/outcome',{event:'applied',id:p.id,material:p.material}).catch(()=>{});
    show('Applied. Press GO to rebuild the job with the new settings.'); $('asText').value='';
    log('Claude changed '+p.material+': '+p.changes.map(c=>OPN[c.op]+' '+FIELD[c.field]+' '+c.from+' to '+c.to).join(', '),'acc');
  }
  function dismiss(){ if(pending) post('/assist/outcome',{event:'dismissed',id:pending.id,material:pending.material}).catch(()=>{}); pending=null; out.hidden=true; }
  $('asBtn').onclick=ask;
  $('asText').addEventListener('keydown',e=>{ if(e.key==='Enter'){ e.preventDefault(); ask(); } e.stopPropagation(); });
})();
