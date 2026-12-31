import {formula,tex,marked} from './tex.js';
import {imageOfJ} from './operations.js';

// Convert an explicit primary presentation to invariant factors. A row such
// as [2,2,4,9] represents cyclic summand orders, never exponents.
export function assemble(orders) {
  const primary = new Map();
  for (const order of orders) {
    if (!Number.isSafeInteger(order) || order < 2) throw new Error('Invalid cyclic order');
    let remaining = order;
    for (let p = 2; p <= remaining; p++) {
      if (remaining % p) continue;
      let power = 1;
      while (remaining % p === 0) {power *= p; remaining /= p;}
      if (!primary.has(p)) primary.set(p, []);
      primary.get(p).push(power);
    }
  }
  const parts = [...primary].sort(([a],[b]) => a-b).map(([p, summands]) => [p,summands.sort((a,b)=>a-b)]);
  const width = Math.max(0,...parts.map(([,powers]) => powers.length));
  const diagonal = Array(width).fill(1n);
  for (const [,powers] of parts) powers.forEach((power,i) => {diagonal[width-powers.length+i] *= BigInt(power);});
  return {primary:parts,invariants:diagonal.map(String),order:String(diagonal.reduce((a,b)=>a*b,1n))};
}

function replayLowStem(n, sphere) {
  // In stems 1–7 the positive-stem E∞ groups are either empty or one
  // h_0 tower. Published permanence and the known low-stem chart certify
  // completeness. Multiplication by h_0 lifts multiplication by 2.
  const cells = sphere.cells.filter(c => c[0] === n).sort((a,b)=>a[1]-b[1]);
  const tower = [];
  for (const [,s,monomials,records] of cells) {
    for (const [vector,level] of records) {
      if (level !== 9000 || vector.length !== 1 || monomials.length !== 1) throw new Error('Unexpected low-stem cycle');
      tower.push({s,monomial:monomials[vector[0]]});
    }
  }
  const root = tower[0]?.monomial;
  tower.forEach((entry,i) => {
    const expected = i === 0 ? root : (i === 1 ? 'h_0' : '(h_0)^' + i) + ' · ' + root;
    if (entry.s !== tower[0].s+i || entry.monomial !== expected) throw new Error('Unverified h0 extension');
  });
  return {tower, two:tower.length ? [2**tower.length] : []};
}

export function stableGroup(n, table, sphere) {
  if (!Number.isSafeInteger(n)) throw new RangeError('Enter an integer stem.');
  if (n < 0) return {n,kind:'connective',alternatives:[assemble([])]};
  if (n === 0) return {n,kind:'degree',rank:1};
  const row = table.rows.find(([stem]) => stem === n);
  if (!row) return {n,kind:'outside',integralRange:[0,90],imageJ:imageOfJ(n),
    ...(n===126 ? {partialResult:'h6^2 is permanent and detects a Kervaire invariant one class.',source:'https://arxiv.org/abs/2412.10879'} : {})};
  const [,options,odd,periodic] = row;
  // BIX §1.2 replaces only the v1-torsion column. The periodic part in
  // stem 71 includes a further C16, as well as the odd summands.
  const corrections = {70:[2,2,2,2,2,2,4],71:[2,2,2,2,2,4,8]};
  const variants = corrections[n] ? [corrections[n]] : options;
  const alternatives = variants.map(two => assemble([...two,...odd,...periodic]));
  const result = {n,kind:'table',alternatives,tableRow:row,source:table.source,imageJ:imageOfJ(n)};
  if (corrections[n] || n===82 || n===83) result.supplement = 'https://doi.org/10.1007/s42543-025-00098-y';
  if (corrections[n]) result.correctedTwoPrimaryV1Torsion = corrections[n];
  if ([84,85,90].includes(n)) {
    const page = n===85 ? 13 : 10;
    const cells = sphere.cells.filter(c=>c[0]===n);
    const dimensions = cells.map(c=>{
      const exact = c[5][page-4];
      // An adapted basis consisting entirely of earlier incoming boundaries
      // is zero on this page, even when a preimage is left unspecified.
      const allHit = c[3].every(([,level])=>level >= 2 && level < page);
      return [c[1],exact ?? (allHit ? 0 : null)];
    });
    if (dimensions.some(([,d])=>!Number.isInteger(d))) throw new Error('Incomplete Adams page bound');
    const bound = dimensions.reduce((total,[,d])=>total+d,0);
    result.pageBound = {page, dimensions, exponent:bound, source:sphere.source};
    result.alternatives = alternatives.filter(alt=>(alt.primary.find(([p])=>p===2)?.[1] ?? [])
      .reduce((size,q)=>size*BigInt(q),1n) <= (1n << BigInt(bound)));
    if (!result.alternatives.length) throw new Error('Page bound contradicts every published option');
  }
  if (n <= 7) {
    const {tower,two} = replayLowStem(n,sphere);
    const parts = alternatives[0].primary;
    const independent = assemble([...two,...parts.filter(([p])=>p!==2).flatMap(([,powers])=>powers)]);
    if (JSON.stringify(independent.invariants) !== JSON.stringify(alternatives[0].invariants)) throw new Error('Low-stem extension check failed');
    Object.assign(result,{kind:'tower',tower,alternatives:[independent],chartSource:sphere.source,chartVersion:sphere.version});
  }
  return result;
}

