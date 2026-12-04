// ---------- job ----------
const job = { lines:[], idx:0, acked:0, running:false, paused:false, name:'', prev:null, t0:0, raster:null };

// A job that ends early (STOP, alarm, controller reset, USB drop) leaves job.halt so it
// can be resumed from a line later (ui/12-resume.js). Nothing ever resumes by itself.
// lost: the controller may no longer know where the head is (reset while moving, drop).
function haltJob(why, lost){
  if(!job.running) return;
  job.halt = { at:job.acked, why, lost:!!lost, pos:[...st.w], wco:(job.startWco||st.wco).slice(), homed:false, t:Date.now(), lines:job.lines };
  job.running=false; job.paused=false;
  if((typeof Resume!=='undefined')) Resume.show();
}
function clearHalt(){ if(job.halt){ job.halt=null; if((typeof Resume!=='undefined')) Resume.show(); } }

function clearJob(){
  clearHalt();
  job.lines=[]; job.prev=null; job.name=''; job.idx=0; job.acked=0; job.fromLayout=false; job.estTotal=undefined; job.cum=null; job.doneS=0;
  $('jobInfo').textContent='No job loaded.'; staticKey=''; dirty=true; updateUI();
}
function curSecMax(){ if(!job.running||!job.sections) return 0; const i=Math.min(job.lines.length-1,Math.max(0,job.acked-1)); return job.sections.mx[job.sections.sec[i]]||0; }
function powerAbs(){ const m=curSecMax(); return m ? Math.min(100, m*(st.ov?st.ov[2]:100)/smax()) : null; }
function sendSpindleOv(want){
  const cur=st.ov?st.ov[2]:100; want=Math.max(10,Math.min(200,Math.round(want)));
  if(want===100 && cur!==100){ rt(0x99); st.ov&&(st.ov[2]=100); updateUI(); return; }
  let d=want-cur;
  while(d>=10){ rt(0x9A); d-=10; } while(d<=-10){ rt(0x9B); d+=10; }
  while(d>0){ rt(0x9C); d--; } while(d<0){ rt(0x9D); d++; }
  if(st.ov) st.ov[2]=want; updateUI();
}
function setPowerAbs(target){
  if(!connected) return;
  const m=curSecMax(); if(!m){ log('Power adjust works while a job is burning','dim'); return; }
  const SM=smax(); target=Math.max(0,Math.min(100,target));
  let want=target*SM/m;                                   // override % that gives target
  want=Math.min(want, Math.floor(SM/m*100), 200);         // never ask for more than $30
  sendSpindleOv(want);
}
// pre (optional): {lt, cum, estTotal, sections, prev} already computed by the worker
function setJob(lines, name, pitch, fromLayout, pre){
  if(pre && pre.prev){ job.lt=pre.lt; job.cum=pre.cum; job.estTotal=pre.estTotal; job.sections=pre.sections; }
  else { const lt=estLineTimes(lines), cum=new Float64Array(lines.length+1); for(let i=0;i<lines.length;i++) cum[i+1]=cum[i]+lt[i]; job.lt=lt; job.cum=cum; job.estTotal=cum[lines.length];
         job.sections = buildSections(lines); }
  job.lastSec = -1;
  clearHalt();
  job.lines = lines; job.name = name; job.idx = 0; job.acked = 0; job.running=false; job.paused=false; job.doneS=0;
  job.fromLayout = !!fromLayout; layoutStale = false;
  job.prev = pre && pre.prev ? pre.prev : Core.parseGcode(lines, smax());
  job.paths = null;                                       // preview Path2Ds, built on first draw
  job.pitch = pitch || 0;
  const b = job.prev.burn || job.prev.all;
  $('jobInfo').innerHTML = '<b>'+name+'</b><br>'+lines.length.toLocaleString()+' lines'+
    (b?', '+((b.maxX-b.minX)/MM).toFixed(3)+' x '+((b.maxY-b.minY)/MM).toFixed(3)+' in burn area, from ('+(b.minX/MM).toFixed(3)+', '+(b.minY/MM).toFixed(3)+')':'')+
    '<br>estimated time '+fmtT(job.estTotal);
  doneSeg = 0; staticKey=''; if(!fromLayout) fitView(); dirty=true; updateUI();
}

