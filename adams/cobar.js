// Normalized cobar complex of the classical dual Steenrod algebra at two.
// At t <= 12 each exponent fits in a hexadecimal digit and only xi_1..xi_3 occur.
export const maxInternalDegree = 12;
const radix = 16;
const tensorBase = radix ** 3;
const unit = 0;
const byDegree = Array.from({length: maxInternalDegree + 1}, () => []);
const monomials = new Map();
for (let c = 0; c * 7 <= maxInternalDegree; c++) {
  for (let b = 0; c * 7 + b * 3 <= maxInternalDegree; b++) {
    for (let a = 0; a + b * 3 + c * 7 <= maxInternalDegree; a++) {
      const exponents = [a, b, c];
      const id = a + radix * b + radix ** 2 * c;
      monomials.set(id, exponents);
      byDegree[a + b * 3 + c * 7].push(id);
    }
  }
}

function toggle(set, term) {
  if (!set.delete(term)) set.add(term);
}

const coproducts = new Map();
function reducedCoproduct(id) {
  if (coproducts.has(id)) return coproducts.get(id);
  let polynomial = new Set([0]);
  for (const [index, exponent] of monomials.get(id).entries()) {
    const k = index + 1;
    const factors = [];
    for (let i = 0; i <= k; i++) {
      const left = k === i ? unit : radix ** (k - i - 1) * 2 ** i;
      const right = i === 0 ? unit : radix ** (i - 1);
      factors.push(tensorBase * left + right);
    }
    // In characteristic two, raising a sum to 2^bit raises each summand.
    for (let bit = 1; bit <= exponent; bit *= 2) {
      if (!(bit & exponent)) continue;
      const next = new Set();
      for (const term of polynomial) for (const factor of factors) toggle(next, term + bit * factor);
      polynomial = next;
    }
  }
  polynomial.delete(id * tensorBase);
  polynomial.delete(id);
  const pairs = [...polynomial].map(term => [Math.floor(term / tensorBase), term % tensorBase]);
  coproducts.set(id, pairs);
  return pairs;
}

function basis(length, degree) {
  const words = [];
  const word = [];
  function append(slots, remaining) {
    if (slots === 0) {
      if (remaining === 0) words.push([...word]);
      return;
    }
    for (let d = 1; d <= remaining - slots + 1; d++) {
      for (const id of byDegree[d]) {
        word.push(id);
        append(slots - 1, remaining - d);
        word.pop();
      }
    }
  }
  if (length >= 0 && length <= degree) append(length, degree);
  return words;
}

function columns(domain, range) {
  const indices = new Map(range.map((word, i) => [word.join(','), BigInt(i)]));
  return domain.map(word => {
    let bits = 0n;
    for (let slot = 0; slot < word.length; slot++) {
      for (const pair of reducedCoproduct(word[slot])) {
        const key = [...word.slice(0, slot), ...pair, ...word.slice(slot + 1)].join(',');
        bits ^= 1n << indices.get(key);
      }
    }
    return bits;
  });
}

// Each pivot remembers the domain combination which produced the reduced column.
function reduce(pivots, value, witness = 0n) {
  while (value) {
    const pivot = pivots.get(value & -value);
    if (!pivot) break;
    value ^= pivot.value;
    witness ^= pivot.witness;
  }
  return {value, witness};
}

function eliminate(matrix) {
  const pivots = new Map();
  const kernel = [];
  matrix.forEach((column, i) => {
    const reduced = reduce(pivots, column, 1n << BigInt(i));
    if (reduced.value) pivots.set(reduced.value & -reduced.value, reduced);
    else kernel.push(reduced.witness);
  });
  return {pivots, kernel};
}

function support(bits) {
  const indices = [];
  for (let i = 0; bits; i++, bits >>= 1n) if (bits & 1n) indices.push(i);
  return indices;
}

const bitColumn = indices => indices.reduce((value, i) => value ^ (1n << BigInt(i)), 0n);

