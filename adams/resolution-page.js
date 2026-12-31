import {tex} from './tex.js';

const integer = Number.isSafeInteger;
const clamp = (x, min, max) => Math.max(min, Math.min(max,x));
const key = (n,s) => n+','+s;
const field = p => '\\mathbb F_{'+p+'}';
const latexText = text => String(text).replace(/[\\{}_%$&#^~]/g, ch => ({
  '\\':'\\textbackslash{}', '^':'\\textasciicircum{}', '~':'\\textasciitilde{}',
}[ch] ?? '\\'+ch));

export function resolutionPageModel(run) {
  const {minStem, maxStem, minFiltration, maxFiltration} = run.coverage;
  if (![minStem,maxStem,minFiltration,maxFiltration].every(integer) ||
      minStem>maxStem || minFiltration>maxFiltration || ![2,3].includes(run.prime)) {
    throw new RangeError('Invalid prime or bounds for a resolution page.');
  }
  const dimensions = new Map();
  const products = new Map();
  const inside = (n,s) => integer(n) && integer(s) && n>=minStem && n<=maxStem &&
    s>=minFiltration && s<=maxFiltration;
  for (const {stem,s,dim} of run.cells) {
    const id=key(stem,s);
    if (!inside(stem,s) || !integer(dim) || dim<0 || dimensions.has(id)) throw new Error('Invalid resolution cell.');
    dimensions.set(id,dim);
  }
  function cell(n,s) {
    const dimension=dimensions.get(key(n,s))??null;
    const status=!inside(n,s)?'outside':dimension===null?'unknown':dimension===0?'zero':'nonzero';
    return {n,s,t:n+s,dimension,status};
  }
  for (const entry of run.products??[]) {
    const [n,s]=entry.source, [dn,ds]=entry.shift;
    // The worker only reports products with nonzero entries. In particular,
    // an empty or ragged matrix is not evidence for a zero product.
    const matrix=entry.matrix;
    if(![n,s,dn,ds,n+dn,s+ds].every(integer) || !Array.isArray(matrix) ||
        !matrix.length || !Array.isArray(matrix[0]) || !matrix[0].length) {
      throw new Error('Invalid resolution product matrix.');
    }
    const source=cell(n,s), target=cell(n+dn,s+ds);
    const rows=matrix.length, cols=matrix[0].length;
    if ((source.dimension!==null && source.dimension!==rows) ||
        (target.dimension!==null && target.dimension!==cols) ||
        matrix.some(row=>!Array.isArray(row) || row.length!==cols || row.some(x=>!integer(x)||x<0||x>=run.prime))) {
      throw new Error('Invalid resolution product matrix.');
    }
    const item={name:entry.name,left:entry.left,source,target,matrix};
    for(const k of new Set([key(n,s),key(n+dn,s+ds)])) {
      if(!products.has(k)) products.set(k,[]);
      products.get(k).push(item);
    }
  }
  return {run,cell,inside,productsAt:(n,s)=>products.get(key(n,s))??[]};
}

function classSpace(cell,p) {
  const index='E_{2}^{'+cell.s+','+cell.t+'}';
  return cell.dimension===null?index+'=\\mathord{?}':cell.dimension===0?index+'=0':
    index+'\\cong '+field(p)+(cell.dimension>1?'^{'+cell.dimension+'}':'');
}

function dualBasis({s,t,dimension}) {
  const label=i=>'g_{'+s+','+t+','+i+'}^{\\vee}';
  return dimension===0?'\\varnothing':dimension<=3?
    Array.from({length:dimension},(_,i)=>label(i+1)).join(',\\;'):
    '\\bigl\\{'+label('i')+'\\mid 1\\le i\\le '+dimension+'\\bigr\\}';
}

function homAlgebra(cell,p) {
  const {s,t}=cell;
  return 'C^{'+s+','+t+'}=\\operatorname{Hom}_{\\mathcal A_{'+p+'}}'+
    '(P_{'+s+'},\\Sigma^{'+t+'}'+field(p)+')';
}

const productSymbol = name => /^[A-Za-z]+(?:_\d+)?(?:\^\d+)?$/.test(name)?
  name.replace(/([_^])(\d+)/g,'$1{$2}'): '\\texttt{'+latexText(name)+'}';

function productLatex(p) {
  const {source:a,target:b,matrix}=p;
  const map=(p.left?productSymbol(p.name)+'\\cdot(-)':'(-)\\cdot '+productSymbol(p.name))+
    '\\colon E_2^{'+a.s+','+a.t+'}\\longrightarrow E_2^{'+b.s+','+b.t+'}';
  const array='\\begin{pmatrix}'+matrix.map(row=>row.join('&')).join('\\\\')+'\\end{pmatrix}';
  return {map,array};
}

