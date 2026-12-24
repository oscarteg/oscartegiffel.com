export const SITE_TITLE = "Oscar te Giffel";
export const SITE_DESCRIPTION = "Finding meaning in code, life and humans";
export const SITE_URL = "https://oscartegiffel.com";
export const HOME_DESCRIPTION = `${SITE_TITLE} is a freelance software engineer in Amersfoort, Netherlands. Explore his projects, résumé and writing on TypeScript and software design.`;
export const BLOG_DESCRIPTION = `Essays by ${SITE_TITLE} on TypeScript, React, software architecture, learning and life as a freelance software engineer.`;
export const SITE_LOGO = "/og/home.png";

export const siteMetadata = {
	title: SITE_TITLE,
	description: SITE_DESCRIPTION,
	url: SITE_URL,
	logo: SITE_LOGO,
	devMode: {
		showDraftPages: true,
	},
	socials: [
		{
			name: "GitHub",
			url: "https://github.com/oscarteg",
		},
		{
			name: "Twitter",
			url: "https://twitter.com/oscartegiffel",
		},
		{
			name: "LinkedIn",
			url: "https://www.linkedin.com/in/otegiffel",
		},
	],
	content: {
		workExperience: [
			{
				period: "2023 to present",
				role: "Senior Frontend Developer",
				company: "DPG Media",
				via: "Freelance",
				url: "https://www.dpgmedia.nl",
				description:
					"React migration, shared UI and code reviews across teams.",
				stack: ["React", "Next.js", "TypeScript", "Kotlin"],
			},
			{
				period: "2023",
				role: "Senior Fullstack Developer",
				company: "Polariks",
				via: "via HeadFWD",
				url: "https://polariks.com",
				description: "Frontend and GraphQL for a greenhouse data platform.",
				stack: ["React", "TypeScript", "GraphQL", "NestJS"],
			},
			{
				period: "2021 to 2023",
				role: "Senior Frontend Developer",
				company: "KVK",
				via: "via HeadFWD",
				url: "https://www.kvk.nl",
				description: "Led frontend development for seven government services.",
				stack: ["React", "TypeScript", "Redux", "xState"],
			},
		],
		projects: [
			{
				name: "JustWhisk",
				status: "In development",
				images: [
					"/images/projects/justwhisk.webp",
					"/images/projects/justwhisk-2.webp",
				],
				description: "Online recipes and family favourites, in one place.",
				stack: ["TanStack Start", "React", "Convex", "TypeScript"],
				url: "https://justwhisk.com",
			},
			{
				name: "Blackjack Learner",
				status: "In development",
				images: [
					"/images/projects/blackjacklearner.webp",
					"/images/projects/blackjacklearner-2.webp",
				],
				description: "Practise basic strategy and card counting.",
				stack: ["SolidJS", "TypeScript"],
				url: "https://blackjack.oscartegiffel.com/",
			},
		],
	},
} as const;

export type UseItem = {
	name: string;
	description?: string;
	href?: string;
};

export type UseCategory = {
	title: string;
	items: UseItem[];
};

export const uses: UseCategory[] = [
	{
		title: "Editor & Terminal",
		items: [
			{ name: "Ghostty", description: "Terminal." },
			{
				name: "Neovim, Visual Studio Code, IntelliJ",
				description: "Editors, depending on the job.",
			},
			{ name: "Berkeley Mono", description: "Font." },
			{
				name: "Koda",
				description: "Neovim theme.",
				href: "https://github.com/oskarnurm/koda.nvim",
			},
		],
	},
	{
		title: "Development Workflow",
		items: [
			{
				name: "tmux + Neovim",
				description: "My setup and dotfiles.",
				href: "https://github.com/oscarteg/dotfiles",
			},
		],
	},
	{
		title: "Teaching Tools",
		items: [
			{ name: "Presentify", href: "https://presentify.app/" },
			{ name: "Excalidraw", href: "https://excalidraw.com" },
		],
	},
	{
		title: "macOS Apps",
		items: [
			{ name: "Linear", href: "https://linear.app/" },
			{
				name: "Aerospace",
				description: "Tiling window manager.",
				href: "https://nikitabobko.github.io/aerospace/guide",
			},
			{ name: "Raycast" },
			{ name: "Day One" },
			{ name: "Things" },
			{ name: "Habitify" },
			{ name: "Obsidian", href: "https://obsidian.md/" },
		],
	},
	{
		title: "Daily Process",
		items: [
			{
				name: "Things",
				description: "Task capture and weekly reviews.",
			},
			{
				name: "Day One",
				description: "Morning and evening journal.",
			},
		],
	},
	{
		title: "Learning Workflow",
		items: [
			{
				name: "Anki",
				description: "Flashcards for language learning.",
			},
			{
				name: "Obsidian",
				description: "Notes.",
			},
			{ name: "Habitify", description: "Building new skills." },
		],
	},
	{
		title: "Gear",
		items: [
			{
				name: "Arc'teryx Mantis 26",
				description: "Daily backpack.",
				href: "https://arcteryx.com/products/mantis-26-backpack",
			},
			{
				name: "Bellroy Tech Kit Compact",
				description: "Cable case.",
				href: "https://www.bellroy.com/tech-kit",
			},
		],
	},
	{
		title: "Cable pouch",
		items: [
			{ name: "Apple MagSafe Duo Charger" },
			{ name: "UGREEN 4-in-1 GaN charger", description: "100 W." },
			{ name: "UGREEN Nexode power bank", description: "25,000 mAh, 200 W." },
			{ name: "SanDisk USB stick", description: "256 GB." },
			{ name: "UGREEN USB-C cable", description: "240 W, 1 m." },
			{ name: "UGREEN USB-C charging cable", description: "2 m." },
			{ name: "USB-C to USB-A cable" },
			{ name: "OWC Thunderbolt 4 cable" },
			{ name: "USB-A to micro-USB cable" },
			{ name: "USB-C to MagSafe 3 cable" },
		],
	},
	{
		title: "Accessories",
		items: [
			{ name: "iPhone 15 Pro" },
			{ name: 'iPad Pro 11"' },
			{ name: "Apple Watch 5" },
			{ name: "AirPods Pro 3" },
		],
	},
	{
		title: "Workstation",
		items: [
			{ name: "MacBook Pro M4 16-inch 2024" },
			{
				name: "UGREEN Revodok Max 213",
				description:
					"13-in-1 Thunderbolt 4 dock with 40 Gbps bandwidth. Supports dual 4K at 60 Hz or a single 8K display.",
			},
			{ name: "LG Ergo 32UN880", description: "Monitor." },
			{ name: "Samsung Odyssey G7 LS32BG700EUXEN", description: "Monitor." },
			{ name: "Keychron Q10" },
			{ name: "Logitech C922 Webcam" },
			{ name: "Wacom Intuos M" },
			{ name: "Logitech MX Master 3" },
			{ name: "Herman Miller Aeron Chair" },
			{ name: "Shure MV6", description: "USB gaming microphone." },
			{
				name: "PC",
				description: "Full parts list on PCPartPicker.",
				href: "https://pcpartpicker.com/list/sNkNN6",
			},
		],
	},
];
