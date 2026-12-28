-- ProjectMaster P6 cloud schema. Run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.projects (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null, code text, start_date date, finish_date date,
 status text not null default 'Active', created_at timestamptz not null default now()
);
create table if not exists public.project_members (
 project_id uuid not null references public.projects(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null default 'Editor' check(role in ('Owner','Editor','Viewer')),
 created_at timestamptz not null default now(), primary key(project_id,user_id)
);
create table if not exists public.activities (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.projects(id) on delete cascade,
 wbs text not null default '1.0', activity_code text, name text not null,
 start_date date, finish_date date, duration numeric not null default 1,
 percent_complete numeric not null default 0 check(percent_complete between 0 and 100),
 predecessor text not null default '', activity_type text not null default 'Task',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists activities_project_idx on public.activities(project_id);
create index if not exists project_members_user_idx on public.project_members(user_id);
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.activities enable row level security;

-- Security-definer helpers avoid recursive RLS policy evaluation.
create or replace function public.is_project_owner(pid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.projects where id=pid and owner_id=auth.uid()); $$;
create or replace function public.can_access_project(pid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select public.is_project_owner(pid) or exists(select 1 from public.project_members where project_id=pid and user_id=auth.uid()); $$;
create or replace function public.can_edit_project(pid uuid)
returns boolean language sql stable security definer set search_path=public
as $$ select public.is_project_owner(pid) or exists(select 1 from public.project_members where project_id=pid and user_id=auth.uid() and role in ('Owner','Editor')); $$;

drop policy if exists "Project owners and members can view projects" on public.projects;
drop policy if exists "Authenticated users can create projects" on public.projects;
drop policy if exists "Owners can update projects" on public.projects;
drop policy if exists "Owners can delete projects" on public.projects;
create policy "Project owners and members can view projects" on public.projects for select to authenticated using(public.can_access_project(id));
create policy "Authenticated users can create projects" on public.projects for insert to authenticated with check(owner_id=auth.uid());
create policy "Owners can update projects" on public.projects for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy "Owners can delete projects" on public.projects for delete to authenticated using(owner_id=auth.uid());

drop policy if exists "Members can view membership" on public.project_members;
drop policy if exists "Owners manage project membership" on public.project_members;
create policy "Members can view membership" on public.project_members for select to authenticated using(user_id=auth.uid() or public.is_project_owner(project_id));
create policy "Owners manage project membership" on public.project_members for all to authenticated using(public.is_project_owner(project_id)) with check(public.is_project_owner(project_id));

drop policy if exists "Project members view activities" on public.activities;
drop policy if exists "Project editors create activities" on public.activities;
drop policy if exists "Project editors update activities" on public.activities;
drop policy if exists "Project editors delete activities" on public.activities;
create policy "Project members view activities" on public.activities for select to authenticated using(public.can_access_project(project_id));
create policy "Project editors create activities" on public.activities for insert to authenticated with check(public.can_edit_project(project_id));
create policy "Project editors update activities" on public.activities for update to authenticated using(public.can_edit_project(project_id)) with check(public.can_edit_project(project_id));
create policy "Project editors delete activities" on public.activities for delete to authenticated using(public.can_edit_project(project_id));
