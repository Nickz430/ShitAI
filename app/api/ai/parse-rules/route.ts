import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateStructuredJson, getLlmConfig } from "@/lib/ai/llm";

const SUPPORTED_RULE_TYPES = [
  "max_hours_week",
  "max_hours_month",
  "min_hours_month",
  "max_shifts_week",
  "max_shifts_month",
  "min_shifts_month",
  "min_rest_hours",
  "max_consecutive_days",
  "min_coverage",
  "max_coverage",
  "no_night_shifts",
  "only_morning",
  "only_evening",
  "only_night",
  "weekend_off",
  "weekday_only",
  "required_qualification",
  "max_night_shifts_month",
  "custom",
] as const;

const SYSTEM_PROMPT = `You are a scheduling constraints expert for a staff scheduling application called ShiftPilot.

Parse the user's natural-language description of scheduling rules into structured JSON that can be stored by the application.

Return exactly this JSON structure:
{
  "rules": [
    {
      "rule_type": "one supported rule type",
      "constraint_type": "hard|soft",
      "scope": "global|category|employee",
      "name": "short human label (max 50 chars)",
      "description": "one sentence explanation",
      "parameters": { "value": 60 },
      "target_hint": "name of role or person this applies to, or null",
      "target_id": "matching employee or role id, or null",
      "supported_by_solver": true,
      "requires_manual_review": false,
      "confidence": 0.95
    }
  ],
  "explanation": "clear explanation of what rules were found and any assumptions made",
  "ambiguities": ["list of things that were unclear"]
}

Rules:
- Use only the supported rule types provided in the user context.
- Use constraint_type "hard" for rules that must be strictly enforced.
- Use constraint_type "soft" only for preferences or best-effort requests.
- Prefer supported structured rules over "custom". Use "custom" only when the request cannot be represented safely.
- If the rule refers to a person or role, choose target_id only from the provided organization context.
- Set supported_by_solver to false and requires_manual_review to true for any custom or ambiguous rule.
- Be conservative. If something is ambiguous, mention it in ambiguities.
- Return JSON only.`;

interface ParsedRuleResponse {
  rules: Array<{
    rule_type: string;
    constraint_type: "hard" | "soft";
    scope: "global" | "category" | "employee";
    name: string;
    description: string;
    parameters: Record<string, unknown>;
    target_hint?: string | null;
    target_id?: string | null;
    supported_by_solver?: boolean;
    requires_manual_review?: boolean;
    confidence: number;
  }>;
  explanation: string;
  ambiguities: string[];
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { text, org_id } = await request.json();
  if (!text?.trim()) {
    return NextResponse.json({ error: "Missing text" }, { status: 400 });
  }

  const llmConfig = getLlmConfig();
  const [employeesResult, rolesResult] = org_id
    ? await Promise.all([
        supabase
          .from("employees")
          .select("id, name, role_category_id")
          .eq("org_id", org_id)
          .eq("is_active", true)
          .order("name"),
        supabase
          .from("role_categories")
          .select("id, name")
          .eq("org_id", org_id)
          .eq("is_active", true)
          .order("sort_order"),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  const orgContext = {
    roles: (rolesResult.data ?? []).map((role) => ({
      id: role.id,
      name: role.name,
    })),
    employees: (employeesResult.data ?? []).map((employee) => ({
      id: employee.id,
      name: employee.name,
      role_category_id: employee.role_category_id,
    })),
  };

  if (!llmConfig.configured) {
    return NextResponse.json({
      rules: [],
      explanation:
        "LLM parsing is wired into the app, but no API key is configured yet. Add ANTHROPIC_API_KEY to enable live rule parsing.",
      ambiguities: ["ANTHROPIC_API_KEY is not set in the environment."],
      provider: llmConfig,
    });
  }

  try {
    const { data, provider } = await generateStructuredJson<ParsedRuleResponse>({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: JSON.stringify(
        {
          user_text: text,
          supported_rule_types: SUPPORTED_RULE_TYPES,
          organization_context: orgContext,
        },
        null,
        2
      ),
      maxTokens: 1800,
    });

    const normalizedRules = (data.rules ?? []).map((rule) => ({
      ...rule,
      target_hint: rule.target_hint ?? null,
      target_id: rule.scope === "global" ? null : rule.target_id ?? null,
      supported_by_solver:
        rule.supported_by_solver ?? rule.rule_type !== "custom",
      requires_manual_review:
        rule.requires_manual_review ?? rule.rule_type === "custom",
      confidence:
        typeof rule.confidence === "number"
          ? Math.max(0, Math.min(1, rule.confidence))
          : 0.5,
    }));

    return NextResponse.json({
      rules: normalizedRules,
      explanation: data.explanation ?? "",
      ambiguities: data.ambiguities ?? [],
      provider,
    });
  } catch (error) {
    console.error("AI parse error:", error);
    return NextResponse.json({
      rules: [],
      explanation: `Could not parse rules: ${String(error)}`,
      ambiguities: ["Parse failed"],
      provider: llmConfig,
    });
  }
}
