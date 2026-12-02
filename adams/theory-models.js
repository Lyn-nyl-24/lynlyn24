import {tex} from './tex.js';

const outside=()=>({status:'outside',groupTex:'?',dimension:null,detailHtml:'<p>Outside the calculation window.</p>'});
const term=(groupTex,dimension,detailHtml)=>({status:'known',groupTex,dimension,detailHtml});
const massprogIndices=new WeakMap();

function motivic(id,n,s,w,page,sample) {
  if(page!==2||!sample?.rows||!Number.isInteger(w)) return outside();
  let index=massprogIndices.get(sample);
  if(!index) {
    index=new Map(sample.rows.map(([field,f,t,weight,dim])=>[[field,f,t,weight].join(','),dim]));
    massprogIndices.set(sample,index);
  }
  const field=id==='motivic-c'?'Complex':'Real', t=s+n;
  const dimension=index.get([field,s,t,w].join(','));
  if(dimension===undefined) return outside();
  const group=dimension===0?'0':dimension===1?'\\mathbb F_2':'\\mathbb F_2^{'+dimension+'}';
  return term(group,dimension,'<p>The '+field.toLowerCase()+' MassProg resolution gives '+
    tex('\\dim_{\\mathbb F_2}\\operatorname{Ext}^{'+s+','+t+','+w+'}='+dimension)+
    ' at this weight.</p><p>Internal degree '+tex('t='+t)+' · Adams filtration '+tex('s='+s)+'</p>');
}

function novikov(n,s,page) {
  if(n<0||n>3||s<0||!(page===Infinity||Number.isInteger(page)&&page>=2)) return outside();
  if(s===0&&n===0) return term('\\mathbb Z_{(3)}',null,'<p>The unit lies in degree zero. Its cobar differential vanishes because the left and right units agree on scalars. The unit survives to the abutment.</p>');
  if(s===1&&n===3) return term('\\mathbb Z/3',1,'<p>The primitive '+tex('t_1')+' gives a cocycle. The coboundary '+
    tex('d(v_1)=3[t_1]')+' makes its class '+tex('\\alpha_1')+' of order three. An incoming differential would have negative filtration. Every outgoing target vanishes by the normalized cobar degree bound.</p>');
  return term('0',0,'<p>'+((s>0&&n<3*s)?'Every normalized cobar factor has internal degree at least four. Here '+
    tex('t='+String(n+s)+'<4s='+String(4*s))+', so the cochain group vanishes.':
    'The coefficient ring has positive generators only in degrees divisible by four. The cochain group in this degree vanishes.')+'</p>');
}

export function theoryCell(id,n,s,w,page,sample) {
  if(!Number.isInteger(n)||!Number.isInteger(s)) return outside();
  if(id==='novikov') return novikov(n,s,page);
  if(id==='motivic-c'||id==='motivic-r') return motivic(id,n,s,w,page,sample);
  return outside();
}
