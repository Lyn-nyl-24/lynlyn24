export function selectionStates(relations,selected,visible) {
  const rules=[];
  for (const r of relations) {
    if (!r.directed || r.conditional || r.condition || !['implication','equivalence'].includes(r.kind)) continue;
    rules.push([r.from,r.to]);
    if(r.kind==='equivalence')rules.push([r.to,r.from]);
  }
  function closure(seed) {
    const known=new Set([seed]);
    let previous;
    do {
      previous=known.size;
      for(const [inputs,outputs] of rules) if(inputs.every(k=>known.has(k))) for(const k of outputs)known.add(k);
    } while(known.size!==previous);
    return known;
  }
  const follows=closure(selected),states=new Map([[selected,'current']]);
  for(const k of visible) {
    if(k===selected)continue;
    if(follows.has(k))states.set(k,'later');
    else if(closure(k).has(selected))states.set(k,'prior');
  }
  return states;
}

// The SVG viewport can be much shorter than the available screen, especially
// in the wide cover diagram. Fit the entire selection in both rectangles.
export function selectionCamera(region,boxes,screenWidth,available) {
  const {width,height}=region;
  const x=Math.min(...boxes.map(r=>r.x)), y=Math.min(...boxes.map(r=>r.y));
  const w=Math.max(...boxes.map(r=>r.x+r.width))-x, h=Math.max(...boxes.map(r=>r.y+r.height))-y;
  const units=width/screenWidth;
  const scale=Math.min(units,width/(w+42),height/(h+42),available*units/(h+42));
  return {scale:Math.max(1,Math.min(32,scale)),point:{x:x+w/2,y:y+h/2}};
}

export function scopeIncludes(scope,el) {
  // The searchable register also contains records without an SVG element.
  if (!el) return false;
  const has=name=>el.classList.contains(name);
  if(scope==='appendix')return has('um-core')||has('um-original')||(has('um-source-formula')&&!has('um-group-proof'));
  if(scope==='covers')return has('cover')||has('um-cover-edge')||has('um-group-proof');
  return scope==='all';
}

export function traceShapes(edge,scope) {
  // Hidden context paths must not leave a background-coloured gap in a
  // crossing arrow when their otherwise invisible casing is drawn.
  return [...edge.children].filter(({classList:c})=>
    c.contains('um-source-condition') || (c.contains('um-line') && (scope!=='appendix'||!c.contains('um-context')))
    || (scope!=='appendix' && c.contains('um-mark')));
}

const relationCount=n=>n+(n===1?' relation':' relations');

const normalize = value => value.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// Index the same links that readers can follow. Bare codes and tags should
// outrank occurrences of their component words in a long title.
export function registerSearch(rows) {
  const entries=rows.map(row=>{
    const label=normalize(row.label);
    const aliases=[row.key,...row.aliases].map(normalize);
    const terms=[label,...aliases,normalize(row.context)].join(' ');
    return {row,label,aliases,terms};
  });
  return input=>{
    const query=normalize(input);
    if(!query)return [];
    const terms=[...new Set(query.split(' '))];
    const matches=[];
    for(const {row,label,aliases,terms:text} of entries) {
      if(!terms.every(term=>text.includes(term)))continue;
      const rank=label===query||aliases.includes(query)?0:label.startsWith(query)?1:label.includes(query)?2:3;
      matches.push({rank,row});
    }
    return matches.sort((a,b)=>a.rank-b.rank || a.row.label.localeCompare(b.row.label,'en')).map(m=>m.row);
  };
}

// Plain #unified-node-* and #unified-relation-* are permanent, printable
// register anchors. A separate fragment namespace preserves that fallback.
export function mapFragment(view,object,choice) {
  let hash='#unified-map/'+view;
  for(const item of [object,choice])if(item)hash+='/'+item.type+'/'+encodeURIComponent(item.key);
  return hash;
}

export function mapLocation(hash) {
  const match=/^#unified-map\/(appendix|covers|all)(?:\/(node|group)\/([^/]+))?(?:\/(relation|route)\/([^/]+))?$/.exec(hash);
  if(!match)return null;
  const item=i=>match[i]?{type:match[i],key:decodeURIComponent(match[i+1])}:null;
  try{return {view:match[1],object:item(2),choice:item(4)};}
  catch{return null;}
}

