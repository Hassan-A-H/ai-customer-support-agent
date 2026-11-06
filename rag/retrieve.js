import fs from "fs/promises";
import { createEmbedding } from "./embeddings.js";
import { createEmbeddingCache } from "./embeddingCache.js";
import { rankPolicies } from "./rankPolicies.js";

const createCachedEmbedding = createEmbeddingCache(createEmbedding);

export async function retrieveRelevantPolicies(
  query,
  topK = 2,
  minSimilarity = 0.6,
) {
  let file;
  try {
    file = await fs.readFile("./data/policyEmbeddings.json", "utf-8");
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("Policy embedding index is missing. Run `node rag/indexDocuments.js` first.");
    }
    throw error;
  }

  const documents = JSON.parse(file);

  // Create an embedding for the user's question after confirming the local
  // document index is available, so a missing index never spends API usage.
  const queryEmbedding = await createCachedEmbedding(query);

  return rankPolicies(documents, queryEmbedding, topK, minSimilarity);
}