function eachCell(model, visit) {
  const b=model.run.coverage;
  for (let s=b.minFiltration;s<=b.maxFiltration;s++) {
    for (let n=b.minStem;n<=b.maxStem;n++) visit(model.cell(n,s));
  }
}

function picture(model) {
  const b=model.run.coverage;
  const w=b.maxStem-b.minStem+5, h=b.maxFiltration-b.minFiltration+5;
  const out=['\\setlength{\\unitlength}{4mm}','\\resizebox{\\linewidth}{!}{%',
    '\\begin{picture}('+w+','+h+')(-3,-3)',
    '\\put(-0.5,-0.5){\\line(1,0){'+(w-4)+'}}','\\put(-0.5,-0.5){\\line(0,1){'+(h-4)+'}}'];
  function label(x,y,value) {
    return '\\put('+x+','+y+'){\\makebox(0,0){\\scriptsize $'+value+'$}}';
  }
  for(let n=b.minStem;n<=b.maxStem;n++) if(n===b.minStem||n===b.maxStem||n%5===0)
    out.push(label(n-b.minStem,-1,n));
  for(let s=b.minFiltration;s<=b.maxFiltration;s++) if(s===b.minFiltration||s===b.maxFiltration||s%5===0)
    out.push(label(-1.5,s-b.minFiltration,s));
  out.push(label((w-5)/2,-2.45,'t-s'),label(-2.65,(h-5)/2,'s'));
  eachCell(model,cell=>{
    if(cell.dimension===0) return;
    const x=cell.n-b.minStem, y=cell.s-b.minFiltration;
    out.push(cell.dimension===1?'\\put('+x+','+y+'){\\circle*{0.32}}':label(x,y,cell.dimension??'?'));
  });
  out.push('\\end{picture}%','}');
  return out.join('\n');
}

// A standalone, dependency-light LaTeX document suitable for pdflatex.
export function resolutionPageLatex(run, position) {
  const model=resolutionPageModel(run);
  return latexDocument(model,position);
}

function latexDocument(model,position) {
  const {run}=model, {prime:p,coverage:b}=run;
  const lines=['\\documentclass{article}','\\usepackage{amsmath,amssymb,graphicx}',
    '\\begin{document}','\\section*{Adams $E_2$ page}',
    'Module \\texttt{'+latexText(run.module)+'}, prime $'+p+'$, '+latexText(run.algebra)+' basis.',
    '\\[E_2^{s,t}=\\operatorname{Ext}_{\\mathcal A_{'+p+'}}^{s,t}(M,'+field(p)+')\\]',
    'The module $M$ is the selected Steenrod module.'];
  if(position) {
    const cell=model.cell(position.n,position.s);
    if(!model.inside(cell.n,cell.s)) throw new RangeError('Selected cell is outside the resolution window.');
    lines.push('\\[(t-s,s)=('+cell.n+','+cell.s+'),\\qquad '+classSpace(cell,p)+'\\]');
    if(cell.dimension===null) lines.push('There is no dimension record at this bidegree.');
    else {
      lines.push('\\['+homAlgebra(cell,p)+'\\]',
        '\\[\\partial P_j\\subseteq\\mathcal A_{'+p+'}^{+}P_{j-1},\\qquad \\delta=0,\\qquad H^{'+cell.s+','+cell.t+'}(C)=C^{'+cell.s+','+cell.t+'}\\]',
        'Dual generator basis (locally indexed):','\\['+dualBasis(cell)+'\\]');
    }
    for(const product of model.productsAt(cell.n,cell.s)) {
      const {map,array}=productLatex(product);
      const cols=product.matrix[0].length;
      lines.push('\\['+map+'\\]','\\setcounter{MaxMatrixCols}{'+Math.max(cols,10)+'}',
        cols>8?'\\noindent\\resizebox{\\linewidth}{!}{$'+array+'$}':'\\['+array+'\\]');
    }
    if(model.productsAt(cell.n,cell.s).length) lines.push('Matrices use source rows and target columns.');
  } else {
    lines.push('\\['+b.minStem+'\\le t-s\\le '+b.maxStem+',\\qquad '+b.minFiltration+'\\le s\\le '+b.maxFiltration+'\\]',
      picture(model),'\\par A dot denotes dimension one. Numerals give larger dimensions. A blank is a recorded zero and a question mark is missing data.');
  }
  if(run.sourceCommit) lines.push('\\par Resolution source revision \\texttt{'+latexText(run.sourceCommit)+'}.');
  if(run.deploymentCommit) lines.push('\\par Worker revision \\texttt{'+latexText(run.deploymentCommit)+'}.');
  lines.push('\\end{document}','');
  return lines.join('\n');
}

