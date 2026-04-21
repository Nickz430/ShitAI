"use client";

import { useState } from "react";
import {
  CreditCard, CheckCircle2, AlertTriangle, ExternalLink,
  Zap, Shield, BarChart3, ArrowRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { formatDate, cn } from "@/lib/utils";
import type { Subscription, PricingPlan } from "@/types";

interface BillingClientProps {
  subscription: Subscription | null;
  orgId: string;
  userEmail: string;
  pricingPlans: PricingPlan[];
}

export function BillingClient({ subscription, orgId, userEmail, pricingPlans }: BillingClientProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const { toast } = useToast();

  const currentPlan = pricingPlans.find((p) => p.id === subscription?.plan);
  const isActive = subscription?.status === "active";
  const isTrial = subscription?.status === "trialing";

  async function handleUpgrade(plan: string) {
    setLoading(plan);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ org_id: orgId, plan, email: userEmail }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { url } = await res.json();
      window.location.href = url;
    } catch (err) {
      toast({ title: "Error", description: String(err), variant: "destructive" });
    } finally {
      setLoading(null);
    }
  }

  async function handleManage() {
    setLoading("portal");
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ org_id: orgId }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { url } = await res.json();
      window.location.href = url;
    } catch (err) {
      toast({ title: "Error opening billing portal", description: String(err), variant: "destructive" });
    } finally {
      setLoading(null);
    }
  }

  const statusConfig = {
    active:   { label: "Active",        class: "bg-green-50 text-green-700 border-green-200" },
    trialing: { label: "Free trial",    class: "bg-yellow-50 text-yellow-700 border-yellow-200" },
    canceled: { label: "Canceled",      class: "bg-red-50 text-red-700 border-red-200" },
    past_due: { label: "Payment issue", class: "bg-red-50 text-red-700 border-red-200" },
    inactive: { label: "Inactive",      class: "bg-gray-100 text-gray-600" },
  } as const;

  const status = statusConfig[subscription?.status as keyof typeof statusConfig] ?? statusConfig.inactive;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Billing & Subscription</h1>
        <p className="text-sm text-gray-500 mt-0.5">Manage your plan and payment details.</p>
      </div>

      {/* Current plan card */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-base">Current plan</CardTitle>
              <CardDescription>
                {currentPlan?.name ?? "Free Trial"} · {currentPlan?.description}
              </CardDescription>
            </div>
            <Badge className={cn("border", status.class)}>{status.label}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Employees</p>
              <p className="font-semibold">{currentPlan?.limits.employees === "unlimited" ? "Unlimited" : currentPlan?.limits.employees ?? 25}</p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Generations left</p>
              <p className="font-semibold">
                {subscription?.generations_limit === -1
                  ? "Unlimited"
                  : Math.max(0, (subscription?.generations_limit ?? 1) - (subscription?.generations_used ?? 0))}
              </p>
            </div>
            <div className="rounded-lg bg-gray-50 p-3">
              <p className="text-xs text-gray-500">Renews</p>
              <p className="font-semibold">
                {subscription?.current_period_end
                  ? formatDate(subscription.current_period_end)
                  : "N/A"}
              </p>
            </div>
          </div>

          {subscription?.cancel_at_period_end && (
            <div className="rounded-lg bg-orange-50 border border-orange-200 p-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-orange-500 shrink-0" />
              <p className="text-sm text-orange-700">
                Your plan will cancel on {formatDate(subscription.current_period_end!)}. Reactivate to keep access.
              </p>
            </div>
          )}

          {isActive && subscription?.stripe_customer_id && (
            <Button variant="outline" onClick={handleManage} disabled={loading === "portal"}>
              <ExternalLink className="mr-2 h-4 w-4" />
              {loading === "portal" ? "Opening…" : "Manage subscription"}
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Pricing plans */}
      {!isActive && (
        <>
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">Upgrade your plan</h2>
            <p className="text-sm text-gray-500">Get more schedule generations, employees, and AI features.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            {pricingPlans.filter((p) => p.id !== "trial").map((plan) => {
              const isCurrent = plan.id === subscription?.plan;
              const isHighlighted = plan.highlighted;
              return (
                <Card key={plan.id} className={cn(
                  "relative",
                  isHighlighted ? "border-2 border-blue-500 shadow-lg" : "border-gray-100",
                  isCurrent ? "bg-gray-50" : "bg-white"
                )}>
                  {isHighlighted && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <Badge className="bg-blue-600 text-white">Most Popular</Badge>
                    </div>
                  )}
                  <CardContent className="pt-5 pb-5">
                    <div className="mb-4">
                      <h3 className="font-bold text-lg">{plan.name}</h3>
                      <p className="text-sm text-gray-500 mt-0.5">{plan.description}</p>
                      {plan.price !== null ? (
                        <div className="mt-3">
                          <span className="text-3xl font-bold">${plan.price / 100}</span>
                          <span className="text-gray-400">/month</span>
                        </div>
                      ) : (
                        <div className="mt-3 text-xl font-bold">Custom pricing</div>
                      )}
                    </div>
                    <ul className="space-y-1.5 mb-4">
                      {plan.features.slice(0, 4).map((f) => (
                        <li key={f} className="flex items-start gap-1.5 text-xs text-gray-600">
                          <CheckCircle2 className="h-3.5 w-3.5 text-green-500 flex-shrink-0 mt-0.5" />
                          {f}
                        </li>
                      ))}
                    </ul>
                    {isCurrent ? (
                      <Badge className="w-full justify-center py-2 bg-gray-100 text-gray-600">Current plan</Badge>
                    ) : plan.id === "enterprise" ? (
                      <a href="mailto:sales@shiftpilot.app">
                        <Button variant="outline" className="w-full">Contact sales</Button>
                      </a>
                    ) : (
                      <Button
                        className={cn("w-full", isHighlighted ? "bg-blue-600 hover:bg-blue-700" : "")}
                        variant={isHighlighted ? "default" : "outline"}
                        onClick={() => handleUpgrade(plan.id)}
                        disabled={!!loading}
                      >
                        {loading === plan.id ? "Redirecting…" : plan.cta}
                        {!loading && <ArrowRight className="ml-1 h-3.5 w-3.5" />}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* FAQ */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Billing FAQ</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-gray-600">
          <div>
            <p className="font-medium text-gray-900">Can I cancel anytime?</p>
            <p>Yes. Cancel from the billing portal and you keep access until the end of your billing period.</p>
          </div>
          <Separator />
          <div>
            <p className="font-medium text-gray-900">What counts as a schedule generation?</p>
            <p>Each time you run the solver for a date range, it counts as one generation. Viewing or editing an existing schedule does not count.</p>
          </div>
          <Separator />
          <div>
            <p className="font-medium text-gray-900">Do you offer discounts for annual billing?</p>
            <p>Yes — contact <a href="mailto:sales@shiftpilot.app" className="text-blue-600 hover:underline">sales@shiftpilot.app</a> for annual and multi-org pricing.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
