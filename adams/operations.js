// Regular Bernoulli convention, B_0 = 1 and B_1 = -1/2.
// NIST DLMF 24.5.3. Keep signed, reduced fractions even when a numerator
// would already exceed Number.MAX_SAFE_INTEGER at the next recurrence.
const numbers = [[1n, 1n]];
function reduced(a, b) {
  let x = a < 0n ? -a : a, y = b;
  while (y) [x, y] = [y, x % y];
  return [a / x, b / x];
}

function bernoulli(index) {
  for (let n = numbers.length; n <= index; ++n) {
    let sum = 0n, denominator = 1n, binomial = 1n;
    for (let j = 0; j < n; ++j) {
      const [a, b] = numbers[j];
      [sum, denominator] = reduced(sum * b + binomial * a * denominator, denominator * b);
      binomial = binomial * BigInt(n + 1 - j) / BigInt(j + 1);
    }
    numbers.push(reduced(-sum, denominator * BigInt(n + 1)));
  }
  return numbers[index];
}

// The real stable J theorem is independent of the archived E_r records.
// Bound the recurrence by the positive stems in the sphere chart. Exports
// represent all rational integers by strings so JSON is lossless.
export function imageOfJ(n) {
  if (!Number.isSafeInteger(n) || n < 1 || n > 126) return null;
  const sources = ['https://doi.org/10.1016/0040-9383(66)90004-8', 'https://doi.org/10.1016/0040-9383(71)90018-8'];
  if (n % 4 !== 3) {
    const injectivePair = n % 8 < 2;
    return {n, domain:injectivePair ? 'Z/2' : '0', order:injectivePair ? '2' : '1', sources};
  }
  const k = (n + 1) / 4;
  const [a, b] = bernoulli(2 * k);
  const [numerator, order] = reduced(a, b * BigInt(4 * k));
  return {n, domain:'Z', k, bernoulli:[String(a), String(b)], quotient:[String(numerator), String(order)],
    order:String(order), sources};
}

// Reduced cellular cochains of M(m) in degrees 0 and 1 are Z --m--> Z.
// For each prime divisor the first nonzero cohomological Bockstein is
// d_r(x) = (m/p^r mod p)y. Other primes have zero reduced E_1.
export function mooreBocksteins(m) {
  if (!Number.isSafeInteger(m) || m < 2 || m > 1000) throw new RangeError('Use an integer multiplier from 2 through 1000.');
  const rows = [];
  let remaining = m;
  for (let p = 2; p <= remaining; ++p) {
    if (remaining % p) continue;
    let r = 0;
    while (remaining % p === 0) { remaining /= p; ++r; }
    rows.push({p, r, coefficient:(m / p ** r) % p});
  }
  return rows;
}
