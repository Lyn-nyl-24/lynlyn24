import { analyzeStatement } from './formal-logic-b5a0c36918544652.js';

const panel = document.querySelector('[data-formal-network]');
const find = select => panel.querySelector(select);
const site = name => new URL(panel.dataset[name], document.baseURI);
const registry = site('tags'), catalogue = site('catalogue');
const official = tag => 'https://stacks.math.columbia.edu/tag/' + tag;
const sourceRoot = 'https://github.com/stacks/stacks-project/blob/';
const local = (path,base) => new URL(path,base).href;
const fmt = value => value.toLocaleString('en-US');
const titleCase = value => value.charAt(0).toUpperCase()+value.slice(1);
const normal = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
const kinds = new Set(['definition','lemma','proposition','theorem']);
const roleNames = [[1,'statement'],[2,'proof'],[4,'section text']];
const objects = new Map(), labels = new Map(), requests = new Map();
const query = find('[data-query]'), chapterSelect = find('[data-chapter]'), kindSelect = find('[data-kind]');
const sectionSelect = find('[data-section]'), termRows = [];
const searchBox = find('[data-search-box]'), focus = find('[data-focus]'), notice = find('[data-load-status]');
let index, active, sequence = 0, matched = [], shown = 0, renderer;

function node(tag,text,cls) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function anchor(text,href) { return Object.assign(node('a',text), {href}); }
function button(text,action) {
  const el = node('button',text);
  el.type = 'button';
  el.addEventListener('click',action);
  return el;
}
function disclosure(title) {
  const el = node('details',undefined,'formal-disclosure');
  el.append(node('summary',title));
  return el;
}
function getJSON(url,gzip = false) {
  url = String(url);
  if (!requests.has(url)) {
    const response = fetch(url).then(async r => {
      if (!r.ok) throw Error('Resource unavailable');
      if (!gzip) return r.json();
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (bytes[0]!==31 || bytes[1]!==139) return new Response(bytes).json();
      if (typeof DecompressionStream==='function') return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
      const {gunzipSync}=await import(site('inflate').href);
      return JSON.parse(new TextDecoder().decode(gunzipSync(bytes)));
    }).catch(error => {requests.delete(url); throw error;});
    requests.set(url,response);
    if (requests.size > 12) requests.delete(requests.keys().next().value);
  }
  return requests.get(url);
}
function locationFor(row) {
  if (row.termId) return '#' + row.termId;
  return kinds.has(row.kind) ? '#S-' + row.tag : local(row.chapter.key + '/#tag-' + row.tag,registry);
}
function texUrl(row,first,last = first) {
  return sourceRoot + index.revision + '/' + (row.chapter.file || row.chapter.key+'.tex') + '#L' + first + '-L' + last;
}
async function readIndex() {
  const [registryIndex,terminology] = await Promise.all([getJSON(local('tags.json',registry)),getJSON('./terms.json')]);
  index = registryIndex;
  if (terminology.revision !== index.revision) throw Error('Mixed term index revisions');
  termRows.length = 0;
  const chapters = [];
  for (const chapter of index.chapters) {
    let hasFormal = false;
    for (const [tag,kind,label,line,s,named] of chapter.rows) {
      const [sectionTag,section] = chapter.sections[s] ?? ['',''];
      const title = tag === chapter.tag ? chapter.title : kind === 'section' && section ? section :
        named || label.replace(/^[a-z]+-/,'').replaceAll('-',' ');
      const row = {tag,kind,label,line,chapter,section,sectionTag,title};
      if (kinds.has(kind)) {
        hasFormal = true;
        row.search = normal([tag,kind,label,title,chapter.title,section,sectionTag].join(' '));
        for (const [i,[name,role]] of (terminology.terms[tag] ?? []).entries()) {
          const termId = 'S-'+tag+'.term.'+(i+1);
          termRows.push({...row,title:name,termId,role,search:normal(termId+' '+name+' '+chapter.title+' '+section)});
        }
      }
      objects.set(tag,row);
      labels.set(chapter.key+'-'+label,row);
    }
    if (hasFormal) chapters.push(chapter);
  }
  for (const {title,key} of chapters.sort((a,b)=>a.title.localeCompare(b.title))) chapterSelect.add(new Option(title,key));
}
function showSections(value='') {
  const chapter=index.chapters.find(entry=>entry.key===chapterSelect.value);
  sectionSelect.replaceChildren(new Option('All sections',''));
  for (const [id,name] of chapter?.sections ?? []) if (id) sectionSelect.add(new Option(name,id));
  sectionSelect.disabled=!chapter;
  if ([...sectionSelect.options].some(option=>option.value===value)) sectionSelect.value=value;
}
function showMatches() {
  const frag = document.createDocumentFragment();
  for (const row of matched.slice(shown,shown+15)) {
    const li = node('li'), a = anchor('',locationFor(row));
    a.append(node('code',row.termId ?? row.tag),node('span',row.title));
    const label=row.termId ? (row.role==='introduced-name'?'Introduced name':'Marked expression') : titleCase(row.kind);
    li.append(a,node('small',label+' · '+row.chapter.title,'formal-muted'));
    frag.append(li);
  }
  shown = Math.min(matched.length,shown+15);
  find('[data-matches]').append(frag);
  find('[data-more-matches]').hidden = shown >= matched.length;
  find('[data-search-status]').textContent = matched.length ? fmt(shown)+' of '+fmt(matched.length)+' matches' : 'No matching statements or terms.';
}
function search() {
  const text = normal(query.value.trim()).replace(/^s-([a-z0-9]{4})$/,'$1');
  const terms = text.split(/\s+/u).filter(Boolean);
  find('[data-matches]').replaceChildren();
  shown = 0;
  if (!terms.length && !chapterSelect.value && !kindSelect.value) {
    find('[data-search-status]').textContent = '';
    find('[data-more-matches]').hidden = true;
    return;
  }
  const candidates=terms.length ? [...objects.values(),...termRows] : [...objects.values()];
  matched = candidates.filter(row => row.search && (!chapterSelect.value || chapterSelect.value === row.chapter.key) &&
    (!sectionSelect.value || sectionSelect.value === row.sectionTag) &&
    (!kindSelect.value || kindSelect.value.toLowerCase() === row.kind) && terms.every(t=>row.search.includes(t)));
  if (text) {
    const score=row=>row.tag.toLowerCase()===text && !row.termId || row.termId?.toLowerCase()===text ? 0 :
      normal(row.title)===text ? 1 : normal(row.title).includes(text) ? 2 : 3;
    matched.sort((a,b)=>score(a)-score(b));
  }
  showMatches();
}
const macros = {
  '\\Spec':'\\mathop{\\mathrm{Spec}}','\\lim':'\\mathop{\\mathrm{lim}}\\nolimits','\\colim':'\\mathop{\\mathrm{colim}}\\nolimits',
  '\\Sch':'\\mathit{Sch}','\\QCoh':'\\mathit{QCoh}','\\Sh':'\\mathop{\\mathit{Sh}}\\nolimits',
  '\\SheafHom':'\\mathop{\\mathcal{H}\\!\\mathit{om}}\\nolimits','\\SheafExt':'\\mathop{\\mathcal{E}\\!\\mathit{xt}}\\nolimits',
  '\\proetale':'{pro\\text{-}\\acute{e}tale}','\\etale':'{\\acute{e}tale}',
};
for (const op of ['Hom','Ext','Mor','Ob','CH','Pic','Ker','Im','Coker','Coim'])
  macros['\\'+op] = '\\mathop{\\mathrm{'+op+'}}'+(['Ker','Im','Coker','Coim'].includes(op)?'':'\\nolimits');

