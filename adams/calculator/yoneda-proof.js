import {applyRow,allRows,sliceProof,vectorTest} from './yoneda-exact.js';

const vec=v=>'['+v.join(', ')+']';
const basis=rows=>rows.length?rows.map(vec).join(', '):'∅';
const option=(i,label,value)=>'<option value="'+i+'"'+(i===value?' selected':'')+'>'+label+'</option>';
const matrix=(label,rows,width)=>{
    const shape=rows.length+' × '+width;
    const block=rows.length&&width?
        '<span class="y-matrix">'+rows.map(r=>'<span>'+r.join('  ')+'</span>').join('')+'</span>':
        '<span class="y-zero">0</span>';
    return '<div class="y-block"><span>'+label+' <small>'+shape+'</small></span>'+block+'</div>';
};
const table=(labels,rows,attr='')=>'<div class="y-table"><table '+attr+'><thead><tr>'+
    labels.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr>'+r.map((v,i)=>i?'<td>'+v+'</td>':'<th scope="row">'+v+'</th>').join('')+'</tr>').join('')+
    '</tbody></table></div>';
const sub=i=>'<sub>'+i+'</sub>';
const arrow=(i,last)=>i>last||i===0?'0':'D'+sub(i);

export function favoriteCell(check,degree) {
    let best=-1,point;
    check.levels.forEach((row,d)=>{
        if(degree!=null&&d!==degree)return;
        row.forEach(({n,inRank,outRank},i)=>{
            const score=n+(inRank&&outRank?10:0)+(i>0&&i<row.length-1?1:0)+(inRank?1:0);
            if(score>best){best=score;point={i,d};}
        });
    });
    return point;
}

function elimination(title,rows,width,reduction,kind) {
    const states=[['Start',rows,rows.map((_,i)=>rows.map((_,j)=>Number(i===j)))]];
    for(const {kind,i,j} of reduction.operations) {
        const [,a,b]=states.at(-1);
        const next=[a.slice(),b.slice()];
        for(const m of next) {
            if(kind==='swap')[m[i],m[j]]=[m[j],m[i]];
            else m[i]=m[i].map((x,l)=>x^m[j][l]);
        }
        states.push([kind==='swap'?'R'+i+' ↔ R'+j:'R'+i+' ← R'+i+' + R'+j,...next]);
    }
    const count=reduction.operations.length;
    return '<details data-y-reduction><summary>'+title+' · '+count+' row operation'+(count===1?'':'s')+'</summary>'+
        '<p>Reduce [D | I] over 𝔽₂. Row indices start at 0. '+(kind==='in'?
        'The nonzero rows of the reduced left block span the image.':
        'Each zero row on the left gives a kernel vector in the matching row on the right.')+'</p>'+
        states.map(([label,a,b],index)=>'<div class="y-state"><b>'+index+'. '+label+'</b><div class="y-matrices">'+
            matrix('D',a,width)+matrix('I → U',b,rows.length)+'</div></div>').join('')+
        '<p>Pivot columns '+vec(reduction.pivots)+'. Rank '+reduction.rank+'.</p></details>';
}

function degreeControls(model,d) {
    return '<label>Internal degree <select data-y-degree>'+model.ranks.map(({degree:j,dimensions})=>
        option(j,j+(dimensions.some(Boolean)?'':' · empty'),d)).join('')+'</select></label>';
}
function moduleControls(model,i) {
    return '<label>Test exactness at <select data-y-at>'+model.columns.map(c=>
        option(c.column,'M'+c.column,i)).join('')+'</select></label>';
}

