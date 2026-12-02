import './family-navigation.js';
import {theoryCell} from './theory-models.js';
import {theoryWindows} from './theory-windows.js';
import {theoryGrid,inspector,novikovReduction} from './theory-view.js';
import {tex} from './tex.js';

const root=document.querySelector('[data-theory]'), id=root.dataset.theory, config=theoryWindows[id];
document.querySelector('#atlas-theme').onclick=()=>document.querySelector('.site-header .theme-button')?.click();
async function start() {
  let sample;
  if(id!=='novikov') {
    const response=await fetch(new URL('./massprog.json',import.meta.url));
    if(!response.ok) throw new Error('HTTP '+response.status);
    sample=await response.json();
  }
  const url=new URL(location.href), query=url.searchParams;
  const state={...config.initial};
  const number=(key,fallback)=>query.has(key)&&/^-?\d+$/.test(query.get(key))?Number(query.get(key)):fallback;
  const page=query.get('page')==='infty'?Infinity:number('page',state.page);
  if(config.pages.includes(page)) state.page=page;
  const weight=number('weight',state.weight);
  if(config.weights?.includes(weight)) state.weight=weight;
  const n=number('stem',state.n),s=number('s',state.s);
  function selectable(n,s) {
    return n>=config.stems[0]&&n<=config.stems[1]&&s>=0&&s<=config.maxFiltration&&theoryCell(id,n,s,state.weight,state.page,sample).status==='known';
  }
  if(selectable(n,s)) Object.assign(state,{n,s});
  const plot=document.querySelector('#theory-plot');
  function draw(refocus=false) {
    plot.innerHTML=theoryGrid(id,config,state,sample);
    const p=state.page===Infinity?'\\infty':state.page;
    document.querySelector('#theory-title').innerHTML=tex('E_{'+p+'}^{'+(id==='novikov'?'s,t':'s,t,w')+'}');
    document.querySelector('#theory-inspector').innerHTML=inspector(id,state,sample);
    for(const b of root.querySelectorAll('[data-theory-page]')) b.setAttribute('aria-pressed',String(Number(b.dataset.theoryPage)===state.page));
    for(const b of root.querySelectorAll('[data-weight]')) b.setAttribute('aria-pressed',String(Number(b.dataset.weight)===state.weight));
    query.set('stem',state.n);query.set('s',state.s);query.set('page',state.page===Infinity?'infty':state.page);
    if(config.weights) query.set('weight',state.weight);
    history.replaceState(null,'',url);
    if(refocus) plot.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  }
  root.addEventListener('click',event=>{
    const b=event.target.closest('button');
    if(!b) return;
    if(b.hasAttribute('data-theory-cell')) {
      [state.n,state.s]=b.dataset.theoryCell.split(',').map(Number);
      draw(true);
    } else if(b.hasAttribute('data-weight')) {state.weight=Number(b.dataset.weight);draw();}
    else if(b.hasAttribute('data-theory-page')) {state.page=Number(b.dataset.theoryPage);draw();}
    else if(b.hasAttribute('data-reduce')) reduce(b.closest('.ax-theory-reduce'));
  });
  function reduce(group) {
    const coefficient=group.querySelector('input');
    if(coefficient.reportValidity()) group.querySelector('output').innerHTML=novikovReduction(BigInt(coefficient.value));
  }
  root.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.id==='novikov-coefficient') {event.preventDefault();reduce(event.target.closest('.ax-theory-reduce'));}
  });
  plot.addEventListener('keydown',event=>{
    const shift={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[event.key];
    if(!shift) return;
    event.preventDefault();
    const n=state.n+shift[0], s=state.s+shift[1];
    if(selectable(n,s)) {Object.assign(state,{n,s});draw(true);}
  });
  draw();root.dataset.ready='true';
}
start().catch(error=>{const status=document.querySelector('#atlas-status');status.hidden=false;status.textContent='Chart unavailable · '+error.message;});
