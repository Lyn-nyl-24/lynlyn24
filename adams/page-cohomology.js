import {transition} from './trace.js';
import {notation,tex} from './tex.js';

// Vectors and certificates use zero-based supports. Elimination pairs each
// pivot with the original column combination that produced it over F_2.
const unit=i=>1n<<BigInt(i);
const mask=indices=>indices.reduce((bits,i)=>bits^unit(i),0n);
function support(bits) {
  const indices=[];
  for(let i=0;bits;i++,bits>>=1n) if(bits&1n) indices.push(i);
  return indices;
}
function reduce(pivots,value,witness=0n) {
  while(value) {
    const row=pivots.get(value & -value);
    if(!row) break;
    value^=row.value;
    witness^=row.witness;
  }
  return {value,witness};
}
function add(pivots,value,witness=0n) {
  const row=reduce(pivots,value,witness);
  if(row.value) pivots.set(row.value & -row.value,row);
  return row;
}
function apply(columns,indices) {
  let value=0n;
  for(const i of indices) {
    if(columns[i]==null) return null;
    value^=mask(columns[i]);
  }
  return support(value);
}
// Change coordinates modulo earlier boundaries, giving those boundaries the
// zero coordinate in the quotient and the displayed page basis unit coordinates.
function projection(basis,boundaries=[]) {
  if(!basis || !boundaries) return null;
  const pivots=new Map();
  boundaries.forEach(vector=>add(pivots,mask(vector)));
  basis.forEach((vector,i)=>{
    if(!add(pivots,mask(vector),unit(i)).value) throw new Error('Dependent Adams page basis');
  });
  return vector=>{
    if(vector===null) return null;
    const row=reduce(pivots,mask(vector));
    return row.value?null:support(row.witness);
  };
}
function pageSpace(sphere,atlas,n,s,r) {
  const position=[n,s], cell=atlas.index.get(position.join(','));
  const outside=n>=0 && s>=0 && (n>sphere.maxStem || n+s>sphere.maxT);
  if(outside) return {position,monomials:[],basis:null,project:null,cell:null};
  const trace=transition(sphere,cell,r);
  const monomials=cell?.[2]??[];
  const basis=r===2?monomials.map((_,i)=>[i]):trace[0];
  let old=[];
  for(let k=2;cell && k<r;k++) {
    const earlier=transition(sphere,cell,k);
    if(earlier[6]===null) {old=null;break;}
    for(const [,image] of earlier[3]) old.push(image);
  }
  return {position,monomials,basis,project:projection(basis,old),cell};
}
function rawColumns(domain,target,r) {
  if(!domain.basis) return null;
  if(!domain.basis.length) return [];
  if(target.basis?.length===0) return domain.basis.map(()=>[]);
  if(!target.project) return domain.basis.map(()=>null);
  const cell=domain.cell;
  if(r===2) return cell[6].map(target.project);
  const rows=cell[3], coordinates=projection(rows.map(([source])=>source));
  const columns=rows.map(([,level,image])=>{
    if(level<=9000 || 10000-level>r) return [];
    return 10000-level===r?image:null;
  });
  return domain.basis.map(vector=>target.project(apply(columns,coordinates(vector))));
}
const known=columns=>columns!==null && columns.every(column=>column!==null);
function frame(space) {
  return {position:space.position,monomials:space.monomials,basis:space.basis};
}
function incomingMap(domain,middle,r,trace) {
  const columns=rawColumns(domain,middle,r);
  if(known(columns) || trace[6]===null || !middle.project) {
    return {domain:frame(domain),target:frame(middle),columns,kind:'full'};
  }
  // At the edge the full neighboring domain can be outside the displayed
  // slice. Its archived independent image pairs still span the entire image.
  const pairs=trace[3];
  return {domain:{...frame(domain),basis:pairs.map(([source])=>source)},target:frame(middle),
    columns:pairs.map(([,image])=>middle.project(image)),kind:'image-generators'};
}
function outgoingMap(middle,target,r,trace) {
  const columns=rawColumns(middle,target,r);
  const full={domain:frame(middle),target:frame(target),columns,kind:'full'};
  if(known(columns) || !middle.project || !middle.basis || !trace[1] || trace[5]===null) return full;
  // The kernel and the source witnesses of the independent nonzero images
  // split the domain. Coordinates on the latter give the map onto its image.
  const pairs=trace[2];
  const kernel=trace[1].map(middle.project), complement=pairs.map(([x])=>middle.project(x));
  if(kernel.includes(null) || complement.includes(null)) return full;
  const project=projection(complement,kernel);
  return {domain:full.domain,target:{...frame(target),basis:pairs.map(([,y])=>y)},
    columns:middle.basis.map((_,i)=>project([i])),kind:'onto-image'};
}
function eliminate(columns) {
  const pivots=new Map(),kernel=[],image=[],reductions=[];
  columns.forEach((column,i)=>{
    const row=add(pivots,mask(column),unit(i));
    reductions.push({combination:support(row.witness),value:support(row.value)});
    if(row.value) image.push(column);
    else kernel.push(support(row.witness));
  });
  return {kernel,image,reductions};
}

