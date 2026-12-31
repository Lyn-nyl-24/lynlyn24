import {replaceChartUrl} from './history.js';
import {cellIndex, cellKey, chartValue} from './chart.js';
import {stableGroup, groupText} from './stems.js';
import {transition, mooreSequence} from './trace.js';
import {formula,marked} from './tex.js';

const sub = value => String(value).replace(/\d/g, digit => '₀₁₂₃₄₅₆₇₈₉'[digit]);
const sup = value => String(value).replace(/\d/g, digit => '⁰¹²³⁴⁵⁶⁷⁸⁹'[digit]);
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const readable = name => name.replace(/_(\d+)/g, (_,i)=>sub(i)).replace(/\^(\d+)/g, (_,i)=>sup(i));
const modes = {tower:'Hopf towers', differential:'Adams differentials', extension:'Moore extensions'};
const roots = {1:'η',2:'η²',3:'ν',6:'ν²',7:'σ'};
const defaults = {tower:7,differential:15,extension:2};
const initial = mode => ({mode, example:defaults[mode], frame:0, end:'source'});
const option = (name, value, current, label) => '<button type="button" data-'+name+'="'+value+'" aria-pressed="'+(value===current)+'">'+label+'</button>';

// The guided diagrams use the same quotient bases and group calculations as the full tools.
export function explorerData(table,sphere) {
  const index = cellIndex(sphere);
  const towers = Object.entries(roots).map(([degree,symbol])=>{
    const n = Number(degree), result = stableGroup(n,table,sphere);
    return {n,symbol,levels:result.tower.map(({s,monomial})=>({s,name:readable(monomial)})),
      order:result.alternatives[0].order};
  });
  const differentials = [[15,1,2],[84,4,3]].map(([n,s,r])=>{
    const cell = index.get(cellKey(n,s)), target = index.get(cellKey(n-1,s+r));
    const [, ,outgoing] = transition(sphere,cell,r);
    const name = (support,at) => support.map(k=>readable(at[2][k])).join(' + ');
    const image = outgoing.map(([a,b])=>[name(a,cell),name(b,target)]);
    const ends = [cell,target].map(at=>{
      const [, , , ,survivors,outRank,inRank] = transition(sphere,at,r);
      return {n:at[0],s:at[1],before:chartValue(at,r),after:chartValue(at,r+1),outRank,inRank,
        survivors:survivors.map(v=>name(v,at))};
    });
    return {n,r,image,ends};
  });
  const extensions = [2,3].map(n=>{
    const {kernel,cokernel,middle} = mooreSequence(n,2,table,sphere);
    return {n,left:cokernel[0],right:kernel[0],middle:middle[0]};
  });
  return {tower:towers,differential:differentials,extension:extensions};
}

const selected = (data,state) => data[state.mode].find(item=>item.n===state.example);
function frames(item,mode) {
  if (mode==='tower') return item.levels.map(({s})=>'Filtration '+s);
  if (mode==='differential') return ['Page E'+sub(item.r),'Apply d'+sub(item.r),'Page E'+sub(item.r+1)];
  return ['Element 0','Element a','Element b','Element a + b'];
}
function frameLabel(name) {
  const separator=name.indexOf(' ');
  return name.slice(0,separator+1)+formula(name.slice(separator+1));
}
function deepLink(state,params,anchor,caption) {
  const query = new URLSearchParams({...params,study:state.mode,example:state.example,frame:state.frame,end:state.end});
  return '<a class="lab-detail-link" href="?'+escape(query.toString())+'#'+anchor+'">'+caption+'</a>';
}

