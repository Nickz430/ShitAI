import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CalendarClient } from "@/components/calendar/calendar-client";

export const metadata = { title: "Schedule Calendar" };

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ run?: string }>;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members").select("org_id, role").eq("user_id", user.id).single();
  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;
  const params = await searchParams;
  const runId = params.run;

  // Fetch available runs
  const { data: runs } = await supabase
    .from("schedule_runs")
    .select("id, name, start_date, end_date, status, published")
    .eq("org_id", orgId)
    .eq("status", "completed")
    .order("created_at", { ascending: false });

  // Fetch assignments for selected run (or most recent)
  const selectedRunId = runId ?? runs?.[0]?.id;
  let assignments: unknown[] = [];

  if (selectedRunId) {
    const { data } = await supabase
      .from("schedule_assignments")
      .select(`
        id, date, start_time, end_time, duration_h, status, is_overnight, notes,
        employees(id, name, email, role_category_id, role_categories(id, name, color)),
        shift_templates(id, name, color, start_time, end_time)
      `)
      .eq("run_id", selectedRunId)
      .neq("status", "removed");
    assignments = data ?? [];
  }

  // Fetch employees and role categories for filters
  const [{ data: employees }, { data: roleCategories }, { data: selectedRun }] = await Promise.all([
    supabase.from("employees").select("id, name, role_category_id").eq("org_id", orgId).eq("is_active", true),
    supabase.from("role_categories").select("id, name, color").eq("org_id", orgId).eq("is_active", true),
    selectedRunId
      ? supabase.from("schedule_runs").select("*").eq("id", selectedRunId).single()
      : Promise.resolve({ data: null }),
  ]);

  return (
    <CalendarClient
      orgId={orgId}
      userRole={membership.role}
      runs={runs ?? []}
      selectedRunId={selectedRunId ?? null}
      selectedRun={selectedRun}
      assignments={assignments as CalendarAssignment[]}
      employees={employees ?? []}
      roleCategories={roleCategories ?? []}
    />
  );
}

export interface CalendarAssignment {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  duration_h: number;
  status: string;
  is_overnight: boolean;
  notes: string | null;
  employees: {
    id: string;
    name: string;
    email: string;
    role_category_id: string | null;
    role_categories: { id: string; name: string; color: string } | null;
  } | null;
  shift_templates: {
    id: string;
    name: string;
    color: string;
    start_time: string;
    end_time: string;
  } | null;
}
