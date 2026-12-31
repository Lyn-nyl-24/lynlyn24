import { documentAt, newTag, parseCatalogue, sourceWeb, tagPattern, topicsOf, writingRepository } from './writing-git-fc5480702963f520.js';

const el = id => document.getElementById(id);
const body = el('writing-body');
const title = el('writing-title');
const summary = el('writing-summary');
const topic = el('writing-topic');
const picker = el('note-picker');
let lastMessage = '', recoveryWarning = '', hasRecovery = false, editVersion = 0;
function status(message = lastMessage) {
  lastMessage = message;
  el('writing-status').textContent = [message, recoveryWarning].filter(Boolean).join(' ');
}
const recoveryKey = 'lynlyn24.writing.tab.v1';
const emptyTopic = () => new Option('Choose after connecting', '');
let tag = newTag(), repository = null, library = null, baseline = null, recoveryHead = null;
let dirty = false, busy = false, previewTimer, bookMacros = {};

const markdown = globalThis.markdownit({html:false, linkify:false}).disable('image');
const escape = markdown.utils.escapeHtml;
function renderFormula(source, displayMode) {
  try {
    const tex = displayMode ? source.replace(/(?<!\\)\\label\{[a-z][a-z0-9]*(?:[-:][a-z0-9]+)*\}\s*$/u,'') : source;
    return globalThis.katex.renderToString(tex, {
      output:'mathml', displayMode, strict:'error', throwOnError:true,
      trust() { throw new Error('External resources are disabled.'); },
      maxExpand:500, maxSize:20, macros:{...bookMacros},
    });
  } catch {
    return '<code class="writing-math-error" title="Check this formula in the full site build">' + escape(source) + '</code>';
  }
}
markdown.use(globalThis.mdItPluginTex.tex, {delimiters:'all', render:renderFormula});
const renderFence = markdown.renderer.rules.fence;
markdown.renderer.rules.fence = (tokens, i, ...rest) => tokens[i].info.trim() === 'math'
  ? renderFormula(tokens[i].content, true) + '\n' : renderFence(tokens, i, ...rest);
