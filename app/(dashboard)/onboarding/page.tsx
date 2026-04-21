"use client";

import React, { useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import {
  Building2,
  Users,
  Briefcase,
  UserPlus,
  ShieldCheck,
  Clock,
  BarChart3,
  CheckCircle2,
  Sparkles,
  Plus,
  Trash2,
  Info,
  ArrowLeft,
  ArrowRight,
  Save,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { TrackingMode } from "@/types";

// ─── Types ────────────────────────────────────────────────────────────────────

interface OrgInfo {
  name: string;
  industry: string;
  timezone: string;
  tracking_mode: TrackingMode;
}

interface DepartmentEntry {
  id: string;
  name: string;
  color: string;
}

interface RoleCategoryEntry {
  id: string;
  name: string;
  color: string;
  qualifications: string;
}

interface EmployeeEntry {
  id: string;
  name: string;
  email: string;
  role_category_id: string;
  fte: number;
}

interface GlobalRuleEntry {
  id: string;
  label: string;
  description: string;
  rule_type: string;
  enabled: boolean;
  value: number;
  unit: string;
}

interface ShiftTemplateEntry {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  duration_h: number;
  is_overnight: boolean;
  color: string;
}

interface StaffingReqEntry {
  shift_template_id: string;
  role_category_id: string;
  min_count: number;
  max_count: number;
}

interface WizardState {
  orgInfo: OrgInfo;
  departments: DepartmentEntry[];
  roleCategories: RoleCategoryEntry[];
  employees: EmployeeEntry[];
  globalRules: GlobalRuleEntry[];
  shiftTemplates: ShiftTemplateEntry[];
  staffingRequirements: StaffingReqEntry[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STEPS = [
  { label: "Organization", icon: Building2 },
  { label: "Departments", icon: Users },
  { label: "Roles", icon: Briefcase },
  { label: "Employees", icon: UserPlus },
  { label: "Rules", icon: ShieldCheck },
  { label: "Shift Templates", icon: Clock },
  { label: "Staffing", icon: BarChart3 },
  { label: "Review", icon: CheckCircle2 },
  { label: "Generate", icon: Sparkles },
];

const INDUSTRIES = [
  "Healthcare",
  "Hospitality",
  "Retail",
  "Manufacturing",
  "Education",
  "Security",
  "Transportation",
  "Logistics",
  "Emergency Services",
  "Other",
];

const TIMEZONES = [
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Anchorage",
  "Pacific/Honolulu",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Asia/Tokyo",
  "Asia/Singapore",
  "Australia/Sydney",
  "America/Sao_Paulo",
];

const PRESET_COLORS = [
  "#6366f1",
  "#f97316",
  "#10b981",
  "#3b82f6",
  "#ec4899",
  "#f59e0b",
  "#8b5cf6",
  "#14b8a6",
];

const DEFAULT_RULES: GlobalRuleEntry[] = [
  {
    id: "r1",
    label: "Max weekly hours",
    description: "Maximum hours an employee can work in a single week",
    rule_type: "max_hours_week",
    enabled: true,
    value: 40,
    unit: "hours/week",
  },
  {
    id: "r2",
    label: "Minimum rest between shifts",
    description: "Minimum hours off required between consecutive shifts",
    rule_type: "min_rest_hours",
    enabled: true,
    value: 11,
    unit: "hours",
  },
  {
    id: "r3",
    label: "Max shifts per month",
    description: "Maximum number of shifts an employee can be scheduled per month",
    rule_type: "max_shifts_month",
    enabled: false,
    value: 22,
    unit: "shifts/month",
  },
  {
    id: "r4",
    label: "Max consecutive working days",
    description: "Maximum number of days in a row without a day off",
    rule_type: "max_consecutive_days",
    enabled: false,
    value: 6,
    unit: "days",
  },
  {
    id: "r5",
    label: "Max night shifts per month",
    description: "Limit how many overnight shifts an employee works per month",
    rule_type: "max_night_shifts_month",
    enabled: false,
    value: 8,
    unit: "night shifts/month",
  },
  {
    id: "r6",
    label: "Max monthly hours",
    description: "Cap total hours worked in a calendar month",
    rule_type: "max_hours_month",
    enabled: false,
    value: 160,
    unit: "hours/month",
  },
];

const INITIAL_STATE: WizardState = {
  orgInfo: { name: "", industry: "", timezone: "America/New_York", tracking_mode: "both" },
  departments: [],
  roleCategories: [],
  employees: [],
  globalRules: DEFAULT_RULES,
  shiftTemplates: [],
  staffingRequirements: [],
};

const LOCALSTORAGE_KEY = "shiftpilot_onboarding_v1";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function computeDuration(start: string, end: string, overnight: boolean): number {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0 || overnight) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function InfoTip({ text }: { text: string }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help inline-block ml-1" />
        </TooltipTrigger>
        <TooltipContent className="max-w-[220px] text-xs">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex gap-1.5 flex-wrap">
      {PRESET_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={cn(
            "h-6 w-6 rounded-full border-2 transition-all",
            value === c ? "border-foreground scale-110" : "border-transparent"
          )}
          style={{ backgroundColor: c }}
          aria-label={`Color ${c}`}
        />
      ))}
    </div>
  );
}

// ─── Step Components ──────────────────────────────────────────────────────────

function StepOrgInfo({
  data,
  onChange,
}: {
  data: OrgInfo;
  onChange: (d: Partial<OrgInfo>) => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <Label htmlFor="org-name" className="flex items-center gap-1">
          Organization name <span className="text-destructive">*</span>
        </Label>
        <Input
          id="org-name"
          placeholder="e.g. City General Hospital"
          value={data.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="mt-1.5"
        />
      </div>

      <div>
        <Label htmlFor="industry" className="flex items-center gap-1">
          Industry
          <InfoTip text="Your industry helps us pre-populate shift templates and rules that are common in your field." />
        </Label>
        <Select value={data.industry} onValueChange={(v) => onChange({ industry: v })}>
          <SelectTrigger id="industry" className="mt-1.5">
            <SelectValue placeholder="Select an industry…" />
          </SelectTrigger>
          <SelectContent>
            {INDUSTRIES.map((i) => (
              <SelectItem key={i} value={i}>
                {i}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label htmlFor="timezone" className="flex items-center gap-1">
          Timezone
          <InfoTip text="Used to display shift times and calculate overnight shifts correctly." />
        </Label>
        <Select value={data.timezone} onValueChange={(v) => onChange({ timezone: v })}>
          <SelectTrigger id="timezone" className="mt-1.5">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TIMEZONES.map((tz) => (
              <SelectItem key={tz} value={tz}>
                {tz}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="flex items-center gap-1">
          Tracking mode
          <InfoTip text="Choose whether to schedule by hours worked, number of shifts, or both simultaneously." />
        </Label>
        <div className="mt-2 grid grid-cols-3 gap-3">
          {(["hours", "shifts", "both"] as TrackingMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChange({ tracking_mode: mode })}
              className={cn(
                "rounded-lg border-2 p-3 text-sm font-medium transition-all text-center capitalize",
                data.tracking_mode === mode
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border hover:border-primary/50"
              )}
            >
              {mode === "both" ? "Hours & Shifts" : mode.charAt(0).toUpperCase() + mode.slice(1)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function StepDepartments({
  data,
  onChange,
}: {
  data: DepartmentEntry[];
  onChange: (d: DepartmentEntry[]) => void;
}) {
  const add = () => {
    if (data.length >= 5) return;
    onChange([...data, { id: uid(), name: "", color: PRESET_COLORS[data.length % PRESET_COLORS.length] }]);
  };

  const update = (id: string, patch: Partial<DepartmentEntry>) => {
    onChange(data.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const remove = (id: string) => {
    onChange(data.filter((d) => d.id !== id));
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Add up to 5 departments (e.g. ICU, Emergency, Cardiology). You can always add more later.
      </p>

      {data.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No departments yet. Click "Add department" to get started.
        </div>
      )}

      {data.map((dept, idx) => (
        <Card key={dept.id} className="overflow-hidden">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <div
                className="mt-1 h-8 w-8 shrink-0 rounded-full border-2 border-white shadow"
                style={{ backgroundColor: dept.color }}
              />
              <div className="flex-1 space-y-3">
                <div>
                  <Label htmlFor={`dept-name-${idx}`}>Department name</Label>
                  <Input
                    id={`dept-name-${idx}`}
                    placeholder="e.g. Intensive Care Unit"
                    value={dept.name}
                    onChange={(e) => update(dept.id, { name: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Color</Label>
                  <div className="mt-1">
                    <ColorPicker
                      value={dept.color}
                      onChange={(c) => update(dept.id, { color: c })}
                    />
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(dept.id)}
                className="text-muted-foreground hover:text-destructive mt-1 shrink-0"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}

      {data.length < 5 && (
        <Button variant="outline" className="w-full" onClick={add}>
          <Plus className="mr-2 h-4 w-4" /> Add department
        </Button>
      )}
      {data.length >= 5 && (
        <p className="text-xs text-muted-foreground text-center">
          Maximum of 5 departments during onboarding. More can be added later.
        </p>
      )}
    </div>
  );
}

function StepRoles({
  data,
  onChange,
}: {
  data: RoleCategoryEntry[];
  onChange: (d: RoleCategoryEntry[]) => void;
}) {
  const add = () => {
    onChange([
      ...data,
      {
        id: uid(),
        name: "",
        color: PRESET_COLORS[data.length % PRESET_COLORS.length],
        qualifications: "",
      },
    ]);
  };

  const update = (id: string, patch: Partial<RoleCategoryEntry>) => {
    onChange(data.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const remove = (id: string) => {
    onChange(data.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Define the role categories in your organization (e.g. Nurse, Physician, Technician). Each role can have required qualifications.
      </p>

      {data.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No roles yet. Add roles to assign employees and create staffing requirements.
        </div>
      )}

      {data.map((role, idx) => (
        <Card key={role.id}>
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <div
                className="mt-1 h-8 w-8 shrink-0 rounded-full border-2 border-white shadow"
                style={{ backgroundColor: role.color }}
              />
              <div className="flex-1 space-y-3">
                <div>
                  <Label htmlFor={`role-name-${idx}`}>Role name</Label>
                  <Input
                    id={`role-name-${idx}`}
                    placeholder="e.g. Registered Nurse"
                    value={role.name}
                    onChange={(e) => update(role.id, { name: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor={`role-quals-${idx}`} className="flex items-center gap-1">
                    Qualifications
                    <InfoTip text="Enter qualifications separated by commas. E.g.: BLS, ACLS, Pediatrics" />
                  </Label>
                  <Input
                    id={`role-quals-${idx}`}
                    placeholder="BLS, ACLS, Pediatrics"
                    value={role.qualifications}
                    onChange={(e) => update(role.id, { qualifications: e.target.value })}
                    className="mt-1"
                  />
                  {role.qualifications && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {role.qualifications.split(",").map((q) =>
                        q.trim() ? (
                          <Badge key={q.trim()} variant="secondary" className="text-xs">
                            {q.trim()}
                          </Badge>
                        ) : null
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Color</Label>
                  <div className="mt-1">
                    <ColorPicker
                      value={role.color}
                      onChange={(c) => update(role.id, { color: c })}
                    />
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(role.id)}
                className="text-muted-foreground hover:text-destructive mt-1 shrink-0"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}

      <Button variant="outline" className="w-full" onClick={add}>
        <Plus className="mr-2 h-4 w-4" /> Add role category
      </Button>
    </div>
  );
}

function StepEmployees({
  data,
  roles,
  onChange,
}: {
  data: EmployeeEntry[];
  roles: RoleCategoryEntry[];
  onChange: (d: EmployeeEntry[]) => void;
}) {
  const add = () => {
    onChange([
      ...data,
      { id: uid(), name: "", email: "", role_category_id: "", fte: 1.0 },
    ]);
  };

  const update = (id: string, patch: Partial<EmployeeEntry>) => {
    onChange(data.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const remove = (id: string) => {
    onChange(data.filter((e) => e.id !== id));
  };

  const FTE_STEPS = [0.2, 0.4, 0.6, 0.8, 1.0];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Add your employees. You can import more in bulk from the Staff page after setup.
      </p>

      {data.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No employees added yet. You can skip this step and add employees later.
        </div>
      )}

      {data.map((emp, idx) => (
        <Card key={emp.id}>
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-2">
              <div className="flex-1 grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor={`emp-name-${idx}`}>
                    Full name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id={`emp-name-${idx}`}
                    placeholder="Jane Doe"
                    value={emp.name}
                    onChange={(e) => update(emp.id, { name: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor={`emp-email-${idx}`}>
                    Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id={`emp-email-${idx}`}
                    type="email"
                    placeholder="jane@hospital.org"
                    value={emp.email}
                    onChange={(e) => update(emp.id, { email: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor={`emp-role-${idx}`}>Role category</Label>
                  <Select
                    value={emp.role_category_id}
                    onValueChange={(v) => update(emp.id, { role_category_id: v })}
                  >
                    <SelectTrigger id={`emp-role-${idx}`} className="mt-1">
                      <SelectValue placeholder="Select role…" />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name || "(unnamed role)"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="flex items-center gap-1">
                    FTE: {emp.fte.toFixed(1)}
                    <InfoTip text="Full-Time Equivalent. 1.0 = full time, 0.5 = half time. Affects max hours and shift assignments." />
                  </Label>
                  <div className="mt-2 flex gap-1.5">
                    {FTE_STEPS.map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => update(emp.id, { fte: step })}
                        className={cn(
                          "flex-1 rounded border py-1 text-xs font-medium transition-all",
                          emp.fte === step
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border hover:border-primary/50"
                        )}
                      >
                        {step.toFixed(1)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(emp.id)}
                className="text-muted-foreground hover:text-destructive mt-1 shrink-0"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}

      <Button variant="outline" className="w-full" onClick={add}>
        <Plus className="mr-2 h-4 w-4" /> Add employee
      </Button>
    </div>
  );
}

function StepGlobalRules({
  data,
  onChange,
}: {
  data: GlobalRuleEntry[];
  onChange: (d: GlobalRuleEntry[]) => void;
}) {
  const toggle = (id: string, enabled: boolean) => {
    onChange(data.map((r) => (r.id === id ? { ...r, enabled } : r)));
  };

  const updateValue = (id: string, value: number) => {
    onChange(data.map((r) => (r.id === id ? { ...r, value } : r)));
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Toggle the scheduling rules you want to enforce. Enabled rules will be applied when generating schedules. You can adjust values per-employee later.
      </p>

      {data.map((rule) => (
        <Card
          key={rule.id}
          className={cn(
            "transition-all",
            rule.enabled ? "border-primary/40 bg-primary/5" : ""
          )}
        >
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-4">
              <Switch
                checked={rule.enabled}
                onCheckedChange={(v) => toggle(rule.id, v)}
                className="mt-0.5 shrink-0"
              />
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm">{rule.label}</p>
                  <Badge variant={rule.enabled ? "default" : "secondary"} className="text-xs">
                    {rule.enabled ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{rule.description}</p>

                {rule.enabled && (
                  <div className="mt-3 flex items-center gap-3">
                    <Label htmlFor={`rule-val-${rule.id}`} className="text-sm shrink-0">
                      Value:
                    </Label>
                    <Input
                      id={`rule-val-${rule.id}`}
                      type="number"
                      min={1}
                      value={rule.value}
                      onChange={(e) => updateValue(rule.id, Number(e.target.value))}
                      className="w-24 h-8 text-sm"
                    />
                    <span className="text-xs text-muted-foreground">{rule.unit}</span>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function StepShiftTemplates({
  data,
  onChange,
}: {
  data: ShiftTemplateEntry[];
  onChange: (d: ShiftTemplateEntry[]) => void;
}) {
  const add = () => {
    onChange([
      ...data,
      {
        id: uid(),
        name: "",
        start_time: "07:00",
        end_time: "15:00",
        duration_h: 8,
        is_overnight: false,
        color: PRESET_COLORS[data.length % PRESET_COLORS.length],
      },
    ]);
  };

  const update = (id: string, patch: Partial<ShiftTemplateEntry>) => {
    onChange(
      data.map((t) => {
        if (t.id !== id) return t;
        const updated = { ...t, ...patch };
        updated.duration_h = computeDuration(
          updated.start_time,
          updated.end_time,
          updated.is_overnight
        );
        return updated;
      })
    );
  };

  const remove = (id: string) => {
    onChange(data.filter((t) => t.id !== id));
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Define your shift types (Morning, Evening, Night, etc.). Duration is calculated automatically from start and end times.
      </p>

      {data.length === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          No shift templates yet. Add at least one to set staffing requirements in the next step.
        </div>
      )}

      {data.map((tmpl, idx) => (
        <Card key={tmpl.id}>
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <div
                className="mt-1 h-8 w-8 shrink-0 rounded-full border-2 border-white shadow"
                style={{ backgroundColor: tmpl.color }}
              />
              <div className="flex-1 space-y-3">
                <div>
                  <Label htmlFor={`tmpl-name-${idx}`}>Shift name</Label>
                  <Input
                    id={`tmpl-name-${idx}`}
                    placeholder="e.g. Morning Shift"
                    value={tmpl.name}
                    onChange={(e) => update(tmpl.id, { name: e.target.value })}
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <Label htmlFor={`tmpl-start-${idx}`}>Start time</Label>
                    <Input
                      id={`tmpl-start-${idx}`}
                      type="time"
                      value={tmpl.start_time}
                      onChange={(e) => update(tmpl.id, { start_time: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor={`tmpl-end-${idx}`}>End time</Label>
                    <Input
                      id={`tmpl-end-${idx}`}
                      type="time"
                      value={tmpl.end_time}
                      onChange={(e) => update(tmpl.id, { end_time: e.target.value })}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label className="flex items-center gap-1">
                      Duration
                      <InfoTip text="Auto-calculated from start and end times. Enable overnight if the shift crosses midnight." />
                    </Label>
                    <div className="mt-1 h-9 rounded-md border bg-muted/40 px-3 flex items-center text-sm font-medium">
                      {tmpl.duration_h.toFixed(1)}h
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id={`tmpl-overnight-${idx}`}
                    checked={tmpl.is_overnight}
                    onCheckedChange={(v) => update(tmpl.id, { is_overnight: v })}
                  />
                  <Label htmlFor={`tmpl-overnight-${idx}`} className="text-sm cursor-pointer">
                    Overnight shift (crosses midnight)
                  </Label>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Color</Label>
                  <div className="mt-1">
                    <ColorPicker
                      value={tmpl.color}
                      onChange={(c) => update(tmpl.id, { color: c })}
                    />
                  </div>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => remove(tmpl.id)}
                className="text-muted-foreground hover:text-destructive mt-1 shrink-0"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      ))}

      <Button variant="outline" className="w-full" onClick={add}>
        <Plus className="mr-2 h-4 w-4" /> Add shift template
      </Button>
    </div>
  );
}

function StepStaffingRequirements({
  shiftTemplates,
  roles,
  data,
  onChange,
}: {
  shiftTemplates: ShiftTemplateEntry[];
  roles: RoleCategoryEntry[];
  data: StaffingReqEntry[];
  onChange: (d: StaffingReqEntry[]) => void;
}) {
  const getReq = (shiftId: string, roleId: string) =>
    data.find((r) => r.shift_template_id === shiftId && r.role_category_id === roleId);

  const setReq = (shiftId: string, roleId: string, min: number, max: number) => {
    const existing = data.findIndex(
      (r) => r.shift_template_id === shiftId && r.role_category_id === roleId
    );
    if (existing >= 0) {
      const next = [...data];
      next[existing] = { ...next[existing], min_count: min, max_count: max };
      onChange(next);
    } else {
      onChange([...data, { shift_template_id: shiftId, role_category_id: roleId, min_count: min, max_count: max }]);
    }
  };

  if (shiftTemplates.length === 0 || roles.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
        You need at least one shift template and one role to set staffing requirements. Go back to add them.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        For each shift, set the minimum and maximum number of staff required per role. Leave blank to use no constraint.
      </p>

      {shiftTemplates.map((shift) => (
        <Card key={shift.id}>
          <CardHeader className="pb-3 pt-4">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: shift.color }}
              />
              {shift.name || "(unnamed shift)"}{" "}
              <span className="text-muted-foreground font-normal">
                {shift.start_time} – {shift.end_time} ({shift.duration_h.toFixed(1)}h)
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="pb-4">
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
                <span>Role</span>
                <span>Min staff</span>
                <span>Max staff</span>
              </div>
              {roles.map((role) => {
                const req = getReq(shift.id, role.id);
                return (
                  <div key={role.id} className="grid grid-cols-3 gap-2 items-center">
                    <div className="flex items-center gap-2 text-sm">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: role.color }}
                      />
                      {role.name || "(unnamed role)"}
                    </div>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={req?.min_count ?? ""}
                      onChange={(e) =>
                        setReq(
                          shift.id,
                          role.id,
                          Number(e.target.value),
                          req?.max_count ?? Number(e.target.value)
                        )
                      }
                      className="h-8 text-sm"
                    />
                    <Input
                      type="number"
                      min={0}
                      placeholder="—"
                      value={req?.max_count ?? ""}
                      onChange={(e) =>
                        setReq(shift.id, role.id, req?.min_count ?? 0, Number(e.target.value))
                      }
                      className="h-8 text-sm"
                    />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function StepReview({ state }: { state: WizardState }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    org: true,
    depts: true,
    roles: true,
    employees: true,
    rules: false,
    shifts: true,
    staffing: false,
  });

  const toggle = (key: string) => setExpanded((p) => ({ ...p, [key]: !p[key] }));

  const Section = ({
    id,
    title,
    count,
    children,
  }: {
    id: string;
    title: string;
    count?: number;
    children: React.ReactNode;
  }) => (
    <Card>
      <button
        className="w-full text-left"
        onClick={() => toggle(id)}
        type="button"
      >
        <CardHeader className="py-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              {title}
              {count !== undefined && (
                <Badge variant="secondary" className="text-xs">
                  {count}
                </Badge>
              )}
            </CardTitle>
            {expanded[id] ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </div>
        </CardHeader>
      </button>
      {expanded[id] && <CardContent className="pb-4 pt-0">{children}</CardContent>}
    </Card>
  );

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Review your configuration before generating the first schedule. Go back to any step to make changes.
      </p>

      <Section id="org" title="Organization">
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-muted-foreground">Name</dt>
          <dd className="font-medium">{state.orgInfo.name || "—"}</dd>
          <dt className="text-muted-foreground">Industry</dt>
          <dd className="font-medium">{state.orgInfo.industry || "—"}</dd>
          <dt className="text-muted-foreground">Timezone</dt>
          <dd className="font-medium">{state.orgInfo.timezone}</dd>
          <dt className="text-muted-foreground">Tracking mode</dt>
          <dd className="font-medium capitalize">{state.orgInfo.tracking_mode}</dd>
        </dl>
      </Section>

      <Section id="depts" title="Departments" count={state.departments.length}>
        {state.departments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No departments added.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {state.departments.map((d) => (
              <Badge
                key={d.id}
                className="text-white"
                style={{ backgroundColor: d.color }}
              >
                {d.name}
              </Badge>
            ))}
          </div>
        )}
      </Section>

      <Section id="roles" title="Role Categories" count={state.roleCategories.length}>
        {state.roleCategories.length === 0 ? (
          <p className="text-sm text-muted-foreground">No roles added.</p>
        ) : (
          <div className="space-y-2">
            {state.roleCategories.map((r) => (
              <div key={r.id} className="flex items-center gap-2 text-sm">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: r.color }}
                />
                <span className="font-medium">{r.name}</span>
                {r.qualifications && (
                  <span className="text-muted-foreground text-xs">
                    — {r.qualifications}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section id="employees" title="Employees" count={state.employees.length}>
        {state.employees.length === 0 ? (
          <p className="text-sm text-muted-foreground">No employees added.</p>
        ) : (
          <div className="space-y-1">
            {state.employees.map((e) => {
              const role = state.roleCategories.find((r) => r.id === e.role_category_id);
              return (
                <div key={e.id} className="flex items-center justify-between text-sm">
                  <span className="font-medium">{e.name}</span>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <span>{role?.name ?? "No role"}</span>
                    <Badge variant="outline" className="text-xs">
                      FTE {e.fte.toFixed(1)}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <Section id="rules" title="Active Rules" count={state.globalRules.filter((r) => r.enabled).length}>
        {state.globalRules.filter((r) => r.enabled).length === 0 ? (
          <p className="text-sm text-muted-foreground">No rules enabled.</p>
        ) : (
          <div className="space-y-1">
            {state.globalRules
              .filter((r) => r.enabled)
              .map((r) => (
                <div key={r.id} className="flex items-center justify-between text-sm">
                  <span>{r.label}</span>
                  <Badge variant="outline" className="text-xs">
                    {r.value} {r.unit}
                  </Badge>
                </div>
              ))}
          </div>
        )}
      </Section>

      <Section id="shifts" title="Shift Templates" count={state.shiftTemplates.length}>
        {state.shiftTemplates.length === 0 ? (
          <p className="text-sm text-muted-foreground">No shift templates defined.</p>
        ) : (
          <div className="space-y-2">
            {state.shiftTemplates.map((s) => (
              <div key={s.id} className="flex items-center gap-2 text-sm">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="font-medium">{s.name}</span>
                <span className="text-muted-foreground">
                  {s.start_time}–{s.end_time} ({s.duration_h.toFixed(1)}h)
                </span>
                {s.is_overnight && (
                  <Badge variant="outline" className="text-xs">
                    Overnight
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section id="staffing" title="Staffing Requirements" count={state.staffingRequirements.length}>
        {state.staffingRequirements.length === 0 ? (
          <p className="text-sm text-muted-foreground">No staffing requirements configured.</p>
        ) : (
          <div className="space-y-1">
            {state.staffingRequirements.map((req, i) => {
              const shift = state.shiftTemplates.find((s) => s.id === req.shift_template_id);
              const role = state.roleCategories.find((r) => r.id === req.role_category_id);
              return (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span>
                    {shift?.name ?? "?"} — {role?.name ?? "?"}
                  </span>
                  <span className="text-muted-foreground">
                    min {req.min_count} / max {req.max_count}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Section>
    </div>
  );
}

function StepGenerate({
  onGenerate,
  loading,
}: {
  onGenerate: () => void;
  loading: boolean;
}) {
  return (
    <div className="text-center space-y-6 py-4">
      <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 mx-auto">
        <Sparkles className="h-10 w-10 text-primary" />
      </div>
      <div>
        <h3 className="text-lg font-semibold">Ready to generate your first schedule!</h3>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-md mx-auto">
          ShiftPilot will use your configuration to create an optimized schedule that respects your rules and staffing requirements. This may take a few seconds.
        </p>
      </div>
      <div className="bg-muted/50 rounded-lg p-4 text-sm text-left space-y-2 max-w-sm mx-auto">
        <p className="font-medium text-center mb-3">What happens next</p>
        {[
          "Your org settings are saved to Supabase",
          "Departments, roles, and employees are created",
          "Rules and shift templates are applied",
          "Your first schedule run is queued",
        ].map((step, i) => (
          <div key={i} className="flex items-center gap-2 text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
            {step}
          </div>
        ))}
      </div>
      <Button size="lg" onClick={onGenerate} disabled={loading} className="px-8">
        {loading ? (
          <>
            <span className="mr-2 h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin inline-block" />
            Saving & Generating…
          </>
        ) : (
          <>
            <Sparkles className="mr-2 h-4 w-4" />
            Save & Generate First Schedule
          </>
        )}
      </Button>
    </div>
  );
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateStep(step: number, state: WizardState): string | null {
  switch (step) {
    case 0:
      if (!state.orgInfo.name.trim()) return "Organization name is required.";
      return null;
    case 1:
      if (state.departments.some((d) => !d.name.trim()))
        return "All departments must have a name.";
      return null;
    case 2:
      if (state.roleCategories.some((r) => !r.name.trim()))
        return "All role categories must have a name.";
      return null;
    case 3:
      if (state.employees.some((e) => !e.name.trim() || !e.email.trim()))
        return "All employees must have a name and email.";
      return null;
    case 5:
      if (state.shiftTemplates.some((t) => !t.name.trim()))
        return "All shift templates must have a name.";
      return null;
    default:
      return null;
  }
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function OnboardingPage() {
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [state, setState] = useState<WizardState>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(LOCALSTORAGE_KEY);
        if (saved) return JSON.parse(saved) as WizardState;
      } catch {}
    }
    return INITIAL_STATE;
  });

  const update = useCallback(<K extends keyof WizardState>(key: K, value: WizardState[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  }, []);

  const saveToLocal = () => {
    try {
      localStorage.setItem(LOCALSTORAGE_KEY, JSON.stringify(state));
      toast({ title: "Progress saved", description: "You can safely close this tab and return later." });
    } catch {
      toast({ title: "Save failed", description: "Unable to save to local storage.", variant: "destructive" });
    }
  };

  const goNext = () => {
    const err = validateStep(step, state);
    if (err) {
      toast({ title: "Validation error", description: err, variant: "destructive" });
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const goBack = () => setStep((s) => Math.max(s - 1, 0));

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state),
      });
      if (!res.ok) throw new Error(await res.text());
      localStorage.removeItem(LOCALSTORAGE_KEY);
      toast({ title: "Setup complete!", description: "Redirecting to your dashboard…" });
      window.location.href = "/dashboard";
    } catch (err) {
      toast({
        title: "Something went wrong",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const progress = ((step + 1) / STEPS.length) * 100;

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-muted/30">
        {/* Top bar */}
        <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="mx-auto max-w-2xl px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
                  Setup wizard
                </p>
                <p className="text-sm font-semibold">
                  Step {step + 1} of {STEPS.length}: {STEPS[step].label}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={saveToLocal} className="text-muted-foreground">
                <Save className="mr-1.5 h-3.5 w-3.5" />
                Save progress
              </Button>
            </div>
            <Progress value={progress} className="h-1.5" />
          </div>
        </div>

        {/* Step indicator */}
        <div className="mx-auto max-w-2xl px-4 py-4">
          <div className="flex gap-1 overflow-x-auto pb-1">
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    if (i < step) setStep(i);
                  }}
                  disabled={i > step}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-all",
                    i === step
                      ? "bg-primary text-primary-foreground shadow"
                      : i < step
                      ? "bg-primary/15 text-primary cursor-pointer hover:bg-primary/25"
                      : "text-muted-foreground cursor-default"
                  )}
                >
                  <Icon className="h-3 w-3 shrink-0" />
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main content */}
        <div className="mx-auto max-w-2xl px-4 pb-32">
          <Card className="shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                {React.createElement(STEPS[step].icon, { className: "h-5 w-5 text-primary" })}
                {STEPS[step].label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {step === 0 && (
                <StepOrgInfo
                  data={state.orgInfo}
                  onChange={(patch) => update("orgInfo", { ...state.orgInfo, ...patch })}
                />
              )}
              {step === 1 && (
                <StepDepartments
                  data={state.departments}
                  onChange={(d) => update("departments", d)}
                />
              )}
              {step === 2 && (
                <StepRoles
                  data={state.roleCategories}
                  onChange={(d) => update("roleCategories", d)}
                />
              )}
              {step === 3 && (
                <StepEmployees
                  data={state.employees}
                  roles={state.roleCategories}
                  onChange={(d) => update("employees", d)}
                />
              )}
              {step === 4 && (
                <StepGlobalRules
                  data={state.globalRules}
                  onChange={(d) => update("globalRules", d)}
                />
              )}
              {step === 5 && (
                <StepShiftTemplates
                  data={state.shiftTemplates}
                  onChange={(d) => update("shiftTemplates", d)}
                />
              )}
              {step === 6 && (
                <StepStaffingRequirements
                  shiftTemplates={state.shiftTemplates}
                  roles={state.roleCategories}
                  data={state.staffingRequirements}
                  onChange={(d) => update("staffingRequirements", d)}
                />
              )}
              {step === 7 && <StepReview state={state} />}
              {step === 8 && (
                <StepGenerate onGenerate={handleGenerate} loading={loading} />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Bottom navigation */}
        {step < 8 && (
          <div className="fixed bottom-0 left-0 right-0 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <div className="mx-auto max-w-2xl px-4 py-3 flex items-center justify-between gap-3">
              <Button
                variant="outline"
                onClick={goBack}
                disabled={step === 0}
                className="gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>

              <Button variant="ghost" size="sm" onClick={saveToLocal} className="text-muted-foreground hidden sm:flex">
                <Save className="mr-1.5 h-3.5 w-3.5" />
                Save & continue later
              </Button>

              <Button onClick={goNext} className="gap-1.5">
                {step === 7 ? "Finish Review" : "Next"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
