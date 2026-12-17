type RecentSearch = { query: string; topic: string };
const key = "vault.recent-searches";
const limit = 5;

function readHistory(): RecentSearch[] {
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
		if (!Array.isArray(stored)) return [];
		return stored
			.filter(
				(entry) =>
					typeof entry?.query === "string" &&
					entry.query.trim() &&
					typeof entry.topic === "string",
			)
			.slice(0, limit);
	} catch {
		return [];
	}
}

export function setupHistory(
	section: HTMLElement,
	input: HTMLInputElement,
	filter: HTMLSelectElement,
) {
	const list = section.querySelector("ul");
	const clear = section.querySelector("button");
	let entries = readHistory();

	function updateVisibility() {
		section.hidden =
			!entries.length || Boolean(input.value.trim() || filter.value);
	}
	function render() {
		updateVisibility();
		list?.replaceChildren(
			...entries.map(({ query, topic }) => {
				const item = document.createElement("li");
				const button = document.createElement("button");
				button.type = "button";
				button.textContent = query;
				if (topic) {
					const label = document.createElement("small");
					label.textContent = topic;
					button.append(label);
				}
				button.addEventListener("click", () => {
					input.value = query;
					filter.value = topic;
					if (filter.selectedIndex < 0) filter.value = "";
					input.dispatchEvent(new Event("input"));
					input.focus();
					input.select();
				});
				item.append(button);
				return item;
			}),
		);
	}
	function save(next: RecentSearch[]) {
		entries = next;
		try {
			if (entries.length) localStorage.setItem(key, JSON.stringify(entries));
			else localStorage.removeItem(key);
		} catch {
			// Search still works with in-memory history when storage is disabled.
		}
		render();
	}
	clear?.addEventListener("click", () => {
		save([]);
		input.focus();
	});
	window.addEventListener("pageshow", (event) => {
		if (event.persisted) {
			entries = readHistory();
			render();
		}
	});
	render();
	return {
		updateVisibility,
		remember() {
			const query = input.value.trim();
			const topic = filter.value;
			if (!query) return;
			save(
				[
					{ query, topic },
					...entries.filter(
						(entry) =>
							entry.query.toLowerCase() !== query.toLowerCase() ||
							entry.topic !== topic,
					),
				].slice(0, limit),
			);
		},
	};
}
