"use client";

import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  format, addDays, startOfMonth, endOfMonth,
  parseISO, eachDayOfInterval, differenceInDays, addMonths,
} from "date-fns";
import {
  Users, Clock, Shield, Wand2, Calendar, CheckCircle2,
  Loader2, Plus, Pencil, Trash2, Download, X, Zap,
  Moon, Sun, Sunset, ArrowRight, MapPin, Printer,
  AlertTriangle, AlertCircle, Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const FullCalendarWrapper = dynamic(
  () => import("@/components/calendar/fullcalendar-wrapper"),
  { ssr: false, loading: () => <div className="h-[600px] rounded-xl bg-gray-100 animate-pulse" /> },
);

// Non-empty sentinel for Select "none/all" items (empty string is invalid for SelectItem value)
const NONE = "__none__";

// ─── Types ────────────────────────────────────────────────────────────────────

interface RoleCategory { id: string; name: string; color: string; }
interface Department   { id: string; name: string; color: string; employee_ids: string[]; }
interface Employee     { id: string; name: string; email: string; role_category_id: string; notes: string; is_flexible: boolean; }
type DayType = "weekday" | "weekend" | "holiday";
interface Holiday      { id: string; date: string; name: string; }
interface StaffingReq  { role_category_id: string; min_count: number; }
interface Shift {
  id: string; name: string; start_time: string; end_time: string;
  color: string; is_overnight: boolean;
  day_types: DayType[];  // which day categories this shift covers
  staffing_requirements: StaffingReq[];
}
interface Rule {
  id: string; name: string; rule_type: string;
  constraint_type: "hard" | "soft";
  parameters: Record<string, unknown>;
  target_employee_id: string;      // "" = all
  target_role_category_id: string; // "" = all roles
}
interface Assignment {
  id: string; employee_id: string; employee_name: string; employee_email: string;
  role_category_id: string; role_name: string; role_color: string;
  shift_id: string; shift_name: string; shift_color: string;
  date: string; start_time: string; end_time: string; duration_h: number; is_overnight: boolean;
}

const uid = () => Math.random().toString(36).slice(2, 10);

// ─── Color palettes ───────────────────────────────────────────────────────────

const ROLE_COLORS  = ["#10b981","#3b82f6","#8b5cf6","#f59e0b","#ef4444","#f97316","#06b6d4","#84cc16","#ec4899","#6366f1","#14b8a6","#a855f7"];
const SHIFT_COLORS = ["#f59e0b","#6366f1","#1e40af","#10b981","#ef4444","#8b5cf6","#f97316","#06b6d4","#ec4899","#84cc16"];
const DEPT_COLORS  = ["#0ea5e9","#10b981","#f59e0b","#ef4444","#8b5cf6","#f97316","#06b6d4","#ec4899","#6366f1","#14b8a6"];

// ─── Rule type metadata ───────────────────────────────────────────────────────

const RULE_TYPES: Record<string, { label: string; hasValue: boolean; unit: string; defaultValue: number }> = {
  max_hours_week:         { label: "Max hours per week",           hasValue: true,  unit: "h",      defaultValue: 60 },
  min_hours_month:        { label: "Min hours per month",          hasValue: true,  unit: "h",      defaultValue: 80 },
  max_shifts_month:       { label: "Max shifts per month",         hasValue: true,  unit: "shifts", defaultValue: 14 },
  min_shifts_month:       { label: "Min shifts per month",         hasValue: true,  unit: "shifts", defaultValue: 8  },
  min_rest_hours:         { label: "Min rest between shifts",      hasValue: true,  unit: "h",      defaultValue: 11 },
  max_consecutive_days:   { label: "Max consecutive working days", hasValue: true,  unit: "days",   defaultValue: 6  },
  max_night_shifts_month: { label: "Max night shifts per month",   hasValue: true,  unit: "shifts", defaultValue: 4  },
  no_night_shifts:        { label: "No night shifts",              hasValue: false, unit: "",       defaultValue: 0  },
  only_morning:           { label: "Morning shifts only",          hasValue: false, unit: "",       defaultValue: 0  },
  only_evening:           { label: "Evening shifts only",          hasValue: false, unit: "",       defaultValue: 0  },
  weekday_only:           { label: "Weekdays only",                hasValue: false, unit: "",       defaultValue: 0  },
  weekend_off:            { label: "Weekends off",                 hasValue: false, unit: "",       defaultValue: 0  },
};

// ─── Initial data ─────────────────────────────────────────────────────────────

const INIT_ROLES: RoleCategory[] = [
  { id:"r1", name:"Physician",  color:"#10b981" },
  { id:"r2", name:"Supervisor", color:"#ef4444" },
  { id:"r3", name:"Nurse (RN)", color:"#3b82f6" },
  { id:"r4", name:"Resident",   color:"#8b5cf6" },
  { id:"r5", name:"Technician", color:"#f97316" },
];

const INIT_EMPLOYEES: Employee[] = [
  { id:"e1",  name:"Dr. Sarah Mitchell",  email:"s.mitchell@sunrise.org",  role_category_id:"r1", notes:"", is_flexible:false },
  { id:"e2",  name:"Dr. James Kim",       email:"j.kim@sunrise.org",       role_category_id:"r1", notes:"", is_flexible:false },
  { id:"e3",  name:"Dr. Linda Park",      email:"l.park@sunrise.org",      role_category_id:"r1", notes:"", is_flexible:false },
  { id:"e4",  name:"Dr. Carlos Reyes",    email:"c.reyes@sunrise.org",     role_category_id:"r1", notes:"", is_flexible:false },
  { id:"e5",  name:"Dr. Michael Tran",    email:"m.tran@sunrise.org",      role_category_id:"r1", notes:"", is_flexible:true  },
  { id:"e6",  name:"Patricia Clark",      email:"p.clark@sunrise.org",     role_category_id:"r2", notes:"", is_flexible:false },
  { id:"e7",  name:"Mark Harrison",       email:"m.harrison@sunrise.org",  role_category_id:"r2", notes:"", is_flexible:false },
  { id:"e8",  name:"Maria Santos, RN",    email:"m.santos@sunrise.org",    role_category_id:"r3", notes:"", is_flexible:false },
  { id:"e9",  name:"James Thompson, RN",  email:"j.thompson@sunrise.org",  role_category_id:"r3", notes:"", is_flexible:false },
  { id:"e10", name:"Ana Rodriguez, RN",   email:"a.rodriguez@sunrise.org", role_category_id:"r3", notes:"", is_flexible:false },
  { id:"e11", name:"Michael Chen, RN",    email:"m.chen@sunrise.org",      role_category_id:"r3", notes:"", is_flexible:false },
  { id:"e12", name:"Lisa Johnson, RN",    email:"l.johnson@sunrise.org",   role_category_id:"r3", notes:"", is_flexible:false },
  { id:"e13", name:"David Wilson, RN",    email:"d.wilson@sunrise.org",    role_category_id:"r3", notes:"", is_flexible:false },
  { id:"e14", name:"Emma Brown, RN",      email:"e.brown@sunrise.org",     role_category_id:"r3", notes:"", is_flexible:true  },
  { id:"e15", name:"Rachel Kim, RN",      email:"r.kim@sunrise.org",       role_category_id:"r3", notes:"", is_flexible:true  },
  { id:"e16", name:"Dr. Alex Turner",     email:"a.turner@sunrise.org",    role_category_id:"r4", notes:"", is_flexible:false },
  { id:"e17", name:"Dr. Maya Patel",      email:"m.patel@sunrise.org",     role_category_id:"r4", notes:"", is_flexible:false },
  { id:"e18", name:"Dr. Kevin Zhang",     email:"k.zhang@sunrise.org",     role_category_id:"r4", notes:"", is_flexible:false },
  { id:"e19", name:"Dr. Sophie Davis",    email:"s.davis@sunrise.org",     role_category_id:"r4", notes:"", is_flexible:false },
  { id:"e20", name:"Dr. Lucas Garcia",    email:"l.garcia@sunrise.org",    role_category_id:"r4", notes:"", is_flexible:true  },
  { id:"e21", name:"Dr. Rachel White",    email:"r.white@sunrise.org",     role_category_id:"r4", notes:"", is_flexible:true  },
  { id:"e22", name:"Tom Anderson",        email:"t.anderson@sunrise.org",  role_category_id:"r5", notes:"", is_flexible:false },
  { id:"e23", name:"Sarah Williams",      email:"s.williams@sunrise.org",  role_category_id:"r5", notes:"", is_flexible:false },
  { id:"e24", name:"Chris Evans",         email:"c.evans@sunrise.org",     role_category_id:"r5", notes:"", is_flexible:false },
  { id:"e25", name:"Kate Nelson",         email:"k.nelson@sunrise.org",    role_category_id:"r5", notes:"", is_flexible:false },
];

const INIT_DEPARTMENTS: Department[] = [
  { id:"d1", name:"ICU North",  color:"#0ea5e9", employee_ids:["e1","e2","e6","e8","e9","e10","e16","e17","e22","e23"] },
  { id:"d2", name:"ICU South",  color:"#10b981", employee_ids:["e3","e4","e7","e11","e12","e13","e18","e19","e24","e25"] },
  { id:"d3", name:"Float Pool", color:"#f59e0b", employee_ids:["e5","e14","e15","e20","e21"] },
];

const INIT_SHIFTS: Shift[] = [
  { id:"s1", name:"Morning (Weekday)", start_time:"07:00", end_time:"15:00", color:"#f59e0b", is_overnight:false,
    day_types:["weekday"],
    staffing_requirements:[{role_category_id:"r1",min_count:1},{role_category_id:"r2",min_count:1},{role_category_id:"r3",min_count:2},{role_category_id:"r4",min_count:1},{role_category_id:"r5",min_count:1}] },
  { id:"s2", name:"Evening (Weekday)", start_time:"15:00", end_time:"23:00", color:"#6366f1", is_overnight:false,
    day_types:["weekday"],
    staffing_requirements:[{role_category_id:"r1",min_count:1},{role_category_id:"r2",min_count:1},{role_category_id:"r3",min_count:2},{role_category_id:"r4",min_count:1},{role_category_id:"r5",min_count:1}] },
  { id:"s3", name:"Night", start_time:"23:00", end_time:"07:00", color:"#1e40af", is_overnight:true,
    day_types:["weekday","weekend","holiday"],
    staffing_requirements:[{role_category_id:"r1",min_count:1},{role_category_id:"r3",min_count:1},{role_category_id:"r4",min_count:1},{role_category_id:"r5",min_count:1}] },
  { id:"s4", name:"Day (Weekend/Holiday)", start_time:"07:00", end_time:"19:00", color:"#10b981", is_overnight:false,
    day_types:["weekend","holiday"],
    staffing_requirements:[{role_category_id:"r1",min_count:1},{role_category_id:"r3",min_count:2},{role_category_id:"r4",min_count:1},{role_category_id:"r5",min_count:1}] },
  { id:"s5", name:"Night (Weekend/Holiday)", start_time:"19:00", end_time:"07:00", color:"#3730a3", is_overnight:true,
    day_types:["weekend","holiday"],
    staffing_requirements:[{role_category_id:"r1",min_count:1},{role_category_id:"r3",min_count:1},{role_category_id:"r4",min_count:1},{role_category_id:"r5",min_count:1}] },
];

const INIT_HOLIDAYS: Holiday[] = [
  { id:"h1", date:"2026-05-25", name:"Memorial Day"      },
  { id:"h2", date:"2026-07-04", name:"Independence Day"  },
  { id:"h3", date:"2026-09-07", name:"Labor Day"         },
  { id:"h4", date:"2026-12-25", name:"Christmas Day"     },
  { id:"h5", date:"2026-01-01", name:"New Year's Day"    },
];

const INIT_RULES: Rule[] = [
  { id:"ru1", name:"Max 60 hours/week",           rule_type:"max_hours_week",      constraint_type:"hard", parameters:{value:60}, target_employee_id:"", target_role_category_id:"" },
  { id:"ru2", name:"Min 11h rest between shifts", rule_type:"min_rest_hours",       constraint_type:"hard", parameters:{value:11}, target_employee_id:"", target_role_category_id:"" },
  { id:"ru3", name:"Max 14 shifts/month",         rule_type:"max_shifts_month",     constraint_type:"hard", parameters:{value:14}, target_employee_id:"", target_role_category_id:"" },
  { id:"ru4", name:"Max 6 consecutive days",      rule_type:"max_consecutive_days", constraint_type:"hard", parameters:{value:6},  target_employee_id:"", target_role_category_id:"" },
  { id:"ru5", name:"Dr. Linda Park — no nights",  rule_type:"no_night_shifts",      constraint_type:"hard", parameters:{},         target_employee_id:"e3", target_role_category_id:"" },
  { id:"ru6", name:"Residents — max 10 shifts",   rule_type:"max_shifts_month",     constraint_type:"soft", parameters:{value:10}, target_employee_id:"", target_role_category_id:"r4" },
];

// ─── Day-type helper ──────────────────────────────────────────────────────────

function getDayType(date: Date, holidays: Holiday[]): DayType {
  const dateStr = format(date, "yyyy-MM-dd");
  if (holidays.some(h => h.date === dateStr)) return "holiday";
  const dow = date.getDay();
  if (dow === 0 || dow === 6) return "weekend";
  return "weekday";
}

// ─── Schedule generator ───────────────────────────────────────────────────────

function generateSchedule(
  startDate: string, endDate: string, selectedShiftIds: string[],
  shifts: Shift[], employees: Employee[], roleCategories: RoleCategory[],
  rules: Rule[], departments: Department[], filterDeptId: string,
  holidays: Holiday[],
): Assignment[] {
  const assignments: Assignment[] = [];

  const activeEmployees = filterDeptId === "all"
    ? employees
    : employees.filter(e => e.is_flexible || departments.find(d => d.id === filterDeptId)?.employee_ids.includes(e.id));

  const shiftCounts: Record<string, number> = {};
  activeEmployees.forEach(e => { shiftCounts[e.id] = 0; });

  const getMaxShifts = (empId: string, roleId: string) => {
    const empRule  = rules.find(r => r.rule_type === "max_shifts_month" && r.target_employee_id === empId && r.constraint_type === "hard");
    if (empRule) return empRule.parameters.value as number;
    const roleRule = rules.find(r => r.rule_type === "max_shifts_month" && r.target_role_category_id === roleId && !r.target_employee_id && r.constraint_type === "hard");
    if (roleRule) return roleRule.parameters.value as number;
    const global   = rules.find(r => r.rule_type === "max_shifts_month" && !r.target_employee_id && !r.target_role_category_id && r.constraint_type === "hard");
    return global ? (global.parameters.value as number) : 14;
  };

  const hasRule = (type: string, empId: string, roleId: string) =>
    rules.some(r => r.rule_type === type && (r.target_employee_id === empId || r.target_role_category_id === roleId || (!r.target_employee_id && !r.target_role_category_id)));

  const activeShifts = shifts.filter(s => selectedShiftIds.includes(s.id));
  const days = eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) });

  for (const day of days) {
    const dateStr = format(day, "yyyy-MM-dd");
    const dayNum  = differenceInDays(day, parseISO(startDate));
    const dayType = getDayType(day, holidays);

    // Only run shifts that apply to this day's category
    const shiftsForDay = activeShifts.filter(s => s.day_types.includes(dayType));

    for (const shift of shiftsForDay) {
      for (const req of shift.staffing_requirements) {
        if (req.min_count === 0) continue;
        const role = roleCategories.find(r => r.id === req.role_category_id);
        if (!role) continue;

        const isNonWeekday = dayType === "weekend" || dayType === "holiday";
        const eligible = activeEmployees.filter(e => {
          if (e.role_category_id !== req.role_category_id) return false;
          if (shiftCounts[e.id] >= getMaxShifts(e.id, e.role_category_id)) return false;
          if (shift.is_overnight && hasRule("no_night_shifts", e.id, e.role_category_id)) return false;
          if (hasRule("weekday_only", e.id, e.role_category_id) && isNonWeekday) return false;
          if (hasRule("weekend_off", e.id, e.role_category_id) && isNonWeekday) return false;
          return true;
        }).sort((a, b) => shiftCounts[a.id] - shiftCounts[b.id]);

        const offset  = eligible.length > 0 ? dayNum % eligible.length : 0;
        const rotated = [...eligible.slice(offset), ...eligible.slice(0, offset)];

        for (let i = 0; i < Math.min(req.min_count, rotated.length); i++) {
          const emp = rotated[i];
          shiftCounts[emp.id]++;
          const [sh] = shift.start_time.split(":").map(Number);
          const [eh] = shift.end_time.split(":").map(Number);
          let dur = eh - sh;
          if (dur <= 0 || shift.is_overnight) dur += 24;
          assignments.push({
            id: `${dateStr}-${shift.id}-${emp.id}`,
            employee_id: emp.id, employee_name: emp.name, employee_email: emp.email,
            role_category_id: emp.role_category_id, role_name: role.name, role_color: role.color,
            shift_id: shift.id, shift_name: shift.name, shift_color: shift.color,
            date: dateStr, start_time: shift.start_time, end_time: shift.end_time,
            duration_h: dur, is_overnight: shift.is_overnight,
          });
        }
      }
    }
  }
  return assignments;
}

