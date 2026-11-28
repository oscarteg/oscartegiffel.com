import { generateKeyPairSync } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadVault } from "./load";

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

describe("wiki snapshot loading", () => {
	it("reads approved local files without following symlinks or allowing a production override", async () => {
		const directory = await mkdtemp(join(tmpdir(), "vault-test-"));
		try {
			await mkdir(join(directory, "ai-engineering/pages"), { recursive: true });
			await writeFile(
				join(directory, "ai-engineering/index.md"),
				"# AI engineering",
			);
			await writeFile(
				join(directory, "ai-engineering/log.md"),
				"PRIVATE JOURNAL",
			);
			await symlink(
				join(directory, "ai-engineering/log.md"),
				join(directory, "ai-engineering/pages/secret.md"),
			);
			vi.stubEnv("VAULT_SOURCE_DIR", directory);
			vi.stubEnv("CF_PAGES", "");
			const vault = await loadVault();
			expect(vault.documents.map((entry) => entry.path)).toEqual([
				"ai-engineering/index.md",
			]);
			vi.stubEnv("CF_PAGES", "1");
			await expect(loadVault()).rejects.toThrow("only for local development");
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	it("requires credentials instead of returning an empty vault", async () => {
		vi.stubEnv("VAULT_SOURCE_DIR", "");
		vi.stubEnv("VAULT_GITHUB_APP_ID", "");
		vi.stubEnv("VAULT_GITHUB_APP_PRIVATE_KEY", "");
		await expect(loadVault()).rejects.toThrow("CitadelAetheron");
	});

	it("scopes and revokes the app token, reads an immutable tree, and fails closed on incomplete content", async () => {
		const { privateKey } = generateKeyPairSync("rsa", {
			modulusLength: 2048,
			privateKeyEncoding: { type: "pkcs8", format: "pem" },
			publicKeyEncoding: { type: "spki", format: "pem" },
		});
		vi.stubEnv("VAULT_SOURCE_DIR", "");
		vi.stubEnv("VAULT_GITHUB_APP_ID", "123");
		vi.stubEnv("VAULT_GITHUB_APP_PRIVATE_KEY", privateKey);
		const requests: Request[] = [];
		let truncated = false;
		vi.stubGlobal(
			"fetch",
			async (input: string | URL | Request, init?: RequestInit) => {
				const request = new Request(input, init);
				requests.push(request);
				const path = new URL(request.url).pathname;
				let response: unknown;
				if (path.endsWith("/installation")) response = { id: 456 };
				else if (path.endsWith("/access_tokens")) {
					expect(await request.json()).toEqual({
						repositories: ["journal-of-everything"],
						permissions: { contents: "read" },
					});
					response = {
						token: "test-installation-token",
						expires_at: new Date(Date.now() + 3600000).toISOString(),
					};
				} else if (path.endsWith("/commits/main"))
					response = {
						sha: "snapshot-sha",
						commit: { tree: { sha: "root-tree" } },
					};
				else if (path.endsWith("/trees/root-tree"))
					response = {
						tree: [
							{ path: "3-resources", type: "tree", sha: "resources-tree" },
						],
					};
				else if (path.endsWith("/trees/resources-tree"))
					response = {
						tree: [{ path: "wiki", type: "tree", sha: "wiki-tree" }],
					};
				else if (path.endsWith("/trees/wiki-tree"))
					response = {
						truncated,
						tree: [
							{
								path: "ai-engineering/index.md",
								type: "blob",
								mode: "100644",
								sha: "public-blob",
							},
							{
								path: "ai-engineering/log.md",
								type: "blob",
								mode: "100644",
								sha: "private-log",
							},
							{
								path: "ai-engineering/sources/talk-raw.md",
								type: "blob",
								mode: "100644",
								sha: "private-raw",
							},
							{
								path: "ai-engineering/pages/link.md",
								type: "blob",
								mode: "120000",
								sha: "symlink",
							},
						],
					};
				else if (path.endsWith("/blobs/public-blob"))
					response = {
						encoding: "base64",
						content: Buffer.from("# AI engineering").toString("base64"),
					};
				else if (path === "/installation/token" && request.method === "DELETE")
					return new Response(null, { status: 204 });
				else
					throw new Error(
						`Unexpected GitHub request: ${request.method} ${path}`,
					);
				return Response.json(response);
			},
		);
		const vault = await loadVault();
		expect(vault.revision).toBe("snapshot-sha");
		expect(vault.documents).toHaveLength(1);
		expect(requests.at(-1)?.method).toBe("DELETE");
		expect(
			requests.filter((request) => request.url.includes("/blobs/")),
		).toHaveLength(1);
		truncated = true;
		await expect(loadVault()).rejects.toThrow("incomplete wiki tree");
		expect(requests.at(-1)?.method).toBe("DELETE");
	});
});