function solveStep(model,family,squareIndex) {
    const {spaces,checks,adem,families,tuples}=model.exact;
    const {squares}=checks[family];
    const index=squareIndex??squares.findIndex(s=>s.before.some(Boolean));
    const {i,d,j,k,sourceSq,targetSq,before,after}=squares[index];
    const maps=families[family];
    const space=spaces[i];
    const ctrl='<label>Commuting square <select data-y-commute>'+squares.map((x,n)=>
        option(n,'D'+x.i+' · degree '+x.d+' · basis '+x.j+' · Sq^'+x.k,index)).join('')+'</select></label>';
    const rows=spaces.slice(1).map(({variables,equations,dimension,choices},n)=>[
        'D'+sub(n+1),variables,equations,dimension,2**dimension,choices.length,tuples[family][n+1]+1,
    ]);
    const width=model.columns[i-1].rows[d+k].length;
    const variable=(degree,r,c)=>'X'+sub(i+','+degree)+'['+r+','+c+']';
    const equations=before.map((_,c)=>{
        const left=sourceSq.flatMap((x,l)=>x?[variable(d+k,l,c)]:[]);
        const right=targetSq.flatMap((row,l)=>row[c]?[variable(d,j,l)]:[]);
        return '<p>'+(left.join(' + ')||'0')+' = '+(right.join(' + ')||'0')+'</p>';
    }).join('');
    return {title:'Solve for the maps',controls:ctrl,
        html:'<p>Write X'+sub('i,d')+' for an unknown matrix from Mᵢ to Mᵢ₋₁ at degree d. With row vectors, require Sᵢ(d,k) X'+sub('i,d+k')+' = X'+sub('i,d')+' Sᵢ₋₁(d,k) for every generating Sqᵏ, including zero actions.</p>'+
            '<p>For '+arrow(i,model.s+1)+', elimination leaves '+space.variables+' − '+(space.variables-space.dimension)+' = '+space.dimension+' free binary coefficients. Of the '+2**space.dimension+' candidate maps, '+space.choices.length+' satisfy the ranks from step 4.</p>'+
            '<p>Keep tuples with zero adjacent composites. This leaves '+families.length+' complete solution'+(families.length===1?'':'s')+' in these fixed bases. The original JSON omits the maps.</p>'+
            '<p>The '+adem.modules+' modules passed '+adem.relations+' Adem checks on basis vectors with nonempty target. Non-generator squares are recovered recursively.</p>',
        work:'<h3>Steenrod linearity · M'+i+' → M'+(i-1)+'</h3>'+
            '<p>Start at basis '+j+' in degree '+d+'. Both routes end in M'+(i-1)+' at degree '+(d+k)+'.</p>'+
            '<details><summary>Equations before substitution</summary><p>Each output coordinate gives one equation over 𝔽₂. X'+sub('i,d')+'[r,c] is row r, column c of the map in degree d.</p>'+equations+'</details>'+
            '<h4>Apply Sq<sup>'+k+'</sup> first</h4><div class="y-matrices">'+
            matrix('Sq image',[sourceSq],sourceSq.length)+' × '+matrix('D'+sub(i)+'('+ (d+k) +')',maps[i][d+k],width)+' = '+matrix('Result',[before],width)+'</div>'+
            '<h4>Apply the map first</h4><div class="y-matrices">'+matrix('D row',[maps[i][d][j]],maps[i][d][j].length)+' × '+
            matrix('Target Sq',targetSq,width)+' = '+matrix('Result',[after],width)+'</div>'+
            '<p data-y-commuted>Both routes give '+vec(before)+'. All '+squares.length+' generator checks with a nonempty final target agree.</p>'+
            '<h4>Solution counts</h4>'+table(['Map','Entries','Equations','Free bits','All','Right ranks','Choice'],rows,'data-y-hom')+
            '<p>Equations include redundant scalar equations. Choice indexes the rank-compatible matrices in binary enumeration order, starting at 1.</p>'};
}

