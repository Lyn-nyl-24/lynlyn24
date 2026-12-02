import {tex,notation} from './tex.js';
import {groupText} from './stems.js';

export const subscript = n=>String(n).replace(/\d/g,x=>'₀₁₂₃₄₅₆₇₈₉'[x]);

export function integralValue(result) {
  if(result.kind==='outside') return '<span title="Outside the integral table" aria-label="Outside the integral table">—</span>';
  if(result.kind==='degree') return tex('\\mathbb Z');
  return result.alternatives.map(alt=>tex(notation(groupText(alt.invariants)))).join(' <small>or</small> ');
}

export function differentialHtml(record) {
  const input=record.input===null?'?':notation(record.input);
  const output=record.output===null?'?':notation(record.output);
  return tex('d_{'+record.r+'}\\!\\left('+input+'\\right)='+output);
}

export function positionHtml(n,s,r,dimension,basis,labels) {
  const space=dimension===0?'0':'\\mathbb F_2'+(dimension>1?'^{'+dimension+'}':'');
  const value=dimension===undefined?'<span class="ax-missing">Outside archive</span>':
    dimension===null?tex('\\dim E_{'+r+'}^{'+s+','+(n+s)+'}={?}'):tex('E_{'+r+'}^{'+s+','+(n+s)+'}\\cong '+space);
  const terms=basis?.map(support=>support.map(i=>notation(labels[i]??'e_{'+i+'}')).join('+')||'0');
  return '<div class="ax-coordinate">'+tex('(t-s,s)=('+n+','+s+')')+'</div><div class="ax-cell-value">'+
    value+(terms?.length?' <span class="ax-basis" aria-label="Basis representatives">'+terms.map(entry=>tex(entry)).join('<span aria-hidden="true">, </span>')+'</span>':'')+'</div>';
}
