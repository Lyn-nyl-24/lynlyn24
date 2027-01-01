// Seed by BFS branch, then spread over the full viewport. A collision pass
// uses local buckets (one cell per target separation), never an n² matrix.
// The centre stays fixed and the camera controls keep their own clear space.
function spread(points, width, height) {
  const rx = Math.max(30,width/2-24), ry = Math.max(35,height/2-27);
  const step = Math.min(96,Math.sqrt(4*rx*ry/points.length)*.8);
  const stride = Math.ceil(rx*2/step)+4;
  const cells = new Int32Array(stride*(Math.ceil(2*ry/step)+4));
  const next = new Int32Array(points.length);
  const cellAt = p => (Math.floor((p.y+ry)/step)+1)*stride + Math.floor((p.x+rx)/step)+1;
  function bound(p) {
    p.x = Math.min(rx,Math.max(-rx,p.x));
    p.y = Math.min(ry,Math.max(-ry,p.y));
    if (p.x > rx-38 && p.y > ry-115) {
      if (p.x-rx+38 < p.y-ry+115) p.x = rx-38;
      else p.y = ry-115;
    }
  }
  // First preserve the angular ordering by pushing pairs apart together.
  for (let pass = 0; pass < 24; pass++) {
    cells.fill(-1);
    let touched = false;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      bound(a);
      const index = cellAt(a);
      for (let row=index-stride; row<=index+stride; row+=stride) {
        for (let col=row-1; col<=row+1; col++) {
          for (let j=cells[col]; j!==-1; j=next[j]) {
            const b = points[j], dx = a.x-b.x, dy = a.y-b.y;
            const min = j ? step : Math.max(30,step);
            const d2 = dx*dx+dy*dy;
            if (d2 >= min*min || !d2) continue;
            const move = (min/Math.sqrt(d2)-1)*(j ? .49 : 1);
            a.x += dx*move;
            a.y += dy*move;
            if (j) { b.x -= dx*move; b.y -= dy*move; }
            touched = true;
          }
        }
      }
      next[i] = cells[index];
      cells[index] = i;
    }
    if (!touched) break;
  }
  // Resolve remaining collisions near crowded boundaries in BFS order.
  // A golden-angle spiral searches for the nearest free patch without
  // snapping a whole branch to the same radial ring.
  cells.fill(-1);
  const gap = step*.74;
  function free(p) {
    if (p.x*p.x+p.y*p.y < 26**2) return false;
    const index = cellAt(p);
    for (let row=index-stride; row<=index+stride; row+=stride) {
      for (let col=row-1; col<=row+1; col++) {
        for (let j=cells[col]; j!==-1; j=next[j]) {
          const q = points[j];
          if ((q.x-p.x)**2+(q.y-p.y)**2 < gap*gap) return false;
        }
      }
    }
    return true;
  }
  for (let i=1; i<points.length; i++) {
    const p = points[i];
    bound(p);
    const {x,y} = p;
    for (let t=1; !free(p) && t<=768; t++) {
      const r = gap*Math.sqrt(t)*.62;
      p.x = t < 480 ? x+r*Math.cos(t*2.39996) : rx*(2*((i*.38+t*.75487766)%1)-1);
      p.y = t < 480 ? y+r*Math.sin(t*2.39996) : ry*(2*((i*.73+t*.56984029)%1)-1);
      bound(p);
    }
    const index = cellAt(p);
    next[i] = cells[index];
    cells[index] = i;
  }
}

export function localPositions({nodes,distance,parent}, width, height) {
  const children = new Map(), weights = new Map(), positions = new Map();
  const root = nodes[0];
  positions.set(root,{x:0,y:0});
  if (nodes.length === 1) return positions;
  for (const node of nodes.slice(1)) {
    const p = parent.get(node);
    if (!children.has(p)) children.set(p,[]);
    children.get(p).push(node);
  }
  for (let i = nodes.length - 1; i > 0; i--) {
    const n = nodes[i], p = parent.get(n);
    weights.set(p,(weights.get(p) ?? 0) + (weights.get(n) ?? 1) ** .9);
  }
  const depth = distance.get(nodes.at(-1));
  const rx = Math.max(50,width/2 - 42), ry = Math.max(48,height/2 - 47);
  function place(p,start,span) {
    const group = children.get(p);
    if (!group) return;
    const level = distance.get(p) + 1;
    for (let i = 0; i < group.length; i++) {
      const node = group[i];
      const sector = span * (weights.get(node) ?? 1) ** .9 / weights.get(p);
      const a = start + sector/2;
      const jitter = group.length > 5 || nodes.length > 20 ?
        (1 - Math.sqrt((node.id*.61803398875)%1))*.88 : 0;
      const r = (level-jitter)/depth * (depth === 1 && group.length < 6 ? .8 : 1);
      positions.set(node,{x:rx*r*Math.cos(a),y:ry*r*Math.sin(a)});
      place(node,start,sector);
      start += sector;
    }
  }
  place(root,children.get(root).length === 1 ? -Math.PI + .35 : -.26,2*Math.PI);
  spread(nodes.map(node => positions.get(node)),width,height);
  return positions;
}

