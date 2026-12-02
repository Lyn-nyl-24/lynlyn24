export const stemWindow = 20;
export const filtrationWindow = 12;
export const cellKey = (n, s) => n + ',' + s;
export const cellIndex = data => new Map(data.cells.map(cell => [cellKey(cell[0], cell[1]), cell]));
export function differentialPage(level) {
  if (level === 9000) return null;
  return level < 5000 ? level : 10000 - level;
}

export function chartValue(cell, page) {
  if (!cell) return 0;
  if (page >= 4) return cell[5]?.[page - 4] ?? null;
  if (page === 3) return cell[4]?.[2] ?? null;
  return cell[2].length;
}

export function pageChange(cell,page) {
  const before=chartValue(cell,page), after=chartValue(cell,page+1);
  return {after,loss:before===null||after===null?null:before-after};
}

export function chartSvg(index, {left, bottom, stem, s, page, r, compare=false}, maxT = 261) {
  const width = 800, height = 350;
  const x = n => 47 + (n - left) * 36.7;
  const y = f => 310 - (f - bottom) * 23.5;
  const right = left + stemWindow, top = bottom + filtrationWindow;
  const inView = (n, f) => n >= left && n <= right && f >= bottom && f <= top;
  const grid = [], arrows = [], dots = [];
  for (let n = left; n <= right; n++) {
    grid.push('<path class="grid" d="M' + x(n) + ' ' + y(bottom) + 'V' + y(top) + '"/>');
    if (n % 2 === 0 || n === left) grid.push('<text x="' + x(n) + '" y="331" text-anchor="middle">' + n + '</text>');
  }
  for (let f = bottom; f <= top; f++) {
    grid.push('<path class="grid" d="M' + x(left) + ' ' + y(f) + 'H' + x(right) + '"/>');
    if (f % 2 === 0 || f === bottom) grid.push('<text x="30" y="' + (y(f) + 4) + '" text-anchor="end">' + f + '</text>');
  }
  for (let n = left; n <= right; n++) for (let f = bottom; f <= top; f++) {
    if (n + f > maxT) {
      grid.push('<rect x="' + (x(n)-17) + '" y="' + (y(f)-11) + '" width="34" height="22" fill="url(#ad-outside)"/>');
      continue;
    }
    const cell = index.get(cellKey(n, f));
    if (!cell) continue;
    const dim = chartValue(cell, page);
    if (dim === 0) continue;
    const hasArrow = cell[3].some(([,level,other]) => level === 10000 - r && other?.length);
    if (hasArrow && inView(n - 1, f + r)) {
      const dx = x(n - 1) - x(n), dy = y(f + r) - y(f);
      const scale = Math.hypot(dx, dy);
      const end = [x(n - 1) - 8 * dx / scale, y(f + r) - 8 * dy / scale];
      arrows.push('<path class="ad-arrow" marker-end="url(#ad-arrowhead)" d="M' + x(n) + ' ' + y(f) + 'L' + end.join(' ') + '"/>');
    }
    const selected = n === stem && f === s;
    const change=compare?pageChange(cell,page):null;
    const aria = 'stem ' + n + ', filtration ' + f + ', ' + (dim === null ? 'undetermined' : 'dimension ' + dim)+
      (change?', next page '+(change.after??'undetermined'):'');
    const comparison=!change||change.loss===0?'':change.loss===null?
      '<circle class="ad-change-pending" r="12"/>':'<rect class="ad-change-loss" x="-11" y="-10" width="22" height="20" rx="4"/>';
    const mark = dim === null ? '<text class="unknown" y="4">?</text>'
      : dim === 1 ? '<circle class="single" r="3.8"/>'
      : '<circle class="multiple" r="8.4"/><text class="dim-label" y="3.8">' + dim + '</text>';
    dots.push('<g class="ad-cell' + (selected ? ' selected' : '') + '" transform="translate(' + x(n) + ' ' + y(f) + ')" data-n="' + n + '" data-s="' + f + '" role="button" tabindex="' + (selected ? '0' : '-1') + '" aria-label="' + aria + '"><title>' + aria + '</title><rect x="-14" y="-11" width="28" height="22" fill="transparent"/>' + comparison + (selected ? '<circle class="ring" r="9"/>' : '') + mark + '</g>');
  }
  return '<svg class="ad-svg" viewBox="0 0 ' + width + ' ' + height + '" role="group" aria-label="Adams chart with stem on the horizontal axis and filtration on the vertical axis"><defs><pattern id="ad-outside" patternUnits="userSpaceOnUse" width="7" height="7"><path class="grid" d="M0 7L7 0"/></pattern><marker id="ad-arrowhead" markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto"><path d="M0 0 L5 2.5 L0 5z"/></marker></defs>' + grid.join('') + arrows.join('') + dots.join('') + '</svg>';
}
