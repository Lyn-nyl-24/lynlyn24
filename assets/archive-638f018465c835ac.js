const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const orders = { title: 'A to Z', reverse: 'Z to A', date: 'Newest first', oldest: 'Oldest first' };

export function filterNotes(entries, { topic, book, year, saved, sort }, bookmarks) {
  const matches = entries.filter(({ data }) =>
    (!topic || data.topic.startsWith(topic)) && (!book || book === data.book) &&
    (!year || year === data.year) && (!saved || bookmarks.has(data.tag)));
  if (!Object.hasOwn(orders, sort)) return matches;
  return matches.sort((a,b) => {
    const title = collator.compare(a.title, b.title);
    if (sort === 'title' || sort === 'reverse') return sort === 'title' ? title : -title;
    const first = a.data.published, second = b.data.published;
    if (!first || !second) return Number(Boolean(second)) - Number(Boolean(first)) || title;
    return (sort === 'date' ? -1 : 1) * first.localeCompare(second) || title;
  });
}

export function readSaved(store, key) {
  const tags = JSON.parse(store.getItem(key) ?? '[]');
  if (!Array.isArray(tags) || tags.some(tag => typeof tag !== 'string' || !/^[0-9A-NP-Z]{4}$/.test(tag))) {
    throw new Error('Invalid saved note list.');
  }
  return new Set(tags);
}

// A blocked or rate-limited pushState must not reset earlier filters. Keep
// the current selection through storage events, and re-read on back/forward.
export function archiveHistory(browser) {
  let current = new URL(browser.location.href);
  return {
    get params() { return current.searchParams; },
    restore() { current = new URL(browser.location.href); },
    update(change) {
      for (const [field, value] of Object.entries(change)) {
        if (value) current.searchParams.set(field, value);
        else current.searchParams.delete(field);
      }
      if (current.href === browser.location.href) return;
      try { browser.history.pushState(browser.history.state, '', current.href); }
      catch { /* The current selection still applies within this page. */ }
    },
  };
}

function enhance() {
  const key = 'notebook:' + new URL('../', import.meta.url).pathname + ':saved';
  const save = document.querySelector('[data-save-note]');
  const archive = document.querySelector('.archive-filters');
  let saved;
  function refresh() {
    try { saved = readSaved(localStorage, key); }
    catch { saved = null; }
    if (save) {
      const active = saved?.has(save.dataset.saveNote);
      save.hidden = !saved;
      save.textContent = active ? 'Saved' : 'Save note';
      save.setAttribute('aria-pressed', String(Boolean(active)));
      save.parentElement.querySelector('[data-saved-link]').hidden = !saved;
    }
    if (archive) render();
  }
  save?.addEventListener('click', () => {
    const status = save.parentElement.querySelector('[role=status]');
    const tag = save.dataset.saveNote;
    try {
      const next = readSaved(localStorage, key);
      const removed = next.delete(tag);
      if (!removed) next.add(tag);
      localStorage.setItem(key, JSON.stringify([...next]));
      status.textContent = removed ? 'Note removed.' : 'Note saved in this browser.';
      refresh();
    } catch {
      status.classList.remove('visually-hidden');
      status.textContent = 'Could not save changes in this browser.';
    }
  });
  addEventListener('storage', event => { if (!event.key || event.key === key) refresh(); });
  addEventListener('pageshow', refresh);
  if (!archive) { refresh(); return; }

  const list = document.getElementById('note-archive');
  const entries = Array.from(list.children, element => ({
    element, data: element.dataset, title: element.querySelector('.note-title').textContent,
  }));
  const facets = [...archive.querySelectorAll('select')];
  const onlySaved = archive.querySelector('input');
  const sorts = [...document.querySelectorAll('[data-sort]')];
  const status = archive.querySelector('[role=status]');
  const fields = [...facets.map(select => select.name), 'saved', 'sort'];
  const route = archiveHistory(window);
  let lastSort = '';
  function render() {
    const params = route.params;
    const state = {};
    for (const select of facets) {
      select.value = params.get(select.name) ?? '';
      if (select.selectedIndex < 0) select.selectedIndex = 0;
      state[select.name] = select.value;
    }
    onlySaved.disabled = !saved;
    state.saved = onlySaved.checked = Boolean(saved) && params.get('saved') === '1';
    const order = params.get('sort');
    state.sort = Object.hasOwn(orders, order) ? order : '';
    const matches = filterNotes(entries, { ...state, sort: '' }, saved);
    const visible = new Set(matches);
    for (const entry of entries) entry.element.hidden = !visible.has(entry);
    // Mutating the DOM on a storage notification can drop keyboard focus.
    // Order the entire archive only when the sort changes, including hidden rows.
    if (state.sort !== lastSort) {
      const ordered = filterNotes(entries, { sort: state.sort }, saved);
      list.append(...ordered.map(entry => entry.element));
      lastSort = state.sort;
    }
    for (const button of sorts) {
      const first = button.dataset.sort, second = first === 'title' ? 'reverse' : 'oldest';
      button.dataset.next = state.sort === first ? second : first;
      button.setAttribute('aria-label', 'Sort by ' + first + ', ' + orders[button.dataset.next]);
      const direction = state.sort === first ? 1 : state.sort === second ? -1 : 0;
      button.firstElementChild.textContent = direction === 0 ? '↑↓' : (first === 'title' ? direction : -direction) > 0 ? '↑' : '↓';
    }
    const summary = matches.length ? matches.length + ' of ' + entries.length + ' notes' :
      state.saved && !saved.size ? 'No saved notes yet. Open a note and select Save note.' : 'No matches. Try resetting the filters.';
    status.textContent = summary + (state.sort ? ' · ' + orders[state.sort] : '') +
      (!saved ? ' · Saved notes are unavailable in this browser.' : '');
  }
  function update(change) {
    route.update(change);
    render();
  }
  for (const button of sorts) {
    button.previousElementSibling.hidden = true;
    button.hidden = false;
    button.addEventListener('click', () => update({ sort: button.dataset.next }));
  }
  for (const select of facets) select.addEventListener('change', () => update({ [select.name]: select.value }));
  onlySaved.addEventListener('change', () => update({ saved: onlySaved.checked ? '1' : '' }));
  archive.querySelector('[data-reset]').addEventListener('click', () => update(Object.fromEntries(fields.map(key => [key, '']))));
  addEventListener('popstate', () => { route.restore(); render(); });
  archive.hidden = false;
  refresh();
}

if (typeof document !== 'undefined') enhance();
