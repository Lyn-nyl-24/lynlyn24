import {cellKey} from './chart.js';
import {groupText} from './stems.js';
import {bocksteinHtml, mooreSequence, transition} from './trace.js';
import {notation, tex} from './tex.js';

const line = (label, ...equations) => '<div class="exact-line"><h4>' + label + '</h4>' +
  equations.map(equation => '<div>' + tex(equation, true) + '</div>').join('') + '</div>';
const note = text => '<p class="exact-note">' + text + '</p>';
const arrow = label => '\\xrightarrow{' + label + '}';
const short = (left,middle,right) => [0,left,middle,right,0].join('\\to ');
const term = (r,s,t) => 'E_{'+r+'}^{'+s+','+t+'}';
const field = d => d == null ? '?' : d===0 ? '0' : d===1 ? '\\mathbb F_2' : '\\mathbb F_2^{'+d+'}';

function pageSequences(r,n,s,atlas,sphere) {
  const t=n+s, here=term(r,s,t), next=term(r+1,s,t);
  const local = line('Adjacent differentials',
    term(r,s-r,t-r+1)+arrow('A=d_{'+r+'}')+here+arrow('B=d_{'+r+'}')+term(r,s+r,t+r-1));
  const kernel = '0\\to\\ker B\\hookrightarrow '+here+arrow('B')+'\\operatorname{im}B\\to0';
  const quotient = '0\\to\\operatorname{im}A\\hookrightarrow\\ker B\\twoheadrightarrow '+next+'\\to0';
  const inside = n>=0 && s>=0 && n<=sphere.maxStem && t<=sphere.maxT;
  const trace = transition(sphere,atlas.index.get(cellKey(n,s)),r,inside);
  if (!trace) {
    return local+line('Cycles',kernel)+line('Cycles modulo boundaries',quotient)+
      note(inside?'Numerical transitions are available from E₂ through E₁₂.':'This bidegree is outside the numerical archive.');
  }
  const before=atlas.dimension(n,s,r), after=atlas.dimension(n,s,r+1);
  const [,cycles,outgoing,incoming,,outRank,inRank]=trace;
  const dimKer=cycles?.length ?? (before!=null && outRank!=null ? before-outRank : null);
  let result=local+line('Cycles',kernel,short(field(dimKer),field(before),field(outRank)))+
    line('Cycles modulo boundaries',quotient,short(field(inRank),field(dimKer),field(after)));
  if ([before,outRank,inRank,after].every(Number.isInteger)) {
    result+=line('Dimension', '\\dim '+next+'='+before+'-'+outRank+'-'+inRank+'='+after);
  } else {
    const bounds=[];
    if(outRank===null && outgoing.length) bounds.push('\\operatorname{rank}B\\ge '+outgoing.length);
    if(inRank===null && incoming.length) bounds.push('\\operatorname{rank}A\\ge '+incoming.length);
    if(bounds.length) result+=line('Known rank bounds',bounds.join(',\\qquad '));
    result+=note('A question mark denotes an undetermined dimension.');
  }
  return result;
}

function towerSequences(record,n,s,spectrum='\\mathbb S') {
  const H='H\\mathbb F_2', T=k=>'T_{'+k+'}', K=k=>'K_{'+k+'}', pi=k=>'\\pi_{'+k+'}';
  const [q,f]=record.source, r=record.r, final=f+r;
  return line('Adams stage',
    'T_0=('+spectrum+')^{\\wedge}_2,\\qquad H='+H+',\\qquad '+K(s)+'=H\\wedge '+T(s))+
    line('Cofiber sequence',T(s+1)+arrow('i')+T(s)+arrow('j')+K(s)+arrow('\\partial')+'\\Sigma '+T(s+1))+
    line('Long exact sequence',pi(n)+T(s+1)+arrow('i_*')+pi(n)+T(s)+arrow('j_*')+pi(n)+K(s)+
      arrow('\\partial_*')+pi(n-1)+T(s+1)+arrow('i_*')+pi(n-1)+T(s))+
    line('Lift of a source representative',
      'x\\in '+pi(q)+K(f)+',\\qquad y\\in '+pi(q-1)+T(final),
      'i_*^{'+(r-1)+'}y=\\partial_*x,\\qquad d_{'+r+'}[x]=[j_*y]\\in '+term(r,final,q-1+final));
}

