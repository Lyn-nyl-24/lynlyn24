import {tex,marked} from './tex.js';
import {primes} from './chromatic.js';
import {replaceChartUrl} from './history.js';

// Bounded teaching examples. Exponents and monomial counts are exact integers.
// Coefficients of BP<h> use Z_(p); K(h) is the periodic F_p theory.
export function examples({p,h,j,f,r}) {
  const between=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
  if (!primes.includes(p)||!between(h,1,8)||!between(j,-128,128)||!between(f,1,4)||!between(r,1,8))
    throw new RangeError('Choose a listed prime and integers in the displayed ranges.');
  const period=2n*(BigInt(p)**BigInt(h)-1n);
  const rem=(BigInt(j)%period+period)%period;
  const monomials=[];
  // Solve sum_i 2(p^i - 1) e_i = j, trying nonnegative powers only.
  function expand(i,left,powers) {
    if (!left) {monomials.push(powers);return;}
    if (i>h) return;
    const d=2*(p**i-1);
    if (d>left) return;
    for (let e=0;e*d<=left;++e) expand(i+1,left-e*d,[...powers,e]);
  }
  if (j>=0) expand(1,j,[]);
  const q=p**f;
  const index=j>0 && j%2 ? (j+1)/2 : null;
  const order=index===null?null:BigInt(q)**BigInt(index)-1n;
  return {p,h,j,f,r,q,period:String(period),rem:String(rem),monomials,
    moravaRank:Number(rem===0n),mooreRank:Number(rem===0n||rem===1n),
    fieldIndex:index,fieldOrder:order===null?null:String(order),
    sigmaPower:j>=0&&j%2===0?j/2:null,
    tcOrder:j===0||j===-1?String(BigInt(p)**BigInt(r)):'1'};
}

function power(v,e) {return e===0?'1':e===1?String(v):v+'^{'+e+'}';}
function monomial(exponents) {
  return exponents.map((e,i)=>e?power('v_{'+(i+1)+'}',e):'').join('')||'1';
}

export function workedSteps(m) {
  const {p,h,j,f,r,q,period,rem,monomials,fieldIndex:i,fieldOrder:order,sigmaPower:s}=m;
  const line='\\mathbb F_{'+p+'}', cyclic=a=>a==='1'?'0':'\\mathbb Z/'+a;
  const field=j===0?'\\mathbb Z':!i?'0':order.length>10?'\\mathbb Z/('+power(q,i)+'-1)':cyclic(order);
  const basis=monomials.slice(0,10).map(v=>tex(monomial(v))).join(', ');
  const fp=tex(line);
  const fieldExplanation=i?'Write '+tex('j=2i-1')+', so '+tex('i='+i)+'. The cyclic order is '+
    tex(power('q',i)+'-1')+' = <code>'+order+'</code>. '+
    (order==='1'?'The order-one group is trivial.':'This order is prime to '+tex('p')+'.'):
    j===0?'Dimension classifies finite vector spaces up to isomorphism. Group completion gives the integers.':
    j<0?'We use connective algebraic K-theory. Negative homotopy groups vanish.':'Quillen’s theorem gives zero in every positive even degree.';
  const contribution=rem==='0'?'the bottom cell contributes':rem==='1'?'the suspended cell contributes':'neither cell contributes';
  return [
    [tex('\\pi_{'+j+'}\\mathrm{BP}\\langle '+h+'\\rangle')+' has rank '+monomials.length,
      'Over '+tex('\\mathbb Z_{('+p+')}')+' count monomials in '+tex(h===1?'v_1':'v_1,\\ldots,v_{'+h+'}')+
      ' of degree '+j+'. Each exponent is nonnegative and '+tex('|v_i|=2('+p+'^i-1)')+'. '+
      (basis?(monomials.length>10?'First ten monomials are ':'A basis is ')+basis+'.':'There are no solutions.')],
    [tex('K('+h+')_{'+j+'}\\cong '+(m.moravaRank?line:'0'))+' and '+tex('K('+h+')_{'+j+'}M('+p+')\\cong '+(m.mooreRank?line:'0')),
      'The period '+tex('2('+power(p,h)+'-1)')+' is '+period+'. The residue of '+j+' is '+rem+
      '. A Laurent monomial in '+tex('v_{'+h+'}')+' occurs in residue zero. In the Moore cofiber, multiplication by '+p+' acts by zero. Read residues zero and one in the exact sequence. Here '+contribution+'.'],
    [tex('K_{'+j+'}(\\mathbb F_{'+q+'})\\cong '+field),
      'For the finite field take '+tex('q='+power(p,f)+(f===1?'':'='+q))+'. '+fieldExplanation],
    [tex('\\pi_{'+j+'}\\operatorname{THH}(\\mathbb F_{'+p+'})\\cong '+(s===null?'0':line)),
      'Over the prime field '+fp+', Bökstedt’s polynomial generator has degree two. '+
        (s===null?'No nonnegative power has the requested degree.':'The basis element is '+tex(power('\\sigma',s))+'.')],
    [tex('\\pi_{'+j+'}(\\operatorname{TC}(\\mathbb F_{'+p+'})/'+power(p,r)+')\\cong '+cyclic(m.tcOrder)),
      'Take the cofiber of multiplication by '+tex(power(p,r))+'. Frobenius acts as the identity on the length-'+r+
      ' Witt vectors of '+fp+'. The kernel in degree zero and cokernel in degree minus one are each '+tex('\\mathbb Z/'+power(p,r))+
      '. The other groups vanish.']
  ];
}

