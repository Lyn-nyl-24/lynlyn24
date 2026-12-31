function normalize(text) {
  return text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
    .replace(/\\(?:mathrm|mathbf|mathfrak|operatorname)\b/gu,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}

export function mountTable(root=document) {
  const table=root.querySelector('[data-relative-table]');
  if(!table||table.dataset.mounted)return;
  table.dataset.mounted='true';
  const control=name=>table.querySelector('[data-relative-'+name+']');
  const query=control('search'),family=control('family'),regime=control('regime');
  const fields=[['case-search',query],['case-family',family],['case-regime',regime]];
  const rows=[...table.querySelectorAll('details[data-relative-case]')];
  // Build once, before formula layout creates visual continuation lines.
  const entries=rows.map(row=>{
    const text=normalize([row.dataset.relativeCase,row.dataset.regime,row.dataset.family,row.textContent].join(' '));
    return {row,text,compact:text.replaceAll(' ','')};
  });
  const byId=new Map(rows.map(row=>[row.id,row]));
  const current=()=>byId.get(location.hash.slice(1));
  const opened=new Set();
  let typing=false;

  function filter() {
    const words=normalize(query.value).split(' ').filter(Boolean);
    let total=0;
    for(const {row,text,compact} of entries){
      row.hidden=Boolean((family.value&&family.value!==row.dataset.family)||
        (regime.value&&regime.value!==row.dataset.regime)||
        !words.every(word=>text.includes(word)||compact.includes(word)));
      if(!row.hidden)total++;
    }
    control('count').textContent=total ? total+' of '+rows.length+' cases in source order'
      : 'No matching cases. Clear a filter or reset the search.';
  }
  function write(row,replace=false) {
    const url=new URL(location.href);
    for(const [key,input] of fields){
      if(input.value)url.searchParams.set(key,input.value);
      else url.searchParams.delete(key);
    }
    url.hash=row?.id||'relative-table';
    const state={...history.state,relativeCases:[...opened]};
    try{
      if(replace||url.href===location.href)history.replaceState(state,'',url);
      else history.pushState(state,'',url);
    } catch { /* Local filtering and native disclosure remain available. */ }
  }
  function change(replace=false){
    filter();
    const row=current();
    write(row?.hidden?null:row,replace);
  }
  function restore(){
    typing=false;
    const url=new URL(location.href);
    for(const [key,input] of fields){
      input.value=url.searchParams.get(key)||'';
      if(input.selectedIndex===-1)input.value='';
    }
    filter();
    const selected=current();
    // A direct link takes precedence over stale filters in a shared URL.
    if(selected?.hidden){
      for(const [,input] of fields)input.value='';
      filter();
    }
    opened.clear();
    for(const id of history.state?.relativeCases??[])if(byId.has(id))opened.add(id);
    if(selected)opened.add(selected.id);
    for(const row of rows)row.open=opened.has(row.id);
    if(selected)requestAnimationFrame(()=>{
      if(current()===selected)selected.scrollIntoView({block:'start'});
    });
  }
  for(const row of rows)row.addEventListener('toggle',()=>{
    // Opening a saved URL also fires toggle. Do not create a history cycle.
    if(row.open===opened.has(row.id))return;
    typing=false;
    if(row.open)opened.add(row.id);
    else opened.delete(row.id);
    const last=[...opened].reverse().map(id=>byId.get(id)).find(r=>!r.hidden);
    write(last);
  });
  query.addEventListener('input',()=>{change(typing);typing=true;});
  query.addEventListener('blur',()=>{typing=false;});
  for(const select of [family,regime])select.addEventListener('change',()=>change());
  control('reset').addEventListener('click',()=>{
    for(const [,input] of fields)input.value='';
    opened.clear();
    for(const row of rows)row.open=false;
    filter();
    write(null);
    query.focus();
  });
  window.addEventListener('hashchange',restore);
  window.addEventListener('popstate',restore);
  control('controls').hidden=false;
  restore();
}

mountTable();
