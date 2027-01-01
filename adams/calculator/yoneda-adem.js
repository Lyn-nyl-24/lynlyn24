// Hatcher, Algebraic Topology, `4.L pp. 496–497, Proposition 4L.8.
// https://pi.math.cornell.edu/~hatcher/AT/AT.pdf#page=505
// Columns are graded left modules, not necessarily unstable modules.
// Sq^a Sq^b means apply Sq^b first. No maps between columns are inferred.

const rulesByTotal = [];
function rules(total) {
    if (rulesByTotal[total]) return rulesByTotal[total];
    const pairs = [];
    for (let a=1; a < 2*(total-a); a++) {
        const b = total-a, terms = [];
        for (let j=0; 2*j<=a; j++) {
            const n=b-j-1, k=a-2*j;
            // The coefficient of x^k in (1+x)^n mod 2 is one exactly
            // when each bit of k occurs in n. Here j < b, so n >= 0.
            if ((n & k) === k) terms.push(j);
        }
        pairs.push({a,b,terms});
    }
    return rulesByTotal[total] = pairs;
}

const powerOfTwo = k => Number.isInteger(k) && k>0 && (k & (k-1))===0;
const vector = (mask,size) => '['+Array.from({length:size},(_,j)=>(mask>>>j)&1).join(', ')+']';

function checkColumn(record,column,counts) {
    function require(ok,message) {
        if (!ok) throw Error(`Invalid Yoneda module M${column}. ${message}`);
    }
    require(record?.p===2 && record.algebra==='adem' && record.min_degree===0,
        'Expected mod-2 Adem data indexed from degree zero.');
    const {graded_dimension:dims,actions} = record;
    // The reader allows 128 degrees and at most 32 coordinates per degree.
    // Use one unsigned 32-bit mask for an image vector, including bit 31.
    require(Array.isArray(dims) && dims.length>0 && dims.length<=128 && Array.isArray(actions),
        'Missing dimensions or actions, or degree range outside the reader limit.');
    let size=0, top=-1;
    const start=[];
    for (const [d,m] of dims.entries()) {
        require(Number.isInteger(m) && m>=0 && m<=32,`Invalid dimension in degree ${d}.`);
        start.push(size);
        size+=m;
        if (m) top=d;
    }
    require(size>0,'The column has no generators.');
    counts.basisVectors+=size;

    // sq[k][start[d]+i] is the image of e_{d,i} in degree d+k. Positive
    // generator squares omitted by the sparse format act by zero.
    const sq = Array.from({length:top+1},()=>new Uint32Array(size));
    for (let d=0; d<=top; d++) {
        for (let i=0; i<dims[d]; i++) sq[0][start[d]+i] = 1<<i;
    }
    for (const [index,action] of actions.entries()) {
        const {input_deg:d,input_idx:i,op,output} = action??{};
        require(Number.isInteger(d) && d>=0 && d<=top && Number.isInteger(i) && i>=0 && i<dims[d],
            `Invalid source for action ${index}.`);
        const k=op?.[0];
        require(Array.isArray(op) && op.length===1 && powerOfTwo(k) && k<=top-d && dims[d+k]>0,
            `Expected a power-of-two square with an occupied target for action ${index}.`);
        require(Array.isArray(output) && output.length===dims[d+k] && output.includes(1),
            `Expected a nonzero image of length ${dims[d+k]} for action ${index}.`);
        let mask=0;
        for (let j=0; j<output.length; j++) {
            require(output[j]===0 || output[j]===1,`Invalid mod-2 coefficient for action ${index}.`);
            mask |= output[j]<<j;
        }
        const source=start[d]+i;
        require(!sq[k][source],`Duplicate Sq^${k} at degree ${d}, basis ${i}.`);
        sq[k][source]=mask;
    }

    function composite(a,b,d,source) {
        let bits=sq[b][source], result=0;
        while (bits) {
            const i=31-Math.clz32(bits & -bits);
            result ^= sq[a][start[d+b]+i];
            bits &= bits-1;
        }
        return result>>>0;
    }

    // If total = a+b is not a power of two, take b the highest power
    // below total. Then 0<a<b and binom(b-1,a) is odd. Solve for Sq^total
    // using the j=0 term. Every other factor has smaller degree, so this
    // defines a unique candidate before testing ALL pairs of this total.
    for (let total=1; total<=top; total++) {
        const pairs=rules(total);
        const b=1<<(31-Math.clz32(total)), a=total-b;
        for (let d=0; d+total<=top; d++) {
            // In a finite graded module a missing target makes both sides
            // identically zero, even when intermediate groups are nonzero.
            const target=d+total;
            if (!dims[target]) continue;
            for (let i=0; i<dims[d]; i++) {
                const source=start[d]+i;
                if (a) {
                    let image=composite(a,b,d,source);
                    for (const j of pairs[a-1].terms) {
                        if (j) image ^= composite(total-j,j,d,source);
                    }
                    sq[total][source]=image;
                    if (image) counts.derived++;
                } else if (!sq[total][source]) {
                    counts.implicitZeros++;
                }

                for (const pair of pairs) {
                    const left=composite(pair.a,pair.b,d,source);
                    let right=0;
                    for (const j of pair.terms) right ^= composite(total-j,j,d,source);
                    right >>>= 0;
                    if (left!==right) {
                        const rhs=pair.terms.map(j=>j ? `Sq^${total-j} Sq^${j}` : `Sq^${total}`).join(' + ') || '0';
                        throw Error(`Adem relation failed in M${column}, degree ${d}, basis ${i}. `+
                            `Sq^${pair.a} Sq^${pair.b} gives ${vector(left,dims[target])} in degree ${target}. `+
                            `Expected ${rhs} giving ${vector(right,dims[target])}.`);
                    }
                    counts.relations++;
                    if (left) counts.nonzeroRelations++;
                }
            }
        }
    }
}

/**
 * Test every positive Adem pair on every basis vector with nonempty target.
 * Counts are vector equalities, including the defining equalities for derived
 * squares. The derived and implicitZeros counts refer to individual images.
 * The result concerns only the supplied finite modules, even if truncated.
 */
export function verifyAdem(data) {
    if (!Array.isArray(data) || !data.length) throw Error('Expected a nonempty array of Yoneda modules.');
    const counts={modules:data.length,basisVectors:0,relations:0,nonzeroRelations:0,derived:0,implicitZeros:0};
    for (const [column,record] of data.entries()) checkColumn(record,column,counts);
    return counts;
}
