import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "@huggingface/transformers";
import MarkdownIt from "markdown-it";
import { topicNames, type VaultDocument } from "./content";
import {
	type SearchDocument,
	searchModel,
	searchModelRevision,
} from "./search";

/** Readable public content only; URLs, frontmatter, and image bytes are not indexed. */
export function searchDocuments(documents: VaultDocument[]): SearchDocument[] {
	const markdown = new MarkdownIt({ html: false });
	return documents
		.filter((document) => document.kind !== "Topic")
		.map((document) => {
			const text = markdown
				.parse(document.markdown, {})
				.flatMap((token) => {
					if (token.type === "fence" || token.type === "code_block")
						return token.content;
					if (token.type !== "inline") return [];
					return (token.children ?? [])
						.map((child) =>
							["text", "code_inline", "image"].includes(child.type)
								? child.content
								: " ",
						)
						.join("");
				})
				.join(" ")
				.replace(
					/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
					(_, target: string, label?: string) => label ?? target,
				)
				.replace(/\s+/g, " ")
				.trim();
			const words = text.split(" ");
			const passages = [];
			// Overlap keeps a sentence crossing a passage boundary searchable.
			for (let start = 0; start < words.length; start += 40) {
				passages.push({
					text: words.slice(start, start + 60).join(" "),
					vector: [],
				});
				if (start + 60 >= words.length) break;
			}
			return {
				title: document.title,
				href: document.href,
				topic: topicNames[document.topic] ?? document.topic,
				passages,
			};
		});
}

export async function embedSearchDocuments(documents: SearchDocument[]) {
	const extractor = await pipeline("feature-extraction", searchModel, {
		revision: searchModelRevision,
		dtype: "q8",
		cache_dir: join(tmpdir(), "vault-search-model"),
	});
	try {
		for (const document of documents) {
			for (const passage of document.passages) {
				const output = await extractor(`${document.title}: ${passage.text}`, {
					pooling: "mean",
					normalize: true,
				});
				passage.vector = Array.from(
					output.data,
					(value) => Math.round(Number(value) * 10000) / 10000,
				);
			}
		}
		return documents;
	} finally {
		await extractor.dispose();
	}
}
