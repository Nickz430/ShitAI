import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { RulesClient } from "@/components/rules/rules-client";

export const metadata = { title: "Rules" };

export default async function RulesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .single();
  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;

  const [
    { data: globalRules },
    { data: categoryRules },
    { data: employeeRules },
    { data: roleCategories },
    { data: employees },
  ] = await Promise.all([
    supabase.from("global_rules").select("*").eq("org_id", orgId).order("created_at"),
    supabase.from("category_rules")
      .select("*, role_categories(id, name, color)")
      .eq("org_id", orgId).order("created_at"),
    supabase.from("employee_rules")
      .select("*, employees(id, name, email)")
      .eq("org_id", orgId).order("created_at"),
    supabase.from("role_categories").select("id, name, color").eq("org_id", orgId).eq("is_active", true),
    supabase.from("employees").select("id, name, email, role_category_id").eq("org_id", orgId).eq("is_active", true),
  ]);

  return (
    <RulesClient
      orgId={orgId}
      userRole={membership.role}
      globalRules={globalRules ?? []}
      categoryRules={categoryRules ?? []}
      employeeRules={employeeRules ?? []}
      roleCategories={roleCategories ?? []}
      employees={employees ?? []}
    />
  );
}
