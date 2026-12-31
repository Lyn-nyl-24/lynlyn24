// Local data from SpectralSequences/sseq. See NOTICE.txt and ../upstream/LICENSE-MIT.txt.
const upstream='https://github.com/SpectralSequences/sseq/blob/abac919264bd5e55aaefe1345636570cc28147ab/';
const viewer=upstream+'web_ext/sseq_gui/yoneda-viewer/';
const names=new Map([
  ['c0','c₀'],['c02','c₀ (2)'],['c03','c₀ (3)'],['c0_small','c₀ (4)'],
  ['d0','d₀'],['d02','d₀ (2)'],['e0','e₀'],['f0','f₀'],['f0_small','f₀ (2)'],
  ['f1','f₁'],['f1_small','f₁ (2)'],['D1','D₁'],['Ph1','Ph₁'],['Ph12','Ph₁ (2)'],
  ['Ph13','Ph₁ (3)'],['P2h1','P²h₁'],['P2h12','P²h₁ (2)'],['P3h1','P³h₁'],
  ['P3h12','P³h₁ (2)'],['v1','v₁ (supplement)'],
]);
const link=id=>'?yoneda='+id;
const square=k=>'Sq<sup>'+k+'</sup>';
const label=dot=>'M'+dot.column+' · degree '+dot.degree+' · basis '+dot.index;

export function yonedaMenu() {
  return '<section data-yoneda-menu><h2>Yoneda representatives</h2>'+
    '<p>Explore the modules and Steenrod squares of 19 examples. Numbers in parentheses distinguish representatives. The final file is supplementary.</p><div>'+
    [...names].map(([id,name])=>'<a href="'+link(id)+'">'+name+'</a>').join('')+'</div></section>';
}

// Keep each output vector intact. A sum of basis elements is one operation
// with several visible arcs, even where those arcs share a source and target degree.
export function yonedaModel(data) {
  const check=ok=>{if(!ok)throw Error('Invalid Yoneda record.');};
  check(Array.isArray(data)&&data.length>=3);
  const nodes=[],actions=[],squares=new Set();
  const columns=data.map(({p,algebra,min_degree,graded_dimension:dims,actions},column)=>{
    check(p===2&&algebra==='adem'&&min_degree===0&&Array.isArray(actions));
    check(Array.isArray(dims)&&dims.length<=128&&dims.every(n=>Number.isInteger(n)&&n>=0&&n<=32));
    const rows=dims.map((n,degree)=>Array.from({length:n},(_,index)=>{
      const dot={id:nodes.length,column,degree,index,incoming:[],outgoing:[]};
      nodes.push(dot);
      return dot;
    }));
    const used=rows.filter(row=>row.length);
    check(used.length>0);
    return {column,rows,size:dims.reduce((a,b)=>a+b,0),min:used[0][0].degree,max:used.at(-1)[0].degree};
  });
  for(const {column,rows} of columns){
    for(const {input_deg:d,input_idx:i,op,output} of data[column].actions){
      check(Number.isInteger(d)&&Number.isInteger(i)&&Array.isArray(op)&&op.length===1);
      const source=rows[d]?.[i],k=op[0],target=rows[d+k];
      check(source&&[1,2,4,8,16].includes(k)&&target&&Array.isArray(output));
      check(!source.outgoing.some(action=>action.k===k));
      check(output.length===target.length&&output.every(x=>x===0||x===1)&&output.includes(1));
      const targets=target.filter((_,j)=>output[j]);
      const action={source,k,targets,output};
      source.outgoing.push(action);
      for(const dot of targets)dot.incoming.push(action);
      actions.push(action);
      squares.add(k);
    }
  }
  // Necessary dimension check for an exact sequence in each internal degree.
  // The data do not contain the maps needed to prove exactness.
  const t=columns.at(-1).max;
  check(columns.at(-1).size===1&&columns.every(c=>c.max<=t));
  for(let d=0;d<=t;d++){
    let rank=0;
    for(const c of columns){
      rank=(c.rows[d]?.length??0)-rank;
      check(rank>=0);
    }
    check(rank===0);
  }
  return {columns,nodes,actions,squares:[...squares].sort((a,b)=>a-b),t,s:columns.length-2};
}

