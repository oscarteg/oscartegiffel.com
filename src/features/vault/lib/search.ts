export const searchModel = "Xenova/all-MiniLM-L6-v2";
export const searchModelRevision = "751bff37182d3f1213fa05d7196b954e230abad9";

const stopWords = new Set(
	"a an and are as at be by can do does for from how i in is it my of on or that the this to was what when where which who why with".split(
		" ",
	),
);

export type SearchPassage = { text: string; vector: number[] };
export type SearchDocument = {
	title: string;
	href: string;
	topic: string;
	passages: SearchPassage[];
};
export type SearchIndex = { revision: string; documents: SearchDocument[] };
export type SearchResult = {
	title: string;
	href: string;
	topic: string;
	snippet: string;
	score: number;
};

function words(text: string) {
	return (
		text
			.normalize("NFKD")
			.replace(/\p{M}/gu, "")
			.toLowerCase()
			.match(/[\p{L}\p{N}]+/gu) ?? []
	);
}

/** Rank passages, then keep the strongest match per note. Query vectors are L2-normalized. */
export function searchNotes(
	documents: SearchDocument[],
	query: string,
	queryVector?: number[],
): SearchResult[] {
	const queryWords = words(query);
	const meaningfulWords = queryWords.filter((word) => !stopWords.has(word));
	const terms = [
		...new Set(meaningfulWords.length ? meaningfulWords : queryWords),
	];
	if (!terms.length) return [];
	const results: SearchResult[] = [];
	for (const document of documents) {
		const titleWords = words(`${document.title} ${document.topic}`);
		let best: SearchResult | undefined;
		for (const passage of document.passages) {
			const bodyWords = words(passage.text);
			const titleMatches = terms.filter((term) =>
				titleWords.some((word) => word.startsWith(term)),
			).length;
			const bodyMatches = terms.filter((term) =>
				bodyWords.some((word) => word.startsWith(term)),
			).length;
			const coverage =
				terms.filter(
					(term) =>
						titleWords.some((word) => word.startsWith(term)) ||
						bodyWords.some((word) => word.startsWith(term)),
				).length / terms.length;
			const exact = passage.text
				.toLowerCase()
				.includes(query.trim().toLowerCase());
			const similarity = queryVector
				? passage.vector.reduce(
						(total, value, index) => total + value * (queryVector[index] ?? 0),
						0,
					)
				: 0;
			if (coverage < (terms.length > 2 ? 2 / 3 : 1) && similarity < 0.3)
				continue;
			const score =
				coverage +
				titleMatches / terms.length +
				(bodyMatches / terms.length) * 0.2 +
				(exact ? 1 : 0) +
				Math.max(0, similarity);
			if (!best || score > best.score) {
				const match = passage.text.toLowerCase().indexOf(terms[0] ?? "");
				const start = Math.max(0, match - 60);
				const snippet = passage.text.slice(start, start + 220);
				best = {
					title: document.title,
					href: document.href,
					topic: document.topic,
					snippet: `${start ? "…" : ""}${snippet}${start + 220 < passage.text.length ? "…" : ""}`,
					score,
				};
			}
		}
		if (best) results.push(best);
	}
	return results
		.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
		.slice(0, 12);
}
