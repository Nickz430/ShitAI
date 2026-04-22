import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generateStructuredJson, getLlmConfig } from "@/lib/ai/llm";

const SYSTEM_PROMPT = `You are an audit assistant for ShiftPilot, a deterministic staff scheduling application.

You are reviewing a generated schedule together with the deterministic solver output. Do not invent hidden violations.
Use the provided facts to:
- summarize whether the run looks operationally safe,
- highlight the most important risks or manual-review items,
- suggest the next corrective actions.

Return exactly this JSON structure:
{
  "summary": "short plain-English summary",
  "high_risk_items": ["important risks"],
  "recommended_actions": ["specific next steps"],
  "manual_review_items": ["items that still need a human check"]
}

Rules:
- Treat deterministic hard-constraint failures as authoritative.
- If warnings mention unsupported or custom rules, surface them prominently.
- Be concise and practical.
- Return JSON only.`;

interface ReviewResponse {
  summary: string;
  high_risk_items: string[];
  recommended_actions: string[];
  manual_review_items: string[];
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { run_id } = await request.json();
  if (!run_id) {
    return NextResponse.json({ error: "Missing run_id" }, { status: 400 });
  }

  const { data: run, error: runError } = await supabase
    .from("schedule_runs")
    .select("id, org_id, name, start_date, end_date, status, result_summary, infeasibility_report, solver_stats, config")
    .eq("id", run_id)
    .single();

  if (runError || !run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 });
  }

  const [{ data: assignments }, { data: globalRules }, { data: categoryRules }, { data: employeeRules }] =
    await Promise.all([
      supabase
        .from("schedule_assignments")
        .select(
          "date, start_time, end_time, duration_h, is_overnight, employees(name), shift_templates(name)"
        )
        .eq("run_id", run_id)
        .neq("status", "removed")
        .order("date")
        .order("start_time"),
      supabase
        .from("global_rules")
        .select("name, rule_type, constraint_type, parameters")
        .eq("org_id", run.org_id)
        .eq("is_active", true),
      supabase
        .from("category_rules")
        .select("name, rule_type, constraint_type, parameters, role_category_id")
        .eq("org_id", run.org_id)
        .eq("is_active", true),
      supabase
        .from("employee_rules")
        .select("name, rule_type, constraint_type, parameters, employee_id")
        .eq("org_id", run.org_id)
        .eq("is_active", true),
    ]);

  const llmConfig = getLlmConfig();
  const fallbackWarnings = Array.isArray((run.result_summary as { warnings?: unknown[] } | null)?.warnings)
    ? ((run.result_summary as { warnings?: string[] }).warnings ?? [])
    : [];
  const fallbackViolations = Array.isArray((run.result_summary as { rule_violations?: unknown[] } | null)?.rule_violations)
    ? ((run.result_summary as { rule_violations?: Array<{ description: string }> }).rule_violations ?? []).map((item) => item.description)
    : [];

  if (!llmConfig.configured) {
    return NextResponse.json({
      summary:
        run.status === "completed"
          ? "Deterministic schedule review is available. Add ANTHROPIC_API_KEY to enable an LLM-written narrative review."
          : "This run did not complete successfully. Review the deterministic infeasibility report first.",
      high_risk_items: [...fallbackWarnings, ...fallbackViolations].slice(0, 5),
      recommended_actions:
        run.status === "completed"
          ? ["Review any warnings or soft-rule violations in the result summary."]
          : ["Resolve the infeasibility report before retrying generation."],
      manual_review_items: fallbackWarnings,
      provider: llmConfig,
      source: "fallback",
    });
  }

  try {
    const compactAssignments = (assignments ?? []).slice(0, 250).map((assignment) => ({
      date: assignment.date,
      start_time: assignment.start_time,
      end_time: assignment.end_time,
      duration_h: assignment.duration_h,
      is_overnight: assignment.is_overnight,
      employee_name:
        (assignment.employees as { name?: string } | null)?.name ?? "Unknown",
      shift_name:
        (assignment.shift_templates as { name?: string } | null)?.name ?? "Unknown",
    }));

    const { data, provider } = await generateStructuredJson<ReviewResponse>({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: JSON.stringify(
        {
          run,
          assignments: compactAssignments,
          active_rules: {
            global: globalRules ?? [],
            category: categoryRules ?? [],
            employee: employeeRules ?? [],
          },
          note: "Assignments may be truncated for token efficiency. Use deterministic result_summary and infeasibility_report as the source of truth.",
        },
        null,
        2
      ),
      maxTokens: 1400,
    });

    return NextResponse.json({
      ...data,
      provider,
      source: "llm",
    });
  } catch (error) {
    console.error("AI schedule review error:", error);
    return NextResponse.json({
      summary: `Schedule review failed: ${String(error)}`,
      high_risk_items: fallbackWarnings,
      recommended_actions: ["Check the LLM provider configuration and retry the review."],
      manual_review_items: fallbackWarnings,
      provider: llmConfig,
      source: "fallback",
    });
  }
}
