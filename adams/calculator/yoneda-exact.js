import {verifyAdem} from './yoneda-adem.js';

// Binary row vectors in the basis order of the original viewer.
// A block X[i,d] has dim(M_i)_d rows, dim(M_{i-1})_d columns.
const indices=n=>Array.from({length:n},(_,i)=>i);
const zeros=n=>Array(n).fill(0);
const unit=(n,i)=>zeros(n).map((_,j)=>Number(i===j));
const bit=i=>1n<<BigInt(i);
const dim=(m,d)=>m.graded_dimension[d]??0;
const sum=(a,b)=>a.map((x,i)=>x^b[i]);
const nonzero=row=>row.some(Boolean);
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
export function applyRow(v,m,width) {
    if(v.length!==m.length)throw Error('Incompatible row and matrix.');
    return v.reduce((result,x,i)=>x?sum(result,m[i]):result,zeros(width));
}

// Carry the identity through Gauss–Jordan reduction. Each vanishing row
// then carries one relation among input rows, i.e. one kernel vector.
export function reduceRows(rows,trace=false) {
    const a=rows.map(r=>r.slice()),change=indices(rows.length).map(i=>unit(rows.length,i));
    const pivots=[],operations=[];
    for(let j=0;j<(a[0]?.length??0);j++) {
        const k=pivots.length;
        const found=a.findIndex((row,i)=>i>=k&&row[j]);
        if(found<0) continue;
        if(k!==found) {
            for(const m of [a,change]) [m[k],m[found]]=[m[found],m[k]];
            if(trace) operations.push({kind:'swap',i:k,j:found});
        }
        for(const i of indices(a.length)) if(i!==k&&a[i][j]){
            for(const m of [a,change]) m[i]=sum(m[i],m[k]);
            if(trace) operations.push({kind:'add',i,j:k});
        }
        pivots.push(j);
    }
    const rank=pivots.length;
    return {rank,pivots,operations,reduced:a,change,image:a.slice(0,rank),kernel:change.slice(rank)};
}

function actions(m) {
    const ops=new Map();
    for(const {input_deg:d,input_idx:i,op:[k],output} of m.actions)
        ops.set([d,k,i].join(),output);
    return (d,k,i)=>ops.get([d,k,i].join())??zeros(dim(m,d+k));
}

// Reduce the homogeneous equations Sq_source X_{d+k} = X_d Sq_target.
// The zero rows of either action matter just as much as its nonzero rows.
function hom(source,target,t) {
    const a=actions(source),b=actions(target);
    let variables=0;
    const entries=indices(t+1).map(d=>indices(dim(source,d)).map(()=>
        indices(dim(target,d)).map(()=>bit(variables++))));
    const pivots=new Map();
    let equations=0;
    for(let d=0;d<=t;d++) for(let k=1;d+k<=t;k*=2) {
        for(let i=0;i<dim(source,d);i++) for(let j=0;j<dim(target,d+k);j++) {
            let mask=0n;
            a(d,k,i).forEach((x,l)=>{if(x)mask^=entries[d+k][l][j];});
            entries[d][i].forEach((x,l)=>{if(b(d,k,l)[j])mask^=x;});
            equations++;
            while(mask){
                const low=mask&-mask;
                if(!pivots.has(low)){pivots.set(low,mask);break;}
                mask^=pivots.get(low);
            }
        }
    }
    const solutions=[];
    for(const i of indices(variables)) if(!pivots.has(bit(i))) {
        let v=bit(i);
        for(let j=variables-1;j>=0;j--) {
            const row=pivots.get(bit(j));
            if(!row)continue;
            for(let p=v&row;p;p&=p-1n) v^=bit(j);
        }
        solutions.push(v);
    }
    const decode=v=>entries.map(block=>block.map(row=>row.map(x=>Number(!!(x&v)))));
    return {variables,equations,dimension:solutions.length,solutions,decode};
}

// Enumerate the whole nullspace (dimension at most five in this catalogue).
function candidates(source,target,t,ranks) {
    const {dimension,solutions,decode,variables,equations}=hom(source,target,t);
    if(dimension>12)throw Error('Hom space exceeds the finite catalogue limit.');
    const choices=[];
    for(let n=0;n<2**dimension;n++){
        const value=solutions.reduce((v,x,i)=>n&(1<<i)?v^x:v,0n);
        const blocks=decode(value);
        if(blocks.every((matrix,d)=>reduceRows(matrix).rank===ranks[d]))choices.push(blocks);
    }
    return {variables,equations,dimension,choices};
}

