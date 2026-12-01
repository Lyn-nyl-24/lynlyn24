// Fold Latin accents while retaining Hangul syllables and mathematical symbols.
export const fold = text => text.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
  .normalize('NFC').toLowerCase().trim();

export function prepareSearch({ pages, records, terms }) {
  const entries = [...pages, ...records.map(([id, title, context, keywords]) =>
    ({ kind: 'Atlas', title, context, keywords, ids: [id], url: 'topologies/database/#' + id }))];
  function indexItem(item) {
    const title = fold(item.title);
    const ids = item.ids.map(fold);
    return { item, title, ids, text: [title, ...ids, fold([item.kind, item.context, item.keywords].join(' '))].join(' ') };
  }
  const indexed = entries.map(indexItem);
  const glossary = new Map();
  for (const [en, ko] of Object.entries(terms)) {
    const key = fold(ko);
    if (!glossary.has(key)) glossary.set(key, []);
    glossary.get(key).push(fold(en));
  }
  function addStacks(chapters) {
    for (const [key, chapter, rows] of chapters) {
      for (const [tag, kind, name, label, section] of rows) {
        const formal = ['definition','lemma','theorem','proposition'].includes(kind);
        indexed.push(indexItem({ kind: 'Stacks', title: name, context: chapter,
          ids: formal ? ['S-' + tag,tag] : [tag], keywords: ['tag', kind, label, section].join(' '),
          url: 'topologies/database/stacks/' + key + '/#tag-' + tag }));
      }
    }
  }
  function search(query, kind) {
    const phrase = fold(query);
    if (!phrase && !kind) return [];
    const terms = phrase.split(/\s+/u).filter(Boolean);
    const groups = terms.map(term => [term, ...(glossary.get(term) ?? [])]);
    const phrases = [phrase, ...(glossary.get(phrase) ?? [])].filter(Boolean);
    const matches = [];
    for (const { item, title, ids, text } of indexed) {
      if (kind && kind !== item.kind) continue;
      if (!phrases.some(p => text.includes(p)) && !groups.every(group => group.some(term => text.includes(term)))) continue;
      const score = ids.includes(phrase) ? 5 : phrases.includes(title) ? 4 :
        phrases.some(p => title.startsWith(p)) ? 3 : phrases.some(p => title.includes(p)) ? 2 :
        groups.length && groups.every(group => group.some(term => title.includes(term))) ? 1 : 0;
      matches.push({ item, score });
    }
    return matches.sort((a, b) => b.score - a.score).map(({item}) => {
      const formalId = item.kind === 'Stacks' && item.ids.length === 2 && item.ids[0];
      return formalId && fold(formalId) === phrase ? {...item,url:'topologies/database/statements/#' + formalId} : item;
    });
  }
  return { search, addStacks };
}

async function enableSearch(panel) {
  const query = panel.querySelector('input');
  const scope = panel.querySelector('select');
  const status = panel.querySelector('[role=status]');
  const results = document.querySelector('#search-results');
  const more = document.querySelector('#search-more');
  const browse = document.querySelector('#search-browse');
  const initial = new URL(location.href).searchParams;
  query.value = initial.get('q') ?? '';
  scope.value = initial.get('kind') ?? '';
  if (scope.selectedIndex < 0) scope.selectedIndex = 0;
  const root = new URL(panel.dataset.root, document.baseURI);
  let load, stacksLoad, revision = 0, matches = [], shown = 0;
  function showBatch() {
    const batch = matches.slice(shown, shown + 30);
    for (const item of batch) {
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
      tag.textContent = [item.kind, item.ids.at(item.kind === 'Reference' ? 0 : -1)].filter(Boolean).join(' · ');
      link.append(title, tag);
      li.append(link);
      results.append(li);
    }
    shown += batch.length;
    more.hidden = shown >= matches.length;
    status.textContent = matches.length ? 'Showing ' + shown + ' of ' + matches.length +
      (matches.length === 1 ? ' result.' : ' results.') : 'No matches. Try a shorter term or a different collection.';
  }
  async function update(save) {
    const version = ++revision;
    if (save) {
      const url = new URL(location.href);
      for (const [key, value] of [['q', query.value.trim()], ['kind', scope.value]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      history.replaceState(history.state, '', url);
    }
    results.replaceChildren();
    more.hidden = true;
    browse.hidden = false;
    status.textContent = '';
    if (!query.value.trim() && !scope.value) return;
    status.textContent = 'Loading search…';
    try {
      load ??= import(new URL(panel.dataset.index, document.baseURI).href).then(module => prepareSearch(module.default));
      const index = await load;
      if (version !== revision) return;
      let incomplete = false;
      if (!scope.value || scope.value === 'Stacks') {
        try {
          stacksLoad ??= import(new URL(panel.dataset.stacks, document.baseURI).href).then(module => index.addStacks(module.default));
          await stacksLoad;
        } catch {
          stacksLoad = undefined;
          incomplete = true;
        }
      }
      if (version !== revision) return;
      matches = index.search(query.value, scope.value);
      shown = 0;
      browse.hidden = matches.length > 0;
      showBatch();
      if (incomplete) status.textContent += ' The Stacks index could not load.';
    } catch {
      if (version !== revision) return;
      load = undefined;
      status.textContent = 'Search could not load. Reload the page or browse the indexes below.';
    }
  }
  more.addEventListener('click', () => {
    const first = results.children.length;
    showBatch();
    results.children[first]?.querySelector('a').focus();
  });
  let timer;
  query.addEventListener('input', () => {
    ++revision;
    clearTimeout(timer);
    timer = setTimeout(() => update(true), 100);
  });
  scope.addEventListener('change', () => update(true));
  panel.hidden = false;
  await update(false);
}

if (typeof document !== 'undefined') {
  const panel = document.querySelector('[data-search-panel]');
  if (panel) enableSearch(panel);
}
