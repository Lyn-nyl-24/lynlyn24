import {computeCobar,maxInternalDegree} from './cobar.js';
import {mountCochainInspector,cobarWordTex} from './cochain-inspector.js';
import {pageCohomology,pageCohomologyHtml} from './page-cohomology.js';
import {cofiberCatalog} from './cofiber-catalog.js';
import {computeResolution} from './upstream/resolution.js';
import {degreeForResolution,maxResolutionFiltration,resolutionCohomology,resolutionHtml,resolutionTitle} from './resolution-cohomology.js';
import {save} from './compute-tools.js';
import {tex} from './tex.js';

const ext=(s,t)=>'\\operatorname{Ext}_{\\mathcal A}^{'+s+','+t+'}(\\mathbb F_2,\\mathbb F_2)';

function cobarColumns(details,result) {
  const select=details.querySelector('select'), field=details.querySelector('input');
  const value=details.querySelector('output');
  function draw(reset) {
    const side=Number(select.value), columns=result.columns[side], first=result.basis[side], next=result.basis[side+1];
    field.max=String(columns.length);
    field.disabled=!columns.length;
    if(reset) field.value=columns.length?'1':'';
    if(!columns.length) {value.textContent='The domain is zero.';return;}
    if(!field.validity.valid) {value.textContent='Choose a column from 1 to '+columns.length+'.';return;}
    const i=field.valueAsNumber-1;
    value.innerHTML='<span>'+tex('d\\!\\left('+cobarWordTex(first[i])+'\\right)=')+'</span> '+
      (columns[i].map((j,k)=>'<span>'+tex((k?'+':'')+cobarWordTex(next[j]))+'</span>').join(' ')||tex('0'));
  }
  select.onchange=()=>draw(true);
  field.oninput=()=>draw(false);
  draw(true);
}