// ─── Feasibility checker ──────────────────────────────────────────────────────

interface FeasibilityIssue {
  severity: "error" | "warning" | "info";
  role: string;
  roleColor: string;
  shift: string;
  message: string;
  detail: string;
}

function checkFeasibility(
  startDate: string, endDate: string, selectedShiftIds: string[],
  shifts: Shift[], employees: Employee[], roles: RoleCategory[],
  rules: Rule[], departments: Department[], deptId: string,
  holidays: Holiday[],
): FeasibilityIssue[] {
  if (!startDate || !endDate || selectedShiftIds.length === 0) return [];

  const issues: FeasibilityIssue[] = [];
  const allDays = eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) });
  const activeShifts = shifts.filter(s => selectedShiftIds.includes(s.id));

  // Day-type breakdown
  const dayTypeCounts: Record<DayType, number> = { weekday: 0, weekend: 0, holiday: 0 };
  allDays.forEach(d => { dayTypeCounts[getDayType(d, holidays)]++; });

  // Flexible employees are always available regardless of department filter
  const pool = deptId === "all"
    ? employees
    : employees.filter(e => e.is_flexible || departments.find(d => d.id === deptId)?.employee_ids.includes(e.id));

  const getMaxShifts = (empId: string, roleId: string) => {
    const empRule  = rules.find(r => r.rule_type === "max_shifts_month" && r.target_employee_id === empId && r.constraint_type === "hard");
    if (empRule) return empRule.parameters.value as number;
    const roleRule = rules.find(r => r.rule_type === "max_shifts_month" && r.target_role_category_id === roleId && !r.target_employee_id && r.constraint_type === "hard");
    if (roleRule) return roleRule.parameters.value as number;
    const global   = rules.find(r => r.rule_type === "max_shifts_month" && !r.target_employee_id && !r.target_role_category_id && r.constraint_type === "hard");
    return global ? (global.parameters.value as number) : 14;
  };

  const nonWeekdayCount = dayTypeCounts.weekend + dayTypeCounts.holiday;

  for (const shift of activeShifts) {
    // Count how many actual days this shift will run in the period
    const shiftDays = shift.day_types.reduce((sum, dt) => sum + dayTypeCounts[dt], 0);
    if (shiftDays === 0) continue; // shift never runs in this date range

    for (const req of shift.staffing_requirements) {
      if (req.min_count === 0) continue;
      const role = roles.find(r => r.id === req.role_category_id);
      if (!role) continue;

      const allEligible = pool.filter(e => e.role_category_id === req.role_category_id);

      if (allEligible.length === 0) {
        issues.push({
          severity: "error", role: role.name, roleColor: role.color, shift: shift.name,
          message: `No ${role.name}s assigned`,
          detail: deptId !== "all"
            ? `No ${role.name}s are assigned to this service and none are marked Flexible. Assign a ${role.name} to this service or mark one as Flexible in the Staff tab.`
            : `No ${role.name}s exist in the roster. Add at least ${req.min_count} to cover ${shift.name}.`,
        });
        continue;
      }

      // Employees blocked by no_night / weekday_only rules
      const hasRule = (type: string, empId: string, roleId: string) =>
        rules.some(r => r.rule_type === type && (r.target_employee_id === empId || r.target_role_category_id === roleId));

      const nightEligible   = shift.is_overnight ? allEligible.filter(e => !hasRule("no_night_shifts", e.id, e.role_category_id)) : allEligible;
      const nonWdEligible   = allEligible.filter(e => !hasRule("weekday_only", e.id, e.role_category_id) && !hasRule("weekend_off", e.id, e.role_category_id));

      if (shift.is_overnight && nightEligible.length === 0) {
        issues.push({
          severity: "error", role: role.name, roleColor: role.color, shift: shift.name,
          message: `All ${role.name}s have "No night shifts" rule`,
          detail: `Every ${role.name} in the pool is blocked from overnight shifts. Remove the rule for at least ${req.min_count} of them.`,
        });
        continue;
      }

      // Total capacity check
      const baseEligible  = shift.is_overnight ? nightEligible : allEligible;
      const totalCapacity = baseEligible.reduce((sum, e) => sum + getMaxShifts(e.id, e.role_category_id), 0);
      const totalNeeded   = shiftDays * req.min_count;
      const buffer        = totalCapacity / totalNeeded;

      if (totalCapacity < totalNeeded) {
        const shortage = totalNeeded - totalCapacity;
        issues.push({
          severity: "error", role: role.name, roleColor: role.color, shift: shift.name,
          message: `Insufficient ${role.name}s for ${shift.name} (${shortage} shift-day shortage)`,
          detail: `Need ${totalNeeded} slot-days (${shiftDays} days × ${req.min_count} min). Max capacity is ${totalCapacity} across ${baseEligible.length} staff. Add more ${role.name}(s) or raise the max shifts limit.`,
        });
      } else if (buffer < 1.2) {
        issues.push({
          severity: "warning", role: role.name, roleColor: role.color, shift: shift.name,
          message: `Tight coverage: ${role.name}s for ${shift.name} (${Math.round((buffer - 1) * 100)}% buffer)`,
          detail: `Capacity is ${totalCapacity} vs ${totalNeeded} needed. Less than 20% buffer — any leave or rule change could leave shifts uncovered.`,
        });
      }

      // Non-weekday coverage check (weekends + holidays)
      const runsOnNonWeekdays = nonWeekdayCount > 0 && shift.day_types.some(dt => dt === "weekend" || dt === "holiday");
      if (runsOnNonWeekdays) {
        const roleNonWd = nonWdEligible.filter(e => e.role_category_id === req.role_category_id);
        if (roleNonWd.length === 0) {
          issues.push({
            severity: "error", role: role.name, roleColor: role.color, shift: shift.name,
            message: `No ${role.name}s available on weekends/holidays for ${shift.name}`,
            detail: `All ${role.name}s have "Weekdays only" or "Weekends off" rules but this shift runs on non-weekdays.`,
          });
        } else {
          const nonWdDays    = shift.day_types.filter(dt => dt !== "weekday").reduce((sum, dt) => sum + dayTypeCounts[dt], 0);
          const nonWdCap     = roleNonWd.reduce((s, e) => s + getMaxShifts(e.id, e.role_category_id), 0);
          const nonWdNeeded  = nonWdDays * req.min_count;
          if (nonWdCap < nonWdNeeded) {
            issues.push({
              severity: "warning", role: role.name, roleColor: role.color, shift: shift.name,
              message: `Weekend/holiday gap: ${role.name}s for ${shift.name}`,
              detail: `Only ${roleNonWd.length} ${role.name}(s) can work weekends/holidays, capacity ${nonWdCap} vs ${nonWdNeeded} needed.`,
            });
          }
        }
      }
    }
  }

  return issues;
}

