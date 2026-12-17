import type { renderDocument, VaultDocument } from "./content";
import { searchTerms } from "./search";

type Page = {
	document: VaultDocument;
	rendered: ReturnType<typeof renderDocument>;
};

/** Rank explicit connections above shared references and overlapping titles. */
export function relatedNotes(page: Page, notes: Page[]) {
	if (page.document.kind === "Topic") return [];
	const { linkedNotes } = page.rendered;
	const references = notes.filter(({ document }) =>
		linkedNotes.has(document.href),
	);
	const terms = new Set(
		searchTerms(page.document.title).filter((term) => term.length > 2),
	);
	return notes
		.flatMap(({ document, rendered }) => {
			if (document.href === page.document.href) return [];
			const outgoing = linkedNotes.has(document.href);
			const incoming = rendered.linkedNotes.has(page.document.href);
			const shared = references.filter((reference) =>
				rendered.linkedNotes.has(reference.document.href),
			).length;
			const overlap = searchTerms(document.title).filter((term) =>
				terms.has(term),
			).length;
			const score =
				Number(outgoing) * 10 +
				Number(incoming) * 10 +
				Math.min(shared, 3) * 2 +
				Math.min(overlap, 3);
			return score ? [{ document, score }] : [];
		})
		.sort(
			(a, b) =>
				b.score - a.score || a.document.title.localeCompare(b.document.title),
		)
		.slice(0, 3)
		.map(({ document }) => document);
}
