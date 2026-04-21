import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AvailabilityClient } from "@/components/staff/availability-client";

export const metadata = { title: "Availability" };

export default async function AvailabilityPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members").select("org_id, role").eq("user_id", user.id).single();
  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;

  const { data: employees } = await supabase
    .from("employees")
    .select("id, name, email, role_categories(name, color)")
    .eq("org_id", orgId).eq("is_active", true).order("name");

  const [{ data: timeOff }, { data: availability }] = await Promise.all([
    supabase.from("time_off")
      .select("*, employees(name)")
      .eq("employees.org_id", orgId)
      .gte("end_date", new Date().toISOString().split("T")[0])
      .order("start_date").limit(50),
    supabase.from("availability")
      .select("*")
      .in("employee_id", (employees ?? []).map((e: { id: string }) => e.id)),
  ]);

  return (
    <AvailabilityClient
      orgId={orgId}
      userRole={membership.role}
      employees={(employees ?? []) as unknown as Parameters<typeof AvailabilityClient>[0]["employees"]}
      timeOff={timeOff ?? []}
      availability={availability ?? []}
    />
  );
}
