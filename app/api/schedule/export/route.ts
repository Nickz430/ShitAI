import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatDate, formatTime } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  const format = request.nextUrl.searchParams.get("format") ?? "csv";

  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: assignments } = await supabase
    .from("schedule_assignments")
    .select(`
      date, start_time, end_time, duration_h, status,
      employees(name, email, role_categories(name)),
      shift_templates(name)
    `)
    .eq("run_id", id)
    .neq("status", "removed")
    .order("date")
    .order("start_time");

  if (!assignments) return NextResponse.json({ error: "No assignments" }, { status: 404 });

  if (format === "csv") {
    const header = "Date,Employee,Email,Role,Shift,Start,End,Hours\n";
    const rows = assignments.map((a) => {
      const emp = a.employees as unknown as { name: string; email: string; role_categories: { name: string }[] | null } | null;
      const shift = a.shift_templates as unknown as { name: string } | null;
      const roleName = (emp?.role_categories ?? [])[0]?.name ?? "";
      return [
        formatDate(a.date),
        emp?.name ?? "",
        emp?.email ?? "",
        roleName,
        shift?.name ?? "",
        formatTime(a.start_time),
        formatTime(a.end_time),
        a.duration_h.toFixed(1),
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });

    const csv = header + rows.join("\n");
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="schedule-${id}.csv"`,
      },
    });
  }

  return NextResponse.json({ error: "Unsupported format" }, { status: 400 });
}
