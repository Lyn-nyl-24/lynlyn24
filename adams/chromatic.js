import {formula, tex} from './tex.js';
import {groupText, stableGroup} from './stems.js';
import {save} from './download.js';
import {replaceChartUrl} from './history.js';

export const primes = [2,3,5,7,11,13,17,19,23,29,31,37,41,43,47,53,59,61,67,71,73,79,83,89,97];
export const degreeLimit = 1_000_000, heightLimit = 16;
const references = {
  heightOne:'https://arxiv.org/abs/1702.05033',
  rational:'https://annals.math.princeton.edu/articles/23026',
  beta:'https://arxiv.org/abs/2511.02324v2',
};

// Additive groups of the K(1)-local sphere. The completed free summand
// has coefficients Z_p, distinguished from both Z/p and Z_(p).
export function heightOne(n, p) {
  if (!primes.includes(p) || !Number.isSafeInteger(n) || Math.abs(n) > degreeLimit) {
    throw new RangeError('Choose a prime through 97 and a degree between −1000000 and 1000000.');
  }
  const group = {n,p,pAdicRank:0,cyclicOrders:[]};
  if (n === 0 || n === -1) {
    group.pAdicRank = 1;
    if (n === 0 && p === 2) group.cyclicOrders.push(2);
    return group;
  }
  const step = p === 2 ? 4 : 2*(p-1);
  if ((n+1) % step === 0) {
    const k = (n+1) / step;
    let valuation = 0;
    for (let a = Math.abs(k); a % p === 0; a /= p) ++valuation;
    const exponent = valuation + (p === 2 ? 3 : 1);
    group.cyclicOrders.push(p ** exponent);
    group.arithmetic = {step,k,valuation,exponent};
  } else if (p === 2) {
    const residue = (n % 8 + 8) % 8;
    if (residue === 1) group.cyclicOrders.push(2,2);
    if (residue === 0 || residue === 2) group.cyclicOrders.push(2);
  }
  return group;
}

// Coefficient d is dim over Q_p in degree −d, after rationalization.
// Descending updates use each exterior generator at most once. Heights
// through 16 give at most 2^16 monomials, so Number is exact.
export function rationalDimensions(height) {
  if (!Number.isInteger(height) || height < 1 || height > heightLimit) throw new RangeError('Choose a height from 1 through 16.');
  const dimensions = Array(height*height + 1).fill(0);
  dimensions[0] = 1;
  for (let i = 1; i <= height; ++i) {
    const weight = 2*i-1;
    for (let d = i*i; d >= weight; --d) dimensions[d] += dimensions[d-weight];
  }
  return dimensions;
}

// Davies, Theorem A(1), restricted to equal indices in the 3-local stable stems.
export function betaProduct(shift, count) {
  if (!Number.isInteger(shift) || shift < 0 || shift > 1000 ||
      !Number.isInteger(count) || count < 1 || count > 6) throw new RangeError('Check the beta family indices.');
  return {prime:3, index:1+9*shift, count, degree:(10+144*shift)*count, nonzero:count <= 5};
}

export function chromaticCalculation(n,p,height,table,sphere) {
  const local = heightOne(n,p);
  const ranks = rationalDimensions(height);
  const rows = [];
  for (let d = Math.max(-degreeLimit,n-4); d <= Math.min(degreeLimit,n+4); ++d) {
    rows.push({degree:d,local:heightOne(d,p),rationalRank:ranks[-d] ?? 0});
  }
  const stable = stableGroup(n,table,sphere);
  const primary = stable.alternatives?.map(group => group.primary.find(([prime])=>prime===p)?.[1] ?? []);
  return {n,p,height,local,rows,rationalRank:ranks[-n] ?? 0,
    rationalRanksByNegativeDegree:ranks, integralSource:table.source,
    stableTableKind:stable.kind, stablePrimaryAlternatives:primary, references};
}

function localSymbol(group) {
  return [group.pAdicRank ? '\\mathbb Z_{'+group.p+'}' : '',
    ...group.cyclicOrders.map(a=>'\\mathbb Z/'+a)].filter(Boolean).join('\\oplus ') || '0';
}

