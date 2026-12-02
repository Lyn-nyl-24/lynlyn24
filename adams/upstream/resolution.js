export const sourceCommit = "abac919264bd5e55aaefe1345636570cc28147ab";
export const deploymentCommit = "2a847b368b3c5050b4356f6d2188bc39a905adb0";
export const maxDegree = 40;

const profiles = new Set(["ko", "tmf2", "y1_2", "y2_2", "tmf2_sm_DA1",
    "ko_sm_RP_inf", "tmf_sm_RP_inf", "C3", "y1_3", "y2_3"]);
const presets = [
    [2, "S_2 C2 Ceta Cnu Csigma C2_eta C2_sm_Ceta Z Joker DA1 RP4 RP_inf j j_mod_2 A-mod-Sq1-Sq2 A-mod-Sq1-Sq2-Sq4 ko ksp tmf2 y1_2 y2_2 tmf2_sm_DA1 ko_sm_RP_inf tmf_sm_RP_inf C4 Ceta2 C2v14"],
    [3, "S_3 C3 C3v1 C3v1b1 C9 Calpha X3 y1_3 y2_3"],
];

export const modules = presets.flatMap(([prime, ids]) =>
    ids.split(" ").map(id => ({ id, prime, algebras: profiles.has(id) ? ["milnor"] : ["milnor", "adem"] })));

/** One isolated Rust/Wasm instance per request. Every returned zero has an explicit AddClass witness. */
export async function computeResolution({ module, degree, algebra = "milnor", onProgress, signal }) {
    const preset = modules.find(item => item.id === module);
    if (!preset || !preset.algebras.includes(algebra)) throw new Error("Unsupported module or Steenrod basis.");
    if (!Number.isInteger(degree) || degree < 1 || degree > maxDegree) throw new RangeError("Stem must be an integer from 1 to 40.");
    signal?.throwIfAborted();
    const worker = new Worker(new URL("./resolution-worker.js", import.meta.url));
    try {
        return await new Promise((resolve, reject) => {
            const abort = () => reject(signal.reason || new DOMException("Aborted", "AbortError"));
            const stop = () => signal?.removeEventListener("abort", abort);
            worker.onmessage = ({ data }) => {
                if (data.type === "progress") {
                    try { onProgress?.(data); } catch (error) { stop(); reject(error); }
                } else if (data.type === "result") {
                    stop();
                    resolve({ ...data.result, module, algebra, degree, sourceCommit, deploymentCommit });
                } else if (data.type === "error") {
                    stop();
                    reject(new Error(data.message));
                }
            };
            worker.onerror = event => { stop(); reject(new Error(event.message || "Resolution worker failed.")); };
            worker.onmessageerror = () => { stop(); reject(new Error("Unreadable resolution result.")); };
            signal?.addEventListener("abort", abort, { once: true });
            worker.postMessage({ module, degree, algebra });
        });
    } finally {
        worker.terminate();
    }
}