function geometry(b) {
  const dx=24, dy=20, left=33, top=14;
  const x=n=>left+(n-b.minStem)*dx, y=s=>top+(b.maxFiltration-s)*dy;
  return {dx,dy,left,top,x,y,width:x(b.maxStem)+17,height:y(b.minFiltration)+27};
}

function plot(model,g) {
  const b=model.run.coverage;
  const grid=[], marks=[], ticks=[];
  const left=g.x(b.minStem), right=g.x(b.maxStem), top=g.y(b.maxFiltration), bottom=g.y(b.minFiltration);
  for(let n=b.minStem;n<=b.maxStem;n++) {
    const x=g.x(n);
    grid.push('M'+x+' '+top+'V'+bottom);
    if(n===b.minStem || n===b.maxStem || n%2===0)
      ticks.push('<text x="'+x+'" y="'+(bottom+20)+'">'+n+'</text>');
  }
  for(let s=b.minFiltration;s<=b.maxFiltration;s++) {
    const y=g.y(s);
    grid.push('M'+left+' '+y+'H'+right);
    if(s===b.minFiltration || s===b.maxFiltration || s%2===0)
      ticks.push('<text x="'+(left-18)+'" y="'+(y+4)+'">'+s+'</text>');
  }
  eachCell(model,cell=>{
    if(cell.dimension===0) return;
    const x=g.x(cell.n), y=g.y(cell.s);
    marks.push('<g data-rp-n="'+cell.n+'" data-rp-s="'+cell.s+'" data-rp-dim="'+(cell.dimension??'?')+'">');
    if(cell.dimension===1) marks.push('<circle cx="'+x+'" cy="'+y+'" r="3.5"/>');
    else if(cell.dimension===2) marks.push('<circle cx="'+(x-3)+'" cy="'+(y+2)+'" r="2.7"/><circle cx="'+(x+3)+'" cy="'+(y-2)+'" r="2.7"/>');
    else marks.push('<text class="rp-rank" x="'+x+'" y="'+(y+4)+'">'+(cell.dimension??'?')+'</text>');
    marks.push('</g>');
  });
  return '<path class="rp-grid" d="'+grid.join(' ')+'"/><g class="rp-tick">'+ticks.join('')+'</g>'+
    '<g class="rp-marks">'+marks.join('')+'</g><rect class="rp-cursor" width="18" height="16" rx="4" aria-hidden="true"/>';
}

function mountProducts(detail,products,p) {
  if(!products.length) return;
  const group=document.createElement('details');
  group.className='rp-products';
  group.innerHTML='<summary>Product matrices ('+products.length+')</summary>'+
    '<label>Map <select data-rp-product></select></label><div data-rp-matrix></div>';
  const picker=group.querySelector('select'), output=group.querySelector('[data-rp-matrix]');
  for(const [i,product] of products.entries()) {
    const {source:a,target:b}=product;
    picker.add(new Option(product.name+' · '+(product.left?'left':'right')+
      ' · ('+a.n+', '+a.s+') → ('+b.n+', '+b.s+')',String(i)));
  }
  function draw() {
    const product=products[Number(picker.value)];
    const {map,array}=productLatex(product);
    const rows=product.matrix.length, cols=product.matrix[0].length;
    const matrix=cols<=8?tex(array):'<table aria-label="Product matrix over F '+p+'"><tbody>'+
      product.matrix.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
    output.innerHTML='<p>'+tex(map)+'</p><div class="rp-matrix">'+matrix+'</div>'+
      '<p>'+tex(rows+'\\times '+cols)+' over '+tex(field(p))+'. Rows index source generators. Columns index target generators.</p>';
  }
  group.ontoggle=()=>{if(group.open&&!output.firstChild) draw();};
  picker.onchange=draw;
  detail.append(group);
}