export function chromaticHtml(model) {
  const {n,p,height,local,rows,rationalRank,stablePrimaryAlternatives:alternatives} = model;
  const stable = n === 0 ? 'The integral sphere has degree group '+tex('\\mathbb Z')+'.' :
    n < 0 ? 'The ordinary sphere is connective, so its group here vanishes.' :
    alternatives ? 'The '+p+'-primary part of the stable stem is '+
      [...new Set(alternatives.map(orders=>groupText(orders)))].map(formula).join(' or ')+'.' :
      'This degree is beyond the integral table.';
  const {step,k,valuation,exponent} = local.arithmetic ?? {};
  let reason;
  if (local.arithmetic) {
    reason = tex('n='+step+'k-1,\\quad k='+k)+'. '+
      tex('\\nu_{'+p+'}('+Math.abs(k)+')='+valuation)+', so the cyclic order is '+
      tex(p+'^{'+exponent+'}='+local.cyclicOrders[0])+'.';
  } else if (local.pAdicRank) {
    reason = 'The degree-zero coefficient map vanishes. Its '+(n===0?'kernel':'cokernel')+' contributes the completed summand.'+
      (p===2 && n===0?' The degree-one real K-theory class adds a summand of order two.':'');
  } else {
    reason = p===2 ? 'The real K-theory calculation uses '+tex('n\\equiv '+((n%8+8)%8)+'\\pmod 8')+'.' :
      'Here '+tex(String(2*(p-1))+'\\nmid (n+1)')+', so no height-one torsion occurs.';
  }
  const stableLink = n >= 0 && n <= 90 ? ' <a data-integral="'+n+'" href="?n='+n+'#stable-stems">Integral calculation</a>' : '';
  const chartLink = n >= 0 && n <= 126 ? ' <a href="../?stem='+n+'#atlas">Mod-two chart</a>' : '';
  const rank = tex('\\dim_{\\mathbb Q_{'+p+'}}(\\mathbb Q\\otimes\\pi_{'+n+'}L_{K('+height+')}\\mathbb S)='+rationalRank);
  return '<div role="status"><p><strong>Degree '+n+' at '+tex('p='+p)+'</strong> · '+
    tex('\\pi_{'+n+'}L_{K(1)}\\mathbb S\\cong '+localSymbol(local))+'</p>'+
    '<p>'+reason+' '+stable+stableLink+chartLink+'</p><p>'+rank+'.</p></div>'+
    '<div class="ad-table"><table><caption>Nearby degrees · height-one groups and dimensions after rationalization</caption>'+
    '<thead><tr><th scope="col">Degree</th><th scope="col">'+tex('K(1)')+'-local</th>'+
    '<th scope="col">Rank at '+tex('h='+height)+'</th></tr></thead><tbody>'+
    rows.map(row=>'<tr'+(row.degree===n?' class="ad-nonzero"':'')+'><th scope="row">'+
      '<button type="button" class="ad-link" data-local-degree="'+row.degree+'"'+(row.degree===n?' aria-current="true"':'')+'>'+row.degree+'</button></th>'+
      '<td>'+tex(localSymbol(row.local))+'</td><td>'+row.rationalRank+'</td></tr>').join('')+
    '</tbody></table></div>';
}

export function betaHtml({index,count,degree,nonzero}) {
  const expression = tex('\\beta_{'+index+'}^{'+count+'}'+(nonzero?'\\ne':'=')+'0');
  return expression+' in '+tex('\\pi_{'+degree+'}(\\mathbb S_{(3)})')+'. '+
    (nonzero?'This product survives.':'This product vanishes. The group itself may have other classes.')+
    (degree <= 90 ? ' <a data-integral="'+degree+'" href="?n='+degree+'#stable-stems">Check the integral stem</a>' : '');
}

export function mountChromatic(root,table,sphere) {
  const field = name => root.querySelector('#chromatic-'+name);
  const parameters = new URLSearchParams(location.search);
  const inputs = {cn:field('degree'),cp:field('prime'),ch:field('height'),bs:field('shift'),br:field('count')};
  for (const [key,input] of Object.entries(inputs)) {
    const raw = parameters.get(key) ?? (key==='cn' ? parameters.get('n') : null);
    const initial = input.value;
    if (raw && /^-?\d+$/.test(raw)) input.value = String(Number(raw));
    if (!input.value || !input.validity.valid) input.value = initial;
  }
  const {cn,cp,ch,bs,br} = inputs;
  let model, beta;
  function render(share=true) {
    if (!Object.values(inputs).every(input => input.reportValidity())) return;
    model = chromaticCalculation(cn.valueAsNumber,Number(cp.value),Number(ch.value),table,sphere);
    beta = betaProduct(bs.valueAsNumber, Number(br.value));
    field('result').innerHTML = chromaticHtml(model);
    field('beta').innerHTML = betaHtml(beta);
    for (const example of root.querySelectorAll('[data-prime][data-height]')) {
      const {localDegree,prime,height}=example.dataset;
      example.setAttribute('aria-pressed',String(localDegree===cn.value && prime===cp.value && height===ch.value));
    }
    const url = new URL(location.href);
    for (const [key,input] of Object.entries(inputs)) url.searchParams.set(key,String(Number(input.value)));
    if (share) replaceChartUrl(url);
    const link = new URL('#chromatic',location.href);
    link.search = new URLSearchParams(Object.entries(inputs).map(([key,input])=>[key,input.value]));
    field('link').href = link.href;
    field('export').disabled = false;
  }
  field('export').onclick = () => save('chromatic-'+model.p+'-'+model.n+'.json',{...model,beta});
  field('run').onclick = () => render();
  for (const input of Object.values(inputs)) {
    input.addEventListener('input',()=>{ field('export').disabled = true; field('link').removeAttribute('href'); });
    input.addEventListener('change',()=>render());
    input.addEventListener('keydown',event=>{
      if (event.key==='Enter' && input.type==='number') {event.preventDefault();render();}
    });
  }
  root.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey) return;
    const degree = event.target.closest('tbody [data-local-degree]');
    if (!degree || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    cn.value = Math.max(-degreeLimit,Math.min(degreeLimit,Number(degree.dataset.localDegree)+(event.key==='ArrowUp'?-1:1)));
    render();
    field('result').querySelector('[aria-current]')?.focus();
  });
  root.addEventListener('click',event=>{
    const button = event.target.closest('[data-local-degree]');
    if (!button) return;
    cn.value = button.dataset.localDegree;
    if (button.dataset.prime) cp.value = button.dataset.prime;
    if (button.dataset.height) ch.value = button.dataset.height;
    render();
    if (!button.isConnected) field('result').querySelector('[aria-current]')?.focus();
  });
  render(false);
}
