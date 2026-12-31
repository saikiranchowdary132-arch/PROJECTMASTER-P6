-- ProjectMaster P6 2.0.0 full-build migration.
-- Run schema.sql first, then advanced-schema.sql, then this file.
begin;

alter table public.projects
  add column if not exists description text not null default '',
  add column if not exists planned_budget numeric not null default 0,
  add column if not exists currency_code text not null default 'INR',
  add column if not exists data_date date,
  add column if not exists updated_at timestamptz not null default now();

alter table public.activities
  add column if not exists activity_type text not null default 'Task',
  add column if not exists calendar_id uuid,
  add column if not exists relationship_type text not null default 'FS',
  add column if not exists constraint_type text not null default 'ASAP',
  add column if not exists constraint_date date,
  add column if not exists actual_start date,
  add column if not exists actual_finish date,
  add column if not exists remaining_duration numeric,
  add column if not exists activity_status text not null default 'Not Started',
  add column if not exists budgeted_cost numeric not null default 0,
  add column if not exists actual_cost numeric not null default 0;

create index if not exists activities_project_wbs_code_idx
  on public.activities(project_id,wbs,activity_code);
create index if not exists relationships_project_idx
  on public.activity_relationships(project_id);
create index if not exists resources_project_idx
  on public.resources(project_id);
create index if not exists assignments_project_idx
  on public.resource_assignments(project_id);
create index if not exists baselines_project_idx
  on public.project_baselines(project_id);
create index if not exists costs_project_idx
  on public.activity_costs(project_id);
create index if not exists audit_project_created_idx
  on public.project_audit_log(project_id,created_at desc);

-- Keep timestamps current for editable master records.
create or replace function public.pm_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at=now(); return new; end $$;
drop trigger if exists pm_projects_touch on public.projects;
create trigger pm_projects_touch before update on public.projects
for each row execute function public.pm_touch_updated_at();
drop trigger if exists pm_activities_touch on public.activities;
create trigger pm_activities_touch before update on public.activities
for each row execute function public.pm_touch_updated_at();

-- RLS is mandatory for all project-scoped data.
do $$
declare t text;
begin
 foreach t in array array[
   'project_calendars','activity_relationships','resources',
   'resource_assignments','project_baselines','activity_costs','project_audit_log'
 ] loop
   execute format('alter table public.%I enable row level security',t);
   execute format('drop policy if exists %I on public.%I',t||'_read',t);
   execute format('drop policy if exists %I on public.%I',t||'_write',t);
   execute format('create policy %I on public.%I for select to authenticated using (public.can_access_project(project_id))',t||'_read',t);
   execute format('create policy %I on public.%I for all to authenticated using (public.can_edit_project(project_id)) with check (public.can_edit_project(project_id))',t||'_write',t);
 end loop;
end $$;

-- Prevent users from creating a relationship between activities in different projects.
create or replace function public.pm_validate_relationship_project()
returns trigger language plpgsql security definer set search_path=public as $$
declare p1 uuid; p2 uuid;
begin
 select project_id into p1 from public.activities where id=new.predecessor_id;
 select project_id into p2 from public.activities where id=new.successor_id;
 if p1 is null or p2 is null or p1<>p2 or p1<>new.project_id then
   raise exception 'Both relationship activities must belong to the selected project.';
 end if;
 return new;
end $$;
drop trigger if exists pm_relationship_project_check on public.activity_relationships;
create trigger pm_relationship_project_check before insert or update on public.activity_relationships
for each row execute function public.pm_validate_relationship_project();

commit;
