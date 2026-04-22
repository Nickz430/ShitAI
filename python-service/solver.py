"""
ShiftPilot Scheduling Solver
Uses Google OR-Tools CP-SAT to generate constraint-satisfying staff schedules.

Hard constraints: always enforced
Soft constraints: penalized in the objective function
"""

import math
import time
from datetime import date, datetime, time as dt_time, timedelta
from typing import Optional

from ortools.sat.python import cp_model

from models import (
    Assignment,
    CallbackPayload,
    CoverageSummary,
    Employee,
    FairnessMetrics,
    GenerateRequest,
    InfeasibilityReport,
    ResultSummary,
    Rule,
    RuleViolation,
    ShiftTemplate,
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


def _parse_time(value: str) -> dt_time:
    hour, minute = value.split(":")
    return dt_time(hour=int(hour), minute=int(minute))


def _shift_start_dt(day: date, shift: ShiftTemplate) -> datetime:
    return datetime.combine(day, _parse_time(shift.start_time))


def _shift_end_dt(day: date, shift: ShiftTemplate) -> datetime:
    end_day = day + timedelta(days=1) if shift.is_overnight else day
    return datetime.combine(end_day, _parse_time(shift.end_time))


def _rest_hours_between(day_a: date, shift_a: ShiftTemplate, day_b: date, shift_b: ShiftTemplate) -> float:
    delta = _shift_start_dt(day_b, shift_b) - _shift_end_dt(day_a, shift_a)
    return delta.total_seconds() / 3600


def _is_night(shift: ShiftTemplate) -> bool:
    name = shift.name.lower()
    start = _parse_time(shift.start_time)
    return shift.is_overnight or name.startswith("night") or start.hour >= 22 or start.hour < 5


def _is_morning(shift: ShiftTemplate) -> bool:
    if _is_night(shift):
        return False
    name = shift.name.lower()
    start = _parse_time(shift.start_time)
    return "morning" in name or start.hour < 12


def _is_evening(shift: ShiftTemplate) -> bool:
    if _is_night(shift):
        return False
    name = shift.name.lower()
    start = _parse_time(shift.start_time)
    return "evening" in name or "afternoon" in name or start.hour >= 12


def _is_weekend(d: date) -> bool:
    return d.weekday() >= 5


def _std_dev(values: list[float]) -> float:
    if not values:
        return 0.0
    mean = sum(values) / len(values)
    variance = sum((v - mean) ** 2 for v in values) / len(values)
    return math.sqrt(variance)


def _rule_scope(rule: Rule) -> str:
    if rule.employee_id is not None:
        return "employee"
    if rule.role_category_id is not None:
        return "category"
    return "global"


def _rule_label(rule: Rule) -> str:
    return rule.name or rule.rule_type


def _extract_numeric_value(rule: Rule) -> Optional[int]:
    value = rule.parameters.get("value")
    if value is None:
        return None
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return None


def _extract_qualifications(rule: Rule) -> list[str]:
    qualifications: list[str] = []
    single = rule.parameters.get("qualification")
    if isinstance(single, str) and single.strip():
        qualifications.append(single.strip())

    multiple = rule.parameters.get("qualifications")
    if isinstance(multiple, list):
        for item in multiple:
            if isinstance(item, str) and item.strip():
                qualifications.append(item.strip())

    # Preserve order while removing duplicates.
    return list(dict.fromkeys(qualifications))


def _group_rule_days(days: list[date]) -> list[list[int]]:
    weeks: list[list[int]] = []
    current_week: list[int] = []
    for di, current_day in enumerate(days):
        current_week.append(di)
        if current_day.weekday() == 6 or di == len(days) - 1:
            weeks.append(current_week)
            current_week = []
    return weeks


def _rule_supported(rule: Rule) -> tuple[bool, Optional[str]]:
    scope = _rule_scope(rule)

    if rule.rule_type == "custom":
        return False, "Custom rules require manual formalization before they can be guaranteed by the solver."

    if rule.rule_type in {"min_coverage", "max_coverage"} and scope == "employee":
        return False, f"{rule.rule_type} is not supported for employee-scoped rules."

    if rule.rule_type == "required_qualification":
        if rule.constraint_type != "hard":
            return False, "Soft required_qualification rules are not supported."
        if not _extract_qualifications(rule):
            return False, "required_qualification rules must include parameters.qualification or parameters.qualifications."

    supported = {
        "max_hours_week",
        "max_hours_month",
        "min_hours_month",
        "max_shifts_week",
        "max_shifts_month",
        "min_shifts_month",
        "min_rest_hours",
        "max_consecutive_days",
        "min_coverage",
        "max_coverage",
        "no_night_shifts",
        "only_morning",
        "only_evening",
        "only_night",
        "weekend_off",
        "weekday_only",
        "required_qualification",
        "max_night_shifts_month",
    }
    if rule.rule_type not in supported:
        return False, f"Unsupported rule type: {rule.rule_type}"

    return True, None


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
            ),
        )

    if not shifts:
        return CallbackPayload(
            run_id=req.run_id,
            status="infeasible",
            infeasibility_report=InfeasibilityReport(
                conflicting_constraints=["No shift templates selected"],
                suggestions=["Select at least one shift template"],
            ),
        )

    unsupported_hard: list[str] = []
    unsupported_soft: list[str] = []
    for rule in req.rules:
        supported, reason = _rule_supported(rule)
        if supported:
            continue
        message = f"{_rule_label(rule)} ({rule.rule_type}, {_rule_scope(rule)})"
        if reason:
            message = f"{message}: {reason}"
        if rule.constraint_type == "hard":
            unsupported_hard.append(message)
        else:
            unsupported_soft.append(message)

    if unsupported_hard:
        return CallbackPayload(
            run_id=req.run_id,
            status="failed",
            infeasibility_report=InfeasibilityReport(
                conflicting_constraints=[
                    "One or more hard rules cannot be guaranteed by the current deterministic solver.",
                    *unsupported_hard,
                ],
                suggestions=[
                    "Replace custom or unsupported hard rules with supported structured rules.",
                    "Use the LLM parsing workflow to translate ambiguous text into supported rule types.",
                    "Keep unsupported rules as soft/manual-review items until they are formalized.",
                ],
            ),
        )

    # Index structures
    emp_idx = {e.id: i for i, e in enumerate(employees)}
    category_rules_by_role: dict[Optional[str], list[Rule]] = {}
    employee_rules_by_emp: dict[str, list[Rule]] = {}
    global_rules: list[Rule] = []
    for rule in req.rules:
        if rule.employee_id is not None:
            employee_rules_by_emp.setdefault(rule.employee_id, []).append(rule)
        elif rule.role_category_id is not None:
            category_rules_by_role.setdefault(rule.role_category_id, []).append(rule)
        else:
            global_rules.append(rule)

    shift_role_qualifications = {
        (shift.id, requirement.role_category_id): set(requirement.required_qualifications)
        for shift in shifts
        for requirement in shift.staffing_requirements
    }

    employee_profiles: list[dict] = []
    for emp in employees:
        scoped_rules = (
            global_rules
            + category_rules_by_role.get(emp.role_category_id, [])
            + employee_rules_by_emp.get(emp.id, [])
        )
        hard_rules = [rule for rule in scoped_rules if rule.constraint_type == "hard"]
        soft_rules = [rule for rule in scoped_rules if rule.constraint_type == "soft"]

        def hard_min(rule_type: str) -> Optional[int]:
            values = [
                value
                for value in (_extract_numeric_value(rule) for rule in hard_rules if rule.rule_type == rule_type)
                if value is not None
            ]
            return min(values) if values else None

        def hard_max(rule_type: str) -> Optional[int]:
            values = [
                value
                for value in (_extract_numeric_value(rule) for rule in hard_rules if rule.rule_type == rule_type)
                if value is not None
            ]
            return max(values) if values else None

        def soft_min(rule_type: str) -> Optional[int]:
            values = [
                value
                for value in (_extract_numeric_value(rule) for rule in soft_rules if rule.rule_type == rule_type)
                if value is not None
            ]
            return min(values) if values else None

        def soft_max(rule_type: str) -> Optional[int]:
            values = [
                value
                for value in (_extract_numeric_value(rule) for rule in soft_rules if rule.rule_type == rule_type)
                if value is not None
            ]
            return max(values) if values else None

        employee_profiles.append(
            {
                "employee": emp,
                "hard_rules": hard_rules,
                "soft_rules": soft_rules,
                "hard_max_hours_week": hard_min("max_hours_week"),
                "hard_max_hours_month": hard_min("max_hours_month"),
                "hard_max_shifts_week": hard_min("max_shifts_week"),
                "hard_max_shifts_month": hard_min("max_shifts_month"),
                "hard_min_hours_month": hard_max("min_hours_month"),
                "hard_min_shifts_month": hard_max("min_shifts_month"),
                "hard_max_consecutive_days": hard_min("max_consecutive_days"),
                "hard_min_rest_hours": hard_max("min_rest_hours"),
                "hard_max_night_shifts_month": hard_min("max_night_shifts_month"),
                "soft_max_hours_week": soft_min("max_hours_week"),
                "soft_max_hours_month": soft_min("max_hours_month"),
                "soft_max_shifts_week": soft_min("max_shifts_week"),
                "soft_max_shifts_month": soft_min("max_shifts_month"),
                "soft_min_hours_month": soft_max("min_hours_month"),
                "soft_min_shifts_month": soft_max("min_shifts_month"),
                "soft_max_night_shifts_month": soft_min("max_night_shifts_month"),
                "hard_no_night": any(rule.rule_type == "no_night_shifts" for rule in hard_rules),
                "hard_only_morning": any(rule.rule_type == "only_morning" for rule in hard_rules),
                "hard_only_evening": any(rule.rule_type == "only_evening" for rule in hard_rules),
                "hard_only_night": any(rule.rule_type == "only_night" for rule in hard_rules),
                "hard_weekday_only": any(rule.rule_type == "weekday_only" for rule in hard_rules),
                "hard_weekend_off": any(rule.rule_type == "weekend_off" for rule in hard_rules),
                "soft_no_night": any(rule.rule_type == "no_night_shifts" for rule in soft_rules),
                "soft_only_morning": any(rule.rule_type == "only_morning" for rule in soft_rules),
                "soft_only_evening": any(rule.rule_type == "only_evening" for rule in soft_rules),
                "soft_only_night": any(rule.rule_type == "only_night" for rule in soft_rules),
                "soft_weekday_only": any(rule.rule_type == "weekday_only" for rule in soft_rules),
                "soft_weekend_off": any(rule.rule_type == "weekend_off" for rule in soft_rules),
                "hard_required_qualifications": list(
                    dict.fromkeys(
                        qualification
                        for rule in hard_rules
                        if rule.rule_type == "required_qualification"
                        for qualification in _extract_qualifications(rule)
                    )
                ),
                "preferred_dates": set(),
            }
        )

    if shifts and any(len(shift.staffing_requirements) == 0 for shift in shifts):
        invalid_shifts = [shift.name for shift in shifts if len(shift.staffing_requirements) == 0]
        return CallbackPayload(
            run_id=req.run_id,
            status="failed",
            infeasibility_report=InfeasibilityReport(
                conflicting_constraints=[
                    "Selected shift templates must define staffing requirements to guarantee coverage.",
                    *[f"{name} has no staffing requirements configured." for name in invalid_shifts],
                ],
                suggestions=[
                    "Add staffing requirements to every shift template before generating a schedule.",
                ],
            ),
        )

    # Time off and date-level availability blocking.
    blocked_dates: set[tuple[str, str]] = set()
    for time_off in req.time_off:
        start = date.fromisoformat(time_off.start_date)
        end = date.fromisoformat(time_off.end_date)
        current = start
        while current <= end:
            blocked_dates.add((time_off.employee_id, current.isoformat()))
            current += timedelta(days=1)

    employee_profile_by_id = {profile["employee"].id: profile for profile in employee_profiles}
    for availability in req.availability:
        employee_id = availability.employee_id
        if availability.preference_level == "unavailable":
            if availability.avail_type == "recurring" and availability.day_of_week is not None:
                for current_day in days:
                    if current_day.weekday() == availability.day_of_week:
                        blocked_dates.add((employee_id, current_day.isoformat()))
            elif availability.avail_type == "one_time" and availability.specific_date:
                blocked_dates.add((employee_id, availability.specific_date))
        elif availability.preference_level == "preferred":
            profile = employee_profile_by_id.get(employee_id)
            if not profile:
                continue
            if availability.avail_type == "recurring" and availability.day_of_week is not None:
                for current_day in days:
                    if current_day.weekday() == availability.day_of_week:
                        profile["preferred_dates"].add(current_day.isoformat())
            elif availability.avail_type == "one_time" and availability.specific_date:
                profile["preferred_dates"].add(availability.specific_date)

    def shift_allowed_for_profile(profile: dict, shift: ShiftTemplate) -> bool:
        employee = profile["employee"]
        employee_qualifications = set(employee.qualifications)
        required_qualifications = set(profile["hard_required_qualifications"])
        if required_qualifications and not required_qualifications.issubset(employee_qualifications):
            return False

        role_specific_qualifications = shift_role_qualifications.get((shift.id, employee.role_category_id), set())
        if role_specific_qualifications and not role_specific_qualifications.issubset(employee_qualifications):
            return False

        is_night = _is_night(shift)
        is_morning = _is_morning(shift)
        is_evening = _is_evening(shift)

        if profile["hard_no_night"] and is_night:
            return False
        if profile["hard_only_morning"] and not is_morning:
            return False
        if profile["hard_only_evening"] and not is_evening:
            return False
        if profile["hard_only_night"] and not is_night:
            return False

        return True

    model = cp_model.CpModel()

    work: dict[tuple[int, int, int], object] = {}
    for ei, profile in enumerate(employee_profiles):
        employee = profile["employee"]
        for di, current_day in enumerate(days):
            current_day_str = current_day.isoformat()
            date_blocked = (employee.id, current_day_str) in blocked_dates
            weekend_blocked = (_is_weekend(current_day) and (profile["hard_weekday_only"] or profile["hard_weekend_off"]))
            for si, shift in enumerate(shifts):
                key = (ei, di, si)
                if date_blocked or weekend_blocked or not shift_allowed_for_profile(profile, shift):
                    work[key] = model.new_constant(0)
                else:
                    work[key] = model.new_bool_var(f"w_e{ei}_d{di}_s{si}")

    day_work = {
        (ei, di): sum(work[(ei, di, si)] for si in range(len(shifts)))
        for ei in range(len(employees))
        for di in range(len(days))
    }
    total_shifts_expr = {
        ei: sum(day_work[(ei, di)] for di in range(len(days)))
        for ei in range(len(employees))
    }
    total_hours_scaled_expr = {
        ei: sum(
            work[(ei, di, si)] * int(round(shifts[si].duration_h * 100))
            for di in range(len(days))
            for si in range(len(shifts))
        )
        for ei in range(len(employees))
    }
    night_shifts_expr = {
        ei: sum(
            work[(ei, di, si)]
            for di in range(len(days))
            for si, shift in enumerate(shifts)
            if _is_night(shift)
        )
        for ei in range(len(employees))
    }
    weekend_shifts_expr = {
        ei: sum(
            work[(ei, di, si)]
            for di, current_day in enumerate(days)
            if _is_weekend(current_day)
            for si in range(len(shifts))
        )
        for ei in range(len(employees))
    }

    shift_staff_count = {
        (di, si): sum(work[(ei, di, si)] for ei in range(len(employees)))
        for di in range(len(days))
        for si in range(len(shifts))
    }

    role_shift_count: dict[tuple[str, int, int], object] = {}
    all_role_ids = {
        requirement.role_category_id
        for shift in shifts
        for requirement in shift.staffing_requirements
    }
    for role_id in all_role_ids:
        for di in range(len(days)):
            for si in range(len(shifts)):
                role_shift_count[(role_id, di, si)] = sum(
                    work[(ei, di, si)]
                    for ei, employee in enumerate(employees)
                    if employee.role_category_id == role_id
                )

    # Hard constraint 1: staffing requirements / coverage.
    for di, current_day in enumerate(days):
        for si, shift in enumerate(shifts):
            for requirement in shift.staffing_requirements:
                role_id = requirement.role_category_id
                if requirement.max_count is not None and requirement.max_count < requirement.min_count:
                    return CallbackPayload(
                        run_id=req.run_id,
                        status="failed",
                        infeasibility_report=InfeasibilityReport(
                            conflicting_constraints=[
                                f"{shift.name} has invalid staffing requirements for role {role_id}: max_count is less than min_count."
                            ],
                            suggestions=["Fix the staffing requirement bounds before generating a schedule."],
                        ),
                    )

                eligible = [
                    ei
                    for ei, employee in enumerate(employees)
                    if employee.role_category_id == role_id
                    and set(requirement.required_qualifications).issubset(set(employee.qualifications))
                ]
                if requirement.min_count > 0 and not eligible:
                    return CallbackPayload(
                        run_id=req.run_id,
                        status="infeasible",
                        infeasibility_report=InfeasibilityReport(
                            conflicting_constraints=[
                                f"{shift.name} requires role {role_id} with qualifications {requirement.required_qualifications or ['none']}, but no employee matches."
                            ],
                            suggestions=[
                                "Add qualified employees for the required role.",
                                "Relax the staffing qualification requirement if appropriate.",
                            ],
                        ),
                    )

                vars_for_role = [work[(ei, di, si)] for ei in eligible]
                model.add(sum(vars_for_role) >= requirement.min_count)
                if requirement.max_count is not None:
                    model.add(sum(vars_for_role) <= requirement.max_count)

    # Hard constraint 2: global/category coverage rules.
    for rule in req.rules:
        if rule.constraint_type != "hard" or rule.rule_type not in {"min_coverage", "max_coverage"}:
            continue
        target = _extract_numeric_value(rule)
        if target is None:
            continue

        for di in range(len(days)):
            for si in range(len(shifts)):
                count_expr = (
                    role_shift_count[(rule.role_category_id, di, si)]
                    if rule.role_category_id is not None
                    else shift_staff_count[(di, si)]
                )
                if rule.rule_type == "min_coverage":
                    model.add(count_expr >= target)
                else:
                    model.add(count_expr <= target)

    # Hard constraint 3: max one shift per employee per day.
    for ei in range(len(employees)):
        for di in range(len(days)):
            model.add(day_work[(ei, di)] <= 1)

    # Hard constraint 4: exact minimum rest between days.
    for ei, profile in enumerate(employee_profiles):
        min_rest_hours = profile["hard_min_rest_hours"]
        if min_rest_hours is None:
            min_rest_hours = 11
        for di in range(len(days) - 1):
            for si_a, shift_a in enumerate(shifts):
                for si_b, shift_b in enumerate(shifts):
                    if _rest_hours_between(days[di], shift_a, days[di + 1], shift_b) < min_rest_hours:
                        model.add(work[(ei, di, si_a)] + work[(ei, di + 1, si_b)] <= 1)

    weeks = _group_rule_days(days)

    # Hard constraint 5: employee-scoped numeric rules.
    for ei, profile in enumerate(employee_profiles):
        max_consecutive = profile["hard_max_consecutive_days"]
        if max_consecutive is None:
            max_consecutive = 6
        if len(days) > max_consecutive:
            for start_d in range(len(days) - max_consecutive):
                model.add(
                    sum(day_work[(ei, di)] for di in range(start_d, start_d + max_consecutive + 1))
                    <= max_consecutive
                )

        if profile["hard_max_shifts_month"] is not None:
            model.add(total_shifts_expr[ei] <= profile["hard_max_shifts_month"])
        if profile["hard_min_shifts_month"] is not None:
            model.add(total_shifts_expr[ei] >= profile["hard_min_shifts_month"])
        if profile["hard_max_hours_month"] is not None:
            model.add(total_hours_scaled_expr[ei] <= profile["hard_max_hours_month"] * 100)
        if profile["hard_min_hours_month"] is not None:
            model.add(total_hours_scaled_expr[ei] >= profile["hard_min_hours_month"] * 100)
        if profile["hard_max_night_shifts_month"] is not None:
            model.add(night_shifts_expr[ei] <= profile["hard_max_night_shifts_month"])

        for week_days in weeks:
            weekly_shift_count = sum(day_work[(ei, di)] for di in week_days)
            weekly_hours_scaled = sum(
                work[(ei, di, si)] * int(round(shifts[si].duration_h * 100))
                for di in week_days
                for si in range(len(shifts))
            )
            if profile["hard_max_shifts_week"] is not None:
                model.add(weekly_shift_count <= profile["hard_max_shifts_week"])
            if profile["hard_max_hours_week"] is not None:
                model.add(weekly_hours_scaled <= profile["hard_max_hours_week"] * 100)

    penalties: list[object] = []

    # Soft fairness objective.
    total_shift_exprs = [total_shifts_expr[ei] for ei in range(len(employees))]
    if len(total_shift_exprs) > 1:
        max_possible_shifts = len(days)
        max_shifts_var = model.new_int_var(0, max_possible_shifts, "max_shifts")
        min_shifts_var = model.new_int_var(0, max_possible_shifts, "min_shifts")
        model.add_max_equality(max_shifts_var, total_shift_exprs)
        model.add_min_equality(min_shifts_var, total_shift_exprs)
        imbalance_var = model.new_int_var(0, max_possible_shifts, "shift_imbalance")
        model.add(imbalance_var == max_shifts_var - min_shifts_var)
        penalties.append(imbalance_var * 10)

    night_shift_exprs = [night_shifts_expr[ei] for ei in range(len(employees))]
    if len(night_shift_exprs) > 1:
        max_possible_nights = len(days)
        max_nights_var = model.new_int_var(0, max_possible_nights, "max_nights")
        min_nights_var = model.new_int_var(0, max_possible_nights, "min_nights")
        model.add_max_equality(max_nights_var, night_shift_exprs)
        model.add_min_equality(min_nights_var, night_shift_exprs)
        night_imbalance = model.new_int_var(0, max_possible_nights, "night_imbalance")
        model.add(night_imbalance == max_nights_var - min_nights_var)
        penalties.append(night_imbalance * 8)

    total_assignments_expr = sum(
        shift_staff_count[(di, si)]
        for di in range(len(days))
        for si in range(len(shifts))
    )
    penalties.append(total_assignments_expr * 50)

    # Soft coverage preferences.
    for rule in req.rules:
        if rule.constraint_type != "soft" or rule.rule_type not in {"min_coverage", "max_coverage"}:
            continue
        target = _extract_numeric_value(rule)
        if target is None:
            continue

        for di in range(len(days)):
            for si in range(len(shifts)):
                count_expr = (
                    role_shift_count[(rule.role_category_id, di, si)]
                    if rule.role_category_id is not None
                    else shift_staff_count[(di, si)]
                )
                if rule.rule_type == "min_coverage":
                    shortage = model.new_int_var(0, len(employees), f"short_cov_{di}_{si}_{rule.id}")
                    model.add(shortage >= target - count_expr)
                    penalties.append(shortage * 40)
                else:
                    excess = model.new_int_var(0, len(employees), f"excess_cov_{di}_{si}_{rule.id}")
                    model.add(excess >= count_expr - target)
                    penalties.append(excess * 20)

    # Employee soft rules.
    for ei, profile in enumerate(employee_profiles):
        if profile["soft_weekend_off"] or profile["soft_weekday_only"]:
            penalties.append(weekend_shifts_expr[ei] * 5)

        preferred_dates: set[str] = profile["preferred_dates"]
        if preferred_dates:
            for di, current_day in enumerate(days):
                if current_day.isoformat() not in preferred_dates:
                    penalties.append(day_work[(ei, di)] * 1)

        for di in range(len(days)):
            for si, shift in enumerate(shifts):
                var = work[(ei, di, si)]
                if profile["soft_no_night"] and _is_night(shift):
                    penalties.append(var * 4)
                if profile["soft_only_morning"] and not _is_morning(shift):
                    penalties.append(var * 3)
                if profile["soft_only_evening"] and not _is_evening(shift):
                    penalties.append(var * 3)
                if profile["soft_only_night"] and not _is_night(shift):
                    penalties.append(var * 3)

        if profile["soft_max_shifts_month"] is not None:
            over = model.new_int_var(0, len(days), f"soft_over_shifts_month_{ei}")
            model.add(over >= total_shifts_expr[ei] - profile["soft_max_shifts_month"])
            penalties.append(over * 6)
        if profile["soft_min_shifts_month"] is not None:
            shortage = model.new_int_var(0, len(days), f"soft_short_shifts_month_{ei}")
            model.add(shortage >= profile["soft_min_shifts_month"] - total_shifts_expr[ei])
            penalties.append(shortage * 4)
        if profile["soft_max_hours_month"] is not None:
            over = model.new_int_var(0, len(days) * 24 * 100, f"soft_over_hours_month_{ei}")
            model.add(over >= total_hours_scaled_expr[ei] - profile["soft_max_hours_month"] * 100)
            penalties.append(over * 1)
        if profile["soft_min_hours_month"] is not None:
            shortage = model.new_int_var(0, len(days) * 24 * 100, f"soft_short_hours_month_{ei}")
            model.add(shortage >= profile["soft_min_hours_month"] * 100 - total_hours_scaled_expr[ei])
            penalties.append(shortage * 1)
        if profile["soft_max_night_shifts_month"] is not None:
            over = model.new_int_var(0, len(days), f"soft_over_nights_{ei}")
            model.add(over >= night_shifts_expr[ei] - profile["soft_max_night_shifts_month"])
            penalties.append(over * 5)

        for wi, week_days in enumerate(weeks):
            weekly_shift_count = sum(day_work[(ei, di)] for di in week_days)
            weekly_hours_scaled = sum(
                work[(ei, di, si)] * int(round(shifts[si].duration_h * 100))
                for di in week_days
                for si in range(len(shifts))
            )
            if profile["soft_max_shifts_week"] is not None:
                over = model.new_int_var(0, len(week_days), f"soft_over_shifts_week_{ei}_{wi}")
                model.add(over >= weekly_shift_count - profile["soft_max_shifts_week"])
                penalties.append(over * 5)
            if profile["soft_max_hours_week"] is not None:
                over = model.new_int_var(0, len(week_days) * 24 * 100, f"soft_over_hours_week_{ei}_{wi}")
                model.add(over >= weekly_hours_scaled - profile["soft_max_hours_week"] * 100)
                penalties.append(over * 1)

    if penalties:
        model.minimize(sum(penalties))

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
        assignments: list[Assignment] = []
        total_hours_by_emp: dict[str, float] = {}
        total_shifts_by_emp: dict[str, int] = {}
        night_shifts_by_emp: dict[str, int] = {}
        weekend_shifts_by_emp: dict[str, int] = {}

        for employee in employees:
            total_hours_by_emp[employee.id] = 0.0
            total_shifts_by_emp[employee.id] = 0
            night_shifts_by_emp[employee.id] = 0
            weekend_shifts_by_emp[employee.id] = 0

        for ei, employee in enumerate(employees):
            for di, current_day in enumerate(days):
                for si, shift in enumerate(shifts):
                    value = solver.value(work[(ei, di, si)]) if not isinstance(work[(ei, di, si)], int) else int(work[(ei, di, si)])
                    if value != 1:
                        continue

                    assignments.append(
                        Assignment(
                            employee_id=employee.id,
                            shift_template_id=shift.id,
                            date=current_day.isoformat(),
                            start_time=shift.start_time,
                            end_time=shift.end_time,
                            duration_h=shift.duration_h,
                            is_overnight=shift.is_overnight,
                        )
                    )
                    total_hours_by_emp[employee.id] += shift.duration_h
                    total_shifts_by_emp[employee.id] += 1
                    if _is_night(shift):
                        night_shifts_by_emp[employee.id] += 1
                    if _is_weekend(current_day):
                        weekend_shifts_by_emp[employee.id] += 1

        coverage_summary: list[CoverageSummary] = []
        shift_by_id = {shift.id: shift for shift in shifts}
        for di, current_day in enumerate(days):
            for si, shift in enumerate(shifts):
                required: dict[str, int] = {}
                assigned: dict[str, int] = {}
                met = True
                for requirement in shift.staffing_requirements:
                    role_id = requirement.role_category_id
                    required[role_id] = requirement.min_count
                    assigned_count = sum(
                        1
                        for ei, employee in enumerate(employees)
                        if employee.role_category_id == role_id
                        and set(requirement.required_qualifications).issubset(set(employee.qualifications))
                        and solver.value(work[(ei, di, si)]) == 1
                    )
                    assigned[role_id] = assigned_count
                    if assigned_count < requirement.min_count:
                        met = False
                    if requirement.max_count is not None and assigned_count > requirement.max_count:
                        met = False

                coverage_summary.append(
                    CoverageSummary(
                        date=current_day.isoformat(),
                        shift_template_id=shift.id,
                        shift_name=shift.name,
                        required=required,
                        assigned=assigned,
                        met=met,
                    )
                )

        violations: list[RuleViolation] = []
        for ei, profile in enumerate(employee_profiles):
            employee = profile["employee"]

            if profile["soft_weekend_off"] and weekend_shifts_by_emp[employee.id] > 0:
                violations.append(
                    RuleViolation(
                        employee_id=employee.id,
                        employee_name=employee.name,
                        rule_name="Weekend off preference",
                        description=f"{employee.name} has {weekend_shifts_by_emp[employee.id]} weekend shift(s).",
                        severity="warning",
                    )
                )

            if profile["soft_only_morning"]:
                non_morning = sum(
                    1
                    for assignment in assignments
                    if assignment.employee_id == employee.id
                    and not _is_morning(shift_by_id[assignment.shift_template_id])
                )
                if non_morning > 0:
                    violations.append(
                        RuleViolation(
                            employee_id=employee.id,
                            employee_name=employee.name,
                            rule_name="Morning shift preference",
                            description=f"{employee.name} received {non_morning} non-morning shift(s).",
                            severity="warning",
                        )
                    )

            if profile["soft_only_evening"]:
                non_evening = sum(
                    1
                    for assignment in assignments
                    if assignment.employee_id == employee.id
                    and not _is_evening(shift_by_id[assignment.shift_template_id])
                )
                if non_evening > 0:
                    violations.append(
                        RuleViolation(
                            employee_id=employee.id,
                            employee_name=employee.name,
                            rule_name="Evening shift preference",
                            description=f"{employee.name} received {non_evening} non-evening shift(s).",
                            severity="warning",
                        )
                    )

            if profile["soft_only_night"]:
                non_night = total_shifts_by_emp[employee.id] - night_shifts_by_emp[employee.id]
                if non_night > 0:
                    violations.append(
                        RuleViolation(
                            employee_id=employee.id,
                            employee_name=employee.name,
                            rule_name="Night shift preference",
                            description=f"{employee.name} received {non_night} non-night shift(s).",
                            severity="warning",
                        )
                    )

            if profile["soft_no_night"] and night_shifts_by_emp[employee.id] > 0:
                violations.append(
                    RuleViolation(
                        employee_id=employee.id,
                        employee_name=employee.name,
                        rule_name="No night shifts preference",
                        description=f"{employee.name} has {night_shifts_by_emp[employee.id]} night shift(s).",
                        severity="warning",
                    )
                )

        warnings = list(unsupported_soft)
        if any(not item.met for item in coverage_summary):
            warnings.append("Coverage summary reports unmet coverage. Review staffing requirements and solver constraints.")

        hours_list = list(total_hours_by_emp.values())
        shifts_list = list(total_shifts_by_emp.values())
        summary = ResultSummary(
            total_assignments=len(assignments),
            total_hours=sum(hours_list),
            coverage_summary=coverage_summary,
            fairness_metrics=FairnessMetrics(
                total_hours=total_hours_by_emp,
                total_shifts=total_shifts_by_emp,
                night_shifts=night_shifts_by_emp,
                weekend_shifts=weekend_shifts_by_emp,
                std_dev_hours=_std_dev(hours_list),
                std_dev_shifts=_std_dev([float(value) for value in shifts_list]),
            ),
            rule_violations=violations,
            warnings=warnings,
            solver_status=status_str,
            solve_time_seconds=round(solve_time, 2),
        )

        return CallbackPayload(
            run_id=req.run_id,
            status="completed",
            assignments=assignments,
            result_summary=summary,
            solver_stats={
                "objective_value": solver.objective_value,
                "wall_time": solve_time,
            },
        )

    if status == cp_model.INFEASIBLE:
        conflicting = [
            "Coverage requirements cannot be met with the current employee pool and hard rules.",
            "Time-off, availability, or hard employee preferences may block required coverage.",
            "Hard minimums and maximums may be mutually incompatible for the selected date range.",
        ]
        suggestions = [
            "Add more staff members or reduce required coverage on constrained shifts.",
            "Review hard per-person restrictions such as only_night, weekday_only, and no_night_shifts.",
            "Check qualification requirements on staffing requirements and required_qualification rules.",
            "Relax selected hard rules to soft rules where operationally acceptable.",
        ]
    else:
        conflicting = ["Solver ran out of time before it could prove or find a feasible solution."]
        suggestions = [
            "Increase the solver time limit.",
            "Reduce the generation window.",
            "Review whether too many soft preferences are competing with a tight staffing pool.",
        ]

    return CallbackPayload(
        run_id=req.run_id,
        status="infeasible" if status == cp_model.INFEASIBLE else "failed",
        infeasibility_report=InfeasibilityReport(
            conflicting_constraints=conflicting,
            suggestions=suggestions,
            min_relaxations=[],
        ),
    )
