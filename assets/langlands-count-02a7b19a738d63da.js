// Good reduction of y² = x³ − x. No requests, dependencies, or stored inputs.
export const primeLimit = 997;

export function countCurve(p) {
  const invalid = () => {throw new RangeError('Choose a prime number from 2 through '+primeLimit+'.');};
  if (!Number.isInteger(p) || p<2 || p>primeLimit) invalid();
  for (let k=2;k*k<=p;k++) if (p%k===0) invalid();
  // The minimal discriminant is 64. Do not apply a smooth fiber formula at 2.
  if (p===2) return {p,good:false,reduction:'additive',polynomial:[1]};

  // The largest product is below 10^9. A square has at most two roots.
  const roots=new Uint8Array(p);
  for (let y=0;y<p;y++) roots[y*y%p]++;
  const fibers=[0,0,0];
  for (let x=0;x<p;x++) fibers[roots[(x*x*x-x)%p]]++;
  const points=1+fibers[1]+2*fibers[2];
  const trace=p+1-points;
  const trace2=trace*trace-2*p;
  return {p,good:true,fibers,points,trace,polynomial:[1,-trace||0,p],
    trace2,points2:p*p+1-trace2,coefficient2:trace*trace-p};
}

// The sole input to the markup below is a validated small prime.
export function countMarkup(prime) {
  const c=countCurve(prime);
  if (!c.good) return '<p><strong>Bad reduction at 2.</strong> The reduced cubic has a cusp at (1, 0). '+
    'Reduction is additive and the local factor is 1. The good-reduction polynomial does not apply.</p>';
  const {p,fibers:[none,one,two],points,trace,polynomial,points2,trace2,coefficient2}=c;
  const signed=n=>String(n).replace('-','−');
  const b=polynomial[1];
  const linear=b?'<mo>'+(b>0?'+':'−')+'</mo><mn>'+Math.abs(b)+'</mn><mi>T</mi>':'';
  const factor='<math xmlns="http://www.w3.org/1998/Math/MathML"><mrow><msub><mi>P</mi><mn>'+p+
    '</mn></msub><mo>(</mo><mi>T</mi><mo>)</mo><mo>=</mo><mn>1</mn>'+linear+
    '<mo>+</mo><mn>'+p+'</mn><msup><mi>T</mi><mn>2</mn></msup></mrow></math>';
  return '<p>For the '+p+' possible inputs, the numbers giving zero, one and two solutions are '+
    none+', '+one+' and '+two+', respectively. Including the point at infinity gives '+
    '1 + '+one+' + 2 × '+two+' = <strong>'+points+' points</strong>.</p>'+
    '<p>The trace is '+p+' + 1 − '+points+' = <strong>'+signed(trace)+'</strong>. '+
    'The denominator of the Euler factor is '+factor+'.</p>'+
    '<p>Over the field with '+p*p+' elements the trace becomes '+signed(trace2)+', giving '+
    points2+' points. The Fourier coefficient at '+p*p+' is '+signed(coefficient2)+'.</p>';
}

export function mountCount(root=document) {
  const field=root.querySelector('#ll-prime');
  if (!field) return;
  const result=root.querySelector('#ll-result'), link=root.querySelector('#ll-link');
  const shortcuts=root.querySelectorAll('[data-ll-prime]');
  const initial=new URL(location.href).searchParams.get('prime');
  if (initial!==null && /^\d{1,3}$/.test(initial)) field.value=initial;
  function render(save=true) {
    const p=field.valueAsNumber;
    try {
      result.innerHTML=countMarkup(p);
    } catch(error) {
      if (!(error instanceof RangeError)) throw error;
      result.textContent=error.message;
      field.setAttribute('aria-invalid','true');
      link.removeAttribute('href');
      shortcuts.forEach(b=>b.setAttribute('aria-pressed','false'));
      return;
    }
    field.removeAttribute('aria-invalid');
    shortcuts.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.llPrime)===p)));
    const target=new URL('#good-reduction',location.href);
    target.searchParams.set('prime',String(p));
    link.href=target.href;
    if (save) {
      try {history.replaceState(history.state,'',target.href);}
      catch { /* The explicit link still works in restricted contexts. */ }
    }
  }
  field.addEventListener('input',()=>render());
  field.addEventListener('keydown',event=>{
    if (event.key==='Enter') {event.preventDefault();render();}
  });
  root.querySelector('#ll-calculate').addEventListener('click',()=>render());
  for (const button of shortcuts) button.addEventListener('click',()=>{
    field.value=button.dataset.llPrime;
    render();
  });
  render(false);
}

mountCount();
