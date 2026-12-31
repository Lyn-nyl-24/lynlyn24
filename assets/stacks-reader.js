const official = 'https://stacks.math.columbia.edu/tag/';
const feed = 'https://raw.githubusercontent.com/Lyn-nyl-24/lynlyn24/';
const tagPattern = /^[0-9A-Z]{4}$/u;
const dayPattern = /^\d{4}-\d{2}-\d{2}$/u;

function unpackTags(packed) {
  if (typeof packed !== 'string' || packed.length % 4 || /[^A-Z0-9]/u.test(packed)) throw new Error('Invalid tag list');
  const tags = packed.match(/.{4}/gu) ?? [];
  if (new Set(tags).size !== tags.length) throw new Error('Duplicate tag');
  return tags;
}

function archiveFiles(data) {
  if (data.version !== 1 || !data.included || data.total !== data.included) throw new Error('Invalid archive');
  const files = new Map(), groups = new Map();
  for (const [file, ids] of data.groups) {
    if (!/^passages-[0-9a-f]{16}\.gz$/u.test(file)) throw new Error('Invalid archive group');
    const tags = unpackTags(ids);
    if (groups.has(file) || !tags.length || tags.length > 64) throw new Error('Invalid archive group size');
    groups.set(file, tags);
    for (const tag of tags) {
      if (files.has(tag)) throw new Error('Duplicate archive tag');
      files.set(tag, file);
    }
  }
  if (files.size !== data.included) throw new Error('Incomplete archive');
  return {files, groups};
}

function rootFor(pointer) {
  if (pointer.version !== 1 || !/^[a-f0-9]{40}$/u.test(pointer.commit)) throw new Error('Invalid edition pointer');
  return feed + pointer.commit + '/';
}

function decodeCatalogue(pointer, data) {
  const root = rootFor(pointer);
  const active = new Set(unpackTags(data.active));
  const activeReady = unpackTags(data.ready);
  const historical = new Set(unpackTags(data.historical ?? ''));
  const ready = [...activeReady, ...historical];
  if (data.version !== 1 || !active.size || !dayPattern.test(data.checked) ||
      typeof data.hashes !== 'string' || data.hashes.length !== 64 * ready.length || /[^0-9a-f]/u.test(data.hashes) ||
      activeReady.some(tag => !active.has(tag)) || [...historical].some(tag => active.has(tag))) throw new Error('Invalid edition catalog');
  return {root, active, historical, checked:data.checked, ready:new Map(ready.map((tag,i) => [tag,data.hashes.slice(i*64,(i+1)*64)]))};
}

export function validatePassage(entry, tag) {
  if (entry?.tag !== tag || !tagPattern.test(tag) || typeof entry.kind !== 'string' || !/^[a-z]+$/u.test(entry.kind) ||
      typeof entry.number !== 'string' || !/^\d+(?:\.\d+)+$/u.test(entry.number) ||
      !Array.isArray(entry.trail) || !entry.trail.length || entry.trail.some(crumb =>
        !Array.isArray(crumb) || !tagPattern.test(crumb[0]) || typeof crumb[1] !== 'string') ||
      typeof entry.html !== 'string' || !entry.html.startsWith('<article class="env-' + entry.kind + '">')) {
    throw new Error('Invalid Stacks entry');
  }
  return entry;
}

// Share concurrent requests, retaining just one completed response. An older
// request must never replace, or evict on failure, the latest successful one.
function share(load) {
  const pending = new Map();
  let latest, retained;
  return key => {
    latest = key;
    if (pending.has(key)) return pending.get(key);
    if (retained && retained.key === key) return retained.promise;
    const promise = load(key).then(value => {
      if (latest === key) retained = { key, promise };
      return value;
    }).finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  };
}

// Pages and proxies sometimes decompress .gz files before returning the body.
async function unpack(response) {
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 31 || bytes[1] !== 139) return bytes;
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function verified(raw, tag, expected) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  const hex = Array.from(digest, byte => byte.toString(16).padStart(2,'0')).join('');
  if (hex !== expected) throw new Error('Entry checksum mismatch');
  const entry = validatePassage(JSON.parse(new TextDecoder().decode(raw)), tag);
  if (!dayPattern.test(entry.checked)) throw new Error('Invalid check date');
  return entry;
}

