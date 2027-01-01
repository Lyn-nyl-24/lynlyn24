const formal = new Set(['lemma','definition','theorem','proposition','example','exercise','situation','remark','remarks']);
const official = 'https://stacks.math.columbia.edu/tag/';

export function indexEdition({revision,groups,count}, expected) {
  if (!/^[a-f0-9]{40}$/.test(revision) || revision !== expected) throw new Error('Wrong text edition');
  const entries = new Map(), labels = new Map(), tags = [];
  for (const chapter of groups) {
    if (!/^[a-z-]+$/.test(chapter.key) || !/^text-[a-f0-9]{16}\.gz$/.test(chapter.name) ||
        !/^[a-f0-9]{64}$/.test(chapter.digest)) throw new Error('Invalid source chapter');
    for (const [tag,kind,label,section,number] of chapter.entries) {
      const name = chapter.key+'-'+label;
      if (!/^[A-Z0-9]{4}$/.test(tag) || entries.has(tag) || labels.has(name)) throw new Error('Duplicate text tag');
      entries.set(tag,{tag,kind,chapter,section,number});
      labels.set(name,tag);
      if (formal.has(kind) && chapter.key !== 'obsolete') tags.push(tag);
    }
  }
  if (!tags.length || count !== entries.size) throw new Error('Incomplete text edition');
  return {entries,tags,resolve:(key,label) => labels.get(key+'-'+label) ?? labels.get(label)};
}

function element(name,text) {
  const el = document.createElement(name);
  if (text) el.textContent = text;
  return el;
}

export async function openEdition(reader, load, archived) {
  const {revision,textHash} = reader.dataset;
  const index = new URL(reader.dataset.text,document.baseURI);
  const {entries,tags,resolve} = indexEdition(await load(index,textHash),revision);
  let retained;
  function chapterText(chapter) {
    if (retained?.chapter === chapter) return retained.promise;
    const promise = load(new URL(chapter.name,index),chapter.digest).then(data => {
      if (data.revision !== revision || data.key !== chapter.key) throw new Error('Invalid text shard');
      return {...data,lines:data.source.split('\n')};
    }).catch(error => {
      if (retained?.promise === promise) retained = undefined;
      throw error;
    });
    retained = {chapter,promise};
    return promise;
  }
  async function passage(tag,wanted) {
    const {kind,number,chapter,section} = entries.get(tag);
    const [{lines,ranges},{renderTex,restoreDiagrams},math] = await Promise.all([chapterText(chapter),import('./stacks-tex-532061c3e4cf468a.js'),
      import('./formal-katex-5f0c3749f8b28ce1.js').then(module => module.default).catch(() => null)]);
    if (!wanted()) return;
    const trail = [];
    if (chapter.tag) trail.push([chapter.tag,chapter.title]);
    const sub = chapter.sections[section];
    if (sub && sub[0] !== chapter.tag) trail.push(sub);
    const content = document.createDocumentFragment();
    const context = {math,resolve:label => resolve(chapter.key,label)};
    const file = chapter.key === 'book' ? 'chapters' : chapter.key;
    for (const [first,last] of ranges[tag]) {
      const raw = lines.slice(first-1,last).join('\n');
      const href = 'https://github.com/stacks/stacks-project/blob/'+revision+'/'+file+'.tex#L'+first+'-L'+last;
      const details = element('details');
      details.className = 'stacks-exact';
      const link = element('a','View on GitHub');
      link.href = href;
      details.append(element('summary','Source TeX · '+file+'.tex · L'+first+'–'+last),link);
      // A whole chapter can contain over 47,000 lines. Keep its exact source
      // available on demand and use the section links to read it in portions.
      if (kind === 'chapter') {
        const list = element('ol');
        for (const [key,name] of chapter.sections) {
          if (key === tag) continue;
          const a = element('a',name);
          a.href = official+key;
          const li = element('li');
          li.append(a);
          list.append(li);
        }
        content.append(element('h3',chapter.title),list);
        if (!list.childElementCount) details.open = true;
      } else if (raw.length > 70000) {
        content.append(element('p','Large passage · read the complete TeX below.'));
        details.open = true;
      } else {
        try { content.append(renderTex(raw,context)); }
        catch { details.open = true; }
      }
      const show = () => {
        if (details.open && !details.querySelector('pre')) details.append(element('pre',raw));
      };
      details.addEventListener('toggle',show);
      show();
      content.append(details);
    }
    if (formal.has(kind) && content.querySelector('[data-xy]') && wanted()) {
      try {
        const entry = await archived(tag);
        if (entry && wanted()) await restoreDiagrams(content,entry.html);
      } catch { /* Keep the original TeX when no verified diagram is available. */ }
    }
    return {tag,kind,number:number || tag,trail,content,revision};
  }
  return {tags,available:entries,passage};
}
