import { env, pipeline } from "@huggingface/transformers";
import { searchModel, searchModelRevision } from "./lib/search";

env.localModelPath = "/apps/vault/search-assets/";
env.allowLocalModels = true;
env.allowRemoteModels = false;
const wasm = env.backends.onnx.wasm;
if (!wasm) throw new Error("WebAssembly inference is unavailable");
wasm.numThreads = 1;
wasm.wasmPaths = "/apps/vault/search-assets/";

const extractor = pipeline("feature-extraction", searchModel, {
	revision: searchModelRevision,
	dtype: "q8",
	device: "wasm",
});

self.addEventListener(
	"message",
	async (event: MessageEvent<{ id: number; query: string }>) => {
		try {
			const model = await extractor;
			const output = await model(event.data.query, {
				pooling: "mean",
				normalize: true,
			});
			self.postMessage({
				id: event.data.id,
				vector: Array.from(output.data, Number),
			});
		} catch {
			self.postMessage({ id: event.data.id, error: true });
		}
	},
);
