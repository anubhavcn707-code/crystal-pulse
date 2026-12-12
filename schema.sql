-- Crystal Pulse Supabase Schema & Seed Data
-- Run this script in the Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  employee_id text not null,
  month text not null,
  output_quality integer not null,
  attendance integer not null,
  teamwork integer not null,
  comment text not null,
  created_at timestamptz not null default now(),

  constraint reviews_output_quality_check check (output_quality between 1 and 5),
  constraint reviews_attendance_check check (attendance between 1 and 5),
  constraint reviews_teamwork_check check (teamwork between 1 and 5),
  constraint reviews_month_format_check check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  constraint reviews_comment_length_check check (char_length(trim(comment)) between 20 and 1000),
  constraint reviews_employee_month_unique unique (employee_id, month)
);

create index if not exists reviews_employee_month_idx
  on public.reviews (employee_id, month desc);

create index if not exists reviews_month_idx
  on public.reviews (month desc);

-- Enable Row Level Security
alter table public.reviews enable row level security;

-- Prototype RLS Policy:
-- Crystal Pulse uses a hardcoded demo login dropdown without Supabase Auth JWTs.
-- For this prototype, allow the anon role to read, insert, and update reviews.
-- In production with Supabase Auth, restrict SELECT to auth.uid()::text = employee_id
-- or manager role claims, and restrict INSERT/UPDATE to authenticated managers.
drop policy if exists "Prototype allow anon read reviews" on public.reviews;
create policy "Prototype allow anon read reviews"
  on public.reviews
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Prototype allow anon insert reviews" on public.reviews;
create policy "Prototype allow anon insert reviews"
  on public.reviews
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Prototype allow anon update reviews" on public.reviews;
create policy "Prototype allow anon update reviews"
  on public.reviews
  for update
  to anon, authenticated
  using (true)
  with check (true);

-- Seed data: 6 employees across 3 months (including a declining employee,
-- an improving employee, and a review with mismatched scores/comment for AI demos).
insert into public.reviews (
  employee_id,
  month,
  output_quality,
  attendance,
  teamwork,
  comment,
  created_at
)
values
  -- emp-01: Maya Lin (steadily improving high performer)
  ('emp-01', '2026-10', 4, 4, 4, 'Delivered the Q4 API migration cleanly and supported new onboarding peers.', '2026-10-29T15:10:00Z'),
  ('emp-01', '2026-11', 4, 5, 4, 'Maintained perfect attendance during release week and improved test coverage.', '2026-11-28T16:20:00Z'),
  ('emp-01', '2026-12', 5, 5, 5, 'Led the dashboard latency optimization and mentored two teammates smoothly.', '2026-12-10T11:05:00Z'),

  -- emp-02: Liam Patel (steady reliable contributor)
  ('emp-02', '2026-10', 4, 4, 4, 'Completed all sprint commitments on schedule with clear documentation.', '2026-10-30T10:15:00Z'),
  ('emp-02', '2026-11', 4, 4, 5, 'Proactively paired with QA to resolve three long-standing integration issues.', '2026-11-29T14:30:00Z'),
  ('emp-02', '2026-12', 4, 5, 4, 'Reliable daily standup presence and thorough code reviews throughout December.', '2026-12-11T09:40:00Z'),

  -- emp-03: Noah Brooks (declining performance -> triggers <= 2.5 improvement actions)
  ('emp-03', '2026-10', 5, 4, 5, 'Strong architectural input and collaborative attitude across cross-team syncs.', '2026-10-28T13:00:00Z'),
  ('emp-03', '2026-11', 3, 4, 3, 'Output slowed mid-month with two rework cycles needed on reporting tickets.', '2026-11-27T17:10:00Z'),
  ('emp-03', '2026-12', 2, 2, 2, 'Missed multiple morning check-ins and delivered incomplete specs without early notice.', '2026-12-11T16:45:00Z'),

  -- emp-04: Elena Rostova (mismatched scores vs comment in 2026-12 -> demos AI feedback check)
  ('emp-04', '2026-10', 4, 4, 4, 'Solid sprint velocity and dependable handoffs with the product design team.', '2026-10-30T12:00:00Z'),
  ('emp-04', '2026-11', 3, 4, 3, 'Handled routine tickets well, though ticket updates were occasionally delayed.', '2026-11-28T15:50:00Z'),
  ('emp-04', '2026-12', 5, 5, 5, 'Missed several deadlines this month and struggled to communicate blockers with the team.', '2026-12-09T14:15:00Z'),

  -- emp-05: Marcus Vance (most improved employee across the 3 months)
  ('emp-05', '2026-10', 2, 3, 2, 'Needed frequent guidance on task scoping and struggled to ask for help early.', '2026-10-29T11:30:00Z'),
  ('emp-05', '2026-11', 3, 4, 3, 'Showed much better focus on priorities and communicated blockers ahead of time.', '2026-11-29T11:45:00Z'),
  ('emp-05', '2026-12', 5, 4, 5, 'Major turnaround this month: shipped billing alerts ahead of schedule and unblocked peers.', '2026-12-10T15:25:00Z'),

  -- emp-06: Priya Nair (reviewed in Oct & Nov, not yet reviewed in Dec)
  ('emp-06', '2026-10', 4, 5, 4, 'Consistent quality in client portal updates and punctual across all team rituals.', '2026-10-31T09:20:00Z'),
  ('emp-06', '2026-11', 4, 5, 5, 'Stepped up to coordinate the security audit checklist with zero regressions.', '2026-11-30T10:10:00Z')
on conflict (employee_id, month) do update set
  output_quality = excluded.output_quality,
  attendance = excluded.attendance,
  teamwork = excluded.teamwork,
  comment = excluded.comment;
