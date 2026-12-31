import {cellKey,chartValue} from './chart.js';
import {stableGroup,groupText} from './stems.js';
import {formula,tex,marked} from './tex.js';
import {mooreBocksteins} from './operations.js';

const sub = n => String(n).replace(/\d/g,i=>'₀₁₂₃₄₅₆₇₈₉'[i]);
const field = n => n==null ? '?' : n===0 ? '0' : n===1 ? '𝔽₂' : '𝔽₂^{'+n+'}';
const space = (vectors,labels,vector) => vectors===null ? 'Undetermined' : vectors.length ?
  '<ul>'+vectors.map(v=>'<li>'+formula(vector(v,labels))+'</li>').join('')+'</ul>' : 'Zero subspace';

export function transition(dataset,cell,r,inside=true) {
  if (!inside || r<2 || r>12) return null;
  if (!cell) return [[],[],[],[],[],0,0];
  const point = cell[7].findLast(([page])=>page<=r);
  return point ? dataset.tracePool[point[1]] : null;
}

function images(pairs,rank,r,from,to,vector) {
  const label = rank===null ? 'Known independent images: '+pairs.length+'. Full rank undetermined.' : 'Rank '+rank+'.';
  return label+(pairs.length?'<ul>'+pairs.map(([x,y])=>'<li>'+formula('d'+sub(r)+'('+vector(x,from)+') = '+vector(y,to))+'</li>').join('')+'</ul>':'');
}

export function traceHtml(dataset,index,n,s,r,vector) {
  if (n+s>dataset.maxT) return '<p>This bidegree is beyond the archive’s internal-degree boundary.</p>';
  if (r===13) return '<h3>'+tex('E_{13}')+' in bidegree '+tex('('+n+','+s+')')+'</h3><p>This replay ends at '+tex('E_{13}')+'. Its dimension is '+
    (chartValue(index.get(cellKey(n,s)),r)??'undetermined')+'. To inspect the maps that constructed this page, select '+tex('E_{12}')+'.</p>';
  const cell = index.get(cellKey(n,s));
  const [basis,cycles,outPairs,inPairs,next,outRank,inRank] = transition(dataset,cell,r);
  const before = chartValue(cell,r), after = chartValue(cell,r+1);
  const kernel = cycles?.length ?? (before!==null && outRank!==null ? before-outRank : null);
  const page = 'E'+sub(r), nextPage = 'E'+sub(r+1);
  const source = index.get(cellKey(n+1,s-r)), target = index.get(cellKey(n-1,s+r));
  const srcCoord = '('+(n+1)+', '+(s-r)+')', here = '('+n+', '+s+')', dstCoord = '('+(n-1)+', '+(s+r)+')';
  const sequence=(...terms)=>formula(['0',...terms,'0'].join(' → '));
  const arrow='\\xrightarrow{d_{'+r+'}}';
  return '<h3>'+formula(page+' → '+nextPage)+' at '+tex(here)+'</h3><p class="trace-coords">'+tex(srcCoord+arrow+here+arrow+dstCoord)+'</p>'+
    '<div class="trace-sequences"><div><h4>Take the kernel</h4><p>'+sequence('ker d_{\\mathrm{out}}',page,'im d_{\\mathrm{out}}')+'</p><p class="trace-math">'+
    sequence(field(kernel),field(before),field(outRank))+'</p><small>The inclusion identifies cycles. The last map is the outgoing differential with codomain its image.</small></div>'+
    '<div><h4>Quotient by boundaries</h4><p>'+sequence('im d_{\\mathrm{in}}','ker d_{\\mathrm{out}}',nextPage)+'</p><p class="trace-math">'+
    sequence(field(inRank),field(kernel),field(after))+'</p><small>The incoming image lies in the kernel since '+tex('d^2=0')+'. The last map sends a cycle to its residue class.</small></div></div>'+
    '<p>'+(before!==null&&after!==null&&inRank!==null&&outRank!==null?
      'Rank check '+tex(before+'-'+outRank+'-'+inRank+'='+after)+'.' :
      'A question mark denotes an undetermined dimension. Known images still give lower bounds on the rank.')+'</p>'+
    '<details><summary>Representatives and independent image vectors</summary><p>Coordinates below are lifts in the archive’s '+tex('E_2')+' monomial bases. On this page each equality is taken modulo earlier boundaries. Independent image vectors may combine several table rows.</p>'+
    '<h5>Incoming · '+tex(srcCoord+'\\to'+here)+'</h5>'+images(inPairs,inRank,r,source?.[2],cell?.[2],vector)+
    '<h5>Outgoing · '+tex(here+'\\to'+dstCoord)+'</h5>'+images(outPairs,outRank,r,cell?.[2],target?.[2],vector)+
    '<h5>'+formula(page)+' basis at '+tex(here)+'</h5>'+space(basis,cell?.[2],vector)+
    '<h5>Kernel representatives</h5>'+space(cycles,cell?.[2],vector)+
    '<h5>'+formula(nextPage)+' quotient representatives</h5>'+space(next,cell?.[2],vector)+'</details>';
}

