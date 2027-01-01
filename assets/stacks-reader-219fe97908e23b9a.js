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
  if (typeof DecompressionStream !== 'function') return (await import('./formal-inflate-8cc1f687e0159e97.js')).gunzipSync(bytes);
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

async function verifyBytes(raw, expected) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  const hex = Array.from(digest, byte => byte.toString(16).padStart(2,'0')).join('');
  if (hex !== expected) throw new Error('Entry checksum mismatch');
}

async function readText(url,expected) {
  const response = await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('Missing source bundle');
  const bytes = await unpack(response);
  await verifyBytes(bytes,expected);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function verified(raw, tag, expected) {
  await verifyBytes(raw,expected);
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
  async function archived(tag) {
    const file = (await archive()).files.get(tag);
    if (file) return (await group(file)).get(tag);
  }
  return { catalogue, passage, archived };
}

export function draw(tags, previous) {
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

// The optional graph and the edition feed may finish in either order.
// Always project the most recently selected tag, including browser history.
function attachGraph(panel, controls) {
  if (!panel) return () => {};
  const status = panel.querySelector('[data-progress]');
  const toggle = panel.querySelector('[data-toggle]');
  const body = panel.querySelector('#sg-body');
  const header = panel.querySelector('.sg-header');
  let select, selection;
  panel.hidden = false;
  toggle.addEventListener('click',() => {
    body.hidden = !body.hidden;
    toggle.textContent = body.hidden ? 'Show graph' : 'Hide graph';
    toggle.setAttribute('aria-expanded',String(!body.hidden));
    header.classList.toggle('sg-closed',body.hidden);
  });
  const inputs = header.querySelectorAll('[data-view],input');
  async function load() {
    status.textContent = 'Loading references…';
    for (const control of inputs) control.disabled = true;
    try {
      const [{mountGraph},data] = await Promise.all([
        import('./stacks-graph-394a48f021db63c4.js'),
        readText(panel.dataset.graph,panel.dataset.graphHash),
      ]);
      select = mountGraph(panel,data,controls);
      for (const control of inputs) control.disabled = false;
      if (selection) select(...selection);
    } catch {
      status.hidden = false;
      status.textContent = 'The reference graph could not load. ';
      const retry = document.createElement('button');
      retry.textContent = 'Retry';
      retry.addEventListener('click',load,{once:true});
      status.append(retry);
    }
  }
  load();
  return (...args) => {
    selection = args;
    select?.(...selection);
  };
}

function enableReader(reader) {
  const button = reader.querySelector('[data-random]');
  const status = reader.querySelector('.stacks-reading-status');
  const section = reader.querySelector('[data-entry]');
  const obsolete = new Set(unpackTags(reader.dataset.obsolete ?? ''));
  const heading = reader.querySelector('#entry-heading');
  const content = reader.querySelector('[data-passage]');
  const indexUrl = new URL(reader.dataset.index, document.baseURI);
  const currentUrl = (tag,global = false) => {
    const url = new URL(location.href);
    url.searchParams.set('tag', tag);
    if (global) url.searchParams.set('view','global');
    else url.searchParams.delete('view');
    url.hash = '';
    return url;
  };
  const store = createReaderStore(indexUrl, location.href);
  const source = share(async () => (await import('./stacks-edition-775b7b4eb2d2e4e5.js')).openEdition(reader,readText,store.archived));
  const switcher = reader.querySelector('[data-switch-edition]');
  const edition = reader.querySelector('[data-edition]');
  let current, sequence = 0, global = false;
  const graph = reader.querySelector('[data-graph]');
  const jump = reader.querySelector('[data-graph-jump]');
  jump?.addEventListener('click',() => {
    if (graph.querySelector('#sg-body').hidden) graph.querySelector('[data-toggle]').click();
  });
  const focusGraph = attachGraph(graph,{
    navigate:tag => openEntry('graph',tag),
    url:currentUrl,
    changeView:value => {
      global = value;
      const next = new URL(location.href);
      if (value) next.searchParams.set('view','global');
      else next.searchParams.delete('view');
      try { history.replaceState(history.state,'',next); }
      catch { status.textContent = 'The address could not be updated.'; }
    },
  });

  function display(entry, available) {
    const {tag, kind, number, trail, html} = entry;
    heading.textContent = kind[0].toUpperCase() + kind.slice(1) + ' ' + number;
    const crumbs = reader.querySelector('[data-trail]');
    crumbs.replaceChildren();
    for (const [id, title] of trail) {
      if (crumbs.childNodes.length) crumbs.append(' · ');
      const link = document.createElement('a');
      link.href = available.has(id) ? currentUrl(id) : official + id;
      link.textContent = title;
      crumbs.append(link);
    }
    // The Git edition builds DOM directly. Only the allowlisted API archive
    // and the checksum-verified API edition supply typeset HTML.
    if (entry.revision) content.replaceChildren(entry.content);
    else content.innerHTML = html;
    switcher.hidden = !reader.dataset.text || (entry.revision && ['section','subsection','item','equation','chapter','part'].includes(kind));
    switcher.textContent = entry.revision ? 'API edition' : 'Repository edition';
    switcher.dataset.next = entry.revision ? 'api' : 'source';
    for (const a of content.querySelectorAll('a[href]')) {
      const target = a.href.startsWith(official) && a.href.slice(official.length);
      if (available.has(target)) a.href = currentUrl(target);
    }
    reader.querySelector('[data-original]').href = official + tag;
    reader.querySelector('[data-warning]').hidden = !obsolete.has(tag);
    reader.querySelector('[data-correction]').href = official + tag;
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
    const params = new URL(location.href).searchParams;
    const param = params.get('tag');
    const navigates = mode === 'random' || mode === 'link' || mode === 'graph';
    global = !navigates && params.get('view') === 'global';
    let tag = mode === 'random' ? undefined : destination ?? param?.toUpperCase();
    function address() {
      if (!tagPattern.test(tag)) return;
      const url = currentUrl(tag,global);
      if (url.search === location.search) return;
      try {
        if (navigates) history.pushState(null, '', url);
        else {
          url.hash = location.hash;
          history.replaceState(history.state, '', url);
        }
      } catch {
        status.append(' The address could not be updated.');
      }
    }
    const switching = mode === 'api' || mode === 'source';
    // Keep the previous space while browsing nodes so a slow chapter load
    // cannot pull the graph up to the top of the page.
    if (!switching) section.setAttribute('aria-busy','true');
    if (mode === 'initial') section.hidden = true;
    if (tag && !switching) focusGraph(tag,global,false,false);
    status.textContent = 'Loading entry…';
    const wanted = () => request === sequence;
    function choose(tags) {
      if (tag === undefined) {
        tag = draw(tags,current);
        focusGraph(tag,global,false,mode === 'random');
      }
    }
    try {
      let entry, available, description, headline;
      if (reader.dataset.text && mode !== 'api') {
        try {
          const book = await source();
          if (!wanted()) return;
          choose(book.tags);
          if (book.available.has(tag)) {
            entry = await book.passage(tag,wanted);
            if (!wanted()) return;
            available = book.available;
            headline = available.size.toLocaleString('en-US') + ' tags · Git edition ' + entry.revision.slice(0,12);
            description = 'Repository text · ' + entry.revision.slice(0,12) + ' · References use stable tags';
          }
        } catch (error) {
          if (mode === 'source') throw error;
          // The separate API and archive are still usable during an outage.
        }
      }
      if (!wanted()) return;
      if (!entry) {
        const api = await store.catalogue();
        if (!wanted()) return;
        const {files,live,tags} = api;
        available = api.available;
        choose(tags);
        const historical = live && !live.active.has(tag) && (files.has(tag) || live.historical.has(tag));
        if (!available.has(tag) && !historical) {
          if (!switching) {
            section.hidden = true;
            current = tag;
            document.title = (tagPattern.test(tag) ? 'Tag ' + tag + ' — ' : '') + 'Stacks Project — Lynlyn24';
          }
          status.textContent = live?.active.has(tag) ? 'This entry is awaiting typesetting.' :
            switching ? 'The other edition is unavailable for this tag.' : 'No local passage is available for this tag.';
          officialLink(tag);
          address();
          return;
        }
        entry = await store.passage(tag,wanted);
        if (!wanted()) return;
        const failed = live?.ready.has(tag) && !entry.checked;
        headline = live ? available.size.toLocaleString('en-US') + ' API and archive entries · Official index checked ' +
          live.checked + (live.saved ? ' · Saved index' : '') : 'Archive · November 2025';
        description = (historical ? 'Historical entry · Removed from the active API index · ' : '') +
          (entry.checked ? 'Official text checked ' + entry.checked : 'Archived November 2025' +
            (failed || !live ? ' · Updated API edition unavailable' : ''));
        if (mode !== 'api') description += ' · Repository edition unavailable';
      }
      const graphTop = mode === 'graph' ? graph.getBoundingClientRect().top : null;
      display(entry,available);
      reader.querySelector('[data-passage-edition]').textContent = description;
      edition.textContent = headline;
      section.removeAttribute('aria-busy');
      section.hidden = false;
      status.textContent = '';
      address();
      focusGraph(tag,global,true,false);
      if (graphTop !== null && graphTop < innerHeight) {
        window.scrollBy(0,graph.getBoundingClientRect().top - graphTop);
      }
      if (mode === 'random') heading.focus({preventScroll:true});
      if (mode === 'link') heading.focus();
    } catch {
      if (request !== sequence) return;
      status.textContent = 'The entry could not load. Reload to retry, or choose another entry.';
      officialLink(tag);
      if (!switching) section.hidden = true;
      address();
    } finally {
      if (wanted()) {
        if (section.hidden) section.removeAttribute('aria-busy');
        if (jump) jump.hidden = false;
        if ((mode === 'initial' || mode === 'history') && location.hash === '#sg-heading') {
          graph?.querySelector('#sg-heading').scrollIntoView();
        }
      }
    }
  }
  button.hidden = false;
  button.addEventListener('click', () => openEntry('random'));
  switcher.addEventListener('click',() => openEntry(switcher.dataset.next,current));
  // Keep a pinned edition and its in-memory group while following a reference.
  // Modified clicks and external destinations retain native link behaviour.
  section.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download') || link.hasAttribute('data-permalink')) return;
    const tag = new URL(link.href).searchParams.get('tag');
    if (!tagPattern.test(tag) || link.href !== currentUrl(tag).href) return;
    event.preventDefault();
    openEntry('link', tag);
  });
  addEventListener('popstate', () => {
    const p = new URLSearchParams(location.search);
    if (p.get('tag') !== current || (p.get('view') === 'global') !== global) openEntry('history');
  });
  openEntry('initial');
}

if (typeof document !== 'undefined') {
  const reader = document.querySelector('[data-stacks-reader]');
  if (reader) enableReader(reader);
}
