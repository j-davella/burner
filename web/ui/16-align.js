// ---------- pointer offset, 3-point alignment, dry run ----------
// A small always-on laser module sits next to the head. Its spot is at (head + offset).
// Work coords, mm inside; inches in the boxes.
const Align = (()=>{
  const pts=[null,null,null];                 // P1 corner, P2 along edge 1, P3 along edge 2 (work mm, pointer spot)
  let calDot=null, lastSolve=null;
  const off=()=>[(+$('ptrX').value||0)*MM, (+$('ptrY').value||0)*MM];
  const inch=v=>(v/MM).toFixed(3);
  const ptrSpot=()=>{ const o=off(); return [st.w[0]+o[0], st.w[1]+o[1]]; };

  // ----- calibration: burn a dot, put the pointer on it, offset = dot - head -----
  $('ptrBurn').onclick=()=>{
    if(!canCommand()) return;
    const S=Math.max(1,Math.min(smax(), Math.round(smax()*(+$('ptrDotP').value||15)/100))), ms=Math.max(50,+$('ptrDotMs').value||300);
    calDot=st.w.slice(0,2);
    queue('G21 G90','M3 S'+S,'G4 P'+(ms/1000).toFixed(3),'M5 S0');
    log('Burned a calibration dot at X'+inch(calDot[0])+' Y'+inch(calDot[1])+' in. Jog until the pointer sits on it, then press step 2.','acc');
    $('ptrSet').disabled=false;
  };
  $('ptrSet').onclick=()=>{
    if(!calDot){ log('Burn a dot first (step 1)','warn'); return; }
    if(!connected){ log('Not connected','bad'); return; }
    const o=[calDot[0]-st.w[0], calDot[1]-st.w[1]];
    $('ptrX').value=(o[0]/MM).toFixed(3); $('ptrY').value=(o[1]/MM).toFixed(3); savePrefs(); calDot=null; $('ptrSet').disabled=true;
    log('Pointer offset set: X '+$('ptrX').value+' in, Y '+$('ptrY').value+' in','acc'); status();
  };

  // ----- 3-point solve: pure math -----
  function solve(p1,p2,p3){
    const d2=[p2[0]-p1[0],p2[1]-p1[1]], d3=[p3[0]-p1[0],p3[1]-p1[1]], L2=Math.hypot(d2[0],d2[1]), L3=Math.hypot(d3[0],d3[1]);
    if(L2<5||L3<5) return null;                                        // points too close to mean anything
    const a2=Math.atan2(d2[1],d2[0]), cr=d2[0]*d3[1]-d2[1]*d3[0];
    const a3=Math.atan2(d3[1],d3[0])-(cr>=0?Math.PI/2:-Math.PI/2);     // edge 3 turned back onto edge 2's direction
    let th=Math.atan2(Math.sin(a2)*L2+Math.sin(a3)*L3, Math.cos(a2)*L2+Math.cos(a3)*L3);   // longer edge counts more
    th-=Math.round(th/(Math.PI/2))*(Math.PI/2);                        // nearest axis: the layout is never turned a quarter turn
    const ex=[Math.cos(th),Math.sin(th)], ey=[-Math.sin(th),Math.cos(th)];
    const q=p=>[(p[0]-p1[0])*ex[0]+(p[1]-p1[1])*ex[1], (p[0]-p1[0])*ey[0]+(p[1]-p1[1])*ey[1]];
    const Q=[[0,0],q(p2),q(p3)], minx=Math.min(...Q.map(a=>a[0])), maxx=Math.max(...Q.map(a=>a[0])), miny=Math.min(...Q.map(a=>a[1])), maxy=Math.max(...Q.map(a=>a[1]));
    const dot=(d2[0]*d3[0]+d2[1]*d3[1])/(L2*L3);
    return { th, deg:th*180/Math.PI, ex, ey, p1, minx, maxx, miny, maxy, W:maxx-minx, H:maxy-miny,
             cornerX:(0-minx)<=(maxx-0)?'min':'max', cornerY:(0-miny)<=(maxy-0)?'min':'max',
             sqErr:Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI-90 };
  }
  // rotate / scale / move every object so the layout sits in P1's corner of the sheet
  function place(sv, marginMM, fit, list){
    list=list||objs; if(!list.length) return null;
    const B=layoutBounds(list), bw=B.x1-B.x0, bh=B.y1-B.y0, m=marginMM;
    if(!(bw>0&&bh>0)) return null;
    const s = fit ? Math.min((sv.W-2*m)/bw, (sv.H-2*m)/bh) : 1;
    if(!(s>0)) return null;
    const cx=sv.cornerX==='min'?B.x0:B.x1, cy=sv.cornerY==='min'?B.y0:B.y1;
    const tx=sv.cornerX==='min'?sv.minx+m:sv.maxx-m, ty=sv.cornerY==='min'?sv.miny+m:sv.maxy-m;
    for(const o of list){
      const lx=tx+(o.x-cx)*s, ly=ty+(o.y-cy)*s;
      o.x=sv.p1[0]+sv.ex[0]*lx+sv.ey[0]*ly; o.y=sv.p1[1]+sv.ex[1]*lx+sv.ey[1]*ly;
      o.rot=(o.rot||0)+sv.deg; o.sx*=s; o.sy*=s;
    }
    return { s, fitsW:bw*s<=sv.W-2*m+1e-6, fitsH:bh*s<=sv.H-2*m+1e-6, bw:bw*s, bh:bh*s };
  }

  // ----- UI -----
  function status(){
    const names=['P1 corner','P2 edge','P3 edge'];
    $('alPts').innerHTML=pts.map((p,i)=>'<div><b>'+names[i]+'</b> '+(p?'X '+inch(p[0])+'  Y '+inch(p[1]):'<span style="opacity:.5">not set</span>')+'</div>').join('');
    const o=off(); $('ptrInfo').textContent='Pointer offset: X '+inch(o[0])+' in, Y '+inch(o[1])+' in'+((o[0]||o[1])?'':' (not calibrated)');
    if(pts.every(Boolean)){
      lastSolve=solve(...pts);
      $('alRes').textContent = lastSolve ? 'Sheet '+inch(lastSolve.W)+' x '+inch(lastSolve.H)+' in, tilt '+lastSolve.deg.toFixed(2)+' deg, squareness off by '+lastSolve.sqErr.toFixed(2)+' deg' : 'Points are too close together';
      $('alApply').disabled=!lastSolve;
    } else { lastSolve=null; $('alRes').textContent=''; $('alApply').disabled=true; }
  }
  [0,1,2].forEach(i=>$('alP'+(i+1)).onclick=()=>{
    if(!connected){ log('Not connected','bad'); return; }
    pts[i]=ptrSpot(); status();
  });
  $('alClear').onclick=()=>{ pts.fill(null); status(); };
  $('alApply').onclick=()=>{
    if(!lastSolve){ return; }
    if(job.running){ log('Job running','warn'); return; }
    if(!objs.length){ log('Nothing on the bed to align','warn'); return; }
    if(Math.abs(lastSolve.sqErr)>0.75) log('Heads up: the two edges are '+lastSolve.sqErr.toFixed(2)+' deg off square. Re-point P2 and P3 if the sheet should be square.','warn');
    const r=place(lastSolve, (+$('alMargin').value||0)*MM, $('alFit').checked);
    if(!r){ log('Could not place the layout (margin bigger than the sheet?)','bad'); return; }
    layoutChanged(); syncProps(); dirty=true;
    log('Aligned: turned '+lastSolve.deg.toFixed(2)+' deg, '+(r.s!==1?'scaled to '+(r.s*100).toFixed(1)+'%, ':'')+'layout '+inch(r.bw)+' x '+inch(r.bh)+' in in a '+inch(lastSolve.W)+' x '+inch(lastSolve.H)+' in sheet.','acc');
    if(!r.fitsW||!r.fitsH) log('Layout is bigger than the sheet minus margins. Tick Scale to fit or shrink it.','warn');
  };
  ['ptrX','ptrY'].forEach(id=>$(id).addEventListener('change',status));

  // ----- dry run: pointer traces the job, laser never fires -----
  $('ptrDry').onclick=()=>{
    if(!canCommand()) return;
    const act=objs.filter(o=>o.on); if(!act.length){ log('Nothing on the bed','warn'); return; }
    const o=off(); if(!o[0]&&!o[1]) log('Pointer offset is 0,0. Calibrate it first or the pointer will not land where the laser would.','warn');
    const F=(+$('ptrFeed').value||40)*60, L=['G21 G90','M5 S0'];
    const shift=l=>l.replace(/([XY])(-?\d*\.?\d+)/g,(m,a,v)=>a+fmt(+v-(a==='X'?o[0]:o[1])));
    L.push('G0 F'+fmt(F));
    for(const ob of act.filter(x=>x.type==='img')){            // image: trace its box
      const c=Eng.objCorners(ob); c.push(c[0]);
      c.forEach((p,i)=>L.push(shift((i?'G1':'G0')+' X'+fmt(p[0])+' Y'+fmt(p[1])+(i?' F'+fmt(F):''))));
    }
    const vecs=act.filter(x=>x.type==='vec').map(x=>({ name:x.name, polys:x.polys, cw:x.cw, ch:x.ch, sx:x.sx, sy:x.sy, rot:x.rot, x:x.x, y:x.y,
      pathOp:x.pathOp.map(p=>p==='off'?'off':'score'), set:{ cut:{power:0,feed:40,passes:1}, fill:{power:0,feed:40,passes:1,interval:1}, score:{power:0,feed:+$('ptrFeed').value||40,passes:1} } }));
    const raw=[]; Eng.vectorGcode(vecs, smax(), raw, '');
    for(const l of raw){ if(/^;/.test(l)||/^M[34]\b/.test(l)||/^M[79]\b/.test(l)) continue; L.push(/^G[01]\b/.test(l)?shift(l):l); }
    L.push('M5 S0');
    // every head position must stay on the bed
    const bed=bedRect(); let bad=0;
    for(const l of L){ if(!/^G[01]\b/.test(l)) continue; const x=/X(-?[\d.]+)/.exec(l), y=/Y(-?[\d.]+)/.exec(l);
      if((x&&(+x[1]<bed.x0-0.01||+x[1]>bed.x0+bed.w+0.01))||(y&&(+y[1]<bed.y0-0.01||+y[1]>bed.y0+bed.h+0.01))) bad++; }
    if(bad){ log('Dry run blocked: '+bad+' moves would put the head past the bed edge. The pointer offset shrinks what the pointer can reach. Move the layout inward.','bad'); return; }
    log('Dry run: '+L.length.toLocaleString()+' lines, laser off, pointer follows the job. Pause or STOP works as usual.','acc');
    queue(...L);
  };
  status();
  return { solve, place, off, ptrSpot, status, _pts:pts };
})();
