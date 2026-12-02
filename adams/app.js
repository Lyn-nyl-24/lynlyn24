import {cellIndex, cellKey, chartSvg, chartValue, differentialPage, filtrationWindow, stemWindow, pageChange} from './chart.js';
import {computeCobar} from './cobar.js';
import {computeResolution, modules} from './upstream/resolution.js';
import {stableGroup, resultHtml} from './stems.js';
import {traceHtml,transition,stemLedger,mooreHtml,mooreSequence} from './trace.js';
import {mountExplorer} from './explorer.js';
import {tex,formula,marked} from './tex.js';

const el = id => document.getElementById(id);
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const sub = value => String(value).replace(/\d/g, n => '₀₁₂₃₄₅₆₇₈₉'[n]);
const state = {left: 0, bottom: 0, stem: 15, s: 1, page: 2, table: false};
let dataset, index, cobarResult, resolutionResult, running;
mountExplorer(el('study'));

function save(name, data) {
  const object = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], {type: 'application/json'}));
  const link = document.createElement('a');
  link.href = object;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(object), 1500);
}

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
  history.replaceState(null, '', url);
  draw();
}

async function initChart() {
  const response = await fetch(new URL('./sphere.json', import.meta.url));
  if (!response.ok) throw new Error('HTTP ' + response.status);
  dataset = await response.json();
  index = cellIndex(dataset);
  initStems().catch(error => {el('stem-result').textContent = 'Could not load the integral table · ' + error.message;});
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
}

