import {filteredExamples,filteredSequence} from './filtered.js';
import {marked,tex} from './tex.js';
import {replaceChartUrl} from './history.js';

const bases=[2,3,5,7];
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pair=cell=>cell.p+','+cell.q;
const dots=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const options=(a,v)=>a.map(([key,label])=>'<option value="'+esc(key)+'"'+(key===v?' selected':'')+'>'+esc(label)+'</option>').join('');
const symbol=(r,stable)=>r===stable?'\\infty':String(r);
const span=(vectors,l)=>vectors.length?'\\langle '+vectors.map(v=>vector(v,l)).join(',')+'\\rangle':'0';
export function vector(v,l) {
  let out='';
  for (const [x,c] of Object.entries(v)) {
    const a=((c%l)+l)%l;
    if(!a) continue;
    const negative=a>l/2, b=negative?l-a:a;
    out+=(negative?'-':out?'+':'')+(b===1?'':b)+x;
  }
  return out||'0';
}

function grid(page,chosen) {
  const {cells,arrows}=page;
  const first=Math.min(...cells.map(c=>c.p)),end=Math.max(...cells.map(c=>c.p));
  const low=Math.min(...cells.map(c=>c.q)),top=Math.max(...cells.map(c=>c.q));
  const cols=end-first+1,rows=top-low+1,w=cols*66+43,h=rows*59+35;
  const X=p=>51+(p-first)*66, Y=q=>28+(top-q)*59;
  const rule=(x,y,a,b)=>'<path d="M'+x+' '+y+' L'+a+' '+b+'" class="ss-guide"/>';
  const text=(x,y,value)=>'<text x="'+x+'" y="'+y+'" dy=".34em">'+value+'</text>';
  return '<svg role="group" aria-label="Dimensions by filtration p and complementary degree q" viewBox="0 0 '+w+' '+h+'">'+
    '<defs><marker id="ss-tip" markerWidth="6" markerHeight="6" refX="5.5" refY="3" orient="auto"><path d="M0 0L6 3 0 6Z"/></marker></defs>'+
    dots(cols,i=>rule(X(first+i),8,X(first+i),h-35)+text(X(first+i),h-18,first+i))+
    dots(rows,i=>rule(28,Y(low+i),w-18,Y(low+i))+text(12,Y(low+i),low+i))+
    text(w-12,h-18,'p')+text(12,8,'q')+
    arrows.map(({from,to})=>{
      const x=X(from.p), y=Y(from.q), a=X(to.p), b=Y(to.q);
      const cut=16/Math.hypot(a-x,b-y);
      return '<line x1="'+(x+(a-x)*cut)+'" y1="'+(y+(b-y)*cut)+'" x2="'+(a-(a-x)*cut)+'" y2="'+(b-(b-y)*cut)+'" marker-end="url(#ss-tip)"/>';
    }).join('')+
    cells.map(c=>'<g role="button" tabindex="0" aria-pressed="'+(pair(c)===pair(chosen))+'" aria-label="Filtration '+c.p+', q '+c.q+', dimension '+c.dim+', incoming rank '+c.incoming+', outgoing rank '+c.outgoing+'" data-cell="'+pair(c)+'" transform="translate('+X(c.p)+' '+Y(c.q)+')">'+
      '<circle r="24" fill="transparent"/><circle class="ss-mark" r="13"/>'+text(0,0,c.dim)+'</g>').join('')+'</svg>';
}

export function inspectCell(sequence,r,c) {
  const {stable,prime:l,pages}=sequence, name=symbol(r,stable);
  const group=tex('E_{'+name+'}^{'+pair(c)+'}='+span(c.representatives,l));
  const differential=pages[r].arrows.map(({from,to,rank,matrix})=>
    tex('d_{'+r+'}\\colon('+pair(from)+')\\to('+pair(to)+')')+' of rank '+rank+
    ' with matrix '+tex('\\begin{pmatrix}'+matrix.map(row=>row.map(a=>a>l/2?a-l:a).join('&')).join('\\\\')+'\\end{pmatrix}')).join('. ');
  const images=c.representatives.map((v,i)=>tex('d('+vector(v,l)+')='+vector(c.images[i],l))).join(', ');
  const reason=r===stable?
    'No differential can reach another column. These classes give the filtration quotients of total cohomology.':
    'Subtract the incoming and outgoing ranks. The next dimension is '+tex(c.dim+'-'+c.incoming+'-'+c.outgoing+'='+c.next)+'.';
  const evidence=c.dim?(c.denominator.length?'Take representatives modulo '+tex(span(c.denominator,l))+'. ':'')+'On cochains, '+images+'.':
    'This position has no remaining classes.';
  return '<p>'+group+'. '+reason+'</p><p>'+evidence+'</p>'+
    (r===stable?'<p>Direct calculation of '+tex('H^n=\\ker d^n/\\operatorname{im}d^{n-1}')+' gives '+
      sequence.cohomology.map(row=>tex('H^{'+row.n+'}='+span(row.representatives,l))).join(', ')+'.</p>':
      '<p>'+(differential||'Every differential on this page is zero')+'.</p>');
}



