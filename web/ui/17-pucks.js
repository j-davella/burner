// ---------- Pucks: lay the loaded design out, centered, on a grid of stacked pucks ----------
// Two outer corners (work coordinates) + a count. Pucks touch, so each cell is span / count and
// that is the puck size; the design is scaled to fit it (round: inside the circle, square: inside
// the box) and copied onto every cell. A bigger or smaller batch just changes the corners.
(()=>{
  let tpl=null;                                   // the design being repeated
  const num=id=>parseFloat($(id).value);
  const info=(t,bad)=>{ const e=$('pcInfo'); e.textContent=t; e.style.color=bad?'var(--warn)':''; };
  function clearCopies(){
    for(let i=objs.length-1;i>=0;i--) if(objs[i].puck) objs.splice(i,1);
    if(tpl && objs.includes(tpl)){ tpl.on=true; sel=tpl; }
    if(sel && !objs.includes(sel)) sel=null;
  }
  function pickTemplate(){
    if(tpl && objs.includes(tpl)) return tpl;
    const c=(sel && !sel.puck) ? sel : objs.find(o=>!o.puck);
    return c||null;
  }
  const cloneObj=o=>{ const c={...o}; c.psel=new Set(); if(o.pathOp) c.pathOp=o.pathOp.slice(); if(o.set) c.set=JSON.parse(JSON.stringify(o.set)); if(o.r) c.r={...o.r}; delete c._pc; return c; };
  // radius of the smallest circle around the design's center that holds all of it (mm, at current scale)
  function radius(o){
    if(o.type!=='vec') return Math.hypot(oW(o)/2, oH(o)/2);
    let r2=0; const cx=o.cw/2, cy=o.ch/2;
    for(const p of o.polys) for(let i=0;i<p.length;i+=2){ const dx=(p[i]-cx)*o.sx, dy=(p[i+1]-cy)*o.sy, d=dx*dx+dy*dy; if(d>r2) r2=d; }
    return Math.sqrt(r2);
  }
  function plan(){
    const n=Math.round(num('pcN')), m=Math.round(num('pcM')), fit=num('pcFit')/100;
    const x1=num('pc1x')*MM, y1=num('pc1y')*MM, x2=num('pc2x')*MM, y2=num('pc2y')*MM;
    if(![n,m,fit,x1,y1,x2,y2].every(isFinite)) return {err:'Enter the count and both corners (Corner 2: jog there and press Here).'};
    if(n<1||m<1) return {err:'Counts must be at least 1.'};
    if(!(fit>0&&fit<=1)) return {err:'Fit must be 1 to 100 %.'};
    const W=Math.abs(x2-x1), H=Math.abs(y2-y1);
    if(W<5||H<5) return {err:'The corners are too close together.'};
    const cw=W/n, ch=H/m, puck=Math.min(cw,ch);
    return { n, m, fit, x1, y1, sx:x2>=x1?1:-1, sy:y2>=y1?1:-1, cw, ch, puck, W, H };
  }
  function place(){
    const t=pickTemplate(); if(!t){ info('Add the design first.',true); return false; }
    const p=plan(); if(p.err){ info(p.err,true); return false; }
    if(job.running){ info('A job is running.',true); return false; }
    clearCopies(); tpl=t;
    const round=$('pcShape').value==='round';
    const b=layoutBounds([t]), w0=b.x1-b.x0, h0=b.y1-b.y0;
    const target=p.puck*p.fit;
    const f = round ? (target/2)/radius(t) : target/Math.max(w0,h0);
    if(!isFinite(f)||f<=0){ info('Could not size that design.',true); return false; }
    t.on=false;
    for(let j=0;j<p.m;j++) for(let i=0;i<p.n;i++){
      const c=cloneObj(t); c.puck=true; c.on=true; c.sx=t.sx*f; c.sy=t.sy*f;
      c.x=p.x1+p.sx*(i+0.5)*p.cw; c.y=p.y1+p.sy*(j+0.5)*p.ch; c.name=t.name+' ['+(i+1)+','+(j+1)+']';
      objs.push(c);
    }
    sel=null; layoutChanged(); syncProps();
    const warn=[];
    if(Math.abs(p.cw-p.ch)/Math.max(p.cw,p.ch)>0.08) warn.push('cells are '+(p.cw/MM).toFixed(2)+' x '+(p.ch/MM).toFixed(2)+' in, not square: using the smaller');
    const bd=bedRect(), ox=st.wco[0], oy=st.wco[1];
    const ex=[p.x1,p.x1+p.sx*p.W], ey=[p.y1,p.y1+p.sy*p.H];
    if(st.known && (Math.min(...ex)+ox<bd.x0-0.01||Math.max(...ex)+ox>bd.x0+bd.w+0.01||Math.min(...ey)+oy<bd.y0-0.01||Math.max(...ey)+oy>bd.y0+bd.h+0.01)) warn.push('the grid reaches outside the bed');
    info(p.n*p.m+' pucks, '+(p.puck/MM).toFixed(3)+' in each; design scaled to '+Math.round(100*f)+'% of its current size ('+(round?'round':'square')+', fit '+Math.round(p.fit*100)+'%).'+(warn.length?' Warning: '+warn.join('; ')+'.':'')+' Press GO.', warn.length>0);
    log('Pucks: '+p.n+' x '+p.m+', puck '+(p.puck/MM).toFixed(3)+' in','dim');
    return true;
  }
  const here=(a,b)=>()=>{
    if(!connected||!st.known){ info('Connect to the laser to use the head position, or type the corner in inches.',true); return; }
    $(a).value=(st.w[0]/MM).toFixed(3); $(b).value=(st.w[1]/MM).toFixed(3); if(objs.some(o=>o.puck)) place();
  };
  $('pc1here').onclick=here('pc1x','pc1y'); $('pc2here').onclick=here('pc2x','pc2y');
  $('pcPlace').onclick=place;
  $('pcClear').onclick=()=>{ clearCopies(); tpl=null; layoutChanged(); syncProps(); info('',false); };
  ['pcN','pcM','pcShape','pcFit','pc1x','pc1y','pc2x','pc2y'].forEach(id=>$(id).addEventListener('change',()=>{ if(objs.some(o=>o.puck)) place(); }));
})();