function point(key,x,y,label,active,style='',shape='dot') {
  const mark = shape==='empty' ? '<path class="lab-cross" d="M-4 -4l8 8m0 -8l-8 8"/>' : '<circle class="lab-core" r="5.5"/>';
  return '<g class="lab-point '+style+(active?' is-selected':'')+'" transform="translate('+x+' '+y+')" role="button" tabindex="0" data-point="'+key+'" aria-pressed="'+active+'" aria-label="'+escape(label)+'"><title>'+escape(label)+'</title><circle class="lab-hit" r="16"/><circle class="lab-halo" r="11"/>'+mark+'</g>';
}
const line = (x1,y1,x2,y2,cls) => '<line class="'+cls+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"/>';
function label(x,y,value,cls='lab-tick',align='middle') {
  const mixed={'Filtration s':'Filtration $s$','Stem  t − s':'Stem $t-s$','Doubling sends x to 2x':'Doubling sends $x$ to $2x$'};
  const math=cls.startsWith('lab-symbol') || cls==='lab-value' || String(value).startsWith('q(') || Object.hasOwn(mixed,value);
  if(!math) return '<text class="'+cls+'" x="'+x+'" y="'+y+'" text-anchor="'+align+'">'+escape(value)+'</text>';
  const width=Object.hasOwn(mixed,value)?180:cls.startsWith('lab-symbol')?52:76;
  const left=align==='middle'?x-width/2:align==='end'?x-width:x;
  return '<foreignObject class="lab-math-label '+cls+'" x="'+left+'" y="'+(y-(cls==='lab-axis'?15:18))+'" width="'+width+'" height="26"><div xmlns="http://www.w3.org/1999/xhtml" class="lab-align-'+align+'">'+(Object.hasOwn(mixed,value)?marked(mixed[value]):formula(value))+'</div></foreignObject>';
}
const defs = '<defs><marker id="lab-arrow-tip" markerWidth="8" markerHeight="8" refX="6.8" refY="3.5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L7 3.5L0 7" class="lab-arrow-tip"/></marker></defs>';
function lattice(width,height,xs,ys,axisBounds=[xs[0],xs.at(-1)]) {
  const left=38, right=width-24, top=37, bottom=height-47;
  const x = n => left+(right-left)*(n-axisBounds[0])/(axisBounds[1]-axisBounds[0]);
  const y = s => bottom-(bottom-top)*(s-ys[0])/(ys.at(-1)-ys[0]);
  const mesh = ys.map(s=>line(left,y(s),right,y(s),'lab-grid')+label(left-12,y(s)+4,s,'lab-tick','end')).join('')+
    xs.map(n=>line(x(n),top,x(n),bottom,'lab-grid')+label(x(n),bottom+19,n)).join('');
  return {x,y,mesh:mesh+label(left,16,'Filtration s','lab-axis','start')+label(right,height-5,'Stem  t − s','lab-axis','end')};
}
function towersPlot(data,state,w,h) {
  const {x,y,mesh} = lattice(w,h,[1,2,3,4,5,6,7],[0,1,2,3,4,5],[0,8]);
  const branches = [], marks = [];
  for (const tower of data.tower) {
    const active = tower.n===state.example, levels=tower.levels;
    const cls = active?'lab-current':'lab-other';
    branches.push(line(x(tower.n),y(levels[0].s),x(tower.n),y(levels.at(-1).s),'lab-tower-line '+cls));
    levels.forEach((level,i)=>{
      const multiple=(i?2**i:'')+tower.symbol;
      if (active || i===0) branches.push(label(x(tower.n)+12,y(level.s)-8,multiple,'lab-symbol '+cls,'start'));
      marks.push(point(tower.n+'-'+i,x(tower.n),y(level.s),
        multiple+', stem '+tower.n+', filtration '+level.s,active&&i===state.frame,cls));
    });
  }
  return mesh+branches.join('')+marks.join('');
}
function differentialsPlot(item,state,w,h) {
  const [source,target] = item.ends;
  const xs=[target.n-1,target.n,source.n,source.n+1];
  const ys=Array.from({length:item.r+3},(_,i)=>source.s-1+i);
  const {x,y,mesh} = lattice(w,h,xs,ys);
  const a=[x(source.n),y(source.s)], b=[x(target.n),y(target.s)];
  const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy);
  const arrow = '<path class="lab-d-map" marker-end="url(#lab-arrow-tip)" d="M'+(a[0]+13*dx/length)+' '+(a[1]+13*dy/length)+'L'+(b[0]-14*dx/length)+' '+(b[1]-14*dy/length)+'"/>';
  const drawEnd=(at,pos,key)=>{
    const dimension=state.frame===2?at.after:at.before;
    return point(key,...pos,key+' at ('+at.n+', '+at.s+'), dimension '+dimension,state.end===key,key==='source'?'lab-current':'lab-target',dimension===0?'empty':'dot')+
      label(pos[0]+17,pos[1]+5,'dim = '+dimension,'lab-value','start');
  };
  return mesh+(state.frame===1 ? arrow+label((a[0]+b[0])/2+13,(a[1]+b[1])/2,'d'+sub(item.r),'lab-symbol','start'):'')+
    drawEnd(source,a,'source')+drawEnd(target,b,'target');
}
const elements = ['0','a','b','a + b'];
function extensionPlot(item,state,w,h) {
  const xs=[w*.28,w*.72], ys=[h*.70,h*.39];
  const dest=item.middle.length===1 && state.frame>=2 ? 1 : 0;
  const pos=i=>[xs[i>>1],ys[i%2]];
  const [fx,fy]=pos(state.frame), [tx,ty]=pos(dest);
  const box=(center,title)=>'<rect class="lab-fiber" x="'+(center-w*.191)+'" y="29" width="'+(w*.382)+'" height="'+(h-60)+'" rx="12"/>'+label(center,54,title,'lab-axis');
  const route=dest===state.frame ? 'M'+(fx-7)+' '+(fy-9)+'c-32 -44 32 -44 14 0' :
    'M'+fx+' '+(fy-10)+' Q'+((fx+tx)/2+(fx===tx?-47:0))+' '+(Math.min(fy,ty)-39)+' '+(tx+Math.sign(fx-tx)*11)+' '+(ty-11);
  return box(xs[0],'q(x) = 0')+box(xs[1],'q(x) = 1')+
    '<path class="lab-d-map" marker-end="url(#lab-arrow-tip)" d="'+route+'"/>'+
    elements.map((name,i)=>{const [x,y]=pos(i);return point(i,x,y,'Element '+name,state.frame===i,i<2?'lab-target':'lab-current')+label(x+17,y+6,name,'lab-value','start');}).join('')+
    label(w/2,h-7,'Doubling sends x to 2x','lab-axis');
}
function infoRow(a,b) {return '<div><dt>'+a+'</dt><dd>'+formula(b)+'</dd></div>';}
function readout(item,state) {
  const {mode,frame,end}=state;
  if (mode==='tower') {
    const level=item.levels[frame], total=item.levels.length, size=2**(total-frame);
    const multiple=i=>(i?2**i:'')+item.symbol;
    const description = 'In the 2-primary summand, '+formula(level.name)+' detects '+formula(multiple(frame))+'. '+
      (frame+1<total?'Move up one dot to multiply by '+formula('h₀')+'. In homotopy this doubles the element to '+formula(multiple(frame+1))+'.':
        'This is the top of the tower. Doubling once more gives zero.');
    return {title:'The '+formula(item.symbol)+' tower',formula:'⟨'+multiple(frame)+'⟩ ≅ ℤ/'+size,description,
      rows:infoRow('Adams filtration','s = '+level.s)+infoRow('Associated graded piece','F'+sup(level.s)+' / F'+sup(level.s+1)+' ≅ ℤ/2')+
        infoRow('Integral stem','π_{'+item.n+'}^{S} ≅ ℤ/'+item.order),
      link:deepLink(state,{n:item.n,stem:item.n,s:level.s,page:2},'stable-stems','Open the integral calculation')};
  }
  if (mode==='differential') {
    const at=item.ends[end==='source'?0:1], d='d'+sub(item.r), page='E'+sub(item.r);
    const equation=frame===0?'dim '+page+' = '+at.before:frame===1?d+'('+item.image[0][0]+') = '+item.image[0][1]:
      at.before+' − '+at.outRank+' − '+at.inRank+' = '+at.after;
    const description=frame===0?'Select either endpoint. Each dot marks a bidegree, and its dimension counts independent classes there.':
      frame===1?'The differential moves one stem left and '+item.r+' filtrations up. The displayed source vector has nonzero differential. Its image becomes a boundary at the target.':
      (at.after?'A representative on the new page is '+at.survivors.map(formula).join(', ')+'.':'No class survives in this bidegree on the new page.')+' Subtract the outgoing rank and then the incoming rank.';
    return {title:frame===1?'Follow the image':(end==='source'?'At the source':'At the target'),formula:equation,description,
      rows:infoRow(marked('Bidegree $(t-s,s)$'),'('+at.n+', '+at.s+')')+infoRow('Outgoing rank',at.outRank)+infoRow('Incoming rank',at.inRank),
      link:deepLink(state,{n:at.n,stem:at.n,s:at.s,page:item.r},'page-trace','Inspect the exact sequences')};
  }
  const x=elements[frame], twice=item.middle.length===1&&frame>=2?'a':'0';
  const description=marked('The element $a$ generates the injected $\\mathbb{Z}/2$. The lift $b$ maps to the generator of the quotient. '+
    (item.middle.length===1?'Here $2b=a$, so $b$ has order four.':'Here $2b=0$, so $a$ and $b$ generate two independent order-two summands.'));
  return {title:item.middle.length===1?'The cyclic extension':'The split extension',formula:'2'+(frame===0?'·0':frame===3?'(a + b)':x)+' = '+twice,description,
    rows:infoRow('Element order',frame===0?1:twice==='a'?4:2)+infoRow(marked('Quotient image $q(x)$'),frame>=2?1:0)+
      infoRow(formula('π'+sub(item.n)+'M(2)'),groupText(item.middle)),
    link:deepLink(state,{moore:item.n},'moore','Inspect the cofiber sequence')};
}

