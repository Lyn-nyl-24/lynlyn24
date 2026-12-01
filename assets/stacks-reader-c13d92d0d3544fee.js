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

async function get(url, options) {
  const response = await fetch(url, options);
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


const feed = 'https://raw.githubusercontent.com/Lyn-nyl-24/lynlyn24/';
const tagPattern = /^[0-9A-Z]{4}$/u;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/u;
function unpackTags(packed) {
  if (typeof packed !== 'string' || packed.length % 4 || /[^A-Z0-9]/u.test(packed)) throw new Error('Invalid tag list');
  const tags = packed.match(/.{4}/gu) ?? [];
  if (new Set(tags).size !== tags.length) throw new Error('Duplicate tag');
  return tags;
}
// A saved edition is a fallback when the data host is unreachable.
const cacheBucket = 'lynlyn24:stacks-reader:v1:' + indexUrl.origin + new URL('.', location.href).pathname;
const savedIndex = new URL('last-checked-index', location.href).href;
async function cacheStore() {
  try { return await caches.open(cacheBucket); } catch { return null; }
}

function decodeCatalogue(pointer, data) {
  if (pointer.version !== 1 || !/^[a-f0-9]{40}$/u.test(pointer.commit)) throw new Error('Invalid edition pointer');
  const root = feed + pointer.commit + '/';
  const active = new Set(unpackTags(data.active));
  const activeReady = unpackTags(data.ready);
  const historical = new Set(unpackTags(data.historical ?? ''));
  const ready = [...activeReady, ...historical];
  if (data.version !== 1 || !active.size || !dayPattern.test(data.checked) ||
      typeof data.hashes !== 'string' || data.hashes.length !== 64 * ready.length || /[^0-9a-f]/u.test(data.hashes) ||
      activeReady.some(tag => !active.has(tag)) || [...historical].some(tag => active.has(tag))) throw new Error('Invalid edition catalog');
  return {root, active, historical, checked:data.checked, ready:new Map(ready.map((tag,i) => [tag,data.hashes.slice(i*64,(i+1)*64)]))};
}
async function liveCatalogue() {
  const cache = await cacheStore();
  try {
    const options = {signal: AbortSignal.timeout(6000), credentials:'omit', referrerPolicy:'no-referrer'};
    const pointer = await (await get(feed + 'stacks-reader-data/latest.json', options)).json();
    if (pointer.version !== 1 || !/^[a-f0-9]{40}$/u.test(pointer.commit)) throw new Error('Invalid edition pointer');
    const data = await (await get(feed + pointer.commit + '/catalog.json', options)).json();
    const result = decodeCatalogue(pointer, data);
    if (cache) await cache.put(savedIndex, Response.json([pointer, data])).catch(() => {});
    return result;
  } catch (error) {
    const saved = cache && await cache.match(savedIndex);
    if (!saved) throw error;
    return {...decodeCatalogue(...await saved.json()), saved:true};
  }
}

async function liveEntry(live, tag) {
  const cache = await cacheStore();
  const url = live.root + 'entries/' + tag.slice(0,2) + '/' + tag + '.gz';
  const key = new URL('checked-entry-' + tag + '-' + live.ready.get(tag), location.href).href;
  const saved = cache && await cache.match(key);
  let raw;
  if (saved) raw = await saved.arrayBuffer();
  else {
    const response = await get(url, {signal: AbortSignal.timeout(6500), credentials:'omit', referrerPolicy:'no-referrer'});
    const bytes = new Uint8Array(await response.arrayBuffer());
    const stream = new Blob([bytes]).stream();
    raw = bytes[0] === 31 && bytes[1] === 139 ?
      await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes;
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  const hex = Array.from(digest, byte => byte.toString(16).padStart(2,'0')).join('');
  if (hex !== live.ready.get(tag)) {
    if (saved) await cache.delete(key).catch(() => {});
    throw new Error('Entry checksum mismatch');
  }
  const entry = JSON.parse(new TextDecoder().decode(raw));
  if (entry.tag !== tag || !Array.isArray(entry.trail) || !entry.html || !dayPattern.test(entry.checked)) throw new Error('Invalid entry');
  if (cache && !saved) {
    try {
      await cache.put(key, new Response(raw));
      const entries = (await cache.keys()).filter(request => request.url !== savedIndex);
      await Promise.all(entries.slice(0, Math.max(0, entries.length - 24)).map(request => cache.delete(request)));
    } catch { /* Storage is optional for reading. */ }
  }
  return entry;
}
async function catalogue() {
  const [baseline, live] = await Promise.all([
    get(indexUrl).then(response => response.json()).catch(() => null), liveCatalogue().catch(() => null)
  ]);
  if (!baseline && !live) throw new Error('No reading edition available');
  const files = new Map();
  for (const [file, ids] of baseline?.groups ?? []) {
    if (!/^passages-[0-9a-f]{16}\.gz$/u.test(file)) throw new Error('Invalid archive group');
    for (const tag of unpackTags(ids)) files.set(tag, file);
  }
  const available = live ? new Set([...live.active].filter(tag => files.has(tag) || live.ready.has(tag))) : new Set(files.keys());
  if (!available.size) throw new Error('No readable entries');
  if (live) reader.querySelector('[data-edition]').textContent = available.size.toLocaleString('en-US') +
    ' readable entries · Official index checked ' + live.checked + (live.saved ? ' · Saved index' : '');
  return {files, live, available, tags:[...available]};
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
  const requested = new URL(location.href).searchParams.get('tag')?.toUpperCase();
  if (mode !== 'random' && requested && requested !== (current ?? '015I')) reader.querySelector('section').hidden = true;
  status.textContent = 'Loading entry…';
  try {
    catalog ??= catalogue().catch(error => { catalog = undefined; throw error; });
    const {files, live, available, tags} = await catalog;
    if (request !== sequence) return;
    const param = new URL(location.href).searchParams.get('tag');
    const tag = mode === 'random' || param === null ? draw(tags, current) : param.toUpperCase();
    const historical = live && !live.active.has(tag) && (files.has(tag) || live.historical.has(tag));
    if (!available.has(tag) && !historical) {
      reader.querySelector('section').hidden = true;
      status.textContent = live?.active.has(tag) ? 'This entry is in the official index and is awaiting typesetting.' : 'This tag is outside the reader collection. Choose a random entry or browse the tag index.';
      if (/^[A-Z0-9]{4}$/u.test(tag)) {
        const link = document.createElement('a');
        link.href = official + tag;
        link.textContent = 'Open the official tag';
        status.append(' ', link);
      }
      return;
    }
    let entry, failed = false;
    if (live?.ready.has(tag)) {
      try { entry = await liveEntry(live, tag); } catch { failed = true; }
    }
    if (!entry && files.has(tag)) entry = (await group(files.get(tag))).find(row => row.tag === tag);
    if (request !== sequence) return;
    if (!entry) throw new Error('Missing tag');
    display(entry, available);
    reader.querySelector('[data-passage-edition]').textContent = historical ?
      'Historical entry · No longer listed as a formal entry in the official index · ' +
      (entry.checked ? 'Last checked ' + entry.checked : 'Archived November 2025') : entry.checked ? 'Official text checked ' + entry.checked :
      'Archived November 2025' + (failed || !live ? ' · Updated edition unavailable' : '');
    reader.querySelector('section').hidden = false;
    if (mode === 'random') history.pushState(null, '', currentUrl(tag));
    else if (param !== tag) history.replaceState(history.state, '', currentUrl(tag));
    status.textContent = '';
    if (mode === 'random') heading.focus({preventScroll:true});
  } catch {
    if (request !== sequence) return;
    status.textContent = 'The entry could not load. Reload to retry, or choose another entry.';
    const tag = new URL(location.href).searchParams.get('tag')?.toUpperCase();
    if (tag && tagPattern.test(tag)) {
      const link = document.createElement('a');
      link.href = official + tag;
      link.textContent = 'Open the official tag';
      status.append(' ', link);
    }
    if (new URL(location.href).searchParams.has('tag') && mode !== 'random') reader.querySelector('section').hidden = true;
  }
}
button.hidden = false;
button.addEventListener('click', () => openEntry('random'));
addEventListener('popstate', () => openEntry('history'));
openEntry('initial');