export function pageCohomology(sphere,atlas,n,s,r) {
  const result={schema:'adams-page-cohomology/v1',archive:sphere.version,source:sphere.source,
    attribution:sphere.attribution,license:sphere.license,prime:2,indexBase:0,n,s,t:n+s,r,
    status:'outside',dimension:null,cycles:null,boundaries:null,representatives:null,compositeZero:null};
  if(![n,s,r].every(Number.isInteger) || n<0 || s<0 || n>sphere.maxStem || n+s>sphere.maxT || r<2 || r>sphere.lastPage) return result;
  if(r===sphere.lastPage) return {...result,status:'last-page'};
  const source=pageSpace(sphere,atlas,n+1,s-r,r),middle=pageSpace(sphere,atlas,n,s,r),target=pageSpace(sphere,atlas,n-1,s+r,r);
  const trace=transition(sphere,middle.cell,r);
  const A=incomingMap(source,middle,r,trace), B=outgoingMap(middle,target,r,trace);
  Object.assign(result,{status:'partial',A,B,pageBasis:frame(middle),archiveDimension:atlas.dimension(n,s,r+1)});
  if(known(A.columns)) {
    const reduced=eliminate(A.columns);
    result.boundaries=reduced.image;
    A.reductions=reduced.reductions;
  }
  if(known(B.columns)) {
    const reduced=eliminate(B.columns);
    result.cycles=reduced.kernel;
    B.reductions=reduced.reductions;
  }
  if(!middle.basis || !result.cycles || !result.boundaries) return result;
  for(const boundary of result.boundaries) {
    if(apply(B.columns,boundary).length) throw new Error('Consecutive Adams differentials have nonzero composite');
  }
  result.compositeZero=true;
  const span=new Map();
  result.boundaries.forEach(vector=>add(span,mask(vector)));
  result.representatives=result.cycles.filter(vector=>add(span,mask(vector)).value!==0n);
  result.dimension=result.representatives.length;
  if(result.archiveDimension!=null && result.archiveDimension!==result.dimension) throw new Error('Cohomology and archive dimensions differ');
  result.status='complete';
  return result;
}

