import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

type RuleScope = "global" | "category" | "employee";

function tableForScope(scope: RuleScope): string {
  switch (scope) {
    case "global":
      return "global_rules";
    case "category":
      return "category_rules";
    case "employee":
      return "employee_rules";
  }
}

function buildInsertPayload(body: RuleBody) {
  const base = {
    org_id: body.org_id,
    name: body.name,
    rule_type: body.rule_type,
    constraint_type: body.constraint_type,
    parameters: body.parameters ?? {},
    description: body.description ?? null,
    is_active: body.is_active ?? true,
  };

  if (body.scope === "category") {
    return { ...base, role_category_id: body.target_id ?? null };
  }
  if (body.scope === "employee") {
    return { ...base, employee_id: body.target_id ?? null };
  }
  return base;
}

interface RuleBody {
  id?: string;
  org_id: string;
  scope: RuleScope;
  name: string;
  rule_type: string;
  constraint_type: "hard" | "soft";
  parameters?: { value?: number; [key: string]: unknown };
  description?: string;
  target_id?: string;
  is_active?: boolean;
}

async function validateOrgMembership(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string
): Promise<boolean> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;

  const { data, error } = await supabase
    .from("organization_members")
    .select("id")
    .eq("org_id", orgId)
    .eq("user_id", user.id)
    .single();

  return !error && !!data;
}

// GET /api/rules?scope=global&org_id=xxx
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") as RuleScope | null;
  const org_id = searchParams.get("org_id");

  if (!scope || !org_id) {
    return NextResponse.json(
      { error: "scope and org_id are required" },
      { status: 400 }
    );
  }

  if (!["global", "category", "employee"].includes(scope)) {
    return NextResponse.json({ error: "invalid scope" }, { status: 400 });
  }

  const supabase = await createClient();
  const table = tableForScope(scope);

  const { data, error } = await supabase
    .from(table)
    .select("*")
    .eq("org_id", org_id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}

// POST /api/rules
export async function POST(request: NextRequest) {
  const body: RuleBody = await request.json();
  const { org_id, scope } = body;

  if (!org_id || !scope) {
    return NextResponse.json(
      { error: "org_id and scope are required" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const isMember = await validateOrgMembership(supabase, org_id);
  if (!isMember) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const table = tableForScope(scope);
  const payload = buildInsertPayload(body);

  const { data, error } = await supabase.from(table).insert(payload).select().single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data }, { status: 201 });
}

// PATCH /api/rules
export async function PATCH(request: NextRequest) {
  const body: RuleBody = await request.json();
  const { id, org_id, scope } = body;

  if (!id || !org_id || !scope) {
    return NextResponse.json(
      { error: "id, org_id and scope are required" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const isMember = await validateOrgMembership(supabase, org_id);
  if (!isMember) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const table = tableForScope(scope);
  const payload = buildInsertPayload(body);

  const { data, error } = await supabase
    .from(table)
    .update(payload)
    .eq("id", id)
    .eq("org_id", org_id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}

// DELETE /api/rules?id=xxx&scope=global&org_id=xxx
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const scope = searchParams.get("scope") as RuleScope | null;
  const org_id = searchParams.get("org_id");

  if (!id || !scope || !org_id) {
    return NextResponse.json(
      { error: "id, scope and org_id are required" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const isMember = await validateOrgMembership(supabase, org_id);
  if (!isMember) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const table = tableForScope(scope);

  const { error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .eq("org_id", org_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
