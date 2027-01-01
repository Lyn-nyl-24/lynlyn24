import {moduleSteps} from './module-lessons.js';

// Each replay checkpoint specifies a prefix of the *effective* history.
// Resolve on the unit is a prerequisite, not an editable history row.
const step=(edits,focus,title,body,page=2)=>({edits,focus,title,body,page});
const sphere=[
    step(0,[15,1],'Locate h₄',
        'Resolve the trivial module over the mod-2 Steenrod algebra. At (15, 1), t = 16. The one generator is dual to the relation in degree 16. A dᵣ lands one stem left and r rows higher.'),
    step(1,[15,1],'Enter d₂(h₄) = h₀h₃²',
        'At (15, 1) send [1] to [1] at (14, 3). Both spaces are one-dimensional. This rank-one map has kernel zero and full image.'),
    step(1,[14,3],'Take homology at (14, 3)',
        'The target has dimension 1, incoming rank 1 and outgoing rank 0. Thus dim E₃ = 1 − 1 − 0 = 0. The empty source at (15, 1) also reflects this differential.',3),
    step(2,[15,2],'Enter d₃(h₀h₄) = h₀d₀',
        'Although h₄ dies, h₀h₄ is a d₂-cycle. Its d₂ target product h₀²h₃² vanishes. The new input sends [1] at (15, 2) to [1] at (14, 5) on E₃. The editor propagates its h₀ multiple.',3),
    step(3,[17,4],'Enter d₂(e₀) = h₁²d₀',
        'From (17, 4) the target is (16, 6). The scalar [1] removes both lines on E₃. Recompute the quotient before reading any d₃.'),
    step(4,[18,4],'Enter d₂(f₀) = h₀²e₀',
        'The source is two-dimensional. In this resolver [1, 0] maps to [0] and [0, 1] maps to [1] at (17, 6). The kernel is spanned by [1, 0]. Basis ordering is local to this calculation.'),
    step(4,[18,4],'Read the surviving line',
        'The quotient at (18, 4) has basis [1, 0] in E₂ coordinates. Moving to E₄ also removes the d₃ pair at (15, 2) and (14, 5) and its h₀ multiple.',3),
    step(5,[0,0],'Declare the unit permanent',
        'The multiplicative identity acts by the identity matrix. The derivation rule gives dᵣ(1) = dᵣ(1) + dᵣ(1), hence dᵣ(1) = 0. No nonnegative source filtration can hit filtration zero.'),
    step(6,[8,3],'Declare c₀ permanent',
        'The vector [1] at (8, 3) has internal degree 11. Its permanence is a separate input. Declaring a single vector permanent and installing multiplication by it are distinct commands.'),
    step(7,[29,7],'Supply d₂(k) = h₀d₀²',
        'Additional input from the sphere tables. Send [1] at (29, 7) to [1] at (28, 9). The h₀ multiple also hits (28, 10). Both targets must be reduced away before d₃.'),
    step(8,[35,7],'Supply d₂(m) = h₀d₀g',
        'Send [1] at (35, 7) to [1] at (34, 9). Its h₀ multiple hits (34, 10). Isaksen writes h₀e₀². In classical Ext, e₀² = d₀g. The recorded target at (34, 9) has dimension one.'),
    step(9,[8,3],'Multiply by c₀',
        'Register the permanent multiplier [1] in shift (8, 3). It sends the unit to c₀. Every available product map shifts (n, s) to (n + 8, s + 3), with zero rows giving zero products.'),
    step(10,[9,5],'Multiply by Ph₁',
        'This multiplier adds 9 to the stem and 5 to the filtration, hence 14 to internal degree. The unit maps to [1] at (9, 5). Check the matrix in Prod.'),
    step(11,[28,9],'Reduce the d₀ product',
        'Multiply d₃(h₀h₄) by d₀ at (14, 4). Its source at (29, 6) is zero. The apparent target h₀d₀² at (28, 9) is d₂(k), so its E₃ coset is zero. Without that boundary, line 11 of the original history forces 0 ↦ [1].',3),
    step(12,[34,9],'Reduce the g product',
        'Multiply the same d₃ by g at (20, 4). The product at (35, 6) is zero. At (34, 9), h₀d₀g = d₂(m) represents zero on E₃. This is the second missing boundary in the original history.',3),
    step(13,[17,4],'Propagate multiplication by e₀',
        'Use d₂(e₀x) = h₁²d₀x + e₀d₂(x) over 𝔽₂. With x = 1 this recovers the entry at (17, 4). Now check e₀·e₀ and g·d₀. Both E₂ product matrices are [1] into the same line at (34, 8). This verifies e₀² = d₀g.'),
    step(14,[18,4],'Propagate multiplication by f₀',
        'Use d₂(f₀x) = h₀²e₀x + f₀d₂(x). With x = h₀ the target is h₀³e₀ at (17, 7) from (18, 5). Re-deriving a known image does not increase the rank.'),
];

