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
  const ranks=Array.from({length:t+1},(_,degree)=>{
    const dimensions=columns.map(c=>c.rows[degree]?.length??0);
    // r_i is the putative outgoing rank at M_i. The two outer ranks are zero.
    const r=[0];
    for(const dim of dimensions){
      r.push(dim-r.at(-1));
      check(r.at(-1)>=0);
    }
    check(r.at(-1)===0);
    return {degree,dimensions,r};
  });
  return {columns,nodes,actions,ranks,squares:[...squares].sort((a,b)=>a-b),t,s:columns.length-2};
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
    grid.push(`<path data-y-row="${degree}" d="M${margin-6} ${h}H${width-margin+6}"/><text x="12" y="${h+4}">${degree}</text><text x="${width-12}" y="${h+4}">${degree}</text>`);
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

const stepCount=6;
const vector=values=>'['+values.join(', ')+']';
const basisName=d=>`e<sub>${d.degree},${d.index}</sub>`;
const focusButton=(dot,title)=>`<button type="button" data-y-focus="${dot.id}">${title}</button>`;
const indexOption=(i,label,selected)=>`<option value="${i}"${i===selected?' selected':''}>${label}</option>`;

// Stay in file order in the selector. Start with a sum when there is one,
// otherwise choose an image which teaches how to read a zero coefficient.
function teachingAction(actions){
  const score=a=>100*a.targets.length+a.output.length;
  return actions.reduce((best,a,i)=>score(a)>score(actions[best])?i:best,0);
}