// Keep the full register searchable even when the reading sheet shows only
// selected diagrams. Move the camera only for records with actual geometry.
function initializeMap(root) {
  const find = selector => root.querySelector(selector);
  const model = JSON.parse(find('[data-um-model]').content.textContent);
  const stage = find('[data-um-stage]'), svg = stage.querySelector('svg');
  const nodeSelect = find('[data-um-node]'), relationSelect = find('[data-um-relation]');
  const inspector = find('[data-um-inspect]'), content = find('[data-um-record]');
  const nodes = new Map(), edges = new Map();
  const names = new Map(model.nodes.map(n => [n.key,n.name]));
  const relations = new Map(model.relations.map(r => [r.id,r]));
  const incident = row => [...new Set([...row.from,...row.to,...row.participants])];
  const byObject = new Map(model.nodes.map(n=>[n.key,[]]));
  for (const r of model.relations) for (const k of incident(r)) byObject.get(k).push(r.id);
  for (const el of svg.querySelectorAll('[data-members]'))
    for (const key of el.dataset.members.split(' ')) nodes.set(key,el);
  for (const el of svg.querySelectorAll('[data-records]'))
    for (const id of el.dataset.records.split(' ')) edges.set(id,el);
  let origin=null;
  const back=find('[data-um-back]');
  const permalink=find('[data-um-permalink]');
  const guide=find('[data-um-guide]'),coverGuide=guide.textContent;
  const recordFor=(type,key)=>document.getElementById('unified-'+type+'-'+key);
  const scope = find('[data-um-scope]');
  const regions = new Map([['all', {x:0,y:0,width:svg.viewBox.baseVal.width,height:svg.viewBox.baseVal.height}]]);
  for (const frame of svg.querySelectorAll('[data-region]')) {
    const {x,y,width,height} = frame.getBBox();
    regions.set(frame.dataset.region, {x:x-6,y:y-6,width:width+12,height:height+12});
  }
  let region = regions.get('all'), { width, height } = region;
  const limit = (v,min,max) => Math.max(min,Math.min(max,v));
  let scale = 1, centre = {x:width/2,y:height/2}, selection;
  const centreOf = el => { const r=el.getBBox(); return {x:r.x+r.width/2,y:r.y+r.height/2}; };
  const readingScale = () => limit(width / svg.getBoundingClientRect().width,1,32);
  function camera(next, point = centre) {
    scale = limit(next,1,32);
    const w=width/scale, h=height/scale;
    centre={x:limit(point.x,region.x+w/2,region.x+width-w/2),y:limit(point.y,region.y+h/2,region.y+height-h/2)};
    svg.setAttribute('viewBox',[centre.x-w/2,centre.y-h/2,w,h].join(' '));
    stage.classList.toggle('um-can-pan',scale>1);
    find('[data-um-out]').disabled=scale===1;
    find('[data-um-in]').disabled=scale===32;
  }
  const visible = el => scopeIncludes(scope.value,el);
  function showRegion(name) {
    scope.value = name;
    region = regions.get(name);
    ({width,height} = region);
    svg.setAttribute('width',width);
    svg.setAttribute('height',height);
    svg.dataset.scope = name;
    svg.setAttribute('aria-label',scope.selectedOptions[0].textContent + ' relationship diagram');
    const appendix='Görtz–Wedhorn, Appendix D. Select a property for its definition or an arrow for its hypotheses and sources.';
    guide.textContent=name==='covers'?coverGuide:name==='appendix'?appendix:
      'The full sheet connects schemes, morphisms and classical covers. '+coverGuide;
    camera(1,{x:region.x+width/2,y:region.y+height/2});
  }
  function focusPoint(){
    const path=selection?.querySelector('path.um-line:not(.um-context,.um-member)');
    if(path)return path.getPointAtLength(path.getTotalLength()/2);
    return selection ? centreOf(selection) : centreOf(nodes.get(scope.value==='covers'?'et':'rl-etale'));
  }
  function zoom(factor){
    camera(scale*factor,scale===1 ? focusPoint() : centre);
  }
  const overlay = svg.querySelector('[data-um-trace]');
  function clearMarks() {
    overlay.replaceChildren();
    for(const el of svg.querySelectorAll('[aria-current]'))el.removeAttribute('aria-current');
    for(const el of svg.querySelectorAll('.um-edge[tabindex="-1"]'))el.removeAttribute('tabindex');
    for(const el of svg.querySelectorAll('.um-active,.topo-current,.topo-later,.topo-prior,.um-related,.um-chosen'))
      el.classList.remove('um-active','topo-current','topo-later','topo-prior','um-related','um-chosen');
    svg.classList.remove('um-focused');
  }
  function illuminate(ids) {
    clearMarks();
    svg.classList.add('um-focused');
    const activeEdges=new Set(ids.map(id=>edges.get(id)).filter(visible));
    for(const el of svg.querySelectorAll('a.um-edge'))if(!activeEdges.has(el))el.setAttribute('tabindex','-1');
    for(const edge of activeEdges) {
      edge.classList.add('um-active');
      const group=document.createElementNS(svg.namespaceURI,'g');
      group.setAttribute('class',edge.getAttribute('class')+' um-traced');
      if(ids.length===1)group.classList.add('um-chosen');
      for(const shape of traceShapes(edge,scope.value)){
        if(shape.matches('path')){
          const casing=document.createElementNS(svg.namespaceURI,'path');
          casing.setAttribute('d',shape.getAttribute('d'));casing.setAttribute('class','um-casing');
          group.append(casing);
        }
        group.append(shape.cloneNode(true));
      }
      overlay.append(group);
    }
    const keys=new Set(ids.flatMap(id=>incident(relations.get(id))));
    for(const k of keys)nodes.get(k)?.classList.add('um-active');
    return keys;
  }
  function element(tag,text) {
    const el=document.createElement(tag);
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function link(href,label) {
    const a=element('a',label);a.setAttribute('href',href);return a;
  }
  function chooseRows(ids) {
    const list=element('ul');list.className='um-choices';
    for(const id of ids){
      const row=relations.get(id);
      const li=element('li'),button=element('button',row.label);
      button.append(element('small',row.kind.replaceAll('-',' ')+(row.condition||row.conditional?' · conditional':'')));
      button.type='button';button.dataset.umChoice=id;li.append(button);list.append(li);
    }
    return list;
  }
  function openPanel(title,parts,choice=null) {
    const heading=element('h4',title);
    heading.tabIndex=-1;
    content.replaceChildren(heading,...parts);
    inspector.hidden=false;
    back.hidden=!origin || selection===origin.el && !relationSelect.value;
    inspector.scrollTop=0;
    find('[data-um-status]').textContent=title;
    selection?.setAttribute('aria-current','true');
    publish(choice);
    heading.focus({preventScroll:true});
  }
  function copyMarkup(original) {
    const copy=original.cloneNode(true);
    for(const el of copy.querySelectorAll('[id]'))el.removeAttribute('id');
    return copy;
  }
  function selectNode(key,locate=false,whole=false) {
    const el=nodes.get(key);
    if(el && !visible(el))showRegion('all');
    const keys=whole?el.dataset.members.split(' '):[key];
    origin={key,keys,el,whole};
    const all=[...new Set(keys.flatMap(k=>byObject.get(k)))];
    const ids=all.filter(id=>visible(edges.get(id)));
    const other=all.filter(id=>!visible(edges.get(id)));
    const parts=[];
    if(el){
      const adjacent=illuminate(ids);
      el.classList.add('um-active','topo-current');
      if(keys.length===1)for(const [k,state] of selectionStates(model.relations,key,adjacent)){
        if(nodes.get(k)!==el)nodes.get(k)?.classList.add('topo-'+state);
      }
      parts.push(element('p',relationCount(ids.length)+' in this view'));
      if(keys.length>1 && el.dataset.groupNote)parts.unshift(element('p',el.dataset.groupNote));
      if(ids.length)parts.push(chooseRows(ids));
      if(other.length){
        const more=element('details');
        more.append(element('summary',relationCount(other.length)+' elsewhere in the register'),chooseRows(other));
        parts.push(more);
      }
    }else{
      clearMarks();
      parts.push(element('p','Register entry · '+relationCount(all.length)));
      if(all.length)parts.push(chooseRows(all));
    }
    selection=el;nodeSelect.value=key;relationSelect.value='';
    const definitions=element('p');
    for(const k of keys){
      if(definitions.childNodes.length)definitions.append(' · ');
      const a=link('#unified-node-'+k,keys.length===1?'Full record':names.get(k));
      if(keys.length>1)a.dataset.umObject=k;
      definitions.append(a);
    }
    parts.unshift(definitions);
    if(keys.length===1){
      const record=recordFor('node',key);
      const context=element('details');
      context.className='um-context-notes';
      context.append(element('summary','Sources and classification'));
      const body=[];
      for(const p of record.querySelectorAll(':scope > p')){
        if(p.hasAttribute('data-um-source'))context.append(copyMarkup(p));
        else body.push(copyMarkup(p));
      }
      parts.unshift(...body,context);
    }
    openPanel(keys.length===1?names.get(key):el.getAttribute('aria-label'),parts);
    if(locate)locateSelection(el?[el]:[]);
    origin.camera={scale,point:{...centre},scrollY:window.scrollY,scope:scope.value};
  }
  function locateSelection(elements) {
    if(!elements.length){
      inspector.scrollIntoView({block:'nearest'});
      return;
    }
    const boxes=elements.map(a=>a.getBBox());
    const top=Math.max(0,document.querySelector('.site-header')?.getBoundingClientRect().bottom??0)+12;
    const bottom=window.innerHeight-inspector.getBoundingClientRect().height-14;
    const available=Math.max(80,bottom-top);
    const {scale:fit,point}=selectionCamera(region,boxes,svg.getBoundingClientRect().width,available);
    camera(fit,point);
    const middle=new DOMPoint(point.x,point.y).matrixTransform(svg.getScreenCTM());
    window.scrollBy(0,middle.y-(top+available/2));
  }
  function selectRelation(id,locate=false) {
    const row=relations.get(id),el=edges.get(id),record=recordFor('relation',id);
    const targets=[];
    if(el){
      if(!visible(el))showRegion('all');
      const keys=illuminate([id]);
      el.classList.add('um-chosen');
      for(const k of keys)nodes.get(k)?.classList.add('um-related');
      targets.push(el,...[...keys].map(k=>nodes.get(k)).filter(visible));
    }else clearMarks();
    selection=el;relationSelect.value=id;
    // Copy the rendered mathematical markup and keep every source, including
    // local reading links and database records. The original anchors stay put.
    const hyp=[...record.children].find(p=>p.querySelector(':scope > strong')?.textContent==='Hypotheses.');
    const parts=[hyp ? copyMarkup(hyp) : element('p','No additional hypothesis is recorded.')];
    if(!el)parts.unshift(element('p','Register entry · no separate arrow on the sheet'));
    for(const p of record.querySelectorAll(':scope > p'))if(p!==hyp){
      const statement=copyMarkup(p);
      for(const a of statement.querySelectorAll('a[href^="#unified-node-"]'))
        a.dataset.umObject=a.hash.slice('#unified-node-'.length);
      parts.push(statement);
    }
    parts.push(link('#'+record.id,'Full record'));
    for(const section of record.querySelectorAll(':scope > section'))parts.push(copyMarkup(section));
    openPanel(row.label,parts,{type:'relation',key:id});
    if(locate)locateSelection(targets);
  }
  function choosePath(el) {
    const members=el.dataset.records.split(' ');
    const ids=origin?members.filter(id=>origin.keys.some(k=>incident(relations.get(id)).includes(k))):members;
    if(ids.length===1){selectRelation(ids[0]);return;}
    if(!ids.length)return;
    illuminate(ids);selection=el;relationSelect.value='';
    openPanel('Shared path · '+ids.length+' relations',[chooseRows(ids)],{type:'route',key:ids[0]});
    back.hidden=!origin;
  }
  function clear() {
    clearMarks(); origin=null;selection=null;nodeSelect.value=relationSelect.value='';
    inspector.hidden=true;content.replaceChildren();
    find('[data-um-status]').textContent=scope.selectedOptions[0].textContent+' · '+
      [...nodes.values()].filter(visible).length+' objects · '+relationCount([...edges.values()].filter(visible).length)+
      ' · Search the full register of '+model.nodes.length+' objects and '+relationCount(model.relations.length)+'.';
  }
  let restoring=false,returnTo=stage;
  function publish(choice) {
    const object=origin && {type:origin.whole?'group':'node',key:origin.key};
    const hash=mapFragment(scope.value,object,choice);
    permalink.href=hash;
    if(restoring||hash===location.hash)return;
    try { history.pushState(null,'',hash); } catch { /* Selection also works without history. */ }
    window.dispatchEvent(new Event('unified-map-select'));
  }
  function close(focus=false) {
    clear();publish();
    if(focus){
      const target=returnTo.isConnected && returnTo.getClientRects().length ? returnTo : stage;
      target.focus({preventScroll:target===stage});
    }
  }
  const query=find('[data-um-query]'), results=find('[data-um-results]');
  const more=find('[data-um-more]'), count=find('[data-um-count]');
  const register=[];
  const container=root.closest('.unified-topologies');
  function index(type,key,label,context) {
    const record=recordFor(type,key);
    const aliases=[];
    for(const a of record.querySelectorAll('a[href]')){
      const tag=a.getAttribute('href').match(/stacks\.math\.columbia\.edu\/tag\/([\dA-Z]{4})\b/i);
      if(tag)aliases.push(tag[1],'tag '+tag[1]);
      if(!a.getAttribute('href').startsWith('#'))aliases.push(a.textContent);
    }
    register.push({type,key,label,aliases,context});
    const button=element('button','Open in diagram reader');
    button.type='button';button.dataset.umOpen=type;button.dataset.umKey=key;
    record.prepend(button);
  }
  for(const {key,name} of model.nodes)index('node',key,name,recordFor('node',key).querySelector('p').textContent);
  for(const row of model.relations)index('relation',row.id,row.label,
    [row.kind,row.condition,...incident(row).map(k=>names.get(k))].join(' '));
  const search=registerSearch(register);
  let matches=[];
  function appendResults(){
    const offset=results.children.length;
    for(const {key,type,label} of matches.slice(offset,offset+8)) {
      const item=element('li'),button=element('button',label);
      const el=type==='node'?nodes.get(key):edges.get(key);
      const where=visible(el)?'this diagram':el?'full sheet':'register only';
      button.append(element('small',(type==='node'?'Object':'Relation')+' · '+where+' · '+key));
      button.type='button';button.dataset.umOpen=type;button.dataset.umKey=key;
      item.append(button);results.append(item);
    }
    more.hidden=results.children.length===matches.length;
    results.parentElement.hidden=!matches.length;
    count.textContent=!query.value.trim()?'':!matches.length?'No results. Try a shorter term or a record code.':
      results.children.length+' of '+matches.length+' results';
    if(offset)results.children[offset].firstElementChild.focus();
  }
  function refreshResults(){
    matches=search(query.value);
    results.replaceChildren();
    appendResults();
  }
  more.addEventListener('click',appendResults);
  query.addEventListener('input',refreshResults);
  find('.um-search').addEventListener('keydown',e=>{
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
    const item=e.target.closest('li');
    const first=results.querySelector('button');
    if(e.key==='Escape'){query.value='';refreshResults();query.focus();}
    else if(e.key==='Enter'&&e.target===query&&first)first.click();
    else if(e.key==='ArrowDown'&&first&&e.target!==more)
      (item?item.nextElementSibling?.firstElementChild??(more.hidden?e.target:more):first).focus();
    else if(e.key==='ArrowUp'&&item)(item.previousElementSibling?.firstElementChild??query).focus();
    else return;
    e.preventDefault();
  });
  container.addEventListener('click',e=>{
    const action=e.target.closest('[data-um-open]');
    if(!action)return;
    returnTo=results.contains(action)?query:action;
    if(returnTo===query){query.value='';refreshResults();}
    origin=null;
    nodeSelect.value='';
    if(action.dataset.umOpen==='node')selectNode(action.dataset.umKey,true);
    else selectRelation(action.dataset.umKey,true);
  });
  scope.addEventListener('change',()=>{showRegion(scope.value);close();refreshResults();});
  nodeSelect.addEventListener('change',()=>{
    returnTo=nodeSelect;
    if(nodeSelect.value)selectNode(nodeSelect.value,true);else close();
  });
  relationSelect.addEventListener('change',()=>{
    returnTo=relationSelect;
    if(!relationSelect.value){close();return;}
    origin=null;nodeSelect.value='';selectRelation(relationSelect.value,true);
  });
  content.addEventListener('click',e=>{
    if(e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
    const choice=e.target.closest('[data-um-choice]');
    const object=e.target.closest('[data-um-object]');
    if(choice)selectRelation(choice.dataset.umChoice,true);
    if(object){e.preventDefault();selectNode(object.dataset.umObject,true);}
  });
  back.addEventListener('click',()=>{
    if(!origin)return;
    const saved=origin.camera;
    showRegion(saved.scope);
    selectNode(origin.key,false,origin.whole);
    camera(saved.scale,saved.point);window.scrollTo(0,saved.scrollY);origin.camera=saved;
    content.querySelector('h4').focus({preventScroll:true});
  });
  inspector.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close(true);}});
  find('[data-um-clear]').addEventListener('click',()=>close(true));
  find('[data-um-in]').addEventListener('click',()=>zoom(1.6));
  find('[data-um-out]').addEventListener('click',()=>zoom(1/1.6));
  find('[data-um-fit]').addEventListener('click',()=>camera(1));
  find('[data-um-read]').addEventListener('click',()=>camera(readingScale(),focusPoint()));
  function mousePoint(e){
    return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  }
  stage.addEventListener('dblclick',e=>{
    if(e.target.closest('a'))return;
    camera(scale>1?1:readingScale(),mousePoint(e));e.preventDefault();
  });
  stage.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented)return;
    const step=width/scale*.13;
    switch(e.key){
      case '+': case '=': zoom(1.6);break;
      case '-': zoom(1/1.6);break;
      case 'Home': camera(1);break;
      case 'Escape': close();break;
      case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown':
        if(scale===1)return;
        camera(scale,{x:centre.x+({'ArrowLeft':-step,'ArrowRight':step}[e.key]??0),
          y:centre.y+({'ArrowUp':-step,'ArrowDown':step}[e.key]??0)});break;
      default:return;
    }
    e.preventDefault();
  });
  let drag,blockClick=false;
  stage.addEventListener('pointerdown',e=>{
    blockClick=false;
    if(scale<=1||e.button!==0||!e.isPrimary)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,centre:{...centre},moved:false};
  });
  stage.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<4)return;
    if(!drag.moved){stage.setPointerCapture(e.pointerId);drag.moved=true;}
    const units=width/(scale*svg.getBoundingClientRect().width);
    camera(scale,{x:drag.centre.x-dx*units,y:drag.centre.y-dy*units});
  });
  function release(e){
    if(!drag||drag.id!==e.pointerId)return;
    blockClick=drag.moved;drag=null;
    if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  stage.addEventListener('click',e=>{
    if(blockClick){blockClick=false;e.preventDefault();return;}
    if(e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
    const a=e.target.closest('a[data-node],a[data-edge]');
    if(!a)return;
    e.preventDefault();
    returnTo=a;
    if(a.hasAttribute('data-node'))selectNode(a.dataset.node,true,a.dataset.members.includes(' '));
    else choosePath(a);
  });
  function disclose(hash) {
    if(hash==='#unified-concepts'||hash==='#unified-relations'){
      document.getElementById(hash.slice(1)).open=true;
      return;
    }
    if(!/^#(?:unified-(?:node|relation|route|group)-|top-morphisms-|edge-morphisms-)/.test(hash))return;
    const el=document.getElementById(hash.slice(1));
    for(let parent=el?.closest('details');parent;parent=parent.parentElement.closest('details'))parent.open=true;
  }
  document.addEventListener('click',e=>{
    if(e.button!==0||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey||e.defaultPrevented)return;
    disclose(e.target.closest('a[href^="#"]')?.getAttribute('href')??'');
  });
  function restore(){
    const state=mapLocation(location.hash);
    restoring=true;
    try{
      if(state||!location.hash||location.hash==='#unified-map')showRegion(state?.view??'appendix');
      clear();disclose(location.hash);
      if(!state)return;
      returnTo=stage;
      const {object,choice}=state;
      if(object&&names.has(object.key))
        selectNode(object.key,true,object.type==='group'&&nodes.has(object.key));
      if(!choice||!relations.has(choice.key))return;
      if(origin&&!origin.keys.some(k=>byObject.get(k).includes(choice.key)))return;
      if(choice.type==='relation')selectRelation(choice.key,true);
      else if(visible(edges.get(choice.key)))choosePath(edges.get(choice.key));
    } finally {restoring=false;refreshResults();}
  }
  let frame;
  function queueRestore(){
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(restore);
  }
  window.addEventListener('hashchange',queueRestore);
  window.addEventListener('popstate',queueRestore);
  window.addEventListener('topology-graph-select',clear);
  find('[data-um-controls]').hidden=false;
  showRegion('appendix');
  restore();
}

if(typeof document!=='undefined'){
  for(const root of document.querySelectorAll('[data-unified-map]'))initializeMap(root);
}
