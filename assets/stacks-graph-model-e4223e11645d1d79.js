// Store each directed edge just once. Both indexes point at the same edge,
// including its evidence in the citing TeX file.
export function graphIndex({version, revision, groups, positions, links, count, edges}) {
  if (version !== 1 || !/^[a-f0-9]{40}$/.test(revision) || !Number.isSafeInteger(count) ||
      count < 1 || positions.length !== count * 2 || links.length !== edges * 6) {
    throw new Error('Invalid graph dimensions');
  }
  const nodes = [], byTag = new Map();
  for (const [chapter, title, rows] of groups) {
    if (!/^[a-z-]+$/.test(chapter) || typeof title !== 'string') throw new Error('Invalid chapter');
    for (const [tag,kind,name,,sectionName,,,section,line] of rows) {
      const id = nodes.length;
      const x = positions[id * 2], y = positions[id * 2 + 1];
      if (!/^[A-Z0-9]{4}$/.test(tag) || byTag.has(tag) || typeof name !== 'string' ||
          !Number.isSafeInteger(line) || line <= 0 || ![x,y].every(n => Number.isInteger(n) && Math.abs(n) <= 5000)) {
        throw new Error('Invalid graph node');
      }
      const node = {id, tag, kind, name, chapter, title, section, sectionName, line, x, y, out:[], in:[]};
      nodes.push(node);
      byTag.set(tag,node);
    }
  }
  if (nodes.length !== count) throw new Error('Incomplete graph');
  const all = [], pairs = new Set();
  for (let i = 0; i < links.length; i += 6) {
    const from = nodes[links[i]], to = nodes[links[i+1]], bits = links[i+2];
    const lines = links.slice(i+3,i+6);
    if (!from || !to || from === to || !Number.isInteger(bits) || bits < 1 || bits > 7 ||
        lines.some((n,k) => !Number.isSafeInteger(n) || n < 0 || Boolean(n) !== Boolean(bits & (1 << k)))) {
      throw new Error('Invalid graph edge');
    }
    const pair = from.id * count + to.id;
    if (pairs.has(pair)) throw new Error('Duplicate graph edge');
    pairs.add(pair);
    const edge = {from,to,bits,lines};
    from.out.push(edge);
    to.in.push(edge);
    all.push(edge);
  }
  return {byTag,nodes,all,revision};
}

export function neighbourhood(root, {depth = 2, direction = 'both', mask = 7} = {}) {
  // BFS gives shortest hop distances even for reciprocal links. One-way
  // views show only traversable edges. Both ways includes the induced graph.
  const order = [root], distance = new Map([[root,0]]), parent = new Map();
  for (let i = 0; i < order.length; i++) {
    const node = order[i], step = distance.get(node) + 1;
    if (step > depth) break;
    function visit(other,bits) {
      if (!(mask & bits) || distance.has(other)) return;
      distance.set(other,step);
      parent.set(other,node);
      order.push(other);
    }
    if (direction !== 'in') for (const edge of node.out) visit(edge.to,edge.bits);
    if (direction !== 'out') for (const edge of node.in) visit(edge.from,edge.bits);
  }
  const edges = [];
  for (const node of order) {
    for (const edge of node.out) {
      if (!(edge.bits & mask) || !distance.has(edge.to)) continue;
      if (direction === 'out' && distance.get(node) === depth) continue;
      if (direction === 'in' && distance.get(edge.to) === depth) continue;
      edges.push(edge);
    }
  }
  return {nodes:order,edges,distance,parent};
}

export function directLinks(root, direction, mask) {
  return {
    out:direction === 'in' ? [] : root.out.filter(edge => edge.bits & mask),
    in:direction === 'out' ? [] : root.in.filter(edge => edge.bits & mask),
  };
}

export function nearby(nodes, root) {
  // Reading order is useful for an isolate but never creates a graph edge.
  if (!root.section) return [];
  return nodes.slice(Math.max(0,root.id-5),root.id+6)
    .filter(n => n !== root && n.chapter === root.chapter && n.section === root.section)
    .sort((a,b) => Math.abs(a.id-root.id) - Math.abs(b.id-root.id)).slice(0,5);
}

export function sourceUrl(revision,node,line = node.line) {
  return 'https://github.com/stacks/stacks-project/blob/' + revision + '/' +
    (node.chapter === 'book' ? 'chapters' : node.chapter) + '.tex#L' + line;
}
