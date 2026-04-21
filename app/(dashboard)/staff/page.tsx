import { createClient } from "@/lib/supabase/server";
import type { Employee, RoleCategory, Department } from "@/types";
import StaffClient from "./StaffClient";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const supabase = await createClient();

  const [employeesResult, rolesResult, deptsResult] = await Promise.all([
    supabase
      .from("employees")
      .select(
        `
        *,
        role_category:role_categories(id, name, color, qualifications),
        department:departments(id, name, color)
      `
      )
      .order("name"),
    supabase
      .from("role_categories")
      .select("id, name, color, qualifications, is_active")
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("departments")
      .select("id, name, color, is_active")
      .eq("is_active", true)
      .order("name"),
  ]);

  const employees = (employeesResult.data ?? []) as Employee[];
  const roleCategories = (rolesResult.data ?? []) as RoleCategory[];
  const departments = (deptsResult.data ?? []) as Department[];

  return (
    <StaffClient
      initialEmployees={employees}
      roleCategories={roleCategories}
      departments={departments}
    />
  );
}
