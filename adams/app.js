import {replaceChartUrl} from './history.js';
import {mountChromatic, degreeLimit} from './chromatic.js';
import {mountExercises} from './examples.js';
import './family-navigation.js';
import {cellIndex, cellKey, chartSvg, chartValue, differentialPage, filtrationWindow, stemWindow, pageChange} from './chart.js';
import {mountComputations,save} from './compute-tools.js';
import {stableGroup, resultHtml} from './stems.js';
import {traceHtml,transition,stemLedger,mooreHtml,mooreSequence} from './trace.js';
import {mountExplorer} from './explorer.js';
import {tex,formula,marked} from './tex.js';

const el = id => document.getElementById(id);
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const sub = value => String(value).replace(/\d/g, n => '₀₁₂₃₄₅₆₇₈₉'[n]);
const state = {left: 0, bottom: 0, stem: 15, s: 1, page: 2, table: false};
let dataset, index;
mountExplorer(el('study'));
mountExercises(el('examples'));

function markSection() {
  for (const link of document.querySelectorAll('.ad-sections a')) {
    if (link.hash === location.hash) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
markSection();
window.addEventListener('hashchange', markSection);

function number(id) {
  const field = el(id);
  if (!field.reportValidity()) throw new Error('Check the input range.');
  return field.valueAsNumber;
}

function stops(max, length) {
  const values = [0];
  while (values.at(-1) + length < max) values.push(Math.min(values.at(-1) + length + 1, max - length));
  return values;
}

const vector = (indices, labels) => {
  if (indices === null) return 'unknown [NULL]';
  return indices.map(i => labels?.[i] ?? 'e_{'+i+'}').join(' + ') || '0';
};

function showRecord(cell, [base, level, diff]) {
  const n = cell[0], s = cell[1], operand = vector(base, cell[2]);
  if (level === 9000) return '<li>' + formula(operand) + ' · permanent cycle <small>(level 9000)</small></li>';
  const r = differentialPage(level);
  const outgoing = level > 5000;
  const [k, f] = outgoing ? [n - 1, s + r] : [n + 1, s - r];
  const other = index.get(cellKey(k, f));
  const partner = vector(diff, other?.[2]);
  const arrow = 'd' + sub(r);
  const target = (k >= 0 && k <= dataset.maxStem && f >= 0 && k + f <= dataset.maxT)
    ? '<button class="ad-link" data-jump="' + k + ',' + f + '">(' + k + ', ' + f + ')</button>'
    : '(' + k + ', ' + f + ') · outside chart';
  const equation = diff === null
    ? (outgoing ? formula(arrow+'('+operand+')')+' is undetermined' : formula(operand)+' · '+formula(arrow)+' preimage undetermined')
    : formula(outgoing ? arrow+'('+operand+') = '+partner : arrow+'('+partner+') = '+operand);
  return '<li><strong>' + equation + '</strong><br><small>' + (outgoing ? 'target ' : 'source ') + target + ' · level ' + level + '</small></li>';
}

const annotations = {
  '15,1': 'The differential on $h_4$ is the $j=4$ case of McCleary, Theorem 9.39.',
  '83,5': 'Burklund–Isaksen–Xu prove that $h_6g+h_2e_2$ survives, resolving the possible $d_9$ recorded here.',
  '84,4': 'Benson–Li, Theorem 1.4, identifies the nonzero $d_3$ on $f_2$ in this bidegree.',
  '85,26': 'Both adapted basis vectors are recorded as incoming $d_4$ boundaries. Their span therefore vanishes on $E_5$, including the row with unspecified preimage. The integral group calculation uses this additional boundary certificate.',
  '93,3': 'The relation $h_4^2h_6=h_5^3$ identifies the monomial basis element with the class in the $d_4$ theorem.',
  '126,2': 'The archive leaves $d_7(h_6^2)$ undetermined. Lin–Wang–Xu, Theorem 1.4, independently proves that $h_6^2$ survives to $E_\\infty$.',
};

function inspect() {
  const {stem:n, s, page} = state, t = n + s;
  const cell = index.get(cellKey(n, s));
  const inside = t <= dataset.maxT;
  const value = chartValue(cell, page);
  let html = '<h4>Stem ' + n + ' <span>·</span> '+tex('s='+s)+'</h4><p>Internal degree '+tex('t='+t)+'</p>';
  const label = inside ? (value === null ? 'undetermined' : value) : 'outside data';
  html += '<div class="ad-dimension">'+tex('\\dim E_{'+page+'}')+' <b>' + label + '</b></div>';
  if (cell) {
    html += '<h5>'+tex('E_2')+' monomial basis</h5><ol start="0">' + cell[2].map(name => '<li>' + formula(name) + '</li>').join('') + '</ol>';
    if (cell[4]) {
      const [incoming, outgoing, dimension] = cell[4];
      html += '<p>'+tex('\\dim E_3='+cell[2].length+'-'+outgoing+'-'+incoming+'='+dimension)+
        '<br><small>Subtract the outgoing and incoming ranks from the '+tex('E_2')+' dimension.</small></p>';
    }
    html += '<h5>Differential records</h5><ul class="ad-records">' + cell[3].map(record => showRecord(cell, record)).join('') + '</ul>';
  } else if (inside) html += '<p>'+tex('E_2')+' is zero here, so all subsequent pages vanish.</p>';
  const annotation = annotations[cellKey(n,s)];
  if (annotation) html += '<p class="ad-annotation">' + marked(annotation) + ' <a href="#adams-refs">Theorem and source</a></p>';
  el('ad-cell').innerHTML = html;
  el('ad-export-cell').disabled = !inside;
}

function draw() {
  const {left, bottom, page, table} = state;
  const r = el('ad-edges').checked ? page : -10000;
  const compare=page<dataset.lastPage&&el('ad-compare').checked;
  el('ad-compare').disabled=page===dataset.lastPage;
  el('ad-compare-key').hidden=!compare||table;
  el('ad-chart-cursor').hidden=table;
  el('ad-plot-page').innerHTML = tex('E_{'+page+'}');
  el('ad-chart').hidden = table;
  el('ad-axis').hidden = table;
  el('ad-table').hidden = !table;
  el('ad-table-switch').setAttribute('aria-pressed', String(table));
  el('ad-table-switch').textContent = table ? 'Chart view' : 'Table view';
  el('ad-chart').innerHTML = chartSvg(index, {...state, r, compare}, dataset.maxT);
  previewBidegree(state.stem,state.s);
  const plot = el('ad-chart');
  const focused = plot.querySelector('.selected');
  if (!focused) plot.querySelector('.ad-cell')?.setAttribute('tabindex','0');
  if (!table && focused && plot.scrollWidth > plot.clientWidth) {
    const offset = focused.getBoundingClientRect().left - plot.getBoundingClientRect().left;
    if (offset < 0 || offset + 28 > plot.clientWidth) plot.scrollLeft += offset - plot.clientWidth / 2;
  }
  if (table) {
    const rows = [];
    for (let n = left; n <= left + stemWindow; n++) for (let s = bottom; s <= bottom + filtrationWindow; s++) {
      const cell = index.get(cellKey(n, s));
      if (!cell) continue;
      const dim = chartValue(cell, page);
      rows.push('<tr><td><button class="ad-link" data-jump="' + n + ',' + s + '">' + n + '</button></td><td>' +
        s + '</td><td>' + (n + s) + '</td><td>' + (dim ?? '?') + '</td>' +
        (compare?'<td>'+(chartValue(cell,page+1)??'?')+'</td><td>'+(pageChange(cell,page).loss??'?')+'</td>':'')+'</tr>');
    }
    el('ad-table').innerHTML = marked('<table><caption>Bidegrees in this window with nonzero $E_2$</caption><thead><tr><th>stem</th><th>$s$</th><th>$t$</th><th>')+
      tex('\\dim E_{'+page+'}') + '</th>'+(compare?'<th>'+tex('\\dim E_{'+(page+1)+'}')+'</th><th>Dimension lost</th>':'')+'</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }
  inspect();
  el('trace-n').value = state.stem;
  el('trace-s').value = state.s;
  el('trace-r').value = state.page;
  el('trace-prev').disabled = state.page===2;
  el('trace-next').disabled = state.page===dataset.lastPage;
  el('trace-export').disabled = state.stem+state.s>dataset.maxT;
  el('trace-result').innerHTML = traceHtml(dataset,index,state.stem,state.s,state.page,vector);
  if (el('trace-ledger').dataset.stem !== String(state.stem)) {
    el('trace-ledger').innerHTML = stemLedger(dataset,state.stem);
    el('trace-ledger').dataset.stem = state.stem;
  }
}

function previewBidegree(n,s) {
  const {page}=state, cell=index.get(cellKey(n,s)), here='('+n+', '+s+')';
  const dimensions = n+s>dataset.maxT ? 'outside archive coverage' : 'dim E'+sub(page)+' = '+(chartValue(cell,page)??'?')+
    (page<dataset.lastPage?'  ·  dim E'+sub(page+1)+' = '+(chartValue(cell,page+1)??'?'):'');
  el('ad-chart-cursor').innerHTML=tex(here)+'  ·  '+(n+s>dataset.maxT?dimensions:dimensions.split('  ·  ').map(formula).join('  ·  '));
}

function selectCell(n, s, center = true) {
  state.stem = n;
  state.s = s;
  if (center) {
    for (const [key, control, value, max, span] of [
      ['left','ad-window',n,dataset.maxStem,stemWindow], ['bottom','ad-height',s,dataset.maxT,filtrationWindow],
    ]) {
      if (value < state[key] || value > state[key] + span) state[key] = stops(max, span).find(x => x <= value && x + span >= value);
      el(control).value = state[key];
    }
  }
  el('ad-stem').value = n;
  el('ad-s').value = s;
  const url = new URL(location.href);
  for (const [key,value] of [['stem',n],['s',s],['page',state.page]]) url.searchParams.set(key, value);
  replaceChartUrl(url);
  draw();
}

async function initChart() {
  const response = await fetch(new URL('./sphere.json', import.meta.url));
  if (!response.ok) throw new Error('HTTP ' + response.status);
  dataset = await response.json();
  index = cellIndex(dataset);
  const stemsReady=initStems().catch(error => {el('stem-result').textContent = 'Could not load the integral table · ' + error.message;});
  const fields = [['ad-window',dataset.maxStem,stemWindow,'left'],['ad-height',dataset.maxT,filtrationWindow,'bottom']];
  for (const [id,max,length,key] of fields) {
    el(id).innerHTML = stops(max, length).map(n => '<option value="' + n + '">' + n + '–' + (n + length) + '</option>').join('');
    el(id).onchange = () => {
      state[key] = Number(el(id).value);
      const first = dataset.cells.find(([n,s]) => n >= state.left && n <= state.left + stemWindow && s >= state.bottom && s <= state.bottom + filtrationWindow);
      selectCell(first?.[0] ?? state.left, first?.[1] ?? state.bottom, false);
    };
  }
  el('ad-coverage').innerHTML = 'v' + esc(dataset.version.replace(/^v/,''))+' · '+tex('0\\le t-s\\le '+dataset.maxStem)+
    ' · '+tex('t\\le '+dataset.maxT)+' · occupied '+tex('E_2')+' bidegrees · '+dataset.cells.length.toLocaleString('en-US')+'. Hatching marks positions beyond the source data.';
  el('ad-go').onclick = () => {
    if (el('ad-stem').reportValidity() && el('ad-s').reportValidity()) selectCell(number('ad-stem'), number('ad-s'));
  };
  el('ad-page').onchange = () => {state.page = Number(el('ad-page').value); selectCell(state.stem,state.s);};
  el('ad-edges').onchange = draw;
  el('ad-compare').onchange = draw;
  for (const type of ['pointerover','focusin']) el('ad-chart').addEventListener(type,event=>{
    const mark=event.target.closest('[data-n]');
    if(mark) previewBidegree(Number(mark.dataset.n),Number(mark.dataset.s));
  });
  for (const type of ['pointerout','focusout']) el('ad-chart').addEventListener(type,()=>previewBidegree(state.stem,state.s));
  function step(n,s,r) {
    state.page = r;
    el('ad-page').value = r;
    selectCell(n,s);
  }
  el('trace-run').onclick = () => {
    if (el('trace-n').reportValidity() && el('trace-s').reportValidity()) step(number('trace-n'),number('trace-s'),Number(el('trace-r').value));
  };
  el('trace-r').onchange = el('trace-run').onclick;
  el('trace-prev').onclick = ()=>step(state.stem,state.s,state.page-1);
  el('trace-next').onclick = ()=>step(state.stem,state.s,state.page+1);
  el('page-trace').onclick = event => {
    const chosen = event.target.closest('[data-step]');
    if (chosen) step(...chosen.dataset.step.split(',').map(Number));
  };
  const traceExport = () => {
    const cell = index.get(cellKey(state.stem,state.s));
    return Array.from({length:11},(_,i)=>{
      const r = i+2;
      return {r, source:[state.stem+1,state.s-r], target:[state.stem-1,state.s+r], localBasis:cell?.[2]??[],
        sourceBasis:index.get(cellKey(state.stem+1,state.s-r))?.[2]??null,
        targetBasis:index.get(cellKey(state.stem-1,state.s+r))?.[2]??null,
        ...Object.fromEntries(dataset.traceFields.map((key,j)=>[key,transition(dataset,cell,r)[j]]))};
    });
  };
  el('trace-export').onclick = () => save('adams-trace-'+state.stem+'-'+state.s+'.json',
    {source:dataset.source,version:dataset.version,stem:state.stem,s:state.s,transitions:traceExport()});
  el('ad-table-switch').onclick = () => {state.table = !state.table; draw();};
  function pick(event) {
    const mark = event.target.closest('[data-n], [data-jump]');
    if (!mark) return;
    const pair = mark.dataset.jump ? mark.dataset.jump.split(',') : [mark.dataset.n,mark.dataset.s];
    selectCell(...pair.map(Number));
  }
  el('sphere-chart').addEventListener('click', pick);
  el('ad-chart').onkeydown = event => {
    const mark = event.target.closest('[data-n]');
    if (!mark) return;
    const moves = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]};
    if (moves[event.key]) {
      event.preventDefault();
      const [dx,dy] = moves[event.key];
      let n = Number(mark.dataset.n) + dx, s = Number(mark.dataset.s) + dy;
      while (n >= state.left && n <= state.left + stemWindow && s >= state.bottom && s <= state.bottom + filtrationWindow) {
        const next = el('ad-chart').querySelector('[data-n="' + n + '"][data-s="' + s + '"]');
        if (next) { selectCell(n,s); el('ad-chart').querySelector('.selected')?.focus(); break; }
        n += dx; s += dy;
      }
    } else if (event.key === ' ' || event.key === 'Enter') {event.preventDefault(); pick(event);}
  };
  el('ad-export-cell').onclick = () => {
    const cell = index.get(cellKey(state.stem,state.s)) ?? [state.stem,state.s,[],[],[0,0,0],Array(10).fill(0),[],[]];
    save('sphere-' + state.stem + '-' + state.s + '.json', {source:dataset.source, version:dataset.version,
      fields:dataset.fields.slice(0,7), record:cell.slice(0,7), selectedPage:state.page, dimension:chartValue(cell,state.page),
      transitions:traceExport(),literature:annotations[cellKey(state.stem,state.s)]});
  };
  const params = new URLSearchParams(location.search);
  const param = (key, fallback, min, max) => {
    const raw = params.get(key);
    const v = Number(raw);
    return raw && /^\d+$/.test(raw) && v >= min && v <= max ? v : fallback;
  };
  state.page = param('page',2,2,dataset.lastPage);
  el('ad-page').value = state.page;
  selectCell(param('stem',15,0,dataset.maxStem), param('s',1,0,dataset.maxT));
  await stemsReady;
}

async function initStems() {
  const response = await fetch(new URL('./stable-stems.json',import.meta.url));
  if (!response.ok) throw new Error('HTTP '+response.status);
  const table = await response.json();
  try { mountChromatic(el('chromatic'),table,dataset); }
  catch (error) { el('chromatic-result').textContent = 'Could not load the comparison · '+error.message; }
  function renderMoore() {
    if (el('moore-n').reportValidity() && el('moore-m').reportValidity()) {
      el('moore-result').innerHTML = mooreHtml(mooreSequence(number('moore-n'),number('moore-m'),table,dataset));
    }
  }
  el('moore-run').onclick = renderMoore;
  const params = new URLSearchParams(location.search);
  const degree = params.get('moore');
  const multiplier = params.get('multiplier');
  if (multiplier && /^\d+$/.test(multiplier) && Number(multiplier)>=2 && Number(multiplier)<=1000) el('moore-m').value=Number(multiplier);
  if (degree && /^\d+$/.test(degree) && Number(degree)<=90) el('moore-n').value=Number(degree);
  renderMoore();
  let current;
  function calculate(n) {
    try {current = stableGroup(n,table,dataset);}
    catch (error) {
      current = null;
      el('stem-result').textContent = error.message;
      el('stem-export').disabled = true;
      return;
    }
    el('stem-n').value = n;
    const result = el('stem-result');
    const expanded = [...result.querySelectorAll('details[open]')].map(item=>item.dataset.method);
    result.innerHTML = resultHtml(current);
    for(const item of result.querySelectorAll('details[data-method]')) item.open=expanded.includes(item.dataset.method);
    if (Math.abs(n)<=degreeLimit) {
      const link=document.createElement('a');
      link.className='stem-chart-link';
      link.href='?cn='+n+'#chromatic';
      link.dataset.compareDegree=n;
      link.textContent='Compare local groups in degree '+n;
      result.append(document.createElement('br'),link);
    }
    el('stem-export').disabled = false;
    document.querySelectorAll('[data-example-stem]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.exampleStem)===n)));
    document.querySelectorAll('[data-order-stem]').forEach(link=>link.classList.toggle('active',Number(link.dataset.orderStem)===n));
    const url = new URL(location.href);
    url.searchParams.set('n',n);
    replaceChartUrl(url);
  }
  const input = el('stem-n');
  input.addEventListener('input',()=>{el('stem-export').disabled=true;});
  function submit() {if(input.reportValidity()) calculate(input.valueAsNumber);}
  el('stem-run').onclick = submit;
  document.querySelector('.stem-plot').onclick = event => {
    const link = event.target.closest('[data-order-stem]');
    if (link) {event.preventDefault(); calculate(Number(link.dataset.orderStem));}
  };
  input.onkeydown = event => {if(event.key==='Enter') submit();};
  el('stem-export').onclick = () => save('stable-stem-'+current.n+'.json',current);
  el('stable-stems').onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const comparison = event.target.closest('[data-compare-degree]');
    if (comparison) {
      event.preventDefault();
      const degree=el('chromatic-degree');
      degree.value=comparison.dataset.compareDegree;
      degree.dispatchEvent(new Event('change'));
      location.hash='chromatic';
      return;
    }
    const button = event.target.closest('[data-example-stem],[data-view-stem]');
    if (!button) return;
    if (button.hasAttribute('data-example-stem')) calculate(Number(button.dataset.exampleStem));
    else {
      const n = Number(button.dataset.viewStem);
      const cell = dataset.cells.find(c=>c[0]===n);
      state.page=2;
      el('ad-page').value=2;
      selectCell(n, cell?.[1] ?? 0);
    }
  };
  const requested = new URLSearchParams(location.search).get('n');
  calculate(requested && /^-?\d+$/.test(requested) ? Number(requested) : 7);
  el('chromatic').addEventListener('click', event=>{
    const link=event.target.closest('a[data-integral]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    calculate(Number(link.dataset.integral));
    location.hash='stable-stems';
  });
}

// The browser resolves fragments before the trace and the two data tables have
// their final height. Keep an incoming link on its section unless the reader moved.
const landingHash=location.hash;
const section=el(landingHash.slice(1));
const tracking=new AbortController();
let align=section?.closest('.adams') && performance.getEntriesByType('navigation')[0]?.type==='navigate';
for(const event of ['wheel','touchstart','pointerdown','keydown','hashchange']) {
  window.addEventListener(event,()=>{align=false;},{passive:true,once:true,signal:tracking.signal});
}
Promise.allSettled([
  initChart().catch(error => {el('ad-coverage').textContent = 'Could not load chart data · ' + error.message;}),
  mountComputations(document, () => index).loadMassProg(),
  document.readyState==='complete' ? null : new Promise(resolve=>window.addEventListener('load',resolve,{once:true})),
]).then(()=>document.fonts.ready).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
  tracking.abort();
  if(align && location.hash===landingHash) section.scrollIntoView({block:'start',behavior:'instant'});
})));