export function stemLedger(dataset,n) {
  const cells = dataset.cells.filter(c=>c[0]===n);
  if (!cells.length) return marked('<p>Every $E_2$ bidegree in this stem inside the data boundary is zero.</p>');
  const pages = Array.from({length:12},(_,i)=>i+2);
  return '<table><caption>Stem '+n+marked(' · dimensions over $\\mathbb F_2$ for each occupied $E_2$ filtration</caption><thead><tr><th scope="col">$s$</th>')+
    pages.map(r=>'<th scope="col">'+tex('E_{'+r+'}')+'</th>').join('')+'</tr></thead><tbody>'+
    cells.map(c=>'<tr><th scope="row">'+c[1]+'</th>'+pages.map(r=>{
      const dim = chartValue(c,r);
      return '<td><button type="button" class="ad-link" data-step="'+[n,c[1],r].join(',')+'" aria-label="Inspect filtration '+c[1]+', page '+r+'">'+(dim??'?')+'</button></td>';
    }).join('')+'</tr>').join('')+'</tbody></table>';
}

const gcd = (a,b) => {while(b) [a,b]=[b,a%b]; return a;};
function ends(group,m,kernel) {
  if (group.kind==='degree') return [kernel?[]:[m]];
  const unique = new Map();
  for (const alt of group.alternatives) {
    const order = alt.invariants.map(x=>gcd(Number(x),m)).filter(x=>x>1);
    unique.set(order.join(','),order);
  }
  return [...unique.values()];
}
export function mooreSequence(n,m,table,dataset) {
  if (!Number.isInteger(m)||m<2||!Number.isSafeInteger(n)||n>90) throw new RangeError('Use a stem covered by the integral table.');
  const current = stableGroup(n,table,dataset), previous = stableGroup(n-1,table,dataset);
  const cokernel = ends(current,m,false), kernel = ends(previous,m,true);
  const zero = xs=>xs.length===1&&!xs[0].length;
  const hopfExtension = m===2 && (n===2||n===3);
  return {n,m,cokernel,kernel,hopfExtension,middle:zero(cokernel)?kernel:zero(kernel)?cokernel:
    hopfExtension?(n===2?[[4]]:[[2,2]]):null,
    group:current,previousGroup:previous};
}

export function bocksteinHtml(m, atlas=false) {
  const rows = mooreBocksteins(m).map(({p,r,coefficient}) =>
    '<div>'+tex('p='+p+',\\quad d^{\\mathrm{Bock}}_{'+r+'}(x)='+(coefficient===1?'':coefficient)+'y')+'</div>');
  return '<div class="exact-line"><h4>Cohomological Bocksteins on '+tex('M('+m+')')+'</h4>'+rows.join('')+
    '<p class="exact-note">For each prime divisor, the first nonzero differential sends the bottom class to a multiple of the top class. '+
    'These pages use the coefficient filtration. <a href="'+(atlas?'':'../')+'#bockstein">Derivation</a></p></div>';
}

export function mooreHtml(data) {
  const {n,m,kernel,cokernel,middle} = data;
  const groups = values => values.map(v=>formula(groupText(v))).join(' or ');
  const times='\\xrightarrow{\\times '+m+'}', sphere='\\mathbb{S}', here='\\pi_{'+n+'}', prev='\\pi_{'+(n-1)+'}';
  const moore='M('+m+')';
  return '<div class="trace-coords">'+tex(sphere+times+sphere+'\\to '+moore+'\\to\\Sigma'+sphere)+'</div>'+
    '<p>Applying stable homotopy gives the following part of the long exact sequence.</p>'+
    '<p class="trace-math">'+tex(here+sphere+times+here+sphere+'\\to '+here+moore+'\\to '+prev+sphere+times+prev+sphere)+'</p>'+
    '<dl class="moore-ends"><dt>Left term · '+formula('coker(×'+m+')')+' in stem '+n+'</dt><dd>'+groups(cokernel)+'</dd><dt>Right term · '+formula('ker(×'+m+')')+' in stem '+(n-1)+'</dt><dd>'+groups(kernel)+'</dd></dl>'+
    '<p class="trace-math">'+tex('0\\to\\operatorname{coker}(\\times '+m+')\\to '+here+moore+'\\to\\ker(\\times '+m+')\\to0')+'</p>'+
    (middle?'<p>'+(data.hopfExtension?marked('The identity $2\\operatorname{id}=i\\eta u$ determines the extension. ')+(n===2?marked('A lift of $\\eta$ has nonzero double.'):'Every lift has zero double.') :
      'One end vanishes, so the remaining map is an isomorphism.')+' This gives '+middle.map(v=>formula('π_{'+n+'}M('+m+') ≅ '+groupText(v))).join(' or ')+'. <a href="#adams-exact-couple">Details of the maps</a></p>':
      '<p>Both ends can contribute. Exactness specifies an extension. Determining its isomorphism type requires further data.</p>')+
    marked('<p class="ad-caption">On a summand $\\mathbb Z/a$, the kernel and cokernel of multiplication by $m$ are cyclic of order $\\gcd(a,m)$. On $\\mathbb Z$ the kernel is zero and the cokernel is $\\mathbb Z/m$. Each displayed endpoint uses the integral stem on its own side.</p>')+
    bocksteinHtml(m);
}
