import {
	BLOG_DESCRIPTION,
	HOME_DESCRIPTION,
	SITE_TITLE,
	SITE_URL,
	siteMetadata,
	uses,
} from "./config";
import { education, experience, person, resumeMeta } from "./content/resume";
import type { Post } from "./models";
import { postDescription } from "./post-description";

const home = `${SITE_URL}/`;
const writing = `${home}blog/`;
export const PERSON_ID = `${home}#person`;
export const WEBSITE_ID = `${home}#website`;
export const BLOG_ID = `${writing}#blog`;

const author = { "@id": PERSON_ID };
const site = { "@id": WEBSITE_ID };
const identity = {
	"@type": "Person",
	...author,
	url: home,
	name: SITE_TITLE,
	givenName: "Oscar",
	familyName: "te Giffel",
	jobTitle: person.title,
	description: HOME_DESCRIPTION,
	knowsLanguage: ["en", "nl"],
	homeLocation: { "@type": "Place", name: person.location },
	sameAs: siteMetadata.socials.map(({ url }) => url),
};
const website = {
	"@type": "WebSite",
	...site,
	url: home,
	name: SITE_TITLE,
	description: HOME_DESCRIPTION,
	inLanguage: "en",
	publisher: author,
};
const blog = {
	"@type": "Blog",
	"@id": BLOG_ID,
	url: writing,
	isPartOf: site,
	mainEntityOfPage: { "@id": `${writing}#webpage` },
	name: `Writing by ${SITE_TITLE}`,
	description: BLOG_DESCRIPTION,
	inLanguage: "en",
	publisher: author,
};

type Page = { url: string; name: string; description: string };
type Article = Pick<Post, "id" | "data" | "body">;
type Context =
	| { type: "home" }
	| { type: "resume"; url: string }
	| { type: "blog-index"; posts: Article[] }
	| { type: "blog-post"; post: Article; url: string; image: string }
	| (Page & { type: "page" | "uses" | "taste" });

function webPage({ url, name, description }: Page) {
	return {
		"@type": "WebPage",
		"@id": `${url}#webpage`,
		url,
		name,
		description,
		inLanguage: "en",
		isPartOf: site,
	};
}

function breadcrumbs(url: string, name: string, article = false) {
	const steps = [{ url: home, name: "Home" }];
	if (article) steps.push({ url: writing, name: "Writing" });
	steps.push({ url, name });
	return {
		"@type": "BreadcrumbList",
		"@id": `${url}#breadcrumb`,
		itemListElement: steps.map((step, index) => ({
			"@type": "ListItem",
			position: index + 1,
			item: step.url,
			name: step.name,
		})),
	};
}

function resumeGraph(url: string) {
	const breadcrumb = breadcrumbs(url, "Résumé");
	return [
		{
			...identity,
			description: resumeMeta.description,
			knowsAbout: [...new Set(experience.flatMap((entry) => entry.stack))],
			alumniOf: education.flatMap(({ entries }) =>
				entries.flatMap(({ school }) =>
					school ? [{ "@type": "CollegeOrUniversity", name: school }] : [],
				),
			),
		},
		website,
		{
			...webPage({
				url,
				name: resumeMeta.title,
				description: resumeMeta.description,
			}),
			"@type": "ProfilePage",
			mainEntity: author,
			breadcrumb: { "@id": breadcrumb["@id"] },
			mentions: experience.map(({ company }) => ({
				"@type": "Organization",
				name: company,
			})),
		},
		breadcrumb,
	];
}

function articleGraph({
	post,
	url,
	image,
}: Extract<Context, { type: "blog-post" }>) {
	const { title, publishDate, updatedDate, tags } = post.data;
	const description = postDescription(post);
	const breadcrumb = breadcrumbs(url, title, true);
	const page = webPage({ url, name: title, description });
	const article = {
		"@type": "BlogPosting",
		"@id": `${url}#blogposting`,
		url,
		mainEntityOfPage: { "@id": page["@id"] },
		isPartOf: { "@id": BLOG_ID },
		headline: title,
		description,
		image,
		inLanguage: "en",
		datePublished: publishDate.toISOString().slice(0, 10),
		dateModified: updatedDate?.toISOString().slice(0, 10),
		author,
		publisher: author,
		keywords: tags,
	};
	return [
		identity,
		website,
		blog,
		{
			...page,
			mainEntity: { "@id": article["@id"] },
			breadcrumb: { "@id": breadcrumb["@id"] },
		},
		article,
		breadcrumb,
	];
}

export function buildGraph(context: Context): object[] {
	switch (context.type) {
		case "home":
			return [
				identity,
				website,
				{
					...webPage({
						url: home,
						name: SITE_TITLE,
						description: HOME_DESCRIPTION,
					}),
					"@type": "ProfilePage",
					mainEntity: author,
				},
			];
		case "resume":
			return resumeGraph(context.url);
		case "blog-post":
			return articleGraph(context);
		case "blog-index": {
			const breadcrumb = breadcrumbs(writing, "Writing");
			// Link to the full article entities on their canonical pages.
			const blogPost = context.posts.map(({ id }) => ({
				"@id": `${writing}${id}/#blogposting`,
			}));
			return [
				identity,
				website,
				{ ...blog, blogPost },
				{
					...webPage({
						url: writing,
						name: blog.name,
						description: BLOG_DESCRIPTION,
					}),
					"@type": "CollectionPage",
					mainEntity: { "@id": BLOG_ID },
					breadcrumb: { "@id": breadcrumb["@id"] },
				},
				breadcrumb,
			];
		}
		default: {
			const breadcrumb = breadcrumbs(context.url, context.name);
			const page = {
				...webPage(context),
				author,
				breadcrumb: { "@id": breadcrumb["@id"] },
			};
			if (context.type === "uses") {
				const items = uses.flatMap(({ items }) => items);
				return [
					identity,
					website,
					{
						...page,
						mainEntity: {
							"@type": "ItemList",
							itemListElement: items.map(({ name, href }, index) => ({
								"@type": "ListItem",
								position: index + 1,
								name,
								url: href,
							})),
						},
					},
					breadcrumb,
				];
			}
			if (context.type === "taste") {
				return [
					identity,
					website,
					{
						...page,
						mainEntity: {
							"@type": "CreativeWork",
							name: context.name,
							description: context.description,
							author,
							inLanguage: "en",
							url: context.url,
						},
					},
					breadcrumb,
				];
			}
			return [identity, website, page, breadcrumb];
		}
	}
}
