-- LAS CONNECT: change four quarters to three terms, and split names into first and last name.
-- ONLY for a project where the older, four-quarter schema.sql was already run. New projects need only schema.sql.
-- SQL Editor > paste all > Run, once. If anything fails, nothing is changed.
begin;

alter table public.las rename column quarter to term;
alter table public.las drop constraint las_quarter_check;
alter table public.las add constraint las_term_check check (term between 1 and 3);

create or replace function public.las_before_update() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Reviewers decide; they never rewrite someone else's lesson.
  if auth.uid() is not null and auth.uid() <> old.author_id and
     (new.title, new.kind, new.subject_id, new.grade, new.term, new.week, new.competency, new.objectives,
      new.body_md, new.file_path, new.version, new.author_id)
     is distinct from
     (old.title, old.kind, old.subject_id, old.grade, old.term, old.week, old.competency, old.objectives,
      old.body_md, old.file_path, old.version, old.author_id) then
    raise exception 'Only the author can change the content of a LAS';
  end if;
  new.updated_at := now();
  if new.status = 'published' and old.status is distinct from 'published' then new.published_at := now(); end if;
  return new;
end $$;

-- The three terms of a school year. The administrator edits them in School > School year.
create table public.terms(
  school_year text not null check (school_year ~ '^\d{4}-\d{4}$'),
  term int not null check (term between 1 and 3),
  starts_on date not null,
  ends_on date not null,
  primary key (school_year, term),
  check (ends_on > starts_on)
);
alter table public.terms enable row level security;
revoke all on public.terms from anon, authenticated;
grant select on public.terms to authenticated;
create policy terms_select on public.terms for select using ((select my_role()) is not null);

-- Six dates: start and end of Term 1, 2 and 3. All are saved together or not at all.
create function public.set_terms(p_year text, p_dates date[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  if p_year is null or p_year !~ '^\d{4}-\d{4}$' then raise exception 'Write the school year like 2027-2028.'; end if;
  if cardinality(p_dates) is distinct from 6 or array_position(p_dates, null) is not null then raise exception 'Fill in all six dates.'; end if;
  for i in 1..5 loop
    if p_dates[i] >= p_dates[i + 1] then raise exception 'Each date must come after the one before it.'; end if;
  end loop;
  if extract(year from p_dates[1]) < left(p_year, 4)::int or extract(year from p_dates[6]) > right(p_year, 4)::int then
    raise exception 'These dates are outside school year %.', p_year;
  end if;
  insert into terms(school_year, term, starts_on, ends_on)
  select p_year, n, p_dates[n * 2 - 1], p_dates[n * 2] from generate_series(1, 3) n
  on conflict (school_year, term) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on;
  insert into audit_log(actor,action,meta) values (auth.uid(),'terms_changed',jsonb_build_object('title',p_year));
end $$;
revoke execute on function public.set_terms(text,date[]) from public, anon;
grant execute on function public.set_terms(text,date[]) to authenticated;

-- ===== First and last names. Accounts made before this: the last word becomes the last name. Correct them in Users. =====
alter table public.profiles
  add column first_name text not null default '' check (char_length(first_name) <= 50),
  add column last_name text not null default '' check (char_length(last_name) <= 50);
update public.profiles set
  first_name = left(case when btrim(full_name) ~ '\s' then regexp_replace(btrim(full_name), '\s+\S+$', '') else btrim(full_name) end, 50),
  last_name = left(case when btrim(full_name) ~ '\s' then substring(btrim(full_name) from '\S+$') else '' end, 50);
alter table public.profiles drop column full_name;
alter table public.profiles
  add column full_name text not null generated always as (btrim(first_name || ' ' || last_name)) stored,
  add column list_name text not null generated always as (case when first_name = '' or last_name = '' then first_name || last_name else last_name || ', ' || first_name end) stored;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_code text := clean_code(new.raw_user_meta_data->>'code');
  v_staff text;
  v_section uuid;
begin
  select id into v_section from sections where join_code = v_code and active;
  if v_section is null then
    select clean_code(value) into v_staff from app_settings where key = 'staff_code';
    -- No staff code set yet, or a blank one, must not let anyone in.
    if coalesce(v_staff, '') = '' or v_code <> v_staff then raise exception 'Invalid code'; end if;
  end if;
  insert into profiles(id, first_name, last_name, email, section_id)
  values (new.id, left(btrim(coalesce(new.raw_user_meta_data->>'first_name','')),50), left(btrim(coalesce(new.raw_user_meta_data->>'last_name','')),50), new.email, v_section);
  return new;
end $$;

create or replace function public.audit_profiles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- A learner joining a section is logged by join_section(); a year change is logged once by start_school_year().
  if (new.role, new.active, new.full_name) is distinct from (old.role, old.active, old.full_name)
     or (new.section_id is distinct from old.section_id and new.section_id is not null and auth.uid() is distinct from new.id) then
    insert into audit_log(actor,action,target_type,target_id,meta) values (auth.uid(),'user_changed','profile',new.id,
      jsonb_build_object('role',new.role,'active',new.active,'old_role',old.role,'old_active',old.active));
  end if;
  return null;
end $$;

-- ===== Term dates for 2026-2027, as reported for DepEd Order No. 009, s. 2026. Check them in School > School year. =====
insert into public.terms(school_year, term, starts_on, ends_on) values
  ('2026-2027', 1, '2026-06-08', '2026-09-15'),
  ('2026-2027', 2, '2026-09-16', '2026-12-18'),
  ('2026-2027', 3, '2027-01-04', '2027-04-08');

notify pgrst, 'reload schema';
commit;
