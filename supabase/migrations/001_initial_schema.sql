-- ================================================================
-- ShiftPilot Database Schema
-- PostgreSQL / Supabase with Row Level Security
-- ================================================================

-- Extensions
create extension if not exists "uuid-ossp";
create extension if not exists "pg_trgm";

-- ================================================================
-- ENUMS
-- ================================================================

create type user_role as enum ('super_admin', 'org_admin', 'scheduler', 'staff');
create type subscription_plan as enum ('trial', 'starter', 'pro', 'enterprise');
create type subscription_status as enum ('active', 'inactive', 'trialing', 'canceled', 'past_due');
create type constraint_type as enum ('hard', 'soft');
create type tracking_mode as enum ('hours', 'shifts', 'both');
create type time_off_type as enum ('vacation', 'sick', 'personal', 'leave', 'blackout');
create type time_off_status as enum ('pending', 'approved', 'rejected');
create type schedule_run_status as enum ('pending', 'running', 'completed', 'failed', 'infeasible');
create type assignment_status as enum ('assigned', 'manual', 'removed');
create type availability_type as enum ('recurring', 'one_time');
create type preference_level as enum ('preferred', 'available', 'unavailable');
create type rule_type as enum (
  'max_hours_week', 'max_hours_month', 'min_hours_month',
  'max_shifts_week', 'max_shifts_month', 'min_shifts_month',
  'min_rest_hours', 'max_consecutive_days',
  'min_coverage', 'max_coverage',
  'no_night_shifts', 'only_morning', 'only_evening', 'only_night',
  'weekend_off', 'weekday_only',
  'required_qualification', 'max_night_shifts_month',
  'custom'
);

-- ================================================================
-- PROFILES (extends Supabase auth.users)
-- ================================================================

create table profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  full_name    text,
  avatar_url   text,
  role         user_role not null default 'staff',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table profiles enable row level security;
create policy "profiles: own read" on profiles for select using (auth.uid() = id);
create policy "profiles: own update" on profiles for update using (auth.uid() = id);

-- ================================================================
-- ORGANIZATIONS
-- ================================================================

