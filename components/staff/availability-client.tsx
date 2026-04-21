"use client";

import { useState } from "react";
import { CalendarDays, Plus, Trash2, Clock, CheckCircle2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { formatDate, getDayName, cn } from "@/lib/utils";
import type { TimeOff, Availability } from "@/types";

const TIME_OFF_TYPES = ["vacation", "sick", "personal", "leave", "blackout"] as const;
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

interface AvailabilityClientProps {
  orgId: string;
  userRole: string;
  employees: { id: string; name: string; email: string; role_categories: { name: string; color: string } | null }[];
  timeOff: (TimeOff & { employees: { name: string } | null })[];
  availability: Availability[];
}

export function AvailabilityClient({ orgId, userRole, employees, timeOff: initialTimeOff, availability: initialAvail }: AvailabilityClientProps) {
  const [timeOff, setTimeOff] = useState(initialTimeOff);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ employee_id: "", start_date: "", end_date: "", type: "vacation" as string, notes: "" });
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const canEdit = ["org_admin", "scheduler"].includes(userRole);

  const typeColor = {
    vacation: "bg-blue-50 text-blue-700 border-blue-200",
    sick:     "bg-red-50 text-red-700 border-red-200",
    personal: "bg-purple-50 text-purple-700 border-purple-200",
    leave:    "bg-orange-50 text-orange-700 border-orange-200",
    blackout: "bg-gray-100 text-gray-700",
  } as const;

  async function handleAddTimeOff() {
    if (!form.employee_id || !form.start_date || !form.end_date) {
      toast({ title: "Fill all required fields", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/time-off", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error(await res.text());
      const saved = await res.json();
      const emp = employees.find((e) => e.id === form.employee_id);
      setTimeOff((p) => [...p, { ...saved, employees: { name: emp?.name ?? "" } }]);
      toast({ title: "Time off added" });
      setDialogOpen(false);
      setForm({ employee_id: "", start_date: "", end_date: "", type: "vacation", notes: "" });
    } catch (err) {
      toast({ title: "Error", description: String(err), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Remove this time off record?")) return;
    await fetch(`/api/time-off?id=${id}`, { method: "DELETE" });
    setTimeOff((p) => p.filter((t) => t.id !== id));
    toast({ title: "Removed" });
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Availability & Time Off</h1>
          <p className="text-sm text-gray-500 mt-0.5">Manage staff unavailability and leave requests.</p>
        </div>
        {canEdit && (
          <Button onClick={() => setDialogOpen(true)} className="bg-blue-600 hover:bg-blue-700">
            <Plus className="mr-2 h-4 w-4" />Add time off
          </Button>
        )}
      </div>

      <Tabs defaultValue="time-off">
        <TabsList>
          <TabsTrigger value="time-off">Time Off</TabsTrigger>
          <TabsTrigger value="recurring">Recurring Availability</TabsTrigger>
        </TabsList>

        <TabsContent value="time-off" className="mt-4">
          {timeOff.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
              <CalendarDays className="h-10 w-10 text-gray-300 mx-auto mb-3" />
              <p className="font-medium text-gray-600">No time off records</p>
              <p className="text-sm text-gray-400 mt-1">Add vacation, sick leave, or blackout dates.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {timeOff.map((t) => (
                <div key={t.id} className="flex items-center justify-between p-4 rounded-xl border border-gray-100 bg-white shadow-sm">
                  <div className="flex items-start gap-3">
                    <div className={cn("mt-0.5 px-2 py-0.5 rounded-full text-xs font-medium capitalize border", typeColor[t.type as keyof typeof typeColor] ?? "bg-gray-100 text-gray-600")}>
                      {t.type}
                    </div>
                    <div>
                      <p className="font-medium text-sm text-gray-900">{t.employees?.name}</p>
                      <p className="text-xs text-gray-500">
                        {formatDate(t.start_date)} — {formatDate(t.end_date)}
                        {t.notes && <span className="ml-2 text-gray-400">· {t.notes}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge className="bg-green-50 text-green-700 border-green-200 text-xs">
                      <CheckCircle2 className="mr-1 h-3 w-3" />Approved
                    </Badge>
                    {canEdit && (
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDelete(t.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="recurring" className="mt-4">
          <div className="grid gap-4">
            {employees.map((emp) => {
              const empAvail = initialAvail.filter((a) => a.employee_id === emp.id && a.avail_type === "recurring");
              const unavailDays = empAvail.filter((a) => a.preference_level === "unavailable").map((a) => a.day_of_week);
              const preferredDays = empAvail.filter((a) => a.preference_level === "preferred").map((a) => a.day_of_week);
              return (
                <Card key={emp.id} className="border-gray-100">
                  <CardHeader className="pb-2 flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold text-white"
                        style={{ backgroundColor: emp.role_categories?.color ?? "#6366f1" }}>
                        {emp.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-medium text-sm">{emp.name}</p>
                        <p className="text-xs text-gray-500">{emp.role_categories?.name}</p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex gap-1 flex-wrap">
                      {DAY_NAMES.map((day, i) => {
                        const isUnavail = unavailDays.includes(i);
                        const isPreferred = preferredDays.includes(i);
                        return (
                          <div key={day} className={cn(
                            "px-2 py-1 rounded text-xs font-medium",
                            isUnavail ? "bg-red-100 text-red-700" :
                            isPreferred ? "bg-green-100 text-green-700" :
                            "bg-gray-100 text-gray-500"
                          )}>
                            {day.slice(0, 3)}
                          </div>
                        );
                      })}
                    </div>
                    {unavailDays.length === 0 && preferredDays.length === 0 && (
                      <p className="text-xs text-gray-400 mt-1">No availability constraints set</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Add time off dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add time off</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>Employee</Label>
              <Select value={form.employee_id} onValueChange={(v) => setForm((f) => ({ ...f, employee_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>
                  {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={form.type} onValueChange={(v) => setForm((f) => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIME_OFF_TYPES.map((t) => <SelectItem key={t} value={t} className="capitalize">{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Start date</Label>
                <Input type="date" value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End date</Label>
                <Input type="date" value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <Input placeholder="e.g. Annual leave, medical appointment" value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">Cancel</Button>
              <Button onClick={handleAddTimeOff} disabled={loading} className="flex-1 bg-blue-600 hover:bg-blue-700">Add</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
