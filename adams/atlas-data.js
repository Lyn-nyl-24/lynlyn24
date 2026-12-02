import {cellIndex, cellKey, chartValue, differentialPage} from './chart.js';

function append(index, key, value) {
  const bucket = index.get(key);
  if (bucket) bucket.push(value);
  else index.set(key, [value]);
}

// On higher pages these are lifts in the archive's E2 monomial bases. The
// indices still identify a vector when its stem lies beyond the named slice.
function expression(indices, cell) {
  if (indices === null) return null;
  return indices.map(i => cell?.[2][i] ?? 'e_{' + i + '}').join(' + ') || '0';
}

export function createAtlas(data) {
  const index = cellIndex(data);
  const pages = Array.from({length: data.lastPage - 1}, (_, i) => i + 2);
  const equations = new Map();

  function add(r, source, input, output) {
    const [n, s] = source;
    const target = [n - 1, s + r];
    const a = input === null ? null : [...input].sort((i, j) => i - j);
    const b = output === null ? null : [...output].sort((i, j) => i - j);
    // Include both lifts: distinct recorded equations in the same bidegrees
    // may have representatives differing by a boundary on an earlier page.
    const id = JSON.stringify([r, n, s, a, b]);
    if (equations.has(id)) return;
    const status = b === null ? 'unknown-target' : a === null ? 'unknown-source' : b.length ? 'known' : 'zero';
    equations.set(id, {id, r, source, target, status,
      input:expression(a, index.get(cellKey(n,s))),
      output:expression(b, index.get(cellKey(...target)))});
  }

  for (const [n, s, , staircase, , , columns] of data.cells) {
    for (const [base, level, partner] of staircase) {
      const r = differentialPage(level);
      if (r === null) continue;
      if (level > 5000) add(r, [n, s], base, partner);
      else add(r, [n + 1, s - r], partner, base);
    }
    // A missing secondary calculation makes no assertion. [] explicitly
    // records a zero image. Nonzero monomial columns supplement the staircase.
    columns.forEach((column, i) => {
      if (column !== null) add(2, [n, s], [i], column);
    });
  }

  const records = [...equations.values()].sort((a,b) =>
    a.r-b.r || a.source[0]-b.source[0] || a.source[1]-b.source[1] || a.id.localeCompare(b.id,'en'));
  const byLength = new Map(), byStem = new Map(), byCell = new Map();
  const connections = new Map();
  for (const record of records) {
    append(byLength, record.r, record);
    for (const point of [record.source, record.target]) {
      append(byStem, point[0], record);
      append(byCell, cellKey(...point), record);
    }
    // A partial record belongs in the differential table. An arrow represents
    // a nonzero image with both endpoint vectors specified by the archive.
    if (record.status !== 'known') continue;
    const key = record.r + ':' + cellKey(...record.source);
    if (!connections.has(key)) connections.set(key, {r:record.r, source:record.source, target:record.target, records:[]});
    connections.get(key).records.push(record);
  }
  const allEdges = [...connections.values()], edgesByLength = new Map();
  for (const edge of allEdges) append(edgesByLength, edge.r, edge);

  function list({r, stem, s, includeZero=true} = {}) {
    let matches;
    if (stem != null && s != null) matches = byCell.get(cellKey(stem,s));
    else if (stem != null) matches = byStem.get(stem);
    else if (r != null) matches = byLength.get(r);
    else matches = records;
    if (!matches) return [];
    return matches.filter(record => (r == null || record.r === r) &&
      (includeZero || record.status !== 'zero') &&
      (stem != null || s == null || record.source[1] === s || record.target[1] === s));
  }

  function dimension(n, s, r) {
    if (![n,s,r].every(Number.isInteger) || n<0 || s<0 || n>data.maxStem || n+s>data.maxT ||
        r<2 || r>data.lastPage) return undefined;
    return chartValue(index.get(cellKey(n,s)),r);
  }

  return {index, pages, lengths:[...byLength.keys()], records, list, dimension,
    edges:r => r == null ? allEdges : edgesByLength.get(r) ?? []};
}
