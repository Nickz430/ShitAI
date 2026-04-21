import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import {
  Users, Calendar, AlertTriangle, CheckCircle2,
  Wand2, Clock, ArrowRight, TrendingUp, Activity
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: membership } = await supabase
    .from("organization_members")
    .select("org_id, role")
    .eq("user_id", user.id)
    .single();

  if (!membership) redirect("/onboarding");

  const orgId = membership.org_id;

  // Parallel data fetch
  const [
    { count: totalEmployees },
    { count: activeEmployees },
    { data: recentRuns },
    { data: subscription },
    { data: upcomingTimeOff },
  ] = await Promise.all([
    supabase.from("employees").select("*", { count: "exact", head: true }).eq("org_id", orgId),
    supabase.from("employees").select("*", { count: "exact", head: true }).eq("org_id", orgId).eq("is_active", true),
    supabase.from("schedule_runs")
      .select("id, name, start_date, end_date, status, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("subscriptions").select("*").eq("org_id", orgId).single(),
    supabase.from("time_off")
      .select("id, start_date, end_date, type, employees(name)")
      .gte("start_date", new Date().toISOString().split("T")[0])
      .limit(5),
  ]);

  const lastRun = recentRuns?.[0];
  const canGenerate = !subscription || subscription.status !== "inactive";
  const generationsLeft = subscription
    ? subscription.generations_limit === -1
      ? "∞"
      : Math.max(0, subscription.generations_limit - subscription.generations_used)
    : 0;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {formatDate(new Date())} · {activeEmployees ?? 0} active staff
          </p>
        </div>
        <Link href="/generator">
          <Button className="bg-blue-600 hover:bg-blue-700">
            <Wand2 className="mr-2 h-4 w-4" />
            Generate schedule
          </Button>
        </Link>
      </div>

      {/* Trial banner */}
      {subscription?.status === "trialing" && (
        <div className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 p-4 text-white flex items-center justify-between">
          <div>
            <p className="font-semibold">Free trial — {generationsLeft} schedule generation remaining</p>
            <p className="text-sm text-blue-100">Upgrade to Pro for unlimited generations and AI assistant.</p>
          </div>
          <Link href="/billing">
            <Button className="bg-white text-blue-700 hover:bg-blue-50 shrink-0">
              Upgrade now
              <ArrowRight className="ml-1 h-3 w-3" />
            </Button>
          </Link>
        </div>
      )}

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={<Users className="h-5 w-5 text-blue-600" />}
          label="Active staff"
          value={activeEmployees ?? 0}
          sublabel={`${totalEmployees ?? 0} total`}
          bg="bg-blue-50"
        />
        <StatCard
          icon={<Calendar className="h-5 w-5 text-green-600" />}
          label="Schedule runs"
          value={recentRuns?.length ?? 0}
          sublabel="All time"
          bg="bg-green-50"
        />
        <StatCard
          icon={<Activity className="h-5 w-5 text-purple-600" />}
          label="Generations left"
          value={String(generationsLeft)}
          sublabel={subscription?.plan ?? "trial"}
          bg="bg-purple-50"
        />
        <StatCard
          icon={<AlertTriangle className="h-5 w-5 text-orange-600" />}
          label="Upcoming time off"
          value={upcomingTimeOff?.length ?? 0}
          sublabel="Next 30 days"
          bg="bg-orange-50"
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent schedule runs */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-base">Recent schedule runs</CardTitle>
                <CardDescription>Latest generation history</CardDescription>
              </div>
              <Link href="/generator">
                <Button variant="outline" size="sm">View all</Button>
              </Link>
            </CardHeader>
            <CardContent>
              {!recentRuns?.length ? (
                <EmptyState
                  icon={<Wand2 className="h-8 w-8 text-gray-300" />}
                  title="No schedules yet"
                  description="Generate your first schedule to see it here."
                  action={<Link href="/generator"><Button size="sm">Generate now</Button></Link>}
                />
              ) : (
                <div className="space-y-2">
                  {recentRuns.map((run) => (
                    <Link key={run.id} href={`/calendar?run=${run.id}`}>
                      <div className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors border border-gray-100">
                        <div>
                          <div className="font-medium text-sm text-gray-900">
                            {run.name ?? `${formatDate(run.start_date)} — ${formatDate(run.end_date)}`}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            Generated {formatDate(run.created_at)}
                          </div>
                        </div>
                        <RunStatusBadge status={run.status} />
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Quick actions + upcoming leave */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Quick actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { href: "/staff",        icon: Users,    label: "Add staff members" },
                { href: "/rules",        icon: CheckCircle2, label: "Configure rules" },
                { href: "/shifts",       icon: Clock,    label: "Define shift templates" },
                { href: "/generator",    icon: Wand2,    label: "Generate schedule" },
                { href: "/calendar",     icon: Calendar, label: "View calendar" },
              ].map((a) => (
                <Link key={a.href} href={a.href}>
                  <div className="flex items-center gap-2.5 p-2.5 rounded-lg hover:bg-gray-50 transition-colors text-sm text-gray-700">
                    <a.icon className="h-4 w-4 text-gray-400" />
                    {a.label}
                    <ArrowRight className="ml-auto h-3.5 w-3.5 text-gray-300" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Upcoming time off</CardTitle>
            </CardHeader>
            <CardContent>
              {!upcomingTimeOff?.length ? (
                <p className="text-sm text-gray-400 text-center py-4">No upcoming leave</p>
              ) : (
                <div className="space-y-2">
                  {upcomingTimeOff.map((t) => {
                    const empData = t.employees as { name: string }[] | { name: string } | null;
                    const emp = Array.isArray(empData) ? (empData[0] ?? null) : empData;
                    return (
                      <div key={t.id} className="flex items-center gap-2 text-sm">
                        <div className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                        <span className="font-medium text-gray-700">{emp?.name}</span>
                        <span className="text-gray-400 text-xs ml-auto">{formatDate(t.start_date, "MMM d")}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, sublabel, bg }: {
  icon: React.ReactNode; label: string; value: string | number; sublabel: string; bg: string;
}) {
  return (
    <Card className="border-gray-100">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-gray-500">{label}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{sublabel}</p>
          </div>
          <div className={`p-2 rounded-lg ${bg}`}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function RunStatusBadge({ status }: { status: string }) {
  const map = {
    completed:  { label: "Completed",  class: "bg-green-50 text-green-700 border-green-200" },
    running:    { label: "Running",    class: "bg-blue-50 text-blue-700 border-blue-200" },
    pending:    { label: "Pending",    class: "bg-gray-100 text-gray-600" },
    failed:     { label: "Failed",     class: "bg-red-50 text-red-700 border-red-200" },
    infeasible: { label: "Infeasible", class: "bg-orange-50 text-orange-700 border-orange-200" },
  } as const;
  const s = map[status as keyof typeof map] ?? map.pending;
  return <Badge className={`text-xs border ${s.class}`}>{s.label}</Badge>;
}

function EmptyState({ icon, title, description, action }: {
  icon: React.ReactNode; title: string; description: string; action?: React.ReactNode;
}) {
  return (
    <div className="text-center py-10">
      <div className="flex justify-center mb-3">{icon}</div>
      <p className="font-medium text-gray-700 text-sm">{title}</p>
      <p className="text-xs text-gray-400 mt-1 mb-4">{description}</p>
      {action}
    </div>
  );
}
