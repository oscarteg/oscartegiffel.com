import { createMemo, createSignal } from "solid-js";
import type { LoadedData } from "../../lib/data";
import { extractTags } from "../../lib/tags";
import { useFilterStore } from "../../stores/filters";
import { ProvinceFilter } from "./province-filter";
import { TagFilter } from "./tag-filter";
import { VisitedToggle } from "./visited-toggle";

type Props = {
	data: () => LoadedData | undefined;
};

export function FilterPanel(props: Props) {
	const [open, setOpen] = createSignal(false);
	const filters = useFilterStore();

	const tagCounts = createMemo(() => {
		const data = props.data();
		return data ? extractTags(data.visits) : [];
	});

	return (
		<aside
			aria-label="Map filters"
			class="absolute top-20 sm:top-4 left-4 z-10 bg-white border border-gray-300 max-h-[calc(100dvh-13rem)] sm:max-h-[calc(100%-2rem)] overflow-y-auto shadow-lg text-[0.9rem]"
		>
			<button
				class="sm:hidden px-4 py-3"
				type="button"
				aria-controls="village-filters"
				aria-expanded={open()}
				onClick={() => setOpen(!open())}
			>
				{open() ? "Close filters ×" : "Filters +"}
			</button>
			<div
				id="village-filters"
				class="w-[260px] p-4 sm:block"
				classList={{ hidden: !open() }}
			>
				<div class="mb-4 last:mb-0">
					<span class="block font-semibold mb-2 text-[0.8rem] uppercase text-gray-700">
						Visited
					</span>
					<VisitedToggle
						value={filters.state().visited}
						onChange={(v) => filters.patch({ visited: v })}
					/>
				</div>

				<div class="mb-4 last:mb-0">
					<span class="block font-semibold mb-2 text-[0.8rem] uppercase text-gray-700">
						Provinces
					</span>
					<ProvinceFilter
						value={filters.state().provinces}
						onChange={(p) => filters.patch({ provinces: p })}
					/>
				</div>

				<div class="mb-4 last:mb-0">
					<span class="block font-semibold mb-2 text-[0.8rem] uppercase text-gray-700">
						Tags
					</span>
					<TagFilter
						available={tagCounts()}
						value={filters.state().tags}
						onChange={(t) => filters.patch({ tags: t })}
					/>
				</div>
			</div>
		</aside>
	);
}
