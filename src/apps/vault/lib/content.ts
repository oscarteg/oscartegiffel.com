import { posix } from "node:path";
import { extractFrontmatter, parseFrontmatter } from "@astrojs/markdown-remark";
import MarkdownIt from "markdown-it";
import sanitizeHtml from "sanitize-html";

export const topicNames: Record<string, string> = {
	"ai-engineering": "AI engineering",
	"software-architecture": "Software architecture",
	"staff-engineer": "Staff engineering",
	"leetcode-patterns": "Algorithm patterns",
	"typescript-type-system": "TypeScript",
	productivity: "Productivity",
	mindset: "Mindset",
	mountaineering: "Mountaineering",
	spanish: "Spanish",
	"reading-list": "Reading list",
	"travel-destinations": "Travel",
	"gorpcore-style": "Outdoor style",
	"options-trading": "Options trading",
};

export type VaultFile = { path: string; markdown: string };
export type VaultDocument = {
	path: string;
	topic: string;
	slug: string;
	href: string;
	title: string;
	kind: string;
	updated: string;
	ingested: string;
	markdown: string;
};

function publicDate(value: unknown): string {
	const date = value instanceof Date ? value.toISOString().slice(0, 10) : value;
	return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
		? date
		: "";
}

/** Only these paths may cross from the private repository into the public site. */
export function isPublishedPath(path: string): boolean {
	const match =
		/^([a-z0-9-]+)\/(?:index\.md|(?:pages|sources)\/([a-z0-9-]+)\.md)$/.exec(
			path,
		);
	return Boolean(
		match?.[1] &&
			Object.hasOwn(topicNames, match[1]) &&
			!match[2]?.endsWith("-raw"),
	);
}

export function prepareDocuments(files: VaultFile[]): VaultDocument[] {
	const documents: VaultDocument[] = [];
	const hrefs = new Set<string>();
	for (const file of files) {
		if (!isPublishedPath(file.path)) continue;
		const raw = extractFrontmatter(file.markdown);
		// Private, unused metadata can contain unquoted prose that is not valid YAML.
		const metadata =
			raw
				?.split("\n")
				.filter((line) => /^(type|created|updated|ingested):/.test(line))
				.join("\n") ?? "";
		const { frontmatter } = parseFrontmatter(`---\n${metadata}\n---`);
		const content =
			raw === undefined
				? file.markdown
				: file.markdown.replace(`---${raw}---`, "");
		const isIndex = file.path.endsWith("/index.md");
		const kind: unknown = frontmatter.type;
		const allowedKinds = file.path.includes("/sources/")
			? ["source-summary"]
			: ["concept", "entity", "synthesis", "comparison"];
		if (!isIndex && (typeof kind !== "string" || !allowedKinds.includes(kind)))
			continue;

		// Fail rather than silently publish credentials or local filesystem details.
		if (
			/\/(?:Users|home)\/|file:\/\/|[A-Z]:\\Users\\|-----BEGIN [A-Z ]*PRIVATE KEY-----|gh[pousr]_[a-zA-Z0-9]{20,}|github_pat_[a-zA-Z0-9_]{20,}/.test(
				content,
			)
		) {
			throw new Error(
				`Private content detected in wiki document: ${file.path}`,
			);
		}
		const topic = file.path.split("/")[0];
		if (!topic) continue;
		const slug = isIndex
			? topic
			: `${topic}/${kind === "source-summary" ? "sources/" : ""}${posix.basename(file.path, ".md")}`;
		const href = `/apps/vault/${slug}/`;
		if (hrefs.has(href)) throw new Error(`Duplicate wiki URL: ${href}`);
		hrefs.add(href);
		const heading = /^# (.+)$/m.exec(content)?.[1];
		if (!heading) throw new Error(`Missing wiki title: ${file.path}`);
		const title = new MarkdownIt()
			.parseInline(heading, {})
			.flatMap((token) => token.children ?? [])
			.map((token) => token.content)
			.join("");
		documents.push({
			path: file.path,
			topic,
			slug,
			href,
			title,
			kind: isIndex ? "Topic" : String(kind),
			updated: publicDate(frontmatter.updated ?? frontmatter.created),
			ingested: publicDate(frontmatter.ingested ?? frontmatter.created),
			markdown: content,
		});
	}
	if (!documents.length)
		throw new Error("No publishable wiki documents found.");
	return documents.sort((a, b) => a.title.localeCompare(b.title));
}

