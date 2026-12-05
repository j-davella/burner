// ---------- per-part cut thickness + materials editor ----------
// Cut thickness is per part and only matters for cut contours. Everything else about a material
// (score, fill, grayscale, dither) has no thickness.
function syncCutTh(){
  const row=$('cutThRow'); if(!row) return;
  const rows = Material.cutRows(), show = !!(sel && sel.type==='vec' && Material.current() && rows.length>1 && sel.pathOp.includes('cut'));
  row.style.display = show ? '' : 'none'; if(!show) return;
  const want = sel.cutId && rows.some(r=>r.id===sel.cutId) ? sel.cutId : Material.cutId();
  $('vCutTh').innerHTML = rows.map(r=>'<option value="'+r.id+'">'+esc(r.th)+'</option>').join(''); $('vCutTh').value=want;
}
$('vCutTh').onchange=()=>{
  if(!sel || sel.type!=='vec') return;
  sel.cutId=$('vCutTh').value; const v=Material.ops(sel.cutId); if(!v) return;
  sel.set=JSON.parse(JSON.stringify(v)); sel.preset=Material.tag(); layoutChanged(); syncProps();
};

// ----- materials editor (Settings > Material profiles) -----
const MAT_ROWS = ()=>TESTS.filter(t=>!t.ramp);
const MAT_SEED = ['score','fill','cut8','gray','dither'];
function matCommit(n){ try{ localStorage.setItem(LAB_KEY, JSON.stringify(lab)); }catch(e){ log('Could not save materials: '+e.message,'bad'); } syncMatPresets(n); }
function matNew(name){
  name=(name||'').trim(); if(!name){ log('Type a material name first','warn'); return false; }
  if(lab.materials[name]){ log('"'+name+'" already exists','warn'); return false; }
  const m={tuned:{}, attempts:[], created:Date.now()}; for(const id of MAT_SEED) m.tuned[id]={...T(id).def};
  lab.materials[name]=m; lab.current=name; matCommit(name); renderMatProfiles(); Material.fill();
  log('Material "'+name+'" added with starting values. Edit the rows, or tune them in the Test Lab.','acc'); return true;
}
function matRename(oldN,newN){
  newN=(newN||'').trim(); if(!newN||newN===oldN) return false;
  if(lab.materials[newN]){ log('"'+newN+'" already exists','warn'); return false; }
  const wasCur=Material.current()===oldN;
  lab.materials[newN]=lab.materials[oldN]; delete lab.materials[oldN]; if(lab.current===oldN) lab.current=newN;
  presets=presets.filter(p=>!(p.name===oldN||p.name.startsWith(oldN+' ')));          // the generated presets follow the new name
  savePresets(); matCommit(newN);
  if(wasCur) Material.apply(newN,true); else Material.fill();
  renderMatProfiles(); log('Renamed "'+oldN+'" to "'+newN+'"','dim'); return true;
}
renderMatProfiles=function(){
  const el=$('matProfiles'); if(!el) return;
  const keep=el.querySelector('.mnew input'), typed=keep?keep.value:'';
  el.innerHTML='';
  const nw=document.createElement('div'); nw.className='row mnew';
  nw.innerHTML='<input class="grow" placeholder="New material, e.g. Poplar plywood"><button class="pri">Add material</button>';
  nw.querySelector('input').value=typed;
  const doNew=()=>{ if(matNew(nw.querySelector('input').value)) nw.querySelector('input').value=''; };
  nw.querySelector('button').onclick=doNew; nw.querySelector('input').onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') doNew(); };
  el.appendChild(nw);
  const names=Object.keys(lab.materials).sort((a,b)=>a.localeCompare(b));
  if(!names.length){ const d=document.createElement('div'); d.className='muted'; d.textContent='None yet. Add one above, or open the Test Lab and burn some blocks.'; el.appendChild(d); return; }
  for(const n of names){
    const m=lab.materials[n], det=document.createElement('details'); det.className='mcard'; det.dataset.name=n; if(lab.current===n) det.open=true;
    const sm=document.createElement('summary'); sm.innerHTML='<b></b> <span class="muted"></span>'; sm.querySelector('b').textContent=n;
    sm.querySelector('span').textContent=Object.keys(m.tuned).map(id=>T(id)?T(id).name.replace('Grayscale photo','Gray').replace('Dither photo','Dither'):'').filter(Boolean).join(' · ')||'empty';
    det.appendChild(sm);
    const top=document.createElement('div'); top.className='row';
    top.innerHTML='<input class="grow mname"><button>Test Lab</button><button class="warnb">Delete</button>';
    const ni=top.querySelector('input'); ni.value=n; ni.title='Rename'; ni.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') ni.blur(); };
    ni.onchange=()=>{ if(!matRename(n,ni.value)) ni.value=n; };
    const [bo,bd]=top.querySelectorAll('button');
    bo.onclick=()=>{ lab.current=n; saveLab(); openSettings(false); openLab(true); };
    armDelete(bd, ()=>{ delete lab.materials[n]; if(lab.current===n) lab.current=''; presets=presets.filter(p=>!(p.name===n||p.name.startsWith(n+' '))); savePresets(); saveLab(); Material.apply(Material.current()===n?'':Material.current(), false); log('Deleted material '+n,'dim'); });
    det.appendChild(top);
    for(const t of MAT_ROWS()){
      const v=m.tuned[t.id]; if(!v) continue;
      const r=document.createElement('div'); r.className='mrow';
      r.innerHTML='<b>'+esc(t.name)+'</b>';
      for(const [k,lbl,step] of labFields(t)){
        const l=document.createElement('label'); l.innerHTML='<small>'+esc(lbl)+'</small>'; const i=document.createElement('input'); i.type='number'; i.step=step; i.value=v[k]!==undefined?v[k]:(T(t.id).def[k]||0);
        i.onkeydown=e=>e.stopPropagation();
        i.onchange=()=>{ const x=+i.value; if(!(x>=0)){ i.value=v[k]; return; } v[k]=(k==='passes')?Math.max(1,Math.round(x)):x; matCommit(n); };
        l.appendChild(i); r.appendChild(l);
      }
      const x=document.createElement('button'); x.className='icon warnb'; x.textContent='x'; x.title='Remove this row';
      armDelete(x, ()=>{ delete m.tuned[t.id]; matCommit(n); renderMatProfiles(); }); r.appendChild(x);
      det.appendChild(r);
    }
    const add=document.createElement('select'); add.className='addrow';
    const miss=MAT_ROWS().filter(t=>!m.tuned[t.id]);
    add.innerHTML='<option value="">+ Add a row'+(miss.length?'':' (all present)')+'</option>'+miss.map(t=>'<option value="'+t.id+'">'+esc(t.name)+'</option>').join('');
    add.onchange=()=>{ if(!add.value) return; m.tuned[add.value]={...T(add.value).def}; matCommit(n); renderMatProfiles(); };
    det.appendChild(add);
    el.appendChild(det);
  }
};
renderMatProfiles();

