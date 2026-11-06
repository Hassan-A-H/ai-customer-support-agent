/** Convert provider-specific completion shapes into the chat-completion shape
 * consumed by the agent loop. Keep this dependency-free so it can be tested
 * without calling a model provider.
 */
export function normalizeCompletion(response) {
  const candidate = response?.choices?.[0]?.message ?? response?.message;

  if (!candidate && response?.candidates?.[0]?.content?.parts) {
    const parts = response.candidates[0].content.parts;
    const text = parts
      .filter((part) => typeof part.text === "string")
      .map((part) => part.text)
      .join("");
    const toolCalls = parts
      .filter((part) => part.functionCall)
      .map((part, index) => ({
        id: part.functionCall.id ?? `provider-call-${index}`,
        type: "function",
        function: {
          name: part.functionCall.name,
          arguments: JSON.stringify(part.functionCall.args ?? {}),
        },
      }));

    if (text || toolCalls.length) {
      return {
        choices: [{ message: { role: "assistant", content: text, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) } }],
      };
    }
  }

  if (!candidate || typeof candidate !== "object") {
    throw new Error("Provider returned an unsupported completion response.");
  }

  const sourceCalls = candidate.tool_calls ?? candidate.toolCalls ?? [];
  const toolCalls = sourceCalls.map((call, index) => {
    const fn = call.function ?? call;
    const args = fn.arguments ?? fn.args ?? {};
    return {
      id: call.id ?? `provider-call-${index}`,
      type: "function",
      function: {
        name: fn.name,
        arguments: typeof args === "string" ? args : JSON.stringify(args),
      },
    };
  });

  if (toolCalls.some((call) => typeof call.function.name !== "string" || !call.function.name)) {
    throw new Error("Provider returned a tool call without a function name.");
  }

  return {
    ...response,
    choices: [{ ...(response?.choices?.[0] ?? {}), message: {
      role: candidate.role ?? "assistant",
      content: candidate.content ?? candidate.text ?? "",
      ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
    } }],
  };
}