function view(example,sequence,r,cellId) {
  const page=sequence.pages[r];
  const cell=page.cells.find(c=>pair(c)===cellId)||page.cells[0];
  const button=dots(sequence.stable+1,i=>'<button type="button" aria-label="'+
    (i===sequence.stable?'Stable page':'Page '+i)+'" data-step="'+i+'" aria-pressed="'+(i===r)+'">'+
    tex('E_{'+symbol(i,sequence.stable)+'}')+'</button>');
  const input=example.basis.map(c=>tex(c.id+'_{('+c.p+','+(c.n-c.p)+')}')).join(', ');
  const maps=Object.entries(example.d).map(([id,v])=>tex('d'+id+'='+vector(v,sequence.prime))).join(', ');
  return {id:pair(cell), button, plot:grid(page,cell), proof:inspectCell(sequence,r,cell),
    initial:'Basis '+input+'. '+(maps?maps+'. All other images are zero.':'The differential is zero.'),
    info:'<p>'+esc(example.description)+'</p>'};
}

export function circle(c,l) {
  if (!Number.isInteger(c)||Math.abs(c)>999||![0,...bases].includes(l)) throw new RangeError('Check the Euler number and coefficient ring.');
  const a=Math.abs(c), zero=l?c%l===0:c===0;
  const R=l?'\\mathbb F_{'+l+'}':'\\mathbb Z';
  const integral=a===0?'\\mathbb Z':a===1?'0':'\\mathbb Z/'+a;
  const groups=[R,zero?R:'0',l?(zero?R:'0'):integral,R];
  const coefficient=l?(c%l+l)%l:c;
  const square=l===2&&zero?(a/2)%2:null;
  return {R,coefficient,groups,square};
}

function circleResult(c,l) {
  const {R,coefficient,groups,square}=circle(c,l);
  const image=coefficient===0?'0':(coefficient===1?'':coefficient===-1?'-':String(coefficient))+'x';
  return '<p>'+tex('d_2(u)='+image)+' over '+tex(R)+'. '+(coefficient===0?'The entire fiber line survives.':
    l||Math.abs(c)===1?'The map is invertible.':'The kernel is zero and the cokernel is cyclic of order '+Math.abs(c)+'.')+'</p>'+
    '<p>In degrees 0 through 3, the additive groups are '+groups.map(g=>tex(g)).join(', ')+'.</p>'+
    (square===null?'':'<p>In mod-two cohomology '+tex('u^2='+(square?'\\pi^*x':'0'))+
      '. The Bockstein detects the parity of half the Euler number. <a href="#serre">See the cup-product calculation</a>.</p>');
}

export function labs() {
  const example=filteredExamples[0], seq=filteredSequence(example);
  const a=view(example,seq,0);
  return '<div id="filtered" class="ss-lab"><div class="ss-inputs"><label>Filtered complex<select id="ss-case">'+
    options(filteredExamples.map(x=>[x.id,x.title]),example.id)+'</select></label><label>Prime<select id="ss-field">'+
    options(bases.map(x=>[x,x]),seq.prime)+'</select></label></div>'+
    '<p id="ss-input">'+a.initial+'</p><div id="ss-pages" class="ss-buttons" role="group" aria-label="Spectral sequence page">'+a.button+'</div>'+
    '<div class="ss-result"><div id="ss-plot">'+a.plot+'</div><div id="ss-proof" role="status">'+a.proof+'</div></div>'+
    '<div class="ss-buttons"><button type="button" id="ss-prev" disabled>Previous</button><button type="button" id="ss-next">Next page</button>'+
    '<a href="#filtered" id="ss-link">Link to this step</a></div>'+
    '<details><summary>Which classes survive and why?</summary><div id="ss-hint">'+a.info+'</div></details></div>';
}

export function circleLab() {
  return '<section id="circle"><h2>Circle bundles over the sphere</h2>'+
    marked('<p>Choose the Euler number $c$ of an oriented circle bundle over $S^2$. Write $x$ for the base generator and $u$ for the oriented fiber generator. The only possible differential sends $u$ to $cx$. Its kernel and cokernel give degrees one and two.</p>')+
    '<div class="ss-lab"><div class="ss-inputs"><label>Euler number<input type="number" id="ss-euler" value="1" min="-999" max="999" required></label>'+
    '<label>Coefficients<select id="ss-ring">'+options([[0,'Integers'],...bases.map(p=>[p,'Mod '+p])],0)+'</select></label></div>'+
    '<div class="ss-buttons">'+[[0,'Product'],[1,'Hopf'],[2,'Euler 2'],[4,'Euler 4']].map(([n,label])=>
    '<button type="button" data-euler="'+n+'" aria-pressed="'+(n===1)+'">'+label+'</button>').join('')+'</div>'+
    '<div id="ss-answer" role="status">'+circleResult(1,0)+'</div><a id="ss-c-link" href="#circle">Link to this bundle</a></div></section>';
}