// Typeset only recognized delimiters. Unknown macros and diagram environments
// remain readable as TeX. The original is always available verbatim below.
function passage(tex,row,math) {
  const out = node('div',undefined,'formal-passage');
  const stack = [{parent:out}], frame = () => stack[stack.length-1];
  let paragraph;
  function append(part) {
    if (!paragraph) {paragraph=node('p'); (frame().item ?? frame().parent).append(paragraph);}
    paragraph.append(part);
  }
  const tokens = /(?<!\\)(?:\$\$(?:\\[\s\S]|[^$]|\$(?!\$))*?\$\$|\$(?:\\[\s\S]|[^$])+\$)|\\\[(?:[\s\S]*?)\\\]|\\\((?:[\s\S]*?)\\\)|\\begin\{(equation\*?|align\*?|gather\*?|eqnarray\*?)\}[\s\S]*?\\end\{\1\}|\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\}|\\(?:begin|end)\{(?:definition|lemma|theorem|proposition|proof|enumerate|itemize)\}|(?:\{\\(?:it|em|bf)\s+|\\(?:emph|textit|textbf)\{)([^{}$\\]+)\}|\\label\{[^{}]*\}|\\(?:eqref|ref)\{[^{}]*\}|\\item\b(?:\[[^\]\n]*\])?|\n[ \t]*\n+|(?<!\\)%[^\n]*|\\[%$]/gu;
  let pos=0;
  for (const hit of tex.matchAll(tokens)) {
    if (hit.index>pos) append(tex.slice(pos,hit.index));
    const tok=hit[0];
    pos=hit.index+tok.length;
    if (tok.startsWith('$') || tok.startsWith('\\[') || tok.startsWith('\\(') || hit[1]) {
      const size = tok.startsWith('$$') || tok.startsWith('\\[') || tok.startsWith('\\(') ? 2 : 1;
      const display = Boolean(hit[1] || tok.startsWith('$$') || tok.startsWith('\\['));
      const el = node('span',undefined,display?'formal-display':'formal-inline-math');
      try {
        if (!math) throw Error();
        math.render(hit[1] ? tok : tok.slice(size,-size),el,{output:'mathml',displayMode:display,throwOnError:true,trust:false,
          strict:'error',maxExpand:1000,maxSize:20,macros:{...macros}});
      } catch {el.append(node('code',tok,'formal-literal'));}
      append(el);
    } else if (hit[2]) {
      append(node(tok.startsWith('{\\bf')||tok.startsWith('\\textbf')?'strong':'em',hit[2]));
    } else if (tok.startsWith('\\begin{verbatim}')) {
      append(node('code',tok.slice(16,-14),'formal-literal'));
    } else if (tok.startsWith('\\ref{') || tok.startsWith('\\eqref{')) {
      const label = tok.slice(tok.indexOf('{')+1,-1);
      const target = labels.get(row.chapter.key+'-'+label) ?? labels.get(label);
      append(target ? anchor(target.tag,locationFor(target)) : tok);
    } else if (tok.startsWith('\\begin{enumerate}') || tok.startsWith('\\begin{itemize}')) {
      const list = node(tok.includes('enumerate')?'ol':'ul');
      (frame().item ?? frame().parent).append(list);
      stack.push({parent:list}); paragraph=undefined;
    } else if (tok.startsWith('\\end{enumerate}') || tok.startsWith('\\end{itemize}')) {
      if (stack.length>1) stack.pop();
      paragraph=undefined;
    } else if (tok.startsWith('\\item') && stack.length>1) {
      frame().item=node('li'); frame().parent.append(frame().item); paragraph=undefined;
      if (tok.includes('[')) append(tok.slice(tok.indexOf('[')+1,-1)+' ');
    } else if (tok.startsWith('\n')) paragraph=undefined;
    else if (tok==='\\$' || tok==='\\%') append(tok[1]);
    else if (tok.startsWith('\\item[')) append(tok.slice(tok.indexOf('[')+1,-1)+' ');
  }
  if (pos<tex.length) append(tex.slice(pos));
  return out;
}

