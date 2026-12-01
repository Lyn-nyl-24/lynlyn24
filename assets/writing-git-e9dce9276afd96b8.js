const repo = 'Lyn-nyl-24/notebook';
const apiRoot = 'https://api.github.com/repos/' + repo + '/';
export const sourceWeb = 'https://github.com/' + repo;
export const sourceEditor = 'https://github.dev/' + repo;
export const tagPattern = /^[a-z][a-z0-9]{3,11}$/u;
const oid = /^[0-9a-f]{40}$/u;
const draftPrefix = 'web-drafts/';
function checkedTag(tag) {
  if (!tagPattern.test(tag)) throw new Error('Invalid note ID.');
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
  if (!title.trim() || !summary.trim() || !body.trim()) throw new Error('Enter a title, summary and body before saving.');
  if (new TextEncoder().encode(body).length > 800000) throw new Error('This editor supports Markdown files up to 800 KB.');
  const site = parseCatalogue(baseline.catalog);
  if (!topicsOf(site.topics).some(entry => entry.value === topic)) throw new Error('Choose a topic from the source catalogue.');
  const note = documentAt(site, tag);
  const changes = [];
  if ((!note) !== (baseline.body === null)) throw new Error('The catalogue and Markdown file disagree.');
  if (!note || title !== note.title || summary !== note.summary || topic !== note.topic) {
    if (note) Object.assign(note, {title, summary, topic});
    else site.notes.push({tag, title, summary, topic});
    const json = JSON.stringify(site, null, 2) + '\n';
    changes.push({path:'site.json', content:baseline.catalog.includes('\r\n') ? json.replace(/\n/g, '\r\n') : json});
  }
  if (baseline.body === null || lf(baseline.body) !== lf(body)) {
    const content = baseline.body?.includes('\r\n') ? lf(body).replace(/\n/g, '\r\n') : lf(body);
    changes.push({path:'content/' + tag + '.md', content});
  }
  return changes;
}
function checkedOid(value) {
  if (!oid.test(value)) throw new Error('GitHub returned an invalid Git object ID.');
  return value;
}
export function writingRepository(token, transport = fetch) {
  async function request(path, method = 'GET', data, optional = false) {
    const response = await transport(apiRoot + path, {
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
    return response.json();
  }
  async function ref(branch, optional = false) {
    const result = await request('git/ref/heads/' + branch, 'GET', undefined, optional);
    return result ? checkedOid(result.object.sha) : null;
  }
  async function file(path, head, optional = false) {
    const result = await request('contents/' + path + '?ref=' + checkedOid(head), 'GET', undefined, optional);
    if (!result) return null;
    if (result.type !== 'file' || result.encoding !== 'base64' || result.size > 1000000) throw new Error('This source file cannot be opened in the writing desk.');
    return new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(Uint8Array.from(atob(result.content), c => c.charCodeAt(0)));
  }
  async function catalogue() {
    const head = await ref('main');
    const [raw, refs] = await Promise.all([file('site.json', head), request('git/matching-refs/heads/' + draftPrefix)]);
    const drafts = refs.map(item => item.ref.slice(('refs/heads/' + draftPrefix).length)).filter(tag => tagPattern.test(tag));
    return {head, raw, drafts};
  }
  async function open(tag) {
    checkedTag(tag);
    const [main, branch] = await Promise.all([ref('main'), ref(draftPrefix + tag, true)]);
    let head = branch || main;
    if (branch && branch !== main) {
      const comparison = await request('compare/' + branch + '...' + main + '?per_page=1');
      if (comparison.status === 'ahead' || comparison.status === 'identical') head = main;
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
    const tree = await request('git/trees', 'POST', {base_tree:checkedOid(commit.tree.sha),
      tree:files.map(file => ({...file, mode:'100644', type:'blob'}))});
    const next = await request('git/commits', 'POST', {message:'Edit ' + draft.tag + ' in the writing desk',
      tree:checkedOid(tree.sha), parents:[baseline.head]});
    const head = checkedOid(next.sha);
    try {
      if (baseline.branch) await request('git/refs/heads/' + branch, 'PATCH', {sha:head, force:false});
      else await request('git/refs', 'POST', {ref:'refs/heads/' + branch, sha:head});
    } catch (error) {
      // The ref update can succeed even when the network loses the response.
      if (await getBranch() !== head) throw error;
    }
    const contents = new Map(files.map(item => [item.path,item.content]));
    return {changed:true, baseline:{tag:draft.tag, branch:head, head,
      catalog:contents.get('site.json') ?? baseline.catalog, body:contents.get('content/' + draft.tag + '.md') ?? baseline.body}};
  }
  return {catalogue, open, save};
}