export function mountSequences() {
  const el=name=>document.getElementById('ss-'+name), query=new URLSearchParams(location.search);
  let example=filteredExamples.find(x=>x.id===query.get('case'))||filteredExamples[0];
  const prime=Number(query.get('prime'));
  let seq=filteredSequence(example,bases.includes(prime)?prime:example.prime);
  let r=Number(query.get('r')), selected=query.get('at');
  if (!seq.pages[r] || !Number.isInteger(r)) r=0;
  el('case').value=example.id;
  el('field').value=seq.prime;
  function link(id,params,hash,save) {
    const canonical=new URL('#'+hash,location.href), current=new URL(location.href);
    canonical.search=new URLSearchParams(params);
    el(id).href=canonical.href;
    if(save) {
      for(const [key,value] of Object.entries(params)) current.searchParams.set(key,value);
      current.hash=hash;
      replaceChartUrl(current);
    }
  }
  function draw(save=true) {
    const a=view(example,seq,r,selected);
    selected=a.id;
    const active=document.activeElement?.dataset||{};
    el('pages').innerHTML=a.button;
    el('input').innerHTML=a.initial;
    el('plot').innerHTML=a.plot;
    el('proof').innerHTML=a.proof;
    el('hint').innerHTML=a.info;
    const prev=el('prev'),next=el('next');
    const atNext=document.activeElement===next, atPrev=document.activeElement===prev;
    prev.disabled=r===0;
    next.disabled=r===seq.stable;
    if(active.cell) el('plot').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    if(active.step || (atNext&&next.disabled) || (atPrev&&prev.disabled)) el('pages').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    link('link',{case:example.id,prime:seq.prime,r,at:selected},'filtered',save);
  }
  el('case').onchange=()=>{
    example=filteredExamples.find(x=>x.id===el('case').value);
    seq=filteredSequence(example,Number(el('field').value));
    selected=null;r=0;draw();
  };
  el('field').onchange=()=>{seq=filteredSequence(example,Number(el('field').value));draw();};
  el('prev').onclick=()=>{if(r>0){--r;draw();}};
  el('next').onclick=()=>{if(r<seq.stable){++r;draw();}};
  el('pages').onclick=event=>{
    const b=event.target.closest('[data-step]');
    if (b) {r=Number(b.dataset.step);draw();}
  };
  el('plot').onclick=event=>{
    const target=event.target.closest('[data-cell]');
    if(target) {selected=target.dataset.cell;draw();}
  };
  for (const name of ['pages','plot']) el(name).onkeydown=event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey) return;
    const key=event.key;
    if(name==='plot'&&['Enter',' '].includes(key)){
      event.preventDefault();selected=event.target.dataset.cell;draw();return;
    }
    if (!['ArrowRight','ArrowLeft','Home','End'].includes(key)) return;
    event.preventDefault();
    const cells=seq.pages[r].cells;
    const last=name==='pages'?seq.stable:cells.length-1;
    const idx=name==='pages'?r:cells.findIndex(c=>pair(c)===event.target.dataset.cell);
    const go=key==='Home'?0:key==='End'?last:Math.max(0,Math.min(last,idx+(key==='ArrowRight'?1:-1)));
    if(name==='pages') r=go;
    else selected=pair(cells[go]);
    draw();
  };
  const euler=el('euler'), ring=el('ring');
  if(/^-?\d{1,3}$/.test(query.get('euler'))) euler.value=Number(query.get('euler'));
  if(bases.includes(Number(query.get('mod')))) ring.value=Number(query.get('mod'));
  function update(save=true) {
    const c=euler.valueAsNumber, l=Number(ring.value);
    if(!euler.validity.valid) {
      el('answer').textContent='Enter a whole number from −999 to 999.';
      el('c-link').removeAttribute('href');
      return;
    }
    el('answer').innerHTML=circleResult(c,l);
    document.querySelectorAll('[data-euler]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.euler)===c)));
    link('c-link',{euler:c,mod:l},'circle',save);
  }
  euler.oninput=ring.onchange=()=>update();
  document.getElementById('circle').onclick=event=>{
    const b=event.target.closest('[data-euler]');
    if (b) {euler.value=b.dataset.euler;update();}
  };
  draw(false);
  update(false);
}
