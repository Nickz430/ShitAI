"use client";

import React, { useState } from "react";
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
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import {
  Plus,
  Pencil,
  Trash2,
  Users,
  Briefcase,
  X,
  Building2,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { RoleCategory, Department } from "@/types";

// ─── Extended Types ───────────────────────────────────────────────────────────

interface RoleCategoryWithCount extends RoleCategory {
  employee_count: number;
}

interface DepartmentWithRoles extends Department {
  roles: RoleCategory[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PRESET_COLORS = [
  "#6366f1",
  "#f97316",
  "#10b981",
  "#3b82f6",
  "#ec4899",
  "#f59e0b",
];

// ─── Form state ───────────────────────────────────────────────────────────────

interface RoleFormData {
  name: string;
  description: string;
  color: string;
  qualifications: string[];
  sort_order: number;
}

const DEFAULT_FORM: RoleFormData = {
  name: "",
  description: "",
  color: PRESET_COLORS[0],
  qualifications: [],
  sort_order: 0,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function InfoTip({ text }: { text: string }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help inline-block ml-1" />
        </TooltipTrigger>
        <TooltipContent className="max-w-[200px] text-xs">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// ─── Color Picker ─────────────────────────────────────────────────────────────

function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="flex gap-2 flex-wrap">
      {PRESET_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={cn(
            "h-7 w-7 rounded-full border-2 transition-all",
            value === c ? "border-foreground scale-110 shadow" : "border-transparent"
          )}
          style={{ backgroundColor: c }}
          aria-label={`Color ${c}`}
        />
      ))}
    </div>
  );
}

// ─── Tag Input ────────────────────────────────────────────────────────────────

function TagInput({
  tags,
  onChange,
  placeholder,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}) {
  const [input, setInput] = useState("");

  const add = () => {
    const trimmed = input.trim();
    if (trimmed && !tags.includes(trimmed)) {
      onChange([...tags, trimmed]);
      setInput("");
    }
  };

  const remove = (tag: string) => {
    onChange(tags.filter((t) => t !== tag));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add();
    } else if (e.key === "Backspace" && !input && tags.length > 0) {
      remove(tags[tags.length - 1]);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder ?? "Type and press Enter…"}
          className="flex-1"
        />
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!input.trim()}>
          Add
        </Button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <Badge key={tag} variant="secondary" className="text-xs gap-1 pr-1">
              {tag}
              <button
                type="button"
                onClick={() => remove(tag)}
                className="rounded-full hover:bg-foreground/10 p-0.5"
                aria-label={`Remove ${tag}`}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Role Form ────────────────────────────────────────────────────────────────

function RoleForm({
  form,
  onChange,
}: {
  form: RoleFormData;
  onChange: (patch: Partial<RoleFormData>) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="role-name">
          Role name <span className="text-destructive">*</span>
        </Label>
        <Input
          id="role-name"
          placeholder="e.g. Registered Nurse"
          value={form.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="role-desc">Description</Label>
        <Textarea
          id="role-desc"
          placeholder="Brief description of this role's responsibilities…"
          rows={2}
          value={form.description}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label className="flex items-center gap-1">
          Color
          <InfoTip text="Used to visually identify this role on the schedule calendar." />
        </Label>
        <ColorPicker value={form.color} onChange={(c) => onChange({ color: c })} />
      </div>

      <div className="space-y-1.5">
        <Label className="flex items-center gap-1">
          Qualifications
          <InfoTip text="Required certifications or skills. Employees must hold these to be assigned to this role." />
        </Label>
        <TagInput
          tags={form.qualifications}
          onChange={(tags) => onChange({ qualifications: tags })}
          placeholder="Type a qualification and press Enter (e.g. BLS)"
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="role-order" className="flex items-center gap-1">
          Sort order
          <InfoTip text="Lower numbers appear first in lists. Use this to control the display order of roles." />
        </Label>
        <Input
          id="role-order"
          type="number"
          min={0}
          value={form.sort_order}
          onChange={(e) => onChange({ sort_order: Number(e.target.value) })}
          className="w-28"
        />
      </div>
    </div>
  );
}

// ─── Role Card ────────────────────────────────────────────────────────────────

function RoleCard({
  role,
  onEdit,
  onDelete,
}: {
  role: RoleCategoryWithCount;
  onEdit: (role: RoleCategoryWithCount) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Card className="group relative overflow-hidden transition-shadow hover:shadow-md">
      {/* Color bar */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1"
        style={{ backgroundColor: role.color }}
      />

      <CardContent className="pl-5 pt-4 pb-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="inline-block h-3 w-3 rounded-full shrink-0"
              style={{ backgroundColor: role.color }}
            />
            <h3 className="font-semibold truncate">{role.name}</h3>
          </div>
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => onEdit(role)}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(role.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        {/* Description */}
        {role.description && (
          <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2">
            {role.description}
          </p>
        )}

        {/* Qualifications */}
        {(role.qualifications ?? []).length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {(role.qualifications ?? []).map((q) => (
              <Badge key={q} variant="outline" className="text-[10px] px-1.5 py-0">
                {q}
              </Badge>
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="mt-3 flex items-center gap-3 pt-3 border-t">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-3.5 w-3.5" />
            <span>
              {role.employee_count} active employee{role.employee_count !== 1 ? "s" : ""}
            </span>
          </div>
          {role.department && (
            <Badge
              variant="secondary"
              className="text-[10px] px-1.5 py-0 ml-auto"
              style={{
                backgroundColor: `${(role.department as Department).color}22`,
                color: (role.department as Department).color,
                borderColor: `${(role.department as Department).color}44`,
              }}
            >
              {(role.department as Department).name}
            </Badge>
          )}
          {!role.is_active && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              Inactive
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Role Dialog ──────────────────────────────────────────────────────────────

function RoleDialog({
  open,
  onOpenChange,
  editing,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: RoleCategoryWithCount | null;
  onSuccess: (role: RoleCategoryWithCount, isEdit: boolean) => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState<RoleFormData>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    if (editing) {
      setForm({
        name: editing.name,
        description: editing.description ?? "",
        color: editing.color,
        qualifications: editing.qualifications ?? [],
        sort_order: editing.sort_order,
      });
    } else {
      setForm(DEFAULT_FORM);
    }
  }, [editing, open]);

  const onChange = (patch: Partial<RoleFormData>) =>
    setForm((p) => ({ ...p, ...patch }));

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      toast({ title: "Role name is required.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        color: form.color,
        qualifications: form.qualifications,
        sort_order: form.sort_order,
      };

      const method = editing ? "PATCH" : "POST";
      const url = editing ? `/api/roles?id=${editing.id}` : "/api/roles";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Request failed");
      }

      const data = await res.json();
      const role: RoleCategoryWithCount = {
        ...data,
        employee_count: editing?.employee_count ?? 0,
      };

      onSuccess(role, !!editing);
      toast({
        title: editing ? "Role updated." : "Role created.",
      });
      onOpenChange(false);
    } catch (err) {
      toast({
        title: editing ? "Failed to update role" : "Failed to create role",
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
          <DialogTitle>{editing ? "Edit role" : "New role category"}</DialogTitle>
        </DialogHeader>
        <RoleForm form={form} onChange={onChange} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={saving}>
            {saving ? "Saving…" : editing ? "Save changes" : "Create role"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Department Overview Section ──────────────────────────────────────────────

function DepartmentOverview({
  departments,
  unassignedRoles,
}: {
  departments: DepartmentWithRoles[];
  unassignedRoles: RoleCategory[];
}) {
  if (departments.length === 0 && unassignedRoles.length === 0) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Building2 className="h-5 w-5 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Department overview</h2>
      </div>
      <p className="text-sm text-muted-foreground -mt-2">
        Roles organized by department. Roles can be assigned to departments from their edit dialog.
      </p>

      <div className="space-y-3">
        {departments.map((dept) => (
          <Card key={dept.id}>
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-3">
                <span
                  className="inline-block h-3 w-3 rounded-full"
                  style={{ backgroundColor: dept.color }}
                />
                <h3 className="font-medium">{dept.name}</h3>
                <Badge variant="secondary" className="text-xs ml-auto">
                  {dept.roles.length} role{dept.roles.length !== 1 ? "s" : ""}
                </Badge>
              </div>
              {dept.roles.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No roles assigned to this department yet.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {dept.roles.map((role) => (
                    <div
                      key={role.id}
                      className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
                    >
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: role.color }}
                      />
                      {role.name}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {unassignedRoles.length > 0 && (
          <Card className="border-dashed">
            <CardContent className="pt-4 pb-4">
              <div className="flex items-center gap-2 mb-3">
                <h3 className="font-medium text-muted-foreground">Unassigned roles</h3>
                <Badge variant="outline" className="text-xs ml-auto">
                  {unassignedRoles.length}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {unassignedRoles.map((role) => (
                  <div
                    key={role.id}
                    className="flex items-center gap-1.5 rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground"
                  >
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: role.color }}
                    />
                    {role.name}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-muted mb-4">
        <Briefcase className="h-10 w-10 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold">No roles yet</h3>
      <p className="mt-1 text-sm text-muted-foreground max-w-xs">
        Create role categories to organize your staff and set up staffing requirements for each shift.
      </p>
      <Button className="mt-6" onClick={onAdd}>
        <Plus className="mr-2 h-4 w-4" />
        Create first role
      </Button>
    </div>
  );
}

// ─── Main Client Component ────────────────────────────────────────────────────

interface RolesClientProps {
  initialRoles: RoleCategoryWithCount[];
  departments: DepartmentWithRoles[];
  unassignedRoles: RoleCategory[];
}

export default function RolesClient({
  initialRoles,
  departments,
  unassignedRoles: initialUnassigned,
}: RolesClientProps) {
  const { toast } = useToast();
  const [roles, setRoles] = useState<RoleCategoryWithCount[]>(initialRoles);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<RoleCategoryWithCount | null>(null);

  // Keep unassigned roles in sync with state
  const localUnassigned = roles.filter((r) => !r.dept_id);
  const localDepts = departments.map((d) => ({
    ...d,
    roles: roles.filter((r) => r.dept_id === d.id),
  }));

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (role: RoleCategoryWithCount) => {
    setEditing(role);
    setDialogOpen(true);
  };

  const handleSuccess = (role: RoleCategoryWithCount, isEdit: boolean) => {
    if (isEdit) {
      setRoles((prev) => prev.map((r) => (r.id === role.id ? role : r)));
    } else {
      setRoles((prev) => [...prev, role]);
    }
  };

  const handleDelete = async (id: string) => {
    const role = roles.find((r) => r.id === id);
    if (!role) return;
    if (
      !confirm(
        `Delete "${role.name}"? This will remove it from all employees and shift requirements. This cannot be undone.`
      )
    )
      return;

    try {
      const res = await fetch(`/api/roles?id=${id}`, { method: "DELETE" });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Delete failed");
      }
      setRoles((prev) => prev.filter((r) => r.id !== id));
      toast({ title: `"${role.name}" deleted.` });
    } catch (err) {
      toast({
        title: "Delete failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    }
  };

  const activeCount = roles.filter((r) => r.is_active).length;
  const totalEmployees = roles.reduce((sum, r) => sum + r.employee_count, 0);

  return (
    <TooltipProvider>
      <div className="p-6 max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Role Categories</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Define the roles in your organization, their required qualifications, and staffing rules.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2">
              <Badge variant="outline" className="text-sm">
                {activeCount} active role{activeCount !== 1 ? "s" : ""}
              </Badge>
              <Badge variant="secondary" className="text-sm">
                {totalEmployees} staff assigned
              </Badge>
            </div>
            <Button onClick={openNew}>
              <Plus className="mr-2 h-4 w-4" />
              New role
            </Button>
          </div>
        </div>

        {/* Role cards grid */}
        {roles.length === 0 ? (
          <EmptyState onAdd={openNew} />
        ) : (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-muted-foreground uppercase tracking-wide text-xs">
                All roles ({roles.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {roles.map((role) => (
                <RoleCard
                  key={role.id}
                  role={role}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              ))}
              {/* Add new card */}
              <button
                type="button"
                onClick={openNew}
                className="rounded-lg border-2 border-dashed border-border hover:border-primary/50 hover:bg-muted/30 transition-all p-6 flex flex-col items-center justify-center gap-2 text-muted-foreground group min-h-[140px]"
              >
                <div className="h-10 w-10 rounded-full bg-muted group-hover:bg-primary/10 flex items-center justify-center transition-colors">
                  <Plus className="h-5 w-5 group-hover:text-primary transition-colors" />
                </div>
                <span className="text-sm font-medium group-hover:text-primary transition-colors">
                  New role
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Department overview */}
        {(departments.length > 0 || localUnassigned.length > 0) && (
          <>
            <Separator />
            <DepartmentOverview
              departments={localDepts}
              unassignedRoles={localUnassigned}
            />
          </>
        )}

        {/* Dialog */}
        <RoleDialog
          open={dialogOpen}
          onOpenChange={(v) => {
            setDialogOpen(v);
            if (!v) setEditing(null);
          }}
          editing={editing}
          onSuccess={handleSuccess}
        />
      </div>
    </TooltipProvider>
  );
}
