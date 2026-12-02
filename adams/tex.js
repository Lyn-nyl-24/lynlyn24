import katex from '../assets/formal-katex-5f0c3749f8b28ce1.js';
import {normalizeMathVariants,restoreKernelOperatorSpacing} from './math-fonts.js';

const cache=new Map();
export function tex(source,display=false) {
  const key=(display?'block:':'inline:')+source;
  if(!cache.has(key)) {
    const math=katex.renderToString(source,{output:'mathml',displayMode:display,throwOnError:true,trust:false,strict:'error'});
    if(cache.size>=4096) cache.clear();
    cache.set(key,restoreKernelOperatorSpacing(normalizeMathVariants(math)));
  }
  return cache.get(key);
}

// Convert the archive's generator names and the calculator's compact display notation.
// In particular x_{80,22} and (h_0)^232 must keep their entire scripts.
const symbols={'ℤ':'mathbb{Z}','𝔽':'mathbb{F}','𝕊':'mathbb{S}','π':'pi','η':'eta','ν':'nu','σ':'sigma','ξ':'xi',
  'Δ':'Delta','Σ':'Sigma','β':'beta','ρ':'rho','⟨':'langle','⟩':'rangle','≅':'cong','⊕':'oplus','⊃':'supset',
  '→':'to','⟶':'longrightarrow','×':'times','·':'cdot','∈':'in','∉':'notin','≠':'ne','≤':'le','≥':'ge','∧':'wedge'};
const scripts=(text,chars,marker)=>text.replace(new RegExp('['+chars+']+','gu'),run=>marker+'{'+[...run].map(c=>chars.indexOf(c)).join('')+'}');
export function notation(source) {
  let value=String(source).replace(/<sub>(.*?)<\/sub>/g,'_{$1}').replace(/<sup>(.*?)<\/sup>/g,'^{$1}')
    .replaceAll('E∞','E_{\\infty}').replaceAll('ˢ','^{s}').replaceAll('−','-');
  value=scripts(scripts(value,'₀₁₂₃₄₅₆₇₈₉','_'),'⁰¹²³⁴⁵⁶⁷⁸⁹','^');
  return value.replace(/([_^])(\d+)/g,'$1{$2}').replace(/[ℤ𝔽𝕊πηνσξΔΣβρ⟨⟩≅⊕⊃→⟶×·∈∉≠≤≥∧]/gu,c=>'\\'+symbols[c]+' ')
    .replace(/\bdim\b/g,'\\dim ').replace(/\b(ker|gcd)\b/g,'\\$1 ').replace(/\b(im|coker|rank|cofib|Ext|Hom|id)\b/g,'\\operatorname{$1}');
}
export const formula = source => tex(notation(source));

// Authored inline and display LaTeX in the page's explanatory text.
export function marked(html) {
  return html.replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g,(_,block,inline)=>tex(block??inline,Boolean(block)));
}