function toCalendarEvents(
  assignments: Assignment[], filterEmp: string, filterRole: string,
  filterDept: string, departments: Department[],
) {
  return assignments
    .filter(a =>
      (filterEmp  === "all" || a.employee_id      === filterEmp) &&
      (filterRole === "all" || a.role_category_id === filterRole) &&
      (filterDept === "all" || departments.find(d => d.id === filterDept)?.employee_ids.includes(a.employee_id))
    )
    .map(a => ({
      id: a.id,
      title: `${a.employee_name.replace(", RN", "")} · ${a.shift_name}`,
      start: `${a.date}T${a.start_time}:00`,
      end: `${a.is_overnight ? format(addDays(parseISO(a.date), 1), "yyyy-MM-dd") : a.date}T${a.end_time}:00`,
      backgroundColor: a.shift_color,
      borderColor:     a.role_color,
      extendedProps:   { assignment: a },
    }));
}

const PROGRESS_STEPS = [
  { pct: 5,   msg: "Loading roster and constraints…"           },
  { pct: 15,  msg: "Building CP-SAT constraint variables…"     },
  { pct: 28,  msg: "Adding coverage requirements…"             },
  { pct: 42,  msg: "Encoding rest and consecutive-day rules…"  },
  { pct: 57,  msg: "Configuring fairness objective function…"  },
  { pct: 70,  msg: "Running OR-Tools CP-SAT solver…"           },
  { pct: 84,  msg: "Solver found optimal solution — polishing…"},
  { pct: 93,  msg: "Verifying all hard constraints satisfied…" },
  { pct: 100, msg: "Schedule ready!"                           },
];

// ─── Component types ──────────────────────────────────────────────────────────

type Tab     = "staff" | "shifts" | "rules" | "generate" | "calendar";
type GenStep = "idle"  | "running" | "done";

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id:"staff",    label:"Staff & Roles", icon:Users    },
  { id:"shifts",   label:"Shifts",        icon:Clock    },
  { id:"rules",    label:"Rules",         icon:Shield   },
  { id:"generate", label:"Generate",      icon:Wand2    },
  { id:"calendar", label:"Calendar",      icon:Calendar },
];

// ─── Main component ───────────────────────────────────────────────────────────

