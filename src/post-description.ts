import type { Post } from "./models";

/** Keep posts without a summary specific to their topic across search, RSS and previews. */
export function postDescription(post: Pick<Post, "body" | "data">) {
	const summary = post.data.description?.trim();
	if (summary) return summary;
	const paragraph = post.body
		?.split(/\n\s*\n/)
		.find(
			(text) =>
				/^[\p{L}\d]/u.test(text.trim()) && !/^import\s/.test(text.trim()),
		);
	const first = paragraph
		?.trim()
		.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
		.replace(/[`*_]/g, "")
		.replace(/\s+/g, " ")
		.split(/(?<=[.!?])\s/)[0];
	return first || post.data.title;
}
