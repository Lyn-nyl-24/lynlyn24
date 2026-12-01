import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyStaticSvg } from './svg.mjs';

// Xy-pic diagrams retain their TeX arrow geometry. One preview page is one
// expression, so a failed page cannot shift the association of later images.
export function renderStacksFormulas(formulas) {
  const images = new Map();
  const scratch = mkdtempSync(join(tmpdir(), 'notebook-stacks-tex-'));
  const run = (tool, args) => spawnSync(tool, args, {cwd: scratch, windowsHide: true, timeout: 120000,
    encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, env: {...process.env, openin_any: 'p', openout_any: 'p'}});
  function batch(items) {
    const pages = items.map(({tex: source, display}) => {
      const tex = source.replace(/\s+/gu, ' ').trim();
      const body = /^\\begin\{(?:align|gather|eqnarray|equation)/u.test(tex.trim())
        ? tex : '\\(' + (display ? '\\displaystyle ' : '') + tex + '\\)';
      return '\\begin{preview}\n' + body + '\n\\end{preview}';
    });
    const preamble = '\\documentclass{article}\n\\usepackage{amsmath,amssymb,mathtools}\n\\usepackage[all]{xy}\n' +
      '\\xyoption{2cell}\n\\UseAllTwocells\n\\usepackage[active,tightpage]{preview}\n\\pagestyle{empty}\n\\begin{document}\n';
    writeFileSync(join(scratch,'formulas.tex'), preamble + pages.join('\n') + '\n\\end{document}\n');
    const latex = run('latex', ['-no-shell-escape','-halt-on-error','-interaction=batchmode','formulas.tex']);
    if (latex.error) throw latex.error;
    if (latex.status !== 0) {
      if (items.length === 1) throw new Error('Could not typeset formula: ' + items[0].tex.slice(0, 220));
      const mid = Math.floor(items.length / 2);
      batch(items.slice(0,mid));
      batch(items.slice(mid));
      return;
    }
    const svg = run('dvisvgm', ['--no-fonts','--exact','--bbox=min','--page=1-','--output=page-%p.svg','formulas.dvi']);
    if (svg.error || svg.status !== 0) throw new Error(svg.error?.message ?? svg.stderr.slice(-600));
    // Check the page count before reading any reused temp filenames.
    if (!svg.stderr.includes(items.length + ' of ' + items.length + ' page')) throw new Error('Unexpected DVI page count: ' + svg.stderr.slice(-250));
    for (const [i, item] of items.entries()) {
      const page = String(i + 1).padStart(String(items.length).length, '0');
      const source = readFileSync(join(scratch,'page-' + page + '.svg'),'utf8')
        .replace(/<\?xml[^?]*\?>|<!--[\s\S]*?-->/gu,'').trim();
      verifyStaticSvg(source);
      images.set(item.key, source);
    }
  }
  try {
    const items = Array.from(formulas, ([key, item]) => ({key, ...item}));
    for (let i = 0; i < items.length; i += 64) batch(items.slice(i,i + 64));
  } finally { rmSync(scratch, {recursive: true, force: true}); }
  return images;
}
