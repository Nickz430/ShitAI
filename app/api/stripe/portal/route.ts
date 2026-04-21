import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createPortalSession } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { org_id } = await request.json();
  if (!org_id) return NextResponse.json({ error: "Missing org_id" }, { status: 400 });

  // Fetch Stripe customer ID
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("org_id", org_id)
    .single();

  if (!subscription?.stripe_customer_id) {
    return NextResponse.json({ error: "No billing customer found" }, { status: 404 });
  }

  try {
    const url = await createPortalSession(subscription.stripe_customer_id);
    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
