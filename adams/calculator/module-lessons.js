// A chart coordinate is (n,s) = (t−s,s). Each product matrix has one row
// per source vector. Only index zero of the page arrays refers to E₂.
// Missing records are never interpreted as zero-dimensional vector spaces.
const incomplete = Symbol('absent or incompatible E₂ data');
function check(condition) {
    if (!condition) throw incomplete;
}

const labels = {
    h_0: 'h₀', h_1: 'h₁', h_2: 'h₂', h_3: 'h₃', a_0: 'a₀',
    v_1: 'v₁', v_2: 'v₂', v_3: 'v₃', 'v_1^4': 'v₁⁴',
    '\\alpha_{2}': 'α₂', '\\beta': 'β', '\\gamma': 'γ', b: 'b',
};
const vec = row => '[' + row.join(', ') + ']';
const point = (n,s) => '(' + n + ', ' + s + ')';
const step = (n,s,title,body) => ({title,body,focus:[n,s],page:2});

export function moduleSteps(item, seq) {
    if (!item || !seq || item.prime !== seq.p) return [];
    try {
        return solve(item, seq);
    } catch (error) {
        if (error !== incomplete) throw error;
        return [];
    }
}

function solve(item, seq) {
    function dim(n,s,expected) {
        const basis = seq.classes?.get(n,s)?.[0];
        check(Array.isArray(basis) && (expected === undefined || basis.length === expected));
        return basis.length;
    }
    function row(s,stems) {
        const occupied = [];
        for (let n = seq.minDegree; n <= item.degree; n++) {
            if (dim(n,s)) occupied.push(n);
        }
        check(occupied.join() === stems.join());
        return occupied.join(', ');
    }
    function matrix(key,n,s,x,y,expected) {
        const product = seq.products?.get(key);
        check(product?.x === x-n && product.y === y-s);
        const m = product.matrices.get(n,s)?.[0];
        const source = dim(n,s), target = dim(x,y);
        check(m?.length === source && m.every(r => r.length === target));
        if (expected) check(JSON.stringify(m) === JSON.stringify(expected));
        return m;
    }
    // Only use a scalar description after checking both dimensions and the
    // actual coefficient. A line drawn between the dots cannot establish it.
    function arrow(key,n,s,x,y,coefficient=1) {
        const m = matrix(key,n,s,x,y,[[coefficient]]);
        return step(x,y,labels[key] + ' from ' + point(n,s),
            `The shift ${point(x-n,y-s)} gives target ${point(x,y)}. Both groups have dimension 1. Multiplication has matrix ${vec(m[0])}, so ${coefficient===0 ? 'the generator maps to zero' : coefficient===1 ? 'the source generator maps to the target generator' : 'the image is '+coefficient+' times the target generator'}.`);
    }
    function twoVectors(left,right,x,y,independent) {
        const entries = [left,right].map(([key,n,s]) => {
            dim(n,s,1);
            dim(x,y,2);
            const [v] = matrix(key,n,s,x,y);
            check(v.some(Boolean));
            return {v, entry:step(n,s,labels[key] + ' from ' + point(n,s),
                `Read the image of [1] in the two coordinates at ${point(x,y)}. The single matrix row gives ${vec(v)}.`)};
        });
        const [{v:[a,b]},{v:[c,d]}] = entries;
        const det = ((a*d-b*c) % seq.p + seq.p) % seq.p;
        check(Boolean(det) === independent);
        return [...entries.map(r => r.entry),step(x,y,'Compute the determinant',
            `Over 𝔽₂, ${a} × ${d} − ${b} × ${c} = ${det}. ` +
            (det ? 'The two product vectors are independent and form a basis of this two-dimensional group.'
                : 'The two nonzero vectors coincide. They span one line, leaving one independent direction outside their span.'))];
    }
    function tower(key,n,start,values) {
        const entries = values.map((value,i) => matrix(key,n,start+i,n,start+i+1,[[value]])[0][0]);
        const end = start+entries.length, p = seq.p;
        const coefficient = entries.reduce((a,b) => a*b%p,1);
        return [
            step(n,start+1,'Read the vertical maps',
                `${labels[key]} raises filtration by 1 and fixes the stem. From filtration ${start} through ${end}, the successive one-dimensional maps have coefficients ${entries.join(', ')}.`),
            step(n,end,'Compose in the coefficient field',
                `${entries.join(' × ')} = ${coefficient} modulo ${p}. The composite is nonzero at ${point(n,end)}. This checks the tower only through filtration ${end}.`),
        ];
    }

    switch (item.id) {
    case 'S_2':
        return [
            step(15,1,'Recover the internal degree',
                `The class h₄ spans a group of dimension ${dim(15,1,1)}. Its internal degree is t = 15 + 1 = 16.`),
            step(14,3,'Apply the Adams grading',
                `A d₂ raises s by 2 and t by 1. Thus (s,t) becomes (3,17), with stem 17 − 3 = 14. The target dimension is ${dim(14,3,1)}.`),
            step(15,1,'Separate possibility from evidence',
                'A linear map between these two lines over 𝔽₂ can have matrix [0] or [1]. The dimensions allow either. Deciding d₂(h₄) requires additional information.'),
        ];
    case 'C2':
        return [
            arrow('v_1^4',0,0,8,4),
            arrow('v_1^4',8,4,16,8),
            step(16,8,'Check the composite',
                'Two copies of the shift (8, 4) give (16, 8), with internal degree 24. The product of the two coefficients is 1, so the iterated self-map acts nontrivially on this E₂ class.'),
        ];
    case 'Ceta':
        return [
            step(0,0,'Use the bottom generator',
                `The group at (0, 0) has dimension ${dim(0,0,1)}. At 2 the shifts for h₁ and h₂ are (1, 1) and (3, 1).`),
            step(1,1,'Test h₁',
                `The dimension at (1, 1) is ${dim(1,1,0)}. The product must vanish because its target is zero.`),
            arrow('h_2',0,0,3,1),
            step(3,1,'Compare the images','The bottom class has zero h₁ product, while its h₂ product spans the line at (3, 1).'),
        ];
    case 'Cnu':
        return twoVectors(['h_0',7,1],['h_3',0,1],7,2,false);
    case 'Csigma':
        return [
            step(14,2,'Subtract the h₂ shift','Subtract (3, 1) from (14, 2) to obtain the required source (11, 1).'),
            arrow('h_2',11,1,14,2),
            step(7,1,'Try the h₃ shift',
                `Subtracting (7, 1) instead gives (7, 1), of dimension ${dim(7,1,0)}. No nonzero h₃ product can come from there. The h₂ product accounts for the target.`),
        ];
    case 'C2_eta':
        return twoVectors(['h_0',6,1],['h_2',3,1],6,2,true);
    case 'C2_sm_Ceta':
        return [
            arrow('h_1',5,1,6,2), arrow('h_2',3,1,6,2),
            step(6,2,'Compare coordinates','Both products equal [1] in the same basis at (6, 2). Their sum is [0] in characteristic 2.'),
        ];
    case 'Z':
        return [
            arrow('v_2',0,0,6,1), arrow('v_2',6,1,12,2), arrow('v_2',12,2,18,3),
            step(18,3,'Add the shifts','Every application adds 6 to the stem and 1 to the filtration. The composite has coefficient 1 and raises internal degree by 3 × 7 = 21.'),
        ];
    case 'Joker':
        return [
            step(2,1,'Find the base',
                `The dimensions in stem 2 at filtrations 0 and 1 are ${dim(2,0,0)} and ${dim(2,1,1)}. The tower starts at filtration 1.`),
            ...tower('h_0',2,1,[1,1,1,1]),
        ];
    case 'DA1': {
        const [v] = matrix('h_0',6,2,6,3);
        check(v?.length === 2 && v.some(Boolean) && dim(6,2) === 1);
        matrix('h_0',6,3,6,4,[[1,0],[0,1]]);
        return [
            step(6,2,'Compute the incoming rank',
                `The source at (6, 2) has one basis element. Its h₀ image is ${vec(v)} in dimension 2, so the incoming rank is 1.`),
            step(6,3,'Read the outgoing matrix','The two basis vectors at (6, 3) map to [1, 0] and [0, 1] at (6, 4). The outgoing rank is 2.'),
            step(6,4,'Compare ranks','The incoming image has codimension 1 and the outgoing map is an isomorphism. These are successive products, so their composite need not vanish.'),
        ];
    }
    case 'RP4':
        return twoVectors(['h_1',3,0],['h_2',1,0],4,1,true);
    case 'RP_inf':
        return [
            step(1,0,'Read filtration zero',
                `Ext⁰ detects linear functionals on module generators modulo positive Steenrod operations. Through stem 20 the occupied stems are ${row(0,[1,3,7,15])}.`),
            step(7,0,'Shift the list by one','Adding 1 gives 2, 4, 8, 16. These are the powers of two with exponents 1 through 4.'),
            step(15,0,'Check the cutoff','The pattern 2ᵏ − 1 matches every entry in this range. Its next prediction, 31, is outside the calculation.'),
        ];
    case 'j':
        return [
            arrow('h_0',7,0,7,1), arrow('h_3',0,0,7,1),
            step(7,1,'Read the relation','Both products have coordinate [1]. Their equality reflects the degree-eight relation Sq⁸x₀ + Sq¹x₇ = 0 in the presentation of j.'),
        ];
    case 'j_mod_2':
        return [
            step(7,0,'Fix the starting vector',
                `The bottom of stem 7 has dimension ${dim(7,0,1)}. Two h₀ multiplications would go through (7, 1).`),
            step(7,1,'Check the intermediate group',
                `Its dimension is ${dim(7,1,0)}, so the first map is zero and the composite must vanish.`),
            step(7,2,'Inspect the endpoint',
                `The endpoint has dimension ${dim(7,2,1)}. Its generator cannot be the h₀² multiple of the starting vector.`),
        ];
    case 'A-mod-Sq1-Sq2':
        return [
            arrow('h_1',0,0,1,1), arrow('h_1',1,1,2,2),
            step(2,2,'Check the third step',
                `The first two coefficients multiply to 1. A third step would reach (3, 3), of dimension ${dim(3,3,0)}. Thus h₁² acts nontrivially on the bottom generator and h₁³ kills it.`),
        ];
    case 'A-mod-Sq1-Sq2-Sq4':
        return [
            arrow('h_0',3,2,3,3), arrow('h_1',2,2,3,3), arrow('h_2',0,2,3,3),
            step(3,3,'Compare the three paths','Removing the respective shifts gives the sources (3, 2), (2, 2) and (0, 2). All three images are [1] in the same one-dimensional group.'),
        ];
    case 'ko':
        return [
            step(4,3,'Locate the first class',
                `In stem 4 the dimensions at filtrations 0 through 3 are ${[0,1,2,3].map(s=>dim(4,s,s===3?1:0)).join(', ')}. Start at filtration 3.`),
            ...tower('h_0',4,3,[1,1,1]),
        ];
    case 'ksp':
        return [
            arrow('h_1',5,2,6,3), arrow('h_1',4,1,5,2),
            step(4,1,'Compare the starting filtrations',
                `Subtracting (1, 1) twice gives (4, 1). The dimension at (4, 0) is ${dim(4,0,0)}. In ko the first class in stem 4 is at filtration 3, two steps higher.`),
        ];
    case 'tmf2':
        return [
            arrow('h_0',8,3,8,4,0), arrow('h_1',8,3,9,4),
            step(8,3,'Distinguish a dot from an image',
                'The generator at (8, 4) is outside the image of this zero h₀ map. The generator at (9, 4) is exactly the h₁ product.'),
        ];
    case 'y1_2':
        return [
            arrow('v_1',0,0,2,1), arrow('v_2',2,1,8,2),
            arrow('v_2',0,0,6,1), arrow('v_1',6,1,8,2),
            step(8,2,'Compare the composites','The shifts add to (2, 1) + (6, 1) = (8, 2). Both composites give [1] in this line.'),
        ];
    case 'y2_2':
        return [
            arrow('v_3',0,0,14,1), arrow('v_2',14,1,20,2),
            step(20,2,'Check internal degrees','The two increments in t are 15 and 7. Their sum is 22. Subtract filtration 2 to recover stem 20, the last stem in this window.'),
        ];
    case 'tmf2_sm_DA1': {
        const [v] = matrix('h_0',8,3,8,4,[[1,0]]);
        return [
            step(8,4,'Count target vectors',
                `There are ${dim(8,4,2)} basis vectors at (8, 4). The h₀ shift is (0, 1).`),
            step(8,3,'Compute the image',
                `The source dimension is ${dim(8,3,1)}. Its generator maps to ${vec(v)}, so the image has rank 1.`),
            step(8,4,'Take the quotient','The quotient by this image has dimension 2 − 1 = 1. The coset of [0, 1] generates it.'),
        ];
    }
    case 'ko_sm_RP_inf':
        return [
            step(11,0,'Read the restricted calculation',
                `The dimension at (11, 0) is ${dim(11,0,1)}. Over A(1), filtration zero through stem 20 is occupied at ${row(0,[1,3,7,11,15,19])}.`),
            step(7,0,'Check the extra operation',
                'The full Steenrod algebra also has Sq⁴. On the degree-one polynomial generator u, the coefficient of u¹¹ in Sq⁴(u⁷) is 35, which is 1 modulo 2.'),
            step(11,0,'Compare indecomposables',
                'Thus u¹¹ is hit in ordinary reduced ℝP∞. There the occupied stems are 1, 3, 7, 15. Restricting to A(1) leaves a filtration-zero class in stem 11.'),
        ];
    case 'tmf_sm_RP_inf': {
        matrix('h_0',7,1,7,2,[[1,1]]);
        matrix('h_2',4,1,7,2,[[1,0]]);
        matrix('h_0',7,2,7,3,[[0],[1]]);
        return [
            step(7,2,'Write both input vectors',
                'In the basis at (7, 2), h₀ from (7, 1) gives [1, 1] and h₂ from (4, 1) gives [1, 0].'),
            step(7,3,'Apply the outgoing matrix',
                'Its two rows are [0] and [1]. A row vector [a, b] maps to [a × 0 + b × 1] = [b].'),
            step(7,2,'Identify the kernel',
                'The h₀ product maps to [1]. The h₂ product maps to [0], so it spans the kernel.'),
        ];
    }
    case 'C4':
    case 'C9': {
        const mod2 = item.id === 'C4';
        const op = mod2 ? 'h_0' : 'a_0';
        return [
            arrow(op,0,0,0,1),
            step(0,2,'Check the second target',
                `At (0, 2) the cofiber calculation gives dimension ${dim(0,2,0)}. The second ${labels[op]} product therefore vanishes.`),
            step(0,1,'Compare with the sphere',
                `For the mod-${seq.p} sphere the dimensions are 1, 1, 1 through filtration 2, with successive matrices [1] and [${mod2 ? 1 : 2}]. Both are nonzero. The first missing multiple in the supplied cofiber model is ${labels[op]}².`),
        ];
    }
    case 'Ceta2':
        return [
            arrow('h_1',0,0,1,1),
            step(2,2,'Inspect the square',
                `Adding (1, 1) once more gives (2, 2), of dimension ${dim(2,2,0)} in this cofiber calculation.`),
            step(1,1,'Compare with the sphere',
                'On the mod-2 sphere both h₁ maps have matrix [1]. The cofiber model retains the first image and loses the square.'),
        ];
    case 'C2v14':
        return [
            step(8,3,'Compare the lower position',
                `At (8, 3) this group has dimension ${dim(8,3,1)}, as in C(2).`),
            step(8,4,'Compute the map degree',
                `The specified self-map has s = 4 and t = 12, giving stem 8. Here the dimension at (8, 4) is ${dim(8,4,0)}.`),
            step(8,3,'Read the difference',
                'In C(2) the bottom generator maps by v₁⁴ to a generator at (8, 4). In the supplied cofiber model the dimension there drops from 1 to 0 while (8, 3) stays occupied.'),
        ];
    case 'S_3':
        return [
            arrow('a_0',10,2,10,3), arrow('h_0',7,2,10,3,2),
            step(10,3,'Compare over 𝔽₃',
                'The vectors [1] and [2] are distinct. Since 2 = −1 in 𝔽₃, the second is the negative of the first and they span the same line.'),
        ];
    case 'C3':
        return [
            arrow('\\alpha_{2}',0,0,7,2), arrow('h_0',4,1,7,2), arrow('v_1',3,1,7,2),
            step(7,2,'Compute the span','Each decomposition gives the same coordinate [1]. The three images therefore span a space of dimension 1 over 𝔽₃.'),
        ];
    case 'C3v1':
        return [
            step(10,2,'Recover the source degree','At (10, 2) the internal degree is 10 + 2 = 12. At the prime 3 the h₀ shift is (3, 1).'),
            arrow('h_0',10,2,13,3),
            step(13,3,'Subtract internal degrees','The target has internal degree 13 + 3 = 16. The increase is 16 − 12 = 4, agreeing with 3 + 1.'),
        ];
    case 'C3v1b1':
        return [
            arrow('h_0',16,1,19,2),
            step(10,2,'Check the earlier source',
                `The group at (10, 2) had dimension 1 in C(3, v₁). Its dimension here is ${dim(10,2,0)}.`),
            step(13,3,'Compare the earlier image',
                `The corresponding h₀ target at (13, 3) also drops from dimension 1 to ${dim(13,3,0)}. Neither group remains, while the product from (16, 1) is nonzero.`),
        ];
    case 'Calpha':
        return [
            arrow('\\beta',0,0,10,2), arrow('h_0',7,1,10,2),
            step(10,2,'Compare in the target basis',
                'Both images are [1] over 𝔽₃. The β action on the bottom class and the h₀ action from (7, 1) give the very same vector.'),
        ];
    case 'X3':
        return [
            step(8,2,'Locate the first generator',
                `Stem 8 has dimensions ${[0,1,2].map(s=>dim(8,s,s===2?1:0)).join(', ')} in filtrations 0 through 2. Begin with [1] in filtration 2.`),
            ...tower('a_0',8,2,[1,2,1]),
        ];
    case 'y1_3':
        return [
            arrow('v_1',16,1,20,2,2), arrow('v_2',4,1,20,2,2),
            step(20,2,'Recover both internal shifts',
                'The two images agree at [2]. The shifts give Δt = 4 + 1 = 5 for v₁ and Δt = 16 + 1 = 17 for v₂. Both decompositions have t = 22.'),
        ];
    case 'y2_3':
        return [
            arrow('v_2',0,0,16,1),
            step(16,1,'Double the bidegree',
                'The internal degree of v₂ is 16 + 1 = 17. Its square would have t = 34 and s = 2, hence stem 32.'),
            step(16,1,'Respect the cutoff',
                'The calculation ends at stem 20. It establishes the first product and makes no determination of the square at (32, 2).'),
        ];
    case 'Ctau':
        return [
            arrow('h_0',3,1,3,2), arrow('h_2',0,1,3,2),
            step(3,2,'Compare the shared line',
                'Both products give [1] at (3, 2), as on the classical mod-2 sphere. The displayed coordinates suppress motivic weight.'),
            arrow('h_0',3,2,3,3,0),
            step(3,3,'Test the next product',
                'The classical sphere has matrix [1] for this last h₀ map. Agreement at (3, 2) does not force agreement of the next product.'),
        ];
    case 'C2_sm_Ctau':
        return [
            step(1,1,'Read the two rows',
                `For Cτ the occupied stems in filtration 1 through stem 20 are 0, 1, 3, 7, 15. With the bottom Bockstein action they are ${row(1,[1,2,3,7,15])}.`),
            step(0,1,'Check the bottom product',
                `The module has b x₀ = x₁. The dimension at (0, 1) is now ${dim(0,1,0)}, so the bottom h₀ product vanishes.`),
            step(2,1,'Find the new class',
                `The dimension at (2, 1) is now ${dim(2,1,1)}. Stem 2 appears and stem 0 disappears in this row. These are comparisons with weight suppressed.`),
        ];
    case 'kq_sm_Ctau':
        return [
            step(3,1,'Check filtration one',
                `In stems 3 and 4, the dimensions for Cτ are (1, 0). For the restricted profile they are (${dim(3,1,0)}, ${dim(4,1,0)}).`),
            step(4,2,'Check filtration two',
                `The Cτ pair is again (1, 0). Under restriction it becomes (${dim(3,2,0)}, ${dim(4,2,1)}).`),
            step(4,2,'Interpret the comparison',
                'At filtration 2 the restricted calculation has a line in stem 4 and zero in stem 3. These are dimensions over different algebras, with weight suppressed. The comparison alone gives no map between the classes.'),
        ];
    case 'tmf-mod-eta':
        return [
            step(0,1,'Include the vertical class',
                `The occupied stems at filtration 1 for the Sq² two-cell A(2) module are ${row(1,[0,2,3,5])} through stem 20.`),
            step(1,1,'Check the gap',
                `The bottom square Sq²x₀ is the top generator. The dimension at (1, 1) is ${dim(1,1,0)}, so the bottom h₁ product vanishes.`),
            step(2,1,'Find the least positive stem',
                `The next group has dimension ${dim(2,1,1)}. Its stem is 2 and internal degree is 2 + 1 = 3.`),
        ];
    case 'tmf-mod-nu':
        return [
            arrow('h_1',0,0,1,1),
            step(2,1,'Check the next stem',
                `The Sq⁴ module has dimension ${dim(2,1,0)} at (2, 1), so the two dimensions in stems 1 and 2 are (1, 0).`),
            step(1,1,'Compare the Sq² module',
                'Over the same A(2), the Sq² example gives (0, 1). The least positive stem in filtration 1 is 1 for the Sq⁴ module and 2 for the Sq² module.'),
        ];
    case 'tmf-mod-eta-nu':
        return [
            step(0,0,'Identify the algebraic self-map',
                'The four module cells have degrees 0, 2, 4, 6. The given γ map raises filtration by 1 and internal degree by 6, giving a stem shift of 5.'),
            arrow('\\gamma',0,0,5,1), arrow('\\gamma',5,1,10,2),
            step(5,1,'Check the action',
                'The bottom generator maps to the generator at (5, 1). Applying γ again yields [1] at (10, 2). This verifies the supplied action on Ext.'),
        ];
    case 'RP_-4_inf':
        return [
            step(0,0,'Reverse the suspension',
                'Subtract 4 from each displayed stem, keeping filtration fixed. The first four positions 0, 1, 2, 3 correspond to −4, −3, −2, −1.'),
            step(2,0,'Test the four positions',
                `Their filtration-zero dimensions are ${[0,1,2,3].map(n=>dim(n,0,n===2?0:1)).join(', ')}. In the stunted module Sq¹ on the degree −3 generator hits degree −2 because −3 is odd.`),
            step(3,0,'Locate the requested generator',
                'Ext⁰ is dual to indecomposables, so the hit degree contributes no generator. The three occupied positions correspond to −4, −3, −1. Original stem −1 appears at (3, 0).'),
        ];
    case 'tmf_RP':
        return [
            step(7,0,'Read the cleared quotient',
                `With clear_bottom the first displayed stem is ${seq.minDegree}. In this A(2) calculation the occupied filtration-zero stems through 24 are ${row(0,[7,15])}.`),
            step(7,0,'Undo the first shift',
                `The first line has dimension ${dim(7,0,1)}. Removing the suspension gives 7 − 16 = −9.`),
            step(15,0,'Undo the second shift',
                `The other line has dimension ${dim(15,0,1)}. Its original stem is 15 − 16 = −1. The answer −9, −1 concerns the supplied quotient.`),
        ];
    case 'S_3_P':
        return [
            arrow('h_0',0,0,3,1),
            step(0,1,'Test the vertical direction',
                `Over the reduced powers the dimensions at (0, 1) and (0, 2) are ${dim(0,1,0)} and ${dim(0,2,0)}. The Bockstein is excluded.`),
            step(3,1,'Compare with the full algebra',
                'On the mod-3 sphere the same h₀ product gives [1] at (3, 1), and a₀ gives successive nonzero maps up stem zero. The reduced calculation keeps h₀ but lacks the a₀ tower.'),
        ];
    case 'Calpha_P':
        return [
            step(3,1,'Test the degree-four operation',
                `For the unit over the reduced powers, h₀ lands at (3, 1). Here P¹x₀ = x₄ and the target dimension is ${dim(3,1,0)}.`),
            step(7,1,'Read the two-cell row',
                `In filtration 1 through stem 20 the occupied stems are ${row(1,[7,11,15])}. The first positive class has internal degree 7 + 1 = 8.`),
            step(11,1,'Compare with the unit',
                'The unit row is 3, 11. Stem 11 occurs in both, stem 3 disappears, and stems 7 and 15 occur only for the two-cell module in this range.'),
        ];
    case 'S_5':
        return [
            step(0,0,'Start with the unit',
                `At the prime 5 the unit group has dimension ${dim(0,0,1)} in internal degree zero.`),
            arrow('\\beta',0,0,38,2),
            step(38,2,'Recover the β degree',
                'Add filtration to stem to obtain t = 38 + 2 = 40. The product has Ext bidegree (s,t) = (2,40) and spans the target.'),
        ];
    case 'C5v1':
        return [
            arrow('b',0,0,38,2), arrow('v_2',0,0,48,1),
            step(48,1,'Compare all three gradings',
                'The self-map b has internal shift 38 + 2 = 40. For v₂ it is 48 + 1 = 49. Relative to b, v₂ raises the stem by 10 more, filtration by 1 less and internal degree by 9 more.'),
        ];
    case 'l':
        return [
            step(47,1,'Scan the supplied profile',
                `The profile excludes Q₀ and Q₁. The occupied stems in filtration 1 through 48 are ${row(1,[47,48])}.`),
            arrow('v_2',0,0,48,1),
            step(47,1,'Distinguish adjacent classes',
                'The internal degrees are 47 + 1 = 48 and 48 + 1 = 49. The specified v₂ action produces the second class. The first has a different degree.'),
        ];
    case 't1':
        return [
            step(8,1,'Choose a finite test',
                `The profile retains all Qᵢ. The dimensions in stem 8 at filtrations 0 and 1 are ${dim(8,0,0)} and ${dim(8,1,1)}. Start with [1] and test four a₀ maps.`),
            ...tower('a_0',8,1,[4,1,4,1]),
        ];
    case 'S_7':
        return [
            step(0,1,'Scan the Adem calculation',
                `The occupied filtration-one stems through 24 are ${row(1,[0,11])}. Excluding the vertical class in stem 0 leaves 11.`),
            arrow('h_0',0,0,11,1),
            step(11,1,'Check the predicted degree',
                'For p = 7, the first reduced power has degree 2(p − 1) = 12. At filtration 1 the stem is 12 − 1 = 11, which equals 2p − 3.'),
        ];
    default:
        return [];
    }
}
