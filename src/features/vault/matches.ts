/** Navigate only the highlighted words in the current reading pane. */
export function setupMatchNavigation() {
	const controls = document.querySelector<HTMLElement>(".match-navigation");
	const count = controls?.querySelector("output");
	const previous =
		controls?.querySelector<HTMLButtonElement>(".previous-match");
	const next = controls?.querySelector<HTMLButtonElement>(".next-match");
	let marks: HTMLElement[] = [];
	let current = 0;

	function select(index: number, scroll: boolean) {
		if (!marks.length || !count) return;
		marks[current]?.removeAttribute("aria-current");
		current = (index + marks.length) % marks.length;
		const mark = marks[current];
		if (!mark) return;
		mark.setAttribute("aria-current", "true");
		count.textContent = `${current + 1} of ${marks.length}`;
		if (scroll) mark.scrollIntoView({ block: "center", inline: "nearest" });
	}

	previous?.addEventListener("click", () => select(current - 1, true));
	next?.addEventListener("click", () => select(current + 1, true));
	document.addEventListener("keydown", (event) => {
		if (
			event.key !== "F3" ||
			event.altKey ||
			event.metaKey ||
			event.ctrlKey ||
			event.defaultPrevented ||
			!controls?.getClientRects().length ||
			document.querySelector("dialog[open]")
		)
			return;
		event.preventDefault();
		select(current + (event.shiftKey ? -1 : 1), true);
	});

	return (scroll = false) => {
		marks = Array.from(
			document.querySelectorAll<HTMLElement>("#reading mark[data-search]"),
		);
		if (controls) controls.hidden = !marks.length;
		if (previous && next) previous.disabled = next.disabled = marks.length < 2;
		select(0, scroll);
	};
}
