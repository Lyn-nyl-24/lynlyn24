import {cellIndex, cellKey, chartValue} from './chart.js';

const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
const near = (a, b) => Boolean(a && b && a[0] === b[0] && a[1] === b[1]);
const sameEdge = (a, b) => a && b && a.r === b.r && near(a.source, b.source) && near(a.target, b.target);
const fixed = x => Number(x.toFixed(2));
let serial = 0;

function tickStep(minimum) {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, minimum)));
  return [1, 2, 5, 10].map(k => k * power).find(k => k >= minimum);
}

// Clip in chart coordinates so a differential remains visible even when neither
// endpoint is in the window. The arrowhead belongs to the actual target only.
function clipSegment(a, b, box) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let start = 0, end = 1;
  for (const [p, q] of [[-dx, a[0]-box.left], [dx, box.right-a[0]],
    [-dy, a[1]-box.bottom], [dy, box.top-a[1]]]) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const t = q / p;
    if (p < 0) start = Math.max(start, t);
    else end = Math.min(end, t);
    if (start >= end) return null;
  }
  return {start, end, a:[a[0]+start*dx, a[1]+start*dy], b:[a[0]+end*dx, a[1]+end*dy]};
}

export function mountPlot(element, dataset, callbacks = {}) {
  const index = cellIndex(dataset);
  const maxN = dataset.maxStem, maxS = dataset.maxT;
  const uid = 'sphere-plot-' + (++serial);
  const options = {page:2, edges:[], selected:null, highlightStem:null, activeEdge:null};
  const camera = {left:-0.7, bottom:-0.7, sx:26, sy:26};
  let w = 0, h = 0, pane, rendered = '', frame = 0, destroyed = false, fitMode = false;
  let gesture = null, pinch = null;
  const pointers = new Map();
  const events = new AbortController();
  const listen = (el, type, handler, other={}) => el.addEventListener(type, handler, {...other, signal:events.signal});
  element.classList.add('atlas-plot');
  element.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" tabindex="0" role="group" aria-label="Adams chart" aria-description="Arrow keys select a bidegree. Shift and arrow keys pan. Plus and minus zoom. Home resets the view. Scroll sideways or use Shift and the wheel to move through stems. Pinch or use Control or Command and the wheel to zoom."></svg>';
  const svg = element.firstElementChild;

  const x = n => pane.x + (n-camera.left)*camera.sx;
  const y = s => pane.y + pane.h - (s-camera.bottom)*camera.sy;
  const coordinates = (px, py) => [camera.left+(px-pane.x)/camera.sx, camera.bottom+(pane.y+pane.h-py)/camera.sy];
  const bounds = () => ({left:camera.left, right:camera.left+pane.w/camera.sx, bottom:camera.bottom, top:camera.bottom+pane.h/camera.sy});
  const valid = (n,s) => Number.isInteger(n) && Number.isInteger(s) && n>=0 && n<=maxN && s>=0 && n+s<=maxS;
  const inView = (n,s,b) => n>=b.left && n<=b.right && s>=b.bottom && s<=b.top;
  function constrain() {
    camera.sx = clamp(camera.sx, pane.w/(maxN+1.4), 120);
    camera.sy = clamp(camera.sy, pane.h/(maxS+1.4), 120);
    camera.left = clamp(camera.left, -0.7, maxN+0.7-pane.w/camera.sx);
    camera.bottom = clamp(camera.bottom, -0.7, maxS+0.7-pane.h/camera.sy);
  }
  function size() {
    w = element.clientWidth || 800;
    h = element.clientHeight || 420;
    const left = w<450 ? 35 : 43;
    pane = {x:left,y:13,w:Math.max(8,w-left-13),h:Math.max(8,h-13-41)};
    svg.setAttribute('viewBox','0 0 '+w+' '+h);
  }
  function setInitial() {
    fitMode = false;
    camera.sx = camera.sy = clamp(pane.w/24, 15, 30);
    camera.left = camera.bottom = -0.7;
    constrain();
  }
  function fit() {
    fitMode = true;
    camera.left = camera.bottom = -0.7;
    camera.sx = pane.w/(maxN+1.4);
    camera.sy = pane.h/(maxS+1.4);
    paint();
  }
  function reset() {setInitial();paint();}
  function zoomAt(factor, px, py) {
    if (!Number.isFinite(factor) || factor<=0) return;
    const [n,s] = coordinates(px,py);
    fitMode=false;
    camera.sx=clamp(camera.sx*factor,pane.w/(maxN+1.4),120);
    camera.sy=clamp(camera.sy*factor,pane.h/(maxS+1.4),120);
    camera.left=n-(px-pane.x)/camera.sx;
    camera.bottom=s-(pane.y+pane.h-py)/camera.sy;
    constrain();
    schedule();
  }
  function zoom(factor) {
    const chosen=options.selected;
    if (chosen && inView(...chosen,bounds())) zoomAt(factor,x(chosen[0]),y(chosen[1]));
    else zoomAt(factor,pane.x+pane.w/2,pane.y+pane.h/2);
  }
  function focus(n,s) {
    if (!valid(n,s)) return;
    const b=bounds(), mx=Math.min((b.right-b.left)/4,1.5), my=Math.min((b.top-b.bottom)/4,1.5);
    if (n<b.left+mx || n>b.right-mx) camera.left=n-(b.right-b.left)/2;
    if (s<b.bottom+my || s>b.top-my) camera.bottom=s-(b.top-b.bottom)/2;
    constrain();
    paint();
  }
  function pick(n,s) {
    if (!valid(n,s)) return;
    options.selected=[n,s];
    focus(n,s);
    callbacks.onSelect?.(n,s);
  }
  function point(n,s,d,selected) {
    const px=fixed(x(n)), py=fixed(y(s));
    const unit=Math.min(camera.sx,camera.sy);
    const radius=clamp(unit*.135,1.25,4.2);
    const hit=clamp(unit*.46,2,12);
    const title='Stem '+n+', filtration '+s+', '+(d===null?'undetermined dimension':'dimension '+d);
    let shape;
    if (d===null) shape=unit>=10?'<text class="ap-question" y="4">?</text>':'<circle class="ap-unknown" r="'+radius+'"/>';
    else if (d===0) shape='<circle class="ap-zero" r="'+(radius+1)+'"/>';
    else if (d===1 || unit<12) shape='<circle class="ap-dot" r="'+(d>1?Math.min(radius*1.5,unit*.42):radius)+'"/>';
    else if (d<=4) {
      const spread=Math.min(unit*.45,12)/(d-1), r=Math.min(radius,spread*.46);
      shape=Array.from({length:d},(_,i)=>'<circle class="ap-dot" cx="'+fixed((i-(d-1)/2)*spread)+'" r="'+fixed(r)+'"/>').join('');
    } else shape='<circle class="ap-many" r="8"/><text class="ap-count" y="3.6">'+d+'</text>';
    return '<g role="button" aria-label="'+title+'" aria-pressed="'+selected+'" class="ap-cell'+(selected?' is-picked':'')+'" data-ap-n="'+n+'" data-ap-s="'+s+'" transform="translate('+px+' '+py+')"><title>'+title+'</title><circle class="ap-hit" r="'+hit+'"/>'+
      (selected?'<circle class="ap-ring" r="'+clamp(unit*.37,4,12)+'"/>':'')+shape+'</g>';
  }
  function edgePath(edge, i, b, active) {
    const segment=clipSegment(edge.source,edge.target,b);
    if (!segment) return '';
    const ax=x(segment.a[0]), ay=y(segment.a[1]), bx=x(segment.b[0]), by=y(segment.b[1]);
    const length=Math.hypot(bx-ax,by-ay);
    if (length<.1) return '';
    const trim=Math.min(4.8,length*.18,Math.min(camera.sx,camera.sy)*.21);
    const dx=(bx-ax)/length, dy=(by-ay)/length;
    const padA=segment.start===0?trim:0, padB=segment.end===1?trim:0;
    const path='M'+fixed(ax+dx*padA)+' '+fixed(ay+dy*padA)+'L'+fixed(bx-dx*padB)+' '+fixed(by-dy*padB);
    const title='d'+edge.r+' · ('+edge.source.join(', ')+') to ('+edge.target.join(', ')+')';
    const head=segment.end===1 && length>12?' marker-end="url(#'+uid+'-tip)"':'';
    return '<g class="ap-edge'+(active?' is-active':'')+'" data-ap-edge="'+i+'"><title>'+title+'</title><path class="ap-edge-hit" d="'+path+'"/><path class="ap-arrow" d="'+path+'"'+head+'/></g>';
  }
  function axes(b) {
    const lines=[],ticks=[];
    const add=(vertical,from,to,max,scale)=>{
      const step=tickStep(8/scale), numbered=tickStep((vertical?35:29)/scale);
      const start=Math.ceil(Math.max(0,from)/step)*step;
      for (let i=start; i<=Math.min(max,to); i+=step) {
        const main=i%numbered===0;
        const p=fixed(vertical?x(i):y(i));
        lines.push('<path class="'+(main?'ap-major':'ap-minor')+'" d="'+(vertical?'M'+p+' '+pane.y+'v'+pane.h:'M'+pane.x+' '+p+'h'+pane.w)+'"/>');
        if (main) ticks.push(vertical ? '<text x="'+p+'" y="'+(h-24)+'" text-anchor="middle">'+i+'</text>'
          : '<text x="'+(pane.x-8)+'" y="'+(p+4)+'" text-anchor="end">'+i+'</text>');
      }
    };
    add(true,b.left,b.right,maxN,camera.sx);
    add(false,b.bottom,b.top,maxS,camera.sy);
    return {lines:lines.join(''),ticks:ticks.join('')};
  }
  function paint() {
    if (destroyed) return;
    if (frame) {cancelAnimationFrame(frame);frame=0;}
    const b=bounds(), grid=axes(b), cells=[], links=[], emphasized=[];
    const pickAt=options.selected;
    for (const cell of dataset.cells) {
      const [n,s]=cell;
      if (!inView(n,s,b)) continue;
      const d=chartValue(cell,options.page), selected=near(pickAt,cell);
      if (d!==0 || selected) cells.push(point(n,s,d,selected));
    }
    if (pickAt && valid(...pickAt) && !index.has(cellKey(...pickAt)) && inView(...pickAt,b)) cells.push(point(...pickAt,0,true));
    for (const [i,edge] of options.edges.entries()) {
      const active=sameEdge(edge,options.activeEdge);
      (active?emphasized:links).push(edgePath(edge,i,b,active));
    }
    let band='';
    if (Number.isInteger(options.highlightStem) && options.highlightStem>=b.left-1 && options.highlightStem<=b.right+1) {
      const width=clamp(camera.sx*.75,3,64);
      band='<rect class="ap-stem-band" x="'+fixed(x(options.highlightStem)-width/2)+'" y="'+pane.y+'" width="'+width+'" height="'+pane.h+'"/>';
    }
    // The archive is triangular in (stem, filtration), bounded by n + s = maxT.
    const x0=b.left, x1=b.right, top=pane.y;
    const shade=b.right+b.top>maxS?'<path fill="url(#'+uid+'-outside)" d="M'+pane.x+' '+top+'H'+(pane.x+pane.w)+'V'+fixed(y(maxS-x1+.5))+'L'+pane.x+' '+fixed(y(maxS-x0+.5))+'Z"/>':'';
    svg.innerHTML='<defs><clipPath id="'+uid+'-clip"><rect x="'+pane.x+'" y="'+pane.y+'" width="'+pane.w+'" height="'+pane.h+'"/></clipPath>'+
      '<pattern id="'+uid+'-outside" width="7" height="7" patternUnits="userSpaceOnUse"><path class="ap-hatch" d="M0 7L7 0"/></pattern>'+
      '<marker id="'+uid+'-tip" viewBox="0 0 6 6" markerWidth="5" markerHeight="5" refX="5.7" refY="3" orient="auto" markerUnits="userSpaceOnUse"><path class="ap-tip" d="M0 0L6 3L0 6Z"/></marker></defs>'+
      '<g clip-path="url(#'+uid+'-clip)">'+shade+band+grid.lines+links.join('')+emphasized.join('')+cells.join('')+'</g>'+
      '<path class="ap-border" d="M'+pane.x+' '+pane.y+'v'+pane.h+'h'+pane.w+'"/><g class="ap-ticks">'+grid.ticks+'</g>'+
      '<text class="ap-axis" x="'+(pane.x+pane.w/2)+'" y="'+(h-5)+'" text-anchor="middle">Stem (t − s)</text>'+
      '<text class="ap-axis ap-y-axis" x="11" y="'+(pane.y+pane.h/2)+'" text-anchor="middle" transform="rotate(-90 11 '+(pane.y+pane.h/2)+')">Filtration s</text>';
    const key=[b.left,b.right,b.bottom,b.top].join('/');
    if (key!==rendered) {rendered=key;callbacks.onViewport?.(b);}
  }
  function schedule() {
    if (!frame && !destroyed) frame=requestAnimationFrame(()=>{frame=0;paint();});
  }
  function update(next) {
    Object.assign(options,next);
    paint();
  }
  function local(event) {
    const rect=svg.getBoundingClientRect();
    return {x:event.clientX-rect.left, y:event.clientY-rect.top};
  }
  const touchPair=()=>{
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,dist:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  };
  listen(svg,'pointerdown',event=>{
    if (event.button!==0 || pointers.size>=2) return;
    const p=local(event);
    if (p.x<pane.x || p.x>pane.x+pane.w || p.y<pane.y || p.y>pane.y+pane.h) return;
    svg.focus({preventScroll:true});
    svg.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId,p);
    if (pointers.size===2) {
      const pair=touchPair();
      pinch={...pair,anchor:coordinates(pair.x,pair.y),sx:camera.sx,sy:camera.sy};
      gesture=null;
    } else {
      const cell=event.target.closest('[data-ap-n]');
      const edge=event.target.closest('[data-ap-edge]');
      gesture={...p,left:camera.left,bottom:camera.bottom,cell:cell?[+cell.dataset.apN,+cell.dataset.apS]:null,
        edge:edge?options.edges[+edge.dataset.apEdge]:null,drag:false};
    }
  });
  listen(svg,'pointermove',event=>{
    if (!pointers.has(event.pointerId)) return;
    const p=local(event);
    pointers.set(event.pointerId,p);
    if (pinch && pointers.size===2) {
      const pair=touchPair(), ratio=pair.dist/pinch.dist;
      camera.sx=clamp(pinch.sx*ratio,pane.w/(maxN+1.4),120);
      camera.sy=clamp(pinch.sy*ratio,pane.h/(maxS+1.4),120);
      camera.left=pinch.anchor[0]-(pair.x-pane.x)/camera.sx;
      camera.bottom=pinch.anchor[1]-(pane.y+pane.h-pair.y)/camera.sy;
    } else if (gesture) {
      const dx=p.x-gesture.x, dy=p.y-gesture.y;
      const touch=event.pointerType==='touch';
      if (gesture.scrolling || (!gesture.drag && Math.hypot(dx,dy)<(touch?7:4))) return;
      if (touch && !gesture.drag && Math.abs(dx)<=Math.abs(dy)*1.2) {
        gesture.scrolling=true;
        return;
      }
      gesture.drag=true;
      camera.left=gesture.left-dx/camera.sx;
      // A single horizontal swipe follows stems at the current filtration.
      if (!touch) camera.bottom=gesture.bottom+dy/camera.sy;
    } else return;
    fitMode=false;
    element.classList.add('ap-panning');
    constrain();schedule();
  });
  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    const done=gesture, paired=Boolean(pinch);
    const final=local(event);
    pointers.delete(event.pointerId);
    pinch=null;gesture=null;
    if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    if (pointers.size) {
      const p=pointers.values().next().value;
      gesture={...p,left:camera.left,bottom:camera.bottom,drag:true};
    } else element.classList.remove('ap-panning');
    if (event.type!=='pointerup' || paired || !done || done.drag || done.scrolling || Math.hypot(final.x-done.x,final.y-done.y)>=5) return;
    if (done.cell) pick(...done.cell);
    else if (done.edge) {
      if (callbacks.onEdge) callbacks.onEdge(done.edge); else pick(...done.edge.source);
    } else {
      const [n,s]=coordinates(final.x,final.y).map(Math.round);
      pick(n,s);
    }
  }
  listen(svg,'pointerup',endPointer);
  listen(svg,'pointercancel',endPointer);
  listen(svg,'lostpointercapture',endPointer);
  listen(svg,'click',event=>{
    // Keyboard/assistive technology activation has no pointer sequence.
    if (event.detail!==0) return;
    const cell=event.target.closest('[data-ap-n]');
    if (cell) pick(+cell.dataset.apN,+cell.dataset.apS);
  });
  listen(svg,'wheel',event=>{
    const units=event.deltaMode===1?16:event.deltaMode===2?pane.h:1;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      const p=local(event);
      zoomAt(Math.exp(clamp(-event.deltaY*units*.0018,-.9,.9)),p.x,p.y);
      return;
    }
    if (event.altKey) return;
    const sideways=Math.abs(event.deltaX)>Math.abs(event.deltaY)*1.35;
    if (!sideways && !event.shiftKey) return;
    const delta=sideways?event.deltaX:event.deltaY;
    const distance=delta*(event.deltaMode===2?pane.w:units)/camera.sx;
    const next=clamp(camera.left+distance,-.7,maxN+.7-pane.w/camera.sx);
    if (Math.abs(next-camera.left)<1e-8) return;
    event.preventDefault();
    fitMode=false;
    camera.left=next;
    schedule();
  },{passive:false});
  listen(svg,'keydown',event=>{
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (callbacks.onPage && ['PageUp','PageDown'].includes(event.key)) {
      event.preventDefault();callbacks.onPage(event.key==='PageUp'?1:-1);return;
    }
    const direction={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[event.key];
    if (direction) {
      event.preventDefault();
      if (event.shiftKey) {
        fitMode=false;
        camera.left+=direction[0]*pane.w/camera.sx*.28;
        camera.bottom+=direction[1]*pane.h/camera.sy*.28;
        constrain();paint();
      } else {
        const b=bounds();
        const base=options.selected && valid(...options.selected) && inView(...options.selected,b) ? options.selected :
          [clamp(Math.ceil(b.left),0,maxN),clamp(Math.ceil(b.bottom),0,maxS)];
        const n=clamp(base[0]+direction[0],0,maxN);
        pick(n,clamp(base[1]+direction[1],0,maxS-n));
      }
    } else if (['+','=','-','_','Home'].includes(event.key)) {
      event.preventDefault();
      if (event.key==='Home') reset(); else zoom(event.key==='+'||event.key==='='?1.35:1/1.35);
    }
  });
  size();setInitial();paint();
  const observer=new ResizeObserver(()=>{
    if (w===element.clientWidth && h===element.clientHeight) return;
    const selected=options.selected;
    const wasVisible=selected && inView(...selected,bounds());
    size();
    if (fitMode) fit();
    else {
      constrain();
      if (wasVisible && !inView(...selected,bounds())) focus(...selected);
      else schedule();
    }
  });
  observer.observe(element);
  return {update,focus,zoom,fit,reset,destroy() {
    destroyed=true;
    observer.disconnect();events.abort();
    if (frame) cancelAnimationFrame(frame);
    element.replaceChildren();element.classList.remove('atlas-plot','ap-panning');
  }};
}
