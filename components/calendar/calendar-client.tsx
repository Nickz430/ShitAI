"use client";

import { useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Download, Send, CheckCircle2, AlertTriangle, BarChart3,
  Filter, Eye, X, Users, Clock, ChevronDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatTime, formatDuration, cn } from "@/lib/utils";
import type { ScheduleRun, ResultSummary } from "@/types";
import type { CalendarAssignment } from "@/app/(dashboard)/calendar/page";

// Lazy-load FullCalendar to avoid SSR issues
const FullCalendarWrapper = dynamic(() => import("./fullcalendar-wrapper"), { ssr: false, loading: () => (
  <div className="h-96 flex items-center justify-center bg-gray-50 rounded-lg">
    <div className="text-sm text-gray-400">Loading calendar…</div>
  </div>
) });

interface CalendarClientProps {
  orgId: string;
  userRole: string;
  runs: { id: string; name: string | null; start_date: string; end_date: string; status: string; published: boolean }[];
  selectedRunId: string | null;
  selectedRun: ScheduleRun | null;
  assignments: CalendarAssignment[];
  employees: { id: string; name: string; role_category_id: string | null }[];
  roleCategories: { id: string; name: string; color: string }[];
}

export function CalendarClient({
  orgId, userRole, runs, selectedRunId, selectedRun,
  assignments: initialAssignments, employees, roleCategories,
}: CalendarClientProps) {
  const [assignments, setAssignments] = useState(initialAssignments);
  const [filterEmployee, setFilterEmployee] = useState("all");
  const [filterRole, setFilterRole] = useState("all");
  const [selectedAssignment, setSelectedAssignment] = useState<CalendarAssignment | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const { toast } = useToast();

  const canEdit = ["org_admin", "scheduler"].includes(userRole);

  // Build FullCalendar events
  const events = useMemo(() => {
    return assignments
      .filter((a) => {
        if (filterEmployee !== "all" && a.employees?.id !== filterEmployee) return false;
        if (filterRole !== "all" && a.employees?.role_categories?.id !== filterRole) return false;
        return true;
      })
      .map((a) => {
        const color = a.shift_templates?.color ?? a.employees?.role_categories?.color ?? "#3b82f6";
        const startDt = `${a.date}T${a.start_time}`;
        const endDate = a.is_overnight
          ? formatDate(new Date(new Date(a.date).getTime() + 86400000), "yyyy-MM-dd")
          : a.date;
        const endDt = `${endDate}T${a.end_time}`;
        return {
          id: a.id,
          title: `${a.employees?.name ?? "Unknown"} · ${a.shift_templates?.name ?? ""}`,
          start: startDt,
          end: endDt,
          backgroundColor: color,
          borderColor: color,
          extendedProps: { assignment: a },
        };
      });
  }, [assignments, filterEmployee, filterRole]);

  async function handlePublish() {
    if (!selectedRunId) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/schedule/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ run_id: selectedRunId }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast({ title: "Schedule published!", description: "Staff will be notified by email." });
    } catch (err) {
      toast({ title: "Publish failed", description: String(err), variant: "destructive" });
    } finally {
      setPublishing(false);
    }
  }

  async function handleExportCSV() {
    if (!selectedRunId) return;
    try {
      const res = await fetch(`/api/schedule/export?id=${selectedRunId}&format=csv`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `schedule-${selectedRunId}.csv`;
      a.click();
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    }
  }

  const summary = selectedRun?.result_summary as ResultSummary | null;
  const totalAssignments = assignments.length;
  const totalHours = assignments.reduce((sum, a) => sum + a.duration_h, 0);

  if (runs.length === 0) {
    return (
      <div className="p-6 max-w-6xl mx-auto">
        <div className="rounded-xl border-2 border-dashed border-gray-200 p-16 text-center">
          <Clock className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <h2 className="font-semibold text-gray-700">No schedules yet</h2>
          <p className="text-sm text-gray-400 mt-1 mb-4">Generate your first schedule to view it here.</p>
          <Link href="/generator"><Button>Generate schedule</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="border-b border-gray-200 bg-white px-6 py-3">
        <div className="flex flex-wrap gap-2 items-center max-w-7xl mx-auto">
          {/* Run selector */}
          <Select
            value={selectedRunId ?? ""}
            onValueChange={(id) => { window.location.href = `/calendar?run=${id}`; }}
          >
            <SelectTrigger className="w-64 text-sm">
              <SelectValue placeholder="Select a schedule" />
            </SelectTrigger>
            <SelectContent>
              {runs.map((run) => (
                <SelectItem key={run.id} value={run.id}>
                  {run.name ?? `${formatDate(run.start_date)} — ${formatDate(run.end_date)}`}
                  {run.published && <span className="ml-1 text-green-600">✓</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="h-4 w-4 text-gray-400" />
            <Select value={filterRole} onValueChange={setFilterRole}>
              <SelectTrigger className="w-36 text-xs h-8">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                {roleCategories.map((r) => (
                  <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterEmployee} onValueChange={setFilterEmployee}>
              <SelectTrigger className="w-40 text-xs h-8">
                <SelectValue placeholder="All employees" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All employees</SelectItem>
                {employees.map((e) => (
                  <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(filterRole !== "all" || filterEmployee !== "all") && (
              <Button variant="ghost" size="sm" className="h-8 text-xs"
                onClick={() => { setFilterRole("all"); setFilterEmployee("all"); }}>
                <X className="h-3 w-3 mr-1" />Clear
              </Button>
            )}
          </div>

          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowSummary(true)}>
              <BarChart3 className="mr-1 h-3.5 w-3.5" />Summary
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <Download className="mr-1 h-3.5 w-3.5" />CSV
            </Button>
            {canEdit && !selectedRun?.published && (
              <Button
                size="sm"
                className="bg-green-600 hover:bg-green-700"
                onClick={handlePublish}
                disabled={publishing}
              >
                <Send className="mr-1 h-3.5 w-3.5" />
                {publishing ? "Publishing…" : "Publish & notify"}
              </Button>
            )}
            {selectedRun?.published && (
              <Badge className="bg-green-50 text-green-700 border-green-200 h-8 flex items-center gap-1 px-3">
                <CheckCircle2 className="h-3.5 w-3.5" />Published
              </Badge>
            )}
          </div>
        </div>

        {/* Stats bar */}
        <div className="flex gap-4 mt-2 max-w-7xl mx-auto text-xs text-gray-500">
          <span>{events.length} shifts shown</span>
          <span>·</span>
          <span>{totalAssignments} total assignments</span>
          <span>·</span>
          <span>{Math.round(totalHours)}h total</span>
          {summary?.rule_violations?.length ? (
            <>
              <span>·</span>
              <span className="text-orange-600 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" />
                {summary.rule_violations.length} warnings
              </span>
            </>
          ) : (
            <>
              <span>·</span>
              <span className="text-green-600 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />No violations
              </span>
            </>
          )}
        </div>
      </div>

      {/* Calendar */}
      <div className="flex-1 overflow-hidden p-4">
        <FullCalendarWrapper
          events={events}
          onEventClick={(info) => {
            const assignment = info.event.extendedProps.assignment as CalendarAssignment;
            setSelectedAssignment(assignment);
          }}
        />
      </div>

      {/* Assignment detail sheet */}
      <Sheet open={!!selectedAssignment} onOpenChange={() => setSelectedAssignment(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Shift details</SheetTitle>
          </SheetHeader>
          {selectedAssignment && (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Employee</p>
                <p className="font-semibold text-gray-900">{selectedAssignment.employees?.name}</p>
                <p className="text-sm text-gray-500">{selectedAssignment.employees?.email}</p>
                {selectedAssignment.employees?.role_categories && (
                  <Badge className="mt-1 text-xs" style={{
                    backgroundColor: `${selectedAssignment.employees.role_categories.color}20`,
                    color: selectedAssignment.employees.role_categories.color,
                  }}>
                    {selectedAssignment.employees.role_categories.name}
                  </Badge>
                )}
              </div>
              <Separator />
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Shift</p>
                <p className="font-semibold">{selectedAssignment.shift_templates?.name}</p>
                <p className="text-sm text-gray-600">
                  {formatDate(selectedAssignment.date)} · {formatTime(selectedAssignment.start_time)} – {formatTime(selectedAssignment.end_time)}
                </p>
                <p className="text-sm text-gray-500">{formatDuration(selectedAssignment.duration_h)}</p>
                {selectedAssignment.is_overnight && (
                  <Badge className="mt-1 bg-indigo-50 text-indigo-700 text-xs">Overnight</Badge>
                )}
              </div>
              {selectedAssignment.notes && (
                <>
                  <Separator />
                  <div>
                    <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Notes</p>
                    <p className="text-sm text-gray-700">{selectedAssignment.notes}</p>
                  </div>
                </>
              )}
              <Separator />
              <Badge className={cn("text-xs", {
                "bg-green-50 text-green-700": selectedAssignment.status === "assigned",
                "bg-blue-50 text-blue-700": selectedAssignment.status === "manual",
              })}>
                {selectedAssignment.status}
              </Badge>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Summary sheet */}
      <Sheet open={showSummary} onOpenChange={setShowSummary}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-blue-600" />
              Schedule summary
            </SheetTitle>
          </SheetHeader>
          {summary && (
            <div className="mt-4 space-y-4">
              {/* Overview */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Total assignments", value: summary.total_assignments },
                  { label: "Total hours", value: `${Math.round(summary.total_hours)}h` },
                  { label: "Solver status", value: summary.solver_status },
                  { label: "Solve time", value: `${summary.solve_time_seconds?.toFixed(1)}s` },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg bg-gray-50 p-3">
                    <p className="text-xs text-gray-500">{item.label}</p>
                    <p className="font-semibold text-gray-900">{item.value}</p>
                  </div>
                ))}
              </div>

              {/* Fairness */}
              {summary.fairness_metrics && (
                <div>
                  <p className="font-medium text-sm text-gray-700 mb-2">Hours by employee</p>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {Object.entries(summary.fairness_metrics.total_hours ?? {})
                      .sort(([, a], [, b]) => (b as number) - (a as number))
                      .map(([empId, hours]) => {
                        const emp = employees.find((e) => e.id === empId);
                        const maxHours = Math.max(...Object.values(summary.fairness_metrics?.total_hours ?? {}) as number[]);
                        return (
                          <div key={empId}>
                            <div className="flex justify-between text-xs text-gray-600 mb-0.5">
                              <span>{emp?.name ?? empId}</span>
                              <span className="font-medium">{Math.round(hours as number)}h</span>
                            </div>
                            <div className="h-1.5 bg-gray-100 rounded-full">
                              <div
                                className="h-full bg-blue-500 rounded-full"
                                style={{ width: `${((hours as number) / maxHours) * 100}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Violations */}
              {summary.rule_violations?.length > 0 && (
                <div>
                  <p className="font-medium text-sm text-gray-700 mb-2 flex items-center gap-1">
                    <AlertTriangle className="h-4 w-4 text-orange-500" />
                    Warnings ({summary.rule_violations.length})
                  </p>
                  <div className="space-y-2">
                    {summary.rule_violations.map((v, i) => (
                      <div key={i} className="rounded-lg bg-orange-50 border border-orange-100 p-3 text-xs text-orange-800">
                        <p className="font-medium">{v.rule_name}</p>
                        <p className="text-orange-700 mt-0.5">{v.description}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