// ----- Test Lab material picker: select + New / Rename / Delete -----
{
  const nm=$('labMatName'); let mode='';
  const show=m=>{ mode=m; nm.style.display=m?'':'none'; if(m){ nm.value=m==='ren'?lab.current:''; nm.focus(); nm.select(); } };
  const done=()=>{
    const v=nm.value; let ok=false;
    if(mode==='new') ok=matNew(v); else if(mode==='ren') ok=matRename(lab.current,v);
    if(ok||(mode==='ren'&&v.trim()===lab.current)){ show(''); renderLab(); }
  };
  $('labMatNew').onclick=()=>show(mode==='new'?'':'new');
  $('labMatRen').onclick=()=>{ if(lab.current) show(mode==='ren'?'':'ren'); };
  nm.onkeydown=e=>{ e.stopPropagation(); if(e.key==='Enter') done(); else if(e.key==='Escape'){ e.preventDefault(); show(''); } };
  armDelete($('labMatDel'), ()=>{ const n=lab.current; if(!n) return;
    delete lab.materials[n]; lab.current=''; presets=presets.filter(p=>!(p.name===n||p.name.startsWith(n+' '))); savePresets(); saveLab();
    Material.apply(Material.current()===n?'':Material.current(), false); renderLab(); log('Deleted material '+n,'dim'); });
}
