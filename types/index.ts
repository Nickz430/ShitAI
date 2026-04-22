// ================================================================
// ShiftPilot - Core TypeScript Types
// ================================================================

export type UserRole = "super_admin" | "org_admin" | "scheduler" | "staff";
export type SubscriptionPlan = "trial" | "starter" | "pro" | "enterprise";
export type SubscriptionStatus = "active" | "inactive" | "trialing" | "canceled" | "past_due";
export type ConstraintType = "hard" | "soft";
export type TrackingMode = "hours" | "shifts" | "both";
export type TimeOffType = "vacation" | "sick" | "personal" | "leave" | "blackout";
export type TimeOffStatus = "pending" | "approved" | "rejected";
export type ScheduleRunStatus = "pending" | "running" | "completed" | "failed" | "infeasible";
export type AssignmentStatus = "assigned" | "manual" | "removed";
export type AvailabilityType = "recurring" | "one_time";
export type PreferenceLevel = "preferred" | "available" | "unavailable";
export type RuleType =
  | "max_hours_week" | "max_hours_month" | "min_hours_month"
  | "max_shifts_week" | "max_shifts_month" | "min_shifts_month"
  | "min_rest_hours" | "max_consecutive_days"
  | "min_coverage" | "max_coverage"
  | "no_night_shifts" | "only_morning" | "only_evening" | "only_night"
  | "weekend_off" | "weekday_only"
  | "required_qualification" | "max_night_shifts_month"
  | "custom";

// ── Auth & Users ──────────────────────────────────────────────────

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

// ── Organizations ─────────────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  timezone: string;
  tracking_mode: TrackingMode;
  logo_url: string | null;
  settings: Record<string, unknown>;
  onboarding_done: boolean;
  demo_used: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrganizationMember {
  id: string;
  org_id: string;
  user_id: string;
  role: UserRole;
  joined_at: string;
  profile?: Profile;
}

// ── Subscriptions ─────────────────────────────────────────────────

export interface Subscription {
  id: string;
  org_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  generations_used: number;
  generations_limit: number;
  created_at: string;
  updated_at: string;
}

// ── Departments ───────────────────────────────────────────────────

export interface Department {
  id: string;
  org_id: string;
  name: string;
  description: string | null;
  color: string;
  is_active: boolean;
  created_at: string;
}

// ── Role Categories ───────────────────────────────────────────────

export interface RoleCategory {
  id: string;
  org_id: string;
  dept_id: string | null;
  name: string;
  description: string | null;
  color: string;
  qualifications: string[];
  is_active: boolean;
  sort_order: number;
  created_at: string;
  department?: Department;
}

// ── Employees ─────────────────────────────────────────────────────

export interface Employee {
  id: string;
  org_id: string;
  dept_id: string | null;
  role_category_id: string | null;
  user_id: string | null;
  name: string;
  email: string;
  phone: string | null;
  fte: number;
  contract_type: string | null;
  tags: string[];
  qualifications: string[];
  is_active: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  role_category?: RoleCategory;
  department?: Department;
}

// ── Rules ─────────────────────────────────────────────────────────

export interface RuleParameters {
  value?: number;
  days?: number[];
  shifts?: string[];
  qualification?: string;
  [key: string]: unknown;
}

export interface GlobalRule {
  id: string;
  org_id: string;
  name: string;
  description: string | null;
  rule_type: RuleType;
  constraint_type: ConstraintType;
  parameters: RuleParameters;
  is_active: boolean;
  created_at: string;
}

export interface CategoryRule {
  id: string;
  org_id: string;
  role_category_id: string;
  name: string;
  description: string | null;
  rule_type: RuleType;
  constraint_type: ConstraintType;
  parameters: RuleParameters;
  is_active: boolean;
  created_at: string;
  role_category?: RoleCategory;
}

export interface EmployeeRule {
  id: string;
  org_id: string;
  employee_id: string;
  name: string;
  description: string | null;
  rule_type: RuleType;
  constraint_type: ConstraintType;
  parameters: RuleParameters;
  is_active: boolean;
  created_at: string;
  employee?: Employee;
}

// ── Shift Templates ───────────────────────────────────────────────

export interface StaffingRequirement {
  id: string;
  shift_template_id: string;
  role_category_id: string;
  min_count: number;
  max_count: number | null;
  required_qualifications: string[];
  role_category?: RoleCategory;
}

export interface ShiftTemplate {
  id: string;
  org_id: string;
  dept_id: string | null;
  name: string;
  start_time: string;   // "HH:MM"
  end_time: string;     // "HH:MM"
  duration_h: number;
  color: string;
  is_overnight: boolean;
  is_active: boolean;
  created_at: string;
  department?: Department;
  staffing_requirements?: StaffingRequirement[];
}

