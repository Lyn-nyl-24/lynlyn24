const normalize = value => value.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu,'$1')
  .normalize('NFC').toLowerCase().trim();
const formal = new Set(['definition','lemma','proposition','theorem']);
const covered = {
  reviewed: row => row.reviewed, pending: row => !row.reviewed,
  linked: row => row.linked, indexed: row => !row.linked,
};
const locator = /^(?:https:\/\/stacks\.math\.columbia\.edu\/tag\/|(?:stacks(?: project)?\s+)?(?:tag|태그)\s+|s-|#tag-)([a-z0-9]{4})\/?$/u;

export function prepareTagSearch(groups) {
  const byTag = new Map();
  const chapters = new Map();
  for (const [chapterKey, chapterName, rows] of groups) {
    const chapter = [];
    chapters.set(chapterKey, chapter);
    for (const [tag, kind, name, label, sectionName, linked, reviewed, sectionTag] of rows) {
      const row = {
        chapterKey, chapterName, tag, kind, name, linked, reviewed, sectionTag,
        search: normalize([tag, kind, name, label, chapterName, sectionName].join(' ')),
      };
      byTag.set(tag, row);
      chapter.push(row);
    }
  }
  return ({query = '', kind, chapter, section = '', coverage}) => {
    const input = normalize(query);
    const explicit = locator.exec(input)?.[1];
    const exact = byTag.get((explicit ?? input).toUpperCase());
    const sectionTag = section.trim().toUpperCase();
    const terms = input.split(/[\s‐‑–-]+/u).filter(Boolean);
    if (input && !terms.length && !kind && !chapter && !sectionTag && !coverage) return [];
    const eligible = row => (!kind || kind === row.kind || kind === 'formal' && formal.has(row.kind)) &&
      (!chapter || chapter === row.chapterKey) && (!sectionTag || row.sectionTag.startsWith(sectionTag)) &&
      (!coverage || Object.hasOwn(covered, coverage) && covered[coverage](row));
    const result = exact && eligible(exact) ? [exact] : [];
    // A citation is unambiguous. A plain four-letter word can be both a tag
    // and prose, so keep all other text matches after the exact tag.
    if (explicit) return input.startsWith('s-') && !formal.has(exact?.kind) ? [] : result;
    const candidates = chapter ? chapters.get(chapter) ?? [] : byTag.values();
    for (const row of candidates) {
      if (row !== exact && eligible(row) && terms.every(term => row.search.includes(term))) result.push(row);
    }
    return result;
  };
}

function enableTagSearch(panel) {
  const query = document.getElementById('stacks-query');
  const kind = document.getElementById('stacks-kind');
  const chapter = document.getElementById('stacks-chapter');
  const section = document.getElementById('stacks-section');
  const coverage = document.getElementById('stacks-coverage');
  const status = document.getElementById('stacks-status');
  const matches = document.getElementById('stacks-matches');
  const more = document.getElementById('stacks-more');
  let index;
  let requestId = 0;
  let shown = 0;
  let current = [];

  function make(tag, text, className = '') {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }
  function showMore() {
    const batch = current.slice(shown,shown + 50);
    const items = document.createDocumentFragment();
    for (const row of batch) {
      const item = make('li','');
      const link = make('a','','stacks-tag');
      link.href = row.chapterKey + '/#tag-' + row.tag;
      link.append(make('code',row.tag));
      const text = make('div','');
      text.append(make('span',row.name,'stacks-name'),make('p',row.kind + ' · ' + row.chapterName +
        (row.reviewed ? ' · direct property mapping' : row.linked ? ' · catalogue citation' : ''),'property-context'));
      item.append(link,text);
      items.append(item);
    }
    matches.append(items);
    shown += batch.length;
    more.hidden = shown >= current.length;
    status.textContent = current.length
      ? 'Showing ' + shown.toLocaleString() + ' of ' + current.length.toLocaleString() + ' matching tags'
      : 'No matching tags';
  }

  const dataUrl = new URL(panel.dataset.stacksIndex, document.baseURI);
  let timer;
  async function search() {
    clearTimeout(timer);
    const request = ++requestId;
    const filters = {query: query.value.trim(), kind: kind.value, chapter: chapter.value,
      section: section.value.trim(), coverage: coverage.value};
    current = [];
    shown = 0;
    matches.replaceChildren();
    more.hidden = true;
    if (!Object.values(filters).some(Boolean)) {
      status.textContent = '';
      return;
    }
    if (!index) status.textContent = 'Loading the tag index…';
    try {
      index ??= import(dataUrl.href).then(module => prepareTagSearch(module.default))
        .catch(error => { index = undefined; throw error; });
      const find = await index;
      if (request !== requestId) return;
      current = find(filters);
      showMore();
    } catch {
      if (request === requestId) status.textContent = 'The search index could not load. Browse the chapter list below.';
    }
  }
  function schedule(event) {
    ++requestId;
    clearTimeout(timer);
    more.hidden = true;
    if (!event.isComposing && event.type !== 'compositionstart') timer = setTimeout(search, 100);
  }
  for (const input of [query, section]) {
    for (const event of ['input','compositionstart','compositionend']) input.addEventListener(event, schedule);
  }
  for (const select of [kind, chapter, coverage]) select.addEventListener('change', search);
  more.addEventListener('click', () => {
    const first = shown;
    showMore();
    matches.children[first]?.querySelector('a').focus();
  });
  const params = new URLSearchParams(location.search);
  for (const [key,select] of [['kind',kind],['chapter',chapter],['coverage',coverage]]) {
    if ([...select.options].some(option => option.value === params.get(key))) select.value = params.get(key);
  }
  if (/^[a-z0-9]{1,4}$/iu.test(params.get('section') ?? '')) section.value = params.get('section').toUpperCase();
  if (params.has('q')) query.value = params.get('q');
  panel.hidden = false;
  if (query.value || kind.value || chapter.value || section.value || coverage.value) search();
}

if (typeof document !== 'undefined') {
  const panel = document.querySelector('[data-stacks-index]');
  if (panel) enableTagSearch(panel);
}