function compatible(outgoing,incoming) {
    return incoming.every((matrix,d)=>matrix.every(row=>
        !nonzero(applyRow(row,outgoing[d],outgoing[d][0]?.length??0))));
}

export function solveYoneda(data) {
    const adem=verifyAdem(data);
    const last=data.length-1,t=data[last].graded_dimension.length-1;
    const degrees=indices(t+1);
    const ranks=[zeros(t+1)];
    for(const m of data) {
        const row=degrees.map(d=>dim(m,d)-ranks.at(-1)[d]);
        if(row.some(x=>x<0))throw Error('Negative required rank.');
        ranks.push(row);
    }
    if(nonzero(ranks.at(-1)))throw Error('Unbalanced endpoint.');
    const spaces=[null,...data.slice(1).map((m,j)=>candidates(m,data[j],t,ranks[j+1]))];
    const tuples=[];
    function extend(path){
        const i=path.length;
        if(i>last){tuples.push(path);return;}
        spaces[i].choices.forEach((blocks,j)=>{
            if(i===1||compatible(spaces[i-1].choices[path[i-1]],blocks))extend([...path,j]);
        });
    }
    extend([null]);
    if(!tuples.length)throw Error('No exact sequence of compatible maps.');
    const families=tuples.map(path=>path.map((j,i)=>i===0?null:spaces[i].choices[j]));
    const checks=families.map(maps=>certify(data,maps,t));
    return {maps:families[0],families,spaces,tuples,ranks,t,adem,checks};
}

// Include M0 → 0 and 0 → Mlast. Zero-width rows are distinct from
// missing data and give the full source as the kernel.
export function sliceProof(data,maps,d,i,trace=true) {
    const n=dim(data[i],d);
    const left=i+1<data.length?dim(data[i+1],d):0;
    const right=i?dim(data[i-1],d):0;
    const incoming=i+1<data.length?maps[i+1][d]:[];
    const outgoing=i?maps[i][d]:indices(n).map(()=>[]);
    const check=(rows,h,w)=>rows.length===h&&rows.every(row=>row.length===w&&row.every(x=>x===0||x===1));
    if(!check(incoming,left,n)||!check(outgoing,n,right))throw Error('Invalid block dimensions or entries.');
    const a=reduceRows(incoming,trace), b=reduceRows(outgoing,trace);
    const composite=incoming.map(row=>applyRow(row,outgoing,right));
    const kernel=reduceRows(b.kernel).image;
    const exact=!composite.some(nonzero)&&a.rank===kernel.length&&kernel.every((row,j)=>equal(row,a.image[j]));
    return {n,left,right,incoming,outgoing,a,b,composite,kernel,exact};
}

// Re-evaluate the two routes in each commuting square independently of
// the bit-mask equations. Save both row values for the worked calculation.
function certify(data,maps,t) {
    const actionsByModule=data.map(actions);
    const squares=[];
    const levels=indices(t+1).map(d=>data.map((m,i)=>{
        const {a,b,n,exact}=sliceProof(data,maps,d,i,false);
        if(!exact)throw Error('Exactness failed at M'+i+' in degree '+d+'.');
        if(i)for(let k=1;d+k<=t;k*=2) {
            const width=dim(data[i-1],d+k);
            if(!width)continue;
            const targetSq=indices(dim(data[i-1],d)).map(j=>actionsByModule[i-1](d,k,j));
            for(let j=0;j<n;j++) {
                const sourceSq=actionsByModule[i](d,k,j);
                const before=applyRow(sourceSq,maps[i][d+k],width);
                const after=applyRow(maps[i][d][j],targetSq,width);
                if(!equal(before,after))throw Error('Sq^'+k+' fails at M'+i+' in degree '+d+'.');
                squares.push({i,d,k,j,sourceSq,targetSq,before,after});
            }
        }
        return {n,inRank:a.rank,outRank:b.rank,homology:n-a.rank-b.rank};
    }));
    return {levels,squares};
}

export function allRows(n) {
    if(n>8)throw Error('The vector explorer supports at most eight basis vectors per degree.');
    return indices(2**n).map(mask=>indices(n).map(j=>(mask>>j)&1));
}

// The catalogue has at most four basis vectors in a single degree. A
// concrete preimage or an obstruction is available for every vector.
export function vectorTest(proof,row) {
    const {incoming,outgoing,left,n,right}=proof;
    const image=applyRow(row,outgoing,right);
    const preimage=allRows(left).find(v=>equal(applyRow(v,incoming,n),row));
    return {image,preimage,inKernel:!nonzero(image),inImage:preimage!==undefined};
}
