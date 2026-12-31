/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
import {parseHistory} from './protocol.js';
import { MainDisplay, UnitDisplay } from './display.js';
import { ExtSseq } from './sseq.js';
import { dialog, download } from './utils.js';
import { openSocket } from './socket.js';

window.commandCounter = 0;
window.commandQueue = [];

function processCommandQueue() {
    // A resolver product can alter the next command's page basis. Wait for
    // Complete from both recipients before dispatching the following edit.
    const command = window.commandQueue.pop();
    if(!command) return;
    const sequence = command.sseq==='Main'?window.mainSseq:window.unitSseq;
    if(!sequence) {
        messageHandler.Error({message:'No unit resolution is available for this action.'});
        return;
    }
    sequence.send(command);
}

const url = new URL(document.location);
const params = Object.create(null);
for (const [k, v] of url.searchParams.entries()) {
    params[k] = v;
}

if(!params.modules&&!params.module&&!params.module_json) params.module='S_2';
if (params.module || params.module_json) {
    document.getElementById('ss-hint').textContent='Computing…';
    document.getElementById('ss-stop').hidden=false;
    const maxDegree = /^[1-9]\d*$/.test(params.degree)&&+params.degree<=2147483647?+params.degree:40;
    const algebra = params.algebra ? params.algebra : 'milnor';

    const action = params.module
        ? {
            Construct: {
                algebra_name: algebra,
                module_name: params.module,
            },
        }
        : {
            ConstructJson: {
                algebra_name: 'milnor',
                data: params.module_json,
            },
        };

    // Record this for the save functionality, since the wasm version modifies it
    window.constructCommand = {
        recipients: ['Resolver'],
        sseq: 'Main',
        action: action,
    };

    window.sendSocket = openSocket(
        [
            // The wasm version might mutate this object
            Object.assign({}, window.constructCommand),
            {
                recipients: ['Resolver'],
                sseq: 'Main',
                action: {
                    Resolve: {
                        max_degree: maxDegree,
                    },
                },
            },
        ],
        onMessage,
    );
} else {
    document.querySelector('#home').hidden=false;

    document.querySelectorAll('#home a[data]').forEach(a=>{
        a.addEventListener('click',event=>{
            try {
                const alg=document.getElementById('ss-algebra').value;
                a.href='?module='+encodeURIComponent(a.getAttribute('data'))+'&degree='+readDegree()+'&algebra='+alg;
            } catch {event.preventDefault();}
        });
    });
}

window.send = msg => {
    window.commandCounter += msg.recipients.length;
    if (window.display !== undefined)
        window.display.runningSign.style.removeProperty('display');

    window.sendSocket(msg);
    sync();
};

function onMessage(e) {
    const data = JSON.parse(e.data);
    try {
        const command = Object.keys(data.action)[0];
        if (messageHandler[command]) {
            messageHandler[command](data.action[command], data);
        } else {
            switch (data.sseq) {
                case 'Main':
                    window.mainSseq['process' + command](data.action[command]);
                    break;
                case 'Unit':
                    window.unitSseq['process' + command](data.action[command]);
                    break;
                default:
            }
        }
    } catch (err) {
        messageHandler.Error({message:'Could not render the result. '+err.message});
        console.log(data);
        console.log(`Error: ${err}`);
        console.log(err.stack);
    }
}

function generateHistory() {
    const list = [window.constructCommand];
    list.push({
        recipients: ['Resolver'],
        sseq: 'Main',
        action: {
            Resolve: {
                max_degree: window.mainSseq.maxDegree,
            },
        },
    });
    if (!window.display.isUnit && window.unitSseq?.maxDegree > 9) {
        list.push({
            recipients: ['Resolver'],
            sseq: 'Unit',
            action: {
                Resolve: {
                    max_degree: window.unitSseq.maxDegree,
                },
            },
        });
    }

    return list.concat(window.mainSseq.history).map(JSON.stringify).join('\n');
}

function save() {
    dialog(
        'Save history',
        "<section class='input-row'><label>File name</label><input required aria-label='File name' value='adams.txt'></input></section>",
        dialog =>
            download(
                dialog.querySelector('input').value,
                generateHistory(),
                'text/plain',
            ),
        'Save',
    );
}
window.save = save;

