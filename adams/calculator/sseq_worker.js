/* Adapted from SpectralSequences/sseq at abac9192. See NOTICE.txt and ../upstream/LICENSE-MIT.txt. */
'use strict';
importScripts('./worker-runtime.js');

const { Sseq } = wasm_bindgen;
const promise = initialize().then(() => {
    self.sseq = Sseq.new((m) => self.postMessage(m));
});

function reportPanic(err) {
    const message =
        err && err.stack ? err.stack : `${err}`;
    self.postMessage(
        JSON.stringify({
            recipients: [],
            sseq: 'Main',
            action: { Error: { message: `Panic in sseq worker:\n${message}` } },
        }),
    );
}

self.onmessage = ev => {
    if (!self.sseq) {
        promise.then(() => self.onmessage(ev), reportPanic);
        return;
    }
    try {
        self.sseq.run(ev.data);
    } catch (err) {
        reportPanic(err);
    }
}
