// Decreasing filtrations on finite cochain complexes, over a prime field.
// Stacks Project, §12.24, especially Lemmas 12.24.2 and 12.24.11.
// https://stacks.math.columbia.edu/tag/012K
const example = (id,title,description,basis,d) => ({
  id,title,description,prime:3,basis:basis.map(([id,n,p])=>({id,n,p})),d,
});

export const filteredExamples = [
  example('vertical','A vertical differential',
    'The differential sends a to b in the same column. This pair disappears on the first page and c survives.',
    [['a',0,0],['b',1,0],['c',1,1]],{a:{b:1}}),
  example('horizontal','Moving one column',
    'The image of a lies one column to the right. It first appears on the first page, where a maps to b. The class of c survives.',
    [['a',0,0],['b',1,1],['c',1,0]],{a:{b:1}}),
  example('zigzag','A two-step zigzag',
    'The first image of x is a, already a vertical boundary. Subtract y from x to cancel a. The remaining image is −b, two columns away.',
    [['x',1,0],['y',1,1],['a',2,1],['b',2,2]],{x:{a:1},y:{a:1,b:1}}),
  example('higher','A three-step zigzag',
    'Subtracting y from x leaves the image −b. Adding z cancels that term and leaves c. The differential crosses three columns.',
    [['x',2,0],['y',2,1],['z',2,2],['a',3,1],['b',3,2],['c',3,3]],
    {x:{a:1},y:{a:1,b:1},z:{b:1,c:1}}),
  example('collapse','Collapse and total degree',
    'All differentials vanish. Two classes share a cell and one lies in another column. All three contribute to the same total degree.',
    [['a',2,0],['b',2,0],['c',2,2]],{}),
  example('cancellation','Two equal columns',
    'Both x and y map to a + b. Their difference survives. In the target, one relation identifies the class of b with the negative of the class of a.',
    [['x',0,0],['y',0,0],['a',1,1],['b',1,1]],{x:{a:1,b:1},y:{a:1,b:1}}),
  example('characteristic','Changing the field',
    'The differential sends x to twice a. In characteristic two it vanishes. In characteristic three the coefficient is invertible and both classes disappear.',
    [['x',0,0],['a',1,1]],{x:{a:2}}),
];

const zero = size => Array(size).fill(0);
function unit(size,i) {
  const v=zero(size);
  v[i]=1;
  return v;
}
const mod = (a,p) => (a%p+p)%p;
function inverse(x,p) {
  let result=1;
  for(let exponent=p-2;exponent;exponent>>=1) {
    if(exponent&1) result=result*x%p;
    x=x*x%p;
  }
  return result;
}
function addMultiple(v,c,w,p) {
  if(c) for(let i=0;i<v.length;i++) v[i]=mod(v[i]+c*w[i],p);
}

// Column elimination with a simultaneous change of basis. Each pivot vector
// equals the input matrix times its recorded coordinates. Dependent columns
// give a kernel basis, including when all target coordinates vanish.
function eliminate(columns,prime) {
  const pivots=[],independent=[],kernel=[];
  function reduce(vector) {
    const rest=vector.slice(),coordinates=zero(columns.length);
    for(const {index,value,lift} of pivots) {
      const factor=rest[index];
      addMultiple(rest,-factor,value,prime);
      addMultiple(coordinates,factor,lift,prime);
    }
    return {rest,coordinates};
  }
  columns.forEach((column,j)=>{
    const {rest,coordinates}=reduce(column);
    const relation=unit(columns.length,j);
    addMultiple(relation,-1,coordinates,prime);
    const index=rest.findIndex(Boolean);
    if(index<0) kernel.push(relation);
    else {
      const factor=inverse(rest[index],prime);
      const scale=x=>x*factor%prime;
      pivots.push({index,value:rest.map(scale),lift:relation.map(scale)});
      independent.push(j);
    }
  });
  return {independent,kernel,reduce};
}

function quotient(cycles,boundaries,prime) {
  const system=eliminate([...boundaries,...cycles],prime);
  const denominator=[],representatives=[];
  for(const i of system.independent) {
    if(i<boundaries.length) denominator.push(boundaries[i]);
    else representatives.push(cycles[i-boundaries.length]);
  }
  function project(vector) {
    const {rest,coordinates}=system.reduce(vector);
    if(rest.some(Boolean)) throw new Error('Differential outside the target cycle space.');
    return system.independent.filter(i=>i>=boundaries.length).map(i=>coordinates[i]);
  }
  return {denominator,representatives,project};
}

const record = value => value!==null && typeof value==='object' && !Array.isArray(value)
  && [Object.prototype,null].includes(Object.getPrototypeOf(value));

