import { cosineSimilarity } from "./similarity.js";

export function rankPolicies(chunks, queryEmbedding, topK = 2, minSimilarity = 0.6) {
  const policyGroups = new Map();

  for (const chunk of chunks) {
    const similarity = cosineSimilarity(queryEmbedding, chunk.embedding);
    if (similarity < minSimilarity) continue;

    if (!policyGroups.has(chunk.policyId)) {
      policyGroups.set(chunk.policyId, {
        policyId: chunk.policyId,
        title: chunk.title,
        chunks: [],
      });
    }
    policyGroups.get(chunk.policyId).chunks.push({ ...chunk, similarity });
  }

  const policies = Array.from(policyGroups.values());
  for (const policy of policies) {
    policy.chunks.sort((a, b) => b.similarity - a.similarity);
    policy.score = policy.chunks[0].similarity;
  }
  policies.sort((a, b) => b.score - a.score);
  return policies.slice(0, topK);
}