function loadHistory(hist) {
    const commands=parseHistory(hist);
    window.constructCommand=commands[0];
    window.sendSocket=openSocket([structuredClone(commands[0]),commands[1]],onMessage);
    window.commandQueue=commands.slice(2).reverse();
}

// Clear in this engine version retains class names and user products. Rebuild
// both managers so removing a command has the same semantics as a fresh import.
let restoring;
function rebuild(){
    const seq=window.mainSseq;
    const file=generateHistory();
    restoring={redo:seq.redoStack.slice(),point:seq.selected,page:seq.chart.page};
    window.sendSocket.stop();
    window.commandCounter=0;
    window.display.state=null;
    seq.resetModel();
    if(!seq.isUnit) window.unitSseq?.resetModel();
    loadHistory(file);
}

const messageHandler = {};
messageHandler.Resolving = (data, msg) => {
    if (msg.sseq == 'Unit') {
        if (!window.unitSseq) {
            window.unitSseq = new ExtSseq('Unit', 0);
        }
        window.unitSseq.processResolving(data);
        if (!window.unitDisplay) {
            window.unitDisplay = new UnitDisplay(
                'unitsseq-body',
                window.unitSseq,
            );
        }
        return;
    } else {
        if (!window.mainSseq) {
            window.mainSseq = new ExtSseq('Main', data.min_degree);
            window.mainSseq.isUnit = data.is_unit;
            if (data.is_unit) {
                window.unitSseq = window.mainSseq;
            }
        }
        window.mainSseq.processResolving(data);

        if (!window.display) {
            window.display = new MainDisplay(
                'ss-workspace',
                window.mainSseq,
                data.is_unit,
            );
            window.display.runningSign.style.removeProperty('display');
            connect(window.mainSseq);
        }
    }
};

messageHandler.Complete = () => {
    window.commandCounter--;
    if (window.commandCounter == 0) {
        if(!window.display) return;
        window.display.runningSign.style.display = 'none';
        if (window.commandQueue.length) {processCommandQueue();return;}
        const seq=window.mainSseq;
        if(restoring) {
            const {point,page,redo}=restoring;
            restoring=null;
            seq.redoStack=redo;
            seq.chart.setPage(Math.min(seq.chart.pages.length-1,page));
            if(point&&seq.hasClasses(...point,seq.page)) seq.select(point);
        }
        if(params.stem!=null&&params.s!=null) {
            const n=Number(params.stem),s=Number(params.s);
            delete params.stem;delete params.s;
            if(Number.isInteger(n)&&Number.isInteger(s)&&seq.hasClasses(n,s,2)){
                seq.select([n,s]);seq.chart.goto(n,s);
            }
        }
        sync();
        window.display.refreshPanel();
    }
};

function queryResult(label,coords,text){
    console.log(label,coords,text);
    const out=document.getElementById('ss-output');
    out.textContent+=label+' ('+coords.join(', ')+')\n'+(text||'∅')+'\n';
    out.parentElement.hidden=false;
    out.parentElement.open=true;
}
messageHandler.QueryBoundaryStringResult = m =>
    queryResult('Representative',[...m.g.degree.coords,m.g.idx],m.string);
messageHandler.QueryTableResult = m => queryResult('Resolution generators',m.b.coords,m.string);

messageHandler.Error = m => {
    window.sendSocket?.stop();
    const status = document.getElementById('ss-hint');
    status.textContent='Calculation stopped. '+m.message;
    document.getElementById('ss-stop').hidden=true;
    if(window.display) window.display.runningSign.textContent='Stopped';
    document.getElementById('ss-workspace').inert=true;
};

