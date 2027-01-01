// A reader for the conventions in stacks/stacks-project/documentation/rules.
// TeX is data. Only the explicit structures below become DOM elements.
const macros = {
  '\\Sch':'\\mathit{Sch}', '\\QCoh':'\\mathit{QCoh}', '\\mathsection':'\\S',
  '\\Sh':'\\mathop{\\mathit{Sh}}\\nolimits', '\\NL':'\\mathop{N\\!L}\\nolimits',
  '\\SheafHom':'\\mathop{\\mathcal{H}\\!\\mathit{om}}\\nolimits',
  '\\SheafExt':'\\mathop{\\mathcal{E}\\!\\mathit{xt}}\\nolimits',
  '\\proetale':'{pro\\text{-}\\acute{e}tale}', '\\etale':'{\\acute{e}tale}',
  '\\Quotfunctor':'\\mathrm{Quot}', '\\Hilbfunctor':'\\mathrm{Hilb}', '\\Picardfunctor':'\\mathrm{Pic}',
};
for (const name of ['lim','colim','Hom','Ext','Mor','Ob','CH','Pic'])
  macros['\\'+name] = '\\mathop{\\mathrm{'+name+'}}\\nolimits';
for (const name of ['Spec','Ker','Im','Coker','Coim']) macros['\\'+name] = '\\mathop{\\mathrm{'+name+'}}';
for (const [name,first,rest] of [
  ['QCohstack','QC','oh'], ['Cohstack','C','oh'], ['Spacesstack','S','paces'],
  ['Curvesstack','C','urves'], ['Polarizedstack','P','olarized'], ['Complexesstack','C','omplexes'],
  ['Picardstack','P','ic'], ['Deformationcategory','D','ef'],
]) macros['\\'+name] = '\\mathcal{'+first+'}\\!\\mathit{'+rest+'}';

const formal = new Set(['lemma','definition','theorem','proposition','example','exercise','situation','remark','remarks','proof']);
const notes = new Set(['reference','slogan','history']);
const lists = new Set(['enumerate','itemize','description']);
const styles = new Map([['it','em'],['em','em'],['emph','em'],['textit','em'],['bf','strong'],
  ['textbf','strong'],['texttt','code'],['footnote','small'],['section','h3'],['subsection','h4'],['subsubsection','h5']]);
const accents = {"'":'\u0301','"':'\u0308','v':'\u030c','\x60':'\u0300','^':'\u0302','~':'\u0303'};
const roman = ['', 'i','ii','iii','iv','v','vi','vii','viii','ix','x'];
const typography = text => text.replace(/\\romannumeral(\d+)/gu,(raw,n) => roman[n] || raw)
  .replace(/---/gu,'—').replace(/--/gu,'–').replace(/\x60\x60/gu,'“').replace(/''/gu,'”').replace(/~/gu,'\u00a0');

function node(name, cls, text) {
  const el = document.createElement(name);
  if (cls) el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

// MathML Core browsers ignore the legacy script/fraktur etc. attributes.
// Keep these distinctions visible in e.g. A, \mathcal{A}, \mathfrak{A}.
const variants = new Map([
  ['script',[0x1d49c,0x1d4b6,0,{B:'ℬ',E:'ℰ',F:'ℱ',H:'ℋ',I:'ℐ',L:'ℒ',M:'ℳ',R:'ℛ',e:'ℯ',g:'ℊ',o:'ℴ'}]],
  ['fraktur',[0x1d504,0x1d51e,0,{C:'ℭ',H:'ℌ',I:'ℑ',R:'ℜ',Z:'ℨ'}]],
  ['double-struck',[0x1d538,0x1d552,0x1d7d8,{C:'ℂ',H:'ℍ',N:'ℕ',P:'ℙ',Q:'ℚ',R:'ℝ',Z:'ℤ'}]],
  ['bold',[0x1d400,0x1d41a,0x1d7ce]], ['italic',[0x1d434,0x1d44e,0,{h:'ℎ'}]],
  ['sans-serif',[0x1d5a0,0x1d5ba,0x1d7e2]], ['monospace',[0x1d670,0x1d68a,0x1d7f6]],
]);
function styleMath(root) {
  for (const token of root.querySelectorAll('mi[mathvariant],mn[mathvariant]')) {
    const variant = token.getAttribute('mathvariant');
    const bases = variants.get(variant);
    if (!bases) continue;
    const [upper,lower,digit,exceptions] = bases;
    const text = token.textContent;
    const styled = text.replace(/[A-Za-z0-9]/gu, c => {
      if (exceptions?.[c]) return exceptions[c];
      const i = c.charCodeAt(0);
      return i >= 97 ? String.fromCodePoint(lower+i-97) : i >= 65 ? String.fromCodePoint(upper+i-65) :
        digit ? String.fromCodePoint(digit+i-48) : c;
    });
    if (text === styled) continue;
    token.textContent = styled;
    token.setAttribute('mathvariant','normal');
    if (variant === 'script' && /[A-Z]/u.test(text)) token.classList.add('math-euler-script');
  }
}

// Braces inside formatted terms can enclose further formatting or math.
function closingBrace(source, start) {
  let depth = 1;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === '{') depth++;
    else if (source[i] === '}' && !--depth) return i;
  }
  return -1;
}

