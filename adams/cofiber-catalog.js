// Lin–Wang–Xu v126.3.cw49, Tables 1 and 11. The attaching map has
// degree k and its cofiber has cells in dimensions 0 and k + 1.
const spectra = [
  ['C2', 'Mod-2 Moore spectrum', '2', 0, 198, {n:17, s:4, r:2}],
  ['Ceta', 'Cofiber of η', '\\eta', 1, 169, {n:15, s:2, r:3}],
  ['Cnu', 'Cofiber of ν', '\\nu', 3, 176, {n:24, s:6, r:3}],
  ['Csigma', 'Cofiber of σ', '\\sigma', 7, 180, {n:15, s:3, r:2}],
];

export const cofiberCatalog = Object.fromEntries(spectra.map(
  ([id, label, attachingMap, sourceDegree, d2MaxT, example]) => [id, {
    id, label, tex:'C('+attachingMap+')', attachingMap, sourceDegree,
    topCell:sourceDegree + 1, d2MaxT, example,
  }]
));

export async function loadCofiber(id) {
  if (!Object.hasOwn(cofiberCatalog, id)) throw new RangeError('Unknown cofiber spectrum');
  return (await import('./cofibers/'+id+'.js')).default;
}
