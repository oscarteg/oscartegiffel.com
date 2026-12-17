import { describe, expect, it } from "vitest";
import { searchDocuments } from "./build-search";
import { prepareDocuments } from "./content";
import {
	matchingWords,
	type SearchDocument,
	searchNotes,
	searchTerms,
} from "./search";

describe("public vault search", () => {
	it("keeps meaningful partial matches above incidental words in a natural-language query", () => {
		const documents = searchDocuments(
			prepareDocuments([
				{
					path: "ai-engineering/pages/history.md",
					markdown:
						"---\ntype: concept\n---\n# History\n\nUndo experiments by restoring an earlier revision.",
				},
				{
					path: "ai-engineering/pages/science.md",
					markdown:
						"---\ntype: concept\n---\n# A science note\n\nAn experiment measures a hypothesis.",
				},
			]),
		);
		expect(
			searchNotes(documents, "undo a botched experiment").map(
				(result) => result.title,
			),
		).toEqual(["History"]);
	});

	it("finds body text across passage boundaries without indexing raw notes or metadata", () => {
		const files = [
			{
				path: "ai-engineering/pages/recovery.md",
				markdown: `---\ntype: concept\nprivate: hidden metadata\n---\n# Recovery\n\n${"context ".repeat(58)}separate conversations preserve ownership.\n\n[Reference](https://example.com/hidden-url)`,
			},
			{
				path: "ai-engineering/sources/recovery-raw.md",
				markdown: "# Raw\nprivate sentinel",
			},
			{ path: "personal/secret.md", markdown: "# Personal\nprivate sentinel" },
		];
		const documents = searchDocuments(prepareDocuments(files));
		const found = searchNotes(documents, "separate conversations");
		expect(found).toHaveLength(1);
		expect(found[0]?.href).toBe("/apps/vault/ai-engineering/recovery/");
		expect(found[0]?.snippet).toContain("separate conversations");
		expect(JSON.stringify(documents)).not.toMatch(
			/hidden metadata|private sentinel|hidden-url/,
		);
	});

	it("ranks exact titles above incidental mentions and returns each note only once", () => {
		const documents = searchDocuments(
			prepareDocuments([
				{
					path: "ai-engineering/pages/recovery.md",
					markdown:
						"---\ntype: concept\n---\n# Recovery\n\nRestore earlier work.",
				},
				{
					path: "ai-engineering/pages/agents.md",
					markdown: `---\ntype: concept\n---\n# Agents\n\nRecovery is useful.\n\n${"Recovery matters. ".repeat(110)}`,
				},
			]),
		);
		expect(
			searchNotes(documents, "recovery").map((result) => result.title),
		).toEqual(["Recovery", "Agents"]);
		expect(searchNotes(documents, "unknownzz")).toEqual([]);
		expect(
			searchNotes(documents, "recov").map((result) => result.title),
		).toEqual(["Recovery", "Agents"]);
		expect(searchNotes(documents, "   ")).toEqual([]);
		expect(searchNotes(documents, "!!!")).toEqual([]);
	});

	it("retrieves a related passage without lexical overlap and rejects unrelated vectors", () => {
		const documents: SearchDocument[] = [
			{
				title: "History",
				href: "/apps/vault/ai-engineering/history/",
				topic: "AI",
				passages: [
					{ text: "Restore previous repository states.", vector: [1, 0] },
				],
			},
			{
				title: "Cooking",
				href: "/apps/vault/ai-engineering/cooking/",
				topic: "AI",
				passages: [{ text: "Prepare a meal.", vector: [0, 1] }],
			},
		];
		expect(searchNotes(documents, "undo mistakes")).toEqual([]);
		expect(
			searchNotes(documents, "undo mistakes", [1, 0]).map(
				(result) => result.title,
			),
		).toEqual(["History"]);
	});
});

it("highlights full matching words without changing accents, casing or markup-like text", () => {
	const text = "<Café> CAFÉS decaf and résumé";
	const ranges = matchingWords(text, searchTerms("cafe and resu"));
	expect(
		Array.from(ranges, ({ start, end }) => text.slice(start, end)),
	).toEqual(["Café", "CAFÉS", "résumé"]);
});

it("filters both lexical and semantic results by topic before limiting the list", () => {
	const docs = Array.from({ length: 14 }, (_, index) => ({
		title: "Errors",
		href: `/apps/vault/${index}`,
		topic: index === 13 ? "TypeScript" : "AI",
		passages: [{ text: "Avoid mistakes", vector: [1, 0] }],
	}));
	for (const results of [
		searchNotes(docs, "err", undefined, "TypeScript"),
		searchNotes(docs, "debugging", [1, 0], "TypeScript"),
	]) {
		expect(results.map((result) => result.href)).toEqual(["/apps/vault/13"]);
	}
});
