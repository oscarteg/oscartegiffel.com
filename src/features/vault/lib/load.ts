import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { App, Octokit } from "octokit";
import { isPublishedPath, prepareDocuments, type VaultFile } from "./content";

const repository = { owner: "oscarteg", repo: "journal-of-everything" };
const wikiPath = "3-resources/wiki";

/** Read one immutable snapshot; the installation token can only read this repository. */
export async function loadVault() {
	const files: VaultFile[] = [];
	const local = process.env.VAULT_SOURCE_DIR;
	let revision = "local";
	if (local) {
		if (process.env.CF_PAGES)
			throw new Error("VAULT_SOURCE_DIR is only for local development.");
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
			for (const directory of wikiPath.split("/")) {
				const { data } = await github.rest.git.getTree({
					...repository,
					tree_sha: treeSha,
				});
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
		} finally {
			await github.request("DELETE /installation/token");
		}
	}
	return { revision, documents: prepareDocuments(files) };
}