// Regenerate a stale layout first. Generation is async (worker), so re-check the
// machine afterwards, and refuse if the layout changed while it was generating.
async function freshLayout(){
  if(!layoutStale) return true;
  if(!(await generateLayout())) return false;
  if(layoutStale){ log('Layout changed while generating. Press it again.','warn'); return false; }
  return canCommand();
}
async function startJob(){
  if(!canCommand()) return;
  if(!sawBanner){ log('Controller has not reported in yet. Wait a sec.','warn'); return; }
  if(!(await freshLayout())) return;
  if(!job.lines.length){ log('No job loaded','warn'); return; }
  if(st.state!=='Idle'){ log('Controller must be Idle to start (now '+st.state+')','warn'); return; }
  if(settings[32]==='0'){ log('Refusing to start: $32=0 (laser mode off). Laser would stay on during rapids. Send $32=1.','bad'); return; }
  if(!preflight()) return;
  if(!travelOK()) return;
  clearHalt();
  beginRun(0, []);
  log('Job started: '+job.name,'acc');
}
// Everything that has gone wrong before, checked once before the laser can fire.
// Returns false (and says why) if the job must not start.
function preflight(){
  let L=job.lines; const bad=[], warn=[], note=[];
  // constant-power M3 keeps burning when the head slows or stops: use M4 (power follows speed)
  let m3=0; for(let i=0;i<L.length;i++) if(/^M3(?!\d)/i.test(L[i])) m3++;
  if(m3){ L=job.lines=L.map(l=>/^M3(?!\d)/i.test(l)?l.replace(/^M3(?!\d)/i,'M4'):l); note.push('changed '+m3+' M3 to M4'); }
  const sec=job.sections, mx=sec? sec.mx.slice(1) : [];
  if(!mx.length) bad.push('the job has no laser-on command (M4), so it would only move the head');
  else if(mx.every(v=>v===0)) bad.push('every laser power in this job is S0, nothing would burn');
  const peak=Math.max(0,...mx); if(peak>smax()+0.5) warn.push('peak power S'+peak+' is above $30 ('+smax()+'), GRBL will clamp it');
  // one pass: peak feed, and moves too short for GRBL's planner
  let maxF=0, tiny=0, moves=0, px=NaN, py=NaN;
  for(let i=0;i<L.length;i++){
    const l=L[i]; if(l.charCodeAt(0)!==71) continue;                 // 'G'
    const f=/F(\d+\.?\d*)/.exec(l); if(f && +f[1]>maxF) maxF=+f[1];
    if(l.startsWith('G1')){
      const x=/X(-?\d+\.?\d*)/.exec(l), y=/Y(-?\d+\.?\d*)/.exec(l), nx=x?+x[1]:px, ny=y?+y[1]:py;
      if(px===px){ moves++; if(Math.hypot(nx-px,ny-py)<0.05) tiny++; }
      px=nx; py=ny;
    } else if(l.startsWith('G0')){ const x=/X(-?\d+\.?\d*)/.exec(l), y=/Y(-?\d+\.?\d*)/.exec(l); if(x) px=+x[1]; if(y) py=+y[1]; }
  }
  const rate=Math.min(+settings[110]||Infinity, +settings[111]||Infinity);
  if(rate<Infinity && maxF>rate+1) warn.push('top feed '+Math.round(maxF/60)+' mm/s is over the max rate ($110/$111 = '+Math.round(rate/60)+' mm/s), GRBL will clamp it');
  if(tiny>200 && tiny>moves*0.05) warn.push(tiny.toLocaleString()+' moves are shorter than 0.05 mm. That floods GRBL and can stall it with the laser on. Raise Path tolerance in Settings and generate again');
  if(settings[21]==='0' && settings[20]==='0') 
  for(const m of bad) log('Refusing to start: '+m+'.','bad');
  for(const m of warn) log('Pre-flight warning: '+m+'.','warn');
  if(!bad.length) log('Pre-flight ok'+(note.length?' ('+note.join(', ')+')':'')+': M4 dynamic power, laser mode on.','dim');
  return !bad.length;
}
// Start streaming at line `from`, after the `pre` lines (resume preamble) go out first.
function beginRun(from, pre){
  job.idx=from; job.acked=from; job.running=true; job.drain=false; job.paused=false; job.t0=performance.now(); job.holdMs=0; job.holdStart=0; job.estDoneAdj=0; job.doneS=0;
  job.startWco=st.wco.slice(); job.lastSec=-1;
  doneSeg=0; clearDone();
  for(const l of pre) manualQ.push(l);
  pump(); updateUI(); dirty=true;
}
// The job must fit the machine. With soft limits on ($20=1) GRBL would alarm mid-job,
// so refuse up front; otherwise warn. Machine space is 0..travel or -travel..0
// depending on how the controller homes, so either one counts as inside.
function travelOK(){
  const b=job.prev && job.prev.all; if(!b) return true;
  const tx=+settings[130], ty=+settings[131];
  const ins=(lo,hi,t)=>(lo>=-0.05 && hi<=t+0.05) || (lo>=-t-0.05 && hi<=0.05);
  const x0=b.minX+st.wco[0], x1=b.maxX+st.wco[0], y0=b.minY+st.wco[1], y1=b.maxY+st.wco[1];
  const inch=v=>(v/MM).toFixed(2);
  if(tx>0 && ty>0 && !(ins(x0,x1,tx) && ins(y0,y1,ty))){
    const msg='The job reaches machine X '+inch(x0)+'..'+inch(x1)+', Y '+inch(y0)+'..'+inch(y1)+' in, outside the travel ('+inch(tx)+' x '+inch(ty)+' in from $130/$131). Move it or set work zero again.';
    if(settings[20]==='1'){ log('Refusing to start: '+msg+' Soft limits ($20=1) would stop it partway.','bad'); return false; }
    log('Warning: '+msg,'warn');
  }
  return true;
}
function pauseJob(){
  if(!connected) return;
  if(job.paused || st.state==='Hold'){ rt(0x7E); job.paused=false; log('Resume','dim'); pump(); }
  else { rt(0x21); job.paused=true; log('Feed hold','dim'); }
  updateUI();
}
function jobDone(){
  job.running=false; job.paused=false; job.drain=false; clearHalt();
  const s = runSeconds(); job.doneS=s;
  log('Job done in '+Math.floor(s/60)+'m '+Math.round(s%60)+'s','acc'); updateUI();
}
function stopAll(){
  if(!connected) return;
  const wasRunning = job.running;
  if(wasRunning) haltJob('STOP pressed', false);
  job.running=false; job.paused=false; manualQ=[];
  rt(0x85); rt(0x21);
  setTimeout(()=>{ if(wasRunning && job.halt) job.halt.pos=st.w.slice();   // where the hold brought it to rest
    rt(0x18); inflight=[]; bufUsed=0; log('STOP: feed hold + soft reset. Laser off.'+(wasRunning?' Job killed.':''),'warn'); updateUI(); }, 250);
  updateUI();
}

