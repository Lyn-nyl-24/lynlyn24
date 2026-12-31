/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
// Same Resolver -> Sseq -> display pipeline as wasm/socket.js.
export function openSocket(initialData, onMessage) {
    const resolutionWorker = new Worker(new URL('./resolution_worker.js',import.meta.url));
    const sseqWorker = new Worker(new URL('./sseq_worker.js',import.meta.url));
    const fail=message=>onMessage({data:JSON.stringify({action:{Error:{message}}})});
    for(const w of [resolutionWorker,sseqWorker]) {
        w.onerror=e=>fail(e.message||'Worker failed.');
        w.onmessageerror=()=>fail('Unreadable worker data.');
    }
    resolutionWorker.onmessage=ev=>sseqWorker.postMessage(ev.data);
    sseqWorker.onmessage=onMessage;
    const start=async()=>{
        const construct=initialData[0].action.Construct;
        if(construct) {
            const response=await fetch(new URL('../upstream/modules.json',import.meta.url));
            if(!response.ok) throw Error('Preset catalogue unavailable.');
            const specs=await response.json();
            if(!Object.hasOwn(specs,construct.module_name)) throw Error('Unknown preset. Choose a module from the list.');
            initialData[0].action={ConstructJson:{algebra_name:construct.algebra_name,data:JSON.stringify(specs[construct.module_name])}};
        }
        initialData.forEach(msg=>window.send(msg));
    };
    queueMicrotask(()=>start().catch(e=>fail(e.message)));
    const send=msg=>{
        const str=JSON.stringify(msg);
        for(const recipient of msg.recipients) (recipient==='Sseq'?sseqWorker:resolutionWorker).postMessage(str);
    };
    send.stop=()=>{resolutionWorker.terminate();sseqWorker.terminate();};
    return send;
}
