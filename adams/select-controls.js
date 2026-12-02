// Keep the HTML select as the form control, accessible trigger and source of truth.
const scope = '#atlas, .adams';
const sheet = matchMedia('(pointer: coarse), (max-width: 540px)');
let menu = null;
let serial = 0;

function source(target) {
  if (!(target instanceof HTMLSelectElement) || !target.closest(scope)) return null;
  return !target.multiple && target.size <= 1 && !target.matches(':disabled') ? target : null;
}

function fieldName(select) {
  const named = select.getAttribute('aria-labelledby')?.trim().split(/\s+/)
    .map(id => document.getElementById(id)?.textContent).filter(Boolean).join(' ');
  if (named || select.ariaLabel) return named || select.ariaLabel;
  const label = select.labels?.[0]?.cloneNode(true);
  label?.querySelectorAll('select, button, annotation').forEach(child => child.remove());
  return label?.textContent.trim() || select.title || 'Choose an option';
}

function closeMenu() {
  if (!menu) return;
  const {select, box, scrim, changes, size, frame, previous} = menu;
  menu = null;
  changes.disconnect();
  size.disconnect();
  cancelAnimationFrame(frame);
  for (const [attr, value] of previous) {
    if (value === null) select.removeAttribute(attr);
    else select.setAttribute(attr, value);
  }
  box.remove();
  scrim.remove();
}

function enabled(index) {
  return menu?.rows.get(index)?.getAttribute('aria-disabled') === 'false';
}

function visible(select) {
  return select.checkVisibility ? select.checkVisibility({visibilityProperty:true}) : !!select.getClientRects().length;
}

function activate(index, reveal = true) {
  if (!enabled(index)) return;
  const {box, select, rows} = menu;
  rows.get(menu.active)?.removeAttribute('data-active');
  const row = rows.get(index);
  row.dataset.active = '';
  menu.active = index;
  select.setAttribute('aria-activedescendant', row.id);
  if (reveal) {
    const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    const top = b.top + box.firstElementChild.offsetHeight + 5;
    if (reveal === 'center') box.scrollTop += (r.top + r.bottom - top - b.bottom) / 2;
    else if (r.top < top) box.scrollTop += r.top - top;
    else if (r.bottom > b.bottom - 5) box.scrollTop += r.bottom - b.bottom + 5;
  }
}

function place(reveal = false) {
  if (!menu) return;
  const {select, box} = menu;
  if (!source(select) || !select.isConnected || !visible(select)) {
    closeMenu();
    return;
  }
  const anchor = select.getBoundingClientRect();
  const view = window.visualViewport;
  const top = view?.offsetTop ?? 0, left = view?.offsetLeft ?? 0;
  const width = view?.width ?? document.documentElement.clientWidth;
  const height = view?.height ?? innerHeight;
  const margin = 8;
  const available = width - 2 * margin;
  box.style.maxWidth = available + 'px';
  if (sheet.matches) {
    box.style.minWidth = available + 'px';
    box.style.maxHeight = Math.max(80, Math.min(height - 2 * margin, height * .55)) + 'px';
    box.style.left = (left + margin) + 'px';
    box.style.top = (top + height - box.offsetHeight - margin) + 'px';
  } else {
    if (anchor.bottom < top || anchor.top > top + height) { closeMenu(); return; }
    const below = top + height - anchor.bottom - margin - 5;
    const above = anchor.top - top - margin - 5;
    const up = below < Math.min(box.scrollHeight, 290) && above > below;
    box.style.minWidth = Math.min(available, Math.max(160, anchor.width)) + 'px';
    box.style.maxHeight = Math.min(365, Math.max(40, up ? above : below)) + 'px';
    box.style.left = Math.min(Math.max(left + margin, anchor.left), left + width - margin - box.offsetWidth) + 'px';
    box.style.top = (up ? anchor.top - box.offsetHeight - 5 : anchor.bottom + 5) + 'px';
  }
  if (reveal) activate(menu.active, reveal);
}

function schedulePlace() {
  if (!menu || menu.frame) return;
  menu.frame = requestAnimationFrame(() => {
    if (!menu) return;
    menu.frame = 0;
    place();
  });
}

