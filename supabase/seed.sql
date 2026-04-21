-- ================================================================
-- ShiftPilot Seed Data
-- Demo organization: Sunrise Medical Center
-- ================================================================

-- NOTE: Run this after creating a demo admin user through Supabase Auth.
-- Replace DEMO_ADMIN_USER_ID with the actual UUID from auth.users.

do $$
declare
  v_org_id        uuid := uuid_generate_v4();
  v_dept_icu_id   uuid := uuid_generate_v4();
  v_dept_ed_id    uuid := uuid_generate_v4();
  v_dept_gen_id   uuid := uuid_generate_v4();

  v_role_physician uuid := uuid_generate_v4();
  v_role_nurse     uuid := uuid_generate_v4();
  v_role_resident  uuid := uuid_generate_v4();
  v_role_tech      uuid := uuid_generate_v4();
  v_role_supervisor uuid := uuid_generate_v4();

  v_shift_morning  uuid := uuid_generate_v4();
  v_shift_evening  uuid := uuid_generate_v4();
  v_shift_night    uuid := uuid_generate_v4();

  -- Employee IDs (25 total)
  e_ids uuid[] := array[
    uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(),
    uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(),
    uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(),
    uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(),
    uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4(), uuid_generate_v4()
  ];

  v_run_id uuid := uuid_generate_v4();
  v_sub_id uuid := uuid_generate_v4();
begin

-- ── Organization ────────────────────────────────────────────────
insert into organizations (id, name, slug, industry, timezone, tracking_mode, onboarding_done, settings)
values (
  v_org_id, 'Sunrise Medical Center', 'sunrise-medical',
  'Healthcare', 'America/New_York', 'both', true,
  '{"demo": true, "max_weekly_hours": 60, "min_rest_hours": 11}'
);

-- ── Subscription (trial) ─────────────────────────────────────────
insert into subscriptions (id, org_id, plan, status, generations_used, generations_limit)
values (v_sub_id, v_org_id, 'trial', 'trialing', 0, 1);

-- ── Departments ──────────────────────────────────────────────────
insert into departments (id, org_id, name, description, color) values
  (v_dept_icu_id, v_org_id, 'Intensive Care Unit', 'Critical care department', '#ef4444'),
  (v_dept_ed_id,  v_org_id, 'Emergency Department', 'Emergency and trauma care', '#f97316'),
  (v_dept_gen_id, v_org_id, 'General Medicine', 'Inpatient general medicine', '#3b82f6');

-- ── Role Categories ──────────────────────────────────────────────
insert into role_categories (id, org_id, dept_id, name, description, color, qualifications, sort_order) values
  (v_role_physician,  v_org_id, v_dept_icu_id, 'Physician',   'Attending physician', '#8b5cf6', array['MD', 'ACLS'], 1),
  (v_role_nurse,      v_org_id, v_dept_icu_id, 'Nurse',        'Registered nurse (RN)', '#06b6d4', array['RN', 'BLS'], 2),
  (v_role_resident,   v_org_id, v_dept_icu_id, 'Resident',     'Medical resident in training', '#84cc16', array['MD'], 3),
  (v_role_tech,       v_org_id, v_dept_icu_id, 'Technician',   'Clinical technician', '#f59e0b', array['CRT'], 4),
  (v_role_supervisor, v_org_id, v_dept_icu_id, 'Nurse Supervisor', 'Senior nursing supervisor', '#ec4899', array['RN', 'BLS', 'ACLS'], 0);

-- ── Shift Templates ──────────────────────────────────────────────
insert into shift_templates (id, org_id, dept_id, name, start_time, end_time, duration_h, color, is_overnight) values
  (v_shift_morning, v_org_id, v_dept_icu_id, 'Morning',  '07:00', '15:00', 8.0, '#3b82f6', false),
  (v_shift_evening, v_org_id, v_dept_icu_id, 'Evening',  '15:00', '23:00', 8.0, '#f97316', false),
  (v_shift_night,   v_org_id, v_dept_icu_id, 'Night',    '23:00', '07:00', 8.0, '#6366f1', true);

-- ── Staffing Requirements ─────────────────────────────────────────
-- Morning shift needs
insert into staffing_requirements (shift_template_id, role_category_id, min_count, max_count) values
  (v_shift_morning, v_role_physician,  1, 2),
  (v_shift_morning, v_role_nurse,      3, 5),
  (v_shift_morning, v_role_resident,   2, 3),
  (v_shift_morning, v_role_tech,       1, 2),
  (v_shift_morning, v_role_supervisor, 1, 1);

-- Evening shift needs
insert into staffing_requirements (shift_template_id, role_category_id, min_count, max_count) values
  (v_shift_evening, v_role_physician,  1, 1),
  (v_shift_evening, v_role_nurse,      3, 4),
  (v_shift_evening, v_role_resident,   1, 2),
  (v_shift_evening, v_role_tech,       1, 1),
  (v_shift_evening, v_role_supervisor, 1, 1);

