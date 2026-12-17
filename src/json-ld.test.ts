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
