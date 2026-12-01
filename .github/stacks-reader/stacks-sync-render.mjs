import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { parseDocument, DomUtils } from 'htmlparser2';
import { passageRenderer } from './stacks-passage.mjs';

const [stage, data, license = new URL('../data/stacks-reader-license.txt', import.meta.url)] = process.argv.slice(2);
const catalog = JSON.parse(await readFile(path.join(stage, 'catalog.json')));
const state = JSON.parse(await readFile(path.join(stage, 'state.json')));
const renderer = passageRenderer();
const batch = new Map();
const source = await readFile(path.join(stage, 'input.jsonl'), 'utf8');
for (const line of source.split('\n').filter(Boolean)) {
  const [tag, kind, number, trail, raw, checked] = JSON.parse(line);
  const article = DomUtils.findOne(node => node.name === 'article', parseDocument(raw).children);
  const identifier = article && DomUtils.findOne(node => node.attribs.class === 'environment-identifier', article.children);
  const ref = identifier && DomUtils.findOne(node => node.attribs['data-tag'] === tag, identifier.children);
  if (!/^[0-9A-Z]{4}$/u.test(tag) || batch.has(tag) || !article || article.attribs.id !== tag ||
      article.attribs.class !== 'env-' + kind || !ref || DomUtils.textContent(ref).trim() !== number ||
      checked !== state[tag]?.[1]) throw new Error('Official structure and full response disagree for ' + tag);
  batch.set(tag, { tag, kind, number, trail, checked, html: renderer.statement(raw, tag) });
}
const finish = renderer.finish();
for (const entry of batch.values()) {
  entry.html = finish(entry);
  const folder = path.join(data, 'entries', entry.tag.slice(0, 2));
  await mkdir(folder, { recursive: true });
  const packed = gzipSync(JSON.stringify(entry), {level: 9});
  await writeFile(path.join(folder, entry.tag + '.gz'), packed);
}
// Audit every advertised row, including previous batches, before advancing the pointer.
const ready = (catalog.ready + (catalog.historical ?? '')).match(/.{4}/gu) ?? [];
if ([...ready].sort().join('') !== Object.keys(state).sort().join('')) throw new Error('Inconsistent checked set');
const hashes = [];
for (const tag of ready) {
  if (!/^[0-9A-Z]{4}$/u.test(tag)) throw new Error('Invalid entry path');
  const bytes = await readFile(path.join(data, 'entries', tag.slice(0,2), tag + '.gz'));
  const raw = gunzipSync(bytes);
  const entry = JSON.parse(raw);
  if (entry.tag !== tag || state[tag][1] !== entry.checked || !entry.html || /<!--formula-|katex-error/u.test(entry.html)) {
    throw new Error('Invalid stored entry ' + tag);
  }
  hashes.push(createHash('sha256').update(raw).digest('hex'));
}
catalog.hashes = hashes.join('');
catalog.attribution = 'The Stacks Project Authors. GNU Free Documentation License 1.2 or later.';
await copyFile(license, path.join(data,'LICENSE.txt'));
await writeFile(path.join(data, 'catalog.json'), JSON.stringify(catalog) + '\n');
for (const file of ['state.json','observed.json']) await copyFile(path.join(stage, file), path.join(data, file));
console.log('Verified ' + ready.length + ' published entries, rendered ' + batch.size + '.');
