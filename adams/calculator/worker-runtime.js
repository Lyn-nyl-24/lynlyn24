/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
'use strict';
importScripts('../upstream/sseq_gui_wasm.js');
async function initialize() {
    const response=await fetch('../upstream/sseq_gui_wasm_bg.wasm');
    if(!response.ok) throw Error('Could not load the local engine.');
    const bytes=await response.arrayBuffer();
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(digest,n=>n.toString(16).padStart(2,'0')).join('')!=='fbd22cd946fff9623d7305ecf9d0b3740b763f7de72c3de1cabd53267bb269d0')
        throw Error('Unexpected resolution engine version.');
    await wasm_bindgen({module_or_path:bytes});
}