async function frameJob(){
  if(!canCommand()) return;
  if(!(await freshLayout())) return;
  if(!job.prev){ log('Load a job first','warn'); return; }
  const b = job.prev.burn || job.prev.all; if(!b) return;
  const f = (+$('frameFeedS').value||60)*60;
  const L = $('frameLaser').checked;
  const S = Math.max(0, Math.min(smax(), +$('frameS').value||0));
  const p = (x,y)=>'X'+fmt(x)+' Y'+fmt(y);
  queue('G21 G90','M5','G0 '+p(b.minX,b.minY), L?'M3 S'+S:'S0',
    'G1 '+p(b.maxX,b.minY)+' F'+fmt(f),'G1 '+p(b.maxX,b.maxY),'G1 '+p(b.minX,b.maxY),'G1 '+p(b.minX,b.minY),'M5 S0');
}

// ---------- G-code file ----------
$('loadGcBtn').onclick = ()=>$('gcFile').click();
$('gcFile').onchange = async e=>{
  const f = e.target.files[0]; if(!f) return; e.target.value='';
  if(job.running){ log('Job running. Stop it before loading another.','warn'); return; }
  Busy.show('Loading '+f.name);
  try{
    const res = await Jobs.run('gcode', { name:f.name, text:await f.text(), settings:{...settings}, smax:smax() }, (p,s)=>Busy.set(p,s));
    Busy.set(1,'Loading '+res.count.toLocaleString()+' lines');
    const lines=await splitLines(res.text, ()=>{});
    if(job.running) return;
    setJob(lines, f.name, 0, false, res);
  }catch(err){ log(err.cancelled ? 'Loading cancelled' : 'Load '+f.name+' failed: '+err.message, err.cancelled?'warn':'bad'); }
  finally{ Busy.hide(); }
};
