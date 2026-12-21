import { describe, expect, it } from "vitest";
import { isPublishedPath, prepareDocuments, renderDocument } from "./content";

describe("public wiki boundary", () => {
	it("uses readable text for formatted document titles", () => {
		expect(
			prepareDocuments([
				{
					path: "typescript-type-system/index.md",
					markdown: "# `extends` and **conditional** types",
				},
			])[0]?.title,
		).toBe("extends and conditional types");
	});

	it("discards unused private metadata before parsing the public fields", () => {
		const documents = prepareDocuments([
			{
				path: "staff-engineer/sources/book.md",
				markdown:
					'---\ntype: source-summary\ncreated: 2026-11-24\norigin: Will Larson — "Staff Engineer: Leadership"\n---\n# Staff Engineer\n\nBook summary.',
			},
		]);
		expect(documents[0]?.updated).toBe("2026-11-24");
		expect(documents[0]?.markdown).not.toContain("origin:");
	});

	it("keeps source summaries distinct from pages with the same name", () => {
		const documents = prepareDocuments([
			{
				path: "typescript-type-system/pages/errors.md",
				markdown:
					"---\ntype: concept\n---\n# Errors\n\n`api.get('/users/123')`\n\n## Sources\n\n[[errors]]",
			},
			{
				path: "typescript-type-system/sources/errors.md",
				markdown:
					"---\ntype: source-summary\n---\n# Errors source\n\n[[errors]]",
			},
		]);
		const page = documents.find((entry) => entry.kind === "concept");
		const source = documents.find((entry) => entry.kind === "source-summary");
		if (!page || !source) throw new Error("Missing page/source fixture");
		expect(renderDocument(page, documents).html).toContain(
			'href="/apps/vault/typescript-type-system/sources/errors/"',
		);
		expect(renderDocument(source, documents).html).toContain(
			'href="/apps/vault/typescript-type-system/errors/"',
		);
	});

	it("keeps safe consumption dates separate from later source edits", () => {
		const documents = prepareDocuments(
			[
				[
					"dated",
					"created: 2026-11-24\ningested: 2026-12-01\nupdated: 2026-12-05",
				],
				["older", "created: 2026-11-20\nupdated: 2026-12-05"],
				["private", "ingested: /Users/oscar/private.md"],
				["undated", ""],
			].map(([name, dates]) => ({
				path: `ai-engineering/sources/${name}.md`,
				markdown: `---\ntype: source-summary\n${dates}\n---\n# ${name}\n\nA source summary.`,
			})),
		);
		expect(documents.map(({ title, ingested }) => [title, ingested])).toEqual([
			["dated", "2026-12-01"],
			["older", "2026-11-20"],
			["private", ""],
			["undated", ""],
		]);
		expect(documents.find(({ title }) => title === "dated")?.updated).toBe(
			"2026-12-05",
		);
		expect(JSON.stringify(documents)).not.toContain("/Users/");
	});

	it("publishes only curated documents in approved topics", () => {
		for (const path of [
			"ai-engineering/index.md",
			"ai-engineering/pages/context.md",
			"software-architecture/index.md",
			"software-architecture/pages/event-driven-architecture.md",
			"software-architecture/sources/vineer-event-driven-architecture.md",
		])
			expect(isPublishedPath(path)).toBe(true);
		for (const path of [
			"ai-engineering/log.md",
			"ai-engineering/sources/talk-raw.md",
			"software-architecture/sources/vineer-event-driven-architecture-raw.md",
			"ai-engineering/pages/../../journal.md",
			"private-topic/pages/secret.md",
			"ai-engineering/attachments/photo.png",
		])
			expect(isPublishedPath(path)).toBe(false);
		const documents = prepareDocuments([
			{ path: "ai-engineering/index.md", markdown: "# AI engineering" },
			{
				path: "ai-engineering/sources/hidden.md",
				markdown: "---\ntype: raw\n---\n# Raw capture\nPRIVATE",
			},
			{
				path: "ai-engineering/pages/context.md",
				markdown:
					"---\ntype: concept\norigin: /Users/oscar/private.md\nsecret: PRIVATE\n---\n# Context\nPublic body.",
			},
		]);
		expect(documents).toHaveLength(2);
		expect(JSON.stringify(documents)).not.toContain("PRIVATE");
		expect(JSON.stringify(documents)).not.toContain("/Users/");
	});

	it("fails on private material, duplicate URLs, and empty publication", () => {
		expect(() =>
			prepareDocuments([
				{
					path: "ai-engineering/index.md",
					markdown: "# AI\n/Users/oscar/private",
				},
			]),
		).toThrow("Private content");
		expect(() => prepareDocuments([])).toThrow("No publishable");
		const page = {
			path: "ai-engineering/pages/context.md",
			markdown: "---\ntype: concept\n---\n# Context",
		};
		expect(() => prepareDocuments([page, page])).toThrow("Duplicate wiki URL");
	});

	it("resolves topic links and renders Markdown without private links or executable HTML", () => {
		const documents = prepareDocuments([
			{
				path: "ai-engineering/index.md",
				markdown:
					"# AI engineering\n\n[[context|Read context]] [[missing]]\n\n[Outside](../../journal.md) [Local](obsidian://private) [Web](https://example.com)\n\n> [!NOTE]\n> Read this.\n\n## A section\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n```\n[[context]]\n```\n\n<script>alert(1)</script>\n\n![Photo](private.png)\n\n![Remote](https://example.com/tracker.png)\n\n![Outside](../../../private.png)\n\n![Vector](../../../_attachments/private.svg)",
			},
			{
				path: "ai-engineering/pages/context.md",
				markdown: "---\ntype: concept\n---\n# Context\n\nText",
			},
		]);
		const document = documents.find((entry) => entry.kind === "Topic");
		if (!document) throw new Error("Missing topic fixture");
		const { html, headings } = renderDocument(document, documents);
		expect(html).toContain('href="/apps/vault/ai-engineering/context/"');
		expect(html).toContain("Read context</a>");
		expect(html).toContain("missing");
		expect(html).toContain("<table>");
		expect(html).toContain("NOTE:");
		expect(html).toContain("<code>[[context]]");
		expect(html).toContain('href="https://example.com"');
		expect(html).not.toMatch(/<script|<img|href="(?:obsidian:|\.\.)/);
		expect(headings).toEqual([{ id: "a-section", text: "A section" }]);
	});
});
