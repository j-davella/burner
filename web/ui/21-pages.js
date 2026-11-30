// ---------- three pages: 1 Prep, 2 Nest, 3 Run (one left panel, tabs on top) ----------
// GO (on Nest) builds the job and jumps to Run. Only the page being shown changes; every control keeps
// working exactly as before, they are just grouped by step.
var Pages=(()=>{
  const names=['prep','nest','run']; let cur='prep';
  function zoomTo(o){
    const b=layoutBounds([o]), cxm=(b.x0+b.x1)/2+st.wco[0], cym=(b.y0+b.y1)/2+st.wco[1];
    const bw=Math.max(b.x1-b.x0,5), bh=Math.max(b.y1-b.y0,5);
    vw.sc=Math.min(W/(bw*1.25), H/(bh*1.25)); vw.x0=cxm-W/2/vw.sc; vw.y0=cym-H/2/vw.sc; viewMoved();
  }
  function show(p){
    if(!names.includes(p)) return; cur=p;
    for(const n of names){ $('page'+n[0].toUpperCase()+n.slice(1)).hidden = n!==p; $('tab'+n[0].toUpperCase()+n.slice(1)).classList.toggle('on', n===p); }
    const pg=$('page'+p[0].toUpperCase()+p.slice(1)); if(pg) pg.scrollTop=0;
    if(p==='prep' && sel) zoomTo(sel); else if(p!=='prep') fitView();
    try{ syncProps(); }catch{}
    dirty=true;
  }
  names.forEach(n=>$('tab'+n[0].toUpperCase()+n.slice(1)).onclick=()=>show(n));
  $('prepNext').onclick=()=>show('nest');
  $('backNest').onclick=()=>show('nest');
  $('prepZoom').onclick=()=>{ if(sel) zoomTo(sel); };
  // a new file on the Prep page fills the view
  const _add=addObj; addObj=function(o){ _add(o); if(cur==='prep') setTimeout(()=>{ if(sel) zoomTo(sel); },0); };
  // GO: build, then go to Run
  const _go=$('genBtn').onclick;
  $('genBtn').onclick=async()=>{ await _go(); if(job.fromLayout && job.lines.length && !layoutStale) show('run'); };
  show('prep');
  return { show, current:()=>cur };
})();
