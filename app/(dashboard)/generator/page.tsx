import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { GeneratorClient } from "@/components/schedule/generator-client";

export const metadata = { title: "Generate Schedule" };

export default async function GeneratorPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members").select("org_id, role").eq("user_id", user.id).single();
  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;

  const [
    { data: shifts },
    { data: employees },
    { data: globalRules },
    { data: recentRuns },
    { data: subscription },
    { data: departments },
  ] = await Promise.all([
    supabase.from("shift_templates")
      .select("*, staffing_requirements(*, role_categories(*))")
      .eq("org_id", orgId).eq("is_active", true),
    supabase.from("employees")
      .select("*, role_categories(id,name,color)")
      .eq("org_id", orgId).eq("is_active", true),
    supabase.from("global_rules").select("*").eq("org_id", orgId).eq("is_active", true),
    supabase.from("schedule_runs")
      .select("id, name, start_date, end_date, status, created_at, result_summary")
      .eq("org_id", orgId).order("created_at", { ascending: false }).limit(10),
    supabase.from("subscriptions").select("*").eq("org_id", orgId).single(),
    supabase.from("departments").select("id,name").eq("org_id", orgId).eq("is_active", true),
  ]);

  return (
    <GeneratorClient
      orgId={orgId}
      userId={user.id}
      userRole={membership.role}
      shifts={shifts ?? []}
      employees={employees ?? []}
      globalRules={globalRules ?? []}
      recentRuns={(recentRuns ?? []) as import("@/types").ScheduleRun[]}
      subscription={subscription}
      departments={departments ?? []}
    />
  );
}