function neighbours(row,data) {
  const [outgoing,incoming] = data.rows[row.tag] ?? [[],[]];
  const filter=Number(find('[data-role]').value);
  const box=find('[data-edges]'); box.replaceChildren();
  for (const [heading,edges,inbound] of [['Cites',outgoing,false],['Cited by',incoming,true]]) {
    const lane=node('div'), list=node('ul',undefined,'formal-neighbours'), chosen=edges.filter(([,bits])=>bits&filter);
    lane.style.setProperty('--formal-arrow',inbound?'"←"':'"→"');
    lane.append(node('h4',heading+' · '+fmt(chosen.length),'formal-neighbour-head'),list);
    let count=0;
    const more=button('More references',batch);
    function batch() {
      for (const [tag,bits] of chosen.slice(count,count+6)) {
        const target=objects.get(tag);
        if (!target) continue;
        const line=node('li'), detail=node('details'), sum=node('summary'), caption=node('span'), names=roleNames.filter(([bit])=>bit&bits).map(([,name])=>name);
        caption.append(node('code',tag),node('span',target.title)); sum.append(caption);
        const source=inbound ? target : row, destination=inbound ? row : target;
        detail.append(sum,node('p',source.tag+' cites '+destination.tag+' in '+names.join(' and ')+'.','formal-muted'),
          anchor('Open '+tag,locationFor(target)));
        line.append(detail); list.append(line);
      }
      count+=6; more.hidden=count>=chosen.length;
    }
    batch(); lane.append(more); box.append(lane);
  }
}
function crosswalk(row) {
  const box=find('[data-crosswalk]'), claims=index.sourceClaims?.[row.tag] ?? [];
  const ids=[...new Set(index.direct?.[row.tag] ?? [])].filter(id=>/^[PGTX]\d{6}$/u.test(id));
  box.replaceChildren(); box.hidden=!ids.length;
  if (!ids.length) return;
  box.append(node('h3','Property and theorem records'));
  const list=node('ul',undefined,'formal-record-links');
  for (const id of ids) {
    const li=node('li'), link=anchor('',local('#'+id,catalogue));
    link.append(node('code',id),node('span',claims.filter(([key])=>key===id).map(([,text])=>text).join(' · ') || 'Shared catalogue record'));
    li.append(link); list.append(li);
  }
  box.append(list);
}
async function showExtra(row,version) {
  const box=find('[data-extra-content]');
  box.textContent='Loading references…';
  try {
    const refs=await getJSON(local('citations.json',registry));
    if (version!==sequence) return;
    if (refs.revision!==index.revision) throw Error();
    const list=node('ul',undefined,'formal-record-links');
    for (const [key,bits] of refs.bibliography.outgoing[row.tag] ?? []) {
      const li=node('li'), n=refs.bibliography.keys[key];
      li.append(anchor(key,sourceRoot+index.revision+'/'+refs.bibliography.file+'#L'+n),
        ' · '+roleNames.filter(([bit])=>bit&bits).map(([,name])=>name).join(', ')); list.append(li);
    }
    for (const [source,edges] of Object.entries(refs.sourceOnly.outgoing)) for (const [dest] of edges) {
      if (source!==row.tag && dest!==row.tag) continue;
      const other=source===row.tag ? dest : source;
      const spec=refs.unregisteredStatements.find(([file,,,label])=>file.replace(/\.tex$/,'')+'-'+label===other);
      if (!spec) continue;
      const [file,n,kind,label]=spec, li=node('li');
      li.append(anchor(titleCase(kind)+' · '+label,sourceRoot+index.revision+'/'+file+'#L'+n),source===row.tag?' · cited here':' · cites this statement');
      list.append(li);
    }
    box.replaceChildren(list.children.length ? list : node('p','No bibliography or untagged passage is recorded for this statement.','formal-muted'));
  } catch { if (version===sequence) box.textContent='References could not load. Close and reopen to retry.'; }
}

