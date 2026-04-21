import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const SYSTEM_PROMPT = `You are a scheduling constraints expert for a staff scheduling application called ShiftPilot.

Parse the user's natural-language description of scheduling rules into a structured JSON object.

Return exactly this JSON structure:
{
  "rules": [
    {
      "rule_type": "max_hours_week|max_hours_month|min_rest_hours|max_shifts_month|max_night_shifts_month|no_night_shifts|only_morning|only_evening|weekend_off|weekday_only|min_coverage|custom",
      "constraint_type": "hard|soft",
      "scope": "global|category|employee",
      "name": "short human label (max 50 chars)",
      "description": "one sentence explanation",
      "parameters": { "value": 60 },
      "target_hint": "name of role or person this applies to, or null for global",
      "confidence": 0.95
    }
  ],
  "explanation": "clear explanation of what rules were found and any assumptions made",
  "ambiguities": ["list of things that were unclear"]
}

Rules:
- Use constraint_type "hard" for legal, regulatory, or safety rules (MUST be followed)
- Use constraint_type "soft" for preferences (nice to have)
- Use "parameters": {} if no numeric value applies
- confidence is 0-1 where 1 = very clear rule
- Be conservative: if something is ambiguous, add it to ambiguities
- Do not invent rules not mentioned in the text`;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { text } = await request.json();
  if (!text?.trim()) return NextResponse.json({ error: "Missing text" }, { status: 400 });

  // If no API key, return a mock response so the UI still works
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({
      rules: [
        {
          rule_type: "max_hours_week",
          constraint_type: "hard",
          scope: "global",
          name: "Max 60 hours/week",
          description: "No staff member works more than 60 hours per week",
          parameters: { value: 60 },
          target_hint: null,
          confidence: 0.9,
        },
      ],
      explanation: "AI assistant is not configured (ANTHROPIC_API_KEY missing). This is a sample response. Connect your API key to enable real AI rule parsing.",
      ambiguities: ["ANTHROPIC_API_KEY is not set in environment variables"],
    });
  }

  try {
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-6",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: text }],
    });

    const content = message.content[0];
    if (content.type !== "text") throw new Error("Unexpected response type");

    // Extract JSON from response (may be wrapped in markdown)
    const jsonMatch = content.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON found in response");

    const parsed = JSON.parse(jsonMatch[0]);
    return NextResponse.json(parsed);
  } catch (err) {
    console.error("AI parse error:", err);
    return NextResponse.json({
      rules: [],
      explanation: `Could not parse rules: ${String(err)}`,
      ambiguities: ["Parse failed"],
    });
  }
}
