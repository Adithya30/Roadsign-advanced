import * as ort from 'onnxruntime-web';
import { processOutput } from './utils';

// --- THE CDN FIX ---
// Tell ONNX to download the WASM/JS system files from the internet
ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@latest/dist/";
// -------------------

let session = null;

const loadModel = async () => {
    try {
        // Load the model from your local public folder
        session = await ort.InferenceSession.create('/model.onnx', {
            executionProviders: ['wasm'], 
            graphOptimizationLevel: 'all'
        });
        self.postMessage({ status: 'ready' });
    } catch (e) {
        console.error("Worker: Failed to load model!", e);
    }
};

self.onmessage = async (event) => {
    if (event.data.status === 'load') {
        await loadModel();
        return;
    }

    if (event.data.image && session) {
        try {
            const { image } = event.data;
            // Create Tensor: Shape [1, 3, 320, 320]
            const tensor = new ort.Tensor('float32', image, [1, 3, 320, 320]);
            
            const feeds = { images: tensor };
            const results = await session.run(feeds);
            
            const output = results.output0; 
            const boxes = processOutput(output, 320, 320);

            self.postMessage({ output: boxes });
        } catch (e) {
            console.error("Worker: Inference failed", e);
        }
    }
};