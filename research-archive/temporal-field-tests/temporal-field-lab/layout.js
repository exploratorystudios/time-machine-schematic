'use strict';
// Page layout only: analysis tabs, links into tabs, and level-specific controls.
(() => {
  const tabs=[...document.querySelectorAll('[data-tab]')];
  function show(id) {
    for(const tab of tabs){
      const on=tab.dataset.tab===id;
      tab.setAttribute('aria-selected',String(on));
      document.getElementById(tab.dataset.tab).hidden=!on;
    }
    // Canvases in a newly shown tab have size only now; let every view redraw.
    requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));
  }
  for(const tab of tabs)tab.addEventListener('click',()=>show(tab.dataset.tab));
  function reveal(hash) {
    const target=hash&&document.getElementById(hash.slice(1));
    const panel=target?.closest('.tab-panel');
    if(panel&&panel.hidden){show(panel.id);requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));}
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href^="#"]');
    if(link)reveal(link.getAttribute('href'));
  });
  if(location.hash)reveal(location.hash);
  // Show controls only for the levels they affect (data-levels="3" or "1-8").
  const level=document.getElementById('level');
  const scoped=[...document.querySelectorAll('[data-levels]')];
  let current='';
  function update() {
    if(level.value===current)return;
    current=level.value;
    const n=Number(current);
    for(const node of scoped){
      const [lo,hi=lo]=node.dataset.levels.split('-').map(Number);
      node.hidden=n<lo||n>hi;
    }
  }
  level.addEventListener('change',update);
  // The viewer also changes the level directly (table rows, nested views).
  setInterval(update,400);
  update();
})();
