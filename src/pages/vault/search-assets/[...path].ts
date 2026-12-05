import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import {
	searchModel,
	searchModelRevision,
} from "../../../features/vault/lib/search";

const modelFiles = [
	"README.md",
	"config.json",
	"tokenizer.json",
	"tokenizer_config.json",
	"onnx/model_quantized.onnx",
];
const runtimeFiles = [
	"ort-wasm-simd-threaded.jsep.mjs",
	"ort-wasm-simd-threaded.jsep.wasm",
];

export function getStaticPaths() {
	return [
		{
			params: { path: `${searchModel}/LICENSE.txt` },
			props: { file: "LICENSE.txt", model: false },
		},
		...modelFiles.map((file) => ({
			params: { path: `${searchModel}/${file}` },
			props: { file, model: true },
		})),
		...runtimeFiles.map((file) => ({
			params: { path: file },
			props: { file, model: false },
		})),
	];
}

export async function GET({
	props,
}: {
	props: { file: string; model: boolean };
}) {
	if (props.file === "LICENSE.txt") {
		return new Response(
			await readFile(
				new URL("../LICENSE", import.meta.resolve("@huggingface/transformers")),
				"utf8",
			),
		);
	}
	if (props.model) {
		const response = await fetch(
			`https://huggingface.co/${searchModel}/resolve/${searchModelRevision}/${props.file}`,
		);
		if (!response.ok)
			throw new Error(
				`Could not download search model: ${props.file} (${response.status})`,
			);
		return new Response(await response.arrayBuffer());
	}
	const require = createRequire(
		import.meta.resolve("@huggingface/transformers"),
	);
	const runtimeDirectory = dirname(require.resolve("onnxruntime-web"));
	return new Response(await readFile(join(runtimeDirectory, props.file)));
}
