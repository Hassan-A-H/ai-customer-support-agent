import test from "node:test";
import assert from "node:assert/strict";
import { cosineSimilarity } from "./similarity.js";

test("cosine similarity is 1 for identical non-zero vectors", () => {
  assert.equal(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
});

test("cosine similarity is 0 for orthogonal vectors", () => {
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
});

test("cosine similarity returns 0 when either vector is zero", () => {
  assert.equal(cosineSimilarity([0, 0], [1, 2]), 0);
  assert.equal(cosineSimilarity([1, 2], [0, 0]), 0);
});

test("cosine similarity rejects vectors with different dimensions", () => {
  assert.throws(
    () => cosineSimilarity([1, 2], [1]),
    /Vectors must have the same dimensions\./,
  );
});