-- Night shift needs
insert into staffing_requirements (shift_template_id, role_category_id, min_count, max_count) values
  (v_shift_night, v_role_physician,  1, 1),
  (v_shift_night, v_role_nurse,      2, 3),
  (v_shift_night, v_role_resident,   1, 2),
  (v_shift_night, v_role_supervisor, 1, 1);

-- ── Global Rules ──────────────────────────────────────────────────
insert into global_rules (org_id, name, rule_type, constraint_type, parameters) values
  (v_org_id, 'Max 60 hours/week', 'max_hours_week', 'hard', '{"value": 60}'),
  (v_org_id, 'Min 11h rest between shifts', 'min_rest_hours', 'hard', '{"value": 11}'),
  (v_org_id, 'Max 14 shifts/month', 'max_shifts_month', 'hard', '{"value": 14}'),
  (v_org_id, 'No more than 4 consecutive days', 'max_consecutive_days', 'hard', '{"value": 4}'),
  (v_org_id, 'Balance night shifts fairly', 'max_night_shifts_month', 'soft', '{"value": 5}');

-- ── Category Rules ────────────────────────────────────────────────
insert into category_rules (org_id, role_category_id, name, rule_type, constraint_type, parameters) values
  (v_org_id, v_role_resident,   'Residents max 60h/week (ACGME)', 'max_hours_week', 'hard', '{"value": 60}'),
  (v_org_id, v_role_resident,   'Residents max 4 night shifts/month', 'max_night_shifts_month', 'hard', '{"value": 4}'),
  (v_org_id, v_role_supervisor, 'Min 1 supervisor per shift', 'min_coverage', 'hard', '{"value": 1}');

-- ── Employees (25 people across roles) ────────────────────────────
-- Physicians (4)
insert into employees (id, org_id, dept_id, role_category_id, name, email, fte, qualifications) values
  (e_ids[1],  v_org_id, v_dept_icu_id, v_role_physician, 'Dr. Sarah Mitchell',    'sarah.mitchell@sunrise-med.com',   1.0, array['MD', 'ACLS', 'FCCP']),
  (e_ids[2],  v_org_id, v_dept_icu_id, v_role_physician, 'Dr. James Reyes',       'james.reyes@sunrise-med.com',      1.0, array['MD', 'ACLS']),
  (e_ids[3],  v_org_id, v_dept_icu_id, v_role_physician, 'Dr. Linda Park',        'linda.park@sunrise-med.com',       0.8, array['MD', 'ACLS', 'FCCP']),
  (e_ids[4],  v_org_id, v_dept_icu_id, v_role_physician, 'Dr. Carlos Vega',       'carlos.vega@sunrise-med.com',      1.0, array['MD', 'ACLS']);

-- Supervisors (2)
insert into employees (id, org_id, dept_id, role_category_id, name, email, fte, qualifications) values
  (e_ids[5],  v_org_id, v_dept_icu_id, v_role_supervisor, 'Maria Thompson, RN',   'maria.thompson@sunrise-med.com',   1.0, array['RN', 'BLS', 'ACLS', 'CCRN']),
  (e_ids[6],  v_org_id, v_dept_icu_id, v_role_supervisor, 'David Chen, RN',       'david.chen@sunrise-med.com',       1.0, array['RN', 'BLS', 'ACLS', 'CCRN']);

-- Nurses (9)
insert into employees (id, org_id, dept_id, role_category_id, name, email, fte, qualifications) values
  (e_ids[7],  v_org_id, v_dept_icu_id, v_role_nurse, 'Emily Rodriguez, RN',  'emily.rodriguez@sunrise-med.com',  1.0, array['RN', 'BLS', 'CCRN']),
  (e_ids[8],  v_org_id, v_dept_icu_id, v_role_nurse, 'Kevin Walsh, RN',      'kevin.walsh@sunrise-med.com',      1.0, array['RN', 'BLS']),
  (e_ids[9],  v_org_id, v_dept_icu_id, v_role_nurse, 'Aisha Johnson, RN',    'aisha.johnson@sunrise-med.com',    1.0, array['RN', 'BLS', 'CCRN']),
  (e_ids[10], v_org_id, v_dept_icu_id, v_role_nurse, 'Tom Nakamura, RN',     'tom.nakamura@sunrise-med.com',     0.8, array['RN', 'BLS']),
  (e_ids[11], v_org_id, v_dept_icu_id, v_role_nurse, 'Rachel Brooks, RN',    'rachel.brooks@sunrise-med.com',    1.0, array['RN', 'BLS', 'CCRN']),
  (e_ids[12], v_org_id, v_dept_icu_id, v_role_nurse, 'Omar Hassan, RN',      'omar.hassan@sunrise-med.com',      1.0, array['RN', 'BLS']),
  (e_ids[13], v_org_id, v_dept_icu_id, v_role_nurse, 'Priya Patel, RN',      'priya.patel@sunrise-med.com',      1.0, array['RN', 'BLS', 'CCRN']),
  (e_ids[14], v_org_id, v_dept_icu_id, v_role_nurse, 'Chris Morales, RN',    'chris.morales@sunrise-med.com',    0.6, array['RN', 'BLS']),
  (e_ids[15], v_org_id, v_dept_icu_id, v_role_nurse, 'Stephanie Kim, RN',    'stephanie.kim@sunrise-med.com',    1.0, array['RN', 'BLS']);