function draw(reveal = true) {
  if (!menu) return;
  const {select, box, rows} = menu;
  if (!select.isConnected || !source(select)) { closeMenu(); return; }
  const activeOption = menu.activeOption;
  rows.clear();
  box.replaceChildren();
  const title = document.createElement('div');
  title.className = 'ad-select-caption';
  title.setAttribute('aria-hidden', 'true');
  title.textContent = fieldName(select);
  box.setAttribute('aria-label', title.textContent);
  box.append(title);
  function rowFor(option, container) {
    if (option.hidden) return;
    const row = document.createElement('div');
    const i = option.index;
    row.id = box.id + '-option-' + i;
    row.setAttribute('role', 'option');
    row.dataset.index = String(i);
    row.dataset.value = option.value;
    row.setAttribute('aria-selected', String(option.selected));
    row.setAttribute('aria-disabled', String(option.matches(':disabled')));
    row.textContent = option.label;
    container.append(row);
    rows.set(i, row);
  }
  for (const item of select.children) {
    if (item instanceof HTMLOptionElement) rowFor(item, box);
    else if (item instanceof HTMLOptGroupElement && !item.hidden) {
      const group = document.createElement('div');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', item.label);
      const heading = document.createElement('div');
      heading.className = 'ad-select-group';
      heading.setAttribute('aria-hidden', 'true');
      heading.textContent = item.label;
      group.append(heading);
      for (const option of item.children) if (option instanceof HTMLOptionElement) rowFor(option, group);
      if (group.children.length > 1) box.append(group);
    }
  }
  menu.choices = [...rows.keys()].filter(enabled);
  const preserved = activeOption?.closest('select') === select ? activeOption.index : -1;
  const selected = enabled(select.selectedIndex) ? select.selectedIndex : menu.choices[0];
  menu.active = enabled(preserved) ? preserved : selected;
  if (menu.active == null) select.removeAttribute('aria-activedescendant');
  place(reveal);
}

function openMenu(select) {
  closeMenu();
  const box = document.createElement('div');
  const scrim = document.createElement('div');
  scrim.className = 'ad-select-scrim';
  scrim.setAttribute('aria-hidden', 'true');
  box.className = 'ad-select-menu';
  box.id = 'ad-select-list-' + (++serial);
  box.setAttribute('role', 'listbox');
  if ('showPopover' in box) box.setAttribute('popover', 'manual');
  const attrs = ['aria-controls', 'aria-expanded', 'aria-activedescendant'];
  const changes = new MutationObserver(records => {
    if (!menu) return;
    if (records.some(record => select.contains(record.target))) draw();
    else if (!select.isConnected || select.matches(':disabled') || !visible(select)) closeMenu();
  });
  const size = new ResizeObserver(schedulePlace);
  menu = {select, box, scrim, changes, size, rows:new Map(), choices:[], active:null, activeOption:null,
    frame:0, search:'', typedAt:0, previous:attrs.map(name => [name, select.getAttribute(name)])};
  select.focus({preventScroll:true});
  document.body.append(scrim, box);
  if (box.showPopover) box.showPopover();
  select.setAttribute('aria-expanded', 'true');
  select.setAttribute('aria-controls', box.id);
  changes.observe(select, {childList:true, subtree:true, characterData:true, attributes:true,
    attributeFilter:['disabled','hidden','label','selected','value','multiple','size']});
  for (let el = select.parentElement; el; el = el.parentElement) {
    changes.observe(el, {childList:true, attributes:true, attributeFilter:['hidden','disabled','open','style','class']});
  }
  size.observe(select);
  draw('center');
}

function choose(index) {
  if (!menu || !enabled(index)) return;
  const {select} = menu;
  const option = select.options[index];
  if (!option || option.matches(':disabled') || option.hidden || option.parentElement.hidden) { draw(); return; }
  const changed = select.selectedIndex !== index;
  select.selectedIndex = index;
  closeMenu();
  if (changed) {
    select.dispatchEvent(new Event('input', {bubbles:true}));
    select.dispatchEvent(new Event('change', {bubbles:true}));
  }
}

function move(index) {
  if (!enabled(index)) return;
  menu.activeOption = menu.select.options[index];
  activate(index);
}

