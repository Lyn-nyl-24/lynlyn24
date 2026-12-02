import {cofiberCatalog} from './cofiber-catalog.js';
import {maxDegree} from './upstream/resolution.js';
import {tex} from './tex.js';

// The worker certifies all rows through floor(degree / 2) + 5. Include the
// adjacent cochain groups in internal degree t when the engine can reach them.
export const maxResolutionFiltration = Math.floor(maxDegree / 2) + 5;
export function degreeForResolution(n, s) {
  if (![n,s].every(Number.isInteger) || n < 0 || s < 0 || n > maxDegree || s > maxResolutionFiltration) return null;
  return Math.min(maxDegree, Math.max(1, n+1, 2*(s+1-5)));
}

export function resolutionCohomology(run, atlas, n, s) {
  const spec = cofiberCatalog[run.module];
  if (!spec || run.prime !== 2) throw new Error('Expected a mod-two cofiber resolution.');
  const t = n+s;
  const dimensions = [-1, 0, 1].map(offset => {
    const stem = n-offset, filtration = s+offset;
    if (filtration < 0 || stem < 0) return 0;
    const bounds = run.coverage;
    if (stem < bounds.minStem || stem > bounds.maxStem ||
        filtration < bounds.minFiltration || filtration > bounds.maxFiltration) return null;
    const witness = run.cells.find(row => row.stem === stem && row.s === filtration);
    if (!witness) throw new Error('Missing resolution generator count.');
    return witness.dim;
  });
  const dimension = dimensions[1], archiveDimension = atlas.dimension(n,s,2);
  if (dimension === null) throw new RangeError('Selected bidegree is outside the computed resolution.');
  return {
    schema:'adams-minimal-resolution-cohomology/v1', status:'complete', spectrum:spec.id,
    module:run.module, prime:run.prime, algebra:run.algebra, n, s, t, r:2, dimension,
    topCell:spec.topCell, cochainDimensions:dimensions, kernelDimension:dimension,
    incomingRank:0, outgoingRank:0, archiveDimension, agrees:dimension===archiveDimension,
    sourceCommit:run.sourceCommit, deploymentCommit:run.deploymentCommit, coverage:run.coverage,
    source:'https://github.com/SpectralSequences/sseq', archive:'https://doi.org/10.5281/zenodo.14875701',
  };
}

export function resolutionTitle(s, t, spec) {
  return tex('E_2^{'+s+','+t+'}=\\operatorname{Ext}_{\\mathcal A}^{'+s+','+t+'}'+
    '(H^*('+spec.tex+';\\mathbb F_2),\\mathbb F_2)');
}

export function resolutionHtml(result, step) {
  const {s,t,dimension:d,topCell:k} = result;
  if (step === 'cycles') {
    return '<h4>Cycles</h4><p>'+tex('Z^{'+s+','+t+'}=C^{'+s+','+t+'}\\cong\\mathbb F_2^{'+d+'}')+'</p>'+
      '<h4>Boundaries</h4><p>'+tex('B^{'+s+','+t+'}=\\operatorname{im}\\delta^{'+(s-1)+'}=0')+'</p>'+
      '<p>Each degree-'+t+' free generator in resolution degree '+s+' gives a dual cocycle.</p>';
  }
  if (step === 'quotient') {
    return '<p>'+tex('E_2^{'+s+','+t+'}=Z^{'+s+','+t+'}/B^{'+s+','+t+'}\\cong\\mathbb F_2^{'+d+'}')+'</p>'+
      '<p>Computed dimension '+d+' · Archive dimension '+(result.archiveDimension??'undetermined')+'.</p>';
  }
  const group = (size, i) => size === null ? 'C^{'+(s+i-1)+','+t+'}' :
    size === 0 ? '0' : '\\mathbb F_2^{'+size+'}';
  const chain = result.cochainDimensions.map(group).join('\\xrightarrow{0}');
  return '<p>'+tex('\\operatorname{Sq}^{'+k+'}x_0=x_{'+k+'}')+'</p>'+
    '<p>The worker resolves the two-cell Steenrod module in the Milnor basis. In a minimal free resolution, '+
    tex('\\partial P_j\\subseteq\\mathcal A^{+}P_{j-1}')+'. The augmentation ideal acts trivially on '+
    tex('\\mathbb F_2')+', so both induced Hom differentials vanish.</p>'+
    '<p>'+tex('C^{j,'+t+'}=\\operatorname{Hom}_{\\mathcal A}(P_j,\\Sigma^{'+t+'}\\mathbb F_2)')+'</p>'+
    '<div class="ch-identity">'+tex(chain)+'</div><p>Degree-'+t+' generators in '+tex('P_{'+s+'}')+': '+d+'.</p>'+
    (result.cochainDimensions.includes(null)?'<p>The neighboring group shown symbolically lies outside the worker window.</p>':'');
}