const sourceLink = '<a href="https://doi.org/10.1007/s10240-023-00139-1">Isaksen–Wang–Xu, Table 1</a>';
export function groupText(orders) {
  if (!orders.length) return '0';
  const runs = [];
  for (const order of orders) {
    if (runs.at(-1)?.[0] === order) runs.at(-1)[1]++;
    else runs.push([order,1]);
  }
  return runs.map(([n,k])=>k===1?'ℤ/'+n:'(ℤ/'+n+')<sup>'+k+'</sup>').join(' ⊕ ');
}

function jDetails(imageJ) {
  if (!imageJ) return '';
  const {n, domain, order, k, quotient, sources} = imageJ;
  const source = domain === '0' ? '0' : domain === 'Z' ? '\\mathbb Z' : '\\mathbb Z/2';
  const image = order === '1' ? '0' : '\\mathbb Z/'+order;
  const reason = k ? 'For '+tex('k='+k)+', reducing the Bernoulli quotient gives '+
    tex('B_{'+(2*k)+'}/'+(4*k)+'=\\frac{'+quotient[0]+'}{'+quotient[1]+'}')+'. Its positive denominator is the image order.' :
    domain === '0' ? 'The source vanishes by Bott periodicity.' : 'The stable real J-homomorphism is injective in this degree.';
  return '<details class="stem-derivation" data-method="j"><summary>Real J-homomorphism · '+tex('\\operatorname{im} J_{'+n+'}\\cong '+image)+'</summary>'+
    '<p>'+tex('\\pi_{'+n+'}(SO)\\cong '+source)+'. '+reason+' This determines a subgroup of the integral stem. '+
    '<a href="'+sources[0]+'">Adams, §1</a> · <a href="'+sources[1]+'">Quillen, Theorem 1.1</a></p></details>';
}