function typeAhead(key) {
  const {choices, active, select} = menu;
  const now = performance.now();
  const previous = now - menu.typedAt < 700 ? menu.search : '';
  menu.search = previous + key.toLocaleLowerCase();
  menu.typedAt = now;
  const repeat = [...menu.search].every(letter => letter === menu.search[0]);
  const prefix = repeat ? menu.search[0] : menu.search;
  const start = Math.max(0, choices.indexOf(active) + (repeat ? 1 : 0));
  for (let offset = 0; offset < choices.length; offset++) {
    const i = choices[(start + offset) % choices.length];
    if (select.options[i].label.trim().toLocaleLowerCase().startsWith(prefix)) { move(i); break; }
  }
}

document.addEventListener('pointerdown', event => {
  if (menu && !menu.box.contains(event.target) && event.target !== menu.select) {
    if (sheet.matches) event.preventDefault();
    else closeMenu();
  }
}, true);
document.addEventListener('mousedown', event => {
  if (event.button !== 0) return;
  if (source(event.target) || menu?.box.contains(event.target)) event.preventDefault();
}, true);
document.addEventListener('click', event => {
  if (menu && sheet.matches) {
    const r = menu.box.getBoundingClientRect();
    const outside = !menu.box.contains(event.target) || (event.target === menu.box &&
      (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom));
    if (outside) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu();
      return;
    }
  }
  const option = event.target.closest?.('.ad-select-menu [role=option]');
  if (menu && option && menu.box.contains(option)) { choose(Number(option.dataset.index)); return; }
  const select = source(event.target);
  if (!select) return;
  event.preventDefault();
  if (menu?.select === select) closeMenu(); else openMenu(select);
}, true);
document.addEventListener('pointermove', event => {
  if (event.pointerType === 'touch' || !menu) return;
  const option = event.target.closest?.('.ad-select-menu [role=option]');
  if (option && menu.box.contains(option) && enabled(+option.dataset.index)) {
    menu.activeOption = menu.select.options[+option.dataset.index];
    activate(+option.dataset.index, false);
  }
});
document.addEventListener('focusin', event => {
  if (menu && event.target !== menu.select && !menu.box.contains(event.target)) closeMenu();
});
document.addEventListener('change', event => {
  if (menu && event.target === menu.select) { menu.activeOption = null; draw(); }
});
document.addEventListener('keydown', event => {
  const select = source(event.target);
  if (!select || event.ctrlKey || event.metaKey || event.isComposing) return;
  const key = event.key;
  const expanded = menu?.select === select;
  if (key === 'Tab') { if (expanded) { if (enabled(menu.active)) choose(menu.active); else closeMenu(); } return; }
  if (key === 'Escape' && !expanded) return;
  if (event.altKey && key !== 'ArrowDown' && key !== 'ArrowUp') return;
  const char = key.length === 1 && key !== ' ';
  if (!char && !['Enter',' ','Escape','ArrowDown','ArrowUp','Home','End'].includes(key)) return;
  event.preventDefault();
  event.stopPropagation();
  if (expanded && (key === 'Escape' || (event.altKey && key === 'ArrowUp'))) { closeMenu(); return; }
  if (expanded && (key === 'Enter' || key === ' ')) { if (enabled(menu.active)) choose(menu.active); else closeMenu(); return; }
  if (!expanded) openMenu(select);
  if (!menu) return;
  const {choices, active} = menu;
  if (char) typeAhead(key);
  else if (key === 'Home') move(choices[0]);
  else if (key === 'End') move(choices.at(-1));
  else if (expanded && (key === 'ArrowUp' || key === 'ArrowDown')) {
    const step = key === 'ArrowUp' ? -1 : 1;
    move(choices[Math.max(0, Math.min(choices.length - 1, choices.indexOf(active) + step))]);
  }
}, true);
document.addEventListener('keyup', event => {
  if (source(event.target) && (event.key === ' ' || event.key === 'Enter')) event.preventDefault();
}, true);
document.addEventListener('scroll', event => {
  if (menu && !menu.box.contains(event.target)) schedulePlace();
}, {capture:true, passive:true});
window.addEventListener('resize', schedulePlace);
window.visualViewport?.addEventListener('resize', schedulePlace);
window.visualViewport?.addEventListener('scroll', schedulePlace);
window.addEventListener('pagehide', closeMenu);
document.documentElement.classList.add('ad-select-enabled');