function readStatement(row,data,shard,math,selection) {
  if (shard.revision!==index.revision || data.revision!==index.revision || shard.file!==data.file) throw Error('Mixed source revisions');
  const lines=shard.source.split('\n'), [first,last,...groups]=data.spans[row.tag];
  if (first<1 || last>lines.length) throw Error('Invalid source range');
  const text=lines.slice(first-1,last).join('\n'), structure=analyzeStatement(text,row.kind,row.tag);
  const box=find('[data-statement]'), choices=new Map(), links=[];
  const source=disclosure('Verbatim TeX · lines '+first+'–'+last), pre=node('pre');
  const selected=node('div',undefined,'formal-selection'), controls=node('div',undefined,'formal-structure');
  controls.setAttribute('aria-label','Structure of this statement');
  source.append(pre);
  function group(title,description) {
    controls.append(node('h4',title));
    if (description) controls.append(node('p',description,'formal-muted'));
    const items=node('div',undefined,'formal-picks'); controls.append(items); return items;
  }
  function choice(list,key,name,from,to) {
    const a=anchor(name,'#S-'+row.tag+'.'+key);
    choices.set(key,{name,from,to}); links.push([key,a]); list.append(a);
  }
  function relation(list,key,symbol,name) {
    const a=anchor(symbol,'#S-'+row.tag+'.'+key);
    a.className='formal-relation';
    a.setAttribute('aria-label',name); a.title=name;
    list.append(a); links.push([key,a]);
  }
  if (structure.conditional) {
    const items=group('Conditional statement');
    choice(items,'scope','Hypotheses',...structure.conditional.scope);
    relation(items,'implication','⇒','Read this implication under its hypotheses');
    choice(items,'conclusion','Conclusion',...structure.conditional.conclusion);
  }
  if (structure.terms.length) {
    for (const [role,heading] of [['introduced-name','Introduced names'],['marked-term','Emphasized expressions']]) {
      const introduced=structure.terms.map((term,i)=>[term,i]).filter(([term])=>term.role===role);
      if (!introduced.length) continue;
      const items=group(heading);
      for (const [term,i] of introduced) choice(items,'term.'+(i+1),term.name,term.from,term.to);
    }
  }
  const criterion=structure.definitionCriterion, iff=structure.biconditional;
  if (criterion) {
    const items=group('Defining condition');
    choice(items,'criterion','Criterion',...criterion.test);
    relation(items,'definition',criterion.direction==='equivalence'?'⇔':'⇒','Read the defining condition in its original context');
    const term=structure.terms[criterion.term-1];
    choice(items,'term.'+criterion.term,term.name,term.from,term.to);
  }
  if (iff) {
    const items=group('Equivalent assertions');
    choice(items,'left','First assertion',...iff.left);
    relation(items,'iff.1.2','⇒','From the first assertion to the second');
    relation(items,'iff.2.1','⇐','From the second assertion to the first');
    choice(items,'right','Second assertion',...iff.right);
  }
  const begins=[0]; for (const match of text.matchAll(/\n/g)) begins.push(match.index+1);
  for (const [g,ranges] of groups.entries()) {
    const eq=g===0 && data.equivalences[row.tag]===ranges.length;
    const items=group(eq?'Equivalent conditions':groups.length>1?'List '+(g+1):'Source clauses',
      eq?'All conditions use the hypotheses in the full statement.':undefined);
    for (const [i,[a,b]] of ranges.entries()) {
      if (eq && i) relation(items,'eq.'+i+'.'+(i+1),'⇔','Compare conditions '+i+' and '+(i+1));
      choice(items,(g+1)+'.'+(i+1),(eq?'Condition ':'Item ')+(i+1),begins[a-first],(begins[b-first+1] ?? text.length+1)-1);
    }
  }
  const proofs=shard.proofs[row.tag] ?? [];
  const proofBoxes=proofs.map(([a,b],i)=>{
    const omitted=shard.proofKinds?.[row.tag]?.[i]==='omitted';
    const d=disclosure((omitted?'Proof omitted in the source':proofs.length>1?'Proof '+(i+1):'Proof')+' · lines '+a+'–'+b);
    d.addEventListener('toggle',()=>{
      if (d.open && !d.dataset.loaded) {
        const proof=lines.slice(a-1,b).join('\n'), raw=disclosure('Verbatim proof');
        raw.append(node('pre',proof));
        d.append(passage(proof,row,math),raw,anchor('Proof in the pinned source',texUrl(row,a,b)));
        d.dataset.loaded='true';
      }
    });
    return d;
  });
  box.replaceChildren(passage(text,row,math));
  const annotation=index.editorialNotes?.[row.tag];
  if (annotation) {
    const note=node('aside',undefined,'formal-annotation');
    note.append(node('strong','Editorial qualification'),node('p',annotation[1]),anchor('Read the mathematical argument',local('#'+annotation[0],catalogue)));
    box.append(note);
  }
  if (choices.size) box.append(controls);
  box.append(selected,source,...proofBoxes);
  const proofNote=shard.proofNotes?.[row.tag];
  if (proofNote) {
    const note=node('aside',undefined,'formal-annotation');
    note.append(node('strong',shard.proofStatuses?.[row.tag]==='external'?'Proof in the cited literature':'Source note'),node('p',proofNote.reason));
    for (const ref of proofNote.refs ?? []) note.append(anchor(ref,official(ref)),document.createTextNode(' '));
    box.append(note);
  }
  function choose(key) {
    const current=choices.get(key);
    const pair=/^eq\.(\d+)\.(\d+)$/u.exec(key);
    let edge;
    if (key==='implication' && structure.conditional) edge=['scope','conclusion','Implication under the stated hypotheses'];
    if (key==='definition' && criterion) edge=['criterion','term.'+criterion.term,criterion.direction==='equivalence'?'Defining equivalence':'Sufficient defining condition'];
    if (key==='iff.1.2' && iff) edge=['left','right','Forward implication under the stated hypotheses'];
    if (key==='iff.2.1' && iff) edge=['right','left','Reverse implication under the stated hypotheses'];
    if (pair && Number(pair[1])!==Number(pair[2]) && data.equivalences[row.tag]>0 &&
        choices.has('1.'+pair[1]) && choices.has('1.'+pair[2])) edge=['1.'+pair[1],'1.'+pair[2],'Equivalence under the stated hypotheses'];
    for (const [id,a] of links) {
      if (id===key) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current');
    }
    selected.replaceChildren(); selected.hidden=!key;
    if (current) {
      selected.append(node('h4',current.name),passage(text.slice(current.from,current.to),row,math));
      if (data.equivalences[row.tag] && /^1\.\d+$/u.test(key)) {
        const i=key.slice(2), targets=node('select'), label=node('label','Compare with ');
        for (let j=1;j<=data.equivalences[row.tag];j++) if (String(j)!==i) targets.add(new Option('Condition '+j,j));
        const go=()=> '#S-'+row.tag+'.eq.'+i+'.'+targets.value, activate=anchor('Open equivalence',go());
        targets.addEventListener('change',()=>{activate.href=go();});
        label.append(targets); selected.append(label,activate);
      }
      pre.replaceChildren(document.createTextNode(text.slice(0,current.from)),node('mark',text.slice(current.from,current.to)),
        document.createTextNode(text.slice(current.to)));
    } else if (edge) {
      selected.append(node('h4',edge[2]));
      let scope;
      if (key.startsWith('iff.')) scope=iff.scope;
      else if (pair) scope=[0,choices.get('1.1').from];
      else if (key==='definition') scope=[0,text.length];
      if (scope) selected.append(node('strong',key==='definition'?'Definition in context':'Common hypotheses'),passage(text.slice(...scope),row,math));
      for (const id of edge.slice(0,2)) {
        const part=choices.get(id);
        selected.append(anchor(part.name,'#S-'+row.tag+'.'+id),passage(text.slice(part.from,part.to),row,math));
      }
      selected.append(anchor('Full statement and hypotheses in the pinned source',texUrl(row,first,last)));
      pre.textContent=text;
    } else {
      if (key) selected.append(node('p','This passage identifier is unavailable in this revision.'));
      pre.textContent=text;
    }
  }
  choose(selection);
  return choose;
}
function requested() {
  const hash=location.hash.slice(1);
  if (!hash) return {tag:'01QO',selection:''};
  const match=/^(?:S-)?([A-Z0-9]{4})(?:\.(.+))?$/iu.exec(hash);
  return match ? {tag:match[1].toUpperCase(),selection:(match[2] ?? '').replace(/^t(\d+)$/,'term.$1')} : {tag:'',selection:''};
}
async function select(scroll=false) {
  const {tag,selection}=requested(), row=objects.get(tag);
  if (active?.row===row && row && active.choose) {
    active.choose(selection);
    return;
  }
  const version=++sequence;
  active=null; focus.hidden=true;
  if (!row || !kinds.has(row.kind)) {
    notice.replaceChildren(node('p','This identifier has no formal statement in this revision.'));
    if (row) notice.append(anchor('Open the chapter entry',locationFor(row)));
    return;
  }
  notice.textContent='Loading '+tag+'…';
  try {
    const data=await getJSON(local(row.chapter.key+'/relations.json',registry));
    if (version!==sequence) return;
    if (data.revision!==index.revision || !data.spans[tag]) throw Error('Missing formal statement');
    const [first,last]=data.spans[tag];
    active={row,data,choose:null};
    const trail=find('[data-trail]');
    trail.replaceChildren(anchor(row.chapter.title,local(row.chapter.key+'/',registry)));
    if (row.section) trail.append(anchor(row.section,official(row.sectionTag)));
    if (row.sectionTag) trail.append(anchor('Statements in this section','?'+new URLSearchParams({chapter:row.chapter.key,section:row.sectionTag})));
    find('[data-kind-id]').textContent=titleCase(row.kind)+' · S-'+row.tag;
    find('#statement-name').textContent=titleCase(row.title);
    find('[data-revision]').textContent='Stacks revision '+index.revision.slice(0,12);
    find('[data-locations]').replaceChildren(anchor('Permalink','#S-'+tag),anchor('Official tag',official(tag)),
      anchor('Pinned TeX',texUrl(row,first,last)),anchor('Typeset reader',local('?tag='+tag,site('reader'))),
      anchor('Chapter entry',local(row.chapter.key+'/#tag-'+tag,registry)));
    find('[data-statement]').textContent='Loading the statement from the pinned chapter…';
    find('[data-extra]').open=false;
    find('[data-extra-content]').replaceChildren();
    find('[data-extra]').ontoggle=()=>{if (find('[data-extra]').open) showExtra(row,version);};
    neighbours(row,data); crosswalk(row);
    focus.hidden=false; notice.textContent='';
    document.title=titleCase(row.kind)+' '+tag+' · Statement graph · Lynlyn24';
    if (scroll) {focus.focus({preventScroll:true}); focus.scrollIntoView({block:'start'});}
    const [shard,math]=await Promise.all([
      getJSON('./source/'+row.chapter.key+'.json.gz',true),
      renderer ??= import(site('katex').href).then(mod=>mod.default).catch(()=>{renderer=undefined; return null;}),
    ]);
    if (version!==sequence) return;
    active.choose=readStatement(row,data,shard,math,requested().selection);
  } catch {
    if (version!==sequence) return;
    const msg=node('p','The pinned chapter could not load. ');
    msg.append(anchor('Read the source',texUrl(row,row.line)),document.createTextNode(' '),
      button('Retry',()=>{active=null;select();}));
    if (focus.hidden) notice.replaceChildren(msg); else find('[data-statement]').replaceChildren(msg);
  }
}
async function start() {
  try {
    await readIndex();
    const params=new URLSearchParams(location.search);
    query.value=params.get('q') ?? '';
    if ([...chapterSelect.options].some(option=>option.value===params.get('chapter'))) chapterSelect.value=params.get('chapter');
    showSections(params.get('section') ?? '');
    if (kinds.has(params.get('kind'))) kindSelect.value=titleCase(params.get('kind'));
    searchBox.open=!location.hash || Boolean(query.value || chapterSelect.value || kindSelect.value);
    search(); await select();
  } catch {
    notice.replaceChildren(node('p','The statement index could not load.'),button('Retry',start));
  }
}
chapterSelect.addEventListener('change',()=>{showSections();search();});
for (const el of [query,sectionSelect,kindSelect]) el.addEventListener(el===query?'input':'change',search);
find('[data-more-matches]').addEventListener('click',showMatches);
find('[data-role]').addEventListener('change',()=>{if (active) neighbours(active.row,active.data);});
window.addEventListener('hashchange',()=>select(true));
start();
