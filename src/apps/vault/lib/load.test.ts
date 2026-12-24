import { generateKeyPairSync } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderDocument } from "./content";
import { loadVault } from "./load";

const diagram = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
	"base64",
);

afterEach(() => {
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

describe("wiki snapshot loading", () => {
	it.each(["missing", "symlink", "invalid bytes"])(
		"rejects a referenced image with %s",
		async (failure) => {
			const root = await mkdtemp(join(tmpdir(), "vault-image-boundary-"));
			const directory = join(root, "3-resources/wiki");
			try {
				await mkdir(join(directory, "ai-engineering"), { recursive: true });
				await mkdir(join(root, "_attachments"));
				await writeFile(
					join(directory, "ai-engineering/index.md"),
					"# AI\n\n![Diagram](../../../_attachments/diagram.png)",
				);
				if (failure === "symlink") {
					await writeFile(join(root, "private.png"), diagram);
					await symlink(
						join(root, "private.png"),
						join(root, "_attachments/diagram.png"),
					);
				} else if (failure === "invalid bytes") {
					await writeFile(join(root, "_attachments/diagram.png"), "<svg/>");
				}
				vi.stubEnv("VAULT_SOURCE_DIR", directory);
				vi.stubEnv("CF_PAGES", "");
				await expect(loadVault()).rejects.toThrow(
					failure === "missing"
						? "ENOENT"
						: failure === "symlink"
							? "Not a regular vault image"
							: "Invalid raster image",
				);
			} finally {
				await rm(root, { recursive: true, force: true });
			}
		},
	);

	it("renders a copied diagram from a public summary without publishing raw-only attachments", async () => {
		const root = await mkdtemp(join(tmpdir(), "vault-images-"));
		const directory = join(root, "3-resources/wiki");
		try {
			await mkdir(join(directory, "ai-engineering/sources"), {
				recursive: true,
			});
			await mkdir(join(root, "_attachments"));
			await writeFile(join(root, "_attachments/diagram.png"), diagram);
			await writeFile(
				join(directory, "ai-engineering/sources/article.md"),
				"---\ntype: source-summary\n---\n# Article\n\n![Timeline](../../../../_attachments/diagram.png)",
			);
			await writeFile(
				join(directory, "ai-engineering/sources/article-raw.md"),
				"# Private\n\n![Private](../../../../_attachments/private.png)",
			);
			vi.stubEnv("VAULT_SOURCE_DIR", directory);
			vi.stubEnv("CF_PAGES", "");
			const vault = await loadVault();
			const document = vault.documents[0];
			if (!document) throw new Error("Missing public summary");
			const html = renderDocument(document, vault.documents, vault.images).html;
			expect(html).toContain(
				`src="data:image/png;base64,${diagram.toString("base64")}"`,
			);
			expect(html).toContain('alt="Timeline"');
			expect(Object.keys(vault.images)).toEqual(["_attachments/diagram.png"]);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});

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
			expect(vault.revision).toBe("local");
			const revision = "a".repeat(40);
			vi.stubEnv("VAULT_SOURCE_REVISION", revision);
			expect((await loadVault()).revision).toBe(revision);
			vi.stubEnv("VAULT_SOURCE_REVISION", "main");
			await expect(loadVault()).rejects.toThrow("VAULT_SOURCE_REVISION");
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
							{ path: "_attachments", type: "tree", sha: "attachments-tree" },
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
						content: Buffer.from(
							"# AI engineering\n\n![Timeline](../../../_attachments/diagram.png)",
						).toString("base64"),
					};
				else if (path.endsWith("/trees/attachments-tree"))
					response = {
						tree: [
							{
								path: "diagram.png",
								type: "blob",
								mode: "100644",
								sha: "image-blob",
							},
							{
								path: "private.png",
								type: "blob",
								mode: "100644",
								sha: "private-image",
							},
						],
					};
				else if (path.endsWith("/blobs/image-blob"))
					response = {
						encoding: "base64",
						content: diagram.toString("base64"),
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
		expect(vault.images).toEqual({
			"_attachments/diagram.png": `data:image/png;base64,${diagram.toString("base64")}`,
		});
		expect(requests.at(-1)?.method).toBe("DELETE");
		expect(
			requests.filter((request) => request.url.includes("/blobs/")),
		).toHaveLength(2);
		truncated = true;
		await expect(loadVault()).rejects.toThrow("incomplete wiki tree");
		expect(requests.at(-1)?.method).toBe("DELETE");
	});
});
