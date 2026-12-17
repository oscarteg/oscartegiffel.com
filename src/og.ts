/** Static social previews use the same serif, monospace and paper as the site. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import satori from "satori";
import sharp from "sharp";
import { SITE_DESCRIPTION, SITE_TITLE } from "./config";
import { person } from "./content/resume";

export type OgCard =
	| { kind: "home" }
	| { kind: "resume" }
	| { kind: "blog" | "uses" }
	| { kind: "post"; title: string; description: string; date: string }
	| { kind: "taste"; edition: string; verses: string };

const WIDTH = 1200;
const HEIGHT = 630;

const paper = "#f6f5f0";
const ink = "#1a1a19";
const body = "#55544f";
const highlight = "#ffda64";

/* Satori's element shape: a plain object tree, no JSX runtime needed. */
type Node = {
	type: string;
	props: {
		style?: Record<string, string | number>;
		children?: Node | Node[] | string;
	};
};

function el(
	type: string,
	style: Record<string, string | number>,
	children?: Node | Node[] | string,
): Node {
	return {
		type,
		props: children === undefined ? { style } : { style, children },
	};
}

function cardCopy(card: OgCard) {
	switch (card.kind) {
		case "home":
			return {
				title: `${SITE_DESCRIPTION}.`,
				label: "Work",
				detail: "Freelance software engineer · Amersfoort",
				date: "",
			};
		case "blog":
			return {
				title: "Writing on software engineering and life",
				label: "Writing",
				detail: "TypeScript · React · Architecture · Learning",
				date: "",
			};
		case "uses":
			return {
				title: "Tools, apps and workflows",
				label: "Uses",
				detail: "Editors · Terminal · Teaching tools · macOS",
				date: "",
			};
		case "resume":
			return {
				title: person.title,
				label: "Résumé",
				detail: person.location,
				date: "",
			};
		case "taste":
			return {
				title: "The Taste Bible",
				label: "Taste",
				detail: card.verses,
				date: card.edition,
			};
		case "post":
			return {
				title: card.title,
				label: "Writing",
				detail: card.description,
				date: card.date,
			};
	}
}

function tree(card: OgCard): Node {
	const { title, label, detail, date } = cardCopy(card);

	return el(
		"div",
		{
			display: "flex",
			flexDirection: "column",
			width: WIDTH,
			height: HEIGHT,
			boxSizing: "border-box",
			padding: "56px 72px",
			background: paper,
			color: ink,
			fontFamily: "NordwandMono",
		},
		[
			el(
				"div",
				{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
				},
				[
					el(
						"span",
						{ fontFamily: "Fraunces", fontSize: 42, letterSpacing: "-0.035em" },
						SITE_TITLE,
					),
					el(
						"span",
						{ fontSize: 21, textDecoration: "underline" },
						"oscartegiffel.com",
					),
				],
			),
			el(
				"div",
				{
					display: "flex",
					flexDirection: "column",
					marginTop: "auto",
					marginBottom: 10,
					background: "white",
					border: "2px solid #1a1a19",
					boxShadow: "7px 7px 0 #1a1a19",
					padding: "36px 40px",
				},
				[
					el(
						"div",
						{
							display: "flex",
							justifyContent: "space-between",
							alignItems: "center",
							fontSize: 20,
						},
						[
							el("span", { background: highlight, padding: "3px 9px" }, label),
							el("span", { color: body }, date),
						],
					),
					el(
						"div",
						{
							fontFamily: "Fraunces",
							fontSize: title.length > 42 ? 60 : 74,
							letterSpacing: "-0.035em",
							lineHeight: 1.07,
							marginTop: 24,
						},
						title,
					),
					...(detail
						? [
								el(
									"div",
									{ fontSize: 23, lineHeight: 1.4, color: body, marginTop: 22 },
									detail,
								),
							]
						: []),
				],
			),
		],
	);
}

// Satori needs static font files. These are instances of the site's two webfonts.
let fonts: Promise<{ name: string; data: Buffer }[]> | undefined;
function loadFonts() {
	fonts ??= Promise.all(
		["Fraunces", "NordwandMono"].map(async (name) => ({
			name,
			data: await readFile(
				resolve(process.cwd(), `src/assets/fonts/${name}.ttf`),
			),
		})),
	);
	return fonts;
}

export async function renderOgCard(card: OgCard): Promise<Buffer> {
	const svg = await satori(tree(card) as never, {
		width: WIDTH,
		height: HEIGHT,
		fonts: await loadFonts(),
	});
	return sharp(Buffer.from(svg), { density: 144 })
		.resize(WIDTH, HEIGHT)
		.png()
		.toBuffer();
}
