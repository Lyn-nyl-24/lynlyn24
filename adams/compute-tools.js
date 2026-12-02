import {cellKey,chartValue} from './chart.js';
import {computeCobar} from './cobar.js';
import {mountCochainInspector} from './cochain-inspector.js';
import {mountResolutionWorkbench} from './resolution-workbench.js';
import {tex,formula} from './tex.js';

import {save} from './download.js';
export {save} from './download.js';

export function mountComputations(root,getIndex,archive) {
  const el=id=>root.querySelector('#'+id);
  const resolution=mountResolutionWorkbench(root,getIndex,archive);
  if(!el('ad-example')) return {resolution};
  let cobarResult,cochainInspector;
  function number(id) {
    const field = el(id);
    if (!field.reportValidity()) throw new Error('Check the input range.');
    return field.valueAsNumber;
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
      const index = getIndex();
      if (index) html += '<p>Lin–Wang–Xu '+tex('E_2')+' dimension ' + chartValue(index.get(cellKey(t-s,s)),2) + ' · cobar dimension ' + result.dimension + '</p>';
      el('ad-cobar-result').innerHTML = html;
      const inspector = document.createElement('section');
      el('ad-cobar-result').append(inspector);
      cochainInspector=mountCochainInspector(inspector,result);
      cobarResult = result;
      el('ad-export-cobar').hidden = false;
    } catch (error) {el('ad-cobar-result').textContent = error.message;}
  };
  el('ad-export-cobar').onclick = () => save('cobar-' + cobarResult.s + '-' + cobarResult.t + '.json',
    {...cobarResult,cochain:cochainInspector.getCalculation()});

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

  let massLoading;
  function loadMassProg() {
    if (!massLoading) {
      massLoading = initMassProg().catch(error => {
        el('mass-result').textContent = 'Could not load MassProg data · '+error.message;
        massLoading = null;
      });
    }
    return massLoading;
  }
  return {loadMassProg,resolution};
}