export function mountCohomologyPanel(container,sphere,atlas,change,cofiberId,showComputedPage) {
  const cofiber = cofiberCatalog[cofiberId];
  container.innerHTML='<div class="ch-inputs"><label>Stem <input type="number" min="0" max="'+sphere.maxStem+'" step="1" required data-ch-n></label>'+
    '<label>Filtration <input type="number" min="0" step="1" required data-ch-s></label>'+
    '<button type="button" data-ch-go>Apply</button><label class="ch-method">Method <select data-ch-method>'+
    (cofiber?'<option value="resolution">Minimal resolution</option>':'<option value="cobar">Normalized cobar</option>')+'<option value="differential">Page differential</option></select></label></div>'+
    '<div class="ch-heading"><h3 data-ch-title></h3><button type="button" data-ch-page hidden>View computed '+tex('E_2')+' page</button><button type="button" data-ch-export>Download calculation</button></div>'+
    '<p class="ch-context" data-ch-context></p><div class="ch-steps" role="group" aria-label="Calculation step" data-ch-steps>'+
    [['maps','Matrices'],['cycles','Cycles and boundaries'],['quotient','Quotient']].map(([id,label])=>
      '<button type="button" data-ch-step="'+id+'">'+label+'</button>').join('')+
    '</div><div class="ch-result" data-ch-result></div>';
  const get=name=>container.querySelector('[data-ch-'+name+']');
  const stem=get('n'), filtration=get('s'), method=get('method'), body=get('result');
  let current, lastKey='', lastStep='', result, inspector, controller, cachedResolution;
  function pause() {
    if(!controller) return;
    controller.abort();
    controller=null;
    // The aborted position must be recomputed if the reader returns to it.
    lastKey='';
    container.dataset.status='idle';
  }
  function constrainFiltration() {
    filtration.max=String(sphere.maxT-(stem.validity.valid?stem.valueAsNumber:0));
  }
  function applyPosition() {
    constrainFiltration();
    if(stem.reportValidity()&&filtration.reportValidity()) change({n:stem.valueAsNumber,s:filtration.valueAsNumber});
  }
  stem.oninput=constrainFiltration;
  get('go').onclick=applyPosition;
  for(const input of [stem,filtration]) input.onkeydown=event=>{
    if(event.key==='Enter') {event.preventDefault();applyPosition();}
  };
  method.onchange=()=>change({method:method.value,step:'maps'});
  get('page').onclick=()=>{if(cachedResolution&&result) showComputedPage(cachedResolution,{n:current.n,s:current.s});};
  get('steps').onclick=event=>{
    const step=event.target.closest('[data-ch-step]')?.dataset.chStep;
    if(step) change({step});
  };
  get('export').onclick=()=>{
    if(result) save((cofiberId??'sphere')+'-'+(method.value==='differential'?'d'+result.r:method.value)+'-'+result.s+'-'+result.t+'.json',
      {...result,spectrum:cofiberId??'S0',...(inspector?{cochain:inspector.getCalculation()}:{})});
  };
  body.onclick=event=>{
    const action=event.target.closest('[data-ch-action]')?.dataset.chAction;
    if(action==='example') change({n:1,s:2,page:2,method:'cobar',step:'maps'});
    if(action==='differential') change({method:'differential',step:'maps'});
    if(action==='retry') {lastKey='';show(current);}
    if(action==='previous') change({n:current.n,s:current.s,page:current.page-1,method:'differential',step:'maps'});
  };
  function renderCobar(n,s,t) {
    get('title').innerHTML=tex(ext(s,t));
    if(t>maxInternalDegree) {
      get('context').textContent='Direct cobar calculation covers internal degrees 0–'+maxInternalDegree+'. This position has internal degree '+t+'.';
      body.innerHTML='<div class="ch-actions"><button type="button" data-ch-action="differential">Use the page differential</button>'+
        '<button type="button" data-ch-action="example">Open a cobar example</button></div>';
      return;
    }
    result=computeCobar(s,t);
    const [a,b]=result.ranks, size=result.basis[1].length;
    const expected=atlas.dimension(n,s,2);
    get('context').textContent='Built from the mod-two dual Steenrod coproduct. Chart dimension '+(expected??'undetermined')+'.';
    body.innerHTML='<div class="ch-identity">'+tex('\\dim H^{'+s+','+t+'}='+size+'-'+b+'-'+a+'='+result.dimension)+'</div>'+
      '<p class="ch-ranks">Cochains '+size+' · Cycles '+result.kernelDimension+' · Boundaries '+a+'</p>'+
      '<div data-ch-inspector></div><details class="ch-columns"><summary>Differential columns</summary>'+
      '<div class="ch-column-inputs"><label>Map <select><option value="0">Incoming</option><option value="1">Outgoing</option></select></label>'+
      '<label>Column <input type="number" min="1" value="1" required step="1"></label></div><output></output></details>';
    inspector=mountCochainInspector(get('inspector'),result);
    cobarColumns(body.querySelector('.ch-columns'),result);
  }
  function renderStep(step) {
    lastStep=step;
    for(const button of get('steps').querySelectorAll('button')) button.setAttribute('aria-pressed',String(button.dataset.chStep===step));
    body.innerHTML=method.value==='resolution'?resolutionHtml(result,step):pageCohomologyHtml(result,step);
    if(result.status==='last-page') body.insertAdjacentHTML('beforeend','<button type="button" data-ch-action="previous">Compute this page from the previous differential</button>');
  }
  async function show(state) {
    const {n,s,page,step}=state, t=n+s;
    const direct=cofiber?'resolution':'cobar';
    const available=cofiber?degreeForResolution(n,s)!==null:t<=maxInternalDegree;
    const selected=state.method===direct||state.method==='differential'?state.method:
      page===2&&available?direct:'differential';
    current={...state};
    const key=[n,s,page,selected].join(',');
    if(key===lastKey) {
      if(result && selected!=='cobar' && step!==lastStep) renderStep(step);
      return;
    }
    pause();
    container.scrollTop=0;
    stem.value=n;constrainFiltration();filtration.value=s;method.value=selected;
    lastKey=key;lastStep='';result=null;inspector=null;
    get('steps').hidden=true; get('export').hidden=true;get('page').hidden=true;
    container.dataset.method=selected;
    try {
      if(selected==='cobar') renderCobar(n,s,t);
      else if(selected==='resolution') {
        const degree=degreeForResolution(n,s);
        get('title').innerHTML=resolutionTitle(s,t,cofiber);
        if(degree===null) {
          get('context').textContent='The local resolution worker covers filtrations through '+maxResolutionFiltration+'.';
          body.innerHTML='<button type="button" data-ch-action="differential">Use the page differential</button>';
          container.dataset.ready='true';container.dataset.status='outside';
          return;
        }
        if(!cachedResolution || cachedResolution.degree<degree) {
          const pending=new AbortController();
          controller=pending;
          get('context').textContent='Computing the minimal free resolution…';
          body.replaceChildren();
          container.dataset.ready='false';container.dataset.status='computing';
          try {
            const run=await computeResolution({module:cofiber.id,algebra:'milnor',degree,signal:pending.signal});
            if(pending.signal.aborted) return;
            cachedResolution=run;
          } catch(error) {
            if(pending.signal.aborted) return;
            throw error;
          } finally {
            if(controller===pending) controller=null;
          }
        }
        result=resolutionCohomology(cachedResolution,atlas,n,s);
        get('page').hidden=!showComputedPage;
        get('context').textContent='Computed dimension '+result.dimension+' · Archive dimension '+(result.archiveDimension??'undetermined')+
          (result.agrees?' · Match.':'.');
        get('steps').hidden=false;
        renderStep(current.step);
      } else {
        result=pageCohomology(sphere,atlas,n,s,page);
        const terminal=result.status==='last-page';
        get('title').innerHTML=terminal?tex('E_{'+page+'}^{'+s+','+t+'}'):
          tex('H(E_{'+page+'},d_{'+page+'})^{'+s+','+t+'}=E_{'+(page+1)+'}^{'+s+','+t+'}');
        get('context').innerHTML=terminal?'Last archived page.':'Linear reduction over '+tex('\\mathbb F_2')+' using the archived differential records.';
        get('steps').hidden=terminal||result.status==='outside';
        renderStep(step);
      }
    } catch(error) {
      result=null;lastKey='';get('steps').hidden=true;get('page').hidden=true;
      get('context').textContent='';
      body.textContent='Calculation unavailable · '+error.message;
      if(selected==='resolution') body.insertAdjacentHTML('beforeend',' <button type="button" data-ch-action="retry">Retry</button>');
    }
    get('export').hidden=!result||result.status==='last-page'||result.status==='outside';
    container.dataset.ready='true';
    container.dataset.method=selected;
    container.dataset.status=result?.status??(result?'complete':'unavailable');
  }
  return {show,pause};
}
