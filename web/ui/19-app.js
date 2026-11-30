// ---------- app mode (?app, the fullscreen window from burner-app) ----------
// There is no browser toolbar in kiosk mode, so the page gets a Quit button. Quitting while a job is
// running stops the laser first (the same STOP as the red button).
(()=>{
  if(!/[?&]app\b/.test(location.search)) return;
  document.body.classList.add('app');
  const b=$('quitBtn'); b.hidden=false;
  b.onclick=()=>{
    if(job.running && !confirm('A job is running. Quit and stop the laser?')) return;
    if(job.running || connected) try{ stopAll(); }catch{}
    setTimeout(()=>{ window.close(); log('Could not close the window. Press Alt+F4.','warn'); }, 400);
  };
})();
