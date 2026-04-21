"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Wand2, Play, CheckCircle2, XCircle, AlertTriangle,
  Clock, Users, Shield, ChevronRight, Loader2, RefreshCw,
  BarChart3, Calendar, Info, Lock
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { formatDate, cn } from "@/lib/utils";
import type { Subscription, ScheduleRun, ResultSummary } from "@/types";

interface GeneratorClientProps {
  orgId: string;
  userId: string;
  userRole: string;
  shifts: { id: string; name: string; start_time: string; end_time: string; color: string; staffing_requirements?: { id: string; min_count: number; role_categories: { name: string; color: string } | null }[] }[];
  employees: { id: string; name: string; role_categories: { id: string; name: string; color: string } | null }[];
  globalRules: { id: string; name: string; rule_type: string; constraint_type: string; parameters: Record<string, unknown> }[];
  recentRuns: ScheduleRun[];
  subscription: Subscription | null;
  departments: { id: string; name: string }[];
}

type GenerationStep = "config" | "confirming" | "running" | "done" | "failed";

export function GeneratorClient({
  orgId, userId, userRole, shifts, employees, globalRules,
  recentRuns: initialRuns, subscription, departments,
}: GeneratorClientProps) {
  const [step, setStep] = useState<GenerationStep>("config");
  const [config, setConfig] = useState({
    name: "",
    start_date: "",
    end_date: "",
    dept_id: "",
    shift_ids: shifts.map((s) => s.id),
    include_all_employees: true,
    time_limit_seconds: 60,
  });
  const [currentRun, setCurrentRun] = useState<ScheduleRun | null>(null);
  const [recentRuns, setRecentRuns] = useState(initialRuns);
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { toast } = useToast();

  const canGenerate = subscription?.status === "active" ||
    (subscription?.status === "trialing" && (subscription?.generations_used ?? 0) < (subscription?.generations_limit ?? 1));

  const generationsLeft = subscription?.plan === "trial" || subscription?.status === "trialing"
    ? Math.max(0, (subscription?.generations_limit ?? 1) - (subscription?.generations_used ?? 0))
    : null;

  function toggleShift(id: string) {
    setConfig((c) => ({
      ...c,
      shift_ids: c.shift_ids.includes(id) ? c.shift_ids.filter((s) => s !== id) : [...c.shift_ids, id],
    }));
  }

  async function handleGenerate() {
    if (!config.start_date || !config.end_date) {
      toast({ title: "Select a date range", variant: "destructive" });
      return;
    }
    if (config.shift_ids.length === 0) {
      toast({ title: "Select at least one shift template", variant: "destructive" });
      return;
    }
    if (new Date(config.end_date) < new Date(config.start_date)) {
      toast({ title: "End date must be after start date", variant: "destructive" });
      return;
    }
    if (!canGenerate) return;

    setStep("running");
    setProgress(10);
    setProgressMsg("Submitting job to solver...");

    try {
      const res = await fetch("/api/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...config, org_id: orgId, user_id: userId }),
      });
      if (!res.ok) throw new Error(await res.text());
      const run: ScheduleRun = await res.json();
      setCurrentRun(run);
      startPolling(run.id);
    } catch (err) {
      toast({ title: "Failed to start generation", description: String(err), variant: "destructive" });
      setStep("config");
    }
  }

  function startPolling(runId: string) {
    let elapsed = 0;
    pollRef.current = setInterval(async () => {
      elapsed += 2;
      // Simulate progress messages
      const msgs = [
        "Loading employees and constraints...",
        "Building CP-SAT model...",
        "Adding hard constraints...",
        "Adding soft constraints...",
        "Running OR-Tools optimizer...",
        "Evaluating fairness metrics...",
        "Finalizing schedule...",
      ];
      const msgIdx = Math.min(Math.floor(elapsed / 8), msgs.length - 1);
      setProgressMsg(msgs[msgIdx]);
      setProgress(Math.min(90, 10 + elapsed * 1.2));

      try {
        const res = await fetch(`/api/schedule/status?id=${runId}`);
        const run: ScheduleRun = await res.json();
        setCurrentRun(run);

        if (run.status === "completed" || run.status === "failed" || run.status === "infeasible") {
          clearInterval(pollRef.current!);
          setProgress(100);
          setStep(run.status === "completed" ? "done" : "failed");
          setRecentRuns((prev) => [run, ...prev.filter((r) => r.id !== run.id)]);
        }
      } catch {
        clearInterval(pollRef.current!);
        setStep("failed");
      }
    }, 2000);
  }

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Schedule Generator</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Configure and run the OR-Tools CP-SAT optimizer to produce a constraint-satisfying schedule.
          </p>
        </div>
        {generationsLeft !== null && (
          <Badge className={cn("text-sm", generationsLeft === 0 ? "bg-red-50 text-red-700 border-red-200" : "bg-blue-50 text-blue-700 border-blue-200")}>
            {generationsLeft} generation{generationsLeft !== 1 ? "s" : ""} left
          </Badge>
        )}
      </div>

      {/* Upgrade banner */}
      {!canGenerate && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-3">
          <Lock className="h-5 w-5 text-amber-600 shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-amber-800">Free trial generation used</p>
            <p className="text-sm text-amber-700">Upgrade to Starter or Pro to generate more schedules.</p>
          </div>
          <Link href="/billing">
            <Button className="bg-amber-600 hover:bg-amber-700 shrink-0">Upgrade</Button>
          </Link>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Config panel */}
        <div className="lg:col-span-2 space-y-4">
          {(step === "config" || step === "confirming") && (
            <>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-blue-600" />
                    Date range
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Start date</Label>
                      <Input type="date" value={config.start_date}
                        onChange={(e) => setConfig((c) => ({ ...c, start_date: e.target.value }))} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>End date</Label>
                      <Input type="date" value={config.end_date}
                        onChange={(e) => setConfig((c) => ({ ...c, end_date: e.target.value }))} />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Schedule name (optional)</Label>
                    <Input placeholder="e.g. November 2024 ICU Schedule"
                      value={config.name}
                      onChange={(e) => setConfig((c) => ({ ...c, name: e.target.value }))} />
                  </div>
                  {departments.length > 0 && (
                    <div className="space-y-1.5">
                      <Label>Department (optional)</Label>
                      <Select value={config.dept_id} onValueChange={(v) => setConfig((c) => ({ ...c, dept_id: v }))}>
                        <SelectTrigger><SelectValue placeholder="All departments" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="">All departments</SelectItem>
                          {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Clock className="h-4 w-4 text-orange-600" />
                    Shift templates
                    <span className="ml-auto text-xs font-normal text-gray-400">{config.shift_ids.length}/{shifts.length} selected</span>
                  </CardTitle>
                  <CardDescription>Select which shifts to include in this schedule.</CardDescription>
                </CardHeader>
                <CardContent>
                  {shifts.length === 0 ? (
                    <div className="text-center py-6">
                      <p className="text-sm text-gray-500">No shift templates defined.</p>
                      <Link href="/shifts"><Button variant="outline" size="sm" className="mt-2">Set up shifts</Button></Link>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {shifts.map((shift) => (
                        <label key={shift.id} className={cn(
                          "flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors",
                          config.shift_ids.includes(shift.id) ? "border-blue-300 bg-blue-50" : "border-gray-100 hover:bg-gray-50"
                        )}>
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={config.shift_ids.includes(shift.id)}
                            onChange={() => toggleShift(shift.id)}
                          />
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <div className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: shift.color }} />
                              <span className="font-medium text-sm">{shift.name}</span>
                              <span className="text-xs text-gray-400">{shift.start_time}–{shift.end_time}</span>
                            </div>
                            {shift.staffing_requirements?.length ? (
                              <div className="flex gap-1 mt-1 flex-wrap">
                                {shift.staffing_requirements.map((sr) => (
                                  <span key={sr.id} className="text-[10px] px-1.5 py-0.5 rounded-full text-white"
                                    style={{ backgroundColor: sr.role_categories?.color ?? "#ccc" }}>
                                    {sr.min_count}× {sr.role_categories?.name}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Users className="h-4 w-4 text-green-600" />
                    Staff selection
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">Include all active staff</p>
                      <p className="text-xs text-gray-400">{employees.length} active employees</p>
                    </div>
                    <Switch
                      checked={config.include_all_employees}
                      onCheckedChange={(v) => setConfig((c) => ({ ...c, include_all_employees: v }))}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Shield className="h-4 w-4 text-purple-600" />
                    Active rules
                    <span className="ml-auto text-xs font-normal text-gray-400">{globalRules.length} rules</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {globalRules.length === 0 ? (
                    <div className="text-center py-4">
                      <p className="text-sm text-gray-500">No global rules configured.</p>
                      <Link href="/rules"><Button variant="outline" size="sm" className="mt-2">Configure rules</Button></Link>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {globalRules.map((rule) => (
                        <div key={rule.id} className="flex items-center gap-2 text-sm">
                          <div className={cn("h-1.5 w-1.5 rounded-full shrink-0",
                            rule.constraint_type === "hard" ? "bg-red-500" : "bg-yellow-500")} />
                          <span className="text-gray-700">{rule.name}</span>
                          <Badge className={cn("ml-auto text-[10px]",
                            rule.constraint_type === "hard" ? "bg-red-50 text-red-700" : "bg-yellow-50 text-yellow-700")}>
                            {rule.constraint_type}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Solver config */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Solver settings</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1">
                      Time limit (seconds)
                      <Info className="h-3.5 w-3.5 text-gray-400" />
                    </Label>
                    <Select
                      value={String(config.time_limit_seconds)}
                      onValueChange={(v) => setConfig((c) => ({ ...c, time_limit_seconds: parseInt(v) }))}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="30">30s (fast)</SelectItem>
                        <SelectItem value="60">60s (recommended)</SelectItem>
                        <SelectItem value="120">120s (thorough)</SelectItem>
                        <SelectItem value="300">300s (maximum)</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-gray-400">Longer time limits may find more optimal solutions.</p>
                  </div>
                </CardContent>
              </Card>

              <Button
                onClick={handleGenerate}
                disabled={!canGenerate}
                className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-base"
              >
                <Wand2 className="mr-2 h-5 w-5" />
                Generate schedule
                <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            </>
          )}

          {/* Running state */}
          {step === "running" && (
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="py-10 text-center">
                <Loader2 className="h-12 w-12 text-blue-600 animate-spin mx-auto mb-4" />
                <h2 className="text-lg font-semibold text-blue-900 mb-2">Generating schedule…</h2>
                <p className="text-sm text-blue-700 mb-6">{progressMsg}</p>
                <div className="max-w-sm mx-auto">
                  <Progress value={progress} className="h-2" />
                  <p className="text-xs text-blue-500 mt-2">{Math.round(progress)}% complete</p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Done */}
          {step === "done" && currentRun && (
            <ResultPanel run={currentRun} onRestart={() => setStep("config")} />
          )}

          {/* Failed */}
          {step === "failed" && currentRun && (
            <FailurePanel run={currentRun} onRestart={() => setStep("config")} />
          )}
        </div>

        {/* Sidebar: history */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Recent runs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {recentRuns.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-4">No previous runs</p>
              ) : (
                recentRuns.map((run) => (
                  <Link key={run.id} href={`/calendar?run=${run.id}`}>
                    <div className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-50 transition-colors text-sm">
                      <RunStatusDot status={run.status} />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-xs text-gray-700 truncate">
                          {run.name ?? `${formatDate(run.start_date, "MMM d")}–${formatDate(run.end_date, "MMM d")}`}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {formatDate(run.created_at, "MMM d, HH:mm")}
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-gray-300 shrink-0" />
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="bg-amber-50 border-amber-100">
            <CardContent className="pt-4 pb-4">
              <p className="text-xs font-medium text-amber-800 mb-1">How the solver works</p>
              <p className="text-xs text-amber-700 leading-relaxed">
                ShiftPilot uses Google OR-Tools CP-SAT solver. Hard constraints are always respected.
                Soft constraints are optimized with penalties. The solver minimizes total penalty while
                maximizing fairness metrics.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ResultPanel({ run, onRestart }: { run: ScheduleRun; onRestart: () => void }) {
  const summary = run.result_summary;
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-green-50 border border-green-200 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="h-6 w-6 text-green-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-semibold text-green-900">Schedule generated successfully!</h2>
            <p className="text-sm text-green-700 mt-1">
              Status: {summary?.solver_status ?? "Completed"} · {summary?.total_assignments ?? 0} assignments · {Math.round(summary?.total_hours ?? 0)}h total
            </p>
          </div>
        </div>
      </div>

      {summary?.rule_violations?.length ? (
        <div className="rounded-xl bg-yellow-50 border border-yellow-200 p-4">
          <p className="font-medium text-yellow-800 text-sm mb-2 flex items-center gap-1">
            <AlertTriangle className="h-4 w-4" />
            {summary.rule_violations.length} soft constraint warning(s)
          </p>
          {summary.rule_violations.slice(0, 3).map((v, i) => (
            <p key={i} className="text-xs text-yellow-700">{v.description}</p>
          ))}
        </div>
      ) : (
        <div className="rounded-xl bg-green-50 border border-green-200 p-4">
          <p className="text-sm text-green-700 flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4" />
            All hard constraints satisfied. No violations.
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <Link href={`/calendar?run=${run.id}`} className="flex-1">
          <Button className="w-full bg-blue-600 hover:bg-blue-700">
            <Calendar className="mr-2 h-4 w-4" />View in calendar
          </Button>
        </Link>
        <Button variant="outline" onClick={onRestart}>
          <RefreshCw className="mr-2 h-4 w-4" />New run
        </Button>
      </div>
    </div>
  );
}

function FailurePanel({ run, onRestart }: { run: ScheduleRun; onRestart: () => void }) {
  const infeasible = run.status === "infeasible";
  const report = run.infeasibility_report;
  return (
    <div className="space-y-4">
      <div className={cn("rounded-xl p-5 border", infeasible ? "bg-orange-50 border-orange-200" : "bg-red-50 border-red-200")}>
        <div className="flex items-start gap-3">
          {infeasible ? (
            <AlertTriangle className="h-6 w-6 text-orange-600 shrink-0" />
          ) : (
            <XCircle className="h-6 w-6 text-red-600 shrink-0" />
          )}
          <div>
            <h2 className={cn("font-semibold", infeasible ? "text-orange-900" : "text-red-900")}>
              {infeasible ? "Schedule is infeasible" : "Generation failed"}
            </h2>
            <p className={cn("text-sm mt-1", infeasible ? "text-orange-700" : "text-red-700")}>
              {infeasible
                ? "The current constraints cannot all be satisfied simultaneously."
                : "An error occurred while generating the schedule."}
            </p>
          </div>
        </div>
      </div>

      {infeasible && report && (
        <>
          {report.conflicting_constraints?.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-red-700">Conflicting constraints</CardTitle>
              </CardHeader>
              <CardContent>
                {report.conflicting_constraints.map((c, i) => (
                  <div key={i} className="flex gap-2 text-sm text-gray-700 mb-1">
                    <span className="text-red-500">•</span>{c}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
          {report.suggestions?.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-green-700">Suggestions to fix</CardTitle>
              </CardHeader>
              <CardContent>
                {report.suggestions.map((s, i) => (
                  <div key={i} className="flex gap-2 text-sm text-gray-700 mb-1">
                    <span className="text-green-500">→</span>{s}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}

      <div className="flex gap-2">
        <Link href="/rules" className="flex-1">
          <Button variant="outline" className="w-full">
            <Shield className="mr-2 h-4 w-4" />Adjust rules
          </Button>
        </Link>
        <Button onClick={onRestart}>
          <RefreshCw className="mr-2 h-4 w-4" />Try again
        </Button>
      </div>
    </div>
  );
}

function RunStatusDot({ status }: { status: string }) {
  const colors = {
    completed: "bg-green-500",
    running: "bg-blue-500 animate-pulse",
    pending: "bg-gray-400",
    failed: "bg-red-500",
    infeasible: "bg-orange-500",
  } as const;
  return <div className={cn("h-2 w-2 rounded-full shrink-0", colors[status as keyof typeof colors] ?? "bg-gray-400")} />;
}
