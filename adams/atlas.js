import {replaceChartUrl} from './history.js';
import {createAtlas} from './atlas-data.js';
import {mountComputeDrawer} from './compute-drawer.js';
import {mountPlot} from './atlas-plot.js';
import {integralValue,positionHtml,differentialHtml,subscript} from './atlas-view.js';
import {exactHtml} from './atlas-exact.js';
import {stableGroup,resultHtml} from './stems.js';
import {transition} from './trace.js';
import {tex} from './tex.js';
import {loadCofiber,cofiberCatalog} from './cofiber-catalog.js';
import './family-navigation.js';
import {degreeForResolution} from './resolution-cohomology.js';

const el=id=>document.getElementById('atlas-'+id);
const root=document.getElementById('atlas');
const initial=new URLSearchParams(location.search);
const perBatch=24;
const cofiber=cofiberCatalog[root.dataset.spectrum];
const allowedModes=['page','tower',cofiber?'attached':'moore'];
const integer=(raw,min,max,fallback)=>{
  if(raw===null||!/^\d+$/.test(raw)) return fallback;
  const value=Number(raw);
  return value>=min&&value<=max?value:fallback;
};

async function dataFile(name) {
  const response=await fetch(new URL(name,import.meta.url));
  if(!response.ok) throw new Error('HTTP '+response.status);
  return response.json();
}

