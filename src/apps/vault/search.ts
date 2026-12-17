import { setupHistory } from "./history";
import {
	matchingWords,
	type SearchIndex,
	type SearchResult,
	searchNotes,
	searchTerms,
} from "./lib/search";
import { setupMatchNavigation } from "./matches";

function highlight(
	element: HTMLElement | DocumentFragment,
	text: string,
	terms: string[],
) {
	let offset = 0;
	for (const { start, end } of matchingWords(text, terms)) {
		const mark = document.createElement("mark");
		mark.dataset.search = "";
		mark.textContent = text.slice(start, end);
		element.append(text.slice(offset, start), mark);
		offset = end;
	}
	element.append(text.slice(offset));
}

function markWords(terms: string[]) {
	for (const root of document.querySelectorAll(
		".article-heading h1, .vault-prose",
	)) {
		for (const mark of root.querySelectorAll("mark[data-search]")) {
			mark.replaceWith(document.createTextNode(mark.textContent ?? ""));
		}
		root.normalize();
		if (!terms.length) continue;

		// Traverse first so inserted marks are never visited by the walker.
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		const nodes: Node[] = [];
		while (walker.nextNode()) nodes.push(walker.currentNode);
		for (const node of nodes) {
			const fragment = document.createDocumentFragment();
			highlight(fragment, node.textContent ?? "", terms);
			if (fragment.childElementCount)
				node.parentNode?.replaceChild(fragment, node);
		}
	}
}

export function setupVaultSearch(
	input: HTMLInputElement,
	results: HTMLElement,
	topics: HTMLElement,
	filter: HTMLSelectElement,
	recent: HTMLElement,
	onRead: () => void,
) {
	const status = results.querySelector<HTMLElement>("[role=status]");
	const list = results.querySelector("ul");
	if (!status || !list) return;
	const resetMatches = setupMatchNavigation();
	function highlightNote(terms: string[], scroll = false) {
		markWords(terms);
		resetMatches(scroll);
	}
	const recentSearches = setupHistory(recent, input, filter);
	input.form?.addEventListener("submit", (event) => {
		event.preventDefault();
		recentSearches.remember();
	});
	const clear = input.form?.querySelector<HTMLButtonElement>(".clear-search");
	const sidebar = input.closest<HTMLElement>(".vault-sidebar");
	let restoreScroll = 0;
	let index: Promise<SearchIndex> | undefined;
	let worker: Worker | undefined;
	let unavailable = false;
	let generation = 0;
	let timer: ReturnType<typeof setTimeout>;
	let matches: SearchResult[] = [];

	function render(found: SearchResult[], suffix: string) {
		if (!list || !status) return;
		const scroll = restoreScroll || sidebar?.scrollTop;
		const terms = searchTerms(input.value);
		const params = new URLSearchParams({
			search: input.value.trim(),
			topic: filter.value,
		});
		list.replaceChildren(
			...found.map((result) => {
				const item = document.createElement("li");
				const link = document.createElement("a");
				link.href = result.href;
				if (link.pathname === location.pathname) {
					link.setAttribute("aria-current", "page");
				}
				link.hash = params.toString();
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
				link.addEventListener("click", (event) => {
					recentSearches.remember();
					const scroll = sidebar?.scrollTop ?? 0;
					saveSearch(scroll);
					link.hash = scroll ? `${params}&scroll=${scroll}` : params.toString();
					if (
						link.pathname === location.pathname &&
						!event.metaKey &&
						!event.ctrlKey &&
						!event.shiftKey &&
						!event.altKey
					) {
						event.preventDefault();
						showNote();
					}
				});
				item.append(link);
				return item;
			}),
		);
		status.textContent = `${found.length ? `${found.length} ${found.length === 1 ? "note" : "notes"} found.` : "No matching notes."} ${suffix}`;
		if (sidebar && scroll) {
			sidebar.scrollTop = scroll;
			if (sidebar.scrollTop === scroll) restoreScroll = 0;
		}
	}

	async function search(query: string, id: number) {
		try {
			index ??= fetch("/apps/vault/search-index.json").then(
				async (response) => {
					if (!response.ok) throw new Error("Search index unavailable");
					const value: SearchIndex = await response.json();
					return value;
				},
			);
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

	function saveSearch(scroll: number) {
		const vaultSearch = { query: input.value, topic: filter.value, scroll };
		history.replaceState({ ...history.state, vaultSearch }, "");
	}

	const updateSearch = (scroll = 0, jumpToMatch = false) => {
		restoreScroll = scroll;
		const query = input.value.trim();
		const id = ++generation;
		clearTimeout(timer);
		const active = Boolean(query || filter.value);
		if (clear) clear.hidden = !active;
		if (!query) highlightNote([]);
		if (!active) saveSearch(0);
		recentSearches.updateVisibility();
		results.hidden = !active;
		topics.hidden = active;
		list.replaceChildren();
		status.textContent = active ? "Searching notes…" : "";
		matches = [];
		if (active)
			timer = setTimeout(() => {
				saveSearch(scroll);
				if (query) highlightNote(searchTerms(query), jumpToMatch);
				search(query, id);
			}, 200);
	};
	input.addEventListener("input", () => updateSearch());
	filter.addEventListener("change", () => updateSearch());
	clear?.addEventListener("click", () => {
		input.value = "";
		filter.value = "";
		updateSearch();
		input.focus();
	});

	// Fragments carry the search across static pages without sending it to the server.
	function restoreSearch() {
		const params = location.hash.startsWith("#search=")
			? new URLSearchParams(location.hash.slice(1))
			: null;
		const saved = history.state?.vaultSearch;
		if (params) {
			input.value = params.get("search") ?? "";
			filter.value = params.get("topic") ?? "";
			history.replaceState(
				history.state,
				"",
				location.pathname + location.search,
			);
		} else if (saved) {
			input.value = saved.query;
			filter.value = saved.topic;
		}
		if (filter.selectedIndex < 0) filter.value = "";
		updateSearch(
			params ? Number(params.get("scroll")) || 0 : saved?.scroll,
			Boolean(params),
		);
	}
	function showNote() {
		onRead();
		document
			.querySelector<HTMLElement>("#reading")
			?.focus({ preventScroll: true });
		highlightNote(searchTerms(input.value), !location.hash);
	}

	let sidebarScroll = 0;
	document.addEventListener("astro:before-swap", (event) => {
		sidebarScroll = sidebar?.scrollTop ?? 0;
		// New tabs need the fragment. In this tab the persisted form already has it.
		if (event.to.hash.startsWith("#search=")) event.to.hash = "";
		const nextTopics = event.newDocument.querySelector(".topic-navigation");
		if (nextTopics) topics.replaceChildren(...nextTopics.childNodes);
	});
	document.addEventListener("astro:after-swap", () => {
		const saved = history.state?.vaultSearch;
		if (
			saved &&
			(saved.query !== input.value || saved.topic !== filter.value)
		) {
			restoreSearch();
		} else {
			saveSearch(sidebarScroll);
		}
		if (sidebar) sidebar.scrollTop = sidebarScroll;
		for (const link of results.querySelectorAll("a")) {
			if (link.pathname === location.pathname)
				link.setAttribute("aria-current", "page");
			else link.removeAttribute("aria-current");
		}
		showNote();
	});
	window.addEventListener("pageshow", restoreSearch);
	window.addEventListener("pagehide", () => {
		clearTimeout(timer);
		worker?.terminate();
		worker = undefined;
	});
}