export function createReaderStore(indexUrl, pageUrl, {
  request = globalThis.fetch, openCache = name => caches.open(name),
} = {}) {
  const bucket = 'lynlyn24:stacks-reader:v1:' + indexUrl.origin + new URL('.', pageUrl).pathname;
  const savedIndex = new URL('last-checked-index', pageUrl).href;
  const cache = Promise.resolve().then(() => openCache(bucket)).catch(() => null);

  async function get(url, signal = AbortSignal.timeout(6500)) {
    const response = await request(url, {signal, credentials:'omit', referrerPolicy:'no-referrer'});
    if (!response.ok) throw new Error('Reading data unavailable');
    return response;
  }

  async function savedCatalogue() {
    try {
      const saved = await (await cache)?.match(savedIndex);
      if (saved) return decodeCatalogue(...await saved.json());
    } catch { /* A failed cache lookup cannot block an online read. */ }
  }

  const liveCatalogue = share(async () => {
    const saved = savedCatalogue();
    try {
      const signal = AbortSignal.timeout(6000);
      const pointer = await (await get(feed + 'stacks-reader-data/latest.json', signal)).json();
      const root = rootFor(pointer);
      // The catalog is immutable under a commit URL. A fresh pointer is
      // sufficient to confirm whether we already have this exact edition.
      const previous = await saved;
      if (previous?.root === root) return previous;
      const data = await (await get(root + 'catalog.json', signal)).json();
      const result = decodeCatalogue(pointer, data);
      try { await (await cache)?.put(savedIndex, Response.json([pointer, data])); }
      catch { /* Reading is still possible without persistent storage. */ }
      return result;
    } catch (error) {
      const previous = await saved;
      if (!previous) throw error;
      return {...previous, saved:true};
    }
  });

  const archive = share(async () => archiveFiles(await (await get(indexUrl)).json()));
  const catalogue = share(async () => {
    const [{ files }, live] = await Promise.all([
      archive().catch(() => ({ files: new Map() })), liveCatalogue().catch(() => null),
    ]);
    const available = live ? new Set([...live.active].filter(tag => files.has(tag) || live.ready.has(tag))) : new Set(files.keys());
    if (!available.size) throw new Error('No readable entries');
    return {files, live, available, tags:[...available]};
  });

  const group = share(async file => {
    const raw = await unpack(await get(new URL(file, indexUrl)));
    const rows = JSON.parse(new TextDecoder().decode(raw));
    const tags = (await archive()).groups.get(file);
    if (!Array.isArray(rows) || rows.length !== tags.length) throw new Error('Incomplete archive group');
    return new Map(rows.map((row, index) => [tags[index], validatePassage(row, tags[index])]));
  });

  const liveEntry = share(async tag => {
    const live = await liveCatalogue();
    const hash = live.ready.get(tag);
    const key = new URL('checked-entry-' + tag + '-' + hash, pageUrl).href;
    const storage = await cache;
    try {
      const saved = await storage?.match(key);
      if (saved) return await verified(await saved.arrayBuffer(), tag, hash);
    } catch {
      // Discard damaged data and immediately retry the pinned URL. Cache
      // errors must not force the reader onto an older edition.
      try { await storage?.delete(key); } catch { /* Optional storage. */ }
    }
    const url = live.root + 'entries/' + tag.slice(0,2) + '/' + tag + '.gz';
    const raw = await unpack(await get(url));
    const entry = await verified(raw, tag, hash);
    if (storage) {
      try {
        await storage.put(key, new Response(raw));
        const entries = (await storage.keys()).filter(item => item.url !== savedIndex);
        await Promise.all(entries.slice(0, Math.max(0, entries.length - 24)).map(item => storage.delete(item)));
      } catch { /* Storage is optional for reading. */ }
    }
    return entry;
  });

  async function passage(tag, wanted = () => true) {
    const { files, live } = await catalogue();
    if (!wanted()) return;
    if (live?.ready.has(tag)) {
      try { return await liveEntry(tag); }
      catch (error) { if (!files.has(tag)) throw error; }
    }
    if (!wanted()) return;
    if (!files.has(tag)) throw new Error('Missing tag');
    return (await group(files.get(tag))).get(tag);
  }
  return { catalogue, passage };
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

function enableReader(reader) {
  const button = reader.querySelector('[data-random]');
  const status = reader.querySelector('[role=status]');
  const heading = reader.querySelector('#entry-heading');
  const content = reader.querySelector('[data-passage]');
  const indexUrl = new URL(reader.dataset.index, document.baseURI);
  const currentUrl = tag => {
    const url = new URL(location.href);
    url.searchParams.set('tag', tag);
    url.hash = '';
    return url;
  };
  const store = createReaderStore(indexUrl, location.href);
  let current, sequence = 0;

  function display(entry, available) {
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
      if (available.has(target)) a.href = currentUrl(target);
    }
    reader.querySelector('[data-original]').href = official + tag;
    const permalink = reader.querySelector('[data-permalink]');
    permalink.href = currentUrl(tag);
    permalink.textContent = 'Tag ' + tag + ' · Permalink';
    document.title = heading.textContent + ' (' + tag + ') — Stacks Project — Lynlyn24';
    current = tag;
  }

  function officialLink(tag) {
    if (!tagPattern.test(tag)) return;
    const link = document.createElement('a');
    link.href = official + tag;
    link.textContent = 'Open the official tag';
    status.append(' ', link);
  }

  async function openEntry(mode, destination) {
    const request = ++sequence;
    const param = new URL(location.href).searchParams.get('tag');
    const navigates = mode === 'random' || mode === 'link';
    let tag = mode === 'random' ? undefined : destination ?? param?.toUpperCase();
    const section = reader.querySelector('section');
    if (!navigates && tag !== undefined && tag !== (current ?? '015I')) section.hidden = true;
    status.textContent = 'Loading entry…';
    try {
      const {files, live, available, tags} = await store.catalogue();
      if (request !== sequence) return;
      if (live) reader.querySelector('[data-edition]').textContent = available.size.toLocaleString('en-US') +
        ' readable entries · Official index checked ' + live.checked + (live.saved ? ' · Saved index' : '');
      tag ??= draw(tags, current);
      const historical = live && !live.active.has(tag) && (files.has(tag) || live.historical.has(tag));
      if (!available.has(tag) && !historical) {
        section.hidden = true;
        status.textContent = live?.active.has(tag) ? 'This entry is in the official index and is awaiting typesetting.' : 'This tag is outside the reader collection. Choose a random entry or browse the tag index.';
        officialLink(tag);
        return;
      }
      const entry = await store.passage(tag, () => request === sequence);
      if (request !== sequence) return;
      const failed = live?.ready.has(tag) && !entry.checked;
      display(entry, available);
      reader.querySelector('[data-passage-edition]').textContent = historical ?
        'Historical entry · No longer listed as a formal entry in the official index · ' +
        (entry.checked ? 'Last checked ' + entry.checked : 'Archived November 2025') : entry.checked ? 'Official text checked ' + entry.checked :
        'Archived November 2025' + (failed || !live ? ' · Updated edition unavailable' : '');
      section.hidden = false;
      status.textContent = '';
      if (param !== tag) {
        const url = currentUrl(tag);
        try {
          if (navigates) history.pushState(null, '', url);
          else history.replaceState(history.state, '', url);
        } catch {
          status.textContent = 'The entry loaded, but the address could not be updated.';
        }
      }
      if (mode === 'random') heading.focus({preventScroll:true});
      if (mode === 'link') heading.focus();
    } catch {
      if (request !== sequence) return;
      status.textContent = 'The entry could not load. Reload to retry, or choose another entry.';
      officialLink(tag);
      if (param !== null && !navigates) section.hidden = true;
    }
  }
  button.hidden = false;
  button.addEventListener('click', () => openEntry('random'));
  // Keep a pinned edition and its in-memory group while following a reference.
  // Modified clicks and external destinations retain native link behaviour.
  content.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const tag = new URL(link.href).searchParams.get('tag');
    if (!tagPattern.test(tag) || link.href !== currentUrl(tag).href) return;
    event.preventDefault();
    openEntry('link', tag);
  });
  addEventListener('popstate', () => openEntry('history'));
  openEntry('initial');
}

if (typeof document !== 'undefined') {
  const reader = document.querySelector('[data-stacks-reader]');
  if (reader) enableReader(reader);
}
