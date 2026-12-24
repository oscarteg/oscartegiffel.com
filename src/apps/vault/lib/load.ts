import { lstat, readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { App, Octokit } from "octokit";
import {
	isPublishedPath,
	prepareDocuments,
	referencedImages,
	type VaultDocument,
	type VaultFile,
} from "./content";

const repository = { owner: "oscarteg", repo: "journal-of-everything" };
const wikiPath = "3-resources/wiki";

let snapshot: ReturnType<typeof loadVault> | undefined;

/** Pages and the search index must use the same immutable snapshot during a build. */
export function loadVaultSnapshot() {
	snapshot ??= loadVault();
	return snapshot;
}

/** Read one immutable snapshot; the installation token can only read this repository. */
export async function loadVault() {
	const files: VaultFile[] = [];
	const images: Record<string, string> = {};
	let documents: VaultDocument[];
	const local = process.env.VAULT_SOURCE_DIR;
	let revision = "local";
	if (local) {
		if (process.env.CF_PAGES)
			throw new Error("VAULT_SOURCE_DIR is only for local development.");
		const snapshotRevision = process.env.VAULT_SOURCE_REVISION;
		if (snapshotRevision !== undefined) {
			if (!/^[a-f0-9]{40}$/.test(snapshotRevision))
				throw new Error("VAULT_SOURCE_REVISION must be a full commit SHA.");
			revision = snapshotRevision;
		}
		const entries = await readdir(local, {
			recursive: true,
			withFileTypes: true,
		});
		for (const entry of entries) {
			const path = join(entry.parentPath, entry.name).slice(
				local.replace(/\/$/, "").length + 1,
			);
			if (entry.isFile() && isPublishedPath(path)) {
				files.push({
					path,
					markdown: await readFile(join(local, path), "utf8"),
				});
			}
		}
		documents = prepareDocuments(files);
		for (const path of referencedImages(documents)) {
			const filename = resolve(local, "../..", path);
			if (
				!(await lstat(dirname(filename))).isDirectory() ||
				!(await lstat(filename)).isFile()
			)
				throw new Error(`Not a regular vault image: ${path}`);
			images[path] = imageData(path, await readFile(filename));
		}
	} else {
		const appId = process.env.VAULT_GITHUB_APP_ID;
		const privateKey = process.env.VAULT_GITHUB_APP_PRIVATE_KEY;
		if (!appId || !privateKey)
			throw new Error(
				"Set VAULT_GITHUB_APP_ID and VAULT_GITHUB_APP_PRIVATE_KEY for CitadelAetheron, or VAULT_SOURCE_DIR for local development.",
			);
		const app = new App({
			appId,
			privateKey: privateKey.replace(/\\n/g, "\n"),
		});
		const installation =
			await app.octokit.rest.apps.getRepoInstallation(repository);
		const { data: token } =
			await app.octokit.rest.apps.createInstallationAccessToken({
				installation_id: installation.data.id,
				repositories: [repository.repo],
				permissions: { contents: "read" },
			});
		const github = new Octokit({ auth: token.token });
		try {
			const { data: commit } = await github.rest.repos.getCommit({
				...repository,
				ref: "main",
			});
			revision = commit.sha;
			let treeSha = commit.commit.tree.sha;
			let attachmentsSha: string | undefined;
			for (const directory of wikiPath.split("/")) {
				const { data } = await github.rest.git.getTree({
					...repository,
					tree_sha: treeSha,
				});
				if (data.truncated)
					throw new Error("GitHub returned an incomplete wiki tree.");
				if (directory === "3-resources")
					attachmentsSha = data.tree.find(
						(entry) => entry.path === "_attachments" && entry.type === "tree",
					)?.sha;
				const tree = data.tree.find(
					(entry) => entry.path === directory && entry.type === "tree",
				);
				if (!tree?.sha) throw new Error(`Missing wiki directory: ${directory}`);
				treeSha = tree.sha;
			}
			const { data } = await github.rest.git.getTree({
				...repository,
				tree_sha: treeSha,
				recursive: "1",
			});
			if (data.truncated)
				throw new Error("GitHub returned an incomplete wiki tree.");
			const approved = data.tree.filter(
				(entry) =>
					entry.type === "blob" &&
					entry.mode === "100644" &&
					entry.path &&
					isPublishedPath(entry.path),
			);
			for (let start = 0; start < approved.length; start += 6) {
				await Promise.all(
					approved.slice(start, start + 6).map(async (entry) => {
						if (!entry.path || !entry.sha)
							throw new Error("Incomplete wiki tree entry.");
						const { data: blob } = await github.rest.git.getBlob({
							...repository,
							file_sha: entry.sha,
						});
						if (blob.encoding !== "base64")
							throw new Error("Unsupported wiki encoding.");
						files.push({
							path: entry.path,
							markdown: Buffer.from(blob.content, "base64").toString("utf8"),
						});
					}),
				);
			}
			documents = prepareDocuments(files);
			const paths = referencedImages(documents);
			if (paths.size) {
				if (!attachmentsSha) throw new Error("Missing vault attachments.");
				const { data: attachments } = await github.rest.git.getTree({
					...repository,
					tree_sha: attachmentsSha,
				});
				if (attachments.truncated)
					throw new Error("GitHub returned an incomplete attachment tree.");
				for (const path of paths) {
					const entry = attachments.tree.find(
						(entry) =>
							`_attachments/${entry.path}` === path &&
							entry.type === "blob" &&
							entry.mode === "100644",
					);
					if (!entry?.sha)
						throw new Error(`Missing regular vault image: ${path}`);
					const { data: blob } = await github.rest.git.getBlob({
						...repository,
						file_sha: entry.sha,
					});
					if (blob.encoding !== "base64")
						throw new Error("Unsupported image encoding.");
					images[path] = imageData(path, Buffer.from(blob.content, "base64"));
				}
			}
		} finally {
			await github.request("DELETE /installation/token");
		}
	}
	return { revision, documents, images };
}

function imageData(path: string, bytes: Buffer) {
	const extension = path.split(".").at(-1)?.toLowerCase();
	const mime =
		extension === "png" &&
		bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
			? "image/png"
			: (extension === "jpg" || extension === "jpeg") &&
					bytes.subarray(0, 3).toString("hex") === "ffd8ff"
				? "image/jpeg"
				: extension === "webp" &&
						bytes.subarray(0, 4).toString() === "RIFF" &&
						bytes.subarray(8, 12).toString() === "WEBP"
					? "image/webp"
					: undefined;
	if (!mime) throw new Error(`Invalid raster image: ${path}`);
	return `data:${mime};base64,${bytes.toString("base64")}`;
}
