const repo = 'Lyn-nyl-24/notebook';
export const apiRoot = 'https://api.github.com/repos/' + repo;
export const sourceWeb = 'https://github.com/' + repo;
export const sourceEditor = 'https://github.dev/' + repo;
export const tagPattern = /^[a-z][a-z0-9]{3,11}$/u;
const oid = /^[0-9a-f]{40}$/u;
const draftPrefix = 'web-drafts/';
const maxSourceBytes = 1000000;
const encoder = new TextEncoder();
function checkedTag(tag) {
  if (typeof tag !== 'string' || !tagPattern.test(tag)) throw new Error('Invalid note ID.');
  return tag;
}
export function newTag() {
  return 'w' + Array.from(crypto.getRandomValues(new Uint8Array(5)), n => n.toString(16).padStart(2, '0')).join('');
}
export function topicsOf(nodes, parent = '') {
  return nodes.flatMap(node => {
    const value = parent + node.slug;
    return [{value, title:node.title}, ...topicsOf(node.topics || [], value + '/')];
  });
}
export function documentAt(catalog, tag) {
  return catalog.notes.find(note => note.tag === tag);
}
export function parseCatalogue(raw) {
  const site = JSON.parse(raw);
  if (!Array.isArray(site.topics) || !Array.isArray(site.notes)) throw new Error('Unsupported source catalogue.');
  return site;
}
const lf = text => text.replace(/\r\n?/g, '\n');
export function changedFiles(baseline, draft) {
  const {tag, body, title, summary, topic} = draft;
  checkedTag(tag);
  if (baseline.tag !== tag) throw new Error('The selected note changed. Reopen the intended note.');
  if ([title, summary, body].some(value => typeof value !== 'string' || !value.isWellFormed() || value.includes('\0'))
    || [title, summary].some(value => /[\x00-\x1f\x7f]/u.test(value))) {
    throw new Error('The title, summary and Markdown must contain valid text.');
  }
  if (!title.trim() || !summary.trim() || !body.trim()) throw new Error('Enter a title, summary and body before saving.');
  const site = parseCatalogue(baseline.catalog);
  if (!topicsOf(site.topics).some(entry => entry.value === topic)) throw new Error('Choose a topic from the source catalogue.');
  const note = documentAt(site, tag);
  const changes = [];
  if ((!note) !== (baseline.body === null)) throw new Error('The catalogue and Markdown file disagree.');
  if (!note || title !== note.title || summary !== note.summary || topic !== note.topic) {
    if (note) Object.assign(note, {title, summary, topic});
    else site.notes.push({tag, title, summary, topic});
    const json = JSON.stringify(site, null, 2) + '\n';
    const content = baseline.catalog.includes('\r\n') ? json.replace(/\n/g, '\r\n') : json;
    if (encoder.encode(content).length > maxSourceBytes) throw new Error('The source catalogue would exceed the reading limit.');
    changes.push({path:'site.json', content});
  }
  if (baseline.body === null || lf(baseline.body) !== lf(body)) {
    const content = baseline.body?.includes('\r\n') ? lf(body).replace(/\n/g, '\r\n') : lf(body);
    // Check what Git will store, including CRLF expansion, so the next open
    // can always retrieve the file. Metadata-only edits leave the bytes alone.
    if (encoder.encode(content).length > 800000) throw new Error('This editor supports Markdown files up to 800 KB.');
    changes.push({path:'content/' + tag + '.md', content});
  }
  return changes;
}
function checkedOid(value) {
  if (typeof value !== 'string' || !oid.test(value)) throw new Error('GitHub returned an invalid Git object ID.');
  return value;
}
function refHead(result, branch) {
  if (result?.ref !== 'refs/heads/' + branch || result.object?.type !== 'commit') {
    throw new Error('GitHub did not confirm the requested branch.');
  }
  return checkedOid(result.object.sha);
}
export function writingRepository(token, transport = fetch) {
  async function request(path, method = 'GET', data, optional = false) {
    const response = await transport(path ? apiRoot + '/' + path : apiRoot, {
      method, headers:{Accept:'application/vnd.github+json', Authorization:'Bearer ' + token,
        'X-GitHub-Api-Version':'2022-11-28', ...(data && {'Content-Type':'application/json'})},
      ...(data && {body:JSON.stringify(data)}), credentials:'omit', cache:'no-store', redirect:'error',
      referrerPolicy:'no-referrer', signal:AbortSignal.timeout(35000),
    });
    if (optional && response.status === 404) return null;
    if (!response.ok) {
      const message = response.status === 401 || response.status === 403 ? 'GitHub denied access. Check token expiry, repository access, Contents permission or rate limit.'
        : response.status === 404 ? 'GitHub could not open the private source. Check the repository and token access.'
        : response.status === 409 || response.status === 422 ? 'The draft could not advance. Download your copy and reopen the GitHub version before reconciling changes.'
        : 'GitHub returned HTTP ' + response.status + '. Your text is still in the editor.';
      throw Object.assign(new Error(message), {status:response.status});
    }
    const result = await response.json();
    if (!result || typeof result !== 'object') throw new Error('GitHub returned an incomplete reply.');
    return result;
  }
  async function verifyPrivateSource() {
    const metadata = await request('');
    if (metadata.id !== 1454908620 || metadata.owner?.id !== 354969342 || metadata.full_name !== repo
      || metadata.private !== true || metadata.visibility !== 'private') {
      throw new Error('Could not verify the private notebook. Download your Markdown and check repository access.');
    }
  }
  async function ref(branch, optional = false) {
    const result = await request('git/ref/heads/' + branch, 'GET', undefined, optional);
    return result ? refHead(result, branch) : null;
  }
  async function file(path, head, optional = false) {
    const result = await request('contents/' + path + '?ref=' + checkedOid(head), 'GET', undefined, optional);
    if (!result) return null;
    if (result.path !== path || result.type !== 'file' || result.encoding !== 'base64' || result.size > maxSourceBytes
      || typeof result.content !== 'string') throw new Error('This source file cannot be opened in the writing desk.');
    const bytes = Uint8Array.from(atob(result.content), c => c.charCodeAt(0));
    if (bytes.length !== result.size) throw new Error('Incomplete source file. Reopen the note before editing.');
    return new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(bytes);
  }
  async function catalogue() {
    await verifyPrivateSource();
    const head = await ref('main');
    const [raw, refs] = await Promise.all([file('site.json', head), request('git/matching-refs/heads/' + draftPrefix)]);
    const prefix = 'refs/heads/' + draftPrefix;
    const drafts = refs.filter(item => item.ref?.startsWith(prefix))
      .map(item => item.ref.slice(prefix.length)).filter(tag => tagPattern.test(tag));
    return {head, raw, drafts};
  }
  async function open(tag) {
    checkedTag(tag);
    const [main, branch] = await Promise.all([ref('main'), ref(draftPrefix + tag, true)]);
    let head = branch || main;
    if (branch && branch !== main) {
      const comparison = await request('compare/' + branch + '...' + main + '?per_page=1');
      if (comparison.status === 'ahead' || comparison.status === 'identical') head = main;
      else if (!['behind','diverged'].includes(comparison.status)) throw new Error('GitHub could not compare the draft and main branches.');
    }
    const [catalog, body] = await Promise.all([file('site.json', head), file('content/' + tag + '.md', head, true)]);
    if (Boolean(documentAt(parseCatalogue(catalog), tag)) !== (body !== null)) throw new Error('This note and its Markdown source are inconsistent.');
    return {tag, head, branch, catalog, body};
  }
  async function save(baseline, draft) {
    const files = changedFiles(baseline, draft);
    if (!files.length) return {baseline, changed:false};
    const branch = draftPrefix + draft.tag;
    const getBranch = () => ref(branch, true);
    if (await getBranch() !== baseline.branch) throw new Error('A newer GitHub draft exists. Download your copy and reopen the note.');
    const commit = await request('git/commits/' + checkedOid(baseline.head));
    // A repository can be made public or replaced while this tab is open.
    // Check again immediately before transmitting any manuscript bytes.
    await verifyPrivateSource();
    const tree = await request('git/trees', 'POST', {base_tree:checkedOid(commit.tree.sha),
      tree:files.map(file => ({...file, mode:'100644', type:'blob'}))});
    const next = await request('git/commits', 'POST', {message:'Edit ' + draft.tag + ' in the writing desk',
      tree:checkedOid(tree.sha), parents:[baseline.head]});
    const head = checkedOid(next.sha);
    try {
      const updated = baseline.branch
        ? await request('git/refs/heads/' + branch, 'PATCH', {sha:head, force:false})
        : await request('git/refs', 'POST', {ref:'refs/heads/' + branch, sha:head});
      if (refHead(updated, branch) !== head) throw new Error('GitHub did not confirm this draft revision.');
    } catch (error) {
      // A lost or incomplete reply leaves the outcome ambiguous. Confirm by
      // reading the exact ref once, without repeating any write.
      if (await getBranch() !== head) throw error;
    }
    const contents = new Map(files.map(item => [item.path,item.content]));
    return {changed:true, baseline:{tag:draft.tag, branch:head, head,
      catalog:contents.get('site.json') ?? baseline.catalog, body:contents.get('content/' + draft.tag + '.md') ?? baseline.body}};
  }
  return {catalogue, open, save};
}