create table organizations (
  id              uuid primary key default uuid_generate_v4(),
  name            text not null,
  slug            text unique not null,
  industry        text,
  timezone        text not null default 'UTC',
  tracking_mode   tracking_mode not null default 'both',
  logo_url        text,
  settings        jsonb not null default '{}',
  onboarding_done boolean not null default false,
  demo_used       boolean not null default false,
  created_by      uuid references auth.users(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

alter table organizations enable row level security;

create table organization_members (
  id          uuid primary key default uuid_generate_v4(),
  org_id      uuid not null references organizations(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        user_role not null default 'staff',
  joined_at   timestamptz not null default now(),
  unique(org_id, user_id)
);

alter table organization_members enable row level security;

-- Helper: is user a member of org?
create or replace function is_org_member(org_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from organization_members
    where organization_members.org_id = is_org_member.org_id
      and user_id = auth.uid()
  )
$$;

-- Helper: is user at least a scheduler in org?
create or replace function is_org_scheduler(org_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from organization_members
    where organization_members.org_id = is_org_scheduler.org_id
      and user_id = auth.uid()
      and role in ('org_admin', 'scheduler')
  )
$$;

-- Helper: is user org admin?
create or replace function is_org_admin(org_id uuid)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from organization_members
    where organization_members.org_id = is_org_admin.org_id
      and user_id = auth.uid()
      and role = 'org_admin'
  )
$$;

create policy "orgs: member read" on organizations for select using (is_org_member(id));
create policy "orgs: admin update" on organizations for update using (is_org_admin(id));
create policy "orgs: creator insert" on organizations for insert with check (created_by = auth.uid());

create policy "members: org member read" on organization_members for select using (is_org_member(org_id));
create policy "members: own read" on organization_members for select using (user_id = auth.uid());
create policy "members: admin manage" on organization_members for all using (is_org_admin(org_id));

-- ================================================================
-- SUBSCRIPTIONS
-- ================================================================

create table subscriptions (
  id                      uuid primary key default uuid_generate_v4(),
  org_id                  uuid not null references organizations(id) on delete cascade,
  stripe_customer_id      text,
  stripe_subscription_id  text unique,
  plan                    subscription_plan not null default 'trial',
  status                  subscription_status not null default 'trialing',
  current_period_start    timestamptz,
  current_period_end      timestamptz,
  cancel_at_period_end    boolean not null default false,
  generations_used        integer not null default 0,
  generations_limit       integer not null default 1,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

alter table subscriptions enable row level security;
create policy "subs: org member read" on subscriptions for select using (is_org_member(org_id));
create policy "subs: service role all" on subscriptions for all using (auth.role() = 'service_role');

-- ================================================================
-- DEPARTMENTS
-- ================================================================

create table departments (
  id          uuid primary key default uuid_generate_v4(),
  org_id      uuid not null references organizations(id) on delete cascade,
  name        text not null,
  description text,
  color       text not null default '#3b82f6',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table departments enable row level security;
create policy "depts: org member read" on departments for select using (is_org_member(org_id));
create policy "depts: scheduler write" on departments for insert using (is_org_scheduler(org_id));
create policy "depts: scheduler update" on departments for update using (is_org_scheduler(org_id));
create policy "depts: admin delete" on departments for delete using (is_org_admin(org_id));

-- ================================================================
-- ROLE CATEGORIES (e.g. Nurse, Physician, Technician)
-- ================================================================

create table role_categories (
  id              uuid primary key default uuid_generate_v4(),
  org_id          uuid not null references organizations(id) on delete cascade,
  dept_id         uuid references departments(id) on delete set null,
  name            text not null,
  description     text,
  color           text not null default '#6366f1',
  qualifications  text[] not null default '{}',
  is_active       boolean not null default true,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now()
);

alter table role_categories enable row level security;
create policy "roles: org member read" on role_categories for select using (is_org_member(org_id));
create policy "roles: scheduler write" on role_categories for insert using (is_org_scheduler(org_id));
create policy "roles: scheduler update" on role_categories for update using (is_org_scheduler(org_id));
create policy "roles: admin delete" on role_categories for delete using (is_org_admin(org_id));

-- ================================================================
-- EMPLOYEES
-- ================================================================

create table employees (
  id                uuid primary key default uuid_generate_v4(),
  org_id            uuid not null references organizations(id) on delete cascade,
  dept_id           uuid references departments(id) on delete set null,
  role_category_id  uuid references role_categories(id) on delete set null,
  user_id           uuid references auth.users(id) on delete set null,
  name              text not null,
  email             text not null,
  phone             text,
  fte               numeric(3,2) not null default 1.0,
  contract_type     text,
  tags              text[] not null default '{}',
  qualifications    text[] not null default '{}',
  is_active         boolean not null default true,
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

alter table employees enable row level security;
create policy "employees: org member read" on employees for select using (is_org_member(org_id));
create policy "employees: scheduler write" on employees for insert using (is_org_scheduler(org_id));
create policy "employees: scheduler update" on employees for update using (is_org_scheduler(org_id));
create policy "employees: admin delete" on employees for delete using (is_org_admin(org_id));

-- ================================================================
-- RULES ENGINE
-- ================================================================

create table global_rules (
  id               uuid primary key default uuid_generate_v4(),
  org_id           uuid not null references organizations(id) on delete cascade,
  name             text not null,
  description      text,
  rule_type        rule_type not null,
  constraint_type  constraint_type not null default 'hard',
  parameters       jsonb not null default '{}',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

alter table global_rules enable row level security;
create policy "global_rules: member read" on global_rules for select using (is_org_member(org_id));
create policy "global_rules: scheduler write" on global_rules for all using (is_org_scheduler(org_id));

create table category_rules (
  id                uuid primary key default uuid_generate_v4(),
  org_id            uuid not null references organizations(id) on delete cascade,
  role_category_id  uuid not null references role_categories(id) on delete cascade,
  name              text not null,
  description       text,
  rule_type         rule_type not null,
  constraint_type   constraint_type not null default 'hard',
  parameters        jsonb not null default '{}',
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);

alter table category_rules enable row level security;
create policy "cat_rules: member read" on category_rules for select using (is_org_member(org_id));
create policy "cat_rules: scheduler write" on category_rules for all using (is_org_scheduler(org_id));

create table employee_rules (
  id               uuid primary key default uuid_generate_v4(),
  org_id           uuid not null references organizations(id) on delete cascade,
  employee_id      uuid not null references employees(id) on delete cascade,
  name             text not null,
  description      text,
  rule_type        rule_type not null,
  constraint_type  constraint_type not null default 'soft',
  parameters       jsonb not null default '{}',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

alter table employee_rules enable row level security;
create policy "emp_rules: member read" on employee_rules for select using (is_org_member(org_id));
create policy "emp_rules: scheduler write" on employee_rules for all using (is_org_scheduler(org_id));

-- ================================================================
-- SHIFT TEMPLATES
-- ================================================================

create table shift_templates (
  id           uuid primary key default uuid_generate_v4(),
  org_id       uuid not null references organizations(id) on delete cascade,
  dept_id      uuid references departments(id) on delete set null,
  name         text not null,
  start_time   time not null,
  end_time     time not null,
  duration_h   numeric(4,2) not null,
  color        text not null default '#3b82f6',
  is_overnight boolean not null default false,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now()
);

alter table shift_templates enable row level security;
create policy "shift_tmpl: member read" on shift_templates for select using (is_org_member(org_id));
create policy "shift_tmpl: scheduler write" on shift_templates for all using (is_org_scheduler(org_id));

create table staffing_requirements (
  id                    uuid primary key default uuid_generate_v4(),
  shift_template_id     uuid not null references shift_templates(id) on delete cascade,
  role_category_id      uuid not null references role_categories(id) on delete cascade,
  min_count             integer not null default 1,
  max_count             integer,
  required_qualifications text[] not null default '{}',
  created_at            timestamptz not null default now()
);

alter table staffing_requirements enable row level security;
create policy "staffing_req: member read" on staffing_requirements
  for select using (
    exists (
      select 1 from shift_templates st
      where st.id = staffing_requirements.shift_template_id
        and is_org_member(st.org_id)
    )
  );
create policy "staffing_req: scheduler write" on staffing_requirements
  for all using (
    exists (
      select 1 from shift_templates st
      where st.id = staffing_requirements.shift_template_id
        and is_org_scheduler(st.org_id)
    )
  );

-- ================================================================
-- AVAILABILITY
-- ================================================================

create table availability (
  id                uuid primary key default uuid_generate_v4(),
  employee_id       uuid not null references employees(id) on delete cascade,
  avail_type        availability_type not null,
  day_of_week       integer,           -- 0=Mon..6=Sun, for recurring
  specific_date     date,              -- for one-time
  preference_level  preference_level not null default 'available',
  notes             text,
  created_at        timestamptz not null default now()
);

alter table availability enable row level security;
create policy "avail: org scheduler read" on availability
  for select using (
    exists (
      select 1 from employees e where e.id = availability.employee_id
        and is_org_member(e.org_id)
    )
  );
create policy "avail: scheduler write" on availability
  for all using (
    exists (
      select 1 from employees e where e.id = availability.employee_id
        and is_org_scheduler(e.org_id)
    )
  );

create table time_off (
  id           uuid primary key default uuid_generate_v4(),
  employee_id  uuid not null references employees(id) on delete cascade,
  start_date   date not null,
  end_date     date not null,
  type         time_off_type not null,
  status       time_off_status not null default 'approved',
  notes        text,
  created_at   timestamptz not null default now()
);

alter table time_off enable row level security;
create policy "time_off: org member read" on time_off
  for select using (
    exists (
      select 1 from employees e where e.id = time_off.employee_id
        and is_org_member(e.org_id)
    )
  );
create policy "time_off: scheduler write" on time_off
  for all using (
    exists (
      select 1 from employees e where e.id = time_off.employee_id
        and is_org_scheduler(e.org_id)
    )
  );

-- ================================================================
-- SCHEDULE RUNS
-- ================================================================

create table schedule_runs (
  id                   uuid primary key default uuid_generate_v4(),
  org_id               uuid not null references organizations(id) on delete cascade,
  dept_id              uuid references departments(id),
  name                 text,
  start_date           date not null,
  end_date             date not null,
  status               schedule_run_status not null default 'pending',
  generated_by         uuid references auth.users(id),
  config               jsonb not null default '{}',
  result_summary       jsonb,
  infeasibility_report jsonb,
  solver_stats         jsonb,
  published            boolean not null default false,
  created_at           timestamptz not null default now(),
  completed_at         timestamptz
);

alter table schedule_runs enable row level security;
create policy "runs: org member read" on schedule_runs for select using (is_org_member(org_id));
create policy "runs: scheduler write" on schedule_runs for all using (is_org_scheduler(org_id));

create table schedule_assignments (
  id                 uuid primary key default uuid_generate_v4(),
  run_id             uuid not null references schedule_runs(id) on delete cascade,
  employee_id        uuid not null references employees(id) on delete cascade,
  shift_template_id  uuid references shift_templates(id),
  date               date not null,
  start_time         time not null,
  end_time           time not null,
  duration_h         numeric(4,2) not null,
  status             assignment_status not null default 'assigned',
  is_overnight       boolean not null default false,
  notes              text,
  created_at         timestamptz not null default now()
);

alter table schedule_assignments enable row level security;
create policy "assignments: org member read" on schedule_assignments
  for select using (
    exists (
      select 1 from schedule_runs sr where sr.id = schedule_assignments.run_id
        and is_org_member(sr.org_id)
    )
  );
create policy "assignments: scheduler write" on schedule_assignments
  for all using (
    exists (
      select 1 from schedule_runs sr where sr.id = schedule_assignments.run_id
        and is_org_scheduler(sr.org_id)
    )
  );

-- ================================================================
-- AUDIT LOG
-- ================================================================

create table audit_logs (
  id             uuid primary key default uuid_generate_v4(),
  org_id         uuid references organizations(id) on delete cascade,
  user_id        uuid references auth.users(id),
  action         text not null,
  resource_type  text not null,
  resource_id    uuid,
  changes        jsonb,
  ip_address     text,
  created_at     timestamptz not null default now()
);

alter table audit_logs enable row level security;
create policy "audit: admin read" on audit_logs for select using (is_org_admin(org_id));
create policy "audit: service insert" on audit_logs for insert with check (true);

-- ================================================================
-- FUNCTIONS & TRIGGERS
-- ================================================================

-- Auto-create profile on signup
create or replace function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Update updated_at
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_organizations_updated_at
  before update on organizations
  for each row execute function update_updated_at();

create trigger trg_profiles_updated_at
  before update on profiles
  for each row execute function update_updated_at();

create trigger trg_employees_updated_at
  before update on employees
  for each row execute function update_updated_at();

create trigger trg_subscriptions_updated_at
  before update on subscriptions
  for each row execute function update_updated_at();

-- ================================================================
-- INDEXES
-- ================================================================

create index idx_org_members_user on organization_members(user_id);
create index idx_org_members_org on organization_members(org_id);
create index idx_employees_org on employees(org_id);
create index idx_employees_role_cat on employees(role_category_id);
create index idx_assignments_run on schedule_assignments(run_id);
create index idx_assignments_employee on schedule_assignments(employee_id);
create index idx_assignments_date on schedule_assignments(date);
create index idx_time_off_employee on time_off(employee_id);
create index idx_availability_employee on availability(employee_id);
create index idx_schedule_runs_org on schedule_runs(org_id);
create index idx_audit_logs_org on audit_logs(org_id);
