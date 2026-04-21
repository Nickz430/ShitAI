import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendScheduleEmail } from "@/lib/email";
import { formatDate } from "@/lib/utils";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { run_id } = await request.json();
  if (!run_id) return NextResponse.json({ error: "Missing run_id" }, { status: 400 });

  // Fetch run + verify org membership
  const { data: run } = await supabase
    .from("schedule_runs")
    .select("id, org_id, start_date, end_date, published")
    .eq("id", run_id)
    .single();

  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });

  const { data: membership } = await supabase
    .from("organization_members")
    .select("role")
    .eq("org_id", run.org_id)
    .eq("user_id", user.id)
    .single();

  if (!membership || !["org_admin", "scheduler"].includes(membership.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Mark as published
  await supabase
    .from("schedule_runs")
    .update({ published: true })
    .eq("id", run_id);

  // Fetch assignments with employee details
  const { data: assignments } = await supabase
    .from("schedule_assignments")
    .select(`
      date, start_time, end_time, duration_h,
      employees(id, name, email),
      shift_templates(name)
    `)
    .eq("run_id", run_id)
    .neq("status", "removed");

  // Group by employee and send emails
  const byEmployee = new Map<string, { name: string; email: string; shifts: string[] }>();
  for (const a of assignments ?? []) {
    const emp = a.employees as unknown as { id: string; name: string; email: string } | null;
    const shift = a.shift_templates as unknown as { name: string } | null;
    if (!emp) continue;
    if (!byEmployee.has(emp.id)) {
      byEmployee.set(emp.id, { name: emp.name, email: emp.email, shifts: [] });
    }
    byEmployee.get(emp.id)!.shifts.push(
      `${formatDate(a.date, "MMM d (EEE)")}: ${shift?.name ?? ""} ${a.start_time}–${a.end_time}`
    );
  }

  const { data: org } = await supabase
    .from("organizations")
    .select("name")
    .eq("id", run.org_id)
    .single();

  const period = `${formatDate(run.start_date)} – ${formatDate(run.end_date)}`;

  // Fire-and-forget emails
  const emailPromises = Array.from(byEmployee.values()).map(({ name, email, shifts }) => {
    const shiftsHtml = `<ul>${shifts.map((s) => `<li>${s}</li>`).join("")}</ul>`;
    return sendScheduleEmail([email], name, org?.name ?? "Your Organization", period, shiftsHtml).catch(
      (e) => console.error("Email failed for", email, e)
    );
  });

  await Promise.allSettled(emailPromises);

  return NextResponse.json({ ok: true, emails_sent: byEmployee.size });
}
