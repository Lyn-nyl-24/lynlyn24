const reader = document.querySelector('[data-stacks-reader]');
const button = reader.querySelector('[data-random]');
const status = reader.querySelector('[role=status]');
const heading = reader.querySelector('#entry-heading');
const content = reader.querySelector('[data-passage]');
const indexUrl = new URL(reader.dataset.index, document.baseURI);
const official = 'https://stacks.math.columbia.edu/tag/';
const currentUrl = tag => {
  const url = new URL(location.href);
  url.searchParams.set('tag', tag);
  url.hash = '';
  return url;
};
let catalog, current, sequence = 0;
let cachedGroup, cachedRows;

async function get(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Reading data unavailable');
  return response;
}

async function group(file) {
  if (file !== cachedGroup) {
    cachedGroup = file;
    cachedRows = (async () => {
      const bytes = new Uint8Array(await (await get(new URL(file, indexUrl))).arrayBuffer());
      // Hosts may apply Content-Encoding to a .gz file and decompress it in fetch.
      const stream = new Blob([bytes]).stream();
      return new Response(bytes[0] === 31 && bytes[1] === 139 ?
        stream.pipeThrough(new DecompressionStream('gzip')) : stream).json();
    })().catch(error => {
      if (cachedGroup === file) cachedGroup = undefined;
      throw error;
    });
  }
  return cachedRows;
}

async function catalogue() {
  const manifest = await (await get(indexUrl)).json();
  const files = new Map();
  for (const [file, ids] of manifest.groups) {
    for (const tag of ids.match(/.{4}/gu)) files.set(tag, file);
  }
  return { files, tags: [...files.keys()] };
}

function draw(tags, previous) {
  // Choose uniformly from every other entry without retrying a repeated draw.
  if (tags.length === 1) return tags[0];
  const skip = tags.indexOf(previous);
  const n = tags.length - Number(skip >= 0);
  const limit = 2 ** 32 - (2 ** 32 % n);
  const word = new Uint32Array(1);
  do { crypto.getRandomValues(word); } while (word[0] >= limit);
  const i = word[0] % n;
  return tags[skip >= 0 && i >= skip ? i + 1 : i];
}

function display(entry, files) {
  const {tag, kind, number, trail, html} = entry;
  heading.textContent = kind[0].toUpperCase() + kind.slice(1) + ' ' + number;
  const crumbs = reader.querySelector('[data-trail]');
  crumbs.replaceChildren();
  for (const [id, title] of trail) {
    if (crumbs.childNodes.length) crumbs.append(' · ');
    const link = document.createElement('a');
    link.href = official + id;
    link.textContent = title;
    crumbs.append(link);
  }
  // The importer allowlists the markup and validates every TeX-generated SVG.
  content.innerHTML = html;
  for (const a of content.querySelectorAll('a[href]')) {
    const target = a.href.startsWith(official) && a.href.slice(official.length);
    if (files.has(target)) a.href = currentUrl(target);
  }
  reader.querySelector('[data-original]').href = official + tag;
  const permalink = reader.querySelector('[data-permalink]');
  permalink.href = currentUrl(tag);
  permalink.textContent = 'Tag ' + tag + ' · Permalink';
  document.title = heading.textContent + ' (' + tag + ') — Stacks Project — Lynlyn24';
  current = tag;
}

async function openEntry(mode) {
  const request = ++sequence;
  status.textContent = 'Loading entry…';
  try {
    catalog ??= catalogue().catch(error => { catalog = undefined; throw error; });
    const {files, tags} = await catalog;
    if (request !== sequence) return;
    const param = new URL(location.href).searchParams.get('tag');
    const tag = mode === 'random' || param === null ? draw(tags, current) : param.toUpperCase();
    if (!files.has(tag)) {
      reader.querySelector('section').hidden = true;
      status.textContent = 'This tag is outside the reader collection. Choose a random entry or browse the tag index.';
      if (/^[A-Z0-9]{4}$/u.test(tag)) {
        const link = document.createElement('a');
        link.href = official + tag;
        link.textContent = 'Open the official tag';
        status.append(' ', link);
      }
      return;
    }
    const rows = await group(files.get(tag));
    if (request !== sequence) return;
    const entry = rows.find(row => row.tag === tag);
    if (!entry) throw new Error('Missing tag');
    display(entry, files);
    reader.querySelector('section').hidden = false;
    if (mode === 'random') history.pushState(null, '', currentUrl(tag));
    else if (param !== tag) history.replaceState(history.state, '', currentUrl(tag));
    status.textContent = '';
    if (mode === 'random') heading.focus({preventScroll:true});
  } catch {
    if (request !== sequence) return;
    status.textContent = 'The entry could not load. Reload to retry, or choose another entry.';
    if (new URL(location.href).searchParams.has('tag') && mode !== 'random') reader.querySelector('section').hidden = true;
  }
}
button.hidden = false;
button.addEventListener('click', () => openEntry('random'));
addEventListener('popstate', () => openEntry('history'));
openEntry('initial');
