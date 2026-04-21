"use client";

import { useState } from "react";
import { Clock, Plus, Pencil, Trash2, Moon, Sun, Sunset } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { formatTime, cn } from "@/lib/utils";
import type { ShiftTemplate } from "@/types";

const SHIFT_COLORS = [
  "#3b82f6", "#f97316", "#6366f1", "#10b981", "#f59e0b", "#ec4899", "#ef4444", "#84cc16"
];

interface StaffingReqWithCategory {
  id: string;
  min_count: number;
  max_count: number | null;
  role_categories: { id: string; name: string; color: string } | null;
}

interface ShiftWithRequirements {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  color: string;
  is_overnight: boolean;
  duration_h: number;
  dept_id: string | null;
  is_active: boolean;
  created_at: string;
  org_id: string;
  staffing_requirements?: StaffingReqWithCategory[];
}

interface ShiftsClientProps {
  orgId: string;
  userRole: string;
  shifts: ShiftWithRequirements[];
  departments: { id: string; name: string; color: string }[];
  roleCategories: { id: string; name: string; color: string }[];
}

interface ShiftForm {
  name: string;
  start_time: string;
  end_time: string;
  color: string;
  dept_id: string;
  is_overnight: boolean;
  staffing: { role_category_id: string; min_count: number; max_count: number }[];
}

const defaultForm = (): ShiftForm => ({
  name: "",
  start_time: "07:00",
  end_time: "15:00",
  color: "#3b82f6",
  dept_id: "",
  is_overnight: false,
  staffing: [],
});

function calcDuration(start: string, end: string, overnight: boolean): number {
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins <= 0 || overnight) mins += 24 * 60;
  return Math.round((mins / 60) * 10) / 10;
}

function shiftIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes("night")) return <Moon className="h-4 w-4" />;
  if (n.includes("evening") || n.includes("afternoon")) return <Sunset className="h-4 w-4" />;
  return <Sun className="h-4 w-4" />;
}