function labContent(slot,data,state,width=660) {
  const item=selected(data,state), mode=state.mode, names=frames(item,mode);
  if (slot==='cases') return data[mode].map(example=>option('case',example.n,item.n,
    mode==='tower'?formula(example.symbol)+' <small>stem '+example.n+'</small>':mode==='differential'?formula('d'+sub(example.r))+' <small>stem '+example.n+'</small>':formula('π'+sub(example.n)+'M(2)'))).join('');
  if (slot==='figure') {
    const height=width<430?235:270;
    const diagram=mode==='tower'?towersPlot(data,state,width,height):mode==='differential'?differentialsPlot(item,state,width,height):extensionPlot(item,state,width,height);
    return '<svg viewBox="0 0 '+width+' '+height+'" role="group" aria-label="'+modes[mode]+' interactive diagram">'+defs+diagram+'</svg>';
  }
  if (slot==='readout') {
    const result=readout(item,state);
    return '<h3>'+result.title+'</h3><p class="lab-equation">'+formula(result.formula)+'</p><p class="lab-explain">'+result.description+'</p><dl>'+result.rows+'</dl>'+result.link;
  }
  if (slot==='steps') return '<span class="lab-step-label">'+frameLabel(names[state.frame])+'</span><button data-shift="-1" type="button" aria-label="Previous step" '+(state.frame===0?'disabled':'')+'>−</button>'+
    '<input type="range" min="0" max="'+(names.length-1)+'" value="'+state.frame+'" aria-label="Calculation step" aria-valuetext="'+names[state.frame]+'" '+(names.length===1?'disabled':'')+'><button type="button" data-shift="1" aria-label="Next step" '+(state.frame===names.length-1?'disabled':'')+'>+</button>';
  if (slot==='ends') return mode==='differential'?option('end','source',state.end,'Source')+option('end','target',state.end,'Target'):'';
  if (slot==='caption') return mode==='tower'?marked('Drag upward along a tower to double the class. Each dot is a copy of $\\mathbb F_2$ on $E_\\infty$, and each vertical edge is multiplication by $h_0$.'):
    mode==='differential'?'Only the two endpoint bidegrees are shown. Step through the map to see their dimensions change.':
    marked('The two columns are the fibers of $q$. Select an element to draw its double.');
  return mode==='tower'?'The first seven positive stems':mode==='differential'?'One differential, two bidegrees':'The mod-2 Moore spectrum';
}