for (const kind of ['definition','theorem','proposition','lemma','proof','corollary','example','remark','exercise','construction','notation','warning']) {
  markdown.use(globalThis.mdItPluginContainer.container, {name:kind,
    openRenderer(tokens, i) {
      const heading = tokens[i].info.trim().split('|')[1]?.trim();
      const label = kind[0].toUpperCase() + kind.slice(1) + (heading ? ' · ' + heading : '');
      return '<section class="math-block"><p class="math-block-title"><strong>' + escape(label) + '</strong></p>';
    },
    closeRenderer:() => '</section>',
  });
}
// Keep the preview in the desk while following references requires the full published catalogue.
markdown.renderer.rules.link_open = () => '<span>';
markdown.renderer.rules.link_close = () => '</span>';
function preview() {
  clearTimeout(previewTimer);
  const outline = el('writing-outline');
  const pane = el('writing-preview');
  outline.replaceChildren();
  try {
    const text = body.value;
    const tokens = markdown.parse(text, {});
    const lines = [0];
    for (const match of text.matchAll(/\n/gu)) lines.push(match.index + 1);
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token.type !== 'heading_open') continue;
      const inline = tokens[i + 1];
      const last = inline.children?.at(-1);
      if (last?.type === 'text') last.content = last.content.replace(/\s+\{#[a-z0-9:-]+\}$/u, '');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = inline.content.replace(/\s+\{#[a-z0-9:-]+\}$/u, '');
      button.addEventListener('click', () => {
        if (body.value !== text) return preview();
        body.focus();
        body.setSelectionRange(lines[token.map[0]], (lines[token.map[1]] ?? text.length + 1) - 1);
      });
      outline.append(button);
    }
    if (!outline.childElementCount) outline.textContent = 'Add a heading to navigate the note.';
    if (!el('writing-preview-panel').hidden) pane.innerHTML = markdown.renderer.render(tokens, markdown.options, {});
  } catch {
    pane.textContent = 'This passage needs the full site build to preview.';
  }
}
function values() { return {tag, title:title.value, summary:summary.value, topic:topic.value, body:body.value}; }
function stash() {
  const checkbox = el('recover-tab');
  if (!checkbox.checked && !hasRecovery) {
    recoveryWarning = '';
    return;
  }
  const keep = checkbox.checked && dirty;
  try {
    if (keep) sessionStorage.setItem(recoveryKey, JSON.stringify({...values(), head:baseline?.head ?? recoveryHead}));
    else sessionStorage.removeItem(recoveryKey);
    hasRecovery = keep;
    recoveryWarning = '';
  } catch {
    // Keep the last good copy on quota errors. Only an explicit opt-out or
    // replacing/saving the manuscript should remove it.
    recoveryWarning = keep ? 'Tab recovery could not be updated. Download the Markdown to keep a copy.'
      : 'The previous recovery copy could not be cleared.';
  }
}
function edited() {
  editVersion++;
  dirty = true;
  stash();
  status('Unsaved changes in this tab.');
  clearTimeout(previewTimer);
  previewTimer = setTimeout(preview, 180);
}
function sourceTopics(site, selected) {
  const entries = topicsOf(site.topics);
  topic.replaceChildren(...entries.map(item => new Option(item.value, item.value)));
  if (entries.some(item => item.value === selected)) topic.value = selected;
  else if (entries.length) topic.value = entries.find(item => item.value.includes('/'))?.value || entries[0].value;
}
function controls() {
  for (const id of ['connect','disconnect','new-note','insert','save-draft','download-md']) el(id).disabled = busy;
  for (const input of [body,title,summary,el('token')]) input.readOnly = busy;
  picker.disabled = busy || !repository || !picker.options.length;
  el('open-note').disabled = picker.disabled;
  el('save-draft').disabled = busy || Boolean(repository && !baseline);
  topic.disabled = busy || !repository;
  el('connect').hidden = !!repository;
  el('token').disabled = !!repository;
  el('disconnect').hidden = !repository;
}
function listNotes(site, drafts) {
  const notes = new Map(site.notes.map(note => [note.tag, note.title]));
  for (const id of drafts) if (!notes.has(id)) notes.set(id, id);
  const sorted = [...notes].sort((a,b) => a[1].localeCompare(b[1]));
  picker.replaceChildren(...sorted.map(([id, name]) => new Option((drafts.includes(id) ? 'Draft · ' : '') + name, id)));
  if (notes.has(tag)) picker.value = tag;
}
function showReview() {
  const link = el('review-draft');
  link.hidden = !baseline?.branch;
  if (baseline?.branch) link.href = sourceWeb + '/compare/main...web-drafts/' + tag;
  else link.removeAttribute('href');
}
function discardOK() {
  return !dirty || window.confirm('Discard the unsaved changes in this tab?');
}
function setNoteAddress(id) {
  try { history.replaceState(history.state, '', location.pathname + location.search + (id ? '#note=' + id : '')); }
  catch { /* Restricted history must not interrupt saving or recovery. */ }
}
async function openSource(client, id) {
  const version = editVersion;
  const source = await client.open(id);
  if (version !== editVersion) throw new Error('The manuscript changed while opening the note. Your edits were kept.');
  return source;
}
function restoreFrom(source, keepText = false) {
  const site = parseCatalogue(source.catalog);
  const note = documentAt(site,source.tag);
  const chosenTopic = keepText ? topic.value : note?.topic;
  baseline = source;
  recoveryHead = source.head;
  tag = source.tag;
  sourceTopics(site, chosenTopic);
  bookMacros = site.books?.find(book => book.chapters?.some(chapter => chapter.sections?.includes(tag))
    || book.frontMatter?.includes(tag) || book.backMatter?.includes(tag))?.macros || {};
  if (!keepText) {
    title.value = note?.title || '';
    summary.value = note?.summary || '';
    body.value = source.body ?? '';
    dirty = false;
  }
  setNoteAddress(tag);
  stash();
  showReview();
  preview();
}
async function task(fn) {
  if (busy) return;
  busy = true; controls();
  try { await fn(); }
  catch (error) { status(error instanceof TypeError ? 'GitHub could not be reached. Your text is still in this tab.' : error.message); }
  finally { busy = false; controls(); }
}

