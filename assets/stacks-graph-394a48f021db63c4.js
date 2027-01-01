import { prepareTagSearch } from './stacks-reference-7f19edb2bc89d783.js';
import { graphIndex, neighbourhood, directLinks, nearby, sourceUrl } from './stacks-graph-model-e4223e11645d1d79.js';
import { createMap } from './stacks-graph-view-3b488e8e0596322d.js';

const number = value => value.toLocaleString('en-US');
function make(tag,text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}
function anchor(text,href) {
  const link = make('a',text);
  link.href = href;
  return link;
}
function nodeLink(node,url) {
  const a = anchor('',url(node.tag));
  a.dataset.node = node.tag;
  a.append(make('code',node.tag),make('span',node.name));
  a.title = node.kind + ' · ' + node.title;
  return a;
}

function enableSearch(panel,groups,url) {
  const range = panel.querySelector('.sg-search');
  const query = range.querySelector('input'), results = range.querySelector('#sg-results');
  let find, timer;
  function refresh() {
    clearTimeout(timer);
    results.replaceChildren();
    results.hidden = !query.value.trim();
    if (results.hidden) return;
    find ??= prepareTagSearch(groups);
    const found = find({query:query.value});
    const first = found.slice(0,12);
    results.append(make('p',found.length > first.length ? 'First 12 of ' + number(found.length) + ' · Refine to narrow the results' :
      found.length ? number(found.length) + ' matching tags' : 'No matching tags'));
    for (const row of first) {
      const a = nodeLink(row,url);
      a.lastChild.append(make('small',row.kind + ' · ' + row.chapterName));
      results.append(a);
    }
  }
  function hide() {
    clearTimeout(timer);
    results.hidden = true;
  }
  query.addEventListener('input', e => {
    hide();
    if (!e.isComposing) timer = setTimeout(refresh,100);
  });
  query.addEventListener('compositionend',refresh);
  query.addEventListener('focus',refresh);
  range.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      query.focus();
      hide();
      return;
    }
    if (e.target === query && e.key === 'Enter') {
      refresh();
      results.querySelector('a')?.click();
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    if (results.hidden) refresh();
    const choices = [query,...results.querySelectorAll('a')];
    const current = choices.indexOf(e.target);
    choices[(current + choices.length + (e.key === 'ArrowDown' ? 1 : -1)) % choices.length].focus();
    e.preventDefault();
  });
  range.addEventListener('focusout', e => { if (!range.contains(e.relatedTarget)) hide(); });
  return () => { query.value = ''; hide(); };
}

