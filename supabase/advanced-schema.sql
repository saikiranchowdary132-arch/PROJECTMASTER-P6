-- ProjectMaster P6 advanced scheduling, resources, costs and baseline migration.
-- Run after supabase/schema.sql in the Supabase SQL Editor.
begin;

alter table public.activities
  add column if not exists calendar_id uuid,
  add column if not exists constraint_type text not null default 'ASAP',
  add column if not exists constraint_date date,
  add column if not exists actual_start date,
  add column if not exists actual_finish date,
  add column if not exists remaining_duration numeric,
  add column if not exists activity_status text not null default 'Not Started';

create table if not exists public.project_calendars (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 name text not null,
 workweek jsonb not null default '[1,2,3,4,5]'::jsonb,
 holidays date[] not null default '{}',
 hours_per_day numeric not null default 8 check(hours_per_day>0),
 is_default boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.activities add constraint activities_calendar_fk
 foreign key(calendar_id) references public.project_calendars(id) on delete set null;

create table if not exists public.activity_relationships (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 predecessor_id uuid not null references public.activities(id) on delete cascade,
 successor_id uuid not null references public.activities(id) on delete cascade,
 relationship_type text not null default 'FS' check(relationship_type in ('FS','SS','FF','SF')),
 lag_days numeric not null default 0,
 created_at timestamptz not null default now(),
 unique(predecessor_id,successor_id),
 check(predecessor_id<>successor_id)
);

create table if not exists public.resources (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 resource_code text not null,
 name text not null,
 resource_type text not null default 'Labour' check(resource_type in ('Labour','Equipment','Material')),
 unit text not null default 'hour',
 price_per_unit numeric not null default 0 check(price_per_unit>=0),
 max_units_per_day numeric not null default 1 check(max_units_per_day>=0),
 created_at timestamptz not null default now(),
 unique(project_id,resource_code)
);
create table if not exists public.resource_assignments (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 activity_id uuid not null references public.activities(id) on delete cascade,
 resource_id uuid not null references public.resources(id) on delete cascade,
 budgeted_units numeric not null default 0 check(budgeted_units>=0),
 actual_units numeric not null default 0 check(actual_units>=0),
 remaining_units numeric not null default 0 check(remaining_units>=0),
 created_at timestamptz not null default now(),
 unique(activity_id,resource_id)
);

create table if not exists public.project_baselines (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 name text not null,
 is_primary boolean not null default false,
 snapshot jsonb not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.activity_costs (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 activity_id uuid not null references public.activities(id) on delete cascade,
 cost_name text not null,
 cost_type text not null default 'Expense' check(cost_type in ('Labour','Non-labour','Material','Expense')),
 budgeted_cost numeric not null default 0,
 actual_cost numeric not null default 0,
 remaining_cost numeric not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.project_audit_log (
 id bigint generated always as identity primary key,
 project_id uuid not null references public.projects(id) on delete cascade,
 actor_id uuid references auth.users(id),
 entity_type text not null,
 entity_id text not null,
 action text not null,
 before_data jsonb,
 after_data jsonb,
 created_at timestamptz not null default now()
);

create index if not exists relationships_project_idx on public.activity_relationships(project_id);
create index if not exists resources_project_idx on public.resources(project_id);
create index if not exists assignments_project_idx on public.resource_assignments(project_id);
create index if not exists baselines_project_idx on public.project_baselines(project_id);
create index if not exists costs_project_idx on public.activity_costs(project_id);
create index if not exists audit_project_created_idx on public.project_audit_log(project_id,created_at desc);

do $$
declare t text;
begin
 foreach t in array array['project_calendars','activity_relationships','resources','resource_assignments','project_baselines','activity_costs','project_audit_log'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('drop policy if exists %I on public.%I',t||'_read',t);
  execute format('drop policy if exists %I on public.%I',t||'_write',t);
  execute format('create policy %I on public.%I for select to authenticated using (public.can_access_project(project_id))',t||'_read',t);
  execute format('create policy %I on public.%I for all to authenticated using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id))',t||'_write',t);
 end loop;
end $$;
commit;