function complex(input,prime) {
  // Each elementary operation is reduced immediately. Products of residues
  // and their sums with a residue remain exact JavaScript integers.
  if(!Number.isSafeInteger(prime)||prime<2||prime>65521) throw new RangeError('Choose a prime from 2 to 65521.');
  for(let k=2;k*k<=prime;k++) if(prime%k===0) throw new RangeError('The characteristic must be prime.');
  const {basis,d={}}=input;
  if(!Array.isArray(basis)||basis.length>48) throw new RangeError('Expected a basis of at most 48 generators.');
  const ids=new Map();
  for(const [i,item] of basis.entries()) {
    if(!record(item)||typeof item.id!=='string'||!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(item.id)||ids.has(item.id))
      throw new TypeError('Use distinct generator identifiers.');
    for(const index of [item.n,item.p]) if(!Number.isSafeInteger(index)||Math.abs(index)>1000000)
      throw new RangeError('Degrees and filtrations must be integers of absolute value at most 1000000.');
    ids.set(item.id,i);
  }
  const weights=basis.length?basis.map(v=>v.p):[0];
  const minP=Math.min(...weights),maxP=Math.max(...weights);
  if(maxP-minP>32) throw new RangeError('Filtration width exceeds 32.');
  const columns=basis.map(()=>zero(basis.length));
  if(!record(d)) throw new TypeError('Expected a differential indexed by source.');
  for(const [from,image] of Object.entries(d)) {
    if(!ids.has(from)||!record(image)) throw new TypeError('Invalid differential source or image for '+from+'.');
    const i=ids.get(from);
    for(const [to,coefficient] of Object.entries(image)) {
      if(!ids.has(to)||!Number.isSafeInteger(coefficient)) throw new TypeError('Invalid target or coefficient for '+to+'.');
      const j=ids.get(to);
      const value=mod(coefficient,prime);
      if(value && (basis[j].n!==basis[i].n+1||basis[j].p<basis[i].p))
        throw new RangeError('The differential must raise degree by one and preserve the decreasing filtration.');
      columns[i][j]=value;
    }
  }
  function apply(vector) {
    const result=zero(basis.length);
    vector.forEach((c,i)=>addMultiple(result,c,columns[i],prime));
    return result;
  }
  if(columns.some(v=>apply(v).some(Boolean))) throw new RangeError('The differential must satisfy d² = 0.');
  return {basis,minP,maxP,columns,apply};
}

// F^p C^n is spanned by basis elements of degree n with filtration >= p.
// All vectors returned to the caller are sparse cochains in the input basis.
// Matrix columns correspond to the source representatives, rows to the target.
export function filteredSequence(input,prime=input.prime) {
  const {basis,minP,maxP,columns,apply}=complex(input,prime);
  const stable=maxP-minP+1;
  const sparse=v=>Object.fromEntries(v.flatMap((c,i)=>c?[[basis[i].id,c]]:[]));
  const degrees=[...new Set(basis.map(v=>v.n))].sort((a,b)=>a-b);
  const indices=basis.map((_,i)=>i);
  const inDegree=n=>indices.filter(i=>basis[i].n===n);

  // L(n,p,k) = {x in F^p C^n : dx in F^k C^(n+1)}. Restricting the
  // matrix before taking its kernel retains all higher-filtration corrections.
  function lifts(n,p,k) {
    const source=inDegree(n).filter(i=>basis[i].p>=p);
    const below=inDegree(n+1).filter(i=>basis[i].p<k);
    const matrix=source.map(i=>below.map(j=>columns[i][j]));
    return eliminate(matrix,prime).kernel.map(relation=>{
      const v=zero(basis.length);
      const factor=inverse(relation.find(Boolean),prime);
      source.forEach((i,j)=>{v[i]=relation[j]*factor%prime;});
      return v;
    });
  }

  // Compute ordinary cohomology directly from the full, unfiltered matrices.
  const cohomology=degrees.map(n=>{
    const source=inDegree(n);
    const cycles=eliminate(source.map(i=>columns[i]),prime).kernel.map(relation=>{
      const v=zero(basis.length);
      const factor=inverse(relation.find(Boolean),prime);
      source.forEach((i,j)=>{v[i]=relation[j]*factor%prime;});
      return v;
    });
    const images=inDegree(n-1).map(i=>columns[i]);
    const {denominator,representatives}=quotient(cycles,images,prime);
    return {n,dim:representatives.length,representatives:representatives.map(sparse),boundaries:denominator.map(sparse)};
  });

  const places=degrees.flatMap(n=>[...new Set(inDegree(n).map(i=>basis[i].p))].sort((a,b)=>a-b)
    .map(p=>({p,q:n-p,n})));
  function page(r) {
    // The denominator is in C^n before taking gr^p. Its first summand
    // removes deeper lifts. The second removes incoming boundaries.
    // At r=0 this specializes to F^(p+1), giving the associated graded.
    const spaces=places.map(({n,p})=>quotient(lifts(n,p,p+r),[
      ...lifts(n,p+1,p+r),...lifts(n-1,p-r+1,p).map(apply),
    ],prime));
    const images=spaces.map(space=>space.representatives.map(apply));
    const cells=places.map((place,i)=>({
      ...place,dim:spaces[i].representatives.length,incoming:0,outgoing:0,
      representatives:spaces[i].representatives.map(sparse),denominator:spaces[i].denominator.map(sparse),
      images:images[i].map(sparse),
    }));
    const arrows=[];
    cells.forEach((cell,i)=>{
      const {p,q,n}=cell;
      const j=cells.findIndex(target=>target.p===p+r && target.n===n+1);
      if(j<0||!cell.dim||!cells[j].dim) return;
      const projected=images[i].map(spaces[j].project);
      const rank=eliminate(projected,prime).independent.length;
      if(!rank) return;
      const matrix=cells[j].representatives.map((_,row)=>projected.map(column=>column[row]));
      cell.outgoing=cells[j].incoming=rank;
      arrows.push({from:{p,q},to:{p:p+r,q:q-r+1},rank,matrix,images:cell.images});
    });
    for(const cell of cells) cell.next=cell.dim-cell.incoming-cell.outgoing;
    return {r,cells,arrows};
  }
  const pages=Array.from({length:stable+1},(_,r)=>page(r));
  for(const {r,cells} of pages) {
    if(cells.some((cell,i)=>cell.next!==pages[Math.min(r+1,stable)].cells[i].dim))
      throw new Error('The page dimensions disagree with differential ranks.');
  }
  for(const {n,dim} of cohomology) {
    const total=pages[stable].cells.reduce((sum,c)=>sum+(c.n===n?c.dim:0),0);
    if(total!==dim) throw new Error('Stable page disagrees with total cohomology.');
  }
  return {prime,minP,maxP,stable,pages,cohomology};
}
