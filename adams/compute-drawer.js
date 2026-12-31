import {replaceChartUrl} from './history.js';
export function mountComputeDrawer(root, getIndex, archive) {
  const method = root.querySelector('[data-compute-method]');
  const status = root.querySelector('[data-compute-status]');
  let computations,workbench,request=0;
  function cancel() {
    request++;
    workbench?.cancel();
  }
  function selectMode() {
    for (const panel of root.querySelectorAll('[data-compute-mode]')) {
      panel.hidden = panel.dataset.computeMode !== (method?.value??'resolution');
    }
    if(method && method.value!=='resolution') cancel();
    if (root.open && method?.value === 'massprog') computations?.then(tools => tools?.loadMassProg());
  }
  function openDrawer() {
    if (!root.open) return;
    if (!computations) {
      status.hidden = true;
      computations = import('./compute-tools.js').then(({mountComputations}) => {
        const tools = mountComputations(root, getIndex, archive);
        workbench = tools.resolution;
        if(!root.open || (method && method.value!=='resolution')) cancel();
        for (const fieldset of root.querySelectorAll('fieldset')) fieldset.disabled = false;
        return tools;
      }).catch(error => {
        status.textContent = 'Could not load calculators · ' + error.message;
        status.hidden = false;
        computations = null;
      });
    }
    selectMode();
  }
  for (const fieldset of root.querySelectorAll('[data-compute-run]')) {
    fieldset.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.matches('input')) {
        event.preventDefault();
        fieldset.querySelector('#'+fieldset.dataset.computeRun).click();
      }
    });
  }
  method?.addEventListener('change', selectMode);
  root.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||!root.open) return;
    const openDetails=event.target.closest('details[open]')??root;
    event.preventDefault();openDetails.open=false;
    openDetails.querySelector('summary')?.focus({preventScroll:true});
  });
  root.addEventListener('toggle',()=>{
    if(root.open) {openDrawer();return;}
    cancel();
    const url=new URL(location.href);
    if(url.searchParams.get('compute')==='resolution') {
      for(const key of ['compute','module','basis','degree','rn','rs']) url.searchParams.delete(key);
      if(url.hash==='#atlas-compute') url.hash='atlas';
      replaceChartUrl(url);
    }
  });
  if(new URLSearchParams(location.search).get('compute')==='resolution') root.open=true;
  openDrawer();
  async function reveal(render) {
    const current=++request;
    if(method) method.value='resolution';
    root.open=true;
    openDrawer();selectMode();
    const tools=await computations;
    if(!tools || !root.open || current!==request) return;
    await render(tools.resolution);
    if(!root.open || current!==request) return;
    const target=root.querySelector('#ad-res-output').hidden?root.querySelector('#ad-resolve'):root.querySelector('[data-res-view="page"]');
    target.focus({preventScroll:true});
    root.scrollIntoView({block:'start'});
  }
  return {
    show:(run,selection)=>reveal(workbench=>workbench.display(run,selection)),
    calculate:query=>reveal(workbench=>workbench.replay(query))
  };
}
