import Link from "next/link";
import { CheckCircle2, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PRICING_PLANS } from "@/lib/stripe";
import { cn } from "@/lib/utils";

export const metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Navbar */}
      <header className="border-b border-gray-100">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
              <Calendar className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-gray-900">ShiftPilot</span>
          </Link>
          <div className="flex gap-3">
            <Link href="/login"><Button variant="ghost" size="sm">Sign in</Button></Link>
            <Link href="/signup"><Button size="sm" className="bg-blue-600 hover:bg-blue-700">Start free</Button></Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-20">
        <div className="text-center mb-14">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">Transparent, scalable pricing</h1>
          <p className="text-lg text-gray-600">Start free, no credit card required. Scale as your team grows.</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {PRICING_PLANS.map((plan) => (
            <div key={plan.id} className={cn(
              "rounded-2xl border-2 p-6 relative",
              plan.highlighted ? "border-blue-500 shadow-xl" : "border-gray-100"
            )}>
              {plan.highlighted && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <Badge className="bg-blue-600 text-white px-3">Most Popular</Badge>
                </div>
              )}
              <h2 className="text-xl font-bold text-gray-900">{plan.name}</h2>
              <p className="text-sm text-gray-500 mt-1 mb-4">{plan.description}</p>
              {plan.price !== null ? (
                <div className="mb-6">
                  <span className="text-4xl font-bold">${plan.price / 100}</span>
                  <span className="text-gray-400 text-sm">/mo</span>
                </div>
              ) : (
                <div className="text-2xl font-bold text-gray-900 mb-6">Custom</div>
              )}
              <ul className="space-y-2 mb-6">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                    <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={plan.id === "enterprise" ? "mailto:sales@shiftpilot.app" : "/signup"}>
                <Button className={cn("w-full", plan.highlighted ? "bg-blue-600 hover:bg-blue-700" : "")}
                  variant={plan.highlighted ? "default" : "outline"}>
                  {plan.cta}
                </Button>
              </Link>
            </div>
          ))}
        </div>

        <p className="text-center text-sm text-gray-400 mt-10">
          All plans include SSL, Supabase-backed security, and email support.
          Annual billing available — contact <a href="mailto:sales@shiftpilot.app" className="underline">sales</a>.
        </p>
      </div>
    </div>
  );
}
