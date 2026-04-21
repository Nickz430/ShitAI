import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

interface StaffingRequirement {
  role_category_id: string;
  min_count: number;
  max_count: number;
}

interface ShiftBody {
  id?: string;
  org_id: string;
  name: string;
  start_time: string;
  end_time: string;
  duration_h: number;
  color: string;
  dept_id?: string | null;
  is_overnight: boolean;
  is_active: boolean;
  staffing: StaffingRequirement[];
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

// GET /api/shifts?org_id=xxx
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const org_id = searchParams.get("org_id");

  if (!org_id) {
    return NextResponse.json({ error: "org_id is required" }, { status: 400 });
  }

  const supabase = await createClient();

  const { data, error } = await supabase
    .from("shift_templates")
    .select("*, staffing_requirements(*)")
    .eq("org_id", org_id)
    .order("name");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}

// POST /api/shifts
export async function POST(request: NextRequest) {
  const body: ShiftBody = await request.json();
  const { org_id, staffing, ...shiftFields } = body;

  if (!org_id) {
    return NextResponse.json({ error: "org_id is required" }, { status: 400 });
  }

  const supabase = await createClient();

  const isMember = await validateOrgMembership(supabase, org_id);
  if (!isMember) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Upsert shift template
  const { data: shift, error: shiftError } = await supabase
    .from("shift_templates")
    .insert({
      org_id,
      name: shiftFields.name,
      start_time: shiftFields.start_time,
      end_time: shiftFields.end_time,
      duration_h: shiftFields.duration_h,
      color: shiftFields.color,
      dept_id: shiftFields.dept_id ?? null,
      is_overnight: shiftFields.is_overnight,
      is_active: shiftFields.is_active,
    })
    .select()
    .single();

  if (shiftError) {
    return NextResponse.json({ error: shiftError.message }, { status: 500 });
  }

  // Insert staffing requirements
  if (staffing && staffing.length > 0) {
    const staffingRows = staffing.map((s) => ({
      shift_template_id: shift.id,
      role_category_id: s.role_category_id,
      min_count: s.min_count,
      max_count: s.max_count,
    }));

    const { error: staffingError } = await supabase
      .from("staffing_requirements")
      .insert(staffingRows);

    if (staffingError) {
      return NextResponse.json(
        { error: staffingError.message },
        { status: 500 }
      );
    }
  }

  // Return the full shift with staffing
  const { data: result, error: fetchError } = await supabase
    .from("shift_templates")
    .select("*, staffing_requirements(*)")
    .eq("id", shift.id)
    .single();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  return NextResponse.json({ data: result }, { status: 201 });
}

// PATCH /api/shifts
export async function PATCH(request: NextRequest) {
  const body: ShiftBody = await request.json();
  const { id, org_id, staffing, ...shiftFields } = body;

  if (!id || !org_id) {
    return NextResponse.json(
      { error: "id and org_id are required" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const isMember = await validateOrgMembership(supabase, org_id);
  if (!isMember) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Update shift template
  const { error: shiftError } = await supabase
    .from("shift_templates")
    .update({
      name: shiftFields.name,
      start_time: shiftFields.start_time,
      end_time: shiftFields.end_time,
      duration_h: shiftFields.duration_h,
      color: shiftFields.color,
      dept_id: shiftFields.dept_id ?? null,
      is_overnight: shiftFields.is_overnight,
      is_active: shiftFields.is_active,
    })
    .eq("id", id)
    .eq("org_id", org_id);

  if (shiftError) {
    return NextResponse.json({ error: shiftError.message }, { status: 500 });
  }

  // Delete existing staffing requirements and re-insert
  const { error: deleteError } = await supabase
    .from("staffing_requirements")
    .delete()
    .eq("shift_template_id", id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  if (staffing && staffing.length > 0) {
    const staffingRows = staffing.map((s) => ({
      shift_template_id: id,
      role_category_id: s.role_category_id,
      min_count: s.min_count,
      max_count: s.max_count,
    }));

    const { error: staffingError } = await supabase
      .from("staffing_requirements")
      .insert(staffingRows);

    if (staffingError) {
      return NextResponse.json(
        { error: staffingError.message },
        { status: 500 }
      );
    }
  }

  // Return updated shift with staffing
  const { data: result, error: fetchError } = await supabase
    .from("shift_templates")
    .select("*, staffing_requirements(*)")
    .eq("id", id)
    .single();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }

  return NextResponse.json({ data: result });
}

// DELETE /api/shifts?id=xxx&org_id=xxx
export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const org_id = searchParams.get("org_id");

  if (!id || !org_id) {
    return NextResponse.json(
      { error: "id and org_id are required" },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const isMember = await validateOrgMembership(supabase, org_id);
  if (!isMember) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  // Staffing requirements will cascade-delete if FK is set up; delete explicitly to be safe
  await supabase
    .from("staffing_requirements")
    .delete()
    .eq("shift_template_id", id);

  const { error } = await supabase
    .from("shift_templates")
    .delete()
    .eq("id", id)
    .eq("org_id", org_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
