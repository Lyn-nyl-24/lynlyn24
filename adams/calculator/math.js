/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
import katex from '../../assets/formal-katex-5f0c3749f8b28ce1.js';
export const options = { output:'mathml', throwOnError:false, trust:false, maxSize:10, maxExpand:500 };
export function escapeText(text) {
    return String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
        .replaceAll('"','&quot;').replaceAll("'",'&#39;');
}
export const math = {
    renderToString: source => katex.renderToString(String(source), options),
    render: (source, node) => katex.render(String(source),node,options),
};
export function ratio(source) {
    const parts=String(source).trim().split(/\s*\/\s*/);
    if(parts.length>2 || !parts.every(x=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(x))) return NaN;
    const result=Number(parts[0])/Number(parts[1]??1);
    return Number.isFinite(result)&&Math.abs(result)<=1000?result:NaN;
}
export function vector(input) {
    const data=JSON.parse(input.value);
    const length=Number(input.getAttribute('length')), p=Number(input.getAttribute('p'));
    if(!Array.isArray(data)||data.length!==length||!data.every(x=>Number.isInteger(x)&&x>=0&&x<p))
        throw Error('Use '+length+' coefficients between 0 and '+(p-1)+'.');
    return data;
}
