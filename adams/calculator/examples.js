// The original browser menu, the extra module specs and the GUI replays are
// different sources. Keep each launch reproducible, including its basis.
import {modules,sourceCommit} from '../upstream/resolution.js';
import {studies} from './studies.js';
import {parseHistory} from './protocol.js';

const upstream='https://github.com/SpectralSequences/sseq/blob/'+sourceCommit+'/';
const tests=upstream+'web_ext/sseq_gui/tests/';
const profiles=[
    ['Ctau',2,20,3,2,'Work over the mod-τ motivic algebra. Compare (3, 2) with the classical sphere. The chart suppresses weight.'],
    ['C2_sm_Ctau',2,20,2,1,'Compare filtration one with Cτ after imposing the Bockstein action on the bottom cell. Weight is suppressed.'],
    ['kq_sm_Ctau',2,20,4,2,'Compare the restricted mod-τ profile with Cτ in stems 3 and 4. Weight is suppressed.'],
    ['tmf-mod-eta',2,20,2,1,'Read the first positive stem in filtration one after adjoining the Sq² action over A(2).'],
    ['tmf-mod-nu',2,20,1,1,'Compare the Sq⁴ two-cell module over A(2) with the Sq² example in stems 1 and 2.'],
    ['tmf-mod-eta-nu',2,20,5,1,'Inspect the γ self-map from the bottom generator of the four-cell A(2) module.'],
    ['RP_-4_inf',2,24,3,0,'Locate original stem −1 and compare the four lowest filtration-zero positions after the shift.',4],
    ['tmf_RP',2,24,7,0,'In the A(2) approximation with clear_bottom, find the two occupied filtration-zero stems and undo the shift. This quotient computes Ext for the supplied module.',16],
    ['S_3_P',3,20,3,1,'Over the reduced powers, compare the class at (3, 1) and the missing Bockstein tower with S₃.'],
    ['Calpha_P',3,20,7,1,'Use the P¹ action to compare the two-cell module with the unit over the reduced powers.'],
    ['S_5',5,40,38,2,'Inspect the β product from the unit. Recover its internal degree from stem 38 and filtration 2.'],
    ['C5v1',5,48,48,1,'Compare the shifts of the b and v₂ self-maps at (38, 2) and (48, 1).'],
    ['l',5,48,47,1,'Read the two positive stems in filtration one for the supplied profile with Q₀ and Q₁ excluded.'],
    ['t1',5,20,8,1,'Check the a₀ tower above stem 8 for the profile with p_part = [0] and all Qᵢ retained.'],
    ['S_7',7,24,11,1,'In the Adem basis, locate the first positive stem in filtration one. Compare it with 2p − 3.'],
];

export const examples=[
    ...modules.map(({id,prime})=>{
        const [x,y,prompt]=studies[id];
        return {id,prime,prompt,focus:[x,y],degree:20};
    }),
    ...profiles.map(([id,prime,degree,x,y,prompt,shift])=>({
        id,prime,degree,focus:[x,y],prompt,shift,extra:true,
    })),
].map(item=>({...item,module:item.id,algebra:item.id==='S_7'?'adem':'milnor',
    source:upstream+'ext/steenrod_modules/'+item.id+'.json'}));

