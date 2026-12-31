/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
// Accept the upstream newline-delimited command file. Never forward arbitrary
// renderer or worker messages from an upload to either Rust manager.
const check=(ok,why)=>{if(!ok) throw Error(why);};
function degree(n) {
    check(Number.isSafeInteger(n)&&n>=0&&n<=2147483647,'Invalid maximum degree.');
}
function point(data) {
    if(!data.b && Number.isInteger(data.x)&&Number.isInteger(data.y)) data.b={coords:[data.x,data.y]};
    const c=data.b?.coords;
    check(Array.isArray(c)&&c.length===2&&c.every(Number.isSafeInteger)&&c[1]>=0,'Invalid bidegree.');
}
function row(value) {
    check(Array.isArray(value)&&value.every(x=>Number.isSafeInteger(x)&&x>=0),'Invalid coefficient vector.');
}
function product(data) {
    point(data);
    row(data.class);
    check(typeof data.name==='string'&&typeof data.permanent==='boolean','Invalid product.');
}
export function parseHistory(text) {
    const commands=text.split(/\r?\n/).map(line=>line.trim()).filter(s=>s&&!s.startsWith('//')).map(s=>JSON.parse(s));
    check(commands.length>=2,'Expected a construction and a resolution.');
    return commands.map(({sseq,action},i)=>{
        check(sseq==='Main'||(i>=2&&sseq==='Unit'),'Invalid sequence.');
        const keys=Object.keys(action), name=keys[0], data=action[name];
        check(keys.length===1&&data&&typeof data==='object','Invalid command.');
        let recipients=['Sseq'];
        if(i===0) {
            check(['Construct','ConstructJson'].includes(name)&&['adem','milnor'].includes(data.algebra_name),'Invalid module.');
            if(name==='Construct') check(typeof data.module_name==='string','Invalid module name.');
            else check(typeof data.data==='string'&&JSON.parse(data.data)?.p,'Invalid custom module.');
            recipients=['Resolver'];
        } else if(name==='Resolve') {
            degree(data.max_degree);
            recipients=['Resolver'];
        } else {
            check(i>=2,'Expected a resolution.');
            switch(name) {
                case 'AddDifferential':
                    point(data);degree(data.r);check(data.r>=2,'Invalid differential length.');
                    row(data.source);row(data.target);break;
                case 'SetClassName':
                    point(data);degree(data.idx);check(typeof data.name==='string','Invalid name.');break;
                case 'AddPermanentClass':
                    point(data);row(data.class);break;
                case 'AddProductType':
                    product(data);recipients.push('Resolver');break;
                case 'AddProductDifferential':
                    product(data.source);product(data.target);recipients.push('Resolver');break;
                default: throw Error('Unsupported history command.');
            }
        }
        return {sseq,action,recipients};
    });
}