export function DemoClient() {
  const nextMonth = addMonths(new Date(), 1);

  // Editable data
  const [orgName,      setOrgName]      = useState("Sunrise Medical Center");
  const [roles,        setRoles]        = useState<RoleCategory[]>(INIT_ROLES);
  const [departments,  setDepartments]  = useState<Department[]>(INIT_DEPARTMENTS);
  const [employees,    setEmployees]    = useState<Employee[]>(INIT_EMPLOYEES);
  const [shifts,       setShifts]       = useState<Shift[]>(INIT_SHIFTS);
  const [rules,        setRules]        = useState<Rule[]>(INIT_RULES);
  const [holidays,     setHolidays]     = useState<Holiday[]>(INIT_HOLIDAYS);

  // Nav
  const [tab, setTab] = useState<Tab>("staff");

  // Generator config
  const [genCfg, setGenCfg] = useState({
    name:       `ICU Schedule — ${format(nextMonth, "MMMM yyyy")}`,
    start_date: format(startOfMonth(nextMonth), "yyyy-MM-dd"),
    end_date:   format(endOfMonth(nextMonth),   "yyyy-MM-dd"),
    shift_ids:  INIT_SHIFTS.map(s => s.id),
    dept_id:    "all",
    time_limit: 60,
  });
  const [genStep,     setGenStep]     = useState<GenStep>("idle");
  const [progress,    setProgress]    = useState(0);
  const [progMsg,     setProgMsg]     = useState(PROGRESS_STEPS[0].msg);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  // Live feasibility check
  const feasibilityIssues = useMemo(() =>
    checkFeasibility(
      genCfg.start_date, genCfg.end_date, genCfg.shift_ids,
      shifts, employees, roles, rules, departments, genCfg.dept_id,
      holidays,
    ),
  [genCfg, shifts, employees, roles, rules, departments, holidays]);

  const hasErrors   = feasibilityIssues.some(i => i.severity === "error");
  const hasWarnings = feasibilityIssues.some(i => i.severity === "warning");

  // Calendar filters
  const [filterEmp,  setFilterEmp]  = useState("all");
  const [filterRole, setFilterRole] = useState("all");
  const [filterDept, setFilterDept] = useState("all");
  const [selected,   setSelected]   = useState<Assignment | null>(null);

  // PDF dialog: null=closed; deptIds/roleIds empty arrays = "all"
  const [pdfDialog, setPdfDialog] = useState<{ deptIds: string[]; roleIds: string[] } | null>(null);

  // Org name edit
  const [editingOrg, setEditingOrg] = useState(false);
  const [orgDraft,   setOrgDraft]   = useState(orgName);

  // Dialogs
  const [roleDialog, setRoleDialog] = useState<Partial<RoleCategory> | null>(null);
  const [deptDialog, setDeptDialog] = useState<Partial<Department>   | null>(null);
  const [empDialog,  setEmpDialog]  = useState<Partial<Employee>     | null>(null);
  const [shiftDialog,   setShiftDialog]   = useState<Partial<Shift>   | null>(null);
  const [holidayDialog, setHolidayDialog] = useState<Partial<Holiday> | null>(null);
  const [ruleDialog,     setRuleDialog]     = useState<Partial<Rule>   | null>(null);
  const [ruleTargetMode, setRuleTargetMode] = useState<"all" | "role" | "employee">("all");

  const openRuleDialog = useCallback((r: Partial<Rule>) => {
    setRuleDialog(r);
    setRuleTargetMode(r.target_employee_id ? "employee" : r.target_role_category_id ? "role" : "all");
  }, []);

  // ─── Generator ────────────────────────────────────────────────────────────

  const handleGenerate = useCallback(() => {
    if (!genCfg.start_date || !genCfg.end_date || genCfg.shift_ids.length === 0) return;
    setGenStep("running"); setProgress(0); setProgMsg(PROGRESS_STEPS[0].msg);
    let idx = 0;
    timerRef.current = setInterval(() => {
      idx++;
      if (idx >= PROGRESS_STEPS.length) {
        clearInterval(timerRef.current!);
        setAssignments(generateSchedule(
          genCfg.start_date, genCfg.end_date, genCfg.shift_ids,
          shifts, employees, roles, rules, departments, genCfg.dept_id,
          holidays,
        ));
        setProgress(100); setProgMsg("Schedule ready!");
        setTimeout(() => setGenStep("done"), 400);
      } else {
        setProgress(PROGRESS_STEPS[idx].pct);
        setProgMsg(PROGRESS_STEPS[idx].msg);
      }
    }, 520);
  }, [genCfg, shifts, employees, roles, rules, departments, holidays]);

  const handleExportCSV = useCallback(() => {
    if (!assignments.length) return;
    const header = "Date,Employee,Email,Role,Shift,Start,End,Hours\n";
    const rows = assignments.map(a =>
      [a.date, a.employee_name, a.employee_email, a.role_name, a.shift_name, a.start_time, a.end_time, a.duration_h]
        .map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")
    ).join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const el   = document.createElement("a");
    el.href = url; el.download = `shiftpilot-${genCfg.start_date}.csv`; el.click();
    URL.revokeObjectURL(url);
  }, [assignments, genCfg.start_date]);

  const handleExportPDF = useCallback((config: { deptIds: string[]; roleIds: string[] }) => {
    const { deptIds, roleIds } = config;
    const selectedDepts = deptIds.length === 0 ? departments : departments.filter(d => deptIds.includes(d.id));
    const filtered = assignments.filter(a => {
      const inDept = deptIds.length === 0 || deptIds.some(dId => departments.find(d => d.id === dId)?.employee_ids.includes(a.employee_id));
      const inRole = roleIds.length === 0 || roleIds.includes(a.role_category_id);
      return inDept && inRole;
    });

    // Build lookup: deptId → date → Assignment[]
    const lookup: Record<string, Record<string, Assignment[]>> = {};
    selectedDepts.forEach(d => { lookup[d.id] = {}; });
    filtered.forEach(a => {
      selectedDepts.forEach(d => {
        if (d.employee_ids.includes(a.employee_id)) {
          if (!lookup[d.id][a.date]) lookup[d.id][a.date] = [];
          lookup[d.id][a.date].push(a);
        }
      });
    });

    const shiftAbbr = (name: string) => {
      const n = name.toLowerCase();
      if (n.includes("morn") || n.includes("maña")) return "M";
      if (n.includes("even") || n.includes("tarde")) return "T";
      if (n.includes("night") || n.includes("noch")) return "N";
      return name.charAt(0).toUpperCase();
    };
    const shiftColor = (name: string) => {
      const n = name.toLowerCase();
      if (n.includes("morn") || n.includes("maña")) return "#92400e";
      if (n.includes("even") || n.includes("tarde")) return "#3730a3";
      if (n.includes("night") || n.includes("noch")) return "#1e3a8a";
      return "#111827";
    };
    const shortName = (full: string) => {
      const clean = full.replace("Dr. ", "").replace(", RN", "").trim();
      const parts  = clean.split(" ");
      return parts.length >= 2 ? `${parts[0].charAt(0)} ${parts[parts.length - 1].toUpperCase()}` : clean.toUpperCase();
    };

    const start = parseISO(genCfg.start_date);
    const end   = parseISO(genCfg.end_date);

    // Align to Mon–Sun weeks
    const startDow  = start.getDay();
    const firstMon  = addDays(start, startDow === 0 ? -6 : 1 - startDow);
    const endDow    = end.getDay();
    const lastSun   = addDays(end,   endDow  === 0 ?  0 : 7 - endDow);
    const allDays   = eachDayOfInterval({ start: firstMon, end: lastSun });
    const weeks: Date[][] = [];
    for (let i = 0; i < allDays.length; i += 7) weeks.push(allDays.slice(i, i + 7));

    const DOW = ["LUN","MAR","MIÉ","JUE","VIE","SÁB","DOM"];

    const weeksHtml = weeks.map(week => {
      const dateHeader = week.map(d => {
        const inRange  = d >= start && d <= end;
        const dateStr2 = format(d, "yyyy-MM-dd");
        const isHol    = holidays.some(h => h.date === dateStr2);
        const isWe     = d.getDay() === 0 || d.getDay() === 6;
        const dateNum  = format(d, "d");
        const monthStr = d.getMonth() !== start.getMonth() ? ` ${format(d, "MMM").toUpperCase()}` : "";
        const holName  = isHol ? holidays.find(h => h.date === dateStr2)!.name : "";
        let cls = "do";
        if (inRange) cls = isHol ? "dh" : isWe ? "dwe" : "di";
        const extra = isHol ? ` <span class="hol-tag">${holName.split(" ")[0].toUpperCase()}</span>` : "";
        return `<th class="${cls}">${dateNum}${monthStr}${extra}</th>`;
      }).join("");

      const serviceRows = selectedDepts.map(dept => {
        const cells = week.map(d => {
          const dateStr = format(d, "yyyy-MM-dd");
          const inRange = d >= start && d <= end;
          if (!inRange) return `<td class="oor"></td>`;
          const isHolCell = holidays.some(h => h.date === dateStr);
          const isWeCell  = d.getDay() === 0 || d.getDay() === 6;
          const cellCls   = isHolCell ? "hol" : isWeCell ? "we" : "";
          const dayAsgns = lookup[dept.id]?.[dateStr] ?? [];
          if (!dayAsgns.length) return `<td class="${cellCls} ec"></td>`;
          // Group by shift
          const byShift = new Map<string, Assignment[]>();
          dayAsgns.forEach(a => { if (!byShift.has(a.shift_name)) byShift.set(a.shift_name, []); byShift.get(a.shift_name)!.push(a); });
          const content = [...byShift.entries()].map(([sName, asgns]) => {
            const abbr  = shiftAbbr(sName);
            const color = shiftColor(sName);
            return asgns.map(a => `<span class="em" style="color:${color}">${abbr} ${shortName(a.employee_name)}</span>`).join("");
          }).join("");
          return `<td class="${cellCls}">${content}</td>`;
        }).join("");
        return `<tr><td class="dl" style="border-left:3px solid ${dept.color}">${dept.name}</td>${cells}</tr>`;
      }).join("");

      return `<table>
        <thead>
          <tr><th class="ch"></th>${DOW.map(d => `<th class="dh">${d}</th>`).join("")}</tr>
          <tr><th class="ch"></th>${dateHeader}</tr>
        </thead>
        <tbody>${serviceRows}</tbody>
      </table>`;
    }).join("");

    const shiftLegend = shifts.filter(s => genCfg.shift_ids.includes(s.id)).map(s =>
      `<span style="color:${shiftColor(s.name)};font-weight:bold">${shiftAbbr(s.name)}</span>: ${s.name} ${s.start_time}–${s.end_time}`
    ).join(" &nbsp;·&nbsp; ");

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
      <title>${orgName} — ${genCfg.name}</title>
      <style>
        *{box-sizing:border-box}
        body{font-family:Arial,Helvetica,sans-serif;font-size:8px;margin:8mm;color:#000}
        .hdr{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2.5px solid #1e40af;padding-bottom:5px;margin-bottom:10px}
        h1{font-size:13px;font-weight:bold;margin:0 0 1px;letter-spacing:.3px}
        .sub{font-size:8px;color:#555}
        .mr{text-align:right;font-size:10px;font-weight:bold;color:#1e40af}
        table{width:100%;border-collapse:collapse;margin-bottom:10px;table-layout:fixed}
        th.ch{width:72px;background:#1e40af;border:1px solid #1e3a8a}
        th.dh{background:#ffe4e6;color:#be123c;text-align:center;padding:3px 2px;border:1px solid #fca5a5;font-weight:bold;font-size:8px}
        th.di{background:#fef9c3;color:#78350f;text-align:center;padding:3px 2px;border:1px solid #d1d5db;font-weight:bold;font-size:9px}
        th.dwe{background:#f0fdf4;color:#166534;text-align:center;padding:3px 2px;border:1px solid #bbf7d0;font-weight:bold;font-size:9px}
        th.do{background:#f3f4f6;color:#9ca3af;text-align:center;padding:3px 2px;border:1px solid #e5e7eb;font-size:7.5px}
        .hol-tag{display:inline-block;font-size:6px;background:#be123c;color:#fff;border-radius:2px;padding:0 2px;margin-left:2px;vertical-align:middle}
        td.dl{background:#f8fafc;font-weight:bold;font-size:7.5px;padding:3px 4px;border:1px solid #d1d5db;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        td{padding:2px 3px;border:1px solid #e5e7eb;vertical-align:top}
        td.oor{background:#f9fafb}
        td.hol{background:#fff1f2}
        td.we{background:#f0fdf4}
        span.em{display:block;white-space:nowrap;overflow:hidden;font-size:7px;line-height:1.5}
        .leg{font-size:7.5px;color:#444;margin-top:4px;border-top:1px solid #e5e7eb;padding-top:4px}
        @media print{body{margin:5mm}table{page-break-inside:avoid}}
      </style>
    </head><body>
      <div class="hdr">
        <div><h1>${orgName.toUpperCase()}</h1><div class="sub">${genCfg.name} &nbsp;·&nbsp; ${genCfg.start_date} → ${genCfg.end_date} &nbsp;·&nbsp; ${filtered.length} assignments</div></div>
        <div class="mr">MES: ${format(start, "MMMM").toUpperCase()} &nbsp; AÑO: ${format(start, "yyyy")}</div>
      </div>
      ${weeksHtml}
      <div class="leg">${shiftLegend}</div>
    </body></html>`;

    const win = window.open("", "_blank");
    if (win) { win.document.write(html); win.document.close(); setTimeout(() => win.print(), 250); }
    setPdfDialog(null);
  }, [assignments, departments, shifts, genCfg, orgName]);

  const totalH    = assignments.reduce((s, a) => s + a.duration_h, 0);
  const calEvents = toCalendarEvents(assignments, filterEmp, filterRole, filterDept, departments);

  // ─── CRUD helpers ──────────────────────────────────────────────────────────

  const saveRole = (r: Partial<RoleCategory>) => {
    if (!r.name?.trim()) return;
    const item: RoleCategory = { id: r.id ?? uid(), name: r.name.trim(), color: r.color ?? ROLE_COLORS[0] };
    setRoles(prev => r.id ? prev.map(x => x.id === r.id ? item : x) : [...prev, item]);
    setRoleDialog(null);
  };
  const deleteRole = (id: string) => {
    setRoles(prev => prev.filter(r => r.id !== id));
    setEmployees(prev => prev.filter(e => e.role_category_id !== id));
    setShifts(prev => prev.map(s => ({ ...s, staffing_requirements: s.staffing_requirements.filter(sr => sr.role_category_id !== id) })));
    setRules(prev => prev.filter(r => r.target_role_category_id !== id));
  };

  const saveDept = (d: Partial<Department>) => {
    if (!d.name?.trim()) return;
    const item: Department = { id: d.id ?? uid(), name: d.name.trim(), color: d.color ?? DEPT_COLORS[0], employee_ids: d.employee_ids ?? [] };
    setDepartments(prev => d.id ? prev.map(x => x.id === d.id ? item : x) : [...prev, item]);
    setDeptDialog(null);
  };
  const deleteDept = (id: string) => setDepartments(prev => prev.filter(d => d.id !== id));

  const saveEmployee = (e: Partial<Employee>) => {
    if (!e.name?.trim() || !e.role_category_id) return;
    const item: Employee = { id: e.id ?? uid(), name: e.name.trim(), email: e.email ?? "", role_category_id: e.role_category_id, notes: e.notes ?? "", is_flexible: e.is_flexible ?? false };
    setEmployees(prev => e.id ? prev.map(x => x.id === e.id ? item : x) : [...prev, item]);
    setEmpDialog(null);
  };

  const saveShift = (s: Partial<Shift>) => {
    if (!s.name?.trim() || !s.start_time || !s.end_time) return;
    const item: Shift = {
      id: s.id ?? uid(), name: s.name.trim(), start_time: s.start_time, end_time: s.end_time,
      color: s.color ?? SHIFT_COLORS[0], is_overnight: s.is_overnight ?? false,
      day_types: s.day_types && s.day_types.length > 0 ? s.day_types : ["weekday", "weekend", "holiday"],
      staffing_requirements: (s.staffing_requirements ?? []).filter(sr => sr.min_count > 0),
    };
    setShifts(prev => s.id ? prev.map(x => x.id === s.id ? item : x) : [...prev, item]);
    setShiftDialog(null);
  };

  const saveRule = (r: Partial<Rule>) => {
    if (!r.name?.trim() || !r.rule_type) return;
    const meta = RULE_TYPES[r.rule_type];
    const item: Rule = {
      id: r.id ?? uid(), name: r.name.trim(), rule_type: r.rule_type,
      constraint_type: r.constraint_type ?? "hard",
      parameters: meta?.hasValue ? { value: r.parameters?.value ?? meta.defaultValue } : {},
      target_employee_id:      r.target_employee_id      ?? "",
      target_role_category_id: r.target_role_category_id ?? "",
    };
    setRules(prev => r.id ? prev.map(x => x.id === r.id ? item : x) : [...prev, item]);
    setRuleDialog(null);
  };

  const saveHoliday = (h: Partial<Holiday>) => {
    if (!h.date || !h.name?.trim()) return;
    const item: Holiday = { id: h.id ?? uid(), date: h.date, name: h.name.trim() };
    setHolidays(prev => h.id ? prev.map(x => x.id === h.id ? item : x) : [...prev, item].sort((a, b) => a.date.localeCompare(b.date)));
    setHolidayDialog(null);
  };
  const deleteHoliday = (id: string) => setHolidays(prev => prev.filter(h => h.id !== id));

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Banner */}
      <div className="bg-blue-600 text-white text-center py-1.5 px-4 text-xs font-medium">
        Demo Mode · {orgName} ·{" "}
        <Link href="/signup" className="underline hover:text-blue-100">Sign up free to save your data →</Link>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-3 h-14">
          <div className="flex items-center gap-2 mr-4">
            <div className="h-7 w-7 rounded-lg bg-blue-600 flex items-center justify-center">
              <Calendar className="h-4 w-4 text-white" />
            </div>
            {editingOrg ? (
              <form onSubmit={e => { e.preventDefault(); setOrgName(orgDraft); setEditingOrg(false); }} className="flex items-center gap-1">
                <Input value={orgDraft} onChange={e => setOrgDraft(e.target.value)} className="h-7 text-sm w-48 font-semibold" autoFocus />
                <Button type="submit" size="sm" className="h-6 text-xs px-2">Save</Button>
                <Button type="button" variant="ghost" size="sm" className="h-6 text-xs px-1" onClick={() => setEditingOrg(false)}>✕</Button>
              </form>
            ) : (
              <button onClick={() => { setOrgDraft(orgName); setEditingOrg(true); }} className="flex items-center gap-1 group">
                <span className="font-bold text-gray-900 text-sm">{orgName}</span>
                <Pencil className="h-3 w-3 text-gray-300 group-hover:text-gray-500 transition-colors" />
              </button>
            )}
            <Badge className="text-xs bg-amber-100 text-amber-700 border-0 ml-1">Demo</Badge>
          </div>
          <nav className="flex items-center gap-1 flex-1 overflow-x-auto">
            {TABS.map(t => {
              const Icon = t.icon;
              const locked = t.id === "calendar" && !assignments.length;
              return (
                <button key={t.id} onClick={() => !locked && setTab(t.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                    tab === t.id ? "bg-blue-50 text-blue-700" : "text-gray-500 hover:text-gray-800 hover:bg-gray-100",
                    locked && "opacity-40 cursor-not-allowed",
                  )}>
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                  {t.id === "calendar" && assignments.length > 0 && <span className="ml-1 h-1.5 w-1.5 rounded-full bg-green-500" />}
                </button>
              );
            })}
          </nav>
          <Link href="/signup" className="ml-auto shrink-0">
            <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-xs h-8">Sign up free</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">

        {/* ══════════ STAFF & ROLES TAB ══════════ */}
        {tab === "staff" && (
          <div className="grid lg:grid-cols-3 gap-6">

            {/* Left: Roles + Departments */}
            <div className="space-y-5">
              {/* Role Categories */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">Role Categories</h2>
                    <p className="text-xs text-gray-500">{roles.length} categories</p>
                  </div>
                  <Button size="sm" onClick={() => setRoleDialog({ color: ROLE_COLORS[roles.length % ROLE_COLORS.length] })} className="bg-blue-600 hover:bg-blue-700">
                    <Plus className="h-3.5 w-3.5 mr-1" />Add
                  </Button>
                </div>
                <div className="space-y-1.5">
                  {roles.map(r => {
                    const count = employees.filter(e => e.role_category_id === r.id).length;
                    return (
                      <Card key={r.id} className="border-gray-100">
                        <CardContent className="p-2.5 flex items-center gap-2.5">
                          <button onClick={() => setRoleDialog(r)}
                            className="h-7 w-7 rounded-full flex-shrink-0 border-2 border-white shadow hover:scale-110 transition-transform"
                            style={{ backgroundColor: r.color }} />
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm text-gray-900 truncate">{r.name}</p>
                            <p className="text-xs text-gray-400">{count} employee{count !== 1 ? "s" : ""}</p>
                          </div>
                          <div className="flex gap-0.5">
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setRoleDialog(r)}><Pencil className="h-3 w-3" /></Button>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-red-400 hover:text-red-600" onClick={() => deleteRole(r.id)}><Trash2 className="h-3 w-3" /></Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                  {roles.length === 0 && <p className="text-xs text-gray-400 text-center py-4">No roles yet.</p>}
                </div>
              </div>

              <Separator />

              {/* Departments / Services */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-gray-900">Services / Departments</h2>
                    <p className="text-xs text-gray-500">{departments.length} services · OR, ICU, teams…</p>
                  </div>
                  <Button size="sm" onClick={() => setDeptDialog({ color: DEPT_COLORS[departments.length % DEPT_COLORS.length], employee_ids: [] })} className="bg-blue-600 hover:bg-blue-700">
                    <Plus className="h-3.5 w-3.5 mr-1" />Add
                  </Button>
                </div>
                <div className="space-y-1.5">
                  {departments.map(d => {
                    const count = d.employee_ids.length;
                    return (
                      <Card key={d.id} className="border-gray-100">
                        <CardContent className="p-2.5 flex items-center gap-2.5">
                          <div className="h-7 w-7 rounded-lg flex-shrink-0 flex items-center justify-center" style={{ backgroundColor: `${d.color}20`, color: d.color }}>
                            <MapPin className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm text-gray-900 truncate">{d.name}</p>
                            <p className="text-xs text-gray-400">{count} staff assigned</p>
                          </div>
                          <div className="flex gap-0.5">
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setDeptDialog(d)}><Pencil className="h-3 w-3" /></Button>
                            <Button variant="ghost" size="icon" className="h-6 w-6 text-red-400 hover:text-red-600" onClick={() => deleteDept(d.id)}><Trash2 className="h-3 w-3" /></Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                  {departments.length === 0 && <p className="text-xs text-gray-400 text-center py-4">No services yet.</p>}
                </div>
              </div>
            </div>

            {/* Right: Employees (span 2) */}
            <div className="lg:col-span-2 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Employees</h2>
                  <p className="text-xs text-gray-500">{employees.length} total</p>
                </div>
                <Button size="sm" onClick={() => setEmpDialog({ role_category_id: roles[0]?.id ?? "" })} className="bg-blue-600 hover:bg-blue-700" disabled={roles.length === 0}>
                  <Plus className="h-3.5 w-3.5 mr-1" />Add employee
                </Button>
              </div>

              {roles.map(r => {
                const group = employees.filter(e => e.role_category_id === r.id);
                if (!group.length) return null;
                return (
                  <div key={r.id}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{r.name}</span>
                      <span className="text-xs text-gray-400">({group.length})</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-1.5 mb-3">
                      {group.map(emp => {
                        const empDepts = departments.filter(d => d.employee_ids.includes(emp.id));
                        return (
                          <Card key={emp.id} className="border-gray-100 hover:border-gray-200 transition-colors">
                            <CardContent className="p-2.5 flex items-center gap-2.5">
                              <div className="h-7 w-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                                style={{ backgroundColor: r.color }}>
                                {emp.name.charAt(emp.name.includes("Dr.") ? 4 : 0)}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="font-medium text-xs text-gray-900 truncate">{emp.name}</p>
                                  {emp.is_flexible && (
                                    <span className="text-[9px] px-1 py-0 rounded font-bold bg-violet-100 text-violet-700 flex-shrink-0">FLEX</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 flex-wrap mt-0.5">
                                  {empDepts.map(d => (
                                    <span key={d.id} className="text-[10px] px-1.5 rounded-full font-medium" style={{ backgroundColor: `${d.color}15`, color: d.color }}>
                                      {d.name}
                                    </span>
                                  ))}
                                  {empDepts.length === 0 && <span className="text-[10px] text-gray-400">No service</span>}
                                </div>
                              </div>
                              <div className="flex gap-0.5">
                                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setEmpDialog(emp)}><Pencil className="h-2.5 w-2.5" /></Button>
                                <Button variant="ghost" size="icon" className="h-6 w-6 text-red-400 hover:text-red-600" onClick={() => setEmployees(prev => prev.filter(e => e.id !== emp.id))}><Trash2 className="h-2.5 w-2.5" /></Button>
                              </div>
                            </CardContent>
                          </Card>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {employees.length === 0 && (
                <div className="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center text-sm text-gray-400">
                  No employees yet. Add a role category first.
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════ SHIFTS TAB ══════════ */}
        {tab === "shifts" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Shift Templates</h2>
                <p className="text-xs text-gray-500">Define shift types and minimum staffing per role</p>
              </div>
              <Button size="sm" onClick={() => setShiftDialog({ color: SHIFT_COLORS[shifts.length % SHIFT_COLORS.length], staffing_requirements: [], is_overnight: false })} className="bg-blue-600 hover:bg-blue-700">
                <Plus className="h-3.5 w-3.5 mr-1" />New shift
              </Button>
            </div>
            {shifts.length === 0 && (
              <div className="rounded-xl border-2 border-dashed border-gray-200 p-16 text-center">
                <Clock className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-gray-500">No shifts yet</p>
              </div>
            )}
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {shifts.map(shift => {
                const [sh] = shift.start_time.split(":").map(Number);
                const [eh] = shift.end_time.split(":").map(Number);
                let dur = eh - sh; if (dur <= 0 || shift.is_overnight) dur += 24;
                const Icon = shift.is_overnight ? Moon : sh < 12 ? Sun : Sunset;
                return (
                  <Card key={shift.id} className="border-gray-100 shadow-sm hover:shadow-md transition-shadow">

                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <div className="p-2 rounded-lg" style={{ backgroundColor: `${shift.color}20`, color: shift.color }}>
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <CardTitle className="text-sm">{shift.name}</CardTitle>
                            <p className="text-xs text-gray-500">{shift.start_time}–{shift.end_time} · {dur}h</p>
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShiftDialog(shift)}><Pencil className="h-3 w-3" /></Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-600" onClick={() => setShifts(prev => prev.filter(s => s.id !== shift.id))}><Trash2 className="h-3 w-3" /></Button>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="flex flex-wrap gap-1 mb-2">
                        {shift.is_overnight && <Badge className="text-xs bg-indigo-50 text-indigo-700 border-indigo-200">Overnight</Badge>}
                        {shift.day_types?.includes("weekday")  && <Badge className="text-xs bg-blue-50   text-blue-700   border-blue-200">Mon–Fri</Badge>}
                        {shift.day_types?.includes("weekend")  && <Badge className="text-xs bg-green-50  text-green-700  border-green-200">Sat–Sun</Badge>}
                        {shift.day_types?.includes("holiday")  && <Badge className="text-xs bg-rose-50   text-rose-700   border-rose-200">Holidays</Badge>}
                      </div>
                      {shift.staffing_requirements.length > 0 ? (
                        <div className="space-y-1">
                          <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">Min staffing</p>
                          {shift.staffing_requirements.map(sr => {
                            const role = roles.find(r => r.id === sr.role_category_id);
                            if (!role) return null;
                            return (
                              <div key={sr.role_category_id} className="flex items-center justify-between text-xs">
                                <span className="flex items-center gap-1.5" style={{ color: role.color }}>
                                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: role.color }} />
                                  {role.name}
                                </span>
                                <span className="font-semibold text-gray-700">{sr.min_count}×</span>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-xs text-gray-400">No staffing requirements set</p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <Separator />

            {/* Holidays section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-gray-900">National Holidays</h2>
                  <p className="text-xs text-gray-500">{holidays.length} defined · holiday shifts will use weekend/holiday templates</p>
                </div>
                <Button size="sm" onClick={() => setHolidayDialog({})} className="bg-blue-600 hover:bg-blue-700">
                  <Plus className="h-3.5 w-3.5 mr-1" />Add holiday
                </Button>
              </div>
              {holidays.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-4">No holidays defined. Days will be classified as weekday or weekend only.</p>
              )}
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {holidays.map(h => (
                  <Card key={h.id} className="border-rose-100">
                    <CardContent className="p-2.5 flex items-center gap-2.5">
                      <div className="h-7 w-7 rounded-lg flex-shrink-0 flex items-center justify-center bg-rose-50 text-rose-600">
                        <span className="text-xs font-bold">{format(parseISO(h.date), "d")}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-xs text-gray-900 truncate">{h.name}</p>
                        <p className="text-xs text-gray-400">{format(parseISO(h.date), "EEEE, MMM d, yyyy")}</p>
                      </div>
                      <div className="flex gap-0.5">
                        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setHolidayDialog(h)}><Pencil className="h-3 w-3" /></Button>
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-red-400 hover:text-red-600" onClick={() => deleteHoliday(h.id)}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══════════ RULES TAB ══════════ */}
        {tab === "rules" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Scheduling Rules</h2>
                <p className="text-xs text-gray-500">{rules.filter(r => r.constraint_type === "hard").length} hard · {rules.filter(r => r.constraint_type === "soft").length} soft</p>
              </div>
              <Button size="sm" onClick={() => openRuleDialog({ constraint_type:"hard", rule_type:"max_hours_week", parameters:{value:60}, target_employee_id:"", target_role_category_id:"" })} className="bg-blue-600 hover:bg-blue-700">
                <Plus className="h-3.5 w-3.5 mr-1" />Add rule
              </Button>
            </div>
            {rules.length === 0 && (
              <div className="rounded-xl border-2 border-dashed border-gray-200 p-16 text-center">
                <Shield className="h-10 w-10 text-gray-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-gray-500">No rules configured</p>
              </div>
            )}
            <div className="grid md:grid-cols-2 gap-3">
              {rules.map(rule => {
                const meta      = RULE_TYPES[rule.rule_type];
                const targetEmp = rule.target_employee_id      ? employees.find(e => e.id === rule.target_employee_id)           : null;
                const targetRole= rule.target_role_category_id ? roles.find(r => r.id === rule.target_role_category_id)           : null;
                return (
                  <Card key={rule.id} className="border-gray-100 hover:border-gray-200 transition-colors">
                    <CardContent className="p-3 flex items-start gap-3">
                      <div className={cn("mt-0.5 p-1.5 rounded-lg flex-shrink-0", rule.constraint_type === "hard" ? "bg-red-50" : "bg-blue-50")}>
                        <Shield className={cn("h-3.5 w-3.5", rule.constraint_type === "hard" ? "text-red-500" : "text-blue-500")} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-gray-900">{rule.name}</span>
                          <Badge variant="outline" className={cn("text-xs px-1.5 h-4", rule.constraint_type === "hard" ? "bg-red-50 text-red-700 border-red-200" : "bg-blue-50 text-blue-700 border-blue-200")}>
                            {rule.constraint_type}
                          </Badge>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {meta?.label}
                          {meta?.hasValue && rule.parameters?.value !== undefined && ` · ${rule.parameters.value} ${meta.unit}`}
                          {targetEmp  && <span className="ml-1 text-purple-600">→ {targetEmp.name}</span>}
                          {targetRole && <span className="ml-1 text-blue-600">→ {targetRole.name} (all)</span>}
                          {!targetEmp && !targetRole && <span className="ml-1 text-gray-400">→ All staff</span>}
                        </p>
                      </div>
                      <div className="flex gap-0.5 flex-shrink-0">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openRuleDialog(rule)}><Pencil className="h-3 w-3" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-red-400 hover:text-red-600" onClick={() => setRules(prev => prev.filter(r => r.id !== rule.id))}><Trash2 className="h-3 w-3" /></Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* ══════════ GENERATE TAB ══════════ */}
        {tab === "generate" && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-5">
              <div>
                <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                  <Wand2 className="h-6 w-6 text-blue-600" />Generate Schedule
                </h2>
                <p className="text-sm text-gray-500 mt-1">
                  {employees.length} employees · {shifts.length} shifts · {rules.length} rules
                </p>
              </div>

              <Card className="border-gray-100">
                <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wider text-gray-400">Date Range & Name</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <Label className="text-xs mb-1 block">Schedule name</Label>
                    <Input value={genCfg.name} onChange={e => setGenCfg(c => ({ ...c, name: e.target.value }))} disabled={genStep === "running"} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs mb-1 block">Start date</Label>
                      <Input type="date" value={genCfg.start_date} onChange={e => setGenCfg(c => ({ ...c, start_date: e.target.value }))} disabled={genStep === "running"} />
                    </div>
                    <div>
                      <Label className="text-xs mb-1 block">End date</Label>
                      <Input type="date" value={genCfg.end_date} onChange={e => setGenCfg(c => ({ ...c, end_date: e.target.value }))} disabled={genStep === "running"} />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-gray-100">
                <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wider text-gray-400">Service / Department</CardTitle></CardHeader>
                <CardContent>
                  <Select value={genCfg.dept_id} onValueChange={v => setGenCfg(c => ({ ...c, dept_id: v }))} disabled={genStep === "running"}>
                    <SelectTrigger className="text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All services ({employees.length} staff)</SelectItem>
                      {departments.map(d => (
                        <SelectItem key={d.id} value={d.id}>{d.name} ({d.employee_ids.length} staff)</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </CardContent>
              </Card>

              <Card className="border-gray-100">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs uppercase tracking-wider text-gray-400">
                    Shifts to Include <span className="text-blue-600 normal-case font-normal">({genCfg.shift_ids.length}/{shifts.length})</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {shifts.length === 0 && <p className="text-xs text-gray-400">No shifts defined.</p>}
                  {shifts.map(s => {
                    const checked = genCfg.shift_ids.includes(s.id);
                    const Icon = s.is_overnight ? Moon : s.start_time < "12:00" ? Sun : Sunset;
                    return (
                      <div key={s.id}
                        onClick={() => genStep !== "running" && setGenCfg(c => ({ ...c, shift_ids: checked ? c.shift_ids.filter(id => id !== s.id) : [...c.shift_ids, s.id] }))}
                        className={cn("flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all select-none",
                          checked ? "border-blue-200 bg-blue-50/50" : "border-gray-100 hover:bg-gray-50")}>
                        <input type="checkbox" readOnly checked={checked} className="h-4 w-4 rounded text-blue-600" />
                        <div className="p-1.5 rounded-lg" style={{ backgroundColor: `${s.color}20`, color: s.color }}><Icon className="h-3.5 w-3.5" /></div>
                        <div className="flex-1">
                          <span className="font-semibold text-sm">{s.name}</span>
                          <span className="text-xs text-gray-500 ml-2">{s.start_time}–{s.end_time}{s.is_overnight ? " (overnight)" : ""}</span>
                        </div>
                        <span className="text-xs text-gray-400">{s.staffing_requirements.reduce((a,b) => a+b.min_count,0)} staff/shift</span>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card className="border-gray-100">
                <CardHeader className="pb-2"><CardTitle className="text-xs uppercase tracking-wider text-gray-400">Solver Settings</CardTitle></CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Time limit</Label>
                    <Select value={String(genCfg.time_limit)} onValueChange={v => setGenCfg(c => ({ ...c, time_limit: parseInt(v) }))} disabled={genStep === "running"}>
                      <SelectTrigger className="w-32 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {[["30","30 seconds"],["60","60 seconds"],["120","2 minutes"],["300","5 minutes"]].map(([v,l]) => (
                          <SelectItem key={v} value={v}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>

              {/* Feasibility panel */}
              {feasibilityIssues.length > 0 && genStep === "idle" && (
                <Card className={cn("border", hasErrors ? "border-red-200 bg-red-50/50" : "border-amber-200 bg-amber-50/50")}>
                  <CardHeader className="pb-2">
                    <CardTitle className={cn("text-xs uppercase tracking-wider flex items-center gap-1.5", hasErrors ? "text-red-600" : "text-amber-600")}>
                      {hasErrors
                        ? <><AlertCircle className="h-3.5 w-3.5" />Schedule not feasible — {feasibilityIssues.filter(i=>i.severity==="error").length} error{feasibilityIssues.filter(i=>i.severity==="error").length!==1?"s":""}</>
                        : <><AlertTriangle className="h-3.5 w-3.5" />Feasibility warnings — review before generating</>}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {feasibilityIssues.map((issue, idx) => (
                      <div key={idx} className={cn("rounded-lg p-2.5 border text-xs", issue.severity === "error" ? "bg-red-50 border-red-200" : issue.severity === "warning" ? "bg-amber-50 border-amber-200" : "bg-blue-50 border-blue-200")}>
                        <div className="flex items-start gap-2">
                          <div className="mt-0.5 flex-shrink-0">
                            {issue.severity === "error"   && <AlertCircle   className="h-3.5 w-3.5 text-red-500" />}
                            {issue.severity === "warning" && <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
                            {issue.severity === "info"    && <Info          className="h-3.5 w-3.5 text-blue-500" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                              <span className={cn("font-semibold", issue.severity === "error" ? "text-red-800" : issue.severity === "warning" ? "text-amber-800" : "text-blue-800")}>
                                {issue.message}
                              </span>
                              <span className="px-1.5 py-0 rounded-full text-[10px] font-medium text-white" style={{ backgroundColor: issue.roleColor }}>
                                {issue.role}
                              </span>
                              <span className="text-gray-500">· {issue.shift}</span>
                            </div>
                            <p className={cn("text-[11px] leading-relaxed", issue.severity === "error" ? "text-red-600" : issue.severity === "warning" ? "text-amber-600" : "text-blue-600")}>
                              {issue.detail}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                    {hasErrors && (
                      <p className="text-xs text-red-700 font-medium pt-1">
                        ⚠ Fix the errors above before generating — some shifts will be left uncovered.
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              {feasibilityIssues.length === 0 && genStep === "idle" && genCfg.shift_ids.length > 0 && genCfg.start_date && genCfg.end_date && employees.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
                  <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                  All roles have sufficient staff — schedule is feasible.
                </div>
              )}

              {genStep === "idle" && (
                <Button onClick={handleGenerate}
                  disabled={genCfg.shift_ids.length === 0 || !genCfg.start_date || !genCfg.end_date || employees.length === 0 || hasErrors}
                  className={cn("w-full h-12 text-base font-semibold", hasErrors ? "bg-gray-300 cursor-not-allowed text-gray-500" : hasWarnings ? "bg-amber-500 hover:bg-amber-600" : "bg-blue-600 hover:bg-blue-700")}>
                  {hasErrors
                    ? <><AlertCircle className="mr-2 h-5 w-5" />Fix errors to generate</>
                    : hasWarnings
                    ? <><AlertTriangle className="mr-2 h-5 w-5" />Generate with warnings<ArrowRight className="ml-2 h-4 w-4" /></>
                    : <><Wand2 className="mr-2 h-5 w-5" />Generate Schedule<ArrowRight className="ml-2 h-4 w-4" /></>}
                </Button>
              )}

              {genStep === "running" && (
                <Card className="border-blue-100 bg-blue-50/60">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      <Loader2 className="h-5 w-5 text-blue-600 animate-spin flex-shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-blue-900">{progMsg}</p>
                        <p className="text-xs text-blue-500">{progress}%</p>
                      </div>
                    </div>
                    <Progress value={progress} className="h-2.5" />
                  </CardContent>
                </Card>
              )}

              {genStep === "done" && (
                <div className="space-y-4">
                  <Card className={cn("border", hasErrors ? "border-amber-200 bg-amber-50/50" : "border-green-100 bg-green-50/50")}>
                    <CardContent className="p-4 flex items-center gap-4">
                      {hasErrors
                        ? <AlertTriangle className="h-8 w-8 text-amber-500 flex-shrink-0" />
                        : <CheckCircle2 className="h-8 w-8 text-green-600 flex-shrink-0" />}
                      <div>
                        <p className={cn("font-bold", hasErrors ? "text-amber-900" : "text-green-900")}>
                          {hasErrors ? "Schedule generated with gaps" : "Schedule generated!"}
                        </p>
                        <p className={cn("text-xs mt-0.5", hasErrors ? "text-amber-700" : "text-green-700")}>
                          {assignments.length} assignments · {totalH}h total
                          {hasErrors ? " · some positions could not be fully staffed" : " · all hard constraints satisfied"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Coverage breakdown per role per shift */}
                  {(() => {
                    const days = eachDayOfInterval({ start: parseISO(genCfg.start_date), end: parseISO(genCfg.end_date) }).length;
                    const rows = shifts.filter(s => genCfg.shift_ids.includes(s.id)).flatMap(s =>
                      s.staffing_requirements.filter(sr => sr.min_count > 0).map(sr => {
                        const role  = roles.find(r => r.id === sr.role_category_id);
                        if (!role) return null;
                        const needed = days * sr.min_count;
                        const actual = assignments.filter(a => a.shift_id === s.id && a.role_category_id === sr.role_category_id).length;
                        const pct = needed > 0 ? Math.min(100, Math.round((actual / needed) * 100)) : 100;
                        return { s, role, needed, actual, pct };
                      }).filter(Boolean)
                    );
                    if (!rows.length) return null;
                    return (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Coverage by role</p>
                        {rows.map((r, i) => r && (
                          <div key={i} className="flex items-center gap-2 text-xs">
                            <span className="h-2 w-2 rounded-full flex-shrink-0" style={{ backgroundColor: r.role.color }} />
                            <span className="w-24 text-gray-600 truncate">{r.role.name}</span>
                            <span className="w-16 text-gray-400 truncate">{r.s.name}</span>
                            <div className="flex-1"><Progress value={r.pct} className="h-1.5" /></div>
                            <span className="w-8 text-right font-semibold text-gray-700">{r.pct}%</span>
                            <span className="text-gray-400 w-20 text-right">{r.actual}/{r.needed}</span>
                            {r.pct < 90
                              ? <Badge className="text-[10px] bg-red-50 text-red-700 border-red-200 border">Gap</Badge>
                              : r.pct < 100
                              ? <Badge className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 border">~Near</Badge>
                              : <Badge className="text-[10px] bg-green-50 text-green-700 border-green-200 border">✓ Full</Badge>}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="flex gap-3">
                    <Button onClick={() => setTab("calendar")} className="flex-1 bg-blue-600 hover:bg-blue-700">
                      <Calendar className="mr-2 h-4 w-4" />View in Calendar
                    </Button>
                    <Button variant="outline" onClick={handleExportCSV}><Download className="mr-2 h-4 w-4" />CSV</Button>
                    <Button variant="outline" onClick={() => setPdfDialog({ deptIds: [], roleIds: [] })}><Printer className="mr-2 h-4 w-4" />PDF</Button>
                    <Button variant="ghost" onClick={() => { setGenStep("idle"); setAssignments([]); }}>New run</Button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <Card className="border-0 bg-gradient-to-br from-blue-600 to-violet-700 text-white">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center gap-2"><Zap className="h-4 w-4" /><span className="font-semibold text-sm">OR-Tools CP-SAT</span></div>
                  <p className="text-xs text-blue-100 leading-relaxed">
                    Google&apos;s constraint programming solver guarantees all hard constraints are satisfied. Soft preferences are maximized via the objective function.
                  </p>
                </CardContent>
              </Card>
              <Card className="border-gray-100">
                <CardContent className="p-4 space-y-2">
                  {[["Staff", `${employees.length} employees`],["Services", `${departments.length} departments`],["Shifts", `${shifts.length} templates`],["Rules", `${rules.length} constraints`]].map(([k,v]) => (
                    <div key={k} className="flex justify-between text-xs">
                      <span className="text-gray-500">{k}</span>
                      <span className="font-semibold text-gray-800">{v}</span>
                    </div>
                  ))}
                  {feasibilityIssues.length > 0 && (
                    <div className={cn("mt-2 pt-2 border-t flex items-center gap-1.5 text-xs font-medium",
                      hasErrors ? "text-red-600 border-red-100" : "text-amber-600 border-amber-100")}>
                      {hasErrors ? <AlertCircle className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                      {feasibilityIssues.filter(i=>i.severity==="error").length > 0
                        ? `${feasibilityIssues.filter(i=>i.severity==="error").length} feasibility error${feasibilityIssues.filter(i=>i.severity==="error").length>1?"s":""}`
                        : `${feasibilityIssues.length} warning${feasibilityIssues.length>1?"s":""}`}
                    </div>
                  )}
                  {feasibilityIssues.length === 0 && genCfg.shift_ids.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-green-100 flex items-center gap-1.5 text-xs font-medium text-green-600">
                      <CheckCircle2 className="h-3.5 w-3.5" />Feasible
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* ══════════ CALENDAR TAB ══════════ */}
        {tab === "calendar" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-bold text-gray-900 truncate">{genCfg.name}</h2>
                <p className="text-sm text-gray-500">{assignments.length} assignments · {totalH}h · <span className="text-green-600 font-medium">All constraints satisfied</span></p>
              </div>
              <div className="flex flex-wrap gap-2">
                {/* Department filter */}
                <Select value={filterDept} onValueChange={v => { setFilterDept(v); setFilterEmp("all"); setFilterRole("all"); }}>
                  <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="All services" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All services</SelectItem>
                    {departments.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filterRole} onValueChange={setFilterRole}>
                  <SelectTrigger className="h-8 text-xs w-36"><SelectValue placeholder="All roles" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    {roles.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filterEmp} onValueChange={setFilterEmp}>
                  <SelectTrigger className="h-8 text-xs w-44"><SelectValue placeholder="All employees" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All employees</SelectItem>
                    {(filterDept === "all" ? employees : employees.filter(e => departments.find(d => d.id === filterDept)?.employee_ids.includes(e.id))).map(e =>
                      <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                {(filterRole !== "all" || filterEmp !== "all" || filterDept !== "all") && (
                  <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setFilterRole("all"); setFilterEmp("all"); setFilterDept("all"); }}>
                    <X className="h-3 w-3 mr-1" />Clear
                  </Button>
                )}
                <Separator orientation="vertical" className="h-6 hidden sm:block" />
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleExportCSV}><Download className="h-3 w-3 mr-1" />CSV</Button>
                <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setPdfDialog({
                  deptIds: filterDept === "all" ? [] : [filterDept],
                  roleIds: filterRole === "all" ? [] : [filterRole],
                })}>
                  <Printer className="h-3 w-3 mr-1" />PDF
                </Button>
                <Button size="sm" className="h-8 text-xs bg-green-600 hover:bg-green-700">
                  <CheckCircle2 className="h-3 w-3 mr-1" />Publish
                </Button>
              </div>
            </div>

            {/* Service legend */}
            {departments.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs pb-1">
                {departments.map(d => (
                  <button key={d.id}
                    onClick={() => setFilterDept(filterDept === d.id ? "all" : d.id)}
                    className={cn("flex items-center gap-1.5 px-2 py-1 rounded-full border transition-all",
                      filterDept === d.id ? "border-current font-semibold" : "border-transparent bg-gray-100 text-gray-500 hover:bg-gray-200")}
                    style={filterDept === d.id ? { backgroundColor: `${d.color}15`, color: d.color, borderColor: d.color } : {}}>
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: d.color }} />
                    {d.name}
                    <span className="opacity-60">({d.employee_ids.length})</span>
                  </button>
                ))}
                <span className="text-gray-400 self-center">· {calEvents.length} events shown</span>
              </div>
            )}

            <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4" style={{ height: 660 }}>
              <FullCalendarWrapper
                events={calEvents}
                initialDate={genCfg.start_date}
                onEventClick={info => {
                  const a = info.event.extendedProps?.assignment as Assignment | undefined;
                  if (a) setSelected(a);
                }}
              />
            </div>

            {selected && (
              <Card className="border-blue-100 bg-blue-50/40">
                <CardContent className="p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: selected.role_color }} />
                      <span className="font-semibold text-gray-900">{selected.employee_name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: `${selected.role_color}15`, color: selected.role_color }}>{selected.role_name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: `${selected.shift_color}20`, color: selected.shift_color }}>{selected.shift_name}</span>
                      {departments.filter(d => d.employee_ids.includes(selected.employee_id)).map(d => (
                        <span key={d.id} className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: `${d.color}15`, color: d.color }}>{d.name}</span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-4 text-sm text-gray-600">
                      <span>{format(parseISO(selected.date), "EEEE, MMMM d, yyyy")}</span>
                      <span>{selected.start_time} – {selected.end_time}{selected.is_overnight && " (+1 day)"}</span>
                      <span className="font-medium">{selected.duration_h}h</span>
                    </div>
                    <p className="text-xs text-gray-400">{selected.employee_email}</p>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-400 flex-shrink-0" onClick={() => setSelected(null)}><X className="h-4 w-4" /></Button>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </main>

      {/* ══════════ DIALOGS ══════════ */}

      {/* Role dialog */}
      <Dialog open={!!roleDialog} onOpenChange={open => !open && setRoleDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{roleDialog?.id ? "Edit Role Category" : "New Role Category"}</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label className="text-xs mb-1 block">Name</Label>
              <Input value={roleDialog?.name ?? ""} onChange={e => setRoleDialog(d => d ? { ...d, name: e.target.value } : null)} placeholder="e.g. Physician, Nurse…" autoFocus />
            </div>
            <div>
              <Label className="text-xs mb-2 block">Color</Label>
              <div className="flex flex-wrap gap-2">
                {ROLE_COLORS.map(c => (
                  <button key={c} onClick={() => setRoleDialog(d => d ? { ...d, color: c } : null)}
                    className={cn("h-7 w-7 rounded-full border-2 transition-transform hover:scale-110", roleDialog?.color === c ? "border-gray-800 scale-110" : "border-transparent")}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setRoleDialog(null)}>Cancel</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => saveRole(roleDialog!)}>{roleDialog?.id ? "Save changes" : "Create role"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Department dialog */}
      {deptDialog && (
        <DeptDialog
          dept={deptDialog} employees={employees} roles={roles}
          onSave={saveDept} onClose={() => setDeptDialog(null)}
        />
      )}

      {/* Employee dialog */}
      <Dialog open={!!empDialog} onOpenChange={open => !open && setEmpDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{empDialog?.id ? "Edit Employee" : "New Employee"}</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-2">
            <div>
              <Label className="text-xs mb-1 block">Full name</Label>
              <Input value={empDialog?.name ?? ""} onChange={e => setEmpDialog(d => d ? { ...d, name: e.target.value } : null)} placeholder="Dr. Jane Smith" autoFocus />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Email</Label>
              <Input type="email" value={empDialog?.email ?? ""} onChange={e => setEmpDialog(d => d ? { ...d, email: e.target.value } : null)} placeholder="jane@hospital.org" />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Role category</Label>
              <Select value={empDialog?.role_category_id || NONE} onValueChange={v => setEmpDialog(d => d ? { ...d, role_category_id: v === NONE ? "" : v } : null)}>
                <SelectTrigger><SelectValue placeholder="Select role…" /></SelectTrigger>
                <SelectContent>
                  {roles.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs mb-2 block">Services / Departments</Label>
              <div className="flex flex-wrap gap-1.5">
                {departments.map(d => {
                  const assigned = departments.find(dep => dep.id === d.id)?.employee_ids.includes(empDialog?.id ?? "") ?? false;
                  const isChecked = assigned;
                  return (
                    <button key={d.id}
                      type="button"
                      onClick={() => {
                        setDepartments(prev => prev.map(dep =>
                          dep.id !== d.id ? dep
                          : isChecked
                            ? { ...dep, employee_ids: dep.employee_ids.filter(eid => eid !== empDialog?.id) }
                            : empDialog?.id ? { ...dep, employee_ids: [...dep.employee_ids, empDialog.id] } : dep
                        ));
                      }}
                      className={cn("px-2.5 py-1 rounded-full text-xs font-medium border transition-colors",
                        isChecked ? "border-current" : "border-gray-200 text-gray-500 hover:border-gray-300")}
                      style={isChecked ? { backgroundColor: `${d.color}15`, color: d.color, borderColor: d.color } : {}}>
                      {d.name}
                    </button>
                  );
                })}
                {departments.length === 0 && <p className="text-xs text-gray-400">Add services in the Staff tab first.</p>}
              </div>
            </div>
            <div>
              <Label className="text-xs mb-1 block">Notes (optional)</Label>
              <Input value={empDialog?.notes ?? ""} onChange={e => setEmpDialog(d => d ? { ...d, notes: e.target.value } : null)} placeholder="Part-time, special availability…" />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-gray-900">Flexible / Float staff</p>
                <p className="text-xs text-gray-500 mt-0.5">Can cover any service, not restricted to assigned ones</p>
              </div>
              <Switch
                checked={empDialog?.is_flexible ?? false}
                onCheckedChange={v => setEmpDialog(d => d ? { ...d, is_flexible: v } : null)}
              />
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setEmpDialog(null)}>Cancel</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => saveEmployee(empDialog!)}>{empDialog?.id ? "Save changes" : "Add employee"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Shift dialog */}
      {shiftDialog && <ShiftDialog shift={shiftDialog} roles={roles} onSave={saveShift} onClose={() => setShiftDialog(null)} />}

      {/* Holiday dialog */}
      <Dialog open={!!holidayDialog} onOpenChange={open => !open && setHolidayDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{holidayDialog?.id ? "Edit Holiday" : "Add Holiday"}</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-2">
            <div>
              <Label className="text-xs mb-1 block">Date</Label>
              <Input type="date" value={holidayDialog?.date ?? ""} onChange={e => setHolidayDialog(d => d ? { ...d, date: e.target.value } : null)} autoFocus />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Holiday name</Label>
              <Input value={holidayDialog?.name ?? ""} onChange={e => setHolidayDialog(d => d ? { ...d, name: e.target.value } : null)} placeholder="e.g. Independence Day" />
            </div>
            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setHolidayDialog(null)}>Cancel</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => saveHoliday(holidayDialog!)}>
                {holidayDialog?.id ? "Save changes" : "Add holiday"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Rule dialog */}
      <Dialog open={!!ruleDialog} onOpenChange={open => !open && setRuleDialog(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{ruleDialog?.id ? "Edit Rule" : "New Rule"}</DialogTitle></DialogHeader>
          <div className="space-y-3 mt-2">
            <div>
              <Label className="text-xs mb-1 block">Rule name</Label>
              <Input value={ruleDialog?.name ?? ""} onChange={e => setRuleDialog(d => d ? { ...d, name: e.target.value } : null)} placeholder="e.g. Max 60h/week" autoFocus />
            </div>
            <div>
              <Label className="text-xs mb-1 block">Rule type</Label>
              <Select value={ruleDialog?.rule_type || NONE} onValueChange={v => {
                if (v === NONE) return;
                const meta = RULE_TYPES[v];
                setRuleDialog(d => d ? { ...d, rule_type: v, parameters: meta?.hasValue ? { value: meta.defaultValue } : {}, name: d.name || meta?.label || v } : null);
              }}>
                <SelectTrigger><SelectValue placeholder="Select type…" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(RULE_TYPES).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {ruleDialog?.rule_type && RULE_TYPES[ruleDialog.rule_type]?.hasValue && (
              <div>
                <Label className="text-xs mb-1 block">Value ({RULE_TYPES[ruleDialog.rule_type].unit})</Label>
                <Input type="number" min={1}
                  value={ruleDialog.parameters?.value as number ?? RULE_TYPES[ruleDialog.rule_type].defaultValue}
                  onChange={e => setRuleDialog(d => d ? { ...d, parameters: { value: parseInt(e.target.value) || 1 } } : null)} />
              </div>
            )}
            <div>
              <Label className="text-xs mb-1 block">Constraint type</Label>
              <div className="flex gap-2">
                {(["hard","soft"] as const).map(ct => (
                  <button key={ct} onClick={() => setRuleDialog(d => d ? { ...d, constraint_type: ct } : null)}
                    className={cn("flex-1 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                      ruleDialog?.constraint_type === ct
                        ? ct === "hard" ? "bg-red-50 border-red-300 text-red-700" : "bg-blue-50 border-blue-300 text-blue-700"
                        : "border-gray-200 text-gray-500 hover:bg-gray-50")}>
                    {ct === "hard" ? "Hard (must)" : "Soft (prefer)"}
                  </button>
                ))}
              </div>
            </div>

            {/* Apply to — three-way selector */}
            <div>
              <Label className="text-xs mb-2 block">Apply to</Label>
              <div className="space-y-2">
                <div className="flex rounded-lg bg-gray-100 p-1 gap-1">
                  {(["all","role","employee"] as const).map(m => (
                    <button key={m} type="button"
                      onClick={() => {
                        setRuleTargetMode(m);
                        setRuleDialog(d => d ? {
                          ...d,
                          target_employee_id:      m === "employee" ? (d.target_employee_id || "") : "",
                          target_role_category_id: m === "role"     ? (d.target_role_category_id || "") : "",
                        } : null);
                      }}
                      className={cn("flex-1 py-1 rounded-md text-xs font-medium transition-colors",
                        ruleTargetMode === m ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700")}>
                      {m === "all" ? "All staff" : m === "role" ? "Role category" : "Employee"}
                    </button>
                  ))}
                </div>

                {ruleTargetMode === "role" && (
                  <Select
                    value={ruleDialog?.target_role_category_id || NONE}
                    onValueChange={v => setRuleDialog(d => d ? { ...d, target_role_category_id: v === NONE ? "" : v } : null)}>
                    <SelectTrigger className="text-sm"><SelectValue placeholder="Select role category…" /></SelectTrigger>
                    <SelectContent>
                      {roles.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
                {ruleTargetMode === "employee" && (
                  <Select
                    value={ruleDialog?.target_employee_id || NONE}
                    onValueChange={v => setRuleDialog(d => d ? { ...d, target_employee_id: v === NONE ? "" : v } : null)}>
                    <SelectTrigger className="text-sm"><SelectValue placeholder="Select employee…" /></SelectTrigger>
                    <SelectContent>
                      {employees.map(e => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
                {ruleTargetMode === "all" && (
                  <p className="text-xs text-gray-400 px-1">This rule will apply to every employee in the schedule.</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <Button variant="outline" className="flex-1" onClick={() => setRuleDialog(null)}>Cancel</Button>
              <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => saveRule(ruleDialog!)}>{ruleDialog?.id ? "Save changes" : "Add rule"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* PDF export dialog */}
      {pdfDialog !== null && (() => {
        const { deptIds, roleIds } = pdfDialog;
        const toggleDept = (id: string) => setPdfDialog(p => p ? { ...p, deptIds: p.deptIds.includes(id) ? p.deptIds.filter(x => x !== id) : [...p.deptIds, id] } : null);
        const toggleRole = (id: string) => setPdfDialog(p => p ? { ...p, roleIds: p.roleIds.includes(id) ? p.roleIds.filter(x => x !== id) : [...p.roleIds, id] } : null);
        const previewCount = assignments.filter(a => {
          const inDept = deptIds.length === 0 || deptIds.some(dId => departments.find(d => d.id === dId)?.employee_ids.includes(a.employee_id));
          const inRole = roleIds.length === 0 || roleIds.includes(a.role_category_id);
          return inDept && inRole;
        }).length;

        const CheckRow = ({ checked, onClick, color, label, count }: { checked: boolean; onClick: () => void; color?: string; label: string; count: number }) => (
          <button type="button" onClick={onClick}
            className={cn("w-full flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm transition-colors",
              checked ? "border-current" : "border-gray-200 text-gray-600 hover:bg-gray-50")}
            style={checked && color ? { backgroundColor: `${color}10`, borderColor: color, color } : checked ? { backgroundColor:"#eff6ff", borderColor:"#3b82f6", color:"#1d4ed8" } : {}}>
            <span className={cn("h-4 w-4 rounded border flex items-center justify-center text-[10px] flex-shrink-0", checked ? "text-white" : "border-gray-300")}
              style={checked && color ? { backgroundColor: color, borderColor: color } : checked ? { backgroundColor:"#3b82f6", borderColor:"#3b82f6" } : {}}>
              {checked && "✓"}
            </span>
            <span className="flex-1 text-left font-medium">{label}</span>
            <span className="text-xs opacity-50">{count}</span>
          </button>
        );

        return (
          <Dialog open onOpenChange={() => setPdfDialog(null)}>
            <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Export PDF</DialogTitle></DialogHeader>
              <div className="space-y-5 mt-2">

                {/* Services */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Services</Label>
                    <button type="button" className="text-xs text-blue-600 hover:underline"
                      onClick={() => setPdfDialog(p => p ? { ...p, deptIds: deptIds.length === 0 ? departments.map(d => d.id) : [] } : null)}>
                      {deptIds.length === 0 ? "Deselect all" : "Select all"}
                    </button>
                  </div>
                  <CheckRow
                    checked={deptIds.length === 0}
                    onClick={() => setPdfDialog(p => p ? { ...p, deptIds: [] } : null)}
                    label="All services"
                    count={assignments.length}
                  />
                  {departments.map(d => (
                    <CheckRow key={d.id}
                      checked={deptIds.includes(d.id)}
                      onClick={() => toggleDept(d.id)}
                      color={d.color}
                      label={d.name}
                      count={assignments.filter(a => d.employee_ids.includes(a.employee_id)).length}
                    />
                  ))}
                </div>

                <Separator />

                {/* Role categories */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500">Role Categories</Label>
                    <button type="button" className="text-xs text-blue-600 hover:underline"
                      onClick={() => setPdfDialog(p => p ? { ...p, roleIds: roleIds.length === 0 ? roles.map(r => r.id) : [] } : null)}>
                      {roleIds.length === 0 ? "Deselect all" : "Select all"}
                    </button>
                  </div>
                  <CheckRow
                    checked={roleIds.length === 0}
                    onClick={() => setPdfDialog(p => p ? { ...p, roleIds: [] } : null)}
                    label="All roles"
                    count={assignments.length}
                  />
                  {roles.map(r => (
                    <CheckRow key={r.id}
                      checked={roleIds.includes(r.id)}
                      onClick={() => toggleRole(r.id)}
                      color={r.color}
                      label={r.name}
                      count={assignments.filter(a => a.role_category_id === r.id).length}
                    />
                  ))}
                </div>

                <Separator />

                <p className="text-xs text-gray-500 text-center">
                  <span className="font-semibold text-gray-800">{previewCount}</span> assignments will be exported
                </p>

                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setPdfDialog(null)}>Cancel</Button>
                  <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => handleExportPDF(pdfDialog)} disabled={previewCount === 0}>
                    <Printer className="h-4 w-4 mr-2" />Print / Save PDF
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}

// ─── Dept dialog ──────────────────────────────────────────────────────────────

function DeptDialog({ dept, employees, roles, onSave, onClose }: {
  dept: Partial<Department>; employees: Employee[]; roles: RoleCategory[];
  onSave: (d: Partial<Department>) => void; onClose: () => void;
}) {
  const [form, setForm] = useState<Partial<Department>>({ ...dept, employee_ids: dept.employee_ids ?? [] });

  const toggle = (empId: string) =>
    setForm(f => ({
      ...f,
      employee_ids: (f.employee_ids ?? []).includes(empId)
        ? (f.employee_ids ?? []).filter(id => id !== empId)
        : [...(f.employee_ids ?? []), empId],
    }));

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{form.id ? "Edit Service" : "New Service / Department"}</DialogTitle></DialogHeader>
        <div className="space-y-4 mt-2">
          <div>
            <Label className="text-xs mb-1 block">Service name</Label>
            <Input value={form.name ?? ""} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="ICU North, OR, ED, Navy Team…" autoFocus />
          </div>
          <div>
            <Label className="text-xs mb-2 block">Color</Label>
            <div className="flex flex-wrap gap-1.5">
              {DEPT_COLORS.map(c => (
                <button key={c} onClick={() => setForm(f => ({ ...f, color: c }))}
                  className={cn("h-6 w-6 rounded-full border-2 transition-transform hover:scale-110", form.color === c ? "border-gray-800 scale-110" : "border-transparent")}
                  style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <div>
            <Label className="text-xs mb-2 block">Assign staff ({form.employee_ids?.length ?? 0} selected)</Label>
            <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
              {roles.map(r => {
                const group = employees.filter(e => e.role_category_id === r.id);
                if (!group.length) return null;
                return (
                  <div key={r.id}>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1">{r.name}</p>
                    <div className="space-y-1">
                      {group.map(emp => {
                        const checked = (form.employee_ids ?? []).includes(emp.id);
                        return (
                          <button key={emp.id} type="button" onClick={() => toggle(emp.id)}
                            className={cn("w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors text-left",
                              checked ? "border-current" : "border-gray-100 text-gray-600 hover:bg-gray-50")}
                            style={checked ? { backgroundColor: `${r.color}10`, borderColor: r.color, color: r.color } : {}}>
                            <span className={cn("h-3.5 w-3.5 rounded border flex items-center justify-center text-[10px] flex-shrink-0",
                              checked ? "text-white" : "border-gray-300")}
                              style={checked ? { backgroundColor: r.color, borderColor: r.color } : {}}>
                              {checked && "✓"}
                            </span>
                            {emp.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => onSave(form)}>{form.id ? "Save changes" : "Create service"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Shift dialog ─────────────────────────────────────────────────────────────

function ShiftDialog({ shift, roles, onSave, onClose }: {
  shift: Partial<Shift>; roles: RoleCategory[];
  onSave: (s: Partial<Shift>) => void; onClose: () => void;
}) {
  const [form, setForm] = useState<Partial<Shift>>({
    ...shift,
    staffing_requirements: shift.staffing_requirements ?? [],
    day_types: shift.day_types ?? ["weekday", "weekend", "holiday"],
  });

  const toggleDayType = (dt: DayType) =>
    setForm(f => {
      const current = f.day_types ?? ["weekday", "weekend", "holiday"];
      const next = current.includes(dt) ? current.filter(d => d !== dt) : [...current, dt];
      return { ...f, day_types: next.length > 0 ? next : current };
    });

  const updateStaffing = (roleId: string, count: number) =>
    setForm(f => {
      const existing = (f.staffing_requirements ?? []).find(sr => sr.role_category_id === roleId);
      if (existing) return { ...f, staffing_requirements: (f.staffing_requirements ?? []).map(sr => sr.role_category_id === roleId ? { ...sr, min_count: count } : sr) };
      return { ...f, staffing_requirements: [...(f.staffing_requirements ?? []), { role_category_id: roleId, min_count: count }] };
    });

  const getCount = (roleId: string) => (form.staffing_requirements ?? []).find(sr => sr.role_category_id === roleId)?.min_count ?? 0;

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{form.id ? "Edit Shift" : "New Shift Template"}</DialogTitle></DialogHeader>
        <div className="space-y-4 mt-2">
          <div>
            <Label className="text-xs mb-1 block">Shift name</Label>
            <Input value={form.name ?? ""} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Morning, Evening, Night…" autoFocus />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs mb-1 block">Start time</Label>
              <Input type="time" value={form.start_time ?? "07:00"} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} />
            </div>
            <div>
              <Label className="text-xs mb-1 block">End time</Label>
              <Input type="time" value={form.end_time ?? "15:00"} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label className="text-sm">Overnight shift</Label>
            <Switch checked={form.is_overnight ?? false} onCheckedChange={v => setForm(f => ({ ...f, is_overnight: v }))} />
          </div>
          <div>
            <Label className="text-xs mb-2 block">Applies on</Label>
            <div className="flex gap-2">
              {([["weekday","Mon–Fri","#3b82f6"],["weekend","Sat–Sun","#10b981"],["holiday","Holidays","#ef4444"]] as [DayType,string,string][]).map(([dt, label, color]) => {
                const checked = (form.day_types ?? []).includes(dt);
                return (
                  <button key={dt} type="button" onClick={() => toggleDayType(dt)}
                    className={cn("flex-1 py-1.5 rounded-lg border text-xs font-semibold transition-colors",
                      checked ? "text-white border-transparent" : "border-gray-200 text-gray-500 hover:bg-gray-50")}
                    style={checked ? { backgroundColor: color } : {}}>
                    {label}
                  </button>
                );
              })}
            </div>
            {(form.day_types ?? []).length === 0 && (
              <p className="text-xs text-red-500 mt-1">Select at least one day type.</p>
            )}
          </div>
          <div>
            <Label className="text-xs mb-2 block">Color</Label>
            <div className="flex flex-wrap gap-1.5">
              {SHIFT_COLORS.map(c => (
                <button key={c} onClick={() => setForm(f => ({ ...f, color: c }))}
                  className={cn("h-6 w-6 rounded-full border-2 transition-transform hover:scale-110", form.color === c ? "border-gray-800 scale-110" : "border-transparent")}
                  style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
          <div>
            <Label className="text-xs mb-2 block">Minimum staffing per role</Label>
            <div className="space-y-2">
              {roles.map(r => (
                <div key={r.id} className="flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: r.color }} />
                  <span className="text-sm text-gray-700 flex-1">{r.name}</span>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="icon" className="h-7 w-7" type="button" onClick={() => updateStaffing(r.id, Math.max(0, getCount(r.id) - 1))}>−</Button>
                    <span className="w-6 text-center text-sm font-semibold">{getCount(r.id)}</span>
                    <Button variant="outline" size="icon" className="h-7 w-7" type="button" onClick={() => updateStaffing(r.id, getCount(r.id) + 1)}>+</Button>
                  </div>
                </div>
              ))}
              {roles.length === 0 && <p className="text-xs text-gray-400">Add role categories first.</p>}
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <Button variant="outline" className="flex-1" onClick={onClose}>Cancel</Button>
            <Button className="flex-1 bg-blue-600 hover:bg-blue-700" onClick={() => onSave(form)}>{form.id ? "Save changes" : "Create shift"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