// The sphere checkpoints are prefixes of the original s_2.save. The other
// scripts record clicks, so spell out their resulting E₂ vectors below.
const sphere=[
    ['sphere-d2','First differential',1,20,[15,1],'Follow d₂(h₄) to (14, 3). Advance to E₃ and check that both one-dimensional groups disappear.'],
    ['sphere-differentials','Four differentials',4,20,[18,4],'Inspect the source [0, 1] at (18, 4). Compare its E₃ quotient with the d₃ from (15, 2) on the next page.'],
    ['sphere-permanent','Permanent classes',6,20,[8,3],'The unit and the class at (8, 3) are declared permanent. Check the two declarations in Hist.'],
    ['sphere-further','Resolve through stem 36',6,36,[31,1],'Keep the six declarations and extend the calculation from stem 20 to 36. Inspect the newly visible generator at (31, 1).'],
    ['sphere-products','Four multiplications',10,36,[20,4],'Why do the d₀ and g products require two earlier boundaries? Compare (28, 9) and (34, 9) on E₂ and E₃.'],
    ['sphere-propagation','Full sphere history',12,36,[17,4],'Check both earlier boundaries, then propagate the e₀ and f₀ differentials by the Leibniz rule.'],
].map(([id,title,count,degree,focus,prompt])=>({
    id,title,count,degree,focus,prompt,module:'S_2',prime:2,source:tests+'test_s_2.py',
}));
export const replays=[
    ...sphere,
    {id:'c3-differentials',module:'C3',prime:3,degree:36,focus:[19,2],title:'Two differentials mod 3',
        prompt:'Compare d₂ from (18, 2) with d₂ from (19, 2). Their target coefficients are 1 and 2 respectively. Inspect Diff before moving to E₃.',source:tests+'test_3.py'},
    {id:'calpha-unit',module:'Calpha',prime:3,degree:36,focus:[18,2],title:'A differential on the unit',
        prompt:'Experimental upstream test (xfail). Declare the bottom class permanent. Propagate the unit relation d₂(g₂) = g₁b and compare the resulting coefficient on C(α) with the unit input [1].',source:tests+'test_3.py'},
    {id:'tmf-lines',module:'tmf2',prime:2,degree:40,title:'Product lines on tmf',
        prompt:'In Prod, compare red h₀ lines with the curved, dashed h₁ lines. Restore h₂ with its switch. Only the drawing changes.',source:tests+'test_panels.py'},
];
export const findExample=id=>replays.find(e=>e.id===id)??examples.find(e=>e.id===id);

const b=(x,y)=>({coords:[x,y]});
const main=action=>({sseq:'Main',action});
const product=(x,y,name)=>({b:b(x,y),class:[1],name,permanent:false});
export function exampleHistory(item,resource) {
    if(item.count) {
        const rows=parseHistory(resource).slice(0,2+item.count);
        if(rows.length!==2+item.count) throw Error('Incomplete sphere record.');
        rows[1].action.Resolve.max_degree=item.degree;
        // The GUI fixture omits two earlier boundaries. Without them,
        // multiplying d₃(h₀h₄) by d₀ and g would send zero to a nonzero
        // E₃ class. Supplement only these guided replays, never a user file.
        if(item.count>=10) rows.splice(8,0,...[29,35].map(x=>main({
            AddDifferential:{r:2,b:b(x,7),source:[1],target:[1]},
        })));
        return rows.map(row=>JSON.stringify(row)).join('\n');
    }
    const algebra_name=item.algebra??'milnor';
    let construction={Construct:{module_name:item.module,algebra_name}};
    if(item.extra) {
        const spec=JSON.parse(resource)[item.id];
        if(spec?.p!==item.prime) throw Error('Missing extended module.');
        // The GUI resolver rejects negative internal degrees. Suspend the
        // entire module, keeping its original Sq action and degree bounds.
        if(item.shift) spec.shift=item.shift;
        construction={ConstructJson:{algebra_name,data:JSON.stringify(spec)}};
    }
    const commands=[main(construction),main({Resolve:{max_degree:item.degree}})];
    if(item.id==='c3-differentials') {
        for(const x of [18,19]) commands.push(main({AddDifferential:{
            b:b(x,2),r:2,source:[1],target:[x===18?1:2],
        }}));
    }
    if(item.id==='calpha-unit') commands.push(
        main({AddPermanentClass:{b:b(0,0),class:[1]}}),
        {sseq:'Unit',action:{Resolve:{max_degree:20}}},
        main({AddProductDifferential:{source:product(18,2,'g_2'),target:product(17,4,'g_1b')}}),
    );
    return commands.map(row=>JSON.stringify(row)).join('\n');
}

export async function readExample(item,signal) {
    const name=item.count?'s_2.txt':item.extra?'extended.json':null;
    if(!name) return exampleHistory(item);
    const response=await fetch(new URL(name,import.meta.url),{signal});
    if(!response.ok) throw Error('Example data unavailable.');
    return exampleHistory(item,await response.text());
}