// Disjoint branches inside dollar delimiters avoid ambiguous backtracking
// when math is incomplete. Tokens without a known interpretation stay visible.
const pattern = [
  /\$\$(?:\\[\s\S]|[^$\\]|\$(?!\$))*\$\$|\$(?:\\[\s\S]|[^$\\])+\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/u,
  /\\begin\{(?<env>equation\*?|align\*?|gather\*?|eqnarray\*?)\}[\s\S]*?\\end\{\k<env>\}/u,
  /\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\}/u,
  /\\(?<direction>begin|end)\{(?<kind>[a-z]+)\}/u,
  /\\(?<ref>label|ref|eqref|autoref|pageref)\s*\{(?<label>[^{}]+)\}/u,
  /\\hyperref\[(?<hyper>[^\]]+)\]\{/u,
  /\\item\b(?:\[(?<marker>(?:[^{}\]]|\{[^{}]*\})*)\])?/u,
  /\\setcounter\{enum[iv]+\}\{(?<start>\d+)\}/u,
  /\\cite(?:\[(?<locator>[^\]]*)\])?\{(?<work>[^{}]+)\}/u,
  /\\(?<accent>['"\x60^~]|v\b)\s*(?:\{(?<a>[A-Za-z])\}|(?<b>[A-Za-z]))/u,
  /\{\\(?<legacy>[a-z]+)\s+|\\(?<command>[a-z]+)\{/u,
  /\\romannumeral\d+|\\(?:[a-zA-Z]+|[\s\S])|\n[ \t]*\n+/u,
].map(regex => regex.source).join('|');

// Compare math tokens, not stripped strings: "\alpha x" and "\alphax"
// are different commands. Keep explicit control spaces, textual content
// and Xy arrow specifications intact. Never expand or infer old macros.
function diagramKey(raw, display) {
  let tex = raw.trim();
  for (const [open,close,block] of [['$$','$$',true],['\\[','\\]',true],['$','$',false],['\\(','\\)',false]]) {
    if (!tex.startsWith(open)) continue;
    if (display !== block || !tex.endsWith(close)) return;
    tex = tex.slice(open.length,-close.length);
    break;
  }
  if (!/\\xymatrix\b/u.test(tex) || /\\(?:ref|eqref|cite|verb|def|catcode)\b|%/u.test(tex)) return;
  const tokens = [display];
  const lexer = /\\[A-Za-z]+|\\[\s\S]|[^ \n\r\t]/gu;
  let token;
  while ((token = lexer.exec(tex))) {
    const value = token[0];
    tokens.push(value);
    if (/^\\(?:text[a-z]*|mbox|hbox|fbox|operatorname)$/u.test(value) || value === '@' && tex[lexer.lastIndex] === '{') {
      const start = lexer.lastIndex;
      if (tex[start] !== '{') return;
      const end = closingBrace(tex,start+1);
      if (end < 0) return;
      tokens.push(tex.slice(start,end+1));
      lexer.lastIndex = end+1;
    }
  }
  return JSON.stringify(tokens);
}

// The archive is validated at build time. Import only its static dvisvgm
// subset, assigning new IDs to *each* use of an image, even within one entry.
let diagramSequence = 0;
const svgElements = new Set(['svg','defs','g','path','rect','use']);
const svgAttrs = new Set(['id','xmlns','xmlns:xlink','role','aria-label','version','width','height','viewBox','x','y','d']);
function copyDiagram(source, prefix) {
  const svg = source.cloneNode(true);
  const ids = new Map(), links = [];
  for (const el of [svg,...svg.querySelectorAll('*')]) {
    if (el.namespaceURI !== 'http://www.w3.org/2000/svg' || !svgElements.has(el.localName)) return;
    for (const attr of el.attributes) {
      if (attr.name === 'id') {
        if (!attr.value || ids.has(attr.value)) return;
        const id = prefix+ids.size;
        if (document.getElementById(id)) return;
        ids.set(attr.value,id);
        attr.value = id;
      } else if (el.localName === 'use' && (attr.name === 'xlink:href' || attr.name === 'href')) links.push(attr);
      else if (!svgAttrs.has(attr.name)) return;
    }
  }
  for (const attr of links) {
    const id = ids.get(attr.value.slice(1));
    if (!id || !attr.value.startsWith('#')) return;
    attr.value = '#'+id;
  }
  return svg;
}

// Only pass the checked-in archive entry for this same tag. A changed,
// ambiguous or unsupported expression keeps its literal source.
export async function restoreDiagrams(root, archivedHtml) {
  const literals = root.querySelectorAll('code.stacks-tex-literal[data-xy]');
  if (!literals.length || !archivedHtml) return 0;
  const archive = new DOMParser().parseFromString(archivedHtml,'text/html');
  const candidates = new Map();
  for (const svg of archive.querySelectorAll('svg[aria-label]')) {
    const key = diagramKey(svg.getAttribute('aria-label'),Boolean(svg.closest('.display-math')));
    if (!key) continue;
    const image = copyDiagram(svg,'xy-template-');
    if (!image) continue;
    if (candidates.has(key) && !candidates.get(key)?.isEqualNode(image)) candidates.set(key,null);
    else candidates.set(key,image);
  }
  let restored = 0;
  for (const literal of literals) {
    const key = diagramKey(literal.textContent,literal.dataset.xy === 'display');
    const source = candidates.get(key);
    if (!source) continue;
    const image = copyDiagram(source,'stacks-xy-'+(++diagramSequence)+'-');
    if (!image) continue;
    literal.parentElement.classList.add('stacks-diagram');
    literal.replaceWith(image);
    restored++;
  }
  return restored;
}

export function renderTex(source, {math, resolve}) {
  const out = document.createDocumentFragment();
  const literal = text => node('code','stacks-tex-literal',text);
  function reference(label) {
    const tag = resolve(label.trim());
    if (typeof tag !== 'string' || !/^[0-9A-Z]{4}$/u.test(tag)) return;
    const link = node('a','stacks-tex-ref',tag);
    link.href = 'https://stacks.math.columbia.edu/tag/' + tag;
    link.title = label;
    return link;
  }

  function formula(raw, environment, inline) {
    const displayMode = Boolean(environment || raw.startsWith('$$') || raw.startsWith('\\['));
    const container = node(displayMode && !inline ? 'div' : 'span', displayMode ? 'display-math' : '');
    const output = node('span');
    const delimiter = displayMode || raw.startsWith('\\(') ? 2 : 1;
    const links = new Map();
    let tex = environment ? raw.slice(environment.length+8,-environment.length-6) : raw.slice(delimiter,-delimiter);
    // The text accent is valid inside \text{...}, but the same notation
    // also occurs directly in site subscripts, which need the math macro.
    tex = tex.replace(/\\linebreak\[0\]/gu,' ').replace(/(_\{[A-Za-z]+,\s*)\\'etale\}/gu,'$1\\etale}');
    tex = tex.replace(/\\(label|ref|eqref)\s*\{([^{}]+)\}/gu,(token,cmd,label) => {
      const link = reference(label);
      if (!link) return token;
      links.set(label,link);
      return cmd === 'label' ? '' : cmd === 'eqref' ? '('+link.textContent+')' : link.textContent;
    });
    if (environment?.startsWith('align')) tex = '\\begin{aligned}'+tex+'\\end{aligned}';
    if (environment?.startsWith('gather')) tex = '\\begin{gathered}'+tex+'\\end{gathered}';
    if (environment?.startsWith('eqnarray')) tex = '\\begin{array}{rcl}'+tex+'\\end{array}';
    try {
      if (!math || /\\(?:xymatrix|href|url|includegraphics|html\w+|def|gdef|newcommand)\b/u.test(tex)) throw Error();
      math.render(tex, output, {displayMode, output:'mathml', trust:false, strict:'error',
        throwOnError:true, maxExpand:1000, maxSize:20, macros:{...macros}});
      styleMath(output);
      container.append(...output.childNodes);
    } catch {
      const fallback = literal(raw);
      if (/\\xymatrix\b/u.test(raw)) fallback.dataset.xy = displayMode ? 'display' : 'inline';
      container.append(fallback);
    }
    for (const link of links.values()) container.append(' (',link,')');
    return container;
  }

  function parse(text, root, level = 0) {
    if (level > 20) { root.append(literal(text)); return; }
    const inline = level > 0;
    const stack = [{element:root}];
    const current = () => stack.at(-1);
    const parent = () => current().item ?? current().element;
    let paragraph;
    function append(...content) {
      if (inline) { parent().append(...content); return; }
      if (!paragraph) {
        if (content.every(x => typeof x === 'string' && !x.trim())) return;
        paragraph = node('p');
        parent().append(paragraph);
      }
      paragraph.append(...content);
    }
    function block(el) {
      paragraph = undefined;
      parent().append(el);
    }
    function formatted(tag, value, cls) {
      const el = node(tag,cls);
      parse(value,el,level+1);
      return el;
    }
    const tokens = new RegExp(pattern,'gu');
    let position = 0, hit;
    while ((hit = tokens.exec(text))) {
      if (hit.index > position) append(typography(text.slice(position,hit.index)));
      const raw = hit[0];
      const {env,direction,kind,ref,label,hyper,marker,start,locator,work,legacy,command,accent,a,b} = hit.groups;
      position = tokens.lastIndex;
      if (raw.startsWith('$') || raw.startsWith('\\[') || raw.startsWith('\\(') || env) {
        const el = formula(raw,env,inline);
        if (!inline && el.className === 'display-math') block(el);
        else append(el);
      } else if (raw.startsWith('\\begin{verbatim}')) {
        block(node('pre','stacks-tex-literal',raw.slice(16,-14)));
      } else if (direction === 'begin') {
        if (inline || !(formal.has(kind) || notes.has(kind) || lists.has(kind) || kind === 'quote')) {
          append(literal(raw));
          continue;
        }
        const tag = lists.has(kind) ? (kind === 'enumerate' ? 'ol' : 'ul') :
          kind === 'quote' ? 'blockquote' : notes.has(kind) ? 'aside' : 'article';
        const element = node(tag,'env-'+kind);
        block(element);
        stack.push({kind,element});
        if (formal.has(kind) || notes.has(kind)) {
          const title = text.slice(position).match(/^\[([^\]]*)\]/u);
          const heading = node('strong','environment-identifier');
          const name = kind[0].toUpperCase()+kind.slice(1);
          if (!title || kind !== 'proof') heading.append(name);
          if (title) {
            if (kind !== 'proof') heading.append(' (');
            parse(title[1],heading,level+1);
            if (kind !== 'proof') heading.append(')');
            position = tokens.lastIndex = position+title[0].length;
          }
          if (!/[.?!]$/u.test(heading.textContent)) heading.append('.');
          append(heading,' ');
        }
      } else if (direction === 'end' && kind === current().kind) {
        if (kind === 'proof') append(node('span','qed',' □'));
        stack.pop();
        paragraph = undefined;
      } else if (ref) {
        if (ref !== 'label') {
          const link = reference(label);
          if (link && ref === 'eqref') append('(',link,')');
          else append(link ?? literal(raw));
        }
      } else if (hyper || styles.has(legacy ?? command)) {
        const end = closingBrace(text,position);
        if (end < 0) { append(literal(text.slice(hit.index))); return; }
        const value = text.slice(position,end);
        position = tokens.lastIndex = end+1;
        if (hyper) {
          const link = reference(hyper);
          if (!link) append(literal(text.slice(hit.index,position)));
          else { link.textContent = typography(value); append(link); }
        } else {
          const name = styles.get(legacy ?? command);
          const element = formatted(name,value);
          if (name === 'small') append(' (',element,')');
          else if (name.startsWith('h')) block(element);
          else append(element);
        }
      } else if (/^\\item\b/u.test(raw) && lists.has(current().kind)) {
        const item = node('li');
        if (marker !== undefined) item.dataset.marker = typography(marker.replace(/^\{(.*)\}$/u,'$1'));
        current().element.append(item);
        current().item = item;
        paragraph = undefined;
      } else if (start && current().kind === 'enumerate') {
        current().element.start = Number(start)+1;
      } else if (work) {
        append('[',work);
        if (locator) append(', ',formatted('span',locator));
        append(']');
      } else if (accent) {
        append(((a ?? b)+accents[accent]).normalize('NFC'));
      } else if (raw.startsWith('\n') || /^\\(?:medskip|smallskip|bigskip|par)$/u.test(raw)) {
        if (inline) append(' ');
        else paragraph = undefined;
      } else if (/^\\[%$&#_{} ]$/u.test(raw)) append(raw[1]);
      else if (raw === '\\S') append('§');
      else if (raw === '\\copyright') append('©');
      else if (raw.startsWith('\\romannumeral')) append(typography(raw));
      else if (raw !== '\\noindent' && raw !== '\\phantomsection') append(literal(raw));
    }
    if (position < text.length) append(typography(text.slice(position)));
  }
  // Strip comments before tokenizing without treating escaped percent signs
  // or the contents of verbatim environments as comments.
  parse(source.replace(/\r\n?/gu,'\n').replace(/\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\}|\\[\\%]|%[^\n]*(?:\n|$)/gu,
    match => match.startsWith('%') ? '' : match), out);
  return out;
}