const margin=34, pitch=120, step=25;
export function yonedaDiagram(model,column=-1,k=0) {
  const columns=column<0?model.columns:[model.columns[column]];
  const min=Math.min(...columns.map(c=>c.min)),max=Math.max(...columns.map(c=>c.max));
  const width=margin*2+columns.length*pitch, height=(max-min)*step+92;
  const y=d=>height-38-(d-min)*step;
  const grid=[],edges=[],points=[];
  for(let degree=min;degree<=max;degree++){
    const h=y(degree);
    grid.push(`<path d="M${margin-6} ${h}H${width-margin+6}"/><text x="12" y="${h+4}">${degree}</text><text x="${width-12}" y="${h+4}">${degree}</text>`);
  }
  for(const [i,c] of columns.entries()){
    const middle=margin+(i+.5)*pitch;
    const x=dot=>middle+16*(dot.index-(c.rows[dot.degree].length-1)/2);
    grid.push(`<text x="${middle}" y="18">M${c.column}</text><text x="${middle}" y="35">dim ${c.size}</text><text x="${middle}" y="${height-9}">M${c.column}</text>`);
    const sides=new Map();
    for(const row of c.rows)for(const dot of row){
      const x0=x(dot),y0=y(dot.degree);
      points.push(`<g data-y-point="${dot.id}" transform="translate(${x0} ${y0})"><title>${label(dot)}</title><circle r="7.8" class="y-hit"/><circle r="4.3"/></g>`);
      for(const action of dot.outgoing){
        if(k&&action.k!==k)continue;
        for(const target of action.targets){
          const x1=x(target),y1=y(target.degree);
          const side=sides.get(action.k)??1;
          sides.set(action.k,-side);
          const bend=middle+side*(48+action.k*3);
          const path=action.k===1?'L'+x1+' '+y1:'Q'+bend+' '+(y0+y1)/2+' '+x1+' '+y1;
          edges.push(`<path data-y-from="${dot.id}" data-y-to="${target.id}" d="M${x0} ${y0}${path}"><title>Sq^${action.k} · ${label(dot)} to basis ${target.index} in degree ${target.degree}</title></path>`);
        }
      }
    }
  }
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">
    <g class="y-grid">${grid.join('')}</g><g class="y-edges">${edges.join('')}</g><g class="y-dots">${points.join('')}</g></svg>`;
  return {svg,width,height,edgeCount:edges.length};
}

function drawReader(root,id,model) {
  const {columns,nodes,squares,t,s}=model;
  const find=name=>root.querySelector('[data-y-'+name+']');
  const nonSphere=id==='v1';
  const options=[...names].map(([key,name])=>`<option value="${key}">${name}</option>`).join('');
  root.innerHTML=`<header class="y-title"><h2>Yoneda representative · ${names.get(id)}</h2>
    <label>Example <select data-y-example>${options}</select></label></header>
    <p>${nonSphere?'Supplementary file. The initial module has basis degrees 0 and 1 joined by Sq¹. Its filename alone does not identify a sphere class.':
    'The end modules are one-dimensional in degrees 0 and '+t+'.'} Extension length <i>s</i> = ${s}, internal degree <i>t</i> = ${t}, stem <i>t − s</i> = ${t-s}.</p>
    <p class="y-help">Read degree upwards. Each column is a graded module over the mod-2 Steenrod algebra. Dots are basis vectors. Lines within a column show Steenrod squares. Pick a dot or choose a basis vector below.</p>
    <div class="y-controls">
      <label>Module <select data-y-module><option value="-1">All ${columns.length}</option>
        ${columns.map(c=>`<option value="${c.column}">M${c.column} · dim ${c.size}</option>`).join('')}</select></label>
      <label>Operation <select data-y-square><option value="0">All squares</option>
        ${squares.map(k=>`<option value="${k}">Sq^${k}</option>`).join('')}</select></label>
      <div class="y-zoom"><button type="button" data-y-minus aria-label="Zoom out">−</button><button type="button" data-y-fit>Fit</button><button type="button" data-y-read>Reading size</button><button type="button" data-y-plus aria-label="Zoom in">+</button></div>
    </div>
    <div class="y-work">
      <div data-y-chart tabindex="0" role="region" aria-label="Module diagram. Scroll with arrow keys. All values are also available in the basis reader."></div>
      <section class="y-reader" aria-label="Basis reader">
        <label>Basis vector <select data-y-basis></select></label>
        <div class="y-buttons"><button type="button" data-y-prev>Previous</button><button type="button" data-y-next>Next</button><button type="button" data-y-locate>Locate</button></div>
        <div data-y-detail aria-live="polite"></div>
      </section>
    </div>
    <p data-y-count role="status"></p>
    <details class="y-notes"><summary>How to read the data</summary>
      <p>Columns follow file order with indices starting at zero. In the extension convention, maps between modules would run towards M0. Only the modules and their actions are recorded here. The files omit the maps between modules, so the diagram cannot establish exactness or identify an Adams differential.</p>
      <p>Basis indices restart at zero in each degree. Sq<sup>k</sup> takes degree <i>d</i> to <i>d + k</i>. An output vector lists coefficients in the target basis over the field with two elements. Several nonzero entries in one vector describe a sum. The viewer draws one line per nonzero entry. A missing operation means no action was listed under that filter.</p>
      <p>Example names follow the upstream files. Parenthesized numbers distinguish alternative representatives. The supplementary v₁ file comes from the same directory and is outside the original menu.</p>
    </details>
    <p class="y-references"><a href="${viewer}${id}.json" rel="noreferrer">Original ${id}.json</a> · <a href="${viewer}index.js" rel="noreferrer">Source viewer</a> · <a href="${upstream}ext/src/yoneda.rs" rel="noreferrer">Yoneda construction</a> · <a href="?examples=1#ss-representatives">Choose an example</a></p>`;
  const chart=find('chart'),basis=find('basis'),scope=find('module'),squareSelect=find('square');
  let diagram,visible,zoom=1,mode='auto';
  const active=()=>nodes[Number(basis.value)];
  const accepts=a=>!Number(squareSelect.value)||a.k===Number(squareSelect.value);
  function detail(locate=false) {
    const dot=active();
    const out=dot.outgoing.filter(accepts),input=dot.incoming.filter(accepts);
    const jump=d=>`<button type="button" data-y-jump="${d.id}">degree ${d.degree} · basis ${d.index}</button>`;
    find('detail').innerHTML=`<h3>${label(dot)}</h3>
      <h4>Images</h4>${out.map(a=>`<p>${square(a.k)} = [${a.output.join(', ')}]<br>${a.targets.map(jump).join(' + ')}</p>`).join('')||'<p>None listed in this view.</p>'}
      <h4>Incoming terms</h4>${input.map(a=>`<p>${square(a.k)} from ${jump(a.source)}</p>`).join('')||'<p>None listed in this view.</p>'}`;
    find('prev').disabled=basis.selectedIndex<=0;
    find('next').disabled=basis.selectedIndex===visible.length-1;
    for(const el of chart.querySelectorAll('.y-active,.y-adjacent'))el.classList.remove('y-active','y-adjacent');
    const point=i=>chart.querySelector('[data-y-point="'+i+'"]');
    for(const edge of chart.querySelectorAll('[data-y-from="'+dot.id+'"],[data-y-to="'+dot.id+'"]')){
      edge.classList.add('y-active');
      point(+edge.dataset.yFrom===dot.id?edge.dataset.yTo:edge.dataset.yFrom).classList.add('y-adjacent');
    }
    point(dot.id).classList.add('y-active');
    if(locate){
      const box=chart.getBoundingClientRect(),p=point(dot.id).getBoundingClientRect();
      chart.scrollBy(p.left+p.width/2-box.left-chart.clientWidth/2,p.top+p.height/2-box.top-chart.clientHeight/2);
    }
  }
  function resize(next) {
    const fit=Math.min((chart.clientWidth-3)/diagram.width,(chart.clientHeight-3)/diagram.height);
    if(fit<=0)return;
    zoom=next??(mode==='fit'?fit:mode==='auto'?Math.max(.76,Math.min(fit,1.45)):1);
    zoom=Math.max(.08,Math.min(zoom,3));
    const svg=chart.querySelector('svg');
    svg.setAttribute('width',Math.floor(zoom*diagram.width));
    svg.setAttribute('height',Math.floor(zoom*diagram.height));
    find('plus').disabled=zoom>=3;
    find('minus').disabled=zoom<=.08;
  }
  function redraw(){
    const column=Number(scope.value);
    diagram=yonedaDiagram(model,column,Number(squareSelect.value));
    chart.innerHTML=diagram.svg;
    visible=nodes.filter(dot=>column<0||dot.column===column);
    const previous=active();
    const selected=visible.includes(previous)&&[...previous.incoming,...previous.outgoing].some(accepts)
      ?previous:visible.find(dot=>dot.outgoing.some(accepts))??visible[0];
    basis.innerHTML=visible.map(dot=>`<option value="${dot.id}">${label(dot)}</option>`).join('');
    basis.value=String(selected.id);
    const count=visible.reduce((n,dot)=>n+dot.outgoing.filter(accepts).length,0);
    find('count').textContent=visible.length+' basis vectors · '+count+' listed actions · '+diagram.edgeCount+' nonzero coefficients';
    resize();
    detail(true);
  }
  find('example').value=id;
  find('example').addEventListener('change',e=>{if(names.has(e.target.value))location.assign(link(e.target.value));});
  for(const el of [scope,squareSelect])el.addEventListener('change',redraw);
  basis.addEventListener('change',()=>detail(true));
  root.addEventListener('click',e=>{
    const dot=e.target.closest('[data-y-point]'),jump=e.target.closest('[data-y-jump]');
    if(dot||jump){
      basis.value=dot?dot.dataset.yPoint:jump.dataset.yJump;
      detail(Boolean(jump));
      if(jump)basis.focus({preventScroll:true});
    } else if(e.target.closest('[data-y-prev],[data-y-next]')){
      basis.selectedIndex+=e.target.closest('[data-y-prev]')?-1:1;
      detail(true);
    } else if(e.target.closest('.y-zoom button')){
      mode=e.target.closest('[data-y-fit]')?'fit':e.target.closest('[data-y-read]')?'read':'custom';
      resize(mode==='custom'?zoom*(e.target.closest('[data-y-plus]')?1.35:1/1.35):undefined);
      detail(true);
    } else if(e.target.closest('[data-y-locate]'))detail(true);
  });
  redraw();
  if(typeof ResizeObserver==='function')new ResizeObserver(()=>{
    if(mode==='auto'||mode==='fit')resize();
  }).observe(chart);
}

export async function mountYoneda(root,id) {
  if(!names.has(id)){
    root.innerHTML='<p role="alert">Unknown representative. <a href="?examples=1#ss-representatives">Choose an example</a>.</p>';
    return;
  }
  root.textContent='Loading the local representative…';
  try {
    const response=await fetch(new URL('./yoneda.json',import.meta.url));
    if(!response.ok)throw Error('Unavailable local data');
    const data=await response.json();
    drawReader(root,id,yonedaModel(data[id]));
  } catch {
    root.innerHTML='<p role="alert">Could not read the local representative. <a href="'+link(id)+'">Retry</a> · <a href="?examples=1#ss-representatives">Choose an example</a></p>';
  }
}
