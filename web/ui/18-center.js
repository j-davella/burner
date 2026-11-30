// ---------- Center: put the design in the middle of two points ----------
// Two points in work coordinates (inches, or "Here" = head position). The design is moved so its
// center is the midpoint; optionally scaled to fit the box the points make. Machine zero is not
// touched: the burn lands at the same physical spot because the G-code is in work coordinates.
(()=>{
  let last=null;                                   // for Undo
  const num=id=>parseFloat($(id).value);
  const info=(t,bad)=>{ const e=$('ctInfo'); e.textContent=t; e.style.color=bad?'var(--warn)':''; };
  function target(){
    const c=(sel && !sel.puck) ? sel : objs.find(o=>!o.puck && o.on) || objs.find(o=>!o.puck);
    return c||null;
  }
  function apply(){
    const o=target(); if(!o){ info('Add the design first.',true); return; }
    if(job.running){ info('A job is running.',true); return; }
    const v=['ctAx','ctAy','ctBx','ctBy'].map(num);
    if(!v.every(isFinite)){ info('Set both points (jog there and press Here, or type them in inches).',true); return; }
    const [ax,ay,bx,by]=v.map(x=>x*MM), mx=(ax+bx)/2, my=(ay+by)/2, W=Math.abs(bx-ax), H=Math.abs(by-ay);
    if(W<1&&H<1){ info('The two points are the same spot.',true); return; }
    last={o, x:o.x, y:o.y, sx:o.sx, sy:o.sy};
    let note='';
    if($('ctFitOn').checked){
      const fit=num('ctFit')/100, b=layoutBounds([o]), w0=b.x1-b.x0, h0=b.y1-b.y0;
      if(!(fit>0&&fit<=1)){ info('Fit must be 1 to 100 %.',true); last=null; return; }
      const f=Math.min(W*fit/w0, H*fit/h0);
      if(!isFinite(f)||f<=0){ info('Could not size that design.',true); last=null; return; }
      o.sx*=f; o.sy*=f; note=', scaled to '+Math.round(f*100)+'% to fit';
    }
    o.x=mx; o.y=my; sel=o; layoutChanged(); syncProps();
    info('Centered at ('+(mx/MM).toFixed(3)+', '+(my/MM).toFixed(3)+') in, box '+(W/MM).toFixed(2)+' x '+(H/MM).toFixed(2)+' in'+note+'. Press GO.', false);
    log('Center: '+o.name+' at '+(mx/MM).toFixed(3)+', '+(my/MM).toFixed(3)+' in','dim');
  }
  const here=(a,b)=>()=>{
    if(!connected||!st.known){ info('Connect to the laser to use the head position, or type the point in inches.',true); return; }
    $(a).value=(st.w[0]/MM).toFixed(3); $(b).value=(st.w[1]/MM).toFixed(3);
  };
  $('ctAhere').onclick=here('ctAx','ctAy'); $('ctBhere').onclick=here('ctBx','ctBy');
  $('ctGo').onclick=apply;
  $('ctUndo').onclick=()=>{
    if(!last||!objs.includes(last.o)){ info('Nothing to undo.',true); return; }
    Object.assign(last.o,{x:last.x,y:last.y,sx:last.sx,sy:last.sy}); last=null; layoutChanged(); syncProps(); info('Put it back.',false);
  };
})();
