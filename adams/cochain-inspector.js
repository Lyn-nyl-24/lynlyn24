import {cobarCochainEvaluator} from './cobar.js';
import {tex, notation} from './tex.js';

const pageSize = 6;
export const cobarWordTex = word => word === '[]' ? '1' : notation(word).replaceAll(' | ', '\\mid ');
const numbers = terms => terms.map(i => i + 1).join(' + ') || '0';

export function parseCochainIndices(input, dimension) {
  const value = input.trim();
  if (!value || value === '0') return [];
  if (!/^[1-9]\d*(?:\s*[,+]\s*[1-9]\d*)*$/.test(value)) {
    throw new RangeError('Use basis numbers separated by + or commas. Enter 0 for the zero cochain.');
  }
  const terms = value.split(/[,+]/).map(term => Number(term) - 1);
  if (terms.some(i => !Number.isSafeInteger(i) || i >= dimension)) {
    throw new RangeError(dimension ? 'Choose a basis number from 1 through '+dimension+'.' : 'This cochain space has only the zero cochain.');
  }
  return terms;
}

// Separate MathML terms let long sums wrap. Page the complete expansion of a
// large vector so inspecting one column never typesets the entire chain group.
function expression(label, indices, words) {
  const terms = document.createElement('div');
  terms.className = 'cochain-expression';
  const render = start => {
    const prefix = start ? '\\cdots +' : label + '=';
    const part = indices.slice(start, start + pageSize);
    terms.innerHTML = '<span>'+tex(prefix)+'</span>' +
      (part.length ? part.map((i, j) => '<span>'+tex((j ? '+' : '')+cobarWordTex(words[i]))+'</span>').join(' ') : tex('0')) +
      (start + part.length < indices.length ? '<span>'+tex('+\\cdots')+'</span>' : '');
  };
  render(0);
  if (indices.length <= pageSize) return terms;
  const row = document.createElement('div');
  const picker = document.createElement('select');
  picker.setAttribute('aria-label','Terms of '+label);
  for (let start=0; start<indices.length; start+=pageSize) {
    picker.add(new Option('Terms '+(start+1)+'–'+Math.min(start+pageSize,indices.length)+' of '+indices.length,start));
  }
  picker.onchange = () => render(Number(picker.value));
  row.append(picker,terms);
  return row;
}

export function mountCochainInspector(container, result) {
  const [before, middle, after] = result.basis;
  const evaluate = cobarCochainEvaluator(result);
  let calculation=null;
  const exampleWord = result.product?.word ?? (result.s === 2 && result.t === 3 ? '[ξ₁^2 | ξ₁]' : null);
  const example = middle.indexOf(exampleWord);
  let selected = example >= 0 ? [example] : result.representatives[0] ?? (middle.length ? [0] : []);
  let offset = Math.floor((selected[0] ?? 0) / pageSize) * pageSize;
  container.classList.add('cobar-cochain');
  container.innerHTML = '<h4>Evaluate a cochain '+tex('x\\in C^{'+result.s+','+result.t+'}')+'</h4>'+
    '<div class="cochain-edit"><label>Basis indices <input type="text" data-cochain-input spellcheck="false" autocomplete="off"></label> '+
    '<button type="button" data-cochain-evaluate>Evaluate</button></div>'+
    '<p class="cochain-hint">Add basis numbers with +. Repeated terms cancel. Enter 0 for the zero cochain.</p>'+
    '<details class="cochain-basis"><summary>Basis words ('+middle.length+')</summary>'+
    '<div data-cochain-words></div><div class="cochain-pager" data-cochain-pager>'+
    '<button type="button" data-cochain-prev aria-label="Previous basis words">Previous</button> '+
    '<span data-cochain-range></span> <button type="button" data-cochain-next aria-label="Next basis words">Next</button></div></details>'+
    '<div class="cochain-output" data-cochain-output aria-live="polite"></div>';
  const part = key => container.querySelector('[data-cochain-'+key+']');
  const input=part('input'), output=part('output'), words=part('words');
  input.value = numbers(selected);
  part('pager').hidden = middle.length <= pageSize;
  function markSelected() {
    for (const check of words.querySelectorAll('input')) check.checked=selected.includes(Number(check.value));
  }
  function showWords() {
    const end = Math.min(offset + pageSize,middle.length);
    words.innerHTML = middle.slice(offset,end).map((word,i) => '<label><input type="checkbox" value="'+(offset+i)+'"> '+
      tex('e_{'+(offset+i+1)+'}='+cobarWordTex(word))+'</label>').join('') || tex('C^{'+result.s+','+result.t+'}=0');
    part('range').textContent = (offset + 1)+'–'+end+' / '+middle.length;
    part('prev').disabled = offset === 0;
    part('next').disabled = end === middle.length;
    markSelected();
  }
  function showValue(value) {
    const headline = document.createElement('strong');
    const kind = value.status;
    headline.textContent = kind === 'noncycle' ? 'Nonzero differential' : kind === 'boundary' ? 'Zero cohomology class' : 'Nonzero cohomology class';
    output.dataset.status = kind;
    output.replaceChildren(headline,expression('x',value.terms,middle),expression('d x',value.differential,after));
    if (kind === 'noncycle') return;
    const coordinates = document.createElement('div');
    coordinates.innerHTML = tex('[x]='+ (value.coordinates.map(i => '[z_{'+(i+1)+'}]').join('+') || '0'));
    output.append(coordinates);
    if (value.coordinates.length) {
      output.append(expression(value.coordinates.map(i => 'z_{'+(i+1)+'}').join('+'),value.representative,middle));
    }
    if (value.preimage.length || kind === 'boundary') {
      output.append(expression('y',value.preimage,before));
      const certificate = document.createElement('div');
      certificate.innerHTML = tex('x='+value.coordinates.map(i => 'z_{'+(i+1)+'}+').join('')+'d y');
      output.append(certificate);
    }
  }
  function run(terms) {
    const value = evaluate(terms);
    calculation=value;
    selected = value.terms;
    input.removeAttribute('aria-invalid');
    markSelected();
    showValue(value);
  }
  function read() {
    try { return parseCochainIndices(input.value,middle.length); }
    catch(error) {
      calculation=null;
      input.setAttribute('aria-invalid','true');
      output.dataset.status = 'invalid';
      output.textContent = error.message;
      return null;
    }
  }
  function submit() {
    const terms = read();
    if (terms) run(terms);
  }
  part('evaluate').onclick = submit;
  input.onkeydown = event => {
    if(event.key === 'Enter') {event.preventDefault();submit();}
  };
  input.oninput = () => {
    calculation=null;
    input.removeAttribute('aria-invalid');
    output.removeAttribute('data-status');
    output.textContent = 'Press Enter or Evaluate to apply this cochain.';
  };
  words.onchange = event => {
    const check = event.target.closest('input[type=checkbox]');
    if (!check) return;
    const entered = read();
    if (!entered) {markSelected();return;}
    const terms = new Set();
    for (const i of entered) if (!terms.delete(i)) terms.add(i);
    const i = Number(check.value);
    if (check.checked) terms.add(i); else terms.delete(i);
    run([...terms]);
    input.value = numbers(selected);
  };
  part('prev').onclick = () => {offset-=pageSize;showWords();};
  part('next').onclick = () => {offset+=pageSize;showWords();};
  showWords();
  run(selected);
  return {focus:() => input.focus(),getCalculation:() => calculation};
}
