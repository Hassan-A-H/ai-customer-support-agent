import OpenAI from "openai";
import "dotenv/config";

let client;

export async function generateOpenRouter(messages, tools, { signal } = {}) {
  client ??= new OpenAI({
    baseURL: "https://openrouter.ai/api/v1",
    apiKey: process.env.OPENROUTER_API_KEY,
    maxRetries: 0,
  });

  return await client.chat.completions.create({
    model: "openrouter/free",
    messages,
    tools,
  }, { signal });
}