function differences(families,which) {
    if(families.length===1)return '';
    const rows=[];
    for(let i=1;i<families[0].length;i++)families[0][i].forEach((_,d)=>{
        const groups=new Map();
        families.forEach((maps,f)=>{
            const value=maps[i][d].map(vec).join(' ');
            if(!groups.has(value))groups.set(value,[]);
            groups.get(value).push(f+1);
        });
        if(groups.size<2)return;
        for(const [value,ids] of groups){
            rows.push(['<button data-y-cell="'+d+','+i+'">D'+sub(i)+'('+d+')</button>',
                ids.includes(which+1)?'<b>'+ids.join(', ')+'</b>':ids.join(', '),value]);
        }
    });
    return '<details data-y-differences><summary>Compare the '+families.length+' solutions</summary>'+
        '<p>Only the blocks below vary. Select a map to see the calculation at its source. The current system belongs to each bold group.</p>'+
        table(['Map','Systems','Rows'],rows)+'</details>';
}
function exactStep(model,which,d,i) {
    const {families}=model.exact;
    const maps=families[which],last=maps.length-1;
    const proof=sliceProof(model.records,maps,d,i);
    const {incoming,outgoing,a,b,n,right,left,composite,kernel}=proof;
    const incomingName=arrow(i+1,last),outgoingName=arrow(i,last);
    const source=i===last?'0':'M'+(i+1),next=i===0?'0':'M'+(i-1);
    const v=allRows(n);
    const vectorRows=v.map(row=>{
        const {image,preimage,inKernel,inImage}=vectorTest(proof,row);
        return [vec(row),vec(image),inKernel?'yes':'no',inImage?vec(preimage):'none'];
    });
    return {title:'Compare image and kernel',degree:d,column:i,
        controls:degreeControls(model,d)+moduleControls(model,i),
        html:'<p>Each basis vector maps to the corresponding row. Multiply from the left by a row vector. Empty spaces have dimension 0 and one vector, written [].</p>'+
            '<p>First test that the composite vanishes. Next reduce the incoming matrix to find its row space. Reduce the outgoing matrix with a companion identity to find its kernel.</p>'+
            '<p>At M'+i+' in degree '+d+', dim H = '+n+' − '+b.rank+' − '+a.rank+' = 0. Expand either reduction to see the elementary operations.</p>'+
            '<p>To test a different term, change the module or degree. The next step covers all positions, including the two ends.</p>',
        work:'<h3>Degree '+d+' · exact at M'+i+'</h3>'+
            '<div class="y-chain">'+source+' <span>'+incomingName+'</span> <b>M'+i+'</b> <span>'+outgoingName+'</span> '+next+'</div>'+
            '<p>Dimensions '+left+' → '+n+' → '+right+'. Rows use the original basis order.</p>'+
            '<div class="y-matrices">'+matrix('Incoming '+incomingName,incoming,n)+' × '+matrix('Outgoing '+outgoingName,outgoing,right)+' = '+
            matrix('Composite',composite,right)+'</div>'+
            '<p>The composite is zero, so every incoming vector lies in the kernel.</p>'+
            elimination('Incoming image',incoming,n,a,'in')+elimination('Outgoing kernel',outgoing,right,b,'out')+
            '<h4>Compare the two subspaces</h4>'+
            '<p>Image basis '+basis(a.image)+'<br>Kernel basis '+basis(b.kernel)+'<br>Reduced kernel basis '+basis(kernel)+'</p>'+
            '<p data-y-equal>im '+incomingName+' = ker '+outgoingName+'. Both have dimension '+a.rank+'. '+(!a.rank?'The empty basis ∅ spans the zero subspace.':'Their reduced bases agree.')+'</p>'+
            '<details><summary>Check all '+v.length+' vectors</summary><p>Each vector in the kernel has an incoming preimage. One witness is shown for each such vector.</p>'+
            table(['Vector','Output','In ker','Preimage'],vectorRows,'data-y-vectors')+'</details>'+
            differences(families,which)};
}

