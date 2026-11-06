import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCompletion } from "./normalize.js";

test("normalizes a provider function call into the agent's canonical shape", () => {
  const result = normalizeCompletion({ message: { toolCalls: [{ function: { name: "get_order", args: { orderId: "O1001" } } }] } });
  assert.deepEqual(result.choices[0].message.tool_calls[0], {
    id: "provider-call-0",
    type: "function",
    function: { name: "get_order", arguments: '{"orderId":"O1001"}' },
  });
});

test("normalizes Gemini-style text and function-call parts", () => {
  const result = normalizeCompletion({ candidates: [{ content: { parts: [
    { text: "Checking the order." },
    { functionCall: { name: "get_order", args: { orderId: "O1001" } } },
  ] } }] });
  assert.equal(result.choices[0].message.content, "Checking the order.");
  assert.equal(result.choices[0].message.tool_calls[0].function.name, "get_order");
});

test("rejects responses that do not contain an assistant message", () => {
  assert.throws(() => normalizeCompletion({ choices: [] }), /unsupported completion response/);
});
