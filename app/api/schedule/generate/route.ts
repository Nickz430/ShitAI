import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface GenerateBody {
  org_id: string;
  user_id: string;
  start_date: string;
  end_date: string;
  shift_ids: string[];
  include_all_employees: boolean;
  dept_id?: string | null;
  time_limit_seconds: number;
  name?: string;
}

export async function POST(request: NextRequest) {
  const body: GenerateBody = await request.json();
  const {
    org_id,
    user_id,
    start_date,
    end_date,
    shift_ids,
    include_all_employees,
    dept_id,
    time_limit_seconds,
    name,
  } = body;

  if (!org_id || !user_id || !start_date || !end_date) {
    return NextResponse.json(
      { error: "org_id, user_id, start_date and end_date are required" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  // 1. Validate user is a member of the org
  const { data: member, error: memberError } = await supabase
    .from("organization_members")
    .select("id, role")
    .eq("org_id", org_id)
    .eq("user_id", user_id)
    .single();

  if (memberError || !member) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // 2. Check subscription
  const { data: subscription, error: subError } = await supabase
    .from("subscriptions")
    .select(
      "id, status, plan, generations_used, generations_limit"
    )
    .eq("org_id", org_id)
    .single();

  if (subError || !subscription) {
    return NextResponse.json(
      { error: "subscription_required" },
      { status: 403 }
    );
  }

  const { status, generations_used, generations_limit } = subscription;

  const isActive = status === "active";
  const isTrialingWithQuota =
    status === "trialing" && generations_used < generations_limit;

  if (!isActive && !isTrialingWithQuota) {
    return NextResponse.json(
      { error: "subscription_required" },
      { status: 403 }
    );
  }

  // 3. Create schedule_runs record with status pending
  const { data: run, error: runError } = await supabase
    .from("schedule_runs")
    .insert({
      org_id,
      generated_by: user_id,
      name: name ?? `Schedule ${start_date} – ${end_date}`,
      start_date,
      end_date,
      dept_id: dept_id ?? null,
      status: "pending",
      published: false,
      config: { shift_template_ids: shift_ids, include_all_employees, time_limit_seconds },
    })
    .select()
    .single();

  if (runError || !run) {
    return NextResponse.json(
      { error: runError?.message ?? "Failed to create schedule run" },
      { status: 500 }
    );
  }

  // 4. Increment generations_used
  await supabase
    .from("subscriptions")
    .update({ generations_used: generations_used + 1 })
    .eq("org_id", org_id);

  // 5. Call Python scheduler service — fetch all data needed by solver
  const callbackUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/schedule/callback`;
  const schedulerUrl = `${process.env.SCHEDULER_SERVICE_URL ?? "http://localhost:8000"}/generate`;

  // Fetch data for solver in parallel
  const empQuery = supabase
    .from("employees")
    .select("id, name, email, role_category_id, fte, qualifications")
    .eq("org_id", org_id)
    .eq("is_active", true);
  if (dept_id) empQuery.eq("dept_id", dept_id);

  const [{ data: solverEmployees }, { data: solverShifts }, { data: allRules }, { data: timeOff }, { data: avail }] =
    await Promise.all([
      empQuery,
      supabase
        .from("shift_templates")
        .select("id, name, start_time, end_time, duration_h, is_overnight, color, staffing_requirements(role_category_id, min_count, max_count)")
        .in("id", shift_ids),
      supabase
        .from("global_rules")
        .select("id, rule_type, constraint_type, parameters")
        .eq("org_id", org_id)
        .eq("is_active", true),
      supabase
        .from("time_off")
        .select("employee_id, start_date, end_date")
        .gte("end_date", start_date)
        .lte("start_date", end_date)
        .eq("status", "approved"),
      supabase
        .from("availability")
        .select("employee_id, avail_type, day_of_week, specific_date, preference_level"),
    ]);

  try {
    const schedulerResponse = await fetch(schedulerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.SCHEDULER_SERVICE_SECRET ?? "dev-secret"}`,
      },
      body: JSON.stringify({
        run_id: run.id,
        org_id,
        start_date,
        end_date,
        shift_templates: solverShifts ?? [],
        employees: solverEmployees ?? [],
        rules: allRules ?? [],
        time_off: timeOff ?? [],
        availability: avail ?? [],
        time_limit_seconds: time_limit_seconds ?? 60,
        callback_url: callbackUrl,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!schedulerResponse.ok) {
      console.error(
        "[schedule/generate] Scheduler returned non-OK:",
        schedulerResponse.status
      );
    }
  } catch (err) {
    // Python service is unreachable — log and continue. The job will be polled.
    console.error("[schedule/generate] Scheduler service unreachable:", err);
  }

  // 6. Set run status to running
  const { data: updatedRun, error: updateError } = await supabase
    .from("schedule_runs")
    .update({ status: "running" })
    .eq("id", run.id)
    .select()
    .single();

  if (updateError) {
    console.error(
      "[schedule/generate] Failed to set run to running:",
      updateError
    );
  }

  // 7. Return the schedule_run record immediately (client expects the run directly)
  return NextResponse.json(updatedRun ?? run, { status: 201 });
}
