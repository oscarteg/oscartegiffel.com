import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import solidJs from "@astrojs/solid-js";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";
import remarkToc from "remark-toc";
import { SITE_URL } from "./src/config";

import { remarkModifiedTime } from "./src/utils";

export default defineConfig({
	site: SITE_URL,
	output: "static",
	server: {
		port: 8080,
		host: "0.0.0.0",
	},
	// Keep legacy URLs in sync with public/_redirects and out of the sitemap.
	redirects: {
		"/principles": "/taste",
		"/vault/[...slug]": "/apps/vault/[...slug]",
		"/mountain-map": "/apps/mountain-map",
		"/village-map": "/apps/village-map",
		"/village-map/v/[id]": "/apps/village-map/v/[id]",
	},
	integrations: [
		mdx({
			drafts: true,
		}),
		sitemap({
			filter: (page) => {
				const { pathname } = new URL(page);
				return (
					!/^\/(principles|vault|mountain-map|village-map)(\/|$)/.test(
						pathname,
					) && !/^\/apps\/(vault|village-map\/v)(\/|$)/.test(pathname)
				);
			},
		}),
		solidJs(),
	],
	markdown: {
		remarkPlugins: [
			remarkModifiedTime,
			remarkMath,
			[remarkToc, { heading: "toc", maxDepth: 3 }],
		],
		rehypePlugins: [rehypeKatex],
		shikiConfig: {
			wrap: true,
			// A muted theme, so code doesn't compete with the single tan accent.
			// The background is overridden to bare paper in global.css.
			theme: "vitesse-light",
		},
	},
	prefetch: false,
	vite: {
		plugins: [tailwindcss()],
	},
});
