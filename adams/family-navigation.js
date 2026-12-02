import './select-controls.js';

const picker=document.querySelector('.ax-family-picker');
if(picker) {
  const summary=picker.querySelector('summary'),nav=picker.querySelector('nav'),links=[...nav.querySelectorAll('a')];
  const current=nav.querySelector('[aria-current="page"]');
  picker.dataset.enhanced='true';
  for(const closer of picker.querySelectorAll('.ax-family-dismiss,.ax-family-close')) closer.onclick=()=>{
    picker.open=false;summary.focus({preventScroll:true});
  };
  function focusLink(link) {
    link.focus({preventScroll:true});
    const bounds=nav.getBoundingClientRect(),row=link.getBoundingClientRect();
    if(row.top<bounds.top) nav.scrollTop+=row.top-bounds.top-4;
    else if(row.bottom>bounds.bottom) nav.scrollTop+=row.bottom-bounds.bottom+4;
  }
  picker.addEventListener('keydown',event=>{
    const index=links.indexOf(document.activeElement);
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    event.preventDefault();picker.open=true;
    const pos=event.key==='Home'?0:event.key==='End'?links.length-1:index<0?Math.max(0,links.indexOf(current)):
      (index+(event.key==='ArrowDown'?1:-1)+links.length)%links.length;
    focusLink(links[pos]);
  });
  current?.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
    event.preventDefault();picker.open=false;summary.focus({preventScroll:true});
  });
  picker.addEventListener('focusout',event=>{if(event.relatedTarget&&!picker.contains(event.relatedTarget)) picker.open=false;});
  document.addEventListener('click',event=>{if(picker.open&&!picker.contains(event.target)) picker.open=false;});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&picker.open) {
      picker.open=false;
      summary.focus({preventScroll:true});
    }
  });
}

// Make the current choice the single Tab stop. Arrow keys move within each group.
const atlasRoot=document.querySelector('#atlas')??document.querySelector('.adams');
if(atlasRoot) {
  const groups='.ax-tabs,.ax-view-switch,.ax-segments,.rw-views,[data-ch-steps]';
  function update(group) {
    const buttons=[...group.querySelectorAll(':scope > button')],active=buttons.find(b=>b.getAttribute('aria-pressed')==='true');
    if(active) for(const b of buttons) b.tabIndex=b===active?0:-1;
  }
  for(const group of atlasRoot.querySelectorAll(groups)) update(group);
  new MutationObserver(changes=>{
    const updated=new Set(changes.map(change=>change.target.parentElement).filter(parent=>parent?.matches(groups)));
    for(const group of updated) update(group);
  }).observe(atlasRoot,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
  atlasRoot.addEventListener('keydown',event=>{
    if(event.altKey||event.metaKey||event.ctrlKey||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const b=event.target.closest('button'),group=b?.parentElement;
    if(!group?.matches(groups)) return;
    const buttons=[...group.querySelectorAll(':scope > button:enabled')],i=buttons.indexOf(b);
    if(i<0) return;
    event.preventDefault();
    const next=buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(i+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length];
    next.focus({preventScroll:true});next.click();
  });
}
