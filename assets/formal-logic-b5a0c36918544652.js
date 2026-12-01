import { extractBiconditional } from './formal-biconditional-f6b09d1996005cc1.js';

// All positions are UTF-16 offsets in the unmodified source statement.
function body(tex, kind) {
  const opening = new RegExp('^\\s*\\\\begin\\{' + kind + '\\}(?:\\[[^\\]\\n]*\\])?\\s*(?:\\\\label\\{[^{}]*\\}\\s*)?').exec(tex);
  const closing = new RegExp('\\\\end\\{' + kind + '\\}\\s*$').exec(tex);
  return [opening?.[0].length ?? 0, closing?.index ?? tex.length];
}

function proseMask(tex) {
  return tex.replace(/\\[%{}$]|%[^\n]*|\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\\])*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\(?:label|ref|cite)(?:\[[^\]]*\])?\{[^}]*\}/g,
    token => (token.startsWith('%') ? ' ' : 'x').repeat(token.length));
}

function groupEnd(tex, start) {
  let level = 1;
  for (let pos = start; pos < tex.length; pos++) {
    if (tex[pos] === '\\') pos++;
    else if (tex[pos] === '%') {
      const next = tex.indexOf('\n',pos);
      if (next === -1) break;
      pos = next;
    } else if (tex[pos] === '{') level++;
    else if (tex[pos] === '}' && --level === 0) return pos;
  }
  return -1;
}

function definitionTerms(tex) {
  const terms = [];
  const starts = /\{\\(?:it|em)\s+|\\(?:textit|emph)\s*\{/g;
  // Preserve repeated terms as separately addressable textual occurrences.
  const visible = tex.replace(/\\%|%[^\n]*/g, s => s === '\\%' ? s : ' '.repeat(s.length));
  for (const found of visible.matchAll(starts)) {
    const from = found.index + found[0].length;
    const to = groupEnd(visible,from);
    if (to < from || terms.some(term => term.from <= from && to <= term.to)) continue;
    const name = visible.slice(from,to).replace(/\s+/g,' ').trim();
    if (!name) continue;
    const lead = visible.slice(Math.max(0,found.index-100),found.index).replace(/\s+/g,' ').trim();
    const named = /\b(?:called|termed|said to be|referred to as|we say|we call|we define|is an?|is the|are)\s*(?:(?:an?|the|to be)\s*)?$/i.test(lead);
    terms.push({name,from,to,role:named ? 'introduced-name' : 'marked-term'});
  }
  return terms;
}

function explicitConditional(tex,kind) {
  const [start,end] = body(tex,kind);
  const mask = proseMask(tex.slice(start,end));
  // Only split at a unique explicit transition in the outer prose. Keep
  // nested lists and multiple candidate conclusions in their full context.
  const starts = [...mask.matchAll(/\.\s+(Then)\s+|,\s+(then)\s+/g)];
  if (starts.length !== 1) return null;
  const match = starts[0];
  const split = match.index + match[0].indexOf(match[1] ?? match[2]);
  const left = mask.slice(0,split).trim();
  if (!/^(?:Let|Suppose|Assume|If|Given|Fix|Consider|In (?:the |Situation)|With (?:the |notation)|As in)\b/.test(left) ||
      /\\(?:begin|end)\{|\\item\b/.test(left)) return null;
  if (match[2] && (left.match(/\bif\b/gi)?.length !== 1 || !/(?:^|\.\s+)If\b/.test(left))) return null;
  return {scope:[start,start+split],conclusion:[start+split,end]};
}

function namedCriterion(tex,terms) {
  if (terms.length !== 1 || terms[0].role !== 'introduced-name') return null;
  const [start,end] = body(tex,'definition');
  const term = terms[0];
  if (term.from < start || term.to >= end) return null;
  const preceding = proseMask(tex.slice(start,term.from));
  if (/\b(?:not|never)\s+(?:called|termed)|\\(?:item|begin|end)\b/.test(preceding)) return null;
  const after = tex.slice(term.to+1,end);
  const marker = /^\s+(if and only if|if)\s+/i.exec(after);
  if (!marker) return null;
  const from = term.to + 1 + marker[0].length;
  const rest = proseMask(tex.slice(from,end)).trim();
  // Later sentences can qualify the proposed definition. Complex or
  // multi-sentence definitions retain their full, unprojected wording.
  if (!rest.endsWith('.') || /\.\s|\\(?:item|begin|end)\b/.test(rest)) return null;
  return {term:1,test:[from,end],direction:marker[1].toLowerCase() === 'if' ? 'sufficient' : 'equivalence'};
}

export function analyzeStatement(tex,kind,tag) {
  if (!['definition','lemma','proposition','theorem'].includes(kind) || typeof tex !== 'string')
    throw new TypeError('Expected a registered mathematical statement');
  const terms = kind === 'definition' ? definitionTerms(tex) : [];
  // 03X8 says "finite presentation", whereas its cited fppf definition
  // 021M requires local finite presentation. Preserve the original wording
  // and use the curated five-way comparison for its mathematical criteria.
  return {format:1,terms,biconditional:extractBiconditional(tex,kind),
    definitionCriterion:kind === 'definition' && tag !== '03X8' ? namedCriterion(tex,terms) : null,
    conditional:kind === 'definition' ? null : explicitConditional(tex,kind)};
}