el('connect').addEventListener('click', () => task(async () => {
  const input = el('token');
  const token = input.value.trim();
  input.value = '';
  if (!token) throw new Error('Enter a fine-grained token, or use the github.dev link.');
  const candidate = writingRepository(token);
  status('Opening the private source catalogue…');
  const index = await candidate.catalogue();
  const requested = new URLSearchParams(location.hash.slice(1)).get('note');
  const chosen = !dirty && requested && tagPattern.test(requested) ? requested : tag;
  const source = await openSource(candidate, chosen);
  const conflict = dirty && (recoveryHead ? source.head !== recoveryHead : source.body !== null);
  repository = candidate; library = index;
  if (conflict) {
    baseline = null;
    sourceTopics(parseCatalogue(index.raw), topic.value);
    showReview();
  } else restoreFrom(source, dirty);
  listNotes(parseCatalogue(index.raw), index.drafts);
  el('connection').open = false;
  el('connection').querySelector('summary').textContent = 'Connected to GitHub';
  status(conflict ? 'The GitHub version changed. Download this copy, then choose Open note to reconcile your edits.'
    : dirty ? 'Connected. Your edits are ready to save.' : 'Connected to the private notebook.');
}));
el('disconnect').addEventListener('click', () => {
  repository = null; library = null;
  recoveryHead = baseline?.head ?? recoveryHead;
  baseline = null; bookMacros = {};
  el('connection').querySelector('summary').textContent = 'Connect to GitHub';
  picker.replaceChildren(new Option('Connect to open a note'));
  controls(); showReview();
  status('Disconnected. The manuscript remains in this tab.');
});
el('open-note').addEventListener('click', () => task(async () => {
  if (!discardOK()) return;
  const source = await openSource(repository, picker.value);
  restoreFrom(source);
  status('Opened the GitHub version.');
}));
el('new-note').addEventListener('click', () => task(async () => {
  if (!discardOK()) return;
  const next = newTag();
  if (repository) {
    const source = await openSource(repository, next);
    if (source.body !== null) throw new Error('The new note ID is already in use. Choose New note again.');
    restoreFrom(source);
  } else {
    tag = next; baseline = null; recoveryHead = null; dirty = false; bookMacros = {};
    title.value = ''; summary.value = ''; body.value = '';
    topic.replaceChildren(emptyTopic()); setNoteAddress(null);
    stash(); showReview(); preview();
  }
  title.focus();
  status('New note in this tab.');
}));
el('save-draft').addEventListener('click', () => task(async () => {
  if (!repository) {
    el('connection').open = true;
    el('token').focus();
    status('Connect to GitHub to save, or download your Markdown.');
    return;
  }
  status('Saving Markdown to GitHub…');
  const version = editVersion, submitted = values();
  const result = await repository.save(baseline, submitted);
  baseline = result.baseline; recoveryHead = baseline.head;
  dirty = editVersion !== version;
  if (baseline.branch && !library.drafts.includes(tag)) library.drafts.push(tag);
  listNotes(parseCatalogue(library.raw), library.drafts);
  const option = Array.from(picker.options).find(option => option.value === tag);
  if (option) option.textContent = (baseline.branch ? 'Draft · ' : '') + submitted.title;
  stash(); showReview();
  if (dirty) return status('Newer edits are still unsaved in this tab.');
  status(result.changed ? 'Saved to GitHub · ' + baseline.head.slice(0,8) : 'No changes to save.');
}));
el('download-md').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([body.value], {type:'text/markdown;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url; link.download = tag + '.md'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
el('insert').addEventListener('click', () => {
  const kind = el('insert-type').value, start = body.selectionStart, end = body.selectionEnd;
  const selected = body.value.slice(start,end);
  const id = tag + '-' + newTag().slice(1,7);
  const snippets = {
    heading:['## ', selected || 'Heading', ''], bold:['**', selected || 'text','**'],
    inline:['$',selected || 'x^2','$'], display:['$$\n',selected || 'x^2','\n$$'],
    list:['- ', selected ? selected.split('\n').join('\n- ') : 'Item',''],
    quote:['> ',selected ? selected.split('\n').join('\n> ') : 'Quotation',''],
    definition:['::: definition def:' + id + '\n', selected || 'Definition','\n:::'],
    theorem:['::: theorem thm:' + id + '\n', selected || 'Statement','\n:::'],
    proof:['::: proof\n', selected || 'Proof','\n:::'],
  };
  let [before, text, after] = snippets[kind];
  if (!['bold','inline'].includes(kind)) {
    const prefix = body.value.slice(0,start), suffix = body.value.slice(end);
    if (prefix) before = '\n'.repeat(2 - Math.min(2, prefix.match(/\n*$/u)[0].length)) + before;
    if (suffix) after += '\n'.repeat(2 - Math.min(2, suffix.match(/^\n*/u)[0].length));
  }
  body.setRangeText(before + text + after, start, end, 'end');
  body.focus(); body.setSelectionRange(start + before.length, start + before.length + text.length);
  edited();
});
el('show-preview').addEventListener('change', event => {
  el('writing-preview-panel').hidden = !event.target.checked; preview();
});
for (const input of [body,title,summary,topic]) input.addEventListener('input', edited);
el('recover-tab').addEventListener('change', () => { stash(); status(); });
document.addEventListener('keydown', event => {
  if (!event.isComposing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault(); if (!busy) el('save-draft').click();
  }
});
window.addEventListener('beforeunload', event => {
  if (dirty) { event.preventDefault(); event.returnValue = true; }
});
try {
  const saved = JSON.parse(sessionStorage.getItem(recoveryKey));
  if (saved && typeof saved.tag === 'string' && tagPattern.test(saved.tag)
      && ['title','summary','topic','body'].every(key => typeof saved[key] === 'string')
      && (saved.head == null || typeof saved.head === 'string' && /^[0-9a-f]{40}$/u.test(saved.head))) {
    tag = saved.tag; recoveryHead = saved.head || null;
    title.value = saved.title; summary.value = saved.summary; body.value = saved.body;
    topic.replaceChildren(new Option(saved.topic || 'Choose after connecting', saved.topic));
    hasRecovery = true; dirty = true; el('recover-tab').checked = true; status('Recovered the unsaved manuscript from this tab.');
  }
} catch { /* The desk also works when browser storage is unavailable. */ }
controls(); preview();
