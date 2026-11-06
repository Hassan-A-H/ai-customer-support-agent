import test from "node:test";
import assert from "node:assert/strict";
import { rankPolicies } from "./rankPolicies.js";

const chunks = [
  { id: "returns-1", policyId: "returns", title: "Returns", embedding: [1, 0] },
  { id: "returns-2", policyId: "returns", title: "Returns", embedding: [0.9, 0.1] },
  { id: "shipping-1", policyId: "shipping", title: "Shipping", embedding: [0, 1] },
];

test("ranks the expected policy, groups its chunks, and respects topK", () => {
  const results = rankPolicies(chunks, [1, 0], 1, 0.7);
  assert.equal(results.length, 1);
  assert.equal(results[0].policyId, "returns");
  assert.equal(results[0].chunks.length, 2);
});

test("returns no policy below the relevance threshold", () => {
  assert.deepEqual(rankPolicies(chunks, [1, -1], 2, 1), []);
});