export function mountGraph(panel, data, {navigate,url,changeView}) {
  if (data.revision !== panel.dataset.revision) throw new Error('Wrong graph edition');
  const graph = graphIndex(data);
  const $ = selector => panel.querySelector(selector);
  const depth = $('[data-depth]'), direction = $('[data-direction]'), context = $('[data-context]');
  const lines = $('[data-lines]'), expand = $('[data-expand]');
  const selected = $('[data-selected]'), list = $('[data-references]');
  const globalButton = $('[data-view=global]'), localButton = $('[data-view=local]');
  const resetSearch = enableSearch(panel,data.groups,url);
  const canvas = $('canvas');
  let root, global, tag, readable;
  const map = canvas.getContext('2d') ? createMap(panel,node => choose(node.tag)) : null;
  if (!map) $('.sg-stage').replaceChildren(make('p','Canvas is unavailable. Use search or the reference list.'));
  const chapter = $('[data-chapter]');
  const linked = new Set(graph.nodes.filter(n => n.in.length || n.out.length).map(n => n.chapter));
  for (const [key,title] of data.groups) {
    if (linked.has(key)) chapter.add(new Option(title,key));
  }
  chapter.addEventListener('change',() => {
    map?.chapter(chapter.value);
    chapter.value = '';
  });
  function choose(id) {
    resetSearch();
    (map ? canvas : $('input')).focus({preventScroll:true});
    navigate(id);
  }

  function describe(links,mask) {
    selected.replaceChildren();
    list.replaceChildren();
    list.scrollTop = 0;
    if (!root) {
      selected.append(make('strong',tag ? 'Tag ' + tag : 'No tag selected'));
      list.append(make('p',tag ? 'This tag is outside the graph edition. Choose a dot or search by tag.' :
        'Drawing a random entry…'));
      return;
    }
    const type = make('div');
    type.append(make('code',root.tag),make('span',root.kind));
    const sources = make('nav');
    sources.setAttribute('aria-label','Selected tag');
    if (readable) sources.append(anchor('Read entry','#entry-heading'));
    sources.append(anchor('Official','https://stacks.math.columbia.edu/tag/' + root.tag),
      anchor('TeX',sourceUrl(graph.revision,root)));
    const scope = root.sectionName && root.sectionName !== root.title && root.sectionName !== root.name ?
      root.title + ' · ' + root.sectionName : root.title;
    selected.append(type,make('h3',root.name),make('p',scope),sources);
    if (!root.out.length && !root.in.length) {
      list.append(make('p','No direct references in this edition.'));
      const options = nearby(graph.nodes,root);
      if (options.length) {
        list.append(make('h4','Nearby in this section'));
        for (const n of options) list.append(nodeLink(n,url));
      }
      return;
    }
    if (!links.in.length && !links.out.length) {
      const clear = make('button','Clear filters');
      clear.addEventListener('click',() => { resetFilters(); render(); });
      list.append(make('p','No references match the filters.'),clear);
      return;
    }
    for (const [key,label] of [['out','Cites'],['in','Cited by']]) {
      if (!links[key].length) continue;
      const section = make('section'), h = make('h4',label + ' · ' + number(links[key].length));
      h.dataset.color = key;
      section.append(h);
      for (const edge of links[key]) {
        const n = key === 'out' ? edge.to : edge.from;
        const item = make('div');
        item.append(nodeLink(n,url));
        for (const [i,name] of ['statement','proof','section'].entries()) {
          if (edge.lines[i] && (mask & (1<<i))) {
            const evidence = anchor(name + ' L' + edge.lines[i],sourceUrl(graph.revision,edge.from,edge.lines[i]));
            evidence.title = edge.from.tag + ' → ' + edge.to.tag + ' · Open the citation in TeX';
            item.append(evidence);
          }
        }
        section.append(item);
      }
      list.append(section);
    }
  }

  let compact = panel.clientWidth < 580;
  new ResizeObserver(() => {
    const narrow = panel.clientWidth < 580;
    if (narrow === compact) return;
    compact = narrow;
    if (root && !global && depth.value === 'auto') render();
  }).observe(panel);
  function render() {
    const auto = depth.value === 'auto';
    const options = {depth:auto ? 2 : Number(depth.value),direction:global ? 'both' : direction.value,mask:Number(context.value)};
    const links = root ? directLinks(root,options.direction,options.mask) : {out:[],in:[]};
    const roles = new Map();
    for (const edge of links.out) roles.set(edge.to,'out');
    for (const edge of links.in) roles.set(edge.from,roles.has(edge.from) ? 'both' : 'in');
    let view = global ? {nodes:graph.nodes,edges:options.mask === 7 ? graph.all :
      graph.all.filter(edge => edge.bits & options.mask)} : neighbourhood(root,options);
    if (!global && auto) {
      const threshold = compact ? 18 : 55;
      if (view.nodes.length > threshold) {
        options.depth = 1;
        view = neighbourhood(root,options);
      }
      depth.options[0].textContent = options.depth === 1 ? 'Auto · 1 hop' : 'Auto · 2 hops';
    }
    depth.hidden = direction.hidden = global;
    chapter.hidden = !global || !map;
    globalButton.setAttribute('aria-pressed',String(global));
    localButton.setAttribute('aria-pressed',String(!global));
    localButton.disabled = !root;
    const count = number(view.nodes.length) + (view.nodes.length === 1 ? ' node' : ' nodes') +
      ' · ' + number(view.edges.length) + (view.edges.length === 1 ? ' link' : ' links');
    $('.sg-count').textContent = count;
    $('.sg-legend [data-color=other]').textContent = global ? 'Isolated' : 'Further';
    describe(links,options.mask);
    map?.show({...view,global,root,roles,lines:lines.value});
  }

  function resetFilters() {
    direction.value = 'both';
    context.value = '7';
  }
  panel.addEventListener('click',e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[data-node]');
    if (a) {
      e.preventDefault();
      choose(a.dataset.node);
    }
  });
  for (const type of ['pointerover','focusin']) list.addEventListener(type,e => {
    map?.hover(graph.byTag.get(e.target.closest('[data-node]')?.dataset.node));
  });
  for (const type of ['pointerleave','focusout']) list.addEventListener(type,() => map?.hover());
  for (const control of [depth,direction,context]) control.addEventListener('change',render);
  lines.addEventListener('change',() => map?.lines(lines.value));
  function enlarge(wide) {
    panel.classList.toggle('sg-wide',wide);
    expand.setAttribute('aria-pressed',String(wide));
    expand.textContent = wide ? 'Restore' : 'Expand';
    if (wide) panel.scrollIntoView({block:'start'});
  }
  expand.addEventListener('click',() => enlarge(!panel.classList.contains('sg-wide')));
  panel.addEventListener('keydown',e => {
    if (e.key === 'Escape' && e.target !== $('input')) enlarge(false);
  });
  for (const button of [localButton,globalButton]) button.addEventListener('click', () => {
    global = button === globalButton;
    changeView(global);
    render();
  });
  $('[data-workspace]').hidden = false;
  $('[data-progress]').hidden = true;
  return (id,isGlobal,canRead,random) => {
    if (id && tag === id && global === isGlobal && !random) {
      readable = canRead;
      const nav = selected.querySelector('nav');
      if (nav && readable && !nav.querySelector('[href="#entry-heading"]')) nav.prepend(anchor('Read entry','#entry-heading'));
      if (!readable) nav?.querySelector('[href="#entry-heading"]')?.remove();
      return;
    }
    if (random) resetFilters();
    tag = id;
    root = graph.byTag.get(id);
    readable = canRead;
    global = isGlobal || !root;
    render();
  };
}
