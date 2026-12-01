import { SaxesParser } from 'saxes';
import { createHash } from 'node:crypto';

const svg = 'http://www.w3.org/2000/svg';
const xlink = 'http://www.w3.org/1999/xlink';
const xmlns = 'http://www.w3.org/2000/xmlns/';
const id = /^[A-Za-z_][A-Za-z0-9_.:-]*$/;
const fragment = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/;
const paint = /^(?:none|currentColor|black|white|#[0-9a-f]{3,8})$/i;
const elements = new Set(['svg', 'g', 'defs', 'path', 'use', 'clipPath', 'rect', 'circle', 'line', 'polygon', 'polyline']);
const attributes = new Set([
  'version', 'viewBox', 'width', 'height', 'id', 'd', 'fill', 'fill-rule', 'fill-opacity',
  'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'clip-rule', 'clip-path',
  'transform', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'points', 'opacity',
]);

export function diagramDigest(text) {
  const bytes = typeof text === 'string' ? text.replace(/\r\n/gu, '\n') : text;
  return createHash('sha256').update(bytes).digest('hex');
}

export function verifyStaticSvg(source, { pageViews = false } = {}) {
  if (Buffer.byteLength(source) > 524288) throw new Error('The SVG exceeds the static diagram size limit.');
  const reject = message => { throw new Error('Unsafe or unsupported SVG: ' + message); };
  const parser = new SaxesParser({ xmlns: true });
  const ids = new Set();
  const views = new Map();
  const references = [];
  let root = false;
  let depth = 0;
  parser.on('error', error => reject(error.message));
  parser.on('doctype', () => reject('document type'));
  parser.on('processinginstruction', () => reject('processing instruction'));
  parser.on('cdata', () => reject('CDATA'));
  parser.on('text', text => { if (text.trim()) reject('unexpected text'); });
  parser.on('opentag', element => {
    depth += 1;
    const view = pageViews && depth === 2 && element.local === 'view';
    if (depth > 64 || element.uri !== svg || element.prefix || (!elements.has(element.local) && !view)) reject(element.name);
    if (view && (!element.attributes.id || !element.attributes.viewBox
      || Object.keys(element.attributes).some(name => name !== 'id' && name !== 'viewBox'))) reject('page view');
    if (!root || view) {
      const viewBox = element.attributes.viewBox?.value.trim().split(/\s+/u).map(Number);
      if ((!view && element.local !== 'svg') || viewBox?.length !== 4 || !viewBox.every(Number.isFinite)
        || viewBox[2] <= 0 || viewBox[3] <= 0) reject('missing or invalid viewBox');
      if (view) views.set(element.attributes.id.value, viewBox);
      else root = true;
    } else if (element.local === 'svg') reject('nested SVG');
    for (const attribute of Object.values(element.attributes)) {
      const { local, uri, value } = attribute;
      if (uri === xmlns) {
        if (value !== svg && value !== xlink) reject('namespace');
      } else if (local === 'href' && (uri === xlink || uri === '') && element.local === 'use') {
        if (!fragment.test(value)) reject('nonlocal glyph reference');
        references.push(value.slice(1));
      } else if (uri || !attributes.has(local)) reject(attribute.name);
      else if (local === 'id') {
        if (!id.test(value) || ids.has(value)) reject('invalid or duplicate ID');
        ids.add(value);
      } else if (local === 'fill' || local === 'stroke') {
        if (!paint.test(value)) reject('paint');
      } else if (local === 'clip-path') {
        const match = value.match(/^url\(#([A-Za-z_][A-Za-z0-9_.:-]*)\)$/);
        if (!match) reject('nonlocal clipping reference');
        references.push(match[1]);
      } else if (!/^[0-9A-Za-z.,() +%-]*$/u.test(value) || /url|https/i.test(value)) reject(attribute.name);
    }
  });
  parser.on('closetag', () => { depth -= 1; });
  parser.write(source).close();
  if (!root || references.some(reference => !ids.has(reference))) reject('missing local glyph or clip');
  return views;
}
