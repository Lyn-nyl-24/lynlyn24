import { createHash } from 'node:crypto';
import { parseDocument } from 'htmlparser2';
import katex from 'katex';
import { escape } from './html.mjs';
import { normalizeMathVariants, restoreKernelOperatorSpacing } from './mathml.mjs';
import { renderStacksFormulas } from './stacks-formulas.mjs';

const allowed = new Set('article p a div span ol ul li sup sub strong em b i br table thead tbody tr td th'.split(' '));
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const origin = 'https://stacks.math.columbia.edu';
export function passageRenderer() {
  const formulas = new Map();

  function math(source, displayMode) {
    // Gerby supplies equation numbers as adjacent links. Labels are TeX metadata.
    const tex = source.replace(/\\label\s*\{[\w:.-]+\}/gu, '');
    let html;
    try {
      html = katex.renderToString(tex, { output: 'mathml', displayMode, trust: false, strict: 'ignore', throwOnError: true });
    } catch (error) {
      if (!(error instanceof katex.ParseError)) throw error;
      const key = digest((displayMode ? 'display:' : 'inline:') + tex);
      if (formulas.has(key) && formulas.get(key).tex !== tex) throw new Error('Formula hash collision');
      formulas.set(key, {tex, display: displayMode});
      return '<!--formula-' + key + '-->';
    }
    return (displayMode ? '<div class="display-math">' : '') + normalizeMathVariants(restoreKernelOperatorSpacing(html))
      + (displayMode ? '</div>' : '');
  }

  function renderText(text) {
    if (!/[$\\]/u.test(text)) return escape(text);
    let cursor = 0, html = '';
    const delimiters = /\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|(?<!\\)\$((?:\\.|[^$\\])*)\$|(\\begin\{(equation\*?|align\*?|eqnarray\*?|gather\*?)\}[\s\S]*?\\end\{\5\})/gu;
    const plain = value => {
      if (/(?<!\\)\$|\\(?:begin|end)\{|\\[[\]()]/u.test(value)) throw new Error('Unpaired math delimiter');
      return escape(value.replace(/\\\$/gu, '$'));
    };
    for (const match of text.matchAll(delimiters)) {
      html += plain(text.slice(cursor, match.index));
      html += math(match[1] ?? match[2] ?? match[3] ?? match[4], match[1] !== undefined || Boolean(match[4]));
      cursor = match.index + match[0].length;
    }
    return html + plain(text.slice(cursor));
  }

  function render(node, tag) {
    if (node.type === 'text') return renderText(node.data);
    if (node.type === 'comment') return '';
    if (node.type !== 'tag' || !allowed.has(node.name)) throw new Error('Unsupported element ' + node.name);
    const { name, attribs } = node;
    let attributes = '';
    if (attribs.href) {
      const href = new URL(attribs.href, origin + '/tag/' + tag);
      if (!['https:', 'http:', 'mailto:'].includes(href.protocol)) throw new Error('Unsupported link scheme');
      attributes += ' href="' + escape(href.href) + '"';
    }
    if (attribs.class && /^[a-z -]+$/u.test(attribs.class)) attributes += ' class="' + attribs.class + '"';
    if (attribs['data-marker']) attributes += ' data-marker="' + escape(attribs['data-marker']) + '"';
    if (name === 'br') return '<br>';
    return '<' + name + attributes + '>' + node.children.map(child => render(child, tag)).join('') + '</' + name + '>';
  }

  function statement(source, tag) {
    const doc = parseDocument(source);
    const articles = doc.children.filter(node => node.type !== 'text' || node.data.trim());
    if (!articles.length || articles[0].name !== 'article' || articles[0].attribs.id !== tag ||
        articles.slice(1).some(node => node.name !== 'article' || node.attribs.class !== 'env-proof')) {
      throw new Error('Invalid full Stacks entry ' + tag);
    }
    return doc.children.map(node => render(node, tag)).join('').trim();
  }

  function finish() {
    const images = renderStacksFormulas(formulas);
    return record => {
      let occurrence = 0;
      return record.html.replace(/<!--formula-([a-f0-9]{16})-->/gu, (_, key) => {
        const {tex, display} = formulas.get(key);
        const svg = images.get(key);
        if (!svg) throw new Error('Missing typeset formula in ' + record.tag);
        const prefix = 'st-' + record.tag + '-' + (++occurrence) + '-';
        const image = svg.replace(/(\bid=['"]|(?:xlink:)?href=['"]#|url\(#)/gu, '$1' + prefix)
          .replace(/<svg\b/u, '<svg role="img" aria-label="' + escape(tex) + '"')
          .replace(/(width|height)='([0-9.]+)pt'/gu, (_, attr, size) => attr + '="' + (Number(size)/10).toFixed(3) + 'em"');
        return display ? '<div class="display-math stacks-diagram">' + image + '</div>' : image;
      });
    };
  }
  return {statement, finish};
}