export function renderDocument(
	document: VaultDocument,
	documents: VaultDocument[],
	images: Record<string, string> = {},
) {
	const markdown = new MarkdownIt({ html: false });
	const paths = new Map(documents.map((entry) => [entry.path, entry.href]));
	const links = new Map(
		documents
			.filter(
				(entry) =>
					entry.topic === document.topic && entry.path !== document.path,
			)
			.sort(
				(a, b) =>
					Number(b.kind === "source-summary") -
					Number(a.kind === "source-summary"),
			)
			.map((entry) => [posix.basename(entry.path, ".md"), entry.href]),
	);
	for (const entry of documents.filter(
		(entry) => entry.topic === document.topic,
	))
		links.set(entry.path.slice(document.topic.length + 1, -3), entry.href);
	markdown.inline.ruler.before("link", "wikilink", (state, silent) => {
		const match = /^\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/.exec(
			state.src.slice(state.pos),
		);
		if (!match?.[1]) return false;
		if (!silent) {
			const href = links.get(match[1]);
			if (href) state.push("link_open", "a", 1).attrSet("href", href);
			state.push("text", "", 0).content = match[2] ?? match[1];
			if (href) state.push("link_close", "a", -1);
		}
		state.pos += match[0].length;
		return true;
	});

	const linkedNotes = new Set<string>();
	const headings: { id: string; text: string }[] = [];
	const ids = new Map<string, number>();
	const tokens = markdown.parse(document.markdown, {});
	if (tokens[0]?.type === "heading_open" && tokens[0].tag === "h1")
		tokens.splice(0, 3);
	for (let index = 0; index < tokens.length; index++) {
		const token = tokens[index];
		if (!token) continue;
		if (token.type === "heading_open") {
			const text = tokens[index + 1]?.content ?? "";
			const base = text
				.toLowerCase()
				.replace(/[^\p{L}\p{N}]+/gu, "-")
				.replace(/^-|-$/g, "");
			const count = ids.get(base) ?? 0;
			ids.set(base, count + 1);
			const id = count ? `${base}-${count}` : base;
			token.attrSet("id", id);
			if (token.tag === "h2") headings.push({ id, text });
		}
		if (token.type === "inline" && token.children) {
			// Obsidian callouts remain ordinary accessible blockquotes.
			const first = token.children[0];
			if (
				tokens[index - 2]?.type === "blockquote_open" &&
				first?.type === "text"
			)
				first.content = first.content.replace(/^\[!(\w+)\][+-]?\s*/, "$1: ");
			for (const child of token.children) {
				if (child.type !== "link_open") continue;
				const href = String(child.attrGet("href") ?? "");
				if (/^https?:\/\//i.test(href) || href.startsWith("#")) continue;
				if (documents.some((entry) => entry.href === href)) {
					linkedNotes.add(href);
					continue;
				}
				const [relative, hash] = href.split("#");
				const target = relative
					? paths.get(
							posix.normalize(
								posix.join(posix.dirname(document.path), decodeURI(relative)),
							),
						)
					: undefined;
				if (target) linkedNotes.add(target);
				child.attrSet(
					"href",
					target ? `${target}${hash ? `#${hash}` : ""}` : "",
				);
			}
		}
	}
	markdown.renderer.rules.image = (imageTokens, index) => {
		const token = imageTokens[index];
		const alt = markdown.utils.escapeHtml(token?.content ?? "");
		const path = attachmentPath(
			document.path,
			String(token?.attrGet("src") ?? ""),
		);
		const source = path ? images[path] : undefined;
		return source
			? `<img src="${markdown.utils.escapeHtml(source)}" alt="${alt}" loading="lazy" decoding="async">`
			: alt;
	};
	const html = sanitizeHtml(
		markdown.renderer.render(tokens, markdown.options, {}),
		{
			allowedTags: [...sanitizeHtml.defaults.allowedTags, "img"],
			allowedAttributes: {
				a: ["href"],
				h1: ["id"],
				h2: ["id"],
				h3: ["id"],
				h4: ["id"],
				code: ["class"],
				img: ["src", "alt", "loading", "decoding"],
			},
			allowedSchemes: ["https", "http"],
			allowedSchemesByTag: { img: ["data"] },
			transformTags: {
				a: (tagName, attributes) =>
					attributes.href
						? { tagName, attribs: attributes }
						: { tagName: "span", attribs: {} },
			},
		},
	);
	return { html, headings, linkedNotes };
}

/** Only explicitly embedded raster files in the vault attachment directory are public. */
export function attachmentPath(documentPath: string, source: string) {
	if (!source || /^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(source)) return undefined;
	let decoded: string;
	try {
		decoded = decodeURIComponent(source);
	} catch {
		return undefined;
	}
	const path = posix.normalize(
		posix.join("3-resources/wiki", posix.dirname(documentPath), decoded),
	);
	return /^_attachments\/[^/\\\0]+\.(?:png|jpe?g|webp)$/i.test(path)
		? path
		: undefined;
}

export function referencedImages(documents: VaultDocument[]) {
	const paths = new Set<string>();
	const markdown = new MarkdownIt({ html: false });
	for (const document of documents) {
		for (const token of markdown.parse(document.markdown, {})) {
			for (const child of token.children ?? []) {
				if (child.type !== "image") continue;
				const path = attachmentPath(
					document.path,
					String(child.attrGet("src") ?? ""),
				);
				if (path) paths.add(path);
			}
		}
	}
	return paths;
}