function allDegrees(model,which) {
    const {levels}=model.exact.checks[which];
    const last=model.s+1;
    const rows=levels.map((row,d)=>[d,...row.map(({n,inRank,outRank,homology},i)=>
        '<button data-y-cell="'+d+','+i+'" data-term="M'+i+'" aria-label="Degree '+d+', M'+i+', dimension '+n+', incoming '+inRank+', outgoing '+outRank+', homology '+homology+'">'+
        (n?inRank+'+'+outRank:'·')+'</button>')]);
    return {title:'Check every degree',
        html:'<p>Every consecutive composite is zero. At each term, the incoming image and outgoing kernel have identical reduced bases.</p>'+
            '<p>At M0 this tests surjectivity. At M'+last+' it tests injectivity. In all other degrees outside 0–'+model.t+' every space vanishes.</p>'+
            '<p>These degree-preserving maps commute with all generating squares, so the result is an exact sequence of graded Steenrod modules.</p>'+
            '<a href="https://stacks.math.columbia.edu/tag/06XP" rel="noreferrer">Yoneda extensions · Definition 13.27.4</a>',
        work:'<h3>Exact in all '+levels.length+' degrees</h3>'+
            '<p data-y-all>'+levels.length*model.columns.length+' terms checked in this solution. Every homology group is zero.</p>'+
            '<p>Each cell shows incoming rank + outgoing rank, equal to the dimension. A dot denotes a zero space. Select any cell for its calculation.</p>'+
            table(['d',...model.columns.map(c=>'M'+c.column)],rows,'data-y-audit')};
}

function liftStep(model,which) {
    const {s,t,lift}=model;
    const f=lift.families[which];
    const rows=f.nonzero.map(([n,i,j,mask])=>{
        const v=model.columns[i+1].rows[n+i].map((_,b)=>(mask>>b)&1);
        const output=applyRow(v,model.exact.families[which][i+1][n+i],model.columns[i].rows[n+i]?.length??0);
        return ['('+n+', '+i+', '+j+')',n+i,'M'+(i+1),vec(v),vec(output)];
    });
    const caveat=lift.module==='C2'?
        'M0 is the two-dimensional mod-2 cohomology module of C(2). The result belongs to Ext for this input. A sphere-to-sphere extension would require M0 to be the field in degree zero.':
        lift.decomposable?'Here '+(lift.n===18?'h₀²h₂h₄':'h₁²h₃h₅')+' spans the decomposable line '+vec(lift.decomposable)+'. The computed vector is nonzero modulo this line. A label in another basis does not specify this coordinate.':
        'The Ext group in this bidegree is one-dimensional. This extension gives its unique nonzero class.';
    return {title:'Identify the Ext coordinate',
        html:'<p>Take a minimal free resolution F of M0. Lift the augmentation to L₀ into M1. On a generator of Fᵢ, choose a preimage under Dᵢ₊₁ of Lᵢ₋₁ applied to its boundary. Extend by Steenrod linearity.</p>'+
            '<p>The map L'+sub(s)+' to the last term is a cocycle. Positive-degree operations act by zero on the shifted field, so applying Hom to this minimal resolution has zero differential.</p>'+
            '<p>These comparison lifts were computed locally with the Rust resolution in the Adem basis. Choosing the first or last available preimage gave the same final vector. This computes Ext. It does not decide survival in the Adams spectral sequence.</p>',
        work:'<h3>Ext in bidegree (s, t) = ('+s+', '+t+')</h3>'+
            '<p data-y-ext>Comparison vector <b>'+vec(f.vector)+'</b> · '+f.generatorsChecked+' resolution generators checked.</p>'+
            '<p>'+caveat+'</p>'+
            (lift.families.length>1?'<p>All '+lift.families.length+' solutions give this same Ext coordinate. Exactness alone cannot identify which maps were originally used.</p>':'')+
            '<h4>Nonzero generator images</h4><p>Read each generator as (stem, filtration, index). The last column applies the reconstructed map to its lift. At filtration zero the result is the augmentation. At positive filtration it is the lifted boundary.</p>'+
            table(['Generator','Degree','Target','Lift','After D'],rows,'data-y-lift')+
            '<p>Omitted generators in the checked range have zero lift. The next differential was checked for the cocycle condition.</p>'};
}

export function proofLesson(model,step,{family=0,degree,column,squareIndex}={}) {
    const {checks}=model.exact;
    const focus=favoriteCell(checks[family],degree);
    if(step===5)return solveStep(model,family,squareIndex);
    if(step===6)return exactStep(model,family,degree??focus.d,column??focus.i);
    if(step===7)return allDegrees(model,family);
    if(step===8&&model.lift)return liftStep(model,family);
    throw Error('Invalid Yoneda proof step.');
}
