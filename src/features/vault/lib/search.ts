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

export function searchTerms(query: string) {
	const queryWords = words(query);
	const meaningfulWords = queryWords.filter((word) => !stopWords.has(word));
	return [...new Set(meaningfulWords.length ? meaningfulWords : queryWords)];
}

/** Keep original spelling and offsets when matching normalized word prefixes. */
export function* matchingWords(text: string, terms: string[]) {
	for (const match of text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu)) {
		const word = words(match[0])[0];
		if (word && terms.some((term) => word.startsWith(term))) {
			yield { start: match.index, end: match.index + match[0].length };
		}
	}
}

/** Rank passages, then keep the strongest match per note. Query vectors are L2-normalized. */
export function searchNotes(
	documents: SearchDocument[],
	query: string,
	queryVector?: number[],
	topic = "",
): SearchResult[] {
	const terms = searchTerms(query);
	if (!terms.length) return [];
	const results: SearchResult[] = [];
	for (const document of documents) {
		if (topic && document.topic !== topic) continue;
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
				const match =
					matchingWords(passage.text, terms).next().value?.start ?? 0;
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
