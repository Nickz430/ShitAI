"""
ShiftPilot Scheduling Solver
Uses Google OR-Tools CP-SAT to generate constraint-satisfying staff schedules.

Hard constraints: always enforced
Soft constraints: penalized in the objective function
"""

import time
import math
from datetime import date, timedelta
from typing import Optional
from ortools.sat.python import cp_model

from models import (
    GenerateRequest, ShiftTemplate, Employee, Rule,
    Assignment, ResultSummary, FairnessMetrics, RuleViolation,
    InfeasibilityReport, CallbackPayload
)


def _date_range(start: str, end: str) -> list[date]:
    s = date.fromisoformat(start)
    e = date.fromisoformat(end)
    result = []
    current = s
    while current <= e:
        result.append(current)
        current += timedelta(days=1)
    return result


def _is_night(shift: ShiftTemplate) -> bool:
    return shift.is_overnight or shift.name.lower().startswith("night")


def _is_weekend(d: date) -> bool:
    return d.weekday() >= 5


def _std_dev(values: list[float]) -> float:
    if not values:
        return 0.0
    mean = sum(values) / len(values)
    variance = sum((v - mean) ** 2 for v in values) / len(values)
    return math.sqrt(variance)


def solve(req: GenerateRequest) -> CallbackPayload:
    t0 = time.time()
    days = _date_range(req.start_date, req.end_date)
    shifts = req.shift_templates
    employees = req.employees

    if not employees:
        return CallbackPayload(
            run_id=req.run_id,
            status="infeasible",
            infeasibility_report=InfeasibilityReport(
                conflicting_constraints=["No employees available"],
                suggestions=["Add employees to your organization before generating a schedule"],
            )
        )

    if not shifts:
        return CallbackPayload(
            run_id=req.run_id,
            status="infeasible",
            infeasibility_report=InfeasibilityReport(
                conflicting_constraints=["No shift templates selected"],
                suggestions=["Select at least one shift template"],
            )
        )

    # ── Index structures ─────────────────────────────────────────────────────
    emp_idx = {e.id: i for i, e in enumerate(employees)}
    shift_idx = {s.id: i for i, s in enumerate(shifts)}
    emp_role = {e.id: e.role_category_id for e in employees}

    # Time off: set of (employee_id, date_str) pairs that are blocked
    blocked: set[tuple[str, str]] = set()
    for to in req.time_off:
        s = date.fromisoformat(to.start_date)
        e_date = date.fromisoformat(to.end_date)
        current = s
        while current <= e_date:
            blocked.add((to.employee_id, current.isoformat()))
            current += timedelta(days=1)

    # Unavailability from availability records
    for avail in req.availability:
        if avail.preference_level == "unavailable":
            if avail.avail_type == "recurring" and avail.day_of_week is not None:
                for d in days:
                    if d.weekday() == avail.day_of_week:
                        blocked.add((avail.employee_id, d.isoformat()))
            elif avail.avail_type == "one_time" and avail.specific_date:
                blocked.add((avail.employee_id, avail.specific_date))

    # Rules indexed by scope
    global_rules = [r for r in req.rules if r.employee_id is None and r.role_category_id is None]
    category_rules = [r for r in req.rules if r.role_category_id is not None]
    employee_rules = [r for r in req.rules if r.employee_id is not None]

    def get_rule_value(rules: list[Rule], rule_type: str, default: Optional[float]) -> Optional[float]:
        for r in rules:
            if r.rule_type == rule_type:
                return float(r.parameters.get("value", default))
        return default

    max_hours_week = int(get_rule_value(global_rules, "max_hours_week", 60) or 60)
    max_shifts_month = int(get_rule_value(global_rules, "max_shifts_month", 20) or 20)
    min_rest_hours = int(get_rule_value(global_rules, "min_rest_hours", 11) or 11)
    max_consecutive = int(get_rule_value(global_rules, "max_consecutive_days", 6) or 6)

    # ── Model ────────────────────────────────────────────────────────────────
    model = cp_model.CpModel()

    # Decision variables: work[emp_idx, day_idx, shift_idx] = 1 if assigned
    work = {}
    for ei, emp in enumerate(employees):
        for di, d in enumerate(days):
            for si, shift in enumerate(shifts):
                key = (ei, di, si)
                d_str = d.isoformat()
                if (emp.id, d_str) in blocked:
                    # Blocked — fix to 0
                    work[key] = model.new_constant(0)
                else:
                    work[key] = model.new_bool_var(f"w_e{ei}_d{di}_s{si}")

    # ── HARD CONSTRAINT 1: Coverage requirements ───────────────────────────
    # Each shift on each day must meet staffing minimums per role
    for di, d in enumerate(days):
        for si, shift in enumerate(shifts):
            for req_item in shift.staffing_requirements:
                role_id = req_item.role_category_id
                # Employees in this role
                eligible = [ei for ei, e in enumerate(employees) if e.role_category_id == role_id]
                if not eligible:
                    continue
                vars_for_role = [work[(ei, di, si)] for ei in eligible]
                model.add(sum(vars_for_role) >= req_item.min_count)
                if req_item.max_count:
                    model.add(sum(vars_for_role) <= req_item.max_count)

    # ── HARD CONSTRAINT 2: One shift per employee per day ─────────────────
    for ei in range(len(employees)):
        for di in range(len(days)):
            day_shifts = [work[(ei, di, si)] for si in range(len(shifts))]
            model.add(sum(day_shifts) <= 1)

    # ── HARD CONSTRAINT 3: Minimum rest between consecutive days ─────────
    # If min_rest_hours >= 8h and we're doing 8h shifts,
    # simplified: if min_rest_hours >= 11, require at least 1 day off between night → any
    if min_rest_hours >= 11:
        for ei in range(len(employees)):
            for di in range(len(days) - 1):
                # If working night shift on day di, can't work morning on day di+1
                night_shifts = [si for si, s in enumerate(shifts) if _is_night(s)]
                morning_shifts = [si for si, s in enumerate(shifts) if not _is_night(s) and not s.is_overnight]
                for nsi in night_shifts:
                    for msi in morning_shifts:
                        model.add(work[(ei, di, nsi)] + work[(ei, di + 1, msi)] <= 1)

    # ── HARD CONSTRAINT 4: Max consecutive working days ────────────────────
    for ei in range(len(employees)):
        for start_d in range(len(days) - max_consecutive):
            window = [
                sum(work[(ei, di, si)] for si in range(len(shifts)))
                for di in range(start_d, start_d + max_consecutive + 1)
            ]
            model.add(sum(window) <= max_consecutive)

    # ── HARD CONSTRAINT 5: Employee-specific rules ────────────────────────
    for emp_rule in employee_rules:
        if emp_rule.constraint_type != "hard":
            continue
        emp_id = emp_rule.employee_id
        if emp_id not in emp_idx:
            continue
        ei = emp_idx[emp_id]

        if emp_rule.rule_type == "no_night_shifts":
            for di in range(len(days)):
                for si, s in enumerate(shifts):
                    if _is_night(s):
                        model.add(work[(ei, di, si)] == 0)

        elif emp_rule.rule_type == "only_morning":
            for di in range(len(days)):
                for si, s in enumerate(shifts):
                    if _is_night(s) or "evening" in s.name.lower() or "afternoon" in s.name.lower():
                        model.add(work[(ei, di, si)] == 0)

        elif emp_rule.rule_type == "weekday_only":
            for di, d in enumerate(days):
                if _is_weekend(d):
                    for si in range(len(shifts)):
                        model.add(work[(ei, di, si)] == 0)

        elif emp_rule.rule_type == "max_hours_week":
            max_h = int(emp_rule.parameters.get("value", 60))
            # Group days into weeks
            weeks: list[list[int]] = []
            current_week: list[int] = []
            for di, d in enumerate(days):
                current_week.append(di)
                if d.weekday() == 6 or di == len(days) - 1:
                    weeks.append(current_week)
                    current_week = []
            for week_days in weeks:
                week_vars = [
                    work[(ei, di, si)]
                    for di in week_days
                    for si, s in enumerate(shifts)
                ]
                # hours = sum(vars * duration) — use scaled integers
                scaled_hours = [
                    model.new_int_var(0, int(s.duration_h * 100), f"wh_e{ei}_d{di}_s{si}")
                    for di in week_days
                    for si, s in enumerate(shifts)
                ]
                for var, sh_var, si_local in zip(
                    [work[(ei, di, si)] for di in week_days for si, s in enumerate(shifts)],
                    scaled_hours,
                    [si for _ in week_days for si, _ in enumerate(shifts)]
                ):
                    s = shifts[si_local % len(shifts)]
                    model.add(sh_var == var * int(s.duration_h * 100))
                model.add(sum(scaled_hours) <= max_h * 100)

    # ── HARD CONSTRAINT 6: Category-specific max night shifts ────────────
    for cat_rule in category_rules:
        if cat_rule.constraint_type != "hard":
            continue
        if cat_rule.rule_type == "max_night_shifts_month":
            max_ns = int(cat_rule.parameters.get("value", 4))
            role_id = cat_rule.role_category_id
            for ei, emp in enumerate(employees):
                if emp.role_category_id != role_id:
                    continue
                night_vars = [
                    work[(ei, di, si)]
                    for di in range(len(days))
                    for si, s in enumerate(shifts)
                    if _is_night(s)
                ]
                if night_vars:
                    model.add(sum(night_vars) <= max_ns)

    # ── SOFT CONSTRAINTS: Penalties ──────────────────────────────────────
    penalties = []

    # Soft: balance total shifts (fairness)
    total_shifts_per_emp = []
    for ei in range(len(employees)):
        emp_shifts = sum(work[(ei, di, si)] for di in range(len(days)) for si in range(len(shifts)))
        total_shifts_per_emp.append(emp_shifts)

    if len(total_shifts_per_emp) > 1:
        max_shifts_var = model.new_int_var(0, max_shifts_month, "max_s")
        min_shifts_var = model.new_int_var(0, max_shifts_month, "min_s")
        model.add_max_equality(max_shifts_var, total_shifts_per_emp)
        model.add_min_equality(min_shifts_var, total_shifts_per_emp)
        # Penalize imbalance
        imbalance = model.new_int_var(0, max_shifts_month, "imbalance")
        model.add(imbalance == max_shifts_var - min_shifts_var)
        penalties.append(imbalance * 10)

    # Soft: max total shifts per month
    for ei, emp in enumerate(employees):
        all_emp_shifts = sum(work[(ei, di, si)] for di in range(len(days)) for si in range(len(shifts)))
        over_var = model.new_int_var(0, max_shifts_month * 2, f"over_{ei}")
        model.add_max_equality(over_var, [all_emp_shifts - max_shifts_month, model.new_constant(0)])
        penalties.append(over_var * 100)

    # Soft: weekend preference (if employee has weekend_off rule)
    for emp_rule in employee_rules:
        if emp_rule.rule_type == "weekend_off" and emp_rule.constraint_type == "soft":
            emp_id = emp_rule.employee_id
            if emp_id not in emp_idx:
                continue
            ei = emp_idx[emp_id]
            weekend_work = sum(
                work[(ei, di, si)]
                for di, d in enumerate(days)
                if _is_weekend(d)
                for si in range(len(shifts))
            )
            penalties.append(weekend_work * 5)

    # Soft: night shift balance
    night_shifts_per_emp = []
    for ei in range(len(employees)):
        ns_count = sum(
            work[(ei, di, si)]
            for di in range(len(days))
            for si, s in enumerate(shifts)
            if _is_night(s)
        )
        night_shifts_per_emp.append(ns_count)

    if len(night_shifts_per_emp) > 1:
        max_ns_var = model.new_int_var(0, max_shifts_month, "max_ns")
        min_ns_var = model.new_int_var(0, max_shifts_month, "min_ns")
        model.add_max_equality(max_ns_var, night_shifts_per_emp)
        model.add_min_equality(min_ns_var, night_shifts_per_emp)
        ns_imbal = model.new_int_var(0, max_shifts_month, "ns_imbal")
        model.add(ns_imbal == max_ns_var - min_ns_var)
        penalties.append(ns_imbal * 8)

    # Objective: minimize total penalty
    if penalties:
        model.minimize(sum(penalties))

    # ── Solve ────────────────────────────────────────────────────────────────
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = req.time_limit_seconds
    solver.parameters.log_search_progress = False
    solver.parameters.num_search_workers = 4

    status = solver.solve(model)
    solve_time = time.time() - t0

    status_map = {
        cp_model.OPTIMAL: "OPTIMAL",
        cp_model.FEASIBLE: "FEASIBLE",
        cp_model.INFEASIBLE: "INFEASIBLE",
        cp_model.UNKNOWN: "UNKNOWN",
    }
    status_str = status_map.get(status, "UNKNOWN")

    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        # Extract assignments
        assignments: list[Assignment] = []
        total_hours_by_emp: dict[str, float] = {}
        total_shifts_by_emp: dict[str, int] = {}
        night_shifts_by_emp: dict[str, int] = {}
        weekend_shifts_by_emp: dict[str, int] = {}

        for ei, emp in enumerate(employees):
            total_hours_by_emp[emp.id] = 0.0
            total_shifts_by_emp[emp.id] = 0
            night_shifts_by_emp[emp.id] = 0
            weekend_shifts_by_emp[emp.id] = 0

        for ei, emp in enumerate(employees):
            for di, d in enumerate(days):
                for si, shift in enumerate(shifts):
                    key = (ei, di, si)
                    val = solver.value(work[key]) if isinstance(work[key], cp_model.IntVar) else int(work[key])
                    if val == 1:
                        end_date_str = d.isoformat()
                        if shift.is_overnight:
                            next_d = d + timedelta(days=1)
                            end_date_str = next_d.isoformat()

                        assignments.append(Assignment(
                            employee_id=emp.id,
                            shift_template_id=shift.id,
                            date=d.isoformat(),
                            start_time=shift.start_time,
                            end_time=shift.end_time,
                            duration_h=shift.duration_h,
                            is_overnight=shift.is_overnight,
                        ))
                        total_hours_by_emp[emp.id] += shift.duration_h
                        total_shifts_by_emp[emp.id] += 1
                        if _is_night(shift):
                            night_shifts_by_emp[emp.id] += 1
                        if _is_weekend(d):
                            weekend_shifts_by_emp[emp.id] += 1

        # Check for soft constraint violations
        violations: list[RuleViolation] = []

        # Check max_shifts_month violations
        for emp in employees:
            if total_shifts_by_emp[emp.id] > max_shifts_month:
                violations.append(RuleViolation(
                    employee_id=emp.id,
                    employee_name=emp.name,
                    rule_name="Max shifts/month",
                    description=f"{emp.name} has {total_shifts_by_emp[emp.id]} shifts (max: {max_shifts_month})",
                    severity="warning"
                ))

        # Weekend preference violations
        for emp_rule in employee_rules:
            if emp_rule.rule_type == "weekend_off" and emp_rule.constraint_type == "soft":
                emp_id = emp_rule.employee_id
                if weekend_shifts_by_emp.get(emp_id, 0) > 0:
                    emp = next((e for e in employees if e.id == emp_id), None)
                    if emp:
                        violations.append(RuleViolation(
                            employee_id=emp_id,
                            employee_name=emp.name,
                            rule_name="Weekend off preference",
                            description=f"{emp.name} has {weekend_shifts_by_emp[emp_id]} weekend shift(s) (preference: off)",
                            severity="warning"
                        ))

        hours_list = list(total_hours_by_emp.values())
        shifts_list = list(total_shifts_by_emp.values())

        summary = ResultSummary(
            total_assignments=len(assignments),
            total_hours=sum(hours_list),
            fairness_metrics=FairnessMetrics(
                total_hours=total_hours_by_emp,
                total_shifts=total_shifts_by_emp,
                night_shifts=night_shifts_by_emp,
                weekend_shifts=weekend_shifts_by_emp,
                std_dev_hours=_std_dev(hours_list),
                std_dev_shifts=_std_dev([float(s) for s in shifts_list]),
            ),
            rule_violations=violations,
            solver_status=status_str,
            solve_time_seconds=round(solve_time, 2),
        )

        return CallbackPayload(
            run_id=req.run_id,
            status="completed",
            assignments=assignments,
            result_summary=summary,
            solver_stats={"objective_value": solver.objective_value, "wall_time": solve_time},
        )

    else:
        # Infeasible or unknown
        conflicting = []
        suggestions = []

        if status == cp_model.INFEASIBLE:
            conflicting = [
                "Coverage requirements cannot be met with current staff",
                "Time-off blocks may prevent required coverage",
                "Hard constraints may be over-constrained",
            ]
            suggestions = [
                "Add more staff members (especially for understaffed roles)",
                "Reduce minimum coverage requirements for some shifts",
                "Review approved time-off that overlaps with required coverage",
                "Increase the solver time limit",
                "Relax some hard constraints to soft constraints",
            ]
        else:
            conflicting = ["Solver ran out of time without finding a feasible solution"]
            suggestions = [
                "Increase the solver time limit (try 120s or 300s)",
                "Reduce the schedule date range",
            ]

        return CallbackPayload(
            run_id=req.run_id,
            status="infeasible" if status == cp_model.INFEASIBLE else "failed",
            infeasibility_report=InfeasibilityReport(
                conflicting_constraints=conflicting,
                suggestions=suggestions,
            )
        )
