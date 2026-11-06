import test from "node:test";
import assert from "node:assert/strict";
import { generateWithFallback } from "./generate.js";

const completion = { choices: [{ message: { role: "assistant", content: "ready" } }] };

test("retries a transient provider error and returns a normalized completion", async () => {
  let calls = 0;
  const result = await generateWithFallback([], [], {
    providers: [{ name: "primary", generate: async () => {
      calls++;
      if (calls === 1) throw Object.assign(new Error("rate limited"), { status: 429 });
      return completion;
    } }],
    timeoutMs: 100,
  });
  assert.equal(calls, 2);
  assert.equal(result.choices[0].message.content, "ready");
});

test("falls back to the next provider after a non-retryable response error", async () => {
  const calls = [];
  const result = await generateWithFallback([], [], {
    providers: [
      { name: "primary", generate: async () => { calls.push("primary"); throw Object.assign(new Error("bad request"), { status: 400 }); } },
      { name: "backup", generate: async () => { calls.push("backup"); return completion; } },
    ],
    timeoutMs: 100,
  });
  assert.deepEqual(calls, ["primary", "backup"]);
  assert.equal(result.choices[0].message.content, "ready");
});

test("times out a hung provider and continues to fallback", async () => {
  const result = await generateWithFallback([], [], {
    providers: [
      { name: "hung", generate: () => new Promise(() => {}) },
      { name: "backup", generate: async () => completion },
    ],
    timeoutMs: 10,
    retries: 0,
  });
  assert.equal(result.choices[0].message.content, "ready");
});
