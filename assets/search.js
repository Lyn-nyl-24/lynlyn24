// Fold Latin accents and typographic hyphens. Keep Hangul and mathematical minus signs.
export const fold = text => text.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
  .normalize('NFC').toLowerCase().replace(/[‐‑–]/gu, '-').trim().replace(/\s+/gu, ' ');

const formalKinds = new Set(['definition', 'lemma', 'theorem', 'proposition']);
const hasHangul = text => /\p{Script=Hangul}/u.test(text);
const stacksCitation = /^(?:stacks(?: project)?|스택스 프로젝트)(?: *: *| (?:(?:tag|태그) |(?=[a-z0-9]*\d)))([a-z0-9]{4})$/u;
const stacksLink = /^https:\/\/stacks\.math\.columbia\.edu\/tag\/([a-z0-9]{4})\/?$/u;
const statementId = /^s-[a-z0-9]{4}$/u;
const tagCitation = /^(?:tag|태그) ([a-z0-9]{4})$/u;
const localLink = /^(tag:|note:|ref:|tag\/|#)([a-z0-9][a-z0-9:._-]*)\/?$/u;

// Intersect a citation's namespace with the UI filter both before loading
// bundles and when querying them. Bare text still uses the ranked search.
function searchScope(query, filter) {
  const input = fold(query);
  const local = localLink.exec(input);
  const stacks = stacksCitation.exec(input)?.[1] ?? stacksLink.exec(input)?.[1]
    ?? (statementId.test(input) ? input : undefined);
  const required = stacks ? 'Stacks' : local?.[1] === 'note:' ? 'Note' : local?.[1] === 'ref:' ? 'Reference' : '';
  const kind = required || filter;
  const conflict = required && filter && required !== filter;
  const id = local?.[2] ?? stacks ?? tagCitation.exec(input)?.[1];
  return { input, id, kind, useLocal: !conflict && kind !== 'Stacks',
    useStacks: !conflict && !local && (!kind || kind === 'Stacks') };
}

function indexIds(groups) {
  const byId = new Map();
  for (const rows of groups) for (const { item, ids } of rows) {
    for (const id of ids) {
      const hits = byId.get(id);
      if (!hits) byId.set(id, [item]);
      else if (hits.at(-1) !== item) hits.push(item);
    }
  }
  return byId;
}

function indexItem(item) {
  const titles = [fold(item.title)];
  if (item.translatedTitle) titles.push(fold(item.translatedTitle));
  const ids = item.ids.map(fold);
  const text = [...titles, ...ids, fold([item.kind, item.context, item.keywords].join(' '))].join(' ');
  return { item, titles, ids, text };
}

// Match the longest glossary entry at each position, including in mixed-language
// queries such as "에탈 사상 flat". A translation may itself contain several words.
function makeGlossary(terms) {
  const glossary = new Map();
  let width = 1;
  for (const [en, ko] of Object.entries(terms)) {
    const key = fold(ko);
    if (!hasHangul(key)) continue;
    width = Math.max(width, key.split(' ').length);
    if (!glossary.has(key)) glossary.set(key, []);
    glossary.get(key).push(fold(en));
  }
  return phrase => {
    const phrases = [phrase, ...(glossary.get(phrase) ?? [])];
    const words = phrase.split(' ');
    const groups = [];
    for (let start = 0; start < words.length;) {
      let end = Math.min(start + width, words.length);
      while (end > start + 1 && !glossary.has(words.slice(start, end).join(' '))) end--;
      const key = words.slice(start, end).join(' ');
      groups.push([key, ...(glossary.get(key) ?? [])].map(choice => choice.split(' ')));
      start = end;
    }
    const matches = text => groups.every(group => group.some(choice => choice.every(word => text.includes(word))));
    return { phrases, matches };
  };
}

export function prepareSearch(data) {
  let collections = new Map(), stacks = [], plan = makeGlossary({});
  let localById = new Map(), stacksById = new Map();
  function addCatalogue({ pages, records, terms }) {
    const local = new Map();
    function add(item) {
      if (!local.has(item.kind)) local.set(item.kind, []);
      local.get(item.kind).push(indexItem(item));
    }
    for (const page of pages) add(page);
    for (const [id, title, context, keywords] of records) {
      add({ kind: 'Atlas', title, context, keywords, ids: [id], url: 'topologies/database/#' + id });
    }
    const byId = indexIds(local.values());
    plan = makeGlossary(terms);
    localById = byId;
    collections = local;
  }
  if (data) addCatalogue(data);

  function addStacks(chapters) {
    const indexed = chapters.flatMap(([key, chapter, rows]) => rows.map(([tag, kind, name, label, section]) =>
      indexItem({ kind: 'Stacks', title: name, context: chapter,
        ids: formalKinds.has(kind) ? ['S-' + tag, tag] : [tag], keywords: ['tag', kind, label, section].join(' '),
        url: 'topologies/database/stacks/' + key + '/#tag-' + tag })));
    stacksById = indexIds([indexed]);
    stacks = indexed;
  }

  function search(query, filter) {
    const { input, id, kind, useLocal, useStacks } = searchScope(query, filter);
    if (!input && !kind) return [];
    if (id) {
      const hits = useLocal ? (localById.get(id) ?? []).filter(item => !kind || item.kind === kind) : [];
      if (useStacks) for (const item of stacksById.get(id) ?? []) {
        hits.push(statementId.test(id) ? { ...item, url: 'topologies/database/statements/#' + item.ids[0] } : item);
      }
      return hits;
    }
    const selected = kind ? [kind === 'Stacks' ? stacks : collections.get(kind) ?? []] : [...collections.values(), stacks];
    if (!input) return selected[0].map(row => row.item);
    const { phrases, matches } = plan(input);
    // Six stable buckets avoid sorting tens of thousands of equal-score hits.
    const buckets = Array.from({ length: 6 }, () => []);
    for (const rows of selected) {
      for (const { item, titles, ids, text } of rows) {
        if (ids.includes(input)) {
          buckets[0].push(item);
          continue;
        }
        if (!matches(text)) continue;
        const rank = titles.some(title => phrases.includes(title)) ? 1
          : titles.some(title => phrases.some(p => title.startsWith(p))) ? 2
          : titles.some(title => phrases.some(p => title.includes(p))) ? 3
          : titles.some(matches) ? 4 : 5;
        buckets[rank].push(item);
      }
    }
    return buckets.flat();
  }
  return { search, addCatalogue, addStacks };
}

// Coalesce overlapping requests. A failed collection can be retried without
// rebuilding or duplicating the successful one.
function lazy(load, add) {
  let pending;
  return () => pending ??= Promise.resolve().then(load).then(add).then(() => true).catch(() => {
    pending = undefined;
    return false;
  });
}

export function searchLoader(loadCatalogue, loadStacks) {
  const index = prepareSearch();
  const catalogue = lazy(loadCatalogue, index.addCatalogue);
  const stacks = lazy(loadStacks, index.addStacks);
  return async (query, kind) => {
    const { input, id, useLocal, useStacks } = searchScope(query, kind);
    // Only free text needs the Korean glossary from the notebook bundle.
    const glossary = !id && hasHangul(input);
    const [localOK, stacksOK] = await Promise.all([
      useLocal || glossary ? catalogue() : true,
      useStacks ? stacks() : true,
    ]);
    const unavailable = (useLocal || useStacks) && !(useLocal && localOK || useStacks && stacksOK);
    const warning = !stacksOK ? 'The Stacks index could not load.'
      : !localOK ? 'The notebook index and Korean glossary could not load.' : '';
    return { index, unavailable, warning };
  };
}

function resultRow(item, root) {
  const li = document.createElement('li');
  const link = document.createElement('a');
  link.className = 'note-link';
  link.href = new URL(item.url, root);
  const name = document.createElement('strong');
  name.className = 'note-title';
  name.textContent = item.title;
  const context = document.createElement('small');
  context.className = 'note-summary';
  context.textContent = item.context ?? '';
  const title = document.createElement('span');
  title.append(name, context);
  const tag = document.createElement('span');
  tag.className = 'tag';
  const formal = item.kind === 'Stacks' && item.url.startsWith('topologies/database/statements/');
  tag.textContent = [item.kind, item.ids.at(item.kind === 'Reference' || formal ? 0 : -1)].filter(Boolean).join(' · ');
  link.append(title, tag);
  li.append(link);
  return li;
}

function enableSearch(panel) {
  const query = panel.querySelector('input');
  const scope = panel.querySelector('select');
  const status = panel.querySelector('[role=status]');
  const reset = panel.querySelector('#search-reset');
  const results = document.querySelector('#search-results');
  const more = document.querySelector('#search-more');
  const browse = document.querySelector('#search-browse');
  const root = new URL(panel.dataset.root, document.baseURI);
  const bundle = path => () => import(new URL(path, document.baseURI).href).then(module => module.default);
  const load = searchLoader(bundle(panel.dataset.index), bundle(panel.dataset.stacks));
  let revision = 0, matches = [], shown = 0, warning = '', timer, composing = false;

  function showBatch() {
    const batch = matches.slice(shown, shown + 30);
    results.append(...batch.map(item => resultRow(item, root)));
    shown += batch.length;
    more.hidden = shown >= matches.length;
    const count = matches.length ? 'Showing ' + shown + ' of ' + matches.length +
      (matches.length === 1 ? ' result.' : ' results.') : 'No matches. Try a shorter term or a different collection.';
    status.textContent = warning ? count + ' ' + warning : count;
  }

  function saveFilters() {
    const url = new URL(location.href);
    for (const [key, value] of [['q', query.value.trim()], ['kind', scope.value]]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href === location.href) return;
    try { history.replaceState(history.state, '', url); } catch { /* Search still works with restricted history. */ }
  }

  function cancel() {
    ++revision;
    clearTimeout(timer);
    more.hidden = true;
    results.removeAttribute('aria-busy');
  }

  async function update(save, focus = false) {
    cancel();
    const version = revision;
    if (save) saveFilters();
    const value = query.value.trim(), kind = scope.value;
    results.replaceChildren();
    browse.hidden = Boolean(value || kind);
    reset.hidden = !query.value && !kind;
    if (!value && !kind) {
      status.textContent = '';
      return;
    }
    results.setAttribute('aria-busy', 'true');
    status.textContent = 'Loading search…';
    const loaded = await load(value, kind);
    if (version !== revision) return;
    results.removeAttribute('aria-busy');
    if (loaded.unavailable) {
      browse.hidden = false;
      status.textContent = 'Search could not load. Reload the page or browse the indexes below.';
      return;
    }
    matches = loaded.index.search(value, kind);
    warning = loaded.warning;
    shown = 0;
    browse.hidden = matches.length > 0;
    showBatch();
    if (focus && document.activeElement === query) results.querySelector('a')?.focus();
  }

  function restore() {
    const params = new URL(location.href).searchParams;
    query.value = params.get('q') ?? '';
    scope.value = params.get('kind') ?? '';
    if (scope.selectedIndex < 0) scope.selectedIndex = 0;
    update(false);
  }
  function clear() {
    query.value = scope.value = '';
    update(true);
    query.focus();
  }
  function schedule() {
    cancel();
    reset.hidden = !query.value && !scope.value;
    if (!query.value.trim()) update(true);
    else timer = setTimeout(() => update(true), 150);
  }
  more.addEventListener('click', () => {
    const first = results.children.length;
    showBatch();
    results.children[first]?.querySelector('a').focus();
  });
  reset.addEventListener('click', clear);
  query.addEventListener('compositionstart', () => { composing = true; cancel(); });
  query.addEventListener('compositionend', () => { composing = false; schedule(); });
  query.addEventListener('input', event => {
    if (!composing && !event.isComposing) schedule();
  });
  query.addEventListener('keydown', event => {
    if (composing || event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      update(true, true);
    } else if (event.key === 'Escape' && (query.value || scope.value)) {
      event.preventDefault();
      clear();
    }
  });
  scope.addEventListener('change', () => update(true));
  addEventListener('popstate', restore);
  panel.hidden = false;
  restore();
}

if (typeof document !== 'undefined') {
  const panel = document.querySelector('[data-search-panel]');
  if (panel) enableSearch(panel);
}
