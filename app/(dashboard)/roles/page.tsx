import { createClient } from "@/lib/supabase/server";
import type { RoleCategory, Department } from "@/types";
import RolesClient from "./RolesClient";

export const dynamic = "force-dynamic";

interface RoleCategoryWithCount extends RoleCategory {
  employee_count: number;
}

interface DepartmentWithRoles extends Department {
  roles: RoleCategory[];
}

export default async function RolesPage() {
  const supabase = await createClient();

  // Fetch role categories with joined department
  const { data: rolesRaw } = await supabase
    .from("role_categories")
    .select("*, department:departments(id, name, color)")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  // Fetch employee counts per role category
  const { data: countRows } = await supabase
    .from("employees")
    .select("role_category_id")
    .eq("is_active", true);

  const countMap: Record<string, number> = {};
  for (const row of countRows ?? []) {
    if (row.role_category_id) {
      countMap[row.role_category_id] = (countMap[row.role_category_id] ?? 0) + 1;
    }
  }

  const roles: RoleCategoryWithCount[] = (rolesRaw ?? []).map((r) => ({
    ...(r as RoleCategory),
    employee_count: countMap[r.id] ?? 0,
  }));

  // Fetch departments for the overview section
  const { data: deptsRaw } = await supabase
    .from("departments")
    .select("*")
    .eq("is_active", true)
    .order("name");

  const departments: DepartmentWithRoles[] = (deptsRaw ?? []).map((dept) => ({
    ...(dept as Department),
    roles: roles.filter((r) => r.dept_id === dept.id),
  }));

  // Roles without a department
  const unassignedRoles = roles.filter((r) => !r.dept_id);

  return (
    <RolesClient
      initialRoles={roles}
      departments={departments}
      unassignedRoles={unassignedRoles}
    />
  );
}
