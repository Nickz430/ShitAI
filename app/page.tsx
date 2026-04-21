import Link from "next/link";
import {
  Calendar, Clock, Users, Shield, Zap, BarChart3,
  ChevronRight, CheckCircle2, Star, ArrowRight, Brain
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PRICING_PLANS } from "@/lib/stripe";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <Hero />
      <LogoBar />
      <Problem />
      <Features />
      <HowItWorks />
      <Testimonials />
      <PricingSection />
      <FAQ />
      <CTA />
      <Footer />
    </div>
  );
}

function Navbar() {
  return (
    <header className="sticky top-0 z-50 border-b border-gray-100 bg-white/90 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
              <Calendar className="h-4 w-4 text-white" />
            </div>
            <span className="text-lg font-bold text-gray-900">ShiftPilot</span>
          </div>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-gray-600">
            <a href="#features" className="hover:text-gray-900 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-gray-900 transition-colors">How it works</a>
            <a href="#pricing" className="hover:text-gray-900 transition-colors">Pricing</a>
            <a href="#faq" className="hover:text-gray-900 transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">Sign in</Button>
            </Link>
            <Link href="/signup">
              <Button size="sm" className="bg-blue-600 hover:bg-blue-700">
                Start free trial
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="gradient-hero pt-20 pb-24 px-4">
      <div className="mx-auto max-w-4xl text-center">
        <Badge className="mb-6 bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-50">
          <Zap className="mr-1 h-3 w-3" />
          Powered by OR-Tools constraint optimization
        </Badge>
        <h1 className="text-5xl sm:text-6xl font-bold tracking-tight text-gray-900 mb-6">
          Staff scheduling that{" "}
          <span className="text-gradient">actually works</span>
        </h1>
        <p className="text-xl text-gray-600 max-w-2xl mx-auto mb-10 leading-relaxed">
          ShiftPilot generates fair, constraint-aware schedules in minutes — not hours.
          Define your rules once, generate optimal shifts automatically, review and publish.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/demo">
            <Button size="lg" className="bg-blue-600 hover:bg-blue-700 px-8 h-12 text-base">
              Try free demo
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
          <Link href="#how-it-works">
            <Button size="lg" variant="outline" className="h-12 text-base px-8">
              See how it works
            </Button>
          </Link>
        </div>
        <p className="mt-4 text-sm text-gray-500">
          No credit card required · 1 free schedule generation · Setup in 10 minutes
        </p>

        {/* Hero screenshot placeholder */}
        <div className="mt-16 rounded-2xl border border-gray-200 shadow-2xl overflow-hidden bg-white">
          <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 bg-gray-50">
            <div className="flex gap-1.5">
              <div className="h-3 w-3 rounded-full bg-red-400" />
              <div className="h-3 w-3 rounded-full bg-yellow-400" />
              <div className="h-3 w-3 rounded-full bg-green-400" />
            </div>
            <span className="text-xs text-gray-500 ml-2">ShiftPilot — ICU Schedule · November 2024</span>
          </div>
          <div className="p-6 bg-white">
            <div className="grid grid-cols-7 gap-1 mb-3">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div key={d} className="text-center text-xs font-medium text-gray-500 py-1">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: 21 }, (_, i) => {
                const day = (i % 7) + 1;
                const shifts = [
                  { label: "Dr. Mitchell", color: "bg-blue-500" },
                  { label: "Maria, RN", color: "bg-cyan-500" },
                  { label: "Dr. Reyes", color: "bg-purple-500" },
                ];
                const assignedShifts = shifts.slice(0, (i % 3) + 1);
                return (
                  <div key={i} className={`min-h-20 rounded-lg p-1 border text-xs ${i % 7 >= 5 ? "bg-blue-50 border-blue-100" : "bg-white border-gray-100"}`}>
                    <div className={`font-medium mb-1 ${i % 7 >= 5 ? "text-blue-600" : "text-gray-700"}`}>{day + Math.floor(i / 7) * 7}</div>
                    {assignedShifts.map((s, si) => (
                      <div key={si} className={`${s.color} text-white rounded px-1 py-0.5 mb-0.5 truncate`}>{s.label}</div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function LogoBar() {
  const logos = [
    "City General Hospital", "MedGrove Clinic", "Sunrise Health System",
    "Valley Medical Center", "Northwest ICU Partners", "CareFirst Group"
  ];
  return (
    <section className="border-y border-gray-100 py-10 bg-gray-50">
      <div className="mx-auto max-w-6xl px-4">
        <p className="text-center text-sm text-gray-500 mb-6">Trusted by healthcare teams across North America</p>
        <div className="flex flex-wrap justify-center gap-8 items-center">
          {logos.map((logo) => (
            <span key={logo} className="text-gray-400 font-semibold text-sm">{logo}</span>
          ))}
        </div>
      </div>
    </section>
  );
}

function Problem() {
  const problems = [
    {
      icon: "😩",
      title: "Hours lost to manual scheduling",
      description: "Managers spend 4–8 hours every week building schedules in spreadsheets, only to redo them when someone calls in sick.",
    },
    {
      icon: "⚠️",
      title: "Rules violated constantly",
      description: "It's nearly impossible to track every constraint manually — rest periods, qualification requirements, and workload limits get overlooked.",
    },
    {
      icon: "😞",
      title: "Unfair shift distribution",
      description: "Staff burnout from inequitable schedules. Some employees always get nights and weekends while others don't.",
    },
  ];
  return (
    <section className="py-20 px-4">
      <div className="mx-auto max-w-6xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Scheduling is broken. We fixed it.</h2>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            The average hospital manager spends over 200 hours per year on scheduling. ShiftPilot reduces that to minutes.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          {problems.map((p) => (
            <div key={p.title} className="text-center p-6 rounded-xl bg-red-50 border border-red-100">
              <div className="text-4xl mb-4">{p.icon}</div>
              <h3 className="font-semibold text-gray-900 mb-2">{p.title}</h3>
              <p className="text-sm text-gray-600 leading-relaxed">{p.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const features = [
    {
      icon: <Brain className="h-6 w-6" />,
      title: "Constraint-based engine",
      description: "Define hard and soft rules. OR-Tools CP-SAT guarantees every hard constraint is respected, while maximizing soft preferences.",
      color: "bg-blue-50 text-blue-600",
    },
    {
      icon: <Users className="h-6 w-6" />,
      title: "Multi-role coverage",
      description: "Specify exactly how many nurses, physicians, technicians, and supervisors you need per shift, per day.",
      color: "bg-purple-50 text-purple-600",
    },
    {
      icon: <Shield className="h-6 w-6" />,
      title: "Legal & contract limits",
      description: "Set maximum weekly hours, minimum rest times, ACGME resident limits, and other regulatory requirements as hard constraints.",
      color: "bg-green-50 text-green-600",
    },
    {
      icon: <BarChart3 className="h-6 w-6" />,
      title: "Fairness metrics",
      description: "Automatically track and balance night shifts, weekends, and total hours across all staff for equitable distribution.",
      color: "bg-orange-50 text-orange-600",
    },
    {
      icon: <Zap className="h-6 w-6" />,
      title: "AI rule assistant",
      description: "Describe rules in plain English. Our AI translates them into structured constraints: \"Residents max 60h/week, no consecutive nights\".",
      color: "bg-yellow-50 text-yellow-600",
    },
    {
      icon: <Calendar className="h-6 w-6" />,
      title: "Interactive calendar",
      description: "Review schedules in monthly, weekly, and timeline views. Drag-and-drop manual adjustments with instant conflict detection.",
      color: "bg-cyan-50 text-cyan-600",
    },
  ];

  return (
    <section id="features" className="py-20 px-4 bg-gray-50">
      <div className="mx-auto max-w-6xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Everything you need to schedule smarter</h2>
          <p className="text-lg text-gray-600">Built for complex healthcare environments, flexible enough for any organization.</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => (
            <div key={f.title} className="bg-white rounded-xl p-6 border border-gray-100 shadow-sm card-hover">
              <div className={`inline-flex p-3 rounded-lg ${f.color} mb-4`}>{f.icon}</div>
              <h3 className="font-semibold text-gray-900 mb-2">{f.title}</h3>
              <p className="text-sm text-gray-600 leading-relaxed">{f.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    {
      number: "01",
      title: "Set up your organization",
      description: "Add departments, define staff categories (nurse, physician, technician), and configure shift templates with start/end times and staffing requirements.",
    },
    {
      number: "02",
      title: "Define your rules",
      description: "Set global rules (max hours, min rest), category rules (resident hour limits), and person-specific constraints (no nights, preferred days off). Or just describe them in plain English.",
    },
    {
      number: "03",
      title: "Generate the schedule",
      description: "Select the date range, confirm your rules, and click Generate. The OR-Tools engine runs in seconds to minutes, producing a provably optimal schedule.",
    },
    {
      number: "04",
      title: "Review, adjust, publish",
      description: "Review the calendar, check compliance summaries and fairness metrics, make manual tweaks, then publish and email schedules to your staff.",
    },
  ];

  return (
    <section id="how-it-works" className="py-20 px-4">
      <div className="mx-auto max-w-5xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">From chaos to schedule in minutes</h2>
          <p className="text-lg text-gray-600">A guided workflow that works for non-technical managers.</p>
        </div>
        <div className="space-y-10">
          {steps.map((step, i) => (
            <div key={step.number} className="flex gap-6 items-start">
              <div className="flex-shrink-0 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white font-bold text-sm">
                {step.number}
              </div>
              <div className="pt-1">
                <h3 className="font-semibold text-gray-900 text-lg mb-2">{step.title}</h3>
                <p className="text-gray-600 leading-relaxed">{step.description}</p>
              </div>
              {i < steps.length - 1 && (
                <div className="hidden" />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Testimonials() {
  const testimonials = [
    {
      quote: "We went from 6 hours of scheduling every month to literally 20 minutes. The fairness metrics alone have reduced staff complaints by 70%.",
      author: "Dr. Andrea Cruz",
      role: "ICU Medical Director, Valley Health",
      rating: 5,
    },
    {
      quote: "The constraint engine is the real deal. It respects ACGME resident hours, handles leave requests automatically, and never produces an illegal schedule.",
      author: "Maria Delgado, RN",
      role: "Nursing Manager, Northwest Medical",
      rating: 5,
    },
    {
      quote: "Finally a scheduling tool that understands that 'at least 1 senior physician per night shift on weekends' is a hard rule, not a suggestion.",
      author: "James Thornton",
      role: "Operations Director, CareFirst",
      rating: 5,
    },
  ];

  return (
    <section className="py-20 px-4 bg-gray-50">
      <div className="mx-auto max-w-6xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Loved by scheduling managers</h2>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {testimonials.map((t) => (
            <div key={t.author} className="bg-white rounded-xl p-6 border border-gray-100 shadow-sm">
              <div className="flex gap-1 mb-4">
                {Array.from({ length: t.rating }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                ))}
              </div>
              <p className="text-gray-700 text-sm leading-relaxed mb-6">&ldquo;{t.quote}&rdquo;</p>
              <div>
                <div className="font-semibold text-gray-900 text-sm">{t.author}</div>
                <div className="text-gray-500 text-xs">{t.role}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingSection() {
  const displayPlans = PRICING_PLANS.filter((p) => p.id !== "trial");

  return (
    <section id="pricing" className="py-20 px-4">
      <div className="mx-auto max-w-6xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Simple, transparent pricing</h2>
          <p className="text-lg text-gray-600">Start free. Scale as you grow.</p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {displayPlans.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl p-6 border-2 ${
                plan.highlighted
                  ? "border-blue-500 shadow-lg shadow-blue-100"
                  : "border-gray-100"
              } bg-white relative`}
            >
              {plan.highlighted && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-blue-600 text-white">Most Popular</Badge>
                </div>
              )}
              <div className="mb-6">
                <h3 className="font-bold text-xl text-gray-900">{plan.name}</h3>
                <p className="text-sm text-gray-500 mt-1">{plan.description}</p>
                <div className="mt-4">
                  {plan.price !== null ? (
                    <span className="text-4xl font-bold text-gray-900">
                      ${plan.price / 100}
                      <span className="text-lg font-normal text-gray-500">/mo</span>
                    </span>
                  ) : (
                    <span className="text-2xl font-bold text-gray-900">Custom</span>
                  )}
                </div>
              </div>
              <ul className="space-y-2.5 mb-6">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-gray-600">
                    <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                    {f}
                  </li>
                ))}
              </ul>
              <Link href={plan.id === "enterprise" ? "mailto:sales@shiftpilot.app" : "/signup"}>
                <Button
                  className={`w-full ${plan.highlighted ? "bg-blue-600 hover:bg-blue-700" : ""}`}
                  variant={plan.highlighted ? "default" : "outline"}
                >
                  {plan.cta}
                </Button>
              </Link>
            </div>
          ))}
        </div>
        <p className="text-center text-sm text-gray-500 mt-8">
          All plans include a free 1-schedule trial. No credit card required to get started.
        </p>
      </div>
    </section>
  );
}

function FAQ() {
  const faqs = [
    {
      q: "How is this different from Excel scheduling?",
      a: "ShiftPilot uses mathematical optimization (Google OR-Tools) to guarantee every hard constraint is satisfied simultaneously — something humanly impossible to verify in a spreadsheet. It also tracks fairness metrics, detects conflicts, and explains every decision.",
    },
    {
      q: "Does it use AI to generate schedules?",
      a: "No — and that's intentional. AI alone cannot guarantee constraint satisfaction. We use a deterministic CP-SAT solver for schedule generation. AI is used only for the assistant layer: parsing natural-language rules, explaining decisions, and suggesting improvements.",
    },
    {
      q: "What happens if the schedule is impossible?",
      a: "The system will report the schedule as infeasible, identify the conflicting constraints, and suggest which rules could be relaxed to make it feasible. It never silently fails.",
    },
    {
      q: "Can I manually adjust the generated schedule?",
      a: "Yes. After generation you can drag-and-drop shifts in the calendar view, add or remove assignments, and the system will flag any constraint violations in real-time.",
    },
    {
      q: "How many staff members can I schedule?",
      a: "The Starter plan supports up to 50 employees. Pro supports up to 200. Enterprise is unlimited. All plans can schedule across multiple roles and departments.",
    },
    {
      q: "Is my data secure?",
      a: "Yes. Data is stored in Supabase with row-level security — each organization can only access its own data. All connections are encrypted. We never share or sell your data.",
    },
  ];

  return (
    <section id="faq" className="py-20 px-4 bg-gray-50">
      <div className="mx-auto max-w-3xl">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">Frequently asked questions</h2>
        </div>
        <div className="space-y-4">
          {faqs.map((faq) => (
            <details key={faq.q} className="group bg-white rounded-xl border border-gray-100 p-5">
              <summary className="flex items-center justify-between cursor-pointer font-medium text-gray-900 list-none">
                {faq.q}
                <ChevronRight className="h-4 w-4 text-gray-400 group-open:rotate-90 transition-transform" />
              </summary>
              <p className="mt-3 text-sm text-gray-600 leading-relaxed">{faq.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function CTA() {
  return (
    <section className="py-20 px-4">
      <div className="mx-auto max-w-3xl text-center">
        <div className="rounded-2xl gradient-brand p-12 text-white">
          <h2 className="text-3xl font-bold mb-4">Ready to build better schedules?</h2>
          <p className="text-blue-100 mb-8 text-lg">
            Join healthcare teams saving hours every week. Start your free trial today.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/signup">
              <Button size="lg" className="bg-white text-blue-700 hover:bg-blue-50 px-8">
                Try free demo
              </Button>
            </Link>
            <Link href="/pricing">
              <Button size="lg" variant="outline" className="border-white text-white hover:bg-white/10 px-8">
                View pricing
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-gray-100 py-12 px-4 bg-gray-50">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-600">
              <Calendar className="h-3.5 w-3.5 text-white" />
            </div>
            <span className="font-bold text-gray-900">ShiftPilot</span>
          </div>
          <div className="flex gap-6 text-sm text-gray-500">
            <a href="/pricing" className="hover:text-gray-900">Pricing</a>
            <a href="mailto:support@shiftpilot.app" className="hover:text-gray-900">Support</a>
            <a href="/privacy" className="hover:text-gray-900">Privacy</a>
            <a href="/terms" className="hover:text-gray-900">Terms</a>
          </div>
          <p className="text-xs text-gray-400">© 2024 ShiftPilot. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
