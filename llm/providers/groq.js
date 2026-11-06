import OpenAI from "openai";
import "dotenv/config";

let client = null;

export async function generateGroq(messages, tools, { signal } = {}) {
  if (!client) {
    if (!process.env.GROQ_API_KEY) {
      throw new Error("GROQ_API_KEY is not configured.");
    }

    client = new OpenAI({
      apiKey: process.env.GROQ_API_KEY,
      baseURL: "https://api.groq.com/openai/v1",
      maxRetries: 0,
    });
  }

  return await client.chat.completions.create({
    model: "openai/gpt-oss-20b",
    messages,
    tools,
  }, { signal });
}
