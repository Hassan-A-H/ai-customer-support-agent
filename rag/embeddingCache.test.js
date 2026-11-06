import test from "node:test";
import assert from "node:assert/strict";
import { createEmbeddingCache } from "./embeddingCache.js";

test("reuses exact query embeddings and evicts least recently used entries", async () => {
  let calls = 0;
  const cached = createEmbeddingCache(async (text) => { calls++; return [text]; }, 2);
  await cached("returns");
  await cached("returns");
  await cached("shipping");
  await cached("returns");
  await cached("refund");
  await cached("shipping");
  assert.equal(calls, 4);
});

test("does not cache failed embedding requests", async () => {
  let calls = 0;
  const cached = createEmbeddingCache(async () => { calls++; throw new Error("offline"); });
  await assert.rejects(cached("query"), /offline/);
  await assert.rejects(cached("query"), /offline/);
  assert.equal(calls, 2);
});
