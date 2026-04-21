"use client";

import React, { useState, useMemo, useTransition } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import {
  UserPlus,
  Search,
  MoreHorizontal,
  Pencil,
  Users,
  ChevronDown,
  CheckCircle2,
  XCircle,
  Filter,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Employee, RoleCategory, Department } from "@/types";
import { createClient } from "@/lib/supabase/client";

// ─── Types ────────────────────────────────────────────────────────────────────

interface EmployeeFormData {
  name: string;
  email: string;
  role_category_id: string;
  dept_id: string;
  fte: number;
  contract_type: string;
  qualifications: string;
  is_active: boolean;
  notes: string;
}

const DEFAULT_FORM: EmployeeFormData = {
  name: "",
  email: "",
  role_category_id: "",
  dept_id: "",
  fte: 1.0,
  contract_type: "",
  qualifications: "",
  is_active: true,
  notes: "",
};

const FTE_OPTIONS = [0.2, 0.4, 0.6, 0.8, 1.0];

// ─── Employee Form ────────────────────────────────────────────────────────────

function EmployeeForm({
  form,
  onChange,
  roleCategories,
  departments,
}: {
  form: EmployeeFormData;
  onChange: (patch: Partial<EmployeeFormData>) => void;
  roleCategories: RoleCategory[];
  departments: Department[];
}) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="emp-name">
            Full name <span className="text-destructive">*</span>
          </Label>
          <Input
            id="emp-name"
            placeholder="Jane Doe"
            value={form.name}
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="emp-email">
            Email <span className="text-destructive">*</span>
          </Label>
          <Input
            id="emp-email"
            type="email"
            placeholder="jane@org.com"
            value={form.email}
            onChange={(e) => onChange({ email: e.target.value })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="emp-role">Role category</Label>
          <Select
            value={form.role_category_id}
            onValueChange={(v) => onChange({ role_category_id: v })}
          >
            <SelectTrigger id="emp-role">
              <SelectValue placeholder="Select role…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">None</SelectItem>
              {roleCategories.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: r.color }}
                    />
                    {r.name}
                  </div>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="emp-dept">Department</Label>
          <Select
            value={form.dept_id}
            onValueChange={(v) => onChange({ dept_id: v })}
          >
            <SelectTrigger id="emp-dept">
              <SelectValue placeholder="Select department…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">None</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>FTE: {form.fte.toFixed(1)}</Label>
        <div className="flex gap-2">
          {FTE_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => onChange({ fte: opt })}
              className={cn(
                "flex-1 rounded border py-1.5 text-sm font-medium transition-all",
                form.fte === opt
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:border-primary/50"
              )}
            >
              {opt.toFixed(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-contract">Contract type</Label>
        <Input
          id="emp-contract"
          placeholder="e.g. Permanent, Agency, PRN"
          value={form.contract_type}
          onChange={(e) => onChange({ contract_type: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-quals">Qualifications (comma-separated)</Label>
        <Input
          id="emp-quals"
          placeholder="BLS, ACLS, Pediatrics"
          value={form.qualifications}
          onChange={(e) => onChange({ qualifications: e.target.value })}
        />
        {form.qualifications && (
          <div className="flex flex-wrap gap-1 mt-1">
            {form.qualifications
              .split(",")
              .map((q) => q.trim())
              .filter(Boolean)
              .map((q) => (
                <Badge key={q} variant="secondary" className="text-xs">
                  {q}
                </Badge>
              ))}
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="emp-notes">Notes</Label>
        <Textarea
          id="emp-notes"
          placeholder="Any additional information about this employee…"
          rows={3}
          value={form.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
        />
      </div>

      <div className="flex items-center gap-3 py-1">
        <Switch
          id="emp-active"
          checked={form.is_active}
          onCheckedChange={(v) => onChange({ is_active: v })}
        />
        <Label htmlFor="emp-active" className="cursor-pointer">
          Active employee
        </Label>
      </div>
    </div>
  );
}

// ─── Add Employee Dialog ──────────────────────────────────────────────────────

function AddEmployeeDialog({
  open,
  onOpenChange,
  roleCategories,
  departments,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  roleCategories: RoleCategory[];
  departments: Department[];
  onSuccess: (emp: Employee) => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<EmployeeFormData>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  const onChange = (patch: Partial<EmployeeFormData>) =>
    setForm((p) => ({ ...p, ...patch }));

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      toast({ title: "Name and email are required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        role_category_id: form.role_category_id || null,
        dept_id: form.dept_id || null,
        fte: form.fte,
        contract_type: form.contract_type || null,
        qualifications: form.qualifications
          ? form.qualifications.split(",").map((q) => q.trim()).filter(Boolean)
          : [],
        is_active: form.is_active,
        notes: form.notes || null,
        tags: [],
      };
      const { data, error } = await supabase
        .from("employees")
        .insert(payload)
        .select(
          "*, role_category:role_categories(id, name, color), department:departments(id, name, color)"
        )
        .single();
      if (error) throw error;
      onSuccess(data as Employee);
      toast({ title: "Employee added successfully." });
      setForm(DEFAULT_FORM);
      onOpenChange(false);
    } catch (err) {
      toast({
        title: "Failed to add employee",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add employee</DialogTitle>
        </DialogHeader>
        <EmployeeForm
          form={form}
          onChange={onChange}
          roleCategories={roleCategories}
          departments={departments}
        />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? "Saving…" : "Add employee"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Edit Employee Sheet ──────────────────────────────────────────────────────

function EditEmployeeSheet({
  employee,
  onOpenChange,
  roleCategories,
  departments,
  onSuccess,
  onDelete,
}: {
  employee: Employee | null;
  onOpenChange: (v: boolean) => void;
  roleCategories: RoleCategory[];
  departments: Department[];
  onSuccess: (emp: Employee) => void;
  onDelete: (id: string) => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<EmployeeFormData>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  React.useEffect(() => {
    if (employee) {
      setForm({
        name: employee.name,
        email: employee.email,
        role_category_id: employee.role_category_id ?? "",
        dept_id: employee.dept_id ?? "",
        fte: employee.fte,
        contract_type: employee.contract_type ?? "",
        qualifications: (employee.qualifications ?? []).join(", "),
        is_active: employee.is_active,
        notes: employee.notes ?? "",
      });
    }
  }, [employee]);

  const onChange = (patch: Partial<EmployeeFormData>) =>
    setForm((p) => ({ ...p, ...patch }));

  const handleSave = async () => {
    if (!employee) return;
    if (!form.name.trim() || !form.email.trim()) {
      toast({ title: "Name and email are required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        role_category_id: form.role_category_id || null,
        dept_id: form.dept_id || null,
        fte: form.fte,
        contract_type: form.contract_type || null,
        qualifications: form.qualifications
          ? form.qualifications.split(",").map((q) => q.trim()).filter(Boolean)
          : [],
        is_active: form.is_active,
        notes: form.notes || null,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase
        .from("employees")
        .update(payload)
        .eq("id", employee.id)
        .select(
          "*, role_category:role_categories(id, name, color), department:departments(id, name, color)"
        )
        .single();
      if (error) throw error;
      onSuccess(data as Employee);
      toast({ title: "Employee updated." });
      onOpenChange(false);
    } catch (err) {
      toast({
        title: "Failed to update employee",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!employee) return;
    if (!confirm(`Remove ${employee.name} from staff? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("employees").delete().eq("id", employee.id);
      if (error) throw error;
      onDelete(employee.id);
      toast({ title: "Employee removed." });
      onOpenChange(false);
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Sheet open={!!employee} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader className="mb-4">
          <SheetTitle>Edit employee</SheetTitle>
        </SheetHeader>
        {employee && (
          <>
            <EmployeeForm
              form={form}
              onChange={onChange}
              roleCategories={roleCategories}
              departments={departments}
            />
            <Separator className="my-4" />
            <div className="flex gap-2">
              <Button onClick={handleSave} disabled={saving} className="flex-1">
                {saving ? "Saving…" : "Save changes"}
              </Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Removing…" : "Remove"}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-muted mb-4">
        <Users className="h-10 w-10 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold">No employees yet</h3>
      <p className="mt-1 text-sm text-muted-foreground max-w-xs">
        Add your first employee to start scheduling. You can also import from a CSV later.
      </p>
      <Button className="mt-6" onClick={onAdd}>
        <UserPlus className="mr-2 h-4 w-4" />
        Add first employee
      </Button>
    </div>
  );
}

// ─── Table Skeleton ───────────────────────────────────────────────────────────

function TableSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 p-3 rounded-lg border">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-6 w-14 rounded-full ml-auto" />
        </div>
      ))}
    </div>
  );
}

// ─── Main Client Component ────────────────────────────────────────────────────

interface StaffClientProps {
  initialEmployees: Employee[];
  roleCategories: RoleCategory[];
  departments: Department[];
}

export default function StaffClient({
  initialEmployees,
  roleCategories,
  departments,
}: StaffClientProps) {
  const { toast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>(initialEmployees);
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addOpen, setAddOpen] = useState(false);
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);
  const [isLoading] = useState(false);
  const [, startTransition] = useTransition();

  // Filtering
  const filtered = useMemo(() => {
    return employees.filter((emp) => {
      const matchesSearch =
        !search ||
        emp.name.toLowerCase().includes(search.toLowerCase()) ||
        emp.email.toLowerCase().includes(search.toLowerCase());
      const matchesRole =
        filterRole === "all" || emp.role_category_id === filterRole;
      const matchesStatus =
        filterStatus === "all" ||
        (filterStatus === "active" && emp.is_active) ||
        (filterStatus === "inactive" && !emp.is_active);
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [employees, search, filterRole, filterStatus]);

  // Selection helpers
  const allSelected =
    filtered.length > 0 && filtered.every((e) => selected.has(e.id));
  const someSelected = selected.size > 0;

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((e) => e.id)));
    }
  };

  // Bulk actions
  const bulkSetActive = async (isActive: boolean) => {
    const ids = Array.from(selected);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("employees")
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .in("id", ids);
      if (error) throw error;
      setEmployees((prev) =>
        prev.map((e) => (ids.includes(e.id) ? { ...e, is_active: isActive } : e))
      );
      setSelected(new Set());
      toast({
        title: `${ids.length} employee${ids.length > 1 ? "s" : ""} ${isActive ? "activated" : "deactivated"}.`,
      });
    } catch (err) {
      toast({
        title: "Bulk action failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const handleAddSuccess = (emp: Employee) => {
    setEmployees((prev) => [emp, ...prev]);
  };

  const handleEditSuccess = (emp: Employee) => {
    setEmployees((prev) => prev.map((e) => (e.id === emp.id ? emp : e)));
  };

  const handleDelete = (id: string) => {
    setEmployees((prev) => prev.filter((e) => e.id !== id));
  };

  const activeCount = employees.filter((e) => e.is_active).length;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Staff</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage your employees, roles, and scheduling availability.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-sm font-medium">
            {employees.length} total · {activeCount} active
          </Badge>
          <Button onClick={() => setAddOpen(true)}>
            <UserPlus className="mr-2 h-4 w-4" />
            Add employee
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-4 pb-4">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            <Select value={filterRole} onValueChange={setFilterRole}>
              <SelectTrigger className="w-48">
                <Filter className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                {roleCategories.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    <div className="flex items-center gap-2">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: r.color }}
                      />
                      {r.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="All status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>

            {someSelected && (
              <div className="flex items-center gap-2 ml-auto border rounded-lg px-3 py-1.5 bg-muted/50">
                <span className="text-sm font-medium">{selected.size} selected</span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-green-600 hover:text-green-700"
                  onClick={() => bulkSetActive(true)}
                >
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                  Activate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-muted-foreground hover:text-foreground"
                  onClick={() => bulkSetActive(false)}
                >
                  <XCircle className="mr-1 h-3.5 w-3.5" />
                  Deactivate
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Table / Content */}
      <Card>
        {isLoading ? (
          <CardContent className="pt-4">
            <TableSkeleton />
          </CardContent>
        ) : employees.length === 0 ? (
          <EmptyState onAdd={() => setAddOpen(true)} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="w-10 px-4 py-3">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleAll}
                      aria-label="Select all"
                    />
                  </th>
                  <th className="px-3 py-3 text-left font-medium text-muted-foreground">
                    Name
                  </th>
                  <th className="px-3 py-3 text-left font-medium text-muted-foreground">
                    Email
                  </th>
                  <th className="px-3 py-3 text-left font-medium text-muted-foreground">
                    Role
                  </th>
                  <th className="px-3 py-3 text-left font-medium text-muted-foreground">
                    Department
                  </th>
                  <th className="px-3 py-3 text-left font-medium text-muted-foreground">
                    FTE
                  </th>
                  <th className="px-3 py-3 text-left font-medium text-muted-foreground">
                    Status
                  </th>
                  <th className="px-3 py-3 text-right font-medium text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                      No employees match your filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((emp) => {
                    const role = emp.role_category as RoleCategory | undefined;
                    const dept = emp.department as Department | undefined;
                    return (
                      <tr
                        key={emp.id}
                        className={cn(
                          "hover:bg-muted/30 transition-colors",
                          selected.has(emp.id) && "bg-primary/5"
                        )}
                      >
                        <td className="px-4 py-3">
                          <Checkbox
                            checked={selected.has(emp.id)}
                            onCheckedChange={() => toggleSelect(emp.id)}
                            aria-label={`Select ${emp.name}`}
                          />
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() => setEditEmployee(emp)}
                            className="font-medium hover:underline text-left"
                          >
                            {emp.name}
                          </button>
                          {(emp.qualifications ?? []).length > 0 && (
                            <div className="mt-0.5 flex gap-1 flex-wrap">
                              {(emp.qualifications ?? []).slice(0, 2).map((q) => (
                                <Badge key={q} variant="outline" className="text-[10px] px-1 py-0">
                                  {q}
                                </Badge>
                              ))}
                              {(emp.qualifications ?? []).length > 2 && (
                                <span className="text-[10px] text-muted-foreground">
                                  +{(emp.qualifications ?? []).length - 2}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">{emp.email}</td>
                        <td className="px-3 py-3">
                          {role ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-block h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: role.color }}
                              />
                              <span>{role.name}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {dept ? (
                            <Badge variant="secondary" className="text-xs">
                              {dept.name}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Badge variant="outline" className="text-xs">
                            {emp.fte.toFixed(1)}
                          </Badge>
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            className={cn(
                              "text-xs",
                              emp.is_active
                                ? "bg-green-100 text-green-700 hover:bg-green-100"
                                : "bg-muted text-muted-foreground hover:bg-muted"
                            )}
                          >
                            {emp.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setEditEmployee(emp)}>
                                <Pencil className="mr-2 h-3.5 w-3.5" />
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={async () => {
                                  const supabase = createClient();
                                  await supabase
                                    .from("employees")
                                    .update({
                                      is_active: !emp.is_active,
                                      updated_at: new Date().toISOString(),
                                    })
                                    .eq("id", emp.id);
                                  setEmployees((prev) =>
                                    prev.map((e) =>
                                      e.id === emp.id
                                        ? { ...e, is_active: !e.is_active }
                                        : e
                                    )
                                  );
                                }}
                              >
                                {emp.is_active ? (
                                  <>
                                    <XCircle className="mr-2 h-3.5 w-3.5" />
                                    Deactivate
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                                    Activate
                                  </>
                                )}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Footer count */}
      {filtered.length > 0 && (
        <p className="text-xs text-muted-foreground text-center">
          Showing {filtered.length} of {employees.length} employees
        </p>
      )}

      {/* Dialogs */}
      <AddEmployeeDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        roleCategories={roleCategories}
        departments={departments}
        onSuccess={handleAddSuccess}
      />

      <EditEmployeeSheet
        employee={editEmployee}
        onOpenChange={(v) => { if (!v) setEditEmployee(null); }}
        roleCategories={roleCategories}
        departments={departments}
        onSuccess={handleEditSuccess}
        onDelete={handleDelete}
      />
    </div>
  );
}
