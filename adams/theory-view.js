import {theoryCell} from './theory-models.js';
import {tex} from './tex.js';

export function theoryGrid(id,config,state,sample) {
  const {weight,page}=state;
  const [first,last]=config.stems;
  const stems=Array.from({length:last-first+1},(_,i)=>first+i);
  const rows=[];
  for(let s=config.maxFiltration;s>=0;s--) {
    const cells=stems.map(n=>{
      const cell=theoryCell(id,n,s,weight,page,sample);
      if(cell.status!=='known') return '<td class="ax-theory-outside" aria-label="Outside calculation window">—</td>';
      const active=n===state.n&&s===state.s;
      const zero=cell.dimension===0;
      const multiple=cell.dimension>1;
      const count=zero?'zero':multiple?cell.dimension+' classes':cell.dimension===null?'rank one over the local integers':'one class';
      return '<td><button type="button" class="ax-theory-point" data-theory-cell="'+n+','+s+'" data-kind="'+
        (zero?'zero':multiple?'multiple':'single')+'" aria-label="Stem '+n+', filtration '+s+', '+count+'" tabindex="'+(active?0:-1)+'" aria-pressed="'+active+'">'+
        (zero?'·':multiple?'●●':'●')+'</button></td>';
    }).join('');
    rows.push('<tr><th scope="row">'+s+'</th>'+cells+'</tr>');
  }
  return '<table class="ax-theory-grid" aria-label="Page terms by stem and filtration"><thead><tr><th scope="col">'+tex('s\\backslash n')+
    '</th>'+stems.map(n=>'<th scope="col">'+n+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}

export function inspector(id,state,sample) {
  const {n,s,weight,page}=state,t=n+s;
  const cell=theoryCell(id,n,s,weight,page,sample);
  const motivic=id!=='novikov';
  const indices=s+','+t+(motivic?','+weight:'');
  const pageName=page===Infinity?'\\infty':page;
  const compare=motivic?'<p class="ax-theory-compare"><a href="../motivic-'+(id==='motivic-c'?'r':'c')+
    '/?stem='+n+'&amp;s='+s+'&amp;weight='+weight+'&amp;page=2">Compare over '+tex(id==='motivic-c'?'\\mathbb R':'\\mathbb C')+' →</a></p>':'';
  const calculator=!motivic&&n===3&&s===1?'<div role="group" aria-label="Cobar coefficient reduction" class="ax-theory-reduce"><label for="novikov-coefficient">Coefficient of '+tex('[t_1]')+
    '</label><input id="novikov-coefficient" type="text" inputmode="text" value="1" maxlength="12" pattern="-?[0-9]+" required>'+
    '<button type="button" data-reduce>Reduce</button><output aria-live="polite">'+novikovReduction(1n)+'</output></div>':'';
  return '<header><h2>Selected term</h2><span>Stem '+n+'</span></header>'+
    '<div class="ax-theory-equation">'+tex('E_{'+pageName+'}^{'+indices+'}\\cong '+cell.groupTex,true)+'</div>'+
    '<div class="ax-theory-degree">'+tex('n=t-s='+n+',\\quad s='+s+(motivic?',\\quad w='+weight:''))+'</div>'+
    '<div class="ax-theory-proof">'+cell.detailHtml+calculator+compare+'</div>';
}

// In internal degree four the BP cobar differential sends v1 to 3[t1].
export function novikovReduction(k) {
  const residue=(k%3n+3n)%3n, quotient=(k-residue)/3n;
  const multiple=(a,x)=>a===0n?'0':a===1n?x:a===-1n?'-'+x:String(a)+x;
  return '<span>'+tex(multiple(k,'[t_1]')+'=')+'</span> <span>'+tex(multiple(residue,'[t_1]'))+'</span> '+
    '<span>'+tex('+\\,d('+multiple(quotient,'v_1')+')')+'</span><br>'+
    '<span>'+tex('\\operatorname{cl}('+multiple(k,'[t_1]')+')=')+'</span> '+tex(multiple(residue,'\\alpha_1'));
}
