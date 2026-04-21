import Stripe from "stripe";
import type { PricingPlan } from "@/types";

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2025-02-24.acacia",
});

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "trial",
    name: "Free Trial",
    price: 0,
    period: "month",
    description: "Explore ShiftPilot with no commitment",
    features: [
      "1 schedule generation",
      "Up to 25 employees",
      "1 department",
      "Basic rules engine",
      "Calendar view",
      "Email support",
    ],
    limits: { employees: 25, schedule_runs: 1, departments: 1 },
    cta: "Start Free Trial",
  },
  {
    id: "starter",
    name: "Starter",
    price: 4900,
    period: "month",
    description: "For small teams and clinics",
    features: [
      "10 schedule generations/month",
      "Up to 50 employees",
      "3 departments",
      "Full rules engine",
      "CSV & PDF exports",
      "Email notifications",
      "Priority email support",
    ],
    limits: { employees: 50, schedule_runs: 10, departments: 3 },
    stripe_price_id: process.env.STRIPE_STARTER_PRICE_ID,
    cta: "Start Starter Plan",
  },
  {
    id: "pro",
    name: "Pro",
    price: 12900,
    period: "month",
    description: "For hospitals and multi-department organizations",
    features: [
      "Unlimited schedule generations",
      "Up to 200 employees",
      "Unlimited departments",
      "AI assistant (rule parsing + explanations)",
      "Advanced fairness metrics",
      "CSV, PDF & ICS exports",
      "Staff email notifications",
      "Drag-and-drop manual adjustments",
      "Priority chat support",
    ],
    limits: { employees: 200, schedule_runs: "unlimited", departments: "unlimited" },
    stripe_price_id: process.env.STRIPE_PRO_PRICE_ID,
    highlighted: true,
    cta: "Start Pro Plan",
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: null,
    period: null,
    description: "For large health systems and custom requirements",
    features: [
      "Everything in Pro",
      "Unlimited employees",
      "Custom integrations (EHR, HR systems)",
      "SSO / SAML",
      "Dedicated CSM",
      "SLA guarantees",
      "On-premise option",
    ],
    limits: { employees: "unlimited", schedule_runs: "unlimited", departments: "unlimited" },
    cta: "Contact Sales",
  },
];

export async function createCheckoutSession({
  orgId,
  plan,
  userId,
  email,
}: {
  orgId: string;
  plan: "starter" | "pro";
  userId: string;
  email: string;
}): Promise<string> {
  const pricingPlan = PRICING_PLANS.find((p) => p.id === plan);
  if (!pricingPlan?.stripe_price_id) throw new Error("Invalid plan");

  const session = await stripe.checkout.sessions.create({
    payment_method_types: ["card"],
    mode: "subscription",
    customer_email: email,
    line_items: [{ price: pricingPlan.stripe_price_id, quantity: 1 }],
    success_url: `${process.env.NEXT_PUBLIC_APP_URL}/billing?success=true`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/billing?canceled=true`,
    metadata: { org_id: orgId, user_id: userId, plan },
    subscription_data: { metadata: { org_id: orgId } },
  });

  return session.url!;
}

export async function createPortalSession(customerId: string): Promise<string> {
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${process.env.NEXT_PUBLIC_APP_URL}/billing`,
  });
  return session.url;
}
