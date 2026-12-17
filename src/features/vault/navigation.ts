/** Keep the live search UI and worker mounted while reading search results. */
export function setupReaderNavigation(
	results: HTMLElement,
	onRead: () => void,
	restoreSearch: () => void,
) {
	let currentPath = location.pathname;
	let pending: AbortController | undefined;

	async function navigate(url: URL, backOrForward: boolean) {
		const anchorHash = url.hash.startsWith("#search=") ? "" : url.hash;
		pending?.abort();
		const controller = new AbortController();
		pending = controller;
		if (url.pathname !== currentPath) {
			try {
				const response = await fetch(url.pathname, {
					signal: controller.signal,
				});
				if (!response.ok) throw new Error("Note unavailable");
				const page = new DOMParser().parseFromString(
					await response.text(),
					"text/html",
				);
				if (controller.signal.aborted) return;
				const main = page.querySelector("main#reading");
				const topics = page.querySelector(".topic-navigation");
				if (!main || !topics) throw new Error("Missing vault content");

				if (!backOrForward)
					history.pushState(history.state, "", url.pathname + anchorHash);
				document.querySelector("#reading")?.replaceWith(main);
				document
					.querySelector(".topic-navigation")
					?.replaceChildren(...topics.childNodes);
				document.title = page.title;
				currentPath = url.pathname;
			} catch {
				if (controller.signal.aborted) return;
				if (backOrForward) location.reload();
				else location.assign(url.href);
				return;
			}
		}

		for (const link of results.querySelectorAll("a")) {
			if (link.pathname === currentPath)
				link.setAttribute("aria-current", "page");
			else link.removeAttribute("aria-current");
		}
		onRead();
		const reading = document.querySelector<HTMLElement>("#reading");
		reading?.focus({ preventScroll: true });
		const anchor = anchorHash && document.getElementById(anchorHash.slice(1));
		if (anchor) anchor.scrollIntoView();
		else {
			const first = reading?.querySelector("mark[data-search]");
			if (first) first.scrollIntoView({ block: "center", inline: "nearest" });
			else window.scrollTo(0, 0);
		}
	}

	document.addEventListener("click", (event) => {
		if (
			results.hidden ||
			event.defaultPrevented ||
			event.button !== 0 ||
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey ||
			!(event.target instanceof Element)
		)
			return;
		const link = event.target.closest<HTMLAnchorElement>(
			".search-results a, #reading a",
		);
		if (
			!link ||
			link.target ||
			link.hasAttribute("download") ||
			link.origin !== location.origin ||
			!link.pathname.startsWith("/vault/") ||
			!link.pathname.endsWith("/") ||
			link.search
		)
			return;
		const url = new URL(link.href);
		if (!results.contains(link) && url.pathname === currentPath) return;
		event.preventDefault();
		void navigate(url, false);
	});

	window.addEventListener("popstate", () => {
		pending?.abort();
		if (location.pathname === currentPath) return;
		restoreSearch();
		void navigate(new URL(location.href), true);
	});
	window.addEventListener("pagehide", () => pending?.abort());
}
