// Keep scrolling independent of the URL and history. Only explicit links
// navigate. Read O(log n) positions per animation frame, without caching
// coordinates that can shift when fonts, diagrams or translations change.
export function currentAnchor(anchors, line) {
  let low = 0, high = anchors.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (anchors[mid].getBoundingClientRect().top <= line) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

// Browsers may preserve encoded punctuation in location.hash but not in a
// locally generated href. A malformed external fragment remains unmatched.
function fragmentId(hash) {
  try { return decodeURIComponent(hash.slice(1)); }
  catch { return ''; }
}

export function focusAnchor(target, hash, event, schedule) {
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  // Selecting the same fragment again does not dispatch hashchange.
  if (fragmentId(hash) === target.id) {
    event.preventDefault();
    target.scrollIntoView({ block: 'start' });
    schedule();
  }
}

export function linkCopy(copy, manual, status, write) {
  const input = manual.querySelector('input');
  let revision = 0, pending, timer;
  function reset() {
    if (!pending && !timer && manual.hidden) return;
    revision++;
    pending = undefined;
    clearTimeout(timer);
    timer = undefined;
    manual.hidden = true;
    status.textContent = '';
    copy.textContent = 'Copy link';
  }
  async function request(address, label) {
    if (pending === address) return;
    reset();
    const version = revision;
    pending = address;
    try {
      await write(address);
    } catch {
      // A late permission rejection must not steal focus after navigation.
      if (version !== revision) return;
      pending = undefined;
      input.value = address;
      manual.hidden = false;
      input.focus();
      input.select();
      status.textContent = 'Copy the selected address manually.';
      return;
    }
    if (version !== revision) return;
    pending = undefined;
    status.textContent = 'Link copied for ' + label + '.';
    copy.textContent = 'Copied';
    timer = setTimeout(() => { copy.textContent = 'Copy link'; }, 1800);
  }
  return { request, reset };
}

function enableReader(nav) {
  const details = nav.querySelector('details');
  const summary = details.querySelector('summary');
  const list = details.querySelector('ul');
  const position = nav.querySelector('.reader-position');
  const total = position.textContent;
  const title = nav.querySelector('.reader-current');
  const links = [...list.querySelectorAll('[data-reader-jump]')];
  const anchors = links.map(link => document.getElementById(link.hash.slice(1)));
  if (!anchors.length || anchors.some(anchor => !anchor)) return;
  const indices = new Map(anchors.map((anchor, index) => [anchor.id, index]));
  const copy = nav.querySelector('[data-copy-link]');
  const status = nav.querySelector('[role=status]');
  const manual = nav.querySelector('.reader-manual');
  const clipboard = linkCopy(copy, manual, status, address => navigator.clipboard.writeText(address));
  let current, frame;
  const line = () => parseFloat(getComputedStyle(anchors[0]).scrollMarginBlockStart) + 1;
  let boundary = line();

  function update() {
    let index = currentAnchor(anchors, boundary);
    // A short final paragraph may be unable to scroll up to the sticky bar.
    if (location.hash && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 1) {
      const requested = indices.get(fragmentId(location.hash));
      if (requested > index && anchors[requested].getBoundingClientRect().top < innerHeight) index = requested;
    }
    const link = links[index];
    const label = link?.textContent ?? '';
    const lang = link?.lang || 'en';
    if (current === index && title.textContent === label && title.lang === lang) return;
    if (current !== index) clipboard.reset();
    links[current]?.removeAttribute('aria-current');
    current = index;
    link?.setAttribute('aria-current', 'location');
    position.textContent = link ? (index + 1) + ' / ' + links.length : total;
    title.textContent = label;
    title.lang = lang;
    copy.setAttribute('aria-label', 'Copy link to ' + (label || 'this note'));
  }
  function schedule() {
    frame ??= requestAnimationFrame(() => { frame = undefined; update(); });
  }

  function closeManual() {
    clipboard.reset();
    copy.focus({ preventScroll: true });
  }
  manual.querySelector('button').addEventListener('click', closeManual);
  copy.addEventListener('click', () => {
    // Scroll and click can arrive before the next animation frame.
    update();
    const link = links[current];
    const address = nav.dataset.noteUrl + (link?.hash ?? '');
    clipboard.request(address, link?.textContent || 'this note');
  });

  details.addEventListener('toggle', () => {
    if (!details.open) return;
    const row = links[current]?.parentElement;
    list.scrollTop = row ? row.offsetTop - (list.clientHeight - row.offsetHeight) / 2 : 0;
  });
  list.addEventListener('click', event => {
    const link = event.target.closest('[data-reader-jump]');
    if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    details.open = false;
    const target = document.getElementById(link.hash.slice(1));
    focusAnchor(target, location.hash, event, schedule);
  });
  function dismiss(event) {
    if (!details.contains(event.target)) details.open = false;
    if (!manual.contains(event.target) && event.target !== copy) clipboard.reset();
  }
  document.addEventListener('focusin', dismiss);
  document.addEventListener('click', dismiss);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (details.open) {
      details.open = false;
      summary.focus();
    } else if (!manual.hidden) closeManual();
    else clipboard.reset();
  });
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('hashchange', schedule);
  window.addEventListener('pageshow', schedule);
  window.addEventListener('pagehide', clipboard.reset);
  window.addEventListener('resize', () => { boundary = line(); schedule(); });
  if (typeof ResizeObserver === 'function') new ResizeObserver(schedule).observe(document.body);
  new MutationObserver(schedule).observe(list, { subtree: true, characterData: true, childList: true });
  nav.dataset.enhanced = '';
  copy.hidden = false;
  update();
}

if (typeof document !== 'undefined') {
  const nav = document.querySelector('.reader-contents');
  if (nav) enableReader(nav);
}