for (const id of ['json-upload','history-upload']) {
    const input = document.getElementById(id);
    input.addEventListener('change',async()=>{
        const file=input.files[0];
        if(!file) return;
        try {
            const text=await file.text();
            if(id==='history-upload') loadHistory(text);
            else {
                const data=JSON.stringify(JSON.parse(text));
                const degree=readDegree();
                const initial=[{sseq:'Main',recipients:['Resolver'],action:{ConstructJson:{algebra_name:'milnor',data}}},
                    {sseq:'Main',recipients:['Resolver'],action:{Resolve:{max_degree:degree}}}];
                loadHistory(initial.map(row=>JSON.stringify(row)).join('\n'));
            }
            document.querySelector('#home').hidden=true;
            document.getElementById('ss-hint').textContent='Computing…';
            document.getElementById('ss-stop').hidden=false;
        } catch (error) {
            document.getElementById('ss-hint').textContent='Cannot open this file. '+error.message;
        } finally {input.value='';}
    });
}
function readDegree(){
    const field=document.getElementById('ss-degree');
    if(!field.reportValidity()) throw Error('Enter a positive integer.');
    return field.valueAsNumber;
}
document.getElementById('ss-stop').onclick=()=>messageHandler.Error({message:'Choose Modules to start again.'});
document.getElementById('ss-new').onclick=e=>{
    if(window.mainSseq?.history.length && !confirm('Leave this session? Save its history first to keep your assumptions.')) e.preventDefault();
};
function sync(){
    const seq=window.mainSseq;
    if(!seq||!window.display) return;
    const {chart}=seq;
    document.getElementById('ss-page').textContent='E'+seq.page;
    document.getElementById('ss-prev').disabled=chart.page===0;
    document.getElementById('ss-next').disabled=chart.page===chart.pages.length-1;
    document.getElementById('ss-cell').textContent=seq.selected?'('+seq.selected.join(', ')+')':'';
    const [undo,redo]=window.display.footer.querySelectorAll('button');
    undo.disabled=window.commandCounter>0||!seq.history.length;
    redo.disabled=window.commandCounter>0||!seq.redoStack.length;
    document.getElementById('ss-stop').hidden=window.commandCounter===0;
    const conflicts=chart.pages[0].querySelectorAll('.class-error').length;
    document.getElementById('ss-conflicts').textContent=conflicts
        ? 'Conflicting assumptions at '+conflicts+' basis '+(conflicts===1?'element.':'elements.')+' Check Hist.' : '';
    document.getElementById('ss-workspace').setAttribute('aria-busy',String(window.commandCounter!==0));
    const module=window.constructCommand.action.Construct?.module_name??'Custom';
    document.getElementById('ss-label').textContent=module+' · p = '+seq.p+' · stems ≤ '+seq.maxDegree;
}
function connect(seq){
    seq.replay=rebuild;
    const chart=seq.chart;
    document.getElementById('ss-hint').textContent='';
    document.getElementById('ss-tools').hidden=false;
    chart.setAttribute('tabindex','0');
    chart.setAttribute('aria-label','Adams chart. Left and right change page. Use Stem and Filtration to select a class.');
    chart.addEventListener('newpage',sync);
    chart.addEventListener('selection',sync);
    for(const [id,step] of [['prev',-1],['next',1]])
        document.getElementById('ss-'+id).onclick=()=>chart.setPage(chart.page+step);
    for(const [id,scale] of [['in',1.4],['out',1/1.4]])
        document.getElementById('ss-'+id).onclick=()=>chart.zoom.scaleBy(chart.select,scale);
    document.getElementById('ss-fit').onclick=()=>chart.zoom.scaleBy(chart.select,0.00001);
    document.getElementById('ss-clear').onclick=()=>{
        seq.select(null);
        window.display.generalPanel.gotoTab(0);
        document.getElementById('ss-hint').textContent='';
    };
    document.getElementById('ss-focus').onclick=event=>{
        const box=document.getElementById('sseq');
        const active=box.classList.toggle('ss-expanded');
        event.currentTarget.setAttribute('aria-pressed',String(active));
        event.currentTarget.textContent=active?'Exit':'Expand';
    };
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&!document.querySelector('dialog[open]')) {
            if(document.getElementById('sseq').classList.contains('ss-expanded')) document.getElementById('ss-focus').click();
            else document.getElementById('ss-clear').click();
        }
    });
    const go=()=>{
        const n=document.getElementById('ss-stem').valueAsNumber;
        const s=document.getElementById('ss-filtration').valueAsNumber;
        const hint=document.getElementById('ss-hint');
        if(!Number.isInteger(n)||!Number.isInteger(s)||!seq.getClasses(n,s,seq.page)?.length) {
            hint.textContent='No class displayed there on E'+seq.page+'.';return;
        }
        hint.textContent='';
        seq.select([n,s]);chart.goto(n,s);
        document.getElementById('ss-locate').open=false;
    };
    document.getElementById('ss-go').onclick=go;
    document.querySelector('#ss-locate').onkeydown=e=>{if(e.key==='Enter')go();};
    sync();
}