export function exampleMarkup(model) {
  return workedSteps(model).map(([answer,work])=>'<details><summary>'+answer+'</summary><p>'+work+'</p></details>').join('');
}

const initial={p:3,h:2,j:16,f:1,r:2};
const presets=[[16,3,2,1,2,'Two generators'],[17,3,2,1,2,'Moore cell'],[3,2,1,2,1,'Four-element field'],[-1,3,1,1,2,'Negative degree']];
const fields={j:'Degree',p:'Prime',h:'Height',f:'Field degree',r:'Witt length'};
export function exerciseSection() {
  const range=n=>Array.from({length:n},(_,i)=>i+1);
  const options={p:primes,h:range(8),f:range(4),r:range(8)};
  return '<section class="ad-section ad-prose" id="examples"><h2>One degree, five calculations</h2>'+
    marked('<p>Choose a degree $j$ and a prime $p$. Open a result to see the calculation. Height $h$ controls the first two results. Only algebraic K-theory uses the field extension of degree $f$, and only TC uses the Witt length $r$.</p>')+
    '<div class="ad-bar" role="group" aria-label="Coefficient inputs">'+Object.entries(fields).map(([key,label])=>'<label><span>'+label+' '+tex(key)+'</span>'+
      (key==='j'?'<input type="number" name="j" min="-128" max="128" value="16" required>':
      '<select name="'+key+'">'+options[key].map(v=>'<option'+(v===initial[key]?' selected':'')+'>'+v+'</option>').join('')+'</select>')+'</label>').join('')+
    '<button type="button" class="ad-run">Calculate</button></div>'+
    '<p class="trace-examples">Try '+presets.map((row,i)=>'<button type="button" class="ad-link" data-case="'+i+'">'+row[5]+'</button>').join(' ')+'</p>'+
    '<div data-answers>'+exampleMarkup(examples(initial))+'</div>'+
    '<p><a data-share href="#examples">Link to these results</a> · <a href="#classical-methods">Stable stems and BP</a> · <a href="#modern-methods">Formal groups, J and the trace</a></p>'+
    '<details><summary>Conventions and sources</summary>'+
    marked('<p>We work with $p$-local truncated Brown–Peterson coefficients, periodic Morava K-homology, connective algebraic K-theory and absolute THH. Here $K(h)_j$ denotes coefficients at a point. For the localized sphere use <a href="#chromatic">the local calculation</a>.')+
    ' All ranks count homogeneous basis elements. The degree window runs from −128 to 128.</p>'+
    '<p><a href="https://www.sas.rochester.edu/mth/sites/doug-ravenel/otherpapers/Talbot24.pdf#page=4">Talbot notes, p. 4</a> · '+
    '<a href="https://sanathdevalapurkar.github.io/files/iap-2018.pdf#page=6">Devalapurkar, pp. 6–7</a> · '+
    '<a href="https://annals.math.princeton.edu/1972/96-3/p07">Quillen, finite fields</a> · '+
    '<a href="https://arxiv.org/pdf/1110.5851v2#page=10">Clausen, prime-to-p consequence</a> · '+
    '<a href="https://sanathdevalapurkar.github.io/files/thh-Xn.pdf#page=3">Bökstedt periodicity</a> · '+
    '<a href="https://arxiv.org/pdf/1803.10897v2#page=8">Clausen–Mathew–Morrow, Lemma 2.5</a> and '+
    '<a href="https://arxiv.org/pdf/1803.10897v2#page=53">Example 6.8</a></p></details></section>';
}

export function mountExercises(root) {
  const form=root.querySelector('.ad-bar'), answers=root.querySelector('[data-answers]');
  const share=root.querySelector('[data-share]'), params=new URLSearchParams(location.search);
  const keys=Object.keys(fields);
  for (const k of keys) {
    const field=form.querySelector('[name="'+k+'"]'), raw=params.get('ex'+k);
    if (raw && /^-?\d{1,3}$/.test(raw)) field.value=String(Number(raw));
    if (!field.value || !field.validity.valid) field.value=String(initial[k]);
  }
  function render(update=true) {
    if (![...form.querySelectorAll('input,select')].every(field=>field.reportValidity())) return;
    const args=Object.fromEntries(keys.map(k=>[k,Number(form.querySelector('[name="'+k+'"]').value)]));
    const model=examples(args), results=workedSteps(model);
    // Patch the text in place so details, focus and reading position survive input.
    [...answers.children].forEach((row,i)=>{
      row.querySelector('summary').innerHTML=results[i][0];
      row.querySelector('p').innerHTML=results[i][1];
    });
    for(const button of root.querySelectorAll('[data-case]')) {
      button.setAttribute('aria-pressed',String(keys.every((k,i)=>presets[Number(button.dataset.case)][i]===args[k])));
    }
    const here=new URL(location.href), target=new URL('#examples',location.href);
    target.search='';
    for(const key of keys) {
      here.searchParams.set('ex'+key,args[key]);
      target.searchParams.set('ex'+key,args[key]);
    }
    share.href=target.href;
    if (update) replaceChartUrl(here);
  }
  form.querySelector('button').onclick=()=>render();
  form.onkeydown=event=>{if(event.key==='Enter' && event.target.type==='number') render();};
  form.oninput=()=>share.removeAttribute('href');
  form.onchange=()=>render();
  root.addEventListener('click',event=>{
    const button=event.target.closest('[data-case]');
    if (!button) return;
    keys.forEach((k,i)=>{form.querySelector('[name="'+k+'"]').value=presets[Number(button.dataset.case)][i];});
    render();
  });
  render(false);
}
