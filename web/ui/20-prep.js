// ---------- Prep page: crop, rotate, flip, size, brightness / contrast, dither, invert ----------
// All of it edits the selected object; nothing here touches the machine. Brightness, contrast and flip
// are applied both in the preview and in the picture that is burned (ui/05-generate.js).
(()=>{
  const el=id=>$(id);
  function sync(){
    const o=sel;
    el('prepNone').style.display = o ? 'none' : '';
    el('prepBox').style.display = o ? '' : 'none';
    if(!o) return;
    const im=o.type==='img';
    el('prepName').textContent = o.name+(im?'  (image)':'  (vector)');
    document.querySelectorAll('#pagePrep .prep-img').forEach(e=>e.style.display = im ? '' : 'none');
    el('cropBtn').textContent = cropMode ? 'Done cropping' : 'Crop';
    if(im){ const a=o.adj||{b:100,c:100}; if(document.activeElement!==el('adjB')) el('adjB').value=a.b; if(document.activeElement!==el('adjC')) el('adjC').value=a.c; }
  }
  const _sp=syncProps; syncProps=function(){ _sp(); sync(); };

  el('cropBtn').onclick=()=>{ if(sel&&sel.type==='img'){ cropMode=!cropMode; syncProps(); dirty=true; } };
  el('uncropBtn').onclick=()=>{
    if(!sel||sel.type!=='img') return; const o=sel;
    const dx=(o.iw/2-(o.cx+o.cw/2))*o.sx, dy=-(o.ih/2-(o.cy+o.ch/2))*o.sy;
    [o.x,o.y]=toWorld(o,dx,dy); o.cx=0; o.cy=0; o.cw=o.iw; o.ch=o.ih; cropMode=false; layoutChanged();
  };
  const turn=d=>()=>{ if(!sel||job.running) return; sel.rot=((sel.rot+d+540)%360)-180; layoutChanged(); };
  el('rotL').onclick=turn(90); el('rotR').onclick=turn(-90);   // rotation is counter-clockwise on the bed
  function flip(axis){
    const o=sel; if(!o||job.running) return;
    if(o.type==='img'){ o['flip'+axis]=!o['flip'+axis]; }
    else {
      const w=o.cw, h=o.ch;
      o.polys=o.polys.map(p=>{ const q=new Array(p.length); for(let i=0;i<p.length;i+=2){ q[i]=axis==='X'?w-p[i]:p[i]; q[i+1]=axis==='Y'?h-p[i+1]:p[i+1]; } return q; });
      delete o._pc;
    }
    layoutChanged();
  }
  el('flipH').onclick=()=>flip('X'); el('flipV').onclick=()=>flip('Y');
  const adj=()=>{ if(!sel||sel.type!=='img') return; sel.adj={b:+el('adjB').value, c:+el('adjC').value}; layoutChanged(); };
  el('adjB').addEventListener('input',adj); el('adjC').addEventListener('input',adj);
  el('adjReset').onclick=()=>{ if(!sel||sel.type!=='img') return; sel.adj={b:100,c:100}; el('rDither').checked=false; el('rInvert').checked=false; sel.r=readRaster(); sel.rPreset=''; layoutChanged(); syncProps(); };
  el('prepAdd').onclick=()=>el('imgFile').click();
  sync();
})();
