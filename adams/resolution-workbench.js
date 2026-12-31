import {cellKey,chartValue} from './chart.js';
import {tex} from './tex.js';
import {computeResolution,modules,maxDegree} from './upstream/resolution.js';
import {mountResolutionPage} from './resolution-page.js';
import {save,download} from './download.js';

function dimensionTable(run) {
  const {minStem,maxStem,minFiltration,maxFiltration}=run.coverage;
  const dimensions=new Map(run.cells.map(c=>[cellKey(c.stem,c.s),c.dim]));
  const stems=Array.from({length:maxStem-minStem+1},(_,i)=>i+minStem);
  const rows=[];
  for(let s=maxFiltration;s>=minFiltration;s--) {
    rows.push('<tr><th scope="row">'+s+'</th>'+stems.map(n=>{
      const d=dimensions.get(cellKey(n,s));
      return '<td'+(d>0?' class="ad-nonzero"':'')+'>'+(d??'?')+'</td>';
    }).join('')+'</tr>');
  }
  return '<table><caption>'+tex('\\dim_{\\mathbb F_{'+run.prime+'}}E_2^{s,n+s}')+'</caption><thead><tr><th>'+
    tex('s\\backslash n')+'</th>'+stems.map(n=>'<th scope="col">'+n+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}

export function mountResolutionWorkbench(root,getIndex,archive={id:'S_2',maxStem:126,maxT:261}) {
  const el=id=>root.querySelector('#ad-'+id);
  const moduleField=el('module'), algebra=el('algebra'), degree=el('degree'), status=el('res-status');
  const output=el('res-output'), page=el('res-page'), table=el('res-table');
  const start=el('resolve'), stop=el('stop'), exports=output.querySelector('.rw-actions');
  const settings=start.closest('.rw-settings');
  let running, run, chart, position;

  function applyBasis() {
    const preset=modules.find(m=>m.id===moduleField.value);
    for(const option of algebra.options) option.disabled=!preset.algebras.includes(option.value);
    if(!preset.algebras.includes(algebra.value)) algebra.value=preset.algebras[0];
  }
  function busy(controller) {
    running=controller;
    start.disabled=!!controller;stop.disabled=!controller;
    for(const field of [moduleField,algebra,degree]) field.disabled=!!controller;
    status.setAttribute('aria-busy',String(!!controller));
    stop.hidden=!controller;
  }
  function cancel() {
    if(!running) return;
    const previous=running;
    busy(null);
    previous.abort();
    status.textContent='Calculation cancelled.';
  }
  function clearResult() {
    chart?.dispose();
    chart=run=position=null;
    output.hidden=true;
    exports.open=false;
    table.replaceChildren();
    if(settings) {
      delete settings.dataset.complete;
      settings.open=true;
    }
  }
  function updateLink() {
    if(!run) return;
    const url=new URL(location.pathname,location.origin);
    url.searchParams.set('compute','resolution');
    for(const [key,value] of Object.entries({module:run.module,basis:run.algebra,degree:run.degree,rn:position?.n,rs:position?.s})) {
      if(value!=null) url.searchParams.set(key,value);
    }
    url.hash=root.matches?.('details')?'atlas-compute':'resolution';
    el('resolution-link').href=url.href;
    const editor=new URL('./calculator/',import.meta.url);
    editor.search=new URLSearchParams({module:run.module,algebra:run.algebra,degree:run.degree});
    if(position) {
      editor.searchParams.set('stem',position.n);
      editor.searchParams.set('s',position.s);
    }
    el('open-editor').href=editor.href;
  }
  function view(name) {
    page.hidden=name!=='page';table.hidden=name!=='table';
    if(name==='table'&&!table.firstChild) table.innerHTML=dimensionTable(run);
    for(const b of output.querySelectorAll('[data-res-view]')) b.setAttribute('aria-pressed',String(b.dataset.resView===name));
  }
  function present(result,selection) {
    const {minStem,maxStem,minFiltration,maxFiltration}=result.coverage;
    if((selection.n!=null && (selection.n<minStem || selection.n>maxStem)) ||
       (selection.s!=null && (selection.s<minFiltration || selection.s>maxFiltration))) {
      throw new RangeError('Selected bidegree is outside the computed resolution.');
    }
    moduleField.value=result.module;applyBasis();algebra.value=result.algebra;degree.value=result.degree;
    run=result;
    output.hidden=false;view('page');
    chart=mountResolutionPage(page,result,{...selection,onSelect:cell=>{position=cell;updateLink();}});
    position=chart.getSelection();updateLink();
    if(settings) {
      settings.querySelector('[data-res-parameters]').textContent=result.module+' · '+result.algebra+' · stems '+result.coverage.minStem+'–'+result.coverage.maxStem;
      settings.dataset.complete='true';
      settings.open=false;
    }
    let message=result.module+' · '+result.algebra+' · '+result.cells.length+' bidegrees computed.';
    const index=result.module===archive.id?getIndex():null;
    if(index) {
      const overlap=result.cells.filter(c=>c.stem>=0&&c.stem<=archive.maxStem&&c.stem+c.s<=archive.maxT);
      const mismatches=overlap.filter(c=>c.dim!==chartValue(index.get(cellKey(c.stem,c.s)),2)).length;
      message+=mismatches?' Archive dimension mismatches · '+mismatches+'.':overlap.length===result.cells.length?
        ' Every dimension agrees with the Lin–Wang–Xu E₂ table.':' All '+overlap.length+' dimensions in the archive window agree.';
    }
    status.textContent=message;
  }
  function failed(error) {
    clearResult();
    status.textContent='Resolution error · '+error.message;
  }
  function display(result,selection={}) {
    cancel();
    clearResult();
    try {present(result,selection);}
    catch(error) {failed(error);}
  }
  async function calculate(selection={}) {
    if(!degree.reportValidity()||running) return;
    const controller=new AbortController();
    const fromSettings=document.activeElement===start||settings?.contains(document.activeElement);
    clearResult();
    busy(controller);
    status.textContent='Computing '+moduleField.value+'…';
    try {
      const result=await computeResolution({module:moduleField.value,algebra:algebra.value,degree:degree.valueAsNumber,signal:controller.signal,
        onProgress:({completed,total})=>{
          if(controller===running) status.textContent=completed+' / '+total+' bidegrees processed…';
        }});
      if(controller!==running) return;
      // Keep ownership until rendering succeeds. A malformed result must not
      // be mistaken for a superseded job by the catch block.
      present(result,selection);
      if(fromSettings&&output.getClientRects().length&&(document.activeElement===document.body||document.activeElement===start)) {
        page.querySelector('.rp-scroll')?.focus({preventScroll:true});
      }
    } catch(error) {
      if(controller!==running) return;
      failed(error);
    } finally {if(running===controller) busy(null);}
  }
  function replay(query) {
    // A new link supersedes the current request, even when its worker has
    // already posted a result and the promise continuation is still queued.
    cancel();
    const module=query.get('module')??moduleField.value;
    const preset=modules.find(m=>m.id===module);
    const basis=query.get('basis')??'milnor', limit=Number(query.get('degree')??degree.value);
    if(!Array.from(moduleField.options).some(opt=>opt.value===module)||!preset?.algebras.includes(basis)||
        !Number.isInteger(limit)||limit<1||limit>maxDegree) {
      status.textContent='Choose a supported module, basis and stem bound to run this calculation.';return;
    }
    const selection={};
    for(const [key,param] of [['n','rn'],['s','rs']]) {
      if(!query.has(param)) continue;
      const raw=query.get(param);
      if(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))) {
        status.textContent='Choose integer stem and filtration coordinates.';return;
      }
      selection[key]=Number(raw);
    }
    moduleField.value=module;applyBasis();algebra.value=basis;degree.value=limit;
    return calculate(selection);
  }
  output.querySelector('.rw-views').onclick=event=>{const button=event.target.closest('[data-res-view]');if(button) view(button.dataset.resView);};
  const back=output.querySelector('.rw-return'),drawer=output.closest('#atlas-compute');
  back.hidden=!drawer;
  back.onclick=()=>{drawer.open=false;drawer.querySelector('summary').focus();};
  el('export-res').onclick=()=>{save('resolution-'+run.module+'.json',run);exports.open=false;};
  el('export-tex').onclick=()=>{download('resolution-'+run.module+'-E2.tex',chart.toLatex(),'application/x-tex');exports.open=false;};
  el('export-term').onclick=()=>{
    download('resolution-'+run.module+'-E2-'+position.s+'-'+position.t+'.tex',chart.toLatex('selection'),'application/x-tex');exports.open=false;
  };
  exports.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&exports.open) {event.preventDefault();exports.open=false;exports.querySelector('summary').focus({preventScroll:true});}
  });
  exports.addEventListener('focusout',event=>{if(event.relatedTarget&&!exports.contains(event.relatedTarget)) exports.open=false;});
  document.addEventListener('pointerdown',event=>{if(exports.open&&!exports.contains(event.target)) exports.open=false;});
  moduleField.onchange=applyBasis;applyBasis();busy(null);
  start.onclick=()=>calculate();stop.onclick=cancel;
  const query=new URLSearchParams(location.search);
  if(query.get('compute')==='resolution'&&(!drawer||drawer.open)) replay(query);
  return {display,replay,cancel};
}