async function initStems() {
  const response = await fetch(new URL('./stable-stems.json',import.meta.url));
  if (!response.ok) throw new Error('HTTP '+response.status);
  const table = await response.json();
  function renderMoore() {
    if (el('moore-n').reportValidity() && el('moore-m').reportValidity()) {
      el('moore-result').innerHTML = mooreHtml(mooreSequence(number('moore-n'),number('moore-m'),table,dataset));
    }
  }
  el('moore-run').onclick = renderMoore;
  const degree = new URLSearchParams(location.search).get('moore');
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
    el('stem-result').innerHTML = resultHtml(current);
    el('stem-export').disabled = false;
    document.querySelectorAll('[data-example-stem]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.exampleStem)===n)));
    document.querySelectorAll('[data-order-stem]').forEach(link=>link.classList.toggle('active',Number(link.dataset.orderStem)===n));
    const url = new URL(location.href);
    url.searchParams.set('n',n);
    history.replaceState(null,'',url);
  }
  const input = el('stem-n');
  function submit() {if(input.reportValidity()) calculate(input.valueAsNumber);}
  el('stem-run').onclick = submit;
  document.querySelector('.stem-plot').onclick = event => {
    const link = event.target.closest('[data-order-stem]');
    if (link) {event.preventDefault(); calculate(Number(link.dataset.orderStem));}
  };
  input.onkeydown = event => {if(event.key==='Enter') submit();};
  el('stem-export').onclick = () => save('stable-stem-'+current.n+'.json',current);
  el('stable-stems').onclick = event => {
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
}

const examples = {boundary:[2,3,[1,0]],square:[2,4,[1,1]],sigma:[1,8,[3]],unit:[0,0,[]]};
el('ad-example').onchange = () => {
  const preset = examples[el('ad-example').value];
  if (preset) {el('cobar-s').value = preset[0]; el('cobar-t').value = preset[1];}
};
for (const id of ['cobar-s','cobar-t']) el(id).oninput = () => {el('ad-example').value = 'custom';};
el('ad-calculate').onclick = () => {
  cobarResult = null;
  el('ad-export-cobar').hidden = true;
  try {
    const s = number('cobar-s'), t = number('cobar-t');
    const result = computeCobar(s,t,examples[el('ad-example').value]?.[2] ?? null);
    const [prev,mid,next] = result.basis;
    let html = '<h3>'+tex('\\operatorname{Ext}^{'+s+','+t+'}')+' · dimension '+result.dimension+'</h3><p>'+
      ['dim C='+mid.length,'dim ker d='+result.kernelDimension,'dim im d='+result.ranks[0],'d²=0'].map(formula).join(' · ')+' on every incoming column</p>';
    if (result.product) {
      const p = result.product;
      html += '<p class="ad-equation">' + formula(p.word + (p.zero ? ' = d(' + p.preimage.map(i=>prev[i]).join(' + ') + ')' : ' ∉ im d')) + '</p>';
    }
    if (result.representatives.length) html += '<p>Cohomology basis representatives</p><ol>' +
      result.representatives.map(rep => '<li>' + formula(rep.map(i => mid[i]).join(' + ')) + '</li>').join('') + '</ol>';
    html += '<details><summary>Matrix dimensions and nonzero entries</summary><p>Incoming matrix ' + formula(mid.length+' × '+prev.length) +
      ', rank ' + result.ranks[0] + '. Outgoing matrix ' + formula(next.length+' × '+mid.length) + ', rank ' + result.ranks[1] + '.</p>';
    for (const [i, col] of result.columns[0].entries()) {
      if (i === 8) break;
      html += '<div class="ad-word">' + formula('d'+prev[i]+' = '+(col.map(j=>mid[j]).join(' + ') || '0')) + '</div>';
    }
    html += '<p>The first eight incoming columns are shown above. Both complete matrices are included in the download.</p></details>';
    if (index) html += '<p>Lin–Wang–Xu '+tex('E_2')+' dimension ' + chartValue(index.get(cellKey(t-s,s)),2) + ' · cobar dimension ' + result.dimension + '</p>';
    el('ad-cobar-result').innerHTML = html;
    cobarResult = result;
    el('ad-export-cobar').hidden = false;
  } catch (error) {el('ad-cobar-result').textContent = error.message;}
};
el('ad-export-cobar').onclick = () => save('cobar-' + cobarResult.s + '-' + cobarResult.t + '.json', cobarResult);

function algebraOptions() {
  const preset = modules.find(m => m.id === el('ad-module').value);
  for (const option of el('ad-algebra').options) option.disabled = !preset.algebras.includes(option.value);
  if (!preset.algebras.includes(el('ad-algebra').value)) el('ad-algebra').value = preset.algebras[0];
}
el('ad-module').onchange = algebraOptions;
algebraOptions();
el('ad-stop').onclick = () => running?.abort();
el('ad-export-res').onclick = () => save('resolution-' + resolutionResult.module + '.json', resolutionResult);
el('ad-resolve').onclick = async () => {
  if (!el('ad-degree').reportValidity() || running) return;
  const controller = new AbortController();
  running = controller;
  el('ad-resolve').disabled = true;
  el('ad-stop').disabled = false;
  el('ad-export-res').hidden = true;
  el('ad-res-table').replaceChildren();
  el('ad-res-status').textContent = 'Constructing the resolution…';
  try {
    const result = await computeResolution({module:el('ad-module').value, degree:number('ad-degree'), algebra:el('ad-algebra').value,
      signal:controller.signal, onProgress:({completed,total}) => {el('ad-res-status').textContent = completed + ' / ' + total + ' bidegrees processed…';}});
    const {minStem,maxStem,minFiltration,maxFiltration} = result.coverage;
    const cells = new Map(result.cells.map(({stem,s,dim}) => [cellKey(stem,s),dim]));
    const stems = Array.from({length:maxStem-minStem+1}, (_,i) => minStem+i);
    let table = '<table><caption>' + esc(result.module) + ' · '+tex('E_2')+' dimension ('+tex('\\mathbb{F}_{'+result.prime+'}')+')</caption><thead><tr><th>'+tex('s\\backslash n')+'</th>' +
      stems.map(n => '<th scope="col">' + n + '</th>').join('') + '</tr></thead><tbody>';
    for (let f = maxFiltration; f >= minFiltration; f--) {
      table += '<tr><th scope="row">' + f + '</th>' + stems.map(n => {
        const dim = cells.get(cellKey(n,f));
        return '<td' + (dim > 0 ? ' class="ad-nonzero"' : '') + '>' + (dim ?? '?') + '</td>';
      }).join('') + '</tr>';
    }
    el('ad-res-table').innerHTML = table + '</tbody></table>';
    let status = result.module + ' · ' + result.algebra + ' · ' + result.cells.length + ' bidegrees computed. The download includes nonzero product matrices.';
    if (result.module === 'S_2' && index) {
      const mismatches = result.cells.filter(c => c.dim !== chartValue(index.get(cellKey(c.stem,c.s)),2)).length;
      status += mismatches ? ' Archive dimension mismatches: ' + mismatches + '.' : ' Every dimension agrees with the Lin–Wang–Xu E₂ table.';
    }
    resolutionResult = result;
    el('ad-res-status').textContent = status;
    el('ad-export-res').hidden = false;
  } catch (error) {el('ad-res-status').textContent = controller.signal.aborted ? 'Calculation cancelled.' : 'Resolution error · ' + error.message;}
  finally {running = null; el('ad-resolve').disabled = false; el('ad-stop').disabled = true;}
};
initChart().catch(error => {el('ad-coverage').textContent = 'Could not load chart data · ' + error.message;});

async function initMassProg() {
  const response = await fetch(new URL('./massprog.json',import.meta.url));
  if (!response.ok) throw new Error('HTTP '+response.status);
  const sample = await response.json();
  const values = new Map(sample.rows.map(([field,s,t,w,dim])=>[[field,s,t,w].join(','),dim]));
  function display() {
    const s = Number(el('mass-s').value), t = Number(el('mass-t').value);
    const dimension = (field,w) => values.get([field,s,t,w].join(',')) ?? 'unavailable';
    const classical = dimension('Classical',0);
    const cobar = s>t ? 0 : computeCobar(s,t).dimension;
    const rows = ['Complex','Real'].map(field=>'<tr><th scope="row">'+field+' motivic</th>'+
      [-1,0,1,2].map(w=>'<td>'+dimension(field,w)+'</td>').join('')+'</tr>');
    el('mass-result').innerHTML = '<p><b>Classical '+tex('E_2')+' dimension '+classical+'</b> · Cobar dimension '+cobar+' · Stem '+(t-s)+'</p>'+
      '<table><caption>Motivic '+tex('E_2')+' dimensions at '+tex('(s,t)=('+s+','+t+')')+'</caption><thead><tr><th>Base</th>'+
      [-1,0,1,2].map(w=>'<th scope="col">'+tex('w='+w)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  }
  el('mass-s').onchange = display;
  el('mass-t').onchange = display;
  display();
}
initMassProg().catch(error=>{el('mass-result').textContent='Could not load MassProg data · '+error.message;});
