import {computeCobar,maxInternalDegree} from './cobar.js';
import {mountCochainInspector,cobarWordTex} from './cochain-inspector.js';
import {pageCohomology,pageCohomologyHtml} from './page-cohomology.js';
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

export function mountCohomologyPanel(container,sphere,atlas,change) {
  container.innerHTML='<div class="ch-inputs"><label>Stem <input type="number" min="0" max="'+sphere.maxStem+'" step="1" required data-ch-n></label>'+
    '<label>Filtration <input type="number" min="0" step="1" required data-ch-s></label>'+
    '<button type="button" data-ch-go>Apply</button><label class="ch-method">Method <select data-ch-method>'+
    '<option value="cobar">Normalized cobar</option><option value="differential">Page differential</option></select></label></div>'+
    '<div class="ch-heading"><h3 data-ch-title></h3><button type="button" data-ch-export>Download calculation</button></div>'+
    '<p class="ch-context" data-ch-context></p><div class="ch-steps" role="group" aria-label="Calculation step" data-ch-steps>'+
    [['maps','Matrices'],['cycles','Cycles and boundaries'],['quotient','Quotient']].map(([id,label])=>
      '<button type="button" data-ch-step="'+id+'">'+label+'</button>').join('')+
    '</div><div class="ch-result" data-ch-result></div>';
  const get=name=>container.querySelector('[data-ch-'+name+']');
  const stem=get('n'), filtration=get('s'), method=get('method'), body=get('result');
  let current, lastKey='', lastStep='', result, inspector;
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
  get('steps').onclick=event=>{
    const step=event.target.closest('[data-ch-step]')?.dataset.chStep;
    if(step) change({step});
  };
  get('export').onclick=()=>{
    if(result) save('sphere-'+(method.value==='cobar'?'cobar':'d'+result.r)+'-'+result.s+'-'+result.t+'.json',
      inspector?{...result,cochain:inspector.getCalculation()}:result);
  };
  body.onclick=event=>{
    const action=event.target.closest('[data-ch-action]')?.dataset.chAction;
    if(action==='example') change({n:1,s:2,page:2,method:'cobar',step:'maps'});
    if(action==='differential') change({method:'differential',step:'maps'});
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
    body.innerHTML=pageCohomologyHtml(result,step);
    if(result.status==='last-page') body.insertAdjacentHTML('beforeend','<button type="button" data-ch-action="previous">Compute this page from the previous differential</button>');
  }
  function show(state) {
    const {n,s,page,step}=state, t=n+s;
    const selected=state.method==='auto'?(page===2&&t<=maxInternalDegree?'cobar':'differential'):state.method;
    current={n,s,page};
    const key=[n,s,page,selected].join(',');
    if(key===lastKey) {
      if(result && selected==='differential' && step!==lastStep) renderStep(step);
      return;
    }
    container.scrollTop=0;
    stem.value=n;constrainFiltration();filtration.value=s;method.value=selected;
    lastKey=key;lastStep='';result=null;inspector=null;
    get('steps').hidden=true;
    try {
      if(selected==='cobar') renderCobar(n,s,t);
      else {
        result=pageCohomology(sphere,atlas,n,s,page);
        const terminal=result.status==='last-page';
        get('title').innerHTML=terminal?tex('E_{'+page+'}^{'+s+','+t+'}'):
          tex('H(E_{'+page+'},d_{'+page+'})^{'+s+','+t+'}=E_{'+(page+1)+'}^{'+s+','+t+'}');
        get('context').innerHTML=terminal?'Last archived page.':'Linear reduction over '+tex('\\mathbb F_2')+' using the archived differential records.';
        get('steps').hidden=terminal||result.status==='outside';
        renderStep(step);
      }
    } catch(error) {
      result=null;lastKey='';get('steps').hidden=true;
      body.textContent='Calculation unavailable · '+error.message;
    }
    get('export').hidden=!result||result.status==='last-page'||result.status==='outside';
    container.dataset.ready='true';
    container.dataset.method=selected;
    container.dataset.status=result?.status??(result?'complete':'unavailable');
  }
  return {show};
}