export function createMap(panel, pick) {
  const canvas = panel.querySelector('canvas'), ctx = canvas.getContext('2d');
  const tip = panel.querySelector('[data-hover]');
  // Reuse the dense background on pointer moves, even when the entire corpus
  // is visible. Only the hovered star is repainted over the cached image.
  const base = document.createElement('canvas'), pen = base.getContext('2d');
  let w, h, dpr, view, pending = false, dirty = true, hovered;
  let zoom = 1, panX = 0, panY = 0;
  const pointers = new Map();
  let movement = 0;
  let colors, coords, labels, chapters, crowded;
  const TAU = 2 * Math.PI;
  const names = ['root','in','out','both','other','edge','ink','paper'];
  function color(node) {
    if (node === view.root) return colors.root;
    if (view.roles.has(node)) return colors[view.roles.get(node)];
    return view.global && (node.in.length || node.out.length) && chapters.get(node.chapter)?.color || colors.other;
  }
  const visible = p => p.x >= -10 && p.x <= w+10 && p.y >= -10 && p.y <= h+10;
  function request(rebuild = true) {
    dirty ||= rebuild;
    if (!pending) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }
  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    w = box.width;
    h = box.height;
    dpr = Math.min(2,window.devicePixelRatio || 1);
    canvas.width = base.width = Math.round(w*dpr);
    canvas.height = base.height = Math.round(h*dpr);
    pen.setTransform(dpr,0,0,dpr,0,0);
    if (view) project();
  }
  function project() {
    const layout = view.global ? null : localPositions(view,w,h);
    const scaleX = Math.max(1,w-75)/10000, scaleY = Math.max(1,h-46)/10000;
    coords = new Map();
    chapters = new Map();
    for (const n of view.nodes) {
      const p = layout ? layout.get(n) : {x:n.x*scaleX,y:n.y*scaleY};
      coords.set(n,{u:p.x,v:p.y});
      if (view.global && (n.in.length || n.out.length)) {
        if (!chapters.has(n.chapter)) chapters.set(n.chapter,{x:0,y:0,count:0,title:n.title});
        const group = chapters.get(n.chapter);
        group.x += p.x;
        group.y += p.y;
        group.count++;
      }
    }
    for (const g of chapters.values()) {
      g.x /= g.count;
      g.y /= g.count;
    }
    request();
  }
  function center(group,scale) {
    if (!group) return fit();
    zoom = scale;
    panX = -zoom*group.x;
    panY = -zoom*group.y;
    hover();
    request();
  }

  // Chapter names yield to individual tag labels as the reader zooms in.
  function chapterLabels() {
    if (zoom > 3) return;
    pen.save();
    pen.font = '12px Arial, sans-serif';
    pen.textBaseline = 'middle';
    pen.textAlign = 'center';
    const boxes = [];
    const focus = coords.get(view.root);
    if (focus) boxes.push({x:focus.x,y:focus.y+6,r:39});
    for (const g of [...chapters.values()].sort((a,b) => b.count-a.count)) {
      const x = w/2+panX+zoom*g.x, y = h/2+panY+zoom*g.y;
      const r = pen.measureText(g.title).width/2+6;
      if (y<18 || y>h-18 || x<r+5 || x>w-r-5 || (x>w-r-60 && y>h-150) ||
          boxes.some(q => Math.abs(x-q.x)<r+q.r+15 && Math.abs(y-q.y)<44)) continue;
      boxes.push({x,y,r});
      pen.fillStyle = colors.paper;
      pen.globalAlpha = .91;
      pen.fillRect(x-r,y-9,r*2,18);
      pen.globalAlpha = 1;
      pen.fillStyle = colors.ink;
      pen.fillText(g.title,x,y);
      if (boxes.length >= Math.max(4,Math.round(w*h/34000))) break;
    }
    pen.restore();
  }
  function point(node, p, c) {
    c.beginPath();
    c.arc(p.x,p.y,p.r,0,TAU);
    c.fillStyle = color(node);
    c.fill();
  }
  function edgeLine(c,a,b,arrow) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const length = Math.sqrt(dx*dx + dy*dy);
    if (!length) return;
    if (!arrow || length < a.r + b.r + 12) {
      c.moveTo(a.x,a.y);
      c.lineTo(b.x,b.y);
      return;
    }
    const x = dx/length, y = dy/length;
    const tx = b.x - (b.r+2)*x, ty = b.y - (b.r+2)*y;
    c.moveTo(a.x+x*a.r,a.y+y*a.r);
    c.lineTo(tx,ty);
    c.moveTo(tx-5*x-2.6*y,ty-5*y+2.6*x);
    c.lineTo(tx,ty);
    c.lineTo(tx-5*x+2.6*y,ty-5*y-2.6*x);
  }
  function star(c,node) {
    const p = coords.get(node);
    if (!p) return;
    for (const key of ['out','in']) {
      c.beginPath();
      c.strokeStyle = colors[key];
      c.globalAlpha = node[key].length > 50 ? .33 : 1;
      c.lineWidth = node[key].length > 50 ? .72 : 1.45;
      for (const edge of node[key]) {
        if (!view.included.has(edge)) continue;
        edgeLine(c,coords.get(edge.from),coords.get(edge.to),node[key].length < 50);
      }
      c.stroke();
    }
    c.globalAlpha = 1;
    for (const edge of [...node.in,...node.out]) {
      if (!view.included.has(edge)) continue;
      const other = edge.from === node ? edge.to : edge.from;
      const q = coords.get(other);
      if (visible(q)) point(other,q,c);
    }
    point(node,p,c);
    c.beginPath();
    c.arc(p.x,p.y,p.r+3,0,TAU);
    c.strokeStyle = color(node);
    c.lineWidth = 1.5;
    c.stroke();
  }
  function label(node) {
    const p = coords.get(node);
    if (!visible(p)) return;
    const root = node === view.root;
    const x = Math.max(23,Math.min(w-23,p.x));
    const y = [p.y+p.r+14,p.y-p.r-14].find(v => v >= 8 && v <= h-8 &&
      (root || !(x>w-65 && v>h-140) &&
        !labels.some(q => Math.abs(q.x-x)<40 && Math.abs(q.y-v)<17) &&
        !crowded.some(q => Math.abs(q.x-x)<19+q.r && Math.abs(q.y-v)<7+q.r)));
    if (y === undefined) return;
    labels.push({x,y});
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.font = (root ? 'bold 14' : 'bold 12') + 'px Consolas, monospace';
    pen.strokeStyle = colors.paper;
    pen.lineWidth = 5;
    pen.lineJoin = 'round';
    pen.strokeText(node.tag,x,y);
    pen.fillStyle = root ? colors.root : colors.ink;
    pen.fillText(node.tag,x,y);
  }
  function background() {
    const style = getComputedStyle(canvas);
    colors = Object.fromEntries(names.map(k => [k,style.getPropertyValue('--sg-'+k).trim()]));
    const lightness = document.documentElement.dataset.theme === 'dark' ? '69%' : '42%';
    let hue = 38;
    for (const group of chapters.values()) {
      group.color = 'hsl(' + hue + ' 27% ' + lightness + ')';
      hue = (hue+137.5)%360;
    }
    pen.clearRect(0,0,w,h);
    const area = w*h;
    const size = Math.min(1,Math.sqrt(area / (view.nodes.length * 1200)) * zoom);
    crowded = [];
    for (const [n,p] of coords) {
      p.x = w/2 + panX + zoom*p.u;
      p.y = h/2 + panY + zoom*p.v;
      const cap = Math.sqrt(Math.max(1,(w-48)*(h-54))/view.nodes.length)*.25*zoom;
      p.r = n === view.root ? (view.global ? 6 : 9) :
        Math.min(Math.max(.55,cap),Math.max(view.global ? .56 : .82,size*3.4) + Math.log2(1+n.in.length)*(.1+size*.58));
      if (view.global && view.roles.has(n)) p.r = Math.max(2.8,p.r);
      if (size > .38 && visible(p)) crowded.push(p);
    }
    pen.beginPath();
    pen.strokeStyle = colors.edge;
    pen.lineWidth = view.global ? .35 : (view.edges.length > 800 ? .5 : 1);
    const sparse = view.lines === 'auto' && view.edges.length > 250;
    for (const edge of view.lines === 'focus' ? [] : view.edges) {
      const a = coords.get(edge.from), b = coords.get(edge.to);
      if (sparse && (!visible(a) || !visible(b) || (size < .75 && Math.hypot(a.x-b.x,a.y-b.y)>60))) continue;
      if ((a.x < 0 && b.x < 0) || (a.y < 0 && b.y < 0) ||
          (a.x > w && b.x > w) || (a.y > h && b.y > h)) continue;
      edgeLine(pen,a,b,view.edges.length < 300 || size === 1);
    }
    pen.globalAlpha = view.global ? .14 : (view.edges.length > 250 ? .27 : .68);
    pen.stroke();
    pen.globalAlpha = 1;
    for (const [n,p] of coords) {
      if (visible(p)) point(n,p,pen);
    }
    labels = [];
    if (view.global) chapterLabels();
    if (view.root) {
      star(pen,view.root);
      label(view.root);
    }
    if (size > .38 && (!view.global || zoom > 3)) {
      for (const n of view.nodes) {
        if (n !== view.root && (size > .7 || view.roles.has(n) || n.in.length > 8)) label(n);
        if (labels.length > 150) break;
      }
    }
  }
  function draw() {
    pending = false;
    if (!view || !coords || !w) return;
    if (dirty) background();
    dirty = false;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(base,0,0);
    if (hovered && coords.has(hovered)) {
      ctx.save();
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.fillStyle = colors.paper;
      ctx.globalAlpha = .63;
      ctx.fillRect(0,0,w,h);
      ctx.globalAlpha = 1;
      star(ctx,hovered);
      ctx.restore();
    }
  }

  function hover(node) {
    if (hovered === node) return;
    hovered = node;
    tip.hidden = !node;
    if (node) tip.textContent = node.tag + ' · ' + node.kind + ' · ' + node.name + ' · ' + node.title;
    canvas.classList.toggle('sg-hit',Boolean(node));
    request(false);
  }
  function hit({x,y},touch = false) {
    if (!coords) return;
    let best, min = Infinity;
    for (const [node,p] of coords) {
      const d = (p.x-x)**2+(p.y-y)**2;
      if (d < min && d < Math.max(touch ? 18 : 8,p.r+3)**2) {
        min = d;
        best = node;
      }
    }
    return best;
  }
  function fit() {
    zoom = 1;
    panX = panY = 0;
    hover();
    request();
  }
  function scaleBy(factor,x = w/2,y = h/2) {
    const next = Math.max(.5,Math.min(128,zoom*factor));
    panX += (x-w/2-panX)*(1-next/zoom);
    panY += (y-h/2-panY)*(1-next/zoom);
    zoom = next;
    hover();
    request();
  }
  function offset(e) {
    const rect = canvas.getBoundingClientRect();
    return {x:e.clientX-rect.left,y:e.clientY-rect.top};
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    movement = pointers.size ? Infinity : 0;
    pointers.set(e.pointerId,offset(e));
  });
  canvas.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId), next = offset(e);
    if (!prev) {
      if (e.pointerType !== 'touch') hover(hit(next));
      return;
    }
    hover();
    const dx = next.x-prev.x, dy = next.y-prev.y;
    movement += Math.hypot(dx,dy);
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(p => p !== prev);
      const length = p => Math.max(1,Math.hypot(p.x-other.x,p.y-other.y));
      scaleBy(length(next)/length(prev),other.x,other.y);
    } else if (movement > 4) {
      panX += dx;
      panY += dy;
      request();
    }
    pointers.set(e.pointerId,next);
  });
  canvas.addEventListener('pointerup',e => {
    if (!pointers.delete(e.pointerId) || movement > 4) return;
    const node = hit(offset(e),e.pointerType === 'touch');
    if (node) pick(node);
  });
  canvas.addEventListener('lostpointercapture',e => pointers.delete(e.pointerId));
  canvas.addEventListener('pointerleave',() => hover());
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const {x,y} = offset(e);
    scaleBy(Math.exp(-Math.sign(e.deltaY)*.18),x,y);
  },{passive:false});
  canvas.addEventListener('keydown',e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const step = e.shiftKey ? 125 : 40;
    switch (e.key) {
      case 'ArrowLeft': panX += step; break;
      case 'ArrowRight': panX -= step; break;
      case 'ArrowUp': panY += step; break;
      case 'ArrowDown': panY -= step; break;
      case '0': fit(); break;
      case '+': case '=': scaleBy(1.5); break;
      case '-': scaleBy(1/1.5); break;
      default: return;
    }
    hover();
    request();
    e.preventDefault();
  });
  for (const button of panel.querySelectorAll('[data-zoom]')) {
    const action = button.dataset.zoom;
    button.addEventListener('click',() => action === 'fit' ? fit() : scaleBy(action === 'in' ? 1.5 : 1/1.5));
  }
  new ResizeObserver(resize).observe(canvas);
  new MutationObserver(() => request()).observe(document.documentElement,{attributeFilter:['data-theme']});
  return {
    show(next) {
      // A hidden map has zero bounds. Never reuse the last tag's coordinates
      // until ResizeObserver supplies a screen for the new set of nodes.
      coords = null;
      view = {...next,included:new Set(next.edges)};
      canvas.setAttribute('aria-label',(view.global ? 'Global' : 'Local') + ' graph' +
        (view.root ? ' for tag ' + view.root.tag : '') + ', ' + view.nodes.length + ' nodes, ' + view.edges.length + ' references');
      fit();
      resize();
    },
    hover,
    chapter:key => center(chapters?.get(key),6),
    lines:value => { view.lines = value; request(); },
  };
}
