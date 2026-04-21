"use client";

import { useState } from "react";
import {
  Shield, User, Briefcase, Plus, Pencil, Trash2,
  Info, ToggleLeft, ToggleRight, Brain
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import type { GlobalRule, CategoryRule, EmployeeRule, RuleType, ConstraintType } from "@/types";

const RULE_TYPE_OPTIONS: { value: RuleType; label: string; description: string; hasValue: boolean }[] = [
  { value: "max_hours_week",       label: "Max hours/week",         description: "Maximum working hours per week",         hasValue: true  },
  { value: "max_hours_month",      label: "Max hours/month",        description: "Maximum working hours per month",        hasValue: true  },
  { value: "min_hours_month",      label: "Min hours/month",        description: "Minimum working hours per month",        hasValue: true  },
  { value: "max_shifts_week",      label: "Max shifts/week",        description: "Maximum number of shifts per week",      hasValue: true  },
  { value: "max_shifts_month",     label: "Max shifts/month",       description: "Maximum number of shifts per month",     hasValue: true  },
  { value: "min_shifts_month",     label: "Min shifts/month",       description: "Minimum number of shifts per month",     hasValue: true  },
  { value: "min_rest_hours",       label: "Min rest between shifts", description: "Minimum hours of rest between shifts",  hasValue: true  },
  { value: "max_consecutive_days", label: "Max consecutive days",   description: "Maximum consecutive working days",       hasValue: true  },
  { value: "min_coverage",         label: "Min coverage count",     description: "Minimum staff count per shift",          hasValue: true  },
  { value: "max_night_shifts_month", label: "Max night shifts/month", description: "Max night shifts per month",           hasValue: true  },
  { value: "no_night_shifts",      label: "No night shifts",        description: "Person cannot work night shifts",        hasValue: false },
  { value: "only_morning",         label: "Morning shifts only",    description: "Only assigned to morning shifts",        hasValue: false },
  { value: "only_evening",         label: "Evening shifts only",    description: "Only assigned to evening shifts",        hasValue: false },
  { value: "weekend_off",          label: "Weekend off preference", description: "Prefer not to work weekends (soft)",     hasValue: false },
  { value: "weekday_only",         label: "Weekdays only",          description: "Only work Mon–Fri",                      hasValue: false },
  { value: "custom",               label: "Custom rule",            description: "Describe a custom constraint",           hasValue: false },
];

interface RulesClientProps {
  orgId: string;
  userRole: string;
  globalRules: GlobalRule[];
  categoryRules: (CategoryRule & { role_categories: { id: string; name: string; color: string } | null })[];
  employeeRules: (EmployeeRule & { employees: { id: string; name: string; email: string } | null })[];
  roleCategories: { id: string; name: string; color: string }[];
  employees: { id: string; name: string; email: string; role_category_id: string | null }[];
}

interface RuleFormState {
  scope: "global" | "category" | "employee";
  name: string;
  rule_type: RuleType;
  constraint_type: ConstraintType;
  value: string;
  description: string;
  target_id: string;
  is_active: boolean;
}

const defaultForm = (): RuleFormState => ({
  scope: "global",
  name: "",
  rule_type: "max_hours_week",
  constraint_type: "hard",
  value: "",
  description: "",
  target_id: "",
  is_active: true,
});

export function RulesClient({
  orgId, userRole, globalRules: initialGlobal,
  categoryRules: initialCategory, employeeRules: initialEmployee,
  roleCategories, employees,
}: RulesClientProps) {
  const [globalRules, setGlobalRules] = useState(initialGlobal);
  const [categoryRules, setCategoryRules] = useState(initialCategory);
  const [employeeRules, setEmployeeRules] = useState(initialEmployee);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<string | null>(null);
  const [form, setForm] = useState<RuleFormState>(defaultForm());
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const canEdit = ["org_admin", "scheduler"].includes(userRole);

  function openNew(scope: RuleFormState["scope"]) {
    setEditingRule(null);
    setForm({ ...defaultForm(), scope });
    setDialogOpen(true);
  }

  function openEdit(rule: GlobalRule | CategoryRule | EmployeeRule, scope: RuleFormState["scope"]) {
    setEditingRule(rule.id);
    const r = rule as GlobalRule;
    setForm({
      scope,
      name: r.name,
      rule_type: r.rule_type,
      constraint_type: r.constraint_type,
      value: String(r.parameters?.value ?? ""),
      description: r.description ?? "",
      target_id: (rule as CategoryRule).role_category_id ?? (rule as EmployeeRule).employee_id ?? "",
      is_active: r.is_active,
    });
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!form.name || !form.rule_type) {
      toast({ title: "Missing fields", description: "Name and rule type are required.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const body = {
        org_id: orgId,
        scope: form.scope,
        name: form.name,
        rule_type: form.rule_type,
        constraint_type: form.constraint_type,
        parameters: form.value ? { value: parseFloat(form.value) } : {},
        description: form.description || null,
        target_id: form.target_id || null,
        is_active: form.is_active,
        id: editingRule,
      };

      const res = await fetch("/api/rules", {
        method: editingRule ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(await res.text());
      const saved = await res.json();

      if (form.scope === "global") {
        setGlobalRules((prev) =>
          editingRule ? prev.map((r) => r.id === editingRule ? saved : r) : [...prev, saved]
        );
      } else if (form.scope === "category") {
        setCategoryRules((prev) =>
          editingRule ? prev.map((r) => r.id === editingRule ? saved : r) : [...prev, saved]
        );
      } else {
        setEmployeeRules((prev) =>
          editingRule ? prev.map((r) => r.id === editingRule ? saved : r) : [...prev, saved]
        );
      }
      toast({ title: editingRule ? "Rule updated" : "Rule created" });
      setDialogOpen(false);
    } catch (err) {
      toast({ title: "Error", description: String(err), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(id: string, scope: string) {
    if (!confirm("Delete this rule?")) return;
    try {
      await fetch(`/api/rules?id=${id}&scope=${scope}`, { method: "DELETE" });
      if (scope === "global") setGlobalRules((p) => p.filter((r) => r.id !== id));
      else if (scope === "category") setCategoryRules((p) => p.filter((r) => r.id !== id));
      else setEmployeeRules((p) => p.filter((r) => r.id !== id));
      toast({ title: "Rule deleted" });
    } catch {
      toast({ title: "Error deleting rule", variant: "destructive" });
    }
  }

  async function handleAiParse() {
    if (!aiInput.trim()) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const res = await fetch("/api/ai/parse-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: aiInput, org_id: orgId }),
      });
      const data = await res.json();
      setAiResult(data.explanation);
      if (data.rules?.length) {
        toast({ title: `${data.rules.length} rule(s) detected`, description: "Review and confirm to save." });
      }
    } catch {
      toast({ title: "AI parse failed", variant: "destructive" });
    } finally {
      setAiLoading(false);
    }
  }

  const ruleTypeMeta = (rt: RuleType) => RULE_TYPE_OPTIONS.find((o) => o.value === rt);

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Rules Engine</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Define hard constraints (must be satisfied) and soft preferences (best-effort).
          </p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setAiDialogOpen(true)}
              className="text-purple-700 border-purple-200 hover:bg-purple-50"
            >
              <Brain className="mr-2 h-4 w-4" />
              AI rule assistant
            </Button>
          </div>
        )}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="global">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="global" className="gap-1.5">
            <Shield className="h-3.5 w-3.5" />
            Global
            <Badge className="ml-1 bg-gray-100 text-gray-700 border-0 text-[10px]">{globalRules.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="category" className="gap-1.5">
            <Briefcase className="h-3.5 w-3.5" />
            By Role
            <Badge className="ml-1 bg-gray-100 text-gray-700 border-0 text-[10px]">{categoryRules.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="employee" className="gap-1.5">
            <User className="h-3.5 w-3.5" />
            Per Person
            <Badge className="ml-1 bg-gray-100 text-gray-700 border-0 text-[10px]">{employeeRules.length}</Badge>
          </TabsTrigger>
        </TabsList>

        {/* Global Rules */}
        <TabsContent value="global" className="mt-4">
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-gray-500">Rules that apply to all staff in your organization.</p>
            {canEdit && (
              <Button size="sm" onClick={() => openNew("global")}>
                <Plus className="mr-1 h-4 w-4" />Add global rule
              </Button>
            )}
          </div>
          {globalRules.length === 0 ? (
            <EmptyRules scope="global" onAdd={() => openNew("global")} />
          ) : (
            <div className="grid gap-3">
              {globalRules.map((rule) => (
                <RuleCard
                  key={rule.id}
                  rule={rule}
                  scope="global"
                  canEdit={canEdit}
                  onEdit={() => openEdit(rule, "global")}
                  onDelete={() => handleDelete(rule.id, "global")}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Category Rules */}
        <TabsContent value="category" className="mt-4">
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-gray-500">Rules specific to a staff role or category.</p>
            {canEdit && (
              <Button size="sm" onClick={() => openNew("category")}>
                <Plus className="mr-1 h-4 w-4" />Add role rule
              </Button>
            )}
          </div>
          {categoryRules.length === 0 ? (
            <EmptyRules scope="category" onAdd={() => openNew("category")} />
          ) : (
            <div className="grid gap-3">
              {categoryRules.map((rule) => (
                <RuleCard
                  key={rule.id}
                  rule={rule}
                  scope="category"
                  label={rule.role_categories?.name}
                  labelColor={rule.role_categories?.color}
                  canEdit={canEdit}
                  onEdit={() => openEdit(rule, "category")}
                  onDelete={() => handleDelete(rule.id, "category")}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Employee Rules */}
        <TabsContent value="employee" className="mt-4">
          <div className="flex justify-between items-center mb-4">
            <p className="text-sm text-gray-500">Individual constraints for specific staff members.</p>
            {canEdit && (
              <Button size="sm" onClick={() => openNew("employee")}>
                <Plus className="mr-1 h-4 w-4" />Add personal rule
              </Button>
            )}
          </div>
          {employeeRules.length === 0 ? (
            <EmptyRules scope="employee" onAdd={() => openNew("employee")} />
          ) : (
            <div className="grid gap-3">
              {employeeRules.map((rule) => (
                <RuleCard
                  key={rule.id}
                  rule={rule}
                  scope="employee"
                  label={rule.employees?.name}
                  canEdit={canEdit}
                  onEdit={() => openEdit(rule, "employee")}
                  onDelete={() => handleDelete(rule.id, "employee")}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Rule edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingRule ? "Edit rule" : "New rule"}</DialogTitle>
            <DialogDescription>
              Define a constraint for the scheduling engine.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            {/* Scope */}
            <div className="space-y-1.5">
              <Label>Scope</Label>
              <div className="flex gap-2">
                {(["global", "category", "employee"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setForm((f) => ({ ...f, scope: s, target_id: "" }))}
                    className={cn(
                      "flex-1 rounded-lg border px-3 py-2 text-sm capitalize transition-colors",
                      form.scope === s
                        ? "border-blue-500 bg-blue-50 text-blue-700 font-medium"
                        : "border-gray-200 text-gray-600 hover:bg-gray-50"
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Target */}
            {form.scope === "category" && (
              <div className="space-y-1.5">
                <Label>Role category</Label>
                <Select value={form.target_id} onValueChange={(v) => setForm((f) => ({ ...f, target_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select a role" /></SelectTrigger>
                  <SelectContent>
                    {roleCategories.map((r) => (
                      <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {form.scope === "employee" && (
              <div className="space-y-1.5">
                <Label>Employee</Label>
                <Select value={form.target_id} onValueChange={(v) => setForm((f) => ({ ...f, target_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select an employee" /></SelectTrigger>
                  <SelectContent>
                    {employees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Rule type */}
            <div className="space-y-1.5">
              <Label>Rule type</Label>
              <Select value={form.rule_type} onValueChange={(v) => setForm((f) => ({ ...f, rule_type: v as RuleType }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {RULE_TYPE_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {ruleTypeMeta(form.rule_type) && (
                <p className="text-xs text-gray-500 flex items-center gap-1">
                  <Info className="h-3 w-3" />
                  {ruleTypeMeta(form.rule_type)?.description}
                </p>
              )}
            </div>

            {/* Name */}
            <div className="space-y-1.5">
              <Label>Rule name</Label>
              <Input
                placeholder="e.g. Max 60 hours/week for residents"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>

            {/* Value (if applicable) */}
            {ruleTypeMeta(form.rule_type)?.hasValue && (
              <div className="space-y-1.5">
                <Label>Value</Label>
                <Input
                  type="number"
                  placeholder="e.g. 60"
                  value={form.value}
                  onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                />
              </div>
            )}

            {/* Constraint type */}
            <div className="space-y-1.5">
              <Label>Constraint type</Label>
              <div className="flex gap-2">
                <button
                  onClick={() => setForm((f) => ({ ...f, constraint_type: "hard" }))}
                  className={cn(
                    "flex-1 rounded-lg border px-3 py-2 text-sm transition-colors",
                    form.constraint_type === "hard"
                      ? "border-red-400 bg-red-50 text-red-700 font-medium"
                      : "border-gray-200 text-gray-600 hover:bg-gray-50"
                  )}
                >
                  Hard — must satisfy
                </button>
                <button
                  onClick={() => setForm((f) => ({ ...f, constraint_type: "soft" }))}
                  className={cn(
                    "flex-1 rounded-lg border px-3 py-2 text-sm transition-colors",
                    form.constraint_type === "soft"
                      ? "border-yellow-400 bg-yellow-50 text-yellow-700 font-medium"
                      : "border-gray-200 text-gray-600 hover:bg-gray-50"
                  )}
                >
                  Soft — best-effort
                </button>
              </div>
            </div>

            {/* Active toggle */}
            <div className="flex items-center justify-between">
              <Label>Rule active</Label>
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
              />
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} className="flex-1">Cancel</Button>
              <Button onClick={handleSave} disabled={loading} className="flex-1 bg-blue-600 hover:bg-blue-700">
                {editingRule ? "Save changes" : "Create rule"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* AI Assistant dialog */}
      <Dialog open={aiDialogOpen} onOpenChange={setAiDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-purple-600" />
              AI Rule Assistant
            </DialogTitle>
            <DialogDescription>
              Describe your rules in plain English and the AI will convert them to structured constraints.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label>Describe your rules</Label>
              <Textarea
                rows={4}
                placeholder={`Example: "Our residents should not work more than 60 hours weekly, John should never do night shifts, and we need at least one senior physician on every weekend shift."`}
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
              />
            </div>
            <Button
              onClick={handleAiParse}
              disabled={aiLoading || !aiInput.trim()}
              className="w-full bg-purple-600 hover:bg-purple-700"
            >
              {aiLoading ? "Analyzing..." : "Parse rules with AI"}
            </Button>
            {aiResult && (
              <div className="rounded-lg bg-purple-50 border border-purple-100 p-4 text-sm text-purple-900 whitespace-pre-wrap">
                {aiResult}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RuleCard({
  rule, scope, label, labelColor, canEdit, onEdit, onDelete
}: {
  rule: GlobalRule | CategoryRule | EmployeeRule;
  scope: string;
  label?: string;
  labelColor?: string;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const meta = RULE_TYPE_OPTIONS.find((o) => o.value === rule.rule_type);
  const value = (rule.parameters as { value?: number })?.value;

  return (
    <div className={cn(
      "flex items-start justify-between p-4 rounded-xl border bg-white shadow-sm",
      !rule.is_active && "opacity-50"
    )}>
      <div className="flex items-start gap-3">
        <div className={cn(
          "mt-0.5 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold shrink-0",
          rule.constraint_type === "hard"
            ? "bg-red-100 text-red-700"
            : "bg-yellow-100 text-yellow-700"
        )}>
          {rule.constraint_type === "hard" ? "H" : "S"}
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-sm text-gray-900">{rule.name}</span>
            {label && (
              <Badge
                className="text-[10px] px-1.5 py-0"
                style={{ backgroundColor: labelColor ? `${labelColor}20` : undefined, color: labelColor ?? undefined }}
              >
                {label}
              </Badge>
            )}
            {!rule.is_active && <Badge className="text-[10px] bg-gray-100 text-gray-500">Inactive</Badge>}
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {meta?.label}{value !== undefined ? ` — ${value}` : ""}
          </p>
        </div>
      </div>
      {canEdit && (
        <div className="flex gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-700" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

function EmptyRules({ scope, onAdd }: { scope: string; onAdd: () => void }) {
  const hints = {
    global: "e.g. Max 60h/week, min 11h rest between shifts",
    category: "e.g. Residents max 4 night shifts/month",
    employee: "e.g. Dr. Smith: no night shifts",
  } as const;
  return (
    <div className="rounded-xl border-2 border-dashed border-gray-200 p-10 text-center">
      <Shield className="h-8 w-8 text-gray-300 mx-auto mb-3" />
      <p className="font-medium text-gray-600 text-sm">No {scope} rules yet</p>
      <p className="text-xs text-gray-400 mt-1 mb-4">{hints[scope as keyof typeof hints]}</p>
      <Button size="sm" variant="outline" onClick={onAdd}>
        <Plus className="mr-1 h-3.5 w-3.5" />Add first rule
      </Button>
    </div>
  );
}
