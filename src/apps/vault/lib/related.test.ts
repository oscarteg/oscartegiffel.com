import { expect, it } from "vitest";
import { prepareDocuments, renderDocument } from "./content";
import { relatedNotes } from "./related";

it("ranks published links and backlinks above similar titles and excludes self and private notes", () => {
	const documents = prepareDocuments(
		[
			["errors", "Errors in code", "[[recovery]] [[private]]"],
			["recovery", "Recovery", "[[errors]]"],
			["agents", "Agents", "[See errors](errors.md#examples)"],
			["common", "Common errors", ""],
			["unrelated", "Cooking", ""],
			["private", "Private errors", ""],
		].map(([slug, title, body]) => ({
			path:
				slug === "private"
					? "private/errors.md"
					: `ai-engineering/pages/${slug}.md`,
			markdown: `---\ntype: concept\n---\n# ${title}\n\n${body}`,
		})),
	);
	const pages = documents.map((document) => ({
		document,
		rendered: renderDocument(document, documents),
	}));
	const note = pages.find((page) => page.document.title === "Errors in code");
	if (!note) throw new Error("Missing test note");
	expect(relatedNotes(note, pages).map((entry) => entry.title)).toEqual([
		"Recovery",
		"Agents",
		"Common errors",
	]);
});
