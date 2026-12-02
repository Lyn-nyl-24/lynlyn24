"use strict";

// git blob 2a847b368b3c5050b4356f6d2188bc39a905adb0:sseq_gui_wasm.js
importScripts("./sseq_gui_wasm.js");

async function checkedResponse(filename) {
    const response = await fetch(new URL(filename, self.location.href));
    if (!response.ok) throw new Error(filename + " HTTP " + response.status);
    return response;
}

self.onmessage = async ({ data: { module, degree, algebra } }) => {
    try {
        const [binary, specs] = await Promise.all([
            checkedResponse("sseq_gui_wasm_bg.wasm").then(response => response.arrayBuffer()),
            checkedResponse("modules.json").then(response => response.json()),
        ]);
        const hash = await crypto.subtle.digest("SHA-256", binary);
        const hex = Array.from(new Uint8Array(hash), value => value.toString(16).padStart(2, "0")).join("");
        if (hex !== "fbd22cd946fff9623d7305ecf9d0b3740b763f7de72c3de1cabd53267bb269d0") {
            throw new Error("The resolution binary does not match the recorded SHA-256 digest.");
        }
        await wasm_bindgen({ module_or_path: binary });
        const cells = new Map();
        const products = [];
        const sMax = Math.floor(degree / 2) + 5;
        let minStem, prime, completions = 0, failure;
        const engine = wasm_bindgen.Resolution.new(serialized => {
            const { sseq, action } = JSON.parse(serialized);
            if (action.Error) failure = action.Error.message;
            if (sseq !== "Main") return;
            if (action.Complete) completions++;
            if (action.Resolving) {
                minStem = action.Resolving.min_degree;
                prime = action.Resolving.p;
            } else if (action.AddClass) {
                const { b: { coords: [stem, s] }, num: dim } = action.AddClass;
                cells.set(stem + "," + s, { stem, s, dim });
                if (cells.size % 128 === 0) self.postMessage({ type: "progress", completed: cells.size,
                    total: (degree - minStem + 1) * (sMax + 1) });
            } else if (action.AddProduct) {
                const { name, source_b, mult_b, left, product } = action.AddProduct;
                if (product.some(row => row.some(value => value !== 0))) {
                    products.push({ name, source: source_b.coords, shift: mult_b.coords, left, matrix: product });
                }
            }
        });
        function send(action) {
            engine.run(JSON.stringify({ recipients: ["Resolver"], sseq: "Main", action }));
            if (failure) throw new Error(failure);
        }
        send({ ConstructJson: { algebra_name: algebra, data: JSON.stringify(specs[module]) } });
        send({ Resolve: { max_degree: degree } });
        engine.free();
        if (completions !== 2 || prime !== specs[module].p || !Number.isInteger(minStem)) {
            throw new Error("Incomplete resolution.");
        }
        const rows = [];
        for (let stem = minStem; stem <= degree; stem++) {
            for (let s = 0; s <= sMax; s++) {
                const row = cells.get(stem + "," + s);
                if (!row || !Number.isInteger(row.dim) || row.dim < 0) throw new Error("Missing or invalid bidegree.");
                rows.push(row);
            }
        }
        self.postMessage({ type: "result", result: { prime, cells: rows, products, coverage: {
            minStem, maxStem: degree, minFiltration: 0, maxFiltration: sMax,
        } } });
    } catch (error) {
        self.postMessage({ type: "error", message: String(error.message || error) });
    }
};