export function explorerHtml(data) {
  const state=initial('tower');
  const part=(slot,tag='div',extra='')=>'<'+tag+' class="lab-'+slot+'" data-lab="'+slot+'" '+extra+'>'+labContent(slot,data,state)+'</'+tag+'>';
  return '<section class="study" id="study" aria-label="Guided calculations" data-studies="'+escape(JSON.stringify(data))+'">'+
    '<div class="lab-toolbar"><div class="lab-modes" role="group" aria-label="Calculation type">'+
    Object.entries(modes).map(([key,name])=>option('mode',key,state.mode,name)).join('')+'</div><a href="#sphere-chart">Full Adams chart</a></div>'+
    '<div class="lab-main"><div class="lab-plate"><div class="lab-paperhead">'+part('title','h2')+part('ends')+'</div>'+
    part('figure')+'<div class="lab-under">'+part('caption','p')+part('steps','div','role="group" aria-label="Calculation steps"')+'</div></div>'+
    '<aside class="lab-side" aria-label="Selected calculation">'+part('readout')+'</aside></div>'+
    '<div class="lab-examples"><span>Examples</span>'+part('cases','div','role="group" aria-label="Worked examples"')+'</div>'+
    '<div class="visually-hidden" role="status" data-lab-status></div></section>';
}

