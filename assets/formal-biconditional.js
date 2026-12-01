// Source ranges are half-open UTF-16 offsets. Keep the setup verbatim and
// require a freestanding final equivalence with two explicit grammatical
// subjects. Unrecognized mathematical prose stays in its enclosing record.
const theoremKinds = new Set(['lemma','proposition','theorem']);
const setupSentence = /^(?:Let|Fix|Set|Put|Write|Assume|Suppose|Given|Consider|Denote|In Situation|With (?:the )?(?:assumptions|notation))\b/u;
const iff = /\bif\s+and\s+only\s+if\b/gu;
const copula = /^(?:(?:the\s+(?:map|morphism|module|ring|scheme|space|complex|functor|group|algebra|extension|module map)\s+))?@+\s+(?:is|are|has|have)\s+\S/iu;
const unresolvedScope = [
  /\b(?:if|iff|then|unless|when|whenever|where|provided|assuming|suppose|except|otherwise|under|with|without|given)\b/iu,
  /\b(?:either|or|and|both|not|never|neither|nor|false|only|each|every|all|any|some|there|exists?|unique|for)\b/iu,
  /\b(?:such|whose|which|that|respectively|moreover|furthermore|additionally|however|indeed|also|conversely|so|likewise)\b/iu,
  /\b(?:subject\s+to|as\s+(?:long|soon)\s+as|in\s+(?:characteristic|(?:this|that)\s+case|the\s+case))\b/iu,
];

function maskMath(source) {
  // Omit statements with displays, comments, or another TeX math delimiter.
  // An escaped dollar cannot start or terminate an inline mathematical atom.
  if (/\$\$|\\[$()[\]]|[%@]/u.test(source)) return null;
  const mask = source.replace(/\$(?:\\[^\r\n]|[^$\\])+\$/gu, atom => '@'.repeat(atom.length));
  if (mask.includes('$')) return null;
  // Ordinary references and the TeX accent in "étale" impose no prose scope.
  // Reject footnotes, quotations, grouping commands and nested environments.
  const prose = mask.replace(/\\ref\{[A-Za-z0-9:._-]+\}/gu, ref => 'r'.repeat(ref.length))
    .replace(/\\'[a-zA-Z]/gu, 'eee');
  return /[\\{}`"'‘’“”]/u.test(prose) ? null : prose;
}

function completeArm(mask,original) {
  if (!copula.test(mask) || unresolvedScope.some(pattern => pattern.test(mask))) return false;
  // Do not split embedded logic or quantification in typeset prose or math.
  return !/[.,;:!?()[\]—–]/u.test(mask) &&
    !/[∀∃¬⇔↔⇒]|\\(?:iff|Leftrightarrow|Longleftrightarrow|Rightarrow|implies|impliedby|forall|exists|nexists|not|neg|lor|vee|land|wedge|text|textrm|textnormal|mbox|hbox)\b|\bif\s+and\s+only\s+if\b/iu.test(original);
}

function trimRange(source,start,end) {
  while (start < end && /\s/u.test(source[start])) start++;
  while (end > start && /\s/u.test(source[end-1])) end--;
  return [start,end];
}

export function extractBiconditional(tex,kind) {
  if (!theoremKinds.has(kind) || typeof tex !== 'string') return null;
  const opening = new RegExp('^\\s*\\\\begin\\{'+kind+'\\}(?:\\[[^\\[\\]\\n]*\\])?\\s*(?:\\\\label\\{[A-Za-z0-9:._-]+\\}\\s*)?','u').exec(tex);
  const closing = new RegExp('\\\\end\\{'+kind+'\\}\\s*$','u').exec(tex);
  if (!opening || !closing || opening[0].length >= closing.index) return null;
  const [start,end] = trimRange(tex,opening[0].length,closing.index);
  const original = tex.slice(start,end), mask = maskMath(original);
  if (!mask?.endsWith('.')) return null;
  const transitions = [...mask.matchAll(/\.\s+Then\s+/gu)], markers = [...mask.matchAll(iff)];
  if (transitions.length !== 1 || markers.length !== 1) return null;
  const transition = transitions[0], marker = markers[0];
  const afterThen = transition.index+transition[0].length;
  if (marker.index <= afterThen || !/\s/u.test(mask[marker.index-1]) ||
      !/\s/u.test(mask[marker.index+marker[0].length])) return null;
  const scope = [start,start+transition.index+1];
  const setup = mask.slice(0,transition.index);
  if (!setup.split(/\.\s+/u).every(sentence => setupSentence.test(sentence)) || /[()[\]]/u.test(setup)) return null;
  const left = trimRange(tex,start+afterThen,start+marker.index);
  const right = trimRange(tex,start+marker.index+marker[0].length,end-1);
  for (const [a,b] of [left,right]) {
    if (!completeArm(mask.slice(a-start,b-start),tex.slice(a,b))) return null;
  }
  return {scope,left,right};
}
