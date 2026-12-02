import {cellKey,chartValue} from './chart.js';
import {stableGroup,groupText} from './stems.js';

const sub = n => String(n).replace(/\d/g,i=>'₀₁₂₃₄₅₆₇₈₉'[i]);
const field = n => n==null ? '?' : n===0 ? '0' : n===1 ? '𝔽₂' : '𝔽₂<sup>'+n+'</sup>';
const space = (vectors,labels,vector) => vectors===null ? 'Undetermined' : vectors.length ?
  '<ul>'+vectors.map(v=>'<li>'+vector(v,labels)+'</li>').join('')+'</ul>' : 'Zero subspace';

export function transition(dataset,cell,r,inside=true) {
  if (!inside || r<2 || r>12) return null;
  if (!cell) return [[],[],[],[],[],0,0];
  const point = cell[7].findLast(([page])=>page<=r);
  return point ? dataset.tracePool[point[1]] : null;
}

function images(pairs,rank,r,from,to,vector) {
  const label = rank===null ? 'Known independent images: '+pairs.length+'. Full rank undetermined.' : 'Rank '+rank+'.';
  return label+(pairs.length?'<ul>'+pairs.map(([x,y])=>'<li>d'+sub(r)+'('+vector(x,from)+') = '+vector(y,to)+'</li>').join('')+'</ul>':'');
}

export function traceHtml(dataset,index,n,s,r,vector) {
  if (n+s>dataset.maxT) return '<p>This bidegree is beyond the archive’s internal-degree boundary.</p>';
  if (r===13) return '<h3>E₁₃ in bidegree ('+n+', '+s+')</h3><p>This replay ends at E₁₃. Its dimension is '+
    (chartValue(index.get(cellKey(n,s)),r)??'undetermined')+'. To inspect the maps that constructed this page, select E₁₂.</p>';
  const cell = index.get(cellKey(n,s));
  const [basis,cycles,outPairs,inPairs,next,outRank,inRank] = transition(dataset,cell,r);
  const before = chartValue(cell,r), after = chartValue(cell,r+1);
  const kernel = cycles?.length ?? (before!==null && outRank!==null ? before-outRank : null);
  const page = 'E'+sub(r), nextPage = 'E'+sub(r+1);
  const source = index.get(cellKey(n+1,s-r)), target = index.get(cellKey(n-1,s+r));
  const srcCoord = '('+(n+1)+', '+(s-r)+')', here = '('+n+', '+s+')', dstCoord = '('+(n-1)+', '+(s+r)+')';
  return '<h3>'+page+' → '+nextPage+' at '+here+'</h3><p class="trace-coords">'+srcCoord+' <span>⟶ d'+sub(r)+' ⟶</span> <b>'+here+'</b> <span>⟶ d'+sub(r)+' ⟶</span> '+dstCoord+'</p>'+
    '<div class="trace-sequences"><div><h4>Take the kernel</h4><p>0 → ker d → '+page+' → im d<sub>out</sub> → 0</p><p class="trace-math">0 → '+
    field(kernel)+' → '+field(before)+' → '+field(outRank)+' → 0</p><small>The inclusion identifies cycles. The last map is the outgoing differential with codomain its image.</small></div>'+
    '<div><h4>Quotient by boundaries</h4><p>0 → im d<sub>in</sub> → ker d → '+nextPage+' → 0</p><p class="trace-math">0 → '+
    field(inRank)+' → '+field(kernel)+' → '+field(after)+' → 0</p><small>The incoming image lies in the kernel since d² = 0. The last map sends a cycle to its residue class.</small></div></div>'+
    '<p>'+(before!==null&&after!==null&&inRank!==null&&outRank!==null?
      'Rank check: '+before+' − '+outRank+' − '+inRank+' = '+after+'.' :
      'A question mark denotes an undetermined dimension. Known images still give lower bounds on the rank.')+'</p>'+
    '<details><summary>Representatives and independent image vectors</summary><p>Coordinates below are lifts in the archive’s E₂ monomial bases. On this page each equality is taken modulo earlier boundaries. Independent image vectors may combine several table rows.</p>'+
    '<h5>Incoming · '+srcCoord+' to '+here+'</h5>'+images(inPairs,inRank,r,source?.[2],cell?.[2],vector)+
    '<h5>Outgoing · '+here+' to '+dstCoord+'</h5>'+images(outPairs,outRank,r,cell?.[2],target?.[2],vector)+
    '<h5>'+page+' basis at '+here+'</h5>'+space(basis,cell?.[2],vector)+
    '<h5>Kernel representatives</h5>'+space(cycles,cell?.[2],vector)+
    '<h5>'+nextPage+' quotient representatives</h5>'+space(next,cell?.[2],vector)+'</details>';
}

export function stemLedger(dataset,n) {
  const cells = dataset.cells.filter(c=>c[0]===n);
  if (!cells.length) return '<p>Every E₂ bidegree in this stem inside the data boundary is zero.</p>';
  const pages = Array.from({length:12},(_,i)=>i+2);
  return '<table><caption>Stem '+n+' · dimensions over 𝔽₂ for each occupied E₂ filtration</caption><thead><tr><th scope="col">s</th>'+
    pages.map(r=>'<th scope="col">E'+sub(r)+'</th>').join('')+'</tr></thead><tbody>'+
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

export function mooreHtml(data) {
  const {n,m,kernel,cokernel,middle} = data;
  const groups = values => values.map(groupText).join(' or ');
  return '<div class="trace-coords">𝕊 <span>⟶ ×'+m+' ⟶</span> 𝕊 ⟶ M('+m+') ⟶ Σ𝕊</div>'+
    '<p>Applying stable homotopy gives the following part of the long exact sequence.</p>'+
    '<p class="trace-math">π<sub>'+n+'</sub>𝕊 ⟶<sup>×'+m+'</sup> π<sub>'+n+'</sub>𝕊 ⟶ π<sub>'+n+'</sub>M('+m+') ⟶ π<sub>'+(n-1)+'</sub>𝕊 ⟶<sup>×'+m+'</sup> π<sub>'+(n-1)+'</sub>𝕊</p>'+
    '<dl class="moore-ends"><dt>Left term · coker ×'+m+' in stem '+n+'</dt><dd>'+groups(cokernel)+'</dd><dt>Right term · ker ×'+m+' in stem '+(n-1)+'</dt><dd>'+groups(kernel)+'</dd></dl>'+
    '<p class="trace-math">0 → coker ×'+m+' → π<sub>'+n+'</sub>M('+m+') → ker ×'+m+' → 0</p>'+
    (middle?'<p>'+(data.hopfExtension?'The identity 2·id = iηu determines the extension. '+(n===2?'A lift of η has nonzero double.':'Every lift has zero double.') :
      'One end vanishes, so the remaining map is an isomorphism.')+' This gives <b>π<sub>'+n+'</sub>M('+m+') ≅ '+groups(middle)+'</b>. <a href="#adams-exact-couple">Details of the maps</a></p>':
      '<p>Both ends can contribute. Exactness specifies an extension. Determining its isomorphism type requires further data.</p>')+
    '<p class="ad-caption">On a summand ℤ/a, the kernel and cokernel of multiplication by m are cyclic of order gcd(a,m). On ℤ the kernel is zero and the cokernel is ℤ/m. Each displayed endpoint uses the integral stem on its own side.</p>';
}