export function mountExplorer(root) {
  const data=JSON.parse(root.dataset.studies), params=new URLSearchParams(location.search);
  const saved=Object.fromEntries(Object.keys(modes).map(mode=>[mode,initial(mode)]));
  let state=saved[Object.hasOwn(modes,params.get('study'))?params.get('study'):'tower'];
  if(data[state.mode].some(x=>x.n===Number(params.get('example')))) state.example=Number(params.get('example'));
  const firstFrames=frames(selected(data,state),state.mode);
  const frame=Number(params.get('frame'));
  if(Number.isInteger(frame)&&frame>=0&&frame<firstFrames.length) state.frame=frame;
  if(params.get('end')==='target') state.end='target';
  const element=slot=>root.querySelector('[data-lab="'+slot+'"]');
  const figure=element('figure'), read=element('readout');
  let width=0, drag=null, consumeClick=false, hoverKey=null;
  function paintFigure() {
    width=Math.max(220,Math.round(figure.clientWidth));
    figure.innerHTML=labContent('figure',data,state,width);
  }
  function choosePoint(key,base) {
    if(base.mode==='tower') {
      const [example,frame]=key.split('-').map(Number);
      return {...base,example,frame};
    }
    return base.mode==='differential'?{...base,end:key}:{...base,frame:Number(key)};
  }
  function show(preview) {
    read.innerHTML=labContent('readout',data,preview??state);
  }
  function update(writeUrl=true) {
    hoverKey=null;
    for(const button of root.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed',String(button.dataset.mode===state.mode));
    for(const slot of ['title','caption','cases','ends','steps']) element(slot).innerHTML=labContent(slot,data,state);
    paintFigure(); show();
    const item=selected(data,state);
    const note=readout(item,state);
    root.querySelector('[data-lab-status]').textContent=modes[state.mode]+'. '+frames(item,state.mode)[state.frame]+'. '+note.formula;
    if(writeUrl) {
      const url=new URL(location.href);
      for(const [key,val] of Object.entries({study:state.mode,example:state.example,frame:state.frame,end:state.end})) url.searchParams.set(key,val);
      replaceChartUrl(url);
    }
  }
  function restore(selector) {root.querySelector(selector)?.focus({preventScroll:true});}
  root.addEventListener('click',event=>{
    if(consumeClick) {
      consumeClick=false;
      if(event.detail>0 && figure.contains(event.target)) return;
    }
    const b=event.target.closest('[data-mode],[data-case],[data-end],[data-shift],[data-point]');
    if(!b) return;
    let focus;
    if(b.hasAttribute('data-mode')) state=saved[b.dataset.mode];
    if(b.hasAttribute('data-case')) {state.example=Number(b.dataset.case);state.frame=0;state.end='source';focus='[data-case="'+state.example+'"]';}
    if(b.hasAttribute('data-end')) {state.end=b.dataset.end;focus='[data-end="'+state.end+'"]';}
    if(b.hasAttribute('data-shift')) {state.frame+=Number(b.dataset.shift);focus='[data-shift="'+b.dataset.shift+'"]:enabled';}
    if(b.hasAttribute('data-point')) {Object.assign(state,choosePoint(b.dataset.point,state));focus='[data-point="'+b.dataset.point+'"]';}
    update();
    if(focus) restore(root.querySelector(focus)?focus:'.lab-steps input');
  });
  // Keep the native range element mounted during a drag so it retains pointer capture.
  const steps=element('steps');
  steps.addEventListener('input',event=>{
    if(event.target.type!=='range') return;
    state.frame=Number(event.target.value);
    const names=frames(selected(data,state),state.mode);
    event.target.setAttribute('aria-valuetext',names[state.frame]);
    steps.firstElementChild.innerHTML=frameLabel(names[state.frame]);
    steps.querySelector('[data-shift="-1"]').disabled=state.frame===0;
    steps.querySelector('[data-shift="1"]').disabled=state.frame===names.length-1;
    paintFigure();show();
  });
  steps.addEventListener('change',event=>{
    if(event.target.type==='range') {update();restore('.lab-steps input');}
  });
  figure.addEventListener('pointermove',event=>{
    const mark=event.target.closest('[data-point]');
    if(!drag&&mark&&event.pointerType!=='touch'&&mark.dataset.point!==hoverKey) {
      hoverKey=mark.dataset.point;show(choosePoint(hoverKey,state));
    }
  });
  figure.addEventListener('pointerout',event=>{
    if(!drag&&event.target.closest('[data-point]')!==event.relatedTarget?.closest?.('[data-point]')) {hoverKey=null;show();}
  });
  figure.addEventListener('pointerdown',event=>{
    consumeClick=false;
    const mark=event.target.closest('[data-point]');
    if(state.mode!=='tower'||!mark||!event.isPrimary||event.button!==0) return;
    const pick=choosePoint(mark.dataset.point,state);
    drag={id:event.pointerId,start:event.clientY,pick,original:{...state},moved:false};
  });
  // Some touch browsers start panning over SVG shapes even with touch-action on
  // their group. Reserve only gestures that start on a tower point.
  figure.addEventListener('touchstart',event=>{
    if(state.mode==='tower' && event.touches.length===1 && event.target.closest('[data-point]')) event.preventDefault();
  },{passive:false});
  figure.addEventListener('pointermove',event=>{
    if(!drag||event.pointerId!==drag.id) return;
    if(!drag.moved) {
      if(Math.abs(event.clientY-drag.start)<5) return;
      figure.setPointerCapture(event.pointerId);
      drag.moved=true;
    }
    const points=[...figure.querySelectorAll('[data-point^="'+drag.pick.example+'-"]')];
    const distances=points.map(mark=>{
      const rect=mark.getBoundingClientRect();
      return Math.abs(event.clientY-(rect.top+rect.height/2));
    });
    const frame=distances.indexOf(Math.min(...distances));
    if(state.example!==drag.pick.example||state.frame!==frame) {
      Object.assign(state,drag.pick,{frame});update(false);
    }
  });
  function finishDrag(event) {
    if(!drag||event.pointerId!==drag.id) return;
    const previous=drag;
    drag=null;
    if(!previous.moved) {
      if(event.type==='pointerup' && event.pointerType==='touch') {
        Object.assign(state,previous.pick);
        consumeClick=true;update();restore('[data-point="'+state.example+'-'+state.frame+'"]');
      }
      return;
    }
    if(figure.hasPointerCapture(event.pointerId)) figure.releasePointerCapture(event.pointerId);
    if(event.type==='pointercancel') Object.assign(state,previous.original);
    consumeClick=true;update();restore('[data-point="'+state.example+'-'+state.frame+'"]');
  }
  figure.addEventListener('pointerup',finishDrag);
  figure.addEventListener('pointercancel',finishDrag);
  figure.addEventListener('pointerleave',event=>{if(drag&&!drag.moved && !figure.hasPointerCapture(event.pointerId)) drag=null;});
  figure.addEventListener('focusin',event=>{const mark=event.target.closest('[data-point]');if(mark) show(choosePoint(mark.dataset.point,state));});
  figure.addEventListener('focusout',()=>show());
  figure.addEventListener('keydown',event=>{
    const mark=event.target.closest('[data-point]');
    if(!mark) return;
    if(event.key==='Enter'||event.key===' ') {event.preventDefault();mark.dispatchEvent(new MouseEvent('click',{bubbles:true}));return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const points=[...figure.querySelectorAll('[data-point]')], i=points.indexOf(mark);
    points[(i+(['ArrowLeft','ArrowDown'].includes(event.key)?-1:1)+points.length)%points.length].focus({preventScroll:true});
  });
  update(false);
  new ResizeObserver(()=>{
    if(Math.round(figure.clientWidth)===width) return;
    const key=figure.contains(document.activeElement)?document.activeElement.dataset.point:null;
    paintFigure();
    if(key) restore('[data-point="'+key+'"]');
  }).observe(figure);
}