export function mountResolutionPage(container,run,{n,s,onSelect}={}) {
  const model=resolutionPageModel(run), b=run.coverage, g=geometry(b);
  const element=document.createElement('section');
  element.className='resolution-page';
  element.style.setProperty('--rp-width',g.width+'px');
  element.style.setProperty('--rp-min-width',Math.ceil(g.width*.76)+'px');
  element.innerHTML='<div class="rp-heading"><strong>Computed '+tex('E_2')+' page</strong><span data-rp-module></span></div>'+
    '<div class="rp-workbench'+(g.width<480?' rp-compact':'')+'"><div class="rp-figure">'+
    '<div class="rp-axes"><span>Filtration '+tex('s')+'</span><span>Stem '+tex('t-s')+'</span></div>'+
    '<div class="rp-scroll" tabindex="0" role="group" aria-label="Adams E2 chart. Use the arrow keys to select a bidegree.">'+
    '<svg aria-hidden="true" viewBox="0 0 '+g.width+' '+g.height+'" width="'+g.width+'" height="'+g.height+'">'+plot(model,g)+'</svg></div>'+
    '<p class="rp-legend">One dot per class · Numerals give rank · Blank means zero'+(run.cells.length<(b.maxStem-b.minStem+1)*(b.maxFiltration-b.minFiltration+1)?' · ? means missing':'')+'</p>'+
    '</div><div class="rp-detail" aria-live="polite" aria-atomic="true"></div></div>';
  element.querySelector('[data-rp-module]').textContent=run.module+' · Prime '+run.prime;
  container.replaceChildren(element);
  const viewport=element.querySelector('.rp-scroll'), svg=viewport.querySelector('svg');
  const cursor=svg.querySelector('.rp-cursor'), detail=element.querySelector('.rp-detail');
  const events=new AbortController();
  const first=run.cells.find(c=>c.dim>0 && (n==null || c.stem===n))??run.cells[0];
  let selected, disposed=false;

  function select(n,s,notify=true,reveal=true) {
    if(disposed || !model.inside(n,s)) return false;
    if(selected?.n===n && selected.s===s) return true;
    selected=model.cell(n,s);
    element.dataset.n=n;element.dataset.s=s;element.dataset.status=selected.status;
    const centerX=g.x(n), centerY=g.y(s);
    cursor.setAttribute('x',centerX-9);
    cursor.setAttribute('y',centerY-8);
    if(reveal) {
      const bounds=viewport.getBoundingClientRect(), marker=cursor.getBoundingClientRect(), pad=4;
      if(marker.left<bounds.left+pad) viewport.scrollLeft+=marker.left-bounds.left-pad;
      else if(marker.right>bounds.left+viewport.clientWidth-pad) viewport.scrollLeft+=marker.right-bounds.left-viewport.clientWidth+pad;
      if(marker.top<bounds.top+pad) viewport.scrollTop+=marker.top-bounds.top-pad;
      else if(marker.bottom>bounds.top+viewport.clientHeight-pad) viewport.scrollTop+=marker.bottom-bounds.top-viewport.clientHeight+pad;
    }
    const location=tex('(t-s,s)=('+n+','+s+')');
    const group=tex(classSpace(selected,run.prime));
    detail.innerHTML='<div class="rp-value"><div class="rp-location">Selected term '+location+'</div><div class="rp-group">'+group+'</div></div>'+
      (selected.dimension===null?'<p>No dimension record at this bidegree.</p>':
        '<p>Dual generator basis '+tex(dualBasis(selected))+'</p>'+
        '<div class="rp-hom">'+tex(homAlgebra(selected,run.prime))+'</div><details><summary>Minimal Hom complex</summary>'+
        '<p>'+tex('\\partial P_j\\subseteq\\mathcal A_{'+run.prime+'}^{+}P_{j-1}')+
        '. The augmentation ideal acts trivially on '+tex(field(run.prime))+', so '+tex('\\delta=0')+
        '. Each basis vector is dual to a degree-'+selected.t+' free generator in '+tex('P_{'+s+'}')+
        ', indexed within this bidegree.</p></details>');
    mountProducts(detail,model.productsAt(n,s),run.prime);
    if(notify) onSelect?.({...selected});
    return true;
  }
  viewport.addEventListener('keydown',event=>{
    const {n,s}=selected;
    const next={ArrowLeft:[n-1,s],ArrowRight:[n+1,s],ArrowUp:[n,s+1],ArrowDown:[n,s-1],
      Home:[b.minStem,event.ctrlKey?b.minFiltration:s],End:[b.maxStem,event.ctrlKey?b.maxFiltration:s]}[event.key];
    if(!next) return;
    event.preventDefault();
    select(...next);
  },{signal:events.signal});
  svg.addEventListener('click',event=>{
    const transform=svg.getScreenCTM();
    if(!transform) return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
    const n=b.minStem+Math.round((p.x-g.left)/g.dx), s=b.maxFiltration-Math.round((p.y-g.top)/g.dy);
    if(select(n,s)) viewport.focus({preventScroll:true});
  },{signal:events.signal});
  const startN=integer(n)?n:first?.stem??b.minStem, startS=integer(s)?s:first?.s??b.minFiltration;
  select(clamp(startN,b.minStem,b.maxStem),clamp(startS,b.minFiltration,b.maxFiltration),false);
  return {select:(n,s)=>select(n,s), getSelection:()=>({...selected}),
    toLatex:(scope='page')=>{
      if(scope==='page') return latexDocument(model);
      if(scope==='selection'||scope==='selected') return latexDocument(model,selected);
      throw new RangeError('Choose page or selection for the LaTeX export.');
    },
    dispose(){disposed=true;events.abort();element.remove();}};
}