// ── Availability ──────────────────────────────────────────────────

export interface Availability {
  id: string;
  employee_id: string;
  avail_type: AvailabilityType;
  day_of_week: number | null;   // 0=Mon..6=Sun
  specific_date: string | null;
  preference_level: PreferenceLevel;
  notes: string | null;
  created_at: string;
}

export interface TimeOff {
  id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  type: TimeOffType;
  status: TimeOffStatus;
  notes: string | null;
  created_at: string;
  employee?: Employee;
}

// ── Schedule Runs ─────────────────────────────────────────────────

export interface ScheduleRunConfig {
  shift_template_ids: string[];
  include_all_employees: boolean;
  employee_ids?: string[];
  time_limit_seconds?: number;
}

export interface CoverageSummary {
  date: string;
  shift_template_id: string;
  shift_name: string;
  required: Record<string, number>;
  assigned: Record<string, number>;
  met: boolean;
}

export interface FairnessMetrics {
  total_hours: Record<string, number>;
  total_shifts: Record<string, number>;
  night_shifts: Record<string, number>;
  weekend_shifts: Record<string, number>;
  std_dev_hours: number;
  std_dev_shifts: number;
}

export interface ResultSummary {
  total_assignments: number;
  total_hours: number;
  coverage_summary: CoverageSummary[];
  fairness_metrics: FairnessMetrics;
  rule_violations: RuleViolation[];
  warnings: string[];
  solver_status: string;
  solve_time_seconds: number;
}

export interface RuleViolation {
  employee_id?: string;
  employee_name?: string;
  rule_name: string;
  description: string;
  severity: "error" | "warning";
}

export interface InfeasibilityReport {
  conflicting_constraints: string[];
  suggestions: string[];
  min_relaxations: string[];
}

export interface ScheduleRun {
  id: string;
  org_id: string;
  dept_id: string | null;
  name: string | null;
  start_date: string;
  end_date: string;
  status: ScheduleRunStatus;
  generated_by: string | null;
  config: ScheduleRunConfig;
  result_summary: ResultSummary | null;
  infeasibility_report: InfeasibilityReport | null;
  solver_stats: Record<string, unknown> | null;
  published: boolean;
  created_at: string;
  completed_at: string | null;
  department?: Department;
}

export interface ScheduleAssignment {
  id: string;
  run_id: string;
  employee_id: string;
  shift_template_id: string | null;
  date: string;
  start_time: string;
  end_time: string;
  duration_h: number;
  status: AssignmentStatus;
  is_overnight: boolean;
  notes: string | null;
  created_at: string;
  employee?: Employee;
  shift_template?: ShiftTemplate;
}

// ── AI Assistant ──────────────────────────────────────────────────

export interface AiMessage {
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface ParsedRule {
  rule_type: RuleType;
  constraint_type: ConstraintType;
  scope: "global" | "category" | "employee";
  name: string;
  description: string;
  parameters: RuleParameters;
  target_id?: string;
  target_hint?: string | null;
  supported_by_solver?: boolean;
  requires_manual_review?: boolean;
  confidence: number;
}

export interface AiRuleParseResult {
  rules: ParsedRule[];
  ambiguities: string[];
  explanation: string;
}

// ── Onboarding ────────────────────────────────────────────────────

export interface OnboardingState {
  step: number;
  orgInfo: Partial<Pick<Organization, "name" | "industry" | "timezone" | "tracking_mode">>;
  departments: Partial<Department>[];
  roleCategories: Partial<RoleCategory>[];
  employees: Partial<Employee>[];
  globalRules: Partial<GlobalRule>[];
  shiftTemplates: Partial<ShiftTemplate>[];
}

// ── Pricing ───────────────────────────────────────────────────────

export interface PricingPlan {
  id: SubscriptionPlan;
  name: string;
  price: number | null;
  period: "month" | "year" | null;
  description: string;
  features: string[];
  limits: {
    employees: number | "unlimited";
    schedule_runs: number | "unlimited";
    departments: number | "unlimited";
  };
  stripe_price_id?: string;
  highlighted?: boolean;
  cta: string;
}

// ── Dashboard ─────────────────────────────────────────────────────

export interface DashboardStats {
  total_employees: number;
  active_employees: number;
  upcoming_shifts: number;
  understaffed_shifts: number;
  rule_violations: number;
  schedule_runs_this_month: number;
  last_run?: ScheduleRun;
}
