import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const { orgInfo, departments = [], roleCategories = [], employees = [], globalRules = [], shiftTemplates = [], userId } = body;

  if (!userId || !orgInfo?.name) {
    return NextResponse.json({ error: "Missing userId or org name" }, { status: 400 });
  }

  const supabase = await createAdminClient();

  try {
    // 1. Create organization
    const slug = slugify(orgInfo.name) + "-" + Math.random().toString(36).slice(2, 7);
    const { data: org, error: orgError } = await supabase
      .from("organizations")
      .insert({
        name: orgInfo.name,
        slug,
        industry: orgInfo.industry || null,
        timezone: orgInfo.timezone || "UTC",
        tracking_mode: orgInfo.tracking_mode || "both",
        created_by: userId,
        onboarding_done: true,
      })
      .select()
      .single();

    if (orgError || !org) throw new Error(orgError?.message ?? "Failed to create org");

    // 2. Add user as org_admin
    await supabase.from("organization_members").insert({
      org_id: org.id,
      user_id: userId,
      role: "org_admin",
    });

    // 3. Create trial subscription
    await supabase.from("subscriptions").insert({
      org_id: org.id,
      plan: "trial",
      status: "trialing",
      generations_used: 0,
      generations_limit: 1,
    });

    // 4. Create departments
    const deptMap = new Map<string, string>(); // name -> id
    for (const dept of departments) {
      if (!dept.name) continue;
      const { data: d } = await supabase
        .from("departments")
        .insert({ org_id: org.id, name: dept.name, color: dept.color || "#3b82f6", description: dept.description || null })
        .select()
        .single();
      if (d) deptMap.set(dept.name, d.id);
    }

    // 5. Create role categories
    const roleMap = new Map<string, string>(); // name -> id
    for (const role of roleCategories) {
      if (!role.name) continue;
      const deptId = role.dept_name ? deptMap.get(role.dept_name) : null;
      const { data: r } = await supabase
        .from("role_categories")
        .insert({
          org_id: org.id,
          name: role.name,
          color: role.color || "#6366f1",
          qualifications: role.qualifications || [],
          dept_id: deptId || null,
          description: role.description || null,
          sort_order: role.sort_order ?? 0,
        })
        .select()
        .single();
      if (r) roleMap.set(role.name, r.id);
    }

    // 6. Create employees
    for (const emp of employees) {
      if (!emp.name || !emp.email) continue;
      const roleId = emp.role_name ? roleMap.get(emp.role_name) : null;
      const deptId = emp.dept_name ? deptMap.get(emp.dept_name) : null;
      await supabase.from("employees").insert({
        org_id: org.id,
        name: emp.name,
        email: emp.email,
        role_category_id: roleId || null,
        dept_id: deptId || null,
        fte: emp.fte ?? 1.0,
        contract_type: emp.contract_type || null,
        qualifications: emp.qualifications || [],
        is_active: true,
      });
    }

    // 7. Create global rules
    for (const rule of globalRules) {
      if (!rule.name || !rule.rule_type) continue;
      await supabase.from("global_rules").insert({
        org_id: org.id,
        name: rule.name,
        rule_type: rule.rule_type,
        constraint_type: rule.constraint_type || "hard",
        parameters: rule.parameters || {},
        is_active: rule.is_active ?? true,
      });
    }

    // 8. Create shift templates (with staffing requirements)
    for (const tmpl of shiftTemplates) {
      if (!tmpl.name || !tmpl.start_time || !tmpl.end_time) continue;
      const { data: st } = await supabase
        .from("shift_templates")
        .insert({
          org_id: org.id,
          name: tmpl.name,
          start_time: tmpl.start_time,
          end_time: tmpl.end_time,
          duration_h: tmpl.duration_h || 8,
          color: tmpl.color || "#3b82f6",
          is_overnight: tmpl.is_overnight ?? false,
          is_active: true,
        })
        .select()
        .single();

      if (st && tmpl.staffing?.length) {
        for (const req of tmpl.staffing) {
          const roleId = req.role_name ? roleMap.get(req.role_name) : req.role_category_id;
          if (!roleId) continue;
          await supabase.from("staffing_requirements").insert({
            shift_template_id: st.id,
            role_category_id: roleId,
            min_count: req.min_count || 1,
            max_count: req.max_count || null,
          });
        }
      }
    }

    return NextResponse.json({ ok: true, org_id: org.id });
  } catch (err) {
    console.error("Onboarding error:", err);
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