// In a single elimination basis, the first witness coordinates describe a
// boundary preimage. The remaining coordinates select Ext representatives.
// Reuse these pivots while the user edits cochains in the same bidegree.
export function cobarCochainEvaluator(result) {
  const [incoming, outgoing] = result.columns;
  const generators = result.representatives.map(bitColumn);
  const outgoingBits = outgoing.map(bitColumn);
  const {pivots} = eliminate([...incoming.map(bitColumn), ...generators]);
  const boundaryMask = (1n << BigInt(incoming.length)) - 1n;

  return indices => {
    if (!Array.isArray(indices) || indices.some(i => !Number.isInteger(i) || i < 0 || i >= outgoing.length)) {
      throw new RangeError('The cochain contains an index outside its basis.');
    }
    const cochain = bitColumn(indices);
    const terms = support(cochain);
    const image = terms.reduce((bits, index) => bits ^ outgoingBits[index], 0n);
    if (image) return {status:'noncycle', terms, differential:support(image)};

    const {value, witness} = reduce(pivots, cochain);
    if (value) throw new Error('A cocycle lies outside the computed boundary and representative span.');
    const coordinates = support(witness >> BigInt(incoming.length));
    const representative = coordinates.reduce((bits, i) => bits ^ generators[i], 0n);
    return {
      status:coordinates.length ? 'nonzero-class' : 'boundary',
      terms, differential:[], coordinates, representative:support(representative),
      preimage:support(witness & boundaryMask),
    };
  };
}

function prettyWord(word) {
  if (!word.length) return '[]';
  const labels = ['ξ₁', 'ξ₂', 'ξ₃'];
  return '[' + word.map(id => monomials.get(id).map((e, i) => e ? labels[i] + (e > 1 ? '^' + e : '') : '').join('')).join(' | ') + ']';
}

export function computeCobar(s, t, hopfWord = null) {
  if (!Number.isInteger(s) || !Number.isInteger(t) || s < 0 || s > t || t > maxInternalDegree) {
    throw new RangeError('0 ≤ s ≤ t ≤ ' + maxInternalDegree);
  }
  const [before, middle, after] = [s - 1, s, s + 1].map(length => basis(length, t));
  const incoming = columns(before, middle);
  const outgoing = columns(middle, after);
  for (const column of incoming) {
    let composite = 0n;
    for (const i of support(column)) composite ^= outgoing[i];
    if (composite) throw new Error('Cobar composite is nonzero');
  }
  const boundaries = eliminate(incoming).pivots;
  const {pivots: outgoingPivots, kernel} = eliminate(outgoing);
  const span = new Map(boundaries);
  const representatives = [];
  for (const cycle of kernel) {
    const reduced = reduce(span, cycle);
    if (!reduced.value) continue;
    span.set(reduced.value & -reduced.value, reduced);
    representatives.push(support(cycle));
  }
  const dimension = middle.length - boundaries.size - outgoingPivots.size;
  if (representatives.length !== dimension) throw new Error('Cohomology rank mismatch');
  let product = null;
  if (hopfWord !== null) {
    if (!Array.isArray(hopfWord) || hopfWord.length !== s ||
        hopfWord.some(i => !Number.isInteger(i) || i < 0 || i > 3) ||
        hopfWord.reduce((sum, i) => sum + 2 ** i, 0) !== t) throw new RangeError('Invalid Hopf word');
    const word = hopfWord.map(i => 2 ** i);
    const index = middle.findIndex(entry => String(entry) === String(word));
    if (index < 0 || outgoing[index]) throw new Error('Hopf word is not a cycle');
    const {value, witness} = reduce(boundaries, 1n << BigInt(index));
    product = {word: prettyWord(word), zero: value === 0n, preimage: value ? null : support(witness)};
  }
  return {
    schema: 'normalized-cobar-f2/v1', spectrum: 'S0', prime: 2, indexBase: 0, s, t, stem: t - s,
    basis: [before, middle, after].map(words => words.map(prettyWord)),
    columns: [incoming, outgoing].map(matrix => matrix.map(support)),
    ranks: [boundaries.size, outgoingPivots.size], kernelDimension: kernel.length,
    dimension, representatives, compositeZero: true, product,
  };
}
