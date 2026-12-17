import { describe, expect, it } from "vitest";
import { SITE_TITLE, SITE_URL } from "./config";
import { person, resumeMeta } from "./content/resume";
import { buildGraph, PERSON_ID, WEBSITE_ID } from "./json-ld";

describe("résumé structured data", () => {
	const url = `${SITE_URL}/resume/`;
	const graph = buildGraph({ type: "resume", url });

	it("links the canonical profile to one person, the site and breadcrumbs", () => {
		expect(graph).toHaveLength(4);
		expect(graph).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					"@type": "ProfilePage",
					"@id": `${url}#webpage`,
					url,
					name: resumeMeta.title,
					description: resumeMeta.description,
					mainEntity: { "@id": PERSON_ID },
					isPartOf: { "@id": WEBSITE_ID },
					breadcrumb: { "@id": `${url}#breadcrumb` },
				}),
				expect.objectContaining({
					"@type": "BreadcrumbList",
					"@id": `${url}#breadcrumb`,
				}),
				expect.objectContaining({ "@type": "WebSite", "@id": WEBSITE_ID }),
			]),
		);
	});

	it("describes the visible profile without treating past clients as current employers", () => {
		expect(graph).toContainEqual(
			expect.objectContaining({
				"@type": "Person",
				"@id": PERSON_ID,
				name: SITE_TITLE,
				jobTitle: person.title,
				knowsAbout: expect.arrayContaining(["React", "TypeScript", "Kotlin"]),
				alumniOf: expect.arrayContaining([
					{ "@type": "CollegeOrUniversity", name: "Hogeschool Leiden" },
				]),
				sameAs: expect.arrayContaining(["https://github.com/oscarteg"]),
			}),
		);
		expect(JSON.stringify(graph)).not.toContain('"worksFor"');
	});
});

describe("writing structured data", () => {
	const post = {
		id: "example",
		data: {
			title: "Example post",
			description: "An article about software.",
			publishDate: new Date("2025-03-01"),
			tags: ["software"],
			resources: [],
			showResources: true,
			toc: false,
		},
	};
	const url = `${SITE_URL}/blog/${post.id}/`;
	const image = `${SITE_URL}/og/example.png`;
	const id = `${url}#blogposting`;

	it("connects the listing, article, author and canonical page", () => {
		const listing = buildGraph({ type: "blog-index", posts: [post] });
		expect(listing).toContainEqual(
			expect.objectContaining({
				"@type": "Blog",
				blogPost: [{ "@id": id }],
			}),
		);
		const graph = buildGraph({ type: "blog-post", post, url, image });
		expect(graph).toContainEqual(
			expect.objectContaining({
				"@type": "WebPage",
				url,
				mainEntity: { "@id": id },
			}),
		);
		expect(graph).toContainEqual(
			expect.objectContaining({
				"@type": "BlogPosting",
				"@id": id,
				author: { "@id": PERSON_ID },
				headline: post.data.title,
				description: post.data.description,
				image,
				datePublished: "2025-03-01",
				mainEntityOfPage: { "@id": `${url}#webpage` },
			}),
		);
		expect(JSON.stringify(graph)).not.toContain("dateModified");
	});

	it("only reports an update date when the author supplied one", () => {
		const data = { ...post.data, updatedDate: new Date("2025-04-04") };
		const graph = buildGraph({
			type: "blog-post",
			post: { ...post, data },
			url,
			image,
		});
		expect(graph).toContainEqual(
			expect.objectContaining({ dateModified: "2025-04-04" }),
		);
	});
});

it("uses the first sentence when a post has no explicit description", () => {
	const graph = buildGraph({
		type: "blog-post",
		url: `${SITE_URL}/blog/example/`,
		image: `${SITE_URL}/og/example.png`,
		post: {
			id: "example",
			body: "## Notes\n\nRead [this guide](https://example.com) first. Then try it.",
			data: {
				title: "Example",
				publishDate: new Date("2025-03-01"),
				tags: [],
				resources: [],
				showResources: true,
				toc: false,
			},
		},
	});
	expect(graph).toContainEqual(
		expect.objectContaining({
			"@type": "BlogPosting",
			description: "Read this guide first.",
		}),
	);
});