function matrix(map,symbol) {
  const rows=map.target.basis?.length, cols=map.domain.basis?.length;
  if((rows==null || cols==null) && (rows===0 || cols===0)) return tex(symbol+'=0');
  if(rows==null || cols==null) return tex(symbol+'=\\mathord{?}');
  if(!rows || !cols) return tex(symbol+'=0_{'+rows+'\\times '+cols+'}');
  const entries=Array.from({length:rows},(_,i)=>Array.from({length:cols},(_,j)=>
    map.columns?.[j]==null?'?':map.columns[j].includes(i)?'1':'0').join('&')).join('\\\\');
  return tex(symbol+'=\\begin{pmatrix}'+entries+'\\end{pmatrix}');
}
function basisLabels(space) {
  return (space.basis??[]).map(indices=>indices.map(i=>notation(space.monomials[i]??'e_{'+i+'}')).join('+') || '0');
}
function vectors(space,vectors) {
  if(vectors===null) return '<span>Undetermined</span>';
  if(!vectors.length) return tex('0');
  const basis=space.basis;
  return vectors.map(v=>tex((apply(basis,v)??[]).map(i=>notation(space.monomials[i]??'e_{'+i+'}')).join('+') || '0')).join(', ');
}
function basisLine(label,space) {
  const labels=basisLabels(space);
  return '<div><span>'+label+'</span> '+(space.basis===null?'Undetermined':labels.length?labels.map(x=>tex(x)).join(', '):tex('\\varnothing'))+'</div>';
}
function reductions(map,symbol,domain,target) {
  if(!map.reductions?.length) return '';
  const word=(indices,letter)=>indices.map(i=>letter+'_{'+(i+1)+'}').join('+') || '0';
  return '<div>'+map.reductions.map(row=>tex(symbol+'('+word(row.combination,domain)+')='+word(row.value,target))).join(', ')+'</div>';
}
const er=(r,n,s)=>'E_{'+r+'}^{'+s+','+(n+s)+'}';
export function pageCohomologyHtml(result,step='maps') {
  const {r,n,s,A,B}=result;
  if(result.status==='last-page') return '<p>The archived transitions end at '+tex('E_{'+r+'}')+'. Select '+tex('E_{'+(r-1)+'}')+' to compute this page.</p>';
  if(result.status==='outside') return '<p>This position is outside the chart archive.</p>';
  const shape='<p>'+tex(er(r,n+1,s-r)+'\\xrightarrow{A}'+er(r,n,s)+'\\xrightarrow{B}'+er(r,n-1,s+r))+'</p>';
  if(step==='cycles') {
    const certificate=reductions(A,'A','u','v')+reductions(B,'B','v','w');
    return shape+'<h4>Cycles</h4><p>'+tex('Z=\\ker B')+'</p><div>'+vectors(result.pageBasis,result.cycles)+
      '</div><h4>Boundaries</h4><p>'+tex('D=\\operatorname{im} A')+'</p><div>'+vectors(result.pageBasis,result.boundaries)+'</div>'+
      (result.compositeZero?'<p>'+tex('BA=0,\\qquad D\\subseteq Z')+'</p>':'')+
      (certificate?'<details><summary>Column reduction</summary><p>'+tex('u_i,v_i,w_i')+
        ' index the ordered source, middle and target bases on the matrices step, starting at one. Zero columns give kernel vectors.</p>'+certificate+'</details>':'');
  }
  if(step==='quotient') {
    const formula=tex(er(r+1,n,s)+'=\\ker B/\\operatorname{im} A');
    if(result.dimension===null) return '<p>'+formula+'</p><p>The available differential data leave the quotient undetermined.</p>';
    return '<p>'+formula+'</p><p>'+tex('\\dim '+er(r+1,n,s)+'='+result.cycles.length+'-'+result.boundaries.length+'='+result.dimension)+
      '</p><h4>Quotient representatives</h4><div>'+vectors(result.pageBasis,result.representatives)+'</div>';
  }
  return shape+'<div class="cohomology-matrices"><p>'+matrix(A,'A')+'</p><p>'+matrix(B,'B')+'</p></div>'+
    basisLine(A.kind==='image-generators'?'Incoming source witnesses':'Source basis',A.domain)+basisLine('Middle basis',result.pageBasis)+
    basisLine(B.kind==='onto-image'?'Outgoing image basis':'Target basis',B.target)+
    (A.kind==='image-generators'?'<p>The incoming columns use one source witness for each independent image.</p>':'')+
    (B.kind==='onto-image'?'<p>The outgoing matrix uses coordinates in its image.</p>':'');
}