function alternatives(name,groups) {
  const values=groups.map(v=>notation(groupText(v)));
  return values.length===1 ? name+'\\cong '+values[0] :
    name+'\\in\\bigl\\{'+values.join(',\\;')+'\\bigr\\}\\quad\\text{up to isomorphism}';
}

function mooreSequences(n,m,table,sphere) {
  if(!Number.isSafeInteger(m) || m<2) return note('Enter an integer multiplier of at least 2.');
  if(m>1000) return note('Use a multiplier of at most 1000.');
  const S='\\mathbb S',M='M('+m+')', H='\\pi_{'+n+'}'+M;
  const group=k=>'\\pi_{'+k+'}^{S}', a=group(n), b=group(n-1), multiply=arrow('\\times '+m);
  const formal=line('Moore cofiber',S+multiply+S+arrow('i')+M+arrow('u')+'\\Sigma'+S)+
    line('Long exact sequence',a+multiply+a+arrow('i_*')+H+arrow('u_*')+b+multiply+b)+
    line('Extension',short(a+'/'+m+a,H,b+'['+m+']')) + bocksteinHtml(m,true);
  if(n<0) return formal+line('Connective range',H+'=0');
  if(n>90) return formal+note('The integral sphere table covers stems 0–90.');
  if(!table) return formal+note('Integral sphere data unavailable.');
  const {cokernel,kernel,middle}=mooreSequence(n,m,table,sphere);
  const onePair=cokernel.length===1 && kernel.length===1;
  let evaluated;
  if(onePair) {
    const groupMiddle=middle?.length===1 ? notation(groupText(middle[0])) : H;
    evaluated=line('At stem '+n,short(notation(groupText(cokernel[0])),groupMiddle,notation(groupText(kernel[0]))));
  } else {
    evaluated=line('Endpoint groups',alternatives(a+'/'+m+a,cokernel),alternatives(b+'['+m+']',kernel));
  }
  return formal+evaluated+(middle?line('Middle group',alternatives(H,middle)):note('The middle group requires additional extension data.'));
}

function attachingSequence(n,cofiber) {
  const {sourceDegree:k,attachingMap:f,tex:X}=cofiber, S='\\mathbb S', group=i=>'\\pi_{'+i+'}^{S}';
  const middle='\\pi_{'+n+'}('+X+')', multiply=arrow(f+'_*');
  return line('Attaching cofiber','\\Sigma^{'+k+'}'+S+arrow(f)+S+arrow('i')+X+arrow('q')+'\\Sigma^{'+(k+1)+'}'+S)+
    line('Long exact sequence at stem '+n,group(n-k)+multiply+group(n)+arrow('i_*')+middle+arrow('q_*')+group(n-k-1)+multiply+group(n-1))+
    line('Extension',short('\\operatorname{coker}('+f+'_*\\colon '+group(n-k)+'\\to '+group(n)+')',middle,
      '\\ker('+f+'_*\\colon '+group(n-k-1)+'\\to '+group(n-1)+')'));
}

export function exactHtml({record,position,page,endpoint='source',mode='page',atlas,sphere,table,cofiber,multiplier=2}) {
  if(!record && !position) return '';
  const [n,s]=record?record[endpoint]:position;
  const r=record?.r??page;
  const contents=mode==='tower'?towerSequences(record??{source:position,r},n,s,cofiber?.tex):
    mode==='attached'&&cofiber?attachingSequence(n,cofiber):mode==='moore'?mooreSequences(n,multiplier,table,sphere):
    pageSequences(r,n,s,atlas,sphere);
  return '<section class="exact-sheet">'+contents+'</section>';
}
