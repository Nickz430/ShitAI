import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ShiftsClient } from "@/components/schedule/shifts-client";

export const metadata = { title: "Shift Templates" };

export default async function ShiftsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members").select("org_id, role").eq("user_id", user.id).single();
  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;
  const [{ data: shifts }, { data: departments }, { data: roles }] = await Promise.all([
    supabase.from("shift_templates")
      .select("*, staffing_requirements(*, role_categories(id,name,color))")
      .eq("org_id", orgId).order("start_time"),
    supabase.from("departments").select("id,name,color").eq("org_id", orgId).eq("is_active", true),
    supabase.from("role_categories").select("id,name,color").eq("org_id", orgId).eq("is_active", true),
  ]);

  return (
    <ShiftsClient
      orgId={orgId}
      userRole={membership.role}
      shifts={shifts ?? []}
      departments={departments ?? []}
      roleCategories={roles ?? []}
    />
  );
}
