-- LAS CONNECT: the administrator creates teacher accounts with a temporary password (Users > Add teacher).
-- The teacher chooses their own password at the first sign-in.
-- ONLY for a project where update-school-years.sql was already run. New projects need only schema.sql.
-- SQL Editor > paste all > Run. It is safe to run again, also over the earlier version of this file. If anything fails, nothing is changed. Your data is kept.
begin;

alter table public.profiles add column if not exists must_change_password boolean not null default false;

-- Used for a moment while the administrator creates a teacher account. Nobody can read it; only the functions below use it.
create table if not exists public.teacher_invites(
  email text primary key check (email = lower(btrim(email)) and email ~ '^\S+@\S+\.\S+$' and char_length(email) <= 254),
  first_name text not null check (btrim(first_name) <> '' and char_length(first_name) <= 50),
  last_name text not null check (btrim(last_name) <> '' and char_length(last_name) <= 50),
  code text not null unique default public.new_join_code(),
  created_at timestamptz not null default now()
);
alter table public.teacher_invites enable row level security;
revoke all on public.teacher_invites from anon, authenticated;
-- The earlier version let administrators read and delete codes. Nobody needs to now.
drop policy if exists teacher_invites_select on public.teacher_invites;
drop policy if exists teacher_invites_delete on public.teacher_invites;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_code text := clean_code(new.raw_user_meta_data->>'code');
  v_staff text;
  v_section uuid;
  v_teacher boolean;
begin
  v_teacher := exists (select 1 from teacher_invites where email = lower(new.email) and code = v_code);
  if not v_teacher then
    select id into v_section from sections where join_code = v_code and active;
    if v_section is null then
      select clean_code(value) into v_staff from app_settings where key = 'staff_code';
      -- No staff code set yet, or a blank one, must not let anyone in.
      if coalesce(v_staff, '') = '' or v_code <> v_staff then raise exception 'Invalid code'; end if;
    end if;
  end if;
  insert into profiles(id, first_name, last_name, email, section_id, role, must_change_password)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data->>'first_name','')),50), left(btrim(coalesce(new.raw_user_meta_data->>'last_name','')),50), new.email, v_section,
    case when v_teacher then 'teacher' else 'learner' end, v_teacher);
  if v_teacher then
    delete from teacher_invites where email = lower(new.email);
    insert into audit_log(actor,action,target_type,target_id,meta) values (new.id,'teacher_joined','profile',new.id,jsonb_build_object('title',new.email));
  end if;
  return new;
end $$;

-- The administrator creates a teacher account. This returns a one-time code; the administrator's browser then signs the
-- teacher up with it and a temporary password. Adding the same email again replaces the old code.
create or replace function public.add_teacher(p_email text, p_first text, p_last text) returns text language plpgsql security definer set search_path = public as $$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_code text;
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  if v_email !~ '^\S+@\S+\.\S+$' then raise exception 'Enter the teacher''s email address.'; end if;
  if btrim(coalesce(p_first, '')) = '' or btrim(coalesce(p_last, '')) = '' then raise exception 'Enter the teacher''s name.'; end if;
  if exists (select 1 from profiles where lower(email) = v_email) then
    raise exception 'This email already has an account. Find it in the list below and change its role to Teacher.';
  end if;
  delete from teacher_invites where email = v_email or created_at < now() - interval '1 day';
  insert into teacher_invites(email, first_name, last_name) values (v_email, btrim(p_first), btrim(p_last)) returning code into v_code;
  insert into audit_log(actor,action,meta) values (auth.uid(),'teacher_added',jsonb_build_object('title',v_email));
  return v_code;
end $$;

-- Called after the teacher chose their own password.
create or replace function public.password_changed() returns void language sql security definer set search_path = public as $$
  update profiles set must_change_password = false where id = auth.uid() and must_change_password;
$$;
revoke execute on function public.add_teacher(text,text,text), public.password_changed() from public, anon;
grant execute on function public.add_teacher(text,text,text), public.password_changed() to authenticated;

notify pgrst, 'reload schema';
commit;