export function resultHtml(result,{chartLinks=true}={}) {
  const {n,kind} = result;
  const symbol = 'π_{'+n+'}^{S}';
  if (kind === 'outside') return '<h2 class="stem-output-heading">Stem ' + n + '</h2><p>The integral tables in this edition cover stems 1–90.</p>' +
    (n===126 ? '<p>At the prime 2, '+tex('h_6^2')+' detects a Kervaire invariant one class in this stem. The theorem determines this class. The full integral group is outside the table. <a href="https://arxiv.org/abs/2412.10879">Lin–Wang–Xu, Theorem 1.4</a></p>' : '') +
    jDetails(result.imageJ) +
    (chartLinks && n<=126 ? '<a href="#sphere-chart" data-view-stem="' + n + '">Inspect this stem in the Adams chart</a>' : '');
  if (kind === 'degree' || kind === 'connective') return '<p class="stem-result-label">Integral stable group</p><div class="stem-formula">' +
    formula(symbol + ' ≅ ' + (kind === 'degree' ? 'ℤ' : '0')) + '</div><p>' + (kind==='degree' ?
    marked('The degree of a stable self-map of the sphere gives the isomorphism. At $p=2$, the infinite $h_0$ tower records the filtration of $\\mathbb{Z}_2$.') :
    'The sphere spectrum is connective, so every negative stable stem vanishes.') + '</p>';
  const ambiguous = result.alternatives.length > 1;
  const answers = result.alternatives.map((alt,i) => '<div class="stem-answer">' +
    (ambiguous ? '<p class="stem-result-label">Compatible alternative '+(i+1)+'</p>' : '') +
    '<div class="stem-formula">' + formula(symbol+' ≅ '+groupText(alt.invariants)) + '</div>' +
    '<div class="stem-factors">' + alt.primary.map(([p,orders])=>'<div><span>'+tex('p='+p)+'</span><b>'+formula(groupText(orders))+'</b></div>').join('') +
    '<div><span>Group order</span><b>'+BigInt(alt.order).toLocaleString('en-US')+'</b></div></div></div>').join('');
  let evidence = 'The invariant factors combine the primary cyclic summands by the Chinese remainder theorem. ';
  if (kind === 'tower') {
    const tower = result.tower;
    evidence = tower.length ? 'The permanent 2-primary tower has filtration ' + tower.map(t=>t.s).join(', ') + '. Multiplication by '+tex('h_0')+' lifts doubling. The ' +
      tower.length + (tower.length === 1 ? ' graded piece gives' : ' graded pieces give') + ' a cyclic summand of order ' + (2**tower.length) + '. ' :
      'There are no 2-primary classes in this stem. ';
    evidence += 'The low-stem computation supplies completeness and permanence. Odd-primary orders come from the integral tables. <a href="https://doi.org/10.1017/CBO9780511626289">McCleary, §§9.5–9.6</a>. ';
  }
  if (result.supplement) evidence += (n===70 || n===71 ? 'The corrected 2-primary '+tex('v_1')+'-torsion replaces the original column. ' :
    'The complete 2-primary component is confirmed independently. ') + '<a href="'+result.supplement+'">Burklund–Isaksen–Xu, '+(n<=71?'§1.2':'Theorem 1.1')+'</a>. ';
  if (result.pageBound) evidence += 'This page derives a restriction on the published alternatives. The dimensions on '+tex('E_{'+(n===85?13:10)+'}')+' sum to ' +
    result.pageBound.exponent + ' in this stem. The Adams vanishing line excludes additional groups past '+tex('t=261')+' here (McCleary, Theorem 9.43). Thus ' +
    tex('2^{'+result.pageBound.exponent+'}') + ' bounds the order of the 2-primary abutment. ' +
    (n===85 ? 'At filtration 26 the two independent incoming level-4 rows span the bidegree, even though one preimage is unspecified. Two group structures have the surviving order. ' :
      'Only one of the two tabulated orders fits. ') + '<a href="' +
    result.pageBound.source+'">Lin–Wang–Xu data</a>. ';
  return '<p class="stem-result-label">' + (ambiguous?'Integral group · candidates in the cited tables':result.pageBound?'Integral group · derived from the '+tex('E_{10}')+' bound':'Integral stable group') +
    '</p>' + answers + jDetails(result.imageJ) + '<details class="stem-derivation" data-method="group"><summary>How this group is reconstructed</summary><p>' + evidence + sourceLink + '</p>' +
    (kind === 'tower' && result.tower.length ? '<p class="stem-chain">' + result.tower.map(x=>formula(x.monomial)).join(' '+tex('\\xrightarrow{h_0}')+' ')+'</p>'+
      '<p>In cyclic coordinates, the inclusion in each filtration sequence is multiplication by two and the quotient map is reduction modulo two.</p><ul>'+
      result.tower.map(({s},i)=>{
        const size = 2**(result.tower.length-i);
        return '<li>'+formula('F^{'+s+'}\\colon\\quad 0 → '+(size===2?'0':'ℤ/'+(size/2))+' → ℤ/'+size+' → ℤ/2 → 0')+'</li>';
      }).join('')+'</ul>' : '') +
    '<p>For each prime, sort the cyclic orders in increasing order. Pad the shorter lists with 1 on the left. Multiplying aligned entries gives invariant factors with each dividing the next. The primary splitting and any published alternatives are retained in the export.</p></details>' +
    (chartLinks?'<a class="stem-chart-link" href="#sphere-chart" data-view-stem="'+n+'">Adams chart</a> · <a class="stem-chart-link" href="#page-trace" data-view-stem="'+n+'">Trace the pages of stem '+n+'</a>':'');
}
