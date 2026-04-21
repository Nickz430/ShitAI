import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BillingClient } from "@/components/billing/billing-client";
import { PRICING_PLANS } from "@/lib/stripe";

export const metadata = { title: "Billing" };

export default async function BillingPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members").select("org_id, role").eq("user_id", user.id).single();
  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;
  const { data: subscription } = await supabase
    .from("subscriptions").select("*").eq("org_id", orgId).single();

  return (
    <BillingClient
      subscription={subscription}
      orgId={orgId}
      userEmail={user.email!}
      pricingPlans={PRICING_PLANS}
    />
  );
}
