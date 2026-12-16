import { setupHistory } from "./history";
import {
	matchingWords,
	type SearchIndex,
	type SearchResult,
	searchNotes,
	searchTerms,
} from "./lib/search";

function highlight(element: HTMLElement, text: string, terms: string[]) {
	let offset = 0;
	for (const { start, end } of matchingWords(text, terms)) {
		const mark = document.createElement("mark");
		mark.textContent = text.slice(start, end);
		element.append(text.slice(offset, start), mark);
		offset = end;
	}
	element.append(text.slice(offset));
}

export function setupVaultSearch(
	input: HTMLInputElement,
	results: HTMLElement,
	topics: HTMLElement,
	filter: HTMLSelectElement,
	recent: HTMLElement,
) {
	const status = results.querySelector<HTMLElement>("[role=status]");
	const list = results.querySelector("ul");
	if (!status || !list) return;
	const history = setupHistory(recent, input, filter);
	input.form?.addEventListener("submit", (event) => {
		event.preventDefault();
		history.remember();
	});
	let index: Promise<SearchIndex> | undefined;
	let worker: Worker | undefined;
	let unavailable = false;
	let generation = 0;
	let timer: ReturnType<typeof setTimeout>;
	let matches: SearchResult[] = [];

	function render(found: SearchResult[], suffix: string) {
		if (!list || !status) return;
		const terms = searchTerms(input.value);
		list.replaceChildren(
			...found.map((result) => {
				const item = document.createElement("li");
				const link = document.createElement("a");
				link.href = result.href;
				const title = document.createElement("span");
				highlight(title, result.title, terms);
				const topic = document.createElement("small");
				highlight(topic, result.topic, terms);
				const snippet = document.createElement("p");
				snippet.className = "search-snippet";
				link.append(title, topic);
				if (result.snippet) {
					highlight(snippet, result.snippet, terms);
					link.append(snippet);
				}
				link.addEventListener("click", history.remember);
				item.append(link);
				return item;
			}),
		);
		status.textContent = `${found.length ? `${found.length} ${found.length === 1 ? "note" : "notes"} found.` : "No matching notes."} ${suffix}`;
	}

	async function search(query: string, id: number) {
		try {
			index ??= fetch("/vault/search-index.json").then(async (response) => {
				if (!response.ok) throw new Error("Search index unavailable");
				const value: SearchIndex = await response.json();
				return value;
			});
			const data = await index;
			if (id !== generation) return;
			if (!query) {
				render(
					data.documents
						.filter((note) => note.topic === filter.value)
						.map(({ title, href, topic }) => ({
							title,
							href,
							topic,
							snippet: "",
							score: 0,
						})),
					"",
				);
				return;
			}
			matches = searchNotes(data.documents, query, undefined, filter.value);
			render(
				matches,
				unavailable
					? "Text search only. Search by meaning is unavailable."
					: "Looking for related notes…",
			);
			if (unavailable) return;
			if (!worker) {
				worker = new Worker(new URL("./search-worker.ts", import.meta.url), {
					type: "module",
				});
				worker.addEventListener(
					"message",
					(
						event: MessageEvent<{
							id: number;
							vector?: number[];
							error?: boolean;
						}>,
					) => {
						if (event.data.id !== generation || !input.value.trim()) return;
						if (event.data.error) {
							unavailable = true;
							worker?.terminate();
							render(
								matches,
								"Text search only. Search by meaning is unavailable.",
							);
							return;
						}
						render(
							searchNotes(
								data.documents,
								input.value.trim(),
								event.data.vector,
								filter.value,
							),
							"Includes related notes.",
						);
					},
				);
				worker.addEventListener("error", () => {
					unavailable = true;
					worker?.terminate();
					if (input.value.trim())
						render(
							matches,
							"Text search only. Search by meaning is unavailable.",
						);
				});
			}
			worker.postMessage({ id, query });
		} catch {
			if (id === generation && status) {
				render([], "Search could not load. Reload the page to try again.");
			}
		}
	}

	const updateSearch = () => {
		const query = input.value.trim();
		const id = ++generation;
		clearTimeout(timer);
		const active = Boolean(query || filter.value);
		history.updateVisibility();
		results.hidden = !active;
		topics.hidden = active;
		list.replaceChildren();
		status.textContent = active ? "Searching notes…" : "";
		matches = [];
		if (active) timer = setTimeout(() => search(query, id), 200);
	};
	input.addEventListener("input", updateSearch);
	filter.addEventListener("change", updateSearch);
	window.addEventListener("pageshow", updateSearch);
	window.addEventListener("pagehide", () => {
		clearTimeout(timer);
		worker?.terminate();
		worker = undefined;
	});
}