export function lessonSteps(item,seq) {
    if(!item.title) return moduleSteps(item,seq);
    if(item.count) {
        const count=item.count+(item.count>=10?2:0);
        const steps=sphere.filter(s=>s.edits<=count);
        if(item.degree===36) steps.splice(9,0,step(6,[31,1],'Look beyond stem 20',
            'This replay resolves through stem 36 from the start. At (31, 1), t = 32, so the new generator is h₅. No differential on it has been imposed in this example.'));
        const result= count===1 ? [3,'72 − 2 × 1 = 70'] :
            count>=12 ? [4,'194 − 2 × 10 = 174, then 174 − 2 × 2 = 170'] :
            item.degree===36 ? [4,'194 − 2 × 4 = 186, then 186 − 2 × 2 = 182'] :
            [4,'72 − 2 × 4 = 64, then 64 − 2 × 2 = 60'];
        steps.push(step(count,item.focus,'Check the page dimensions',
            'Each rank-one pivot removes one source and one target dimension. In the finite replay, starting on E₂, the successive counts are '+result[1]+'. Further differentials are not excluded.',result[0]));
        return steps;
    }
    if(item.id==='c3-differentials') return [
        step(0,[18,2],'Resolve C(3) over 𝔽₃',
            'In the chosen basis the lines at (18, 2) and (19, 2) each have dimension one. Their d₂ targets are (17, 4) and (18, 4).'),
        step(1,[18,2],'Choose coefficient 1',
            'The first input is [1] ↦ [1]. This is an isomorphism. Both one-dimensional groups disappear on the next page.'),
        step(2,[19,2],'Choose coefficient 2',
            'The second input is [1] ↦ [2]. Since 2 = −1 and 2² = 1 in 𝔽₃, the map also has rank one. A drawn edge alone cannot distinguish the two signs.'),
        step(2,[18,4],'Include the propagated maps',
            'Both targets vanish. Together with the propagated products the total rank is 15, so this E₃ has 69 − 2 × 15 = 39 basis vectors in the computed window.',3),
    ];
    if(item.id==='calpha-unit') return [
        step(0,[0,0],'Distinguish the two charts',
            'The sphere acts on C(α) at p = 3. Resolve the unit through stem 20 to supply the input vectors. Products are then expressed in the basis of the module.'),
        step(1,[0,0],'Fix the bottom class u',
            'Declare [1] at (0, 0) permanent in the module. This makes d₂(u) = 0 in the Leibniz calculation.'),
        step(2,[18,2],'Act by the sphere relation',
            'The unit rule sends [1] to [1] for d₂(g₂) = g₁b. Thus d₂(g₂u) = (g₁b)u. In the module bases the map at (18, 2) sends [1] to [2] at (17, 4). The upstream test is marked xfail. Treat this as a conditional computation.'),
        step(2,[17,4],'Reduce the two nonzero maps',
            'This coefficient is invertible. The propagated map from (28, 4) has row [0, 2], also of rank one. The computed dimension drops from 109 to 109 − 2 × 2 = 105.',3),
    ];
    if(item.id==='tmf-lines') return [
        step(0,[0,0],'Start with the unit',
            'Resolve tmf at 2 through stem 40. Inspect the three products from (0, 0). Their target stems are 0, 1 and 3, each in filtration 1.'),
        step(0,[0,1],'Color h₀ red',
            'The degree shift is (0, 1), hence the vertical lines. From the unit the matrix is [1]. Color only changes how this map is drawn.'),
        step(0,[1,1],'Bend and dash h₁',
            'The shift is (1, 1). The unit maps to [1]. A bend of 20 and dash pattern 0.05,0.05 change the path but preserve both endpoints.'),
        step(0,[3,1],'Hide h₂',
            'Toggle off the lines of shift (3, 1). The target of the unit still has dimension 1. The E₂ page still has 348 basis elements. Open Prod on the main panel to restore the lines.'),
    ];
    return [];
}

export function styleTmf(seq,index) {
    seq.styleProduct('h_0',{color:index>=2?'red':'black'});
    seq.styleProduct('h_1',index>=3?{bend:20,dash:'0.05,0.05'}:{bend:0,dash:''});
    if(index>=4) seq.hideStructlines('h_2');
    else seq.showStructlines('h_2');
}

export function pageSummary(seq,{focus,page=2}) {
    let total=0;
    for(const column of seq.classes.data) for(const basis of column) {
        if(basis) total+=(basis[page-2]??basis.at(-1)).length;
    }
    const cell=focus&&seq.getClasses(...focus,page);
    const note=cell?'('+focus.join(', ')+')   t = '+(focus[0]+focus[1])+'   dim = '+cell.length+'\n':'';
    return note+'E'+page+' · '+total+' basis elements in the resolved range';
}