export function yonedaLesson(model,step,actionIndex=teachingAction(model.actions),degree){
  const {nodes,columns,actions,s,t,ranks}=model;
  const first=nodes[0],last=nodes.at(-1);
  const initial=columns[0].size===1?'M0 is the field F₂ in degree 0.':
    'M0 has two basis vectors. Sq¹ takes the degree-0 vector to the degree-1 vector. The file v₁ therefore has different input from a sphere example.';
  if(step===1)return {
    title:'Read the two ends',focus:first,
    html:`<p>${columns.length} columns leave <i>s</i> = ${columns.length} − 2 = ${s} intermediate modules. ${initial}</p>
      <p>${focusButton(first,'M0')} is on the left. At the other end, ${focusButton(last,'M'+last.column)} has one vector in degree <i>t</i> = ${t}. The stem is ${t} − ${s} = ${t-s}.</p>`,
  };
  const action=actions[actionIndex];
  const {source,k,targets,output}=action;
  const target=targets[0];
  if(step===2||step===3){
    const controls=`<label>Recorded action <select data-y-action>${actions.map(({source:d,k},i)=>
      indexOption(i,`M${d.column} · (${d.degree}, ${d.index}) · Sq^${k}`,actionIndex)).join('')}</select></label>`;
    const sourceName=basisName(source);
    if(step===2)return {
      title:'Locate the source',focus:source,action,controls,
      html:`<p>In M${source.column}, read (degree, basis index) starting at zero. ${focusButton(source,sourceName)} is vector ${source.index+1} of ${columns[source.column].rows[source.degree].length} in degree ${source.degree}.</p>
        <p>${square(k)} raises degree by ${k}. Look up to ${source.degree} + ${k} = ${target.degree} in the same column. There are ${output.length} possible coordinates there.</p>`,
    };
    const zeros=output.flatMap((x,i)=>x?[]:[i]);
    const multi=actions.filter(a=>a.targets.length>1).length;
    return {
      title:'Decode the image',focus:target,action,controls,
      html:`<p>${square(k)}(${focusButton(source,sourceName)}) = ${vector(output)}<br>= ${targets.map(d=>focusButton(d,basisName(d))).join(' + ')} in M${source.column}.</p>
        <p>Each 1 contributes one basis vector in degree ${target.degree}. ${zeros.length?'Zero coefficients at '+(zeros.length===1?'index ':'indices ')+zeros.join(', ')+' contribute nothing. ':''}${targets.length>1?'The '+targets.length+' arcs give one sum over F₂. Repeated terms would cancel in pairs.':'This image has just one term.'}</p>
        <p>${multi} of ${actions.length} listed actions have multiple terms.</p>`,
    };
  }
  if(step===4||step===5){
    degree??=target.degree;
    const {dimensions,r}=ranks[degree];
    const total=dimensions.reduce((n,m)=>n+m,0);
    const focus=degree===target.degree?target:nodes.find(d=>d.degree===degree);
    const controls=`<label>Internal degree <select data-y-degree>${ranks.map(({degree:d})=>indexOption(d,d,degree)).join('')}</select></label>`;
    if(step===4)return {
      title:'Derive the required ranks',degree,focus,controls,
      html:`<p>At degree ${degree}, count dots from M0 to M${last.column}. The dimensions are ${vector(dimensions)}.</p>
        <p>Suppose the arrows go from M<sub>i</sub> to M<sub>i−1</sub>. Write <i>r</i><sub>i</sub> for the outgoing rank, with <i>r</i><sub>0</sub> = 0. Exactness would identify the kernel with the incoming image.</p>
        <p>Rank–nullity then gives</p>
        <p><i>r</i><sub>i+1</sub> = dim M<sub>i</sub> − <i>r</i><sub>i</sub>.</p>
        <p>${total?'Apply this once per column, in order.':'This row is empty. All ranks must be zero.'}</p>`,
    };
    const rows=dimensions.map((n,i)=>`<tr><th scope="row">M${i}</th><td>${n}</td><td>${r[i]}</td><td>${n} − ${r[i]} = ${r[i+1]}</td></tr>`).join('');
    return {
      title:'Check the dimensions',degree,focus,controls,
      html:`<p>At degree ${degree}, each incoming rank becomes the next outgoing rank. The last must be 0.</p>
        <p>All ${ranks.length} degrees from 0 to ${t} pass. Every required rank is nonnegative and the final rank is 0. These are necessary conditions.</p>
        <table data-y-ranks><caption>Required ranks · degree ${degree}</caption><thead><tr><th scope="col">Module</th><th scope="col">Dim</th><th scope="col">Out</th><th scope="col">In</th></tr></thead><tbody>${rows}</tbody></table>`,
    };
  }
  if(step!==stepCount)throw Error('Invalid Yoneda step.');
  return {
    title:'Separate actions from maps',focus:last,
    html:`<p>A Yoneda extension would require an exact sequence of graded modules</p>
      <p>0 → M${last.column} → M${s} → … → M1 → M0 → 0.</p>
      <p>The file gives squares within each module. It omits these maps between modules. Their kernels and compatibility with squares cannot be checked here.</p>
      <p>The data alone cannot verify exactness, the named Ext class or an Adams differential.${columns[0].size===1?'':' In particular the two-dimensional M0 rules out reading v₁ as a sphere-to-sphere extension.'}</p>
      <p><a href="https://stacks.math.columbia.edu/tag/06XP" rel="noreferrer">Stacks, Definition 13.27.4 and Lemma 13.27.5</a></p>`,
  };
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
      <section class="y-reader" aria-label="Guide and basis reader">
        <div class="y-guide">
          <div class="y-guide-head"><strong data-y-progress></strong><button type="button" data-y-toggle aria-expanded="true">Explore freely</button></div>
          <div data-y-guide>
            <div class="y-buttons"><button type="button" data-y-step-prev>Previous step</button><button type="button" data-y-step-next>Next step</button></div>
            <h3 data-y-title></h3>
            <div data-y-options></div>
            <div data-y-lesson aria-live="polite"></div>
          </div>
        </div>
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
    <p class="y-references"><a href="${viewer}${id}.json" rel="noreferrer">Original ${id}.json</a> · <a href="${viewer}index.js#L113-L133" rel="noreferrer">Source vectors</a> · <a href="${upstream}ext/src/yoneda.rs#L116-L170" rel="noreferrer">Yoneda construction and lift check</a> · <a href="https://stacks.math.columbia.edu/tag/06XP" rel="noreferrer">Yoneda extensions (§13.27)</a> · <a href="?examples=1#ss-representatives">Choose an example</a></p>`;
  const chart=find('chart'),basis=find('basis'),scope=find('module'),squareSelect=find('square');
  let diagram,visible,zoom=1,mode='auto';
  let step=1,actionIndex=teachingAction(model.actions),degree,lesson;
  const active=()=>basis.selectedIndex<0?undefined:nodes[Number(basis.value)];
  const accepts=a=>!Number(squareSelect.value)||a.k===Number(squareSelect.value);
  function locatePoint(el){
    const box=chart.getBoundingClientRect(),p=el.getBoundingClientRect();
    chart.scrollBy(p.left+p.width/2-box.left-chart.clientWidth/2,p.top+p.height/2-box.top-chart.clientHeight/2);
  }
  function detail(locate=false) {
    const dot=active();
    const row=lesson?.degree==null?null:chart.querySelector('[data-y-row="'+lesson.degree+'"]');
    for(const el of chart.querySelectorAll('.y-active,.y-adjacent,.y-row'))el.classList.remove('y-active','y-adjacent','y-row');
    row?.classList.add('y-row');
    find('prev').disabled=basis.selectedIndex<=0;
    find('next').disabled=basis.selectedIndex===visible.length-1;
    if(!dot){
      find('detail').textContent='No basis vectors in this degree.';
      if(locate&&row)locatePoint(row);
      return;
    }
    const out=dot.outgoing.filter(accepts),input=dot.incoming.filter(accepts);
    const jump=d=>`<button type="button" data-y-jump="${d.id}">degree ${d.degree} · basis ${d.index}</button>`;
    find('detail').innerHTML=`<h3>${label(dot)}</h3>
      <h4>Images</h4>${out.map(a=>`<p>${square(a.k)}(${basisName(dot)}) = ${vector(a.output)}<br>${a.targets.map(jump).join(' + ')}</p>`).join('')||'<p>None listed in this view.</p>'}
      <h4>Incoming terms</h4>${input.map(a=>`<p>${square(a.k)} from ${jump(a.source)}<br>Full image ${vector(a.output)}</p>`).join('')||'<p>None listed in this view.</p>'}`;
    const point=i=>chart.querySelector('[data-y-point="'+i+'"]');
    const selector=lesson?.action?'[data-y-from="'+lesson.action.source.id+'"]':'[data-y-from="'+dot.id+'"],[data-y-to="'+dot.id+'"]';
    for(const edge of chart.querySelectorAll(selector)){
      edge.classList.add('y-active');
      for(const key of [edge.dataset.yFrom,edge.dataset.yTo])if(+key!==dot.id)point(key).classList.add('y-adjacent');
    }
    point(dot.id).classList.add('y-active');
    if(locate)locatePoint(point(dot.id));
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
    const selected=lesson?lesson.focus:
      visible.includes(previous)&&[...previous.incoming,...previous.outgoing].some(accepts)
        ?previous:visible.find(dot=>dot.outgoing.some(accepts))??visible[0];
    basis.innerHTML=visible.map(dot=>`<option value="${dot.id}">${label(dot)}</option>`).join('');
    basis.value=selected?String(selected.id):'';
    const count=visible.reduce((n,dot)=>n+dot.outgoing.filter(accepts).length,0);
    find('count').textContent=visible.length+' basis vectors · '+count+' listed actions · '+diagram.edgeCount+' nonzero coefficients';
    resize();
    detail(true);
  }
  function showStep(optionsChanged=false){
    lesson=yonedaLesson(model,step,actionIndex,degree);
    find('guide').hidden=false;
    find('toggle').textContent='Explore freely';
    find('toggle').setAttribute('aria-expanded','true');
    find('progress').textContent='Step '+step+' of '+stepCount;
    find('step-prev').disabled=step===1;
    find('step-next').disabled=step===stepCount;
    find('title').textContent=lesson.title;
    // Preserve native select focus when traversing records with the keyboard.
    if(!optionsChanged)find('options').innerHTML=lesson.controls??'';
    find('lesson').innerHTML=lesson.html;
    scope.value='-1';
    squareSelect.value=String(lesson.action?.k??0);
    redraw();
    root.querySelector('.y-reader').scrollTop=0;
  }
  function explore(){
    if(!lesson)return;
    lesson=null;
    find('guide').hidden=true;
    find('toggle').textContent='Resume guide';
    find('toggle').setAttribute('aria-expanded','false');
  }
  find('example').value=id;
  find('example').addEventListener('change',e=>{if(names.has(e.target.value))location.assign(link(e.target.value));});
  find('options').addEventListener('change',e=>{
    if(e.target.matches('[data-y-action]')){
      actionIndex=Number(e.target.value);
      degree=undefined;
    } else if(e.target.matches('[data-y-degree]'))degree=Number(e.target.value);
    showStep(true);
  });
  for(const el of [scope,squareSelect])el.addEventListener('change',()=>{explore();redraw();});
  basis.addEventListener('change',()=>{explore();detail(true);});
  root.addEventListener('click',e=>{
    const dot=e.target.closest('[data-y-point]'),jump=e.target.closest('[data-y-jump]'),focus=e.target.closest('[data-y-focus]');
    if(e.target.closest('[data-y-toggle]')){
      if(lesson){
        explore();
        if(!active())basis.selectedIndex=0;
        detail(true);
      } else showStep();
    } else if(e.target.closest('[data-y-step-prev],[data-y-step-next]')){
      step+=e.target.closest('[data-y-step-prev]')?-1:1;
      showStep();
    } else if(dot||jump||focus){
      if(!focus)explore();
      basis.value=dot?.dataset.yPoint??jump?.dataset.yJump??focus.dataset.yFocus;
      detail(!dot);
      if(jump)basis.focus({preventScroll:true});
    } else if(e.target.closest('[data-y-prev],[data-y-next]')){
      explore();
      basis.selectedIndex+=e.target.closest('[data-y-prev]')?-1:1;
      detail(true);
    } else if(e.target.closest('.y-zoom button')){
      mode=e.target.closest('[data-y-fit]')?'fit':e.target.closest('[data-y-read]')?'read':'custom';
      resize(mode==='custom'?zoom*(e.target.closest('[data-y-plus]')?1.35:1/1.35):undefined);
      detail(true);
    } else if(e.target.closest('[data-y-locate]'))detail(true);
  });
  showStep();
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
