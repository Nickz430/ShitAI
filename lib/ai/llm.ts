import Anthropic from "@anthropic-ai/sdk";

export interface LlmConfig {
  configured: boolean;
  provider: "anthropic" | "none";
  model: string | null;
}

function extractJson(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    return jsonMatch[0];
  }

  throw new Error("No JSON object found in model response");
}

export function getLlmConfig(): LlmConfig {
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      configured: true,
      provider: "anthropic",
      model:
        process.env.LLM_MODEL ||
        process.env.ANTHROPIC_MODEL ||
        "claude-sonnet-4-6",
    };
  }

  return {
    configured: false,
    provider: "none",
    model: null,
  };
}

export async function generateStructuredJson<T>({
  systemPrompt,
  userPrompt,
  maxTokens = 1500,
}: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
}): Promise<{ data: T; provider: LlmConfig }> {
  const config = getLlmConfig();
  if (!config.configured || config.provider !== "anthropic" || !config.model) {
    throw new Error("No LLM provider is configured");
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  const response = await client.messages.create({
    model: config.model,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const textBlocks = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");

  const jsonText = extractJson(textBlocks);
  return {
    data: JSON.parse(jsonText) as T,
    provider: config,
  };
}

export async function generateText({
  systemPrompt,
  userPrompt,
  maxTokens = 1200,
}: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
}): Promise<{ text: string; provider: LlmConfig }> {
  const config = getLlmConfig();
  if (!config.configured || config.provider !== "anthropic" || !config.model) {
    throw new Error("No LLM provider is configured");
  }

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! });
  const response = await client.messages.create({
    model: config.model,
    max_tokens: maxTokens,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });

  const text = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();

  return { text, provider: config };
}