async function start() {
  const [sphere,table]=cofiber?[await loadCofiber(cofiber.id),null]:await Promise.all([dataFile('sphere.json'),dataFile('stable-stems.json')]);
  const atlas=createAtlas(sphere);
  const resolutionDrawer=mountComputeDrawer(el('compute'),()=>atlas.index,
    {id:cofiber?.id??'S_2',maxStem:sphere.maxStem,maxT:sphere.maxT});
  const maxStem=sphere.maxStem, maxPage=sphere.lastPage;
  const valid=(n,s)=>Number.isInteger(n)&&Number.isInteger(s)&&n>=0&&n<=maxStem&&s>=0&&n+s<=sphere.maxT;
  const state={n:7,s:1,page:2,filter:'page',scope:'all',zeros:false,batch:0,record:null,cellOpen:false,end:'source',mode:'page',m:2,
    view:initial.get('view')==='cohomology'?'cohomology':'chart',
    method:[cofiber?'resolution':'cobar','differential'].includes(initial.get('method'))?initial.get('method'):'auto',
    step:['maps','cycles','quotient'].includes(initial.get('step'))?initial.get('step'):'maps'};
  const firstFiltration=(n,page)=>sphere.cells.find(cell=>cell[0]===n&&atlas.dimension(n,cell[1],page)!==0)?.[1]??0;
  const previousGuide=initial.get('study');
  const previousExample=integer(initial.get('example'),0,maxStem,null);
  state.n=integer(initial.get('stem'),0,maxStem,previousExample??integer(initial.get('n'),0,maxStem,cofiber?.example.n??7));
  state.page=integer(initial.get('page'),2,maxPage,cofiber?.example.r??(previousGuide==='differential'&&state.n===84?3:2));
  state.s=integer(initial.get('s'),0,sphere.maxT-state.n,cofiber&&state.n===cofiber.example.n?cofiber.example.s:firstFiltration(state.n,state.page));
  if(!cofiber&&previousGuide==='tower'&&!initial.has('s')) {
    const level=stableGroup(state.n,table,sphere).tower?.[integer(initial.get('frame'),0,10,0)];
    if(level) state.s=level.s;
  }
  const validFilters=['page','all',...atlas.lengths.map(String)];
  if(validFilters.includes(initial.get('length'))) state.filter=initial.get('length');
  if(initial.get('scope')==='stem') state.scope='stem';
  state.zeros=initial.get('zeros')==='1';
  state.cellOpen=initial.get('cell')==='1';
  if(allowedModes.includes(initial.get('sequence'))) state.mode=initial.get('sequence');
  state.m=integer(initial.get('m'),2,1000,2);
  for(const r of atlas.lengths) el('filter').add(new Option('d'+subscript(r),String(r)));

  let displayed=[], selectedStemRow=null;
  let cohomologyPanel,cohomologyLoading;
  const plot=mountPlot(el('plot'),sphere,{
    onSelect:(n,s)=>{pickCell(n,s,true);},
    onPage:delta=>root.querySelector('[data-page="'+(state.page+delta)+'"]')?.click(),
    onEdge:edge=>chooseRecord(edge.records[0],'source',true),
  });

  function saveView() {
    const url=new URL(location.href);
    for(const key of ['study','example','frame','worked','n']) url.searchParams.delete(key);
    for(const [key,value] of Object.entries({stem:state.n,s:state.s,page:state.page,length:state.filter==='page'?null:state.filter,
      scope:state.scope==='all'?null:'stem',zeros:state.zeros?'1':null,diff:state.record?.id,cell:state.cellOpen?'1':null,sequence:state.record||state.cellOpen?state.mode:null,
      end:state.record&&state.end==='target'?'target':null,m:(state.record||state.cellOpen)&&state.mode==='moore'&&state.m!==2?state.m:null,
      view:state.view==='cohomology'?state.view:null,method:state.view==='cohomology'&&state.method!=='auto'?state.method:null,
      step:state.view==='cohomology'&&state.step!=='maps'?state.step:null})) {
      if(value==null) url.searchParams.delete(key); else url.searchParams.set(key,value);
    }
    replaceChartUrl(url);
  }
  function renderWorkspace() {
    const open=state.view==='cohomology', panel=el('cohomology');
    el('plot').hidden=open;
    root.querySelector('.ax-plot-tools').hidden=open;
    panel.hidden=!open;
    root.querySelectorAll('[data-atlas-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.atlasView===state.view)));
    if(!open) {cohomologyPanel?.pause();return;}
    if(cohomologyPanel) {cohomologyPanel.show(state);return;}
    if(cohomologyLoading) return;
    panel.textContent='Loading cohomology…';
    cohomologyLoading=import('./cohomology-panel.js').then(({mountCohomologyPanel})=>{
      cohomologyPanel=mountCohomologyPanel(panel,sphere,atlas,settings=>{
        Object.assign(state,settings);
        if(settings.n!==undefined) {
          state.record=null;state.cellOpen=false;state.end='source';state.batch=0;
          render({center:true,scrollStem:true});
        } else {renderWorkspace();saveView();}
      },cofiber?.id,resolutionDrawer.show);
      if(state.view==='cohomology') cohomologyPanel.show(state);
    }).catch(error=>{
      panel.textContent='Could not open cohomology · '+error.message;
      cohomologyLoading=null;
    });
  }
  function filtered() {
    const r=state.filter==='page'?state.page:state.filter==='all'?undefined:Number(state.filter);
    return atlas.list({r,stem:state.scope==='stem'?state.n:undefined,includeZero:state.zeros});
  }
  function renderList() {
    displayed=filtered();
    state.batch=Math.min(state.batch,Math.max(0,Math.ceil(displayed.length/perBatch)-1));
    const first=state.batch*perBatch, slice=displayed.slice(first,first+perBatch);
    const buttons=slice.map((record,i)=>{
      const coords='('+record.source.join(', ')+') → ('+record.target.join(', ')+')';
      return '<button type="button" data-diff="'+(first+i)+'" aria-controls="atlas-exact" aria-pressed="'+(state.record===record)+'">'+
        '<span class="ax-diff-coords">'+coords+'</span><span class="ax-diff-eq">'+differentialHtml(record)+'</span></button>';
    });
    el('diffs').innerHTML=buttons.length?buttons.join(''):'<p class="ax-empty">No recorded differentials</p>';
    el('count').textContent=displayed.length.toLocaleString('en-US');
    el('range').textContent=slice.length?(first+1)+'–'+(first+slice.length)+' / '+displayed.length:'0 / 0';
    el('prev').disabled=first===0;
    el('next').disabled=first+perBatch>=displayed.length;
    el('filter').value=state.filter;el('scope').value=state.scope;el('zeros').checked=state.zeros;
  }
  function locateRecord(record) {
    if(record.status==='zero') state.zeros=true;
    const pos=filtered().indexOf(record);
    if(pos>=0) state.batch=Math.floor(pos/perBatch);
  }
  function renderExact() {
    const record=state.record, box=el('exact');
    box.hidden=state.view==='cohomology'||(!record&&!state.cellOpen);
    el('inspect').setAttribute('aria-expanded',String(!box.hidden));
    el('inspect').textContent=box.hidden?'Exact sequences':'Hide sequences';
    if(box.hidden) return;
    el('active-equation').innerHTML=record?differentialHtml(record):tex('E_{'+state.page+'}^{'+state.s+','+(state.n+state.s)+'}');
    el('endpoints').hidden=!record;
    el('page-limit').hidden=!(record?.r>maxPage);
    if(record?.r>maxPage) el('page-limit').innerHTML='Differential recorded on '+tex('E_{'+record.r+'}')+'. The chart ends at '+tex('E_{'+maxPage+'}')+'.';
    if(record) el('endpoints').querySelectorAll('button').forEach(button=>{
      const point=record[button.dataset.endpoint];
      button.textContent=(button.dataset.endpoint==='source'?'Source ':'Target ')+'('+point.join(', ')+')';
      button.setAttribute('aria-pressed',String(button.dataset.endpoint===state.end));
    });
    box.querySelectorAll('[data-sequence]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sequence===state.mode)));
    el('multiplier-label').hidden=state.mode!=='moore';
    el('multiplier').value=state.m;
    el('exact-body').innerHTML=exactHtml({record,position:[state.n,state.s],page:state.page,endpoint:state.end,mode:state.mode,atlas,sphere,table,cofiber,multiplier:state.m});
    const [n,s]=record?record[state.end]:[state.n,state.s], degree=degreeForResolution(n,s);
    if((record?.r??state.page)===2&&degree!==null&&valid(n,s)) {
      const query=new URLSearchParams({compute:'resolution',module:cofiber?.id??'S_2',degree,rn:n,rs:s,stem:n,s,page:2});
      el('exact-body').insertAdjacentHTML('beforeend','<a class="rw-term-link" data-resolve-term href="?'+query.toString().replaceAll('&','&amp;')+'#atlas-compute">Resolve this '+tex('E_2')+' term</a>');
    }
  }
  let listedPage;
  function stemTerms(n,page) {
    return Array.from({length:sphere.maxT-n+1},(_,s)=>({s,d:atlas.dimension(n,s,page)})).filter(term=>term.d!==0);
  }
  function renderStem(n,page) {
    if(cofiber) {
      el('group').innerHTML=tex('E_{'+page+'}^{s,s+'+n+'}')+' <small>Page filtrations</small>';
      if(listedPage===page) return;
      for(const button of el('stems').querySelectorAll('[data-stem]')) {
        const terms=stemTerms(Number(button.dataset.stem),page);
        const count=terms.reduce((sum,term)=>sum+(term.d??0),0);
        button.lastElementChild.textContent=(terms.some(term=>term.d==null)?'≥ ':'')+count+(count===1?' class':' classes');
      }
      listedPage=page;
      return;
    }
    const group=stableGroup(n,table,sphere);
    el('group').innerHTML=tex('\\pi_{'+n+'}^{S}')+(group.kind==='outside'?' <small>Outside integral table</small>':
      '<span class="ax-iso">'+tex('\\cong')+'</span>'+integralValue(group));
  }
  function stemDetails() {
    if(!cofiber) {
      const group=stableGroup(state.n,table,sphere);
      const integral=group.kind==='outside'?'':'<a href="calculations/?n='+state.n+'#stable-stems">Integral group and data</a> · ';
      return resultHtml(group,{chartLinks:false})+'<p>'+integral+
        '<a href="calculations/?cn='+state.n+'&amp;cp=2#chromatic">Compare local groups in degree '+state.n+'</a></p>';
    }
    const terms=stemTerms(state.n,state.page);
    return '<p>Page '+tex('E_{'+state.page+'}')+' in filtrations '+tex('0\\le s\\le '+(sphere.maxT-state.n))+'.</p>'+
      (terms.map(({s,d})=>'<p>'+tex('E_{'+state.page+'}^{'+s+','+(s+state.n)+'}\\cong '+(d==null?'?':d===1?'\\mathbb F_2':'\\mathbb F_2^{'+d+'}'))+'</p>').join('')||'<p>All terms in this range vanish.</p>');
  }
  function render({center=false,scrollStem=false}={}) {
    const {n,s,page,record}=state;
    // A cofiber class need not correspond to a sphere class. Only carry the
    // degree from the sphere chart. The calculator explains out-of-table stems.
    if(!cofiber) for(const anchor of root.querySelectorAll('[data-stem-link]')) {
      const target=new URL(anchor.href);
      target.search=target.hash==='#chromatic' ? '?cn='+n+'&cp=2' : '?n='+n;
      anchor.href=target.href;
    }
    const cell=atlas.index.get(n+','+s);
    const editor=root.querySelector('[data-editor-link]');
    if(editor){
      const link=new URL(editor.href);
      if(n<=40&&s<=25) {link.searchParams.set('stem',n);link.searchParams.set('s',s);}
      else {link.searchParams.delete('stem');link.searchParams.delete('s');}
      editor.href=link.href;
    }
    const step=transition(sphere,cell,Math.min(page,12));
    el('title').innerHTML=tex('E_{'+page+'}^{s,t}');
    el('cell').innerHTML=positionHtml(n,s,page,atlas.dimension(n,s,page),step?.[page===13?4:0],cell?.[2]??[]);
    renderStem(n,page);
    el('stem').value=n;
    selectedStemRow?.setAttribute('aria-pressed','false');
    const previousTabStop=el('stems').querySelector('[tabindex="0"]');
    if(previousTabStop) previousTabStop.tabIndex=-1;
    selectedStemRow=el('stems').querySelector('[data-stem="'+n+'"]');
    (selectedStemRow??el('stems').lastElementChild).tabIndex=0;
    if(selectedStemRow) {
      selectedStemRow.setAttribute('aria-pressed','true');
      if(scrollStem) {
        const list=el('stems');
        const delta=selectedStemRow.getBoundingClientRect().top-list.getBoundingClientRect().top;
        if(delta<0||delta+selectedStemRow.offsetHeight>list.clientHeight) list.scrollTop+=delta-list.clientHeight/2;
      }
    }
    root.querySelectorAll('[data-page]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.page)===page)));
    renderWorkspace();
    const edge=record?.status==='known'&&record.r===page?record:null;
    plot.update({page,edges:atlas.edges(page),selected:[n,s],highlightStem:n,activeEdge:edge});
    if(center && state.view==='chart') plot.focus(n,s);
    renderList();renderExact();saveView();
  }
  function pickCell(n,s,inspect) {
    if(!valid(n,s)) return;
    state.n=n;state.s=s;state.record=null;state.batch=0;
    if(inspect) {
      const matches=atlas.list({r:state.page,stem:n,s,includeZero:state.zeros});
      const record=matches.find(x=>x.status==='known')??matches[0];
      if(record) {
        state.filter=state.filter==='all'?'all':'page';
        chooseRecord(record,record.source[0]===n?'source':'target',false);
        return;
      }
    }
    render({center:true,scrollStem:true});
  }
  function chooseRecord(record,end='source',scroll=false) {
    if(!record) return;
    state.record=record;state.cellOpen=false;state.end=end;
    state.page=Math.min(maxPage,record.r);
    if(record.r>maxPage && state.filter==='page') state.filter=String(record.r);
    let point=record[end];
    if(!valid(...point)) point=record[end==='source'?'target':'source'];
    if(valid(...point)) [state.n,state.s]=point;
    locateRecord(record);
    render({center:true,scrollStem:true});
    if(scroll) {
      el('exact').focus({preventScroll:true});
      if(matchMedia('(max-width:780px)').matches) el('exact').scrollIntoView({block:'start'});
    }
  }
  function worked(n,s,r,mode,scroll=true) {
    state.view='chart';
    state.n=n;state.s=s;state.page=r;state.filter='page';state.mode=mode;
    const entries=atlas.list({r,stem:n,s});
    const record=entries.find(x=>x.status==='known')??entries[0];
    if(record) chooseRecord(record,record.source[0]===n?'source':'target');
    else pickCell(n,s,false);
    if(scroll) {
      const url=new URL(location.href);
      url.hash='atlas';
      replaceChartUrl(url);
      root.scrollIntoView({block:'start'});
      if(record) el('exact').focus({preventScroll:true});
    }
  }

  root.addEventListener('click',event=>{
    const link=event.target.closest('[data-resolve-term]');
    if(link&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey) {
      event.preventDefault();resolutionDrawer.calculate(new URL(link.href).searchParams);return;
    }
    const button=event.target.closest('button');
    if(!button) return;
    if(button.hasAttribute('data-atlas-view')) {
      state.view=button.dataset.atlasView;
      render({center:true});return;
    }
    if(button.hasAttribute('data-page')) {
      el('compute').open=false;
      state.page=Number(button.dataset.page);state.record=null;state.batch=0;
      if(state.filter!=='all') state.filter='page';
      render();return;
    }
    if(button.hasAttribute('data-stem')) {
      const n=Number(button.dataset.stem);pickCell(n,firstFiltration(n,state.page),false);return;
    }
    if(button.hasAttribute('data-diff')) {state.view='chart';chooseRecord(displayed[Number(button.dataset.diff)],'source',true);return;}
    if(button.hasAttribute('data-sequence')) {state.mode=button.dataset.sequence;renderExact();saveView();return;}
    if(button.hasAttribute('data-endpoint')) {chooseRecord(state.record,button.dataset.endpoint);return;}
    switch(button.id) {
      case 'atlas-inspect':
        state.view='chart';
        state.cellOpen=el('exact').hidden;state.record=null;state.end='source';
        render();
        if(state.cellOpen) {
          el('exact').focus({preventScroll:true});
          if(matchMedia('(max-width:780px)').matches) el('exact').scrollIntoView({block:'start'});
        }
        break;
      case 'atlas-group-open':
        el('group-title').textContent='Stem '+state.n;
        el('group-body').innerHTML=stemDetails();
        el('group-dialog').showModal();
        break;
      case 'atlas-group-close':el('group-dialog').close();break;
      case 'atlas-zoom-in':plot.zoom(1.4);break;
      case 'atlas-zoom-out':plot.zoom(1/1.4);break;
      case 'atlas-fit':plot.fit();break;
      case 'atlas-reset':plot.reset();break;
      case 'atlas-close':state.record=null;state.cellOpen=false;render();el('inspect').focus();break;
      case 'atlas-prev':case 'atlas-next':
        state.batch+=button.id==='atlas-next'?1:-1;renderList();el('diffs').scrollTop=0;break;
    }
  });
  el('group-dialog').addEventListener('click',event=>{
    if(event.target!==el('group-dialog')) return;
    const rect=el('group-dialog').getBoundingClientRect();
    if(event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) el('group-dialog').close();
  });
  el('exact').addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.defaultPrevented) {
      event.preventDefault();state.record=null;state.cellOpen=false;render();el('inspect').focus({preventScroll:true});
    }
  });
  function goToStem() {
    if(!el('stem').reportValidity()) return;
    const n=el('stem').valueAsNumber;pickCell(n,firstFiltration(n,state.page),false);
  }
  el('go').addEventListener('click',goToStem);
  const stemRows=Array.from(el('stems').querySelectorAll('[data-stem]'));
  for (const row of stemRows) row.tabIndex=-1;
  el('stems').addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey) return;
    const at=stemRows.indexOf(event.target);
    if(at<0) return;
    const last=stemRows.length-1;
    const target=({ArrowUp:Math.max(0,at-1),ArrowDown:Math.min(last,at+1),Home:0,End:last})[event.key];
    if(!Number.isInteger(target)) return;
    event.preventDefault();
    if(target===at) return;
    stemRows[target].click();
    stemRows[target].focus({preventScroll:true});
  });
  el('stem').addEventListener('keydown',event=>{
    if(event.key==='Enter') {event.preventDefault();goToStem();}
  });
  el('filter').onchange=()=>{
    state.filter=el('filter').value;state.record=null;state.batch=0;
    if(!['all','page'].includes(state.filter)&&Number(state.filter)<=maxPage) state.page=Number(state.filter);
    render();
  };
  el('scope').onchange=()=>{state.scope=el('scope').value;state.batch=0;renderList();saveView();};
  el('zeros').onchange=()=>{
    state.zeros=el('zeros').checked;state.batch=0;
    if(!state.zeros&&state.record?.status==='zero') state.record=null;
    render();
  };
  el('multiplier').onchange=()=>{
    if(el('multiplier').reportValidity()) {state.m=el('multiplier').valueAsNumber;renderExact();saveView();}
  };
  document.querySelectorAll('[data-worked]').forEach(link=>link.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
    event.preventDefault();
    const [n,s,r,mode]=link.dataset.worked.split(',');
    worked(+n,+s,+r,mode);
  }));
  const shared=atlas.records.find(record=>record.id===initial.get('diff'));
  if(shared) chooseRecord(shared,initial.get('end')==='target'?'target':'source');
  else if(initial.get('worked')==='1'||previousGuide==='differential') worked(state.n,state.s,state.page,state.mode,false);
  else render({center:true,scrollStem:true});
  root.dataset.ready='true';
}

start().catch(error=>{
  el('status').textContent='Chart unavailable · '+error.message;
  el('status').hidden=false;
});