export function ShiftsClient({ orgId, userRole, shifts: initialShifts, departments, roleCategories }: ShiftsClientProps) {
  const [shifts, setShifts] = useState(initialShifts);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ShiftForm>(defaultForm());
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const canEdit = ["org_admin", "scheduler"].includes(userRole);

  function openNew() {
    setEditingId(null);
    setForm(defaultForm());
    setDialogOpen(true);
  }

  function openEdit(shift: ShiftWithRequirements) {
    setEditingId(shift.id);
    setForm({
      name: shift.name,
      start_time: shift.start_time,
      end_time: shift.end_time,
      color: shift.color,
      dept_id: shift.dept_id ?? "",
      is_overnight: shift.is_overnight,
      staffing: (shift.staffing_requirements ?? []).map((sr) => ({
        role_category_id: sr.role_categories?.id ?? "",
        min_count: sr.min_count,
        max_count: sr.max_count ?? sr.min_count,
      })),
    });
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!form.name || !form.start_time || !form.end_time) {
      toast({ title: "Missing fields", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const duration = calcDuration(form.start_time, form.end_time, form.is_overnight);
      const body = { ...form, org_id: orgId, duration_h: duration, id: editingId };
      const res = await fetch("/api/shifts", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text());
      const saved = await res.json();
      setShifts((prev) => editingId ? prev.map((s) => s.id === editingId ? saved : s) : [...prev, saved]);
      toast({ title: editingId ? "Shift updated" : "Shift created" });
      setDialogOpen(false);
    } catch (err) {
      toast({ title: "Error", description: String(err), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this shift template?")) return;
    try {
      await fetch(`/api/shifts?id=${id}`, { method: "DELETE" });
      setShifts((p) => p.filter((s) => s.id !== id));
      toast({ title: "Shift deleted" });
    } catch {
      toast({ title: "Delete failed", variant: "destructive" });
    }
  }

  function addStaffingRow() {
    if (!roleCategories.length) return;
    setForm((f) => ({
      ...f,
      staffing: [...f.staffing, { role_category_id: roleCategories[0].id, min_count: 1, max_count: 2 }],
    }));
  }

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Shift Templates</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Define shift types and their required staffing levels per role.
          </p>
        </div>
        {canEdit && (
          <Button onClick={openNew} className="bg-blue-600 hover:bg-blue-700">
            <Plus className="mr-2 h-4 w-4" />New shift template
          </Button>
        )}
      </div>

      {shifts.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 p-16 text-center">
          <Clock className="h-10 w-10 text-gray-300 mx-auto mb-3" />
          <p className="font-medium text-gray-600">No shift templates yet</p>
          <p className="text-sm text-gray-400 mt-1 mb-4">Define Morning, Evening, and Night shifts with their staffing needs.</p>
          {canEdit && <Button onClick={openNew} variant="outline">Create first shift</Button>}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shifts.map((shift) => {
            const duration = calcDuration(shift.start_time, shift.end_time, shift.is_overnight);
            return (
              <Card key={shift.id} className="border-gray-100 shadow-sm hover:shadow-md transition-shadow">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg" style={{ backgroundColor: `${shift.color}20`, color: shift.color }}>
                        {shiftIcon(shift.name)}
                      </div>
                      <div>
                        <CardTitle className="text-base">{shift.name}</CardTitle>
                        <p className="text-xs text-gray-500">
                          {formatTime(shift.start_time)} — {formatTime(shift.end_time)}
                          <span className="ml-1 text-gray-400">({duration}h)</span>
                        </p>
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(shift)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500" onClick={() => handleDelete(shift.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="pt-0">
                  {shift.is_overnight && (
                    <Badge className="mb-2 bg-indigo-50 text-indigo-700 border-indigo-200">Overnight</Badge>
                  )}
                  {shift.staffing_requirements?.length ? (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">Staffing needs</p>
                      {shift.staffing_requirements.map((sr) => (
                        <div key={sr.id} className="flex items-center justify-between text-sm">
                          <span
                            className="inline-flex items-center gap-1.5 text-xs"
                            style={{ color: sr.role_categories?.color }}
                          >
                            <span
                              className="h-2 w-2 rounded-full inline-block"
                              style={{ backgroundColor: sr.role_categories?.color }}
                            />
                            {sr.role_categories?.name}
                          </span>
                          <span className="text-xs font-medium text-gray-700">
                            min {sr.min_count}{sr.max_count ? `–${sr.max_count}` : ""}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400">No staffing requirements set</p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit shift template" : "New shift template"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 space-y-1.5">
                <Label>Shift name</Label>
                <Input placeholder="Morning, Evening, Night…" value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>Start time</Label>
                <Input type="time" value={form.start_time}
                  onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} />
              </div>
              <div className="space-y-1.5">
                <Label>End time</Label>
                <Input type="time" value={form.end_time}
                  onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} />
              </div>
            </div>

            <div className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600">
              Duration: <strong>{calcDuration(form.start_time, form.end_time, form.is_overnight)}h</strong>
            </div>

            <div className="flex items-center justify-between">
              <Label>Overnight shift</Label>
              <Switch checked={form.is_overnight} onCheckedChange={(v) => setForm((f) => ({ ...f, is_overnight: v }))} />
            </div>

            <div className="space-y-1.5">
              <Label>Department (optional)</Label>
              <Select value={form.dept_id} onValueChange={(v) => setForm((f) => ({ ...f, dept_id: v }))}>
                <SelectTrigger><SelectValue placeholder="All departments" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All departments</SelectItem>
                  {departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Color</Label>
              <div className="flex gap-2 flex-wrap">
                {SHIFT_COLORS.map((c) => (
                  <button
                    key={c}
                    className={cn("h-7 w-7 rounded-full border-2 transition-transform hover:scale-110",
                      form.color === c ? "border-gray-800 scale-110" : "border-transparent")}
                    style={{ backgroundColor: c }}
                    onClick={() => setForm((f) => ({ ...f, color: c }))}
                  />
                ))}
              </div>
            </div>

            {/* Staffing requirements */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Staffing requirements</Label>
                <Button variant="outline" size="sm" onClick={addStaffingRow} type="button">
                  <Plus className="h-3.5 w-3.5 mr-1" />Add role
                </Button>
              </div>
              {form.staffing.map((row, i) => (
                <div key={i} className="flex gap-2 items-end">
                  <div className="flex-1">
                    <Select value={row.role_category_id}
                      onValueChange={(v) => setForm((f) => {
                        const s = [...f.staffing]; s[i].role_category_id = v; return { ...f, staffing: s };
                      })}>
                      <SelectTrigger className="text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {roleCategories.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-16">
                    <Input type="number" min={1} placeholder="Min"
                      value={row.min_count}
                      onChange={(e) => setForm((f) => {
                        const s = [...f.staffing]; s[i].min_count = parseInt(e.target.value); return { ...f, staffing: s };
                      })} />
                  </div>
                  <div className="w-16">
                    <Input type="number" min={1} placeholder="Max"
                      value={row.max_count}
                      onChange={(e) => setForm((f) => {
                        const s = [...f.staffing]; s[i].max_count = parseInt(e.target.value); return { ...f, staffing: s };
                      })} />
                  </div>
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-red-500"
                    onClick={() => setForm((f) => ({ ...f, staffing: f.staffing.filter((_, j) => j !== i) }))}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
              {form.staffing.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-2">No staffing requirements defined yet.</p>
              )}
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">Cancel</Button>
              <Button onClick={handleSave} disabled={loading} className="flex-1 bg-blue-600 hover:bg-blue-700">
                {editingId ? "Save changes" : "Create shift"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
