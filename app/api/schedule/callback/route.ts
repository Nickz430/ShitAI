import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  // Verify shared secret
  const auth = request.headers.get("authorization");
  const expected = `Bearer ${process.env.SCHEDULER_SERVICE_SECRET}`;
  if (auth !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { run_id, status, assignments = [], result_summary, infeasibility_report, solver_stats } = body;

  if (!run_id || !status) {
    return NextResponse.json({ error: "Missing run_id or status" }, { status: 400 });
  }

  const supabase = await createAdminClient();

  // Update the run record
  const { error: runError } = await supabase
    .from("schedule_runs")
    .update({
      status,
      result_summary: result_summary ?? null,
      infeasibility_report: infeasibility_report ?? null,
      solver_stats: solver_stats ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", run_id);

  if (runError) {
    console.error("Failed to update schedule_run:", runError);
    return NextResponse.json({ error: runError.message }, { status: 500 });
  }

  // Bulk insert assignments if schedule completed
  if (status === "completed" && assignments.length > 0) {
    const { error: deleteExistingError } = await supabase
      .from("schedule_assignments")
      .delete()
      .eq("run_id", run_id);

    if (deleteExistingError) {
      console.error("Failed to clear existing assignments:", deleteExistingError);
      return NextResponse.json({ error: deleteExistingError.message }, { status: 500 });
    }

    const rows = assignments.map((a: {
      employee_id: string;
      shift_template_id: string;
      date: string;
      start_time: string;
      end_time: string;
      duration_h: number;
      is_overnight?: boolean;
    }) => ({
      run_id,
      employee_id: a.employee_id,
      shift_template_id: a.shift_template_id,
      date: a.date,
      start_time: a.start_time,
      end_time: a.end_time,
      duration_h: a.duration_h,
      is_overnight: a.is_overnight ?? false,
      status: "assigned",
    }));

    const { error: assignError } = await supabase
      .from("schedule_assignments")
      .insert(rows);

    if (assignError) {
      console.error("Failed to insert assignments:", assignError);
      return NextResponse.json({ error: assignError.message }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}
