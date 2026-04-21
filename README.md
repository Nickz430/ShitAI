# ShiftPilot — Intelligent Staff Scheduling SaaS

A production-quality SaaS prototype for automated, constraint-based staff scheduling.
Built for hospitals, clinics, and multi-team organizations.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  Next.js 15 (App Router)                                    │
│  ├── Marketing: /, /pricing                                 │
│  ├── Auth: /login, /signup                                  │
│  ├── Dashboard: /dashboard, /staff, /roles, /rules, ...    │
│  └── API Routes: /api/schedule, /api/stripe, /api/ai, ...  │
└───────────────────────────┬─────────────────────────────────┘
                            │
          ┌─────────────────┼─────────────────┐
          │                 │                 │
    ┌─────▼─────┐    ┌──────▼──────┐   ┌─────▼──────┐
    │ Supabase  │    │  Python     │   │  Stripe    │
    │ (Postgres │    │  FastAPI    │   │  Billing   │
    │  + Auth)  │    │  OR-Tools   │   └────────────┘
    └───────────┘    └─────────────┘
```

**Key design decision:** The scheduling engine is deterministic (CP-SAT solver), NOT an LLM.
AI (Claude) is used only as an assistant layer for rule parsing and explanations.

## Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS, shadcn/ui |
| Calendar | FullCalendar React |
| Database & Auth | Supabase (PostgreSQL + RLS) |
| Scheduling Engine | Python + Google OR-Tools CP-SAT |
| AI Assistant | Anthropic Claude (claude-sonnet-4-6) |
| Billing | Stripe subscriptions |
| Email | Resend |
| Deployment | Vercel (web) + Railway/Render (Python service) |

## Quick Start

### Prerequisites
- Node.js 18+
- Python 3.11+
- Supabase account
- Stripe account (test keys)
- Anthropic API key (optional — AI features degrade gracefully)

### 1. Install dependencies

```bash
cd "Prototipo 1"
npm install
```

### 2. Environment variables

```bash
cp .env.example .env.local
# Fill in your Supabase, Stripe, Anthropic, and Resend keys
```

### 3. Database setup

In your Supabase project:
1. Go to SQL Editor
2. Run `supabase/migrations/001_initial_schema.sql`
3. Run `supabase/seed.sql` (adds demo organization "Sunrise Medical Center")

### 4. Run Next.js

```bash
npm run dev
# Open http://localhost:3000
```

### 5. Run Python scheduler service

```bash
cd python-service
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
# Scheduler service: http://localhost:8000
```

### 6. Configure environment

Make sure your `.env.local` has:
```
SCHEDULER_SERVICE_URL=http://localhost:8000
SCHEDULER_SERVICE_SECRET=dev-secret  # must match in Python service
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

## Demo Accounts

After running seed.sql, create a demo user in Supabase Auth with:
- **Email:** `demo@shiftpilot.app`
- **Password:** `ShiftPilot2024!`

Then run this SQL to link them to the demo org:
```sql
INSERT INTO organization_members (org_id, user_id, role)
SELECT o.id, u.id, 'org_admin'
FROM organizations o, auth.users u
WHERE o.slug = 'sunrise-medical'
  AND u.email = 'demo@shiftpilot.app';
```

## Stripe Setup

1. Create two products in Stripe Dashboard:
   - **Starter** — $49/month recurring
   - **Pro** — $129/month recurring

2. Copy price IDs to `.env.local`:
   ```
   STRIPE_STARTER_PRICE_ID=price_xxx
   STRIPE_PRO_PRICE_ID=price_xxx
   ```

3. Set up webhook endpoint in Stripe Dashboard:
   - URL: `https://your-domain.com/api/stripe/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`

