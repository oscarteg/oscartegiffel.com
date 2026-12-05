import {
	embedSearchDocuments,
	searchDocuments,
} from "../../features/vault/lib/build-search";
import { loadVaultSnapshot } from "../../features/vault/lib/load";

export async function GET() {
	const vault = await loadVaultSnapshot();
	const documents = await embedSearchDocuments(
		searchDocuments(vault.documents),
	);
	return new Response(JSON.stringify({ revision: vault.revision, documents }), {
		headers: { "Content-Type": "application/json", "X-Robots-Tag": "noindex" },
	});
}