-- Residents (6)
insert into employees (id, org_id, dept_id, role_category_id, name, email, fte, qualifications) values
  (e_ids[16], v_org_id, v_dept_icu_id, v_role_resident, 'Dr. Alexis Turner',   'alexis.turner@sunrise-med.com',    1.0, array['MD']),
  (e_ids[17], v_org_id, v_dept_icu_id, v_role_resident, 'Dr. Ryan O''Brien',   'ryan.obrien@sunrise-med.com',      1.0, array['MD']),
  (e_ids[18], v_org_id, v_dept_icu_id, v_role_resident, 'Dr. Fatima Al-Sayed', 'fatima.alsayed@sunrise-med.com',   1.0, array['MD']),
  (e_ids[19], v_org_id, v_dept_icu_id, v_role_resident, 'Dr. Marcus Williams', 'marcus.williams@sunrise-med.com',  1.0, array['MD']),
  (e_ids[20], v_org_id, v_dept_icu_id, v_role_resident, 'Dr. Sophie Laurent',  'sophie.laurent@sunrise-med.com',   1.0, array['MD']),
  (e_ids[21], v_org_id, v_dept_icu_id, v_role_resident, 'Dr. Jin-ho Kim',      'jinho.kim@sunrise-med.com',        1.0, array['MD']);

-- Technicians (4)
insert into employees (id, org_id, dept_id, role_category_id, name, email, fte, qualifications) values
  (e_ids[22], v_org_id, v_dept_icu_id, v_role_tech, 'Lisa Fernandez, CRT', 'lisa.fernandez@sunrise-med.com',   1.0, array['CRT', 'BLS']),
  (e_ids[23], v_org_id, v_dept_icu_id, v_role_tech, 'Ben Okafor, CRT',     'ben.okafor@sunrise-med.com',       1.0, array['CRT', 'BLS']),
  (e_ids[24], v_org_id, v_dept_icu_id, v_role_tech, 'Nina Vasquez, CRT',   'nina.vasquez@sunrise-med.com',     0.8, array['CRT', 'BLS']),
  (e_ids[25], v_org_id, v_dept_icu_id, v_role_tech, 'Sam Kowalski, CRT',   'sam.kowalski@sunrise-med.com',     1.0, array['CRT', 'BLS']);

-- ── Employee Rules (individual constraints) ───────────────────────
insert into employee_rules (org_id, employee_id, name, rule_type, constraint_type, parameters) values
  (v_org_id, e_ids[3],  'No night shifts (contract)',  'no_night_shifts',   'hard', '{}'),
  (v_org_id, e_ids[10], 'Part-time: max 24h/week',     'max_hours_week',    'hard', '{"value": 24}'),
  (v_org_id, e_ids[14], 'Part-time: max 20h/week',     'max_hours_week',    'hard', '{"value": 20}'),
  (v_org_id, e_ids[5],  'Prefers morning shifts',      'only_morning',      'soft', '{}'),
  (v_org_id, e_ids[7],  'No weekend nights preferred', 'weekend_off',       'soft', '{}');

-- ── Availability ──────────────────────────────────────────────────
-- Dr. Linda Park: no nights recurring
insert into availability (employee_id, avail_type, day_of_week, preference_level)
select e_ids[3], 'recurring', d, 'available'
from generate_series(0, 6) d;

-- Tom Nakamura: prefers Mon-Fri
insert into availability (employee_id, avail_type, day_of_week, preference_level) values
  (e_ids[10], 'recurring', 0, 'preferred'),
  (e_ids[10], 'recurring', 1, 'preferred'),
  (e_ids[10], 'recurring', 2, 'preferred'),
  (e_ids[10], 'recurring', 3, 'preferred'),
  (e_ids[10], 'recurring', 4, 'preferred'),
  (e_ids[10], 'recurring', 5, 'unavailable'),
  (e_ids[10], 'recurring', 6, 'unavailable');

-- ── Time Off (sample upcoming leave) ─────────────────────────────
insert into time_off (employee_id, start_date, end_date, type, status, notes) values
  (e_ids[2], current_date + 7,  current_date + 14, 'vacation', 'approved', 'Annual leave'),
  (e_ids[8], current_date + 3,  current_date + 5,  'personal', 'approved', 'Personal days'),
  (e_ids[16], current_date + 10, current_date + 10, 'sick',    'approved', 'Medical appointment');

end $$;