4. For local development:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook
   ```

## Project Structure

```
Prototipo 1/
├── app/
│   ├── (dashboard)/          # Protected routes
│   │   ├── dashboard/        # Main dashboard
│   │   ├── onboarding/       # 9-step setup wizard
│   │   ├── staff/            # Employee management
│   │   ├── roles/            # Role categories
│   │   ├── rules/            # Rules engine (global/role/person)
│   │   ├── shifts/           # Shift templates
│   │   ├── availability/     # Time off & availability
│   │   ├── generator/        # Schedule generation UI
│   │   ├── calendar/         # FullCalendar review
│   │   ├── billing/          # Stripe billing
│   │   └── settings/         # Account & org settings
│   ├── api/
│   │   ├── schedule/         # generate, status, callback, publish, export
│   │   ├── stripe/           # checkout, portal, webhook
│   │   ├── ai/               # parse-rules (Claude integration)
│   │   ├── rules/            # CRUD for rules engine
│   │   ├── shifts/           # CRUD for shift templates
│   │   ├── roles/            # CRUD for role categories
│   │   ├── time-off/         # Time off CRUD
│   │   └── onboarding/       # Onboarding wizard submit
│   ├── login/                # Auth pages
│   ├── signup/
│   ├── pricing/
│   └── page.tsx              # Marketing landing
├── components/
│   ├── ui/                   # shadcn/ui base components
│   ├── dashboard/            # Shell, navigation
│   ├── calendar/             # FullCalendar wrapper
│   ├── billing/              # Billing UI
│   ├── rules/                # Rules engine UI
│   ├── schedule/             # Generator, shift templates
│   └── staff/                # Staff & availability
├── lib/
│   ├── supabase/             # Browser + server clients
│   ├── stripe.ts             # Stripe + pricing plans
│   ├── email.ts              # Resend email helpers
│   └── utils.ts              # Shared utilities
├── types/index.ts            # All TypeScript types
├── hooks/use-toast.ts        # Toast system
├── middleware.ts             # Auth route protection
├── supabase/
│   ├── migrations/001_initial_schema.sql
│   └── seed.sql              # Sunrise Medical demo data
└── python-service/
    ├── main.py               # FastAPI app
    ├── solver.py             # OR-Tools CP-SAT engine
    ├── models.py             # Pydantic models
    ├── requirements.txt
    └── Dockerfile
```

## Scheduling Engine

The CP-SAT solver in `python-service/solver.py` implements:

**Hard constraints (always satisfied):**
- Coverage minimums per role per shift
- Max one shift per employee per day
- Minimum rest hours between shifts (default 11h — night→morning blocked)
- Max consecutive working days
- Per-employee hard rules (no nights, weekdays only, max hours/week)
- Category rules (resident max night shifts)
- Time-off and approved leave blocks

**Soft constraints (optimized with penalties):**
- Fair distribution of total shifts (minimize max-min imbalance)
- Max shifts/month (penalizes over-assignment)
- Weekend preference (penalizes weekend work for `weekend_off` employees)
- Night shift balance (minimize imbalance in night shift distribution)

**Solver configuration:**
- Time limit: configurable (30–300s)
- 4 parallel workers
- Returns `OPTIMAL`, `FEASIBLE`, `INFEASIBLE`, or `UNKNOWN`
- On infeasibility: returns specific conflicting constraints + suggestions

## Database Schema

Key tables:
- `organizations` — multi-tenant base
- `organization_members` — user ↔ org with role
- `subscriptions` — Stripe subscription state
- `departments` — org structure
- `role_categories` — Nurse, Physician, etc.
- `employees` — staff with qualifications and FTE
- `global_rules` / `category_rules` / `employee_rules` — 3-tier rules engine
- `shift_templates` + `staffing_requirements` — shift definitions
- `availability` + `time_off` — unavailability
- `schedule_runs` — generation history
- `schedule_assignments` — generated assignments
- `audit_logs` — change tracking

Row-level security (RLS) is enabled on all tables. Tenant isolation is enforced at the database level.

## Subscription Gating

| Plan | Generations | Employees | AI Assistant |
|------|-------------|-----------|-------------|
| Trial | 1 | 25 | No |
| Starter ($49/mo) | 10/mo | 50 | No |
| Pro ($129/mo) | Unlimited | 200 | Yes |
| Enterprise | Unlimited | Unlimited | Yes |

The generation quota is checked in `/api/schedule/generate` before calling the Python service.

## Development Notes

- `npm run typecheck` — TypeScript check without building
- The Python service can be tested directly at `http://localhost:8000/docs` (FastAPI auto-docs)
- Use `POST /generate/sync` on the Python service for synchronous testing
- All AI features degrade gracefully when `ANTHROPIC_API_KEY` is not set

## Deployment

**Vercel (web app):**
```bash
vercel --prod
# Set all env vars in Vercel dashboard
```

**Python service (Railway):**
```bash
# Push to GitHub, connect Railway
# Set SCHEDULER_SERVICE_SECRET in Railway env vars
# Railway auto-detects Dockerfile
```
