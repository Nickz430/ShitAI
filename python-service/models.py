from pydantic import BaseModel
from typing import Optional
from datetime import date


class StaffingRequirement(BaseModel):
    role_category_id: str
    min_count: int
    max_count: Optional[int] = None
    required_qualifications: list[str] = []


class ShiftTemplate(BaseModel):
    id: str
    name: str
    start_time: str       # "HH:MM"
    end_time: str         # "HH:MM"
    duration_h: float
    is_overnight: bool = False
    color: str = "#3b82f6"
    staffing_requirements: list[StaffingRequirement] = []


class Employee(BaseModel):
    id: str
    name: str
    email: str
    role_category_id: Optional[str] = None
    fte: float = 1.0
    qualifications: list[str] = []


class Rule(BaseModel):
    id: str
    name: str = ""
    rule_type: str
    constraint_type: str   # "hard" | "soft"
    parameters: dict = {}
    description: Optional[str] = None
    employee_id: Optional[str] = None
    role_category_id: Optional[str] = None


class TimeOff(BaseModel):
    employee_id: str
    start_date: str
    end_date: str


class Availability(BaseModel):
    employee_id: str
    avail_type: str   # "recurring" | "one_time"
    day_of_week: Optional[int] = None   # 0=Mon..6=Sun
    specific_date: Optional[str] = None
    preference_level: str   # "preferred" | "available" | "unavailable"


class GenerateRequest(BaseModel):
    run_id: str
    org_id: str
    start_date: str
    end_date: str
    shift_templates: list[ShiftTemplate]
    employees: list[Employee]
    rules: list[Rule]
    time_off: list[TimeOff] = []
    availability: list[Availability] = []
    time_limit_seconds: int = 60
    callback_url: str


class Assignment(BaseModel):
    employee_id: str
    shift_template_id: str
    date: str
    start_time: str
    end_time: str
    duration_h: float
    is_overnight: bool = False


class RuleViolation(BaseModel):
    employee_id: Optional[str] = None
    employee_name: Optional[str] = None
    rule_name: str
    description: str
    severity: str = "warning"


class CoverageSummary(BaseModel):
    date: str
    shift_template_id: str
    shift_name: str
    required: dict[str, int] = {}
    assigned: dict[str, int] = {}
    met: bool = True


class FairnessMetrics(BaseModel):
    total_hours: dict[str, float] = {}
    total_shifts: dict[str, int] = {}
    night_shifts: dict[str, int] = {}
    weekend_shifts: dict[str, int] = {}
    std_dev_hours: float = 0.0
    std_dev_shifts: float = 0.0


class ResultSummary(BaseModel):
    total_assignments: int
    total_hours: float
    coverage_summary: list[CoverageSummary] = []
    fairness_metrics: FairnessMetrics
    rule_violations: list[RuleViolation] = []
    warnings: list[str] = []
    solver_status: str
    solve_time_seconds: float


class InfeasibilityReport(BaseModel):
    conflicting_constraints: list[str] = []
    suggestions: list[str] = []
    min_relaxations: list[str] = []


class CallbackPayload(BaseModel):
    run_id: str
    status: str
    assignments: list[Assignment] = []
    result_summary: Optional[ResultSummary] = None
    infeasibility_report: Optional[InfeasibilityReport] = None
    solver_stats: Optional[dict] = None
