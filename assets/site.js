(() => {
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const menu = document.querySelector('.menu-button');
  const theme = document.querySelector('.theme-button');
  const mobile = matchMedia('(max-width: 850px)');
  const storageKey = 'notebook:' + new URL('../', document.currentScript.src).pathname + ':theme';

  function setMenu(open) {
    header.toggleAttribute('data-menu-open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  function setMobile() {
    menu.hidden = !mobile.matches;
    setMenu(false);
  }
  header.setAttribute('data-enhanced', '');
  setMobile();
  mobile.addEventListener('change', setMobile);
  menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const reference = document.querySelector('.stacks-reference[open]');
    if (reference) {
      reference.open = false;
      reference.querySelector('summary').focus();
    } else if (header.hasAttribute('data-menu-open')) {
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener('click', event => {
    const reference = document.querySelector('.stacks-reference[open]');
    if (reference && !reference.contains(event.target)) reference.open = false;
  });
  function fitReference(reference) {
    const panel = reference.querySelector('.stacks-reference-panel');
    reference.classList.toggle('align-end',
      reference.getBoundingClientRect().left + panel.offsetWidth > root.clientWidth - 12);
  }
  document.addEventListener('toggle', event => {
    if (event.target.open && event.target.matches('.stacks-reference')) fitReference(event.target);
  }, true);
  addEventListener('resize', () => {
    const reference = document.querySelector('.stacks-reference[open]');
    if (reference) fitReference(reference);
  });

  function updateTheme() {
    const dark = root.dataset.theme === 'dark';
    theme.setAttribute('aria-pressed', String(dark));
    theme.firstElementChild.textContent = dark ? '☀' : '☾';
  }
  try {
    const preference = localStorage.getItem(storageKey);
    if (preference === 'light' || preference === 'dark') root.dataset.theme = preference;
  } catch {
    // The theme still works when browser storage is unavailable.
  }
  updateTheme();
  theme.hidden = false;
  theme.addEventListener('click', () => {
    root.dataset.theme = theme.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
    updateTheme();
    try { localStorage.setItem(storageKey, root.dataset.theme); } catch { /* Keep the in-page setting. */ }
  });

  const citationButton = document.querySelector('[data-copy-citation]');
  if (citationButton && navigator.clipboard?.writeText) {
    citationButton.hidden = false;
    citationButton.addEventListener('click', async () => {
      const citation = citationButton.closest('.note-citation');
      const status = citation.querySelector('[role="status"]');
      try {
        await navigator.clipboard.writeText(citation.querySelector('code').textContent);
        status.textContent = 'BibTeX copied.';
      } catch {
        status.textContent = 'Select the BibTeX text above to copy it.';
      }
    });
  }

  const titleSort = document.querySelector('[data-title-sort]');
  if (!titleSort) return;
  const dateSort = document.querySelector('[data-date-sort]');
  const list = document.getElementById(titleSort.getAttribute('aria-controls'));
  const status = document.querySelector('[data-title-status]');
  const entries = Array.from(list.children, element => ({
    element, title: element.querySelector('.note-title').textContent, date: element.dataset.published,
  }));
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  let active;
  let direction;
  function sort(field) {
    direction = active === field ? -direction : field === 'title' ? 1 : -1;
    active = field;
    entries.sort((a, b) => {
      const byTitle = collator.compare(a.title, b.title);
      if (field === 'title') return direction * byTitle;
      if (a.date && b.date) return direction * a.date.localeCompare(b.date) || byTitle;
      return Number(Boolean(b.date)) - Number(Boolean(a.date)) || byTitle;
    });
    list.append(...entries.map(entry => entry.element));
    titleSort.firstElementChild.textContent = field === 'date' ? '↑↓' : direction === 1 ? '↑' : '↓';
    titleSort.setAttribute('aria-label', 'Sort titles ' + (field === 'title' && direction === 1 ? 'Z to A' : 'A to Z'));
    if (dateSort) {
      dateSort.firstElementChild.textContent = field === 'title' ? '↑↓' : direction === 1 ? '↑' : '↓';
      dateSort.setAttribute('aria-label', 'Sort by publication date, ' + (field === 'date' && direction === -1 ? 'oldest first' : 'newest first'));
    }
    status.textContent = field === 'title' ? 'Titles sorted ' + (direction === 1 ? 'A to Z.' : 'Z to A.') :
      'Publication date, ' + (direction === 1 ? 'oldest first.' : 'newest first.');
  }
  titleSort.hidden = false;
  document.querySelector('[data-title-label]').hidden = true;
  titleSort.addEventListener('click', () => sort('title'));
  if (dateSort) {
    dateSort.hidden = false;
    dateSort.setAttribute('aria-label', 'Sort by publication date, newest first');
    document.querySelector('[data-date-label]').hidden = true;
    dateSort.addEventListener('click', () => sort('date'));
  }

})();

(() => {
  const skip = 'svg,template,script,style,pre,textarea,[hidden],[aria-hidden="true"],.math-fit-lines,.hg-case-formula,.edition-diagram,.diagram-view,.diagram-label,.edition-diagram-label,.topo-canvas,[data-graph],.katex-html';
  const relation = new Set('= ≠ ≡ ≅ ≃ ≈ ≤ ≥ ≪ ≫ ⊂ ⊃ ⊆ ⊇ ≌ ↪ ↠ → ← ↦ ⇒ ⇐ ⇔ ⟶ ⟵ ⟷ ⟹ ⟸ ⟺'.split(' '));
  const openFence = '([{⟨⌊⌈', closeFence = ')]}⟩⌋⌉';
  const fitted = new WeakMap(), owners = new Map(), scans = new Set(), dirty = new Set();
  let frame = 0, cleanup = false;

  function hiddenBranch(el) {
    if (el.closest(skip)) return true;
    for (let box = el.closest('details:not([open])'); box; box = box.parentElement?.closest('details:not([open])')) {
      const summary = box.querySelector(':scope > summary');
      if (box!==el && !summary?.contains(el)) return true;
    }
    return false;
  }

  // A closed catalogue record can contain hundreds of formulae. Visit its
  // visible summary, without building a list of the hidden descendants.
  function scan(root) {
    if (!root.isConnected || hiddenBranch(root)) return;
    const pending = [root];
    while (pending.length) {
      const el = pending.pop();
      if (el.matches(skip)) continue;
      if (el.localName === 'math') { dirty.add(el); continue; }
      if (el.localName === 'details' && !el.open) {
        const summary = el.querySelector(':scope > summary');
        if (summary) pending.push(summary);
      } else {
        for (let child=el.lastElementChild; child; child=child.previousElementSibling) pending.push(child);
      }
    }
  }

  function container(math) {
    for (let el=math.parentElement; el; el=el.parentElement) {
      const display=getComputedStyle(el).display;
      if (display==='none') return null;
      if (/^(block|flow-root|list-item|table-cell|flex|grid)/u.test(display)) return el;
    }
    return null;
  }

  function available(box) {
    const style=getComputedStyle(box);
    const left=parseFloat(style.paddingLeft), inner=box.clientWidth-left-parseFloat(style.paddingRight);
    const contentStart=box.getBoundingClientRect().left+box.clientLeft+left;
    return Math.min(inner,document.documentElement.clientWidth-Math.max(0,contentStart))-1;
  }

  function reset(math) {
    const saved=fitted.get(math);
    if (!saved) return;
    saved.lines?.remove();
    math.classList.remove('math-fit-original');
    if (saved.zoom) math.style.setProperty('zoom',saved.zoom,saved.priority);
    else math.style.removeProperty('zoom');
    fitted.delete(math);
  }

  function partition(math,width) {
    let row=math.firstElementChild;
    if (row?.localName==='semantics') row=row.firstElementChild;
    while (row?.localName==='mrow' && !row.attributes.length && row.children.length===1 && row.firstElementChild.localName==='mrow') row=row.firstElementChild;
    if (row?.localName!=='mrow' || math.querySelector('[id], [href], maction, [tabindex]') ||
        getComputedStyle(math).direction!=='ltr') return null;
    const tokens=Array.from(row.children), breaks=[0], fences=[];
    for (const [i,token] of tokens.entries()) {
      if (token.localName!=='mo') continue;
      const sign=token.textContent.trim();
      if (!sign) continue;
      if (openFence.includes(sign)) fences.push(openFence.indexOf(sign));
      else if (closeFence.includes(sign)) { if (fences.pop()!==closeFence.indexOf(sign)) return null; }
      else if (/^[|‖∣∥]$/u.test(sign)) return null;
      else if (!fences.length && i>0 && i<tokens.length-1 && relation.has(sign)) breaks.push(i);
    }
    if (fences.length || breaks.length<2) return null;
    breaks.push(tokens.length);
    const boxes=tokens.map(token=>token.getBoundingClientRect());
    const rows=[];
    for (let i=0; i<breaks.length-1;) {
      let j=i+1;
      while (j+1<breaks.length && boxes[breaks[j+1]-1].right-boxes[breaks[i]].left<=width) j++;
      rows.push(tokens.slice(breaks[i],breaks[j]));
      i=j;
    }
    return rows.length>1 ? {row,rows} : null;
  }

  function fitLine(math,width) {
    const natural=math.getBoundingClientRect().width;
    if (natural>width && width>0) {
      const current=parseFloat(getComputedStyle(math).zoom)||1;
      math.style.zoom=String(current*(width-.5)/natural);
    }
  }

  function fit(math) {
    if (!math.isConnected || hiddenBranch(math) || !math.getClientRects().length) return;
    const box=container(math);
    if (!box) return;
    track(box,math);
    const width=available(box);
    if (width<2) return;
    // Most catalogue entries contain small inline atoms. If both the root
    // and its presentation already fit with room to spare, avoid a style
    // change and synchronous relayout for each of those atoms.
    if (!fitted.has(math) && math.getAttribute('display')!=='block') {
      const child=math.firstElementChild;
      const presentation=child?.localName==='semantics' ? child.firstElementChild : child;
      if (presentation && math.getBoundingClientRect().width<width-2 &&
          presentation.getBoundingClientRect().width<width-2 && math.scrollWidth<width-2) return;
    }
    reset(math);
    math.classList.add('math-fit-measure');
    if (math.getBoundingClientRect().width<=width) { math.classList.remove('math-fit-measure'); return; }
    const split=partition(math,width);
    const saved={zoom:math.style.getPropertyValue('zoom'),priority:math.style.getPropertyPriority('zoom')};
    fitted.set(math,saved);
    if (!split) {
      fitLine(math,width);
      math.classList.remove('math-fit-measure');
      return;
    }
    const lines=document.createElement('span');
    lines.className='math-fit-lines';
    lines.setAttribute('aria-hidden','true');
    for (const tokens of split.rows) {
      const visual=math.cloneNode(false);
      visual.removeAttribute('id');
      visual.removeAttribute('tabindex');
      visual.removeAttribute('aria-labelledby');
      const row=split.row.cloneNode(false);
      for (const token of tokens) row.append(token.cloneNode(true));
      visual.append(row);
      lines.append(visual);
    }
    math.classList.remove('math-fit-measure');
    math.classList.add('math-fit-original');
    math.after(lines);
    saved.lines=lines;
    for (const line of lines.children) { fitLine(line,width); line.classList.remove('math-fit-measure'); }
  }

  const observer=typeof ResizeObserver==='function' ? new ResizeObserver(entries=>{
    for (const entry of entries) {
      const group=owners.get(entry.target), width=entry.contentRect.width;
      if (!group || Math.abs(width-group.width)<.25) continue;
      group.width=width;
      for (const math of group.maths) dirty.add(math);
    }
    if (dirty.size) schedule();
  }) : null;

  function track(box,math) {
    if (!owners.has(box)) {
      owners.set(box,{width:available(box)+1,maths:new Set()});
      observer?.observe(box);
    }
    owners.get(box).maths.add(math);
  }

  function schedule() {
    if (frame) return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if (cleanup) {
        for (const [box,group] of owners) {
          for (const math of group.maths) if (!math.isConnected || !box.contains(math) || hiddenBranch(math)) group.maths.delete(math);
          if (!group.maths.size) { observer?.unobserve(box); owners.delete(box); }
        }
        cleanup=false;
      }
      if (scans.has(document.body)) scan(document.body);
      else for (const root of scans) scan(root);
      scans.clear();
      for (const math of dirty) fit(math);
      dirty.clear();
    });
  }

  function rescan() { scans.add(document.body); schedule(); }
  function start() {
    if (!document.body) return;
    new MutationObserver(changes=>{
      for (const change of changes) {
        const el=change.target.nodeType===1 ? change.target : change.target.parentElement;
        if (!el || el.closest('.math-fit-lines')) continue;
        const math=el.closest('math');
        if (math) {
          if (change.type!=='attributes' || el!==math || !['class','style'].includes(change.attributeName)) dirty.add(math);
          continue;
        }
        if (change.type==='attributes') {
          scans.add(el);
          if (el.localName==='details' || el.hidden) cleanup=true;
        } else if (change.type==='childList') {
          for (const node of change.addedNodes) if (node.nodeType===1 && !node.matches('.math-fit-lines')) scans.add(node);
          for (const node of change.removedNodes) if (node.nodeType===1 && !node.matches('.math-fit-lines')) {
            if (node.localName==='math') reset(node);
            cleanup=true;
          }
        }
      }
      if (scans.size || dirty.size || cleanup) schedule();
    }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,
      attributeFilter:['open','hidden','aria-hidden','class','style','display','displaystyle','mathsize','mathvariant','scriptlevel']});
    window.addEventListener('resize',rescan,{passive:true});
    document.fonts?.ready.then(rescan);
    document.fonts?.addEventListener('loadingdone',rescan);
    rescan();
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
