import OpenAI from "openai";
import "dotenv/config";

let client;

export async function generateGemini(messages, tools, { signal } = {}) {
  client ??= new OpenAI({
    apiKey: process.env.GEMINI_API_KEY,
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    maxRetries: 0,
  });

  return await client.chat.completions.create({
    model: "gemini-3.8-flash",
    messages,
    tools,
  }, { signal });
}
