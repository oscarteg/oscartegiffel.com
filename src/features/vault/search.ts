import { type SearchIndex, type SearchResult, searchNotes } from "./lib/search";

export function setupVaultSearch(
	input: HTMLInputElement,
	results: HTMLElement,
	topics: HTMLElement,
) {
	const status = results.querySelector<HTMLElement>("[role=status]");
	const list = results.querySelector("ul");
	if (!status || !list) return;
	let index: Promise<SearchIndex> | undefined;
	let worker: Worker | undefined;
	let unavailable = false;
	let generation = 0;
	let timer: ReturnType<typeof setTimeout>;
	let matches: SearchResult[] = [];

	function render(found: SearchResult[], suffix: string) {
		if (!list || !status) return;
		list.replaceChildren(
			...found.map((result) => {
				const item = document.createElement("li");
				const link = document.createElement("a");
				link.href = result.href;
				const title = document.createElement("span");
				title.textContent = result.title;
				const topic = document.createElement("small");
				topic.textContent = result.topic;
				const snippet = document.createElement("p");
				snippet.className = "search-snippet";
				snippet.textContent = result.snippet;
				link.append(title, topic, snippet);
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
			matches = searchNotes(data.documents, query);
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

	input.addEventListener("input", () => {
		const query = input.value.trim();
		const id = ++generation;
		clearTimeout(timer);
		results.hidden = !query;
		topics.hidden = Boolean(query);
		list.replaceChildren();
		status.textContent = query ? "Searching notes…" : "";
		matches = [];
		if (query) timer = setTimeout(() => search(query, id), 200);
	});
	window.addEventListener("pagehide", () => {
		clearTimeout(timer);
		worker?.terminate();
		worker = undefined;
	});
}
