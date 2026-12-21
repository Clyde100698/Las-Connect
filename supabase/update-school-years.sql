-- LAS CONNECT: school years. Prepare the next year early, open it when classes start, and look back at old years.
-- Also: administrators no longer teach. They run the school; only teachers make lessons and score answers.
-- ONLY for a project where the older schema.sql was already run and update-database.sql too. New projects need only schema.sql.
-- SQL Editor > paste all > Run, once. If anything fails, nothing is changed. Your data is kept.
begin;

-- One year is current. The next one is prepared as upcoming, then opened. Old years are closed but can still be read.
create table public.school_years(
  name text primary key check (name ~ '^\d{4}-\d{4}$' and right(name, 4)::int = left(name, 4)::int + 1),
  status text not null default 'upcoming' check (status in ('upcoming','current','closed'))
);
create unique index school_years_one_current on public.school_years(status) where status = 'current';
insert into public.school_years(name, status)
select y.name, case when y.name = c.name then 'current' when y.name < c.name then 'closed' else 'upcoming' end
from (select school_year as name from public.sections union select school_year from public.terms union select '2026-2027') y,
  (select coalesce(max(school_year), '2026-2027') as name from public.sections where active) c;

alter table public.sections drop constraint sections_school_year_check,
  add constraint sections_school_year_fkey foreign key (school_year) references public.school_years(name) on delete cascade;
alter table public.terms drop constraint terms_school_year_check,
  add constraint terms_school_year_fkey foreign key (school_year) references public.school_years(name) on delete cascade;
alter table public.school_years enable row level security;
revoke all on public.school_years from anon, authenticated;
grant select on public.school_years to authenticated;
create policy school_years_select on public.school_years for select using ((select my_role()) is not null);

-- Only sections of the current year are active: their codes work and their learners see lessons.
create function public.set_section_active() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.active := exists (select 1 from school_years where name = new.school_year and status = 'current');
  return new;
end $$;
create trigger sections_active before insert on public.sections for each row execute function public.set_section_active();

drop function public.my_classes();
drop function public.start_school_year(text);

create or replace function public.join_section(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
declare v_section sections;
begin
  if my_role() is distinct from 'learner' then raise exception 'Only learners can join a section'; end if;
  select * into v_section from sections where join_code = clean_code(p_code) and active;
  if not found and exists (select 1 from sections s join school_years y on y.name = s.school_year and y.status = 'upcoming' where s.join_code = clean_code(p_code)) then
    raise exception 'This class code is for next school year. It works once the school opens that year.';
  end if;
  if v_section.id is null then raise exception 'This class code is not right. Check it with your teacher.'; end if;
  update profiles set section_id = v_section.id where id = auth.uid();
  insert into audit_log(actor,action,target_type,target_id,meta)
  values (auth.uid(),'section_joined','section',v_section.id,jsonb_build_object('title','Grade '||v_section.grade||' '||v_section.name));
  return v_section.id;
end $$;

create or replace function public.audit_profiles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- A learner joining a section is logged by join_section(); a year change is logged once by open_school_year().
  if (new.role, new.active, new.full_name) is distinct from (old.role, old.active, old.full_name)
     or (new.section_id is distinct from old.section_id and new.section_id is not null and auth.uid() is distinct from new.id) then
    insert into audit_log(actor,action,target_type,target_id,meta) values (auth.uid(),'user_changed','profile',new.id,
      jsonb_build_object('role',new.role,'active',new.active,'old_role',old.role,'old_active',old.active));
  end if;
  return null;
end $$;

create or replace function public.my_classes(p_year text default null)
returns table(id uuid, section_id uuid, section_name text, grade int, subject_id uuid, subject_name text, short text, color text, learners int, waiting int)
language sql stable security definer set search_path = public as $$
  select c.id, sec.id, sec.name, sec.grade, s.id, s.name, s.short, s.color,
    case when y.status = 'closed' then (select count(distinct x.learner_id)::int from submissions x where x.section_id = sec.id and x.subject_id = s.id)
      else (select count(*)::int from profiles p where p.section_id = sec.id and p.role = 'learner' and p.active) end,
    (select count(*)::int from submissions x where x.section_id = sec.id and x.subject_id = s.id and x.status = 'submitted')
  from classes c join sections sec on sec.id = c.section_id join subjects s on s.id = c.subject_id join school_years y on y.name = sec.school_year
  where c.teacher_id = auth.uid() and my_role() = 'teacher'
    and case when p_year is null then y.status = 'current' and s.active else y.name = p_year end
  order by sec.grade, sec.name, s.name
$$;

create or replace function public.add_subject_to_sections(p_subject uuid) returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  insert into classes(section_id, subject_id)
  select sec.id, s.id from sections sec join subjects s on s.id = p_subject and sec.grade = any(s.grades)
  join school_years y on y.name = sec.school_year where y.status <> 'closed'
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.add_school_year(p_year text, p_copy boolean) returns int language plpgsql security definer set search_path = public as $$
declare v_current text; v_old sections; v_new uuid; n int := 0;
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  if p_year is null or p_year !~ '^\d{4}-\d{4}$' or right(p_year, 4)::int <> left(p_year, 4)::int + 1 then
    raise exception 'Write the school year like 2027-2028.';
  end if;
  select name into v_current from school_years where status = 'current';
  if exists (select 1 from school_years where name = p_year) then raise exception 'This school year is already added.'; end if;
  if p_year <= v_current then raise exception 'Choose a school year after %.', v_current; end if;
  insert into school_years(name) values (p_year);
  if p_copy then
    for v_old in select * from sections where school_year = v_current loop
      insert into sections(name, grade, school_year, adviser_id) values (v_old.name, v_old.grade, p_year, (select id from profiles where id = v_old.adviser_id and role = 'teacher')) returning id into v_new;
      delete from classes where section_id = v_new;
      insert into classes(section_id, subject_id, teacher_id)
      select v_new, c.subject_id, c.teacher_id from classes c join subjects s on s.id = c.subject_id and s.active where c.section_id = v_old.id;
      n := n + 1;
    end loop;
  end if;
  insert into audit_log(actor,action,meta) values (auth.uid(),'year_added',jsonb_build_object('title',p_year));
  return n;
end $$;

create or replace function public.open_school_year(p_year text) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  perform 1 from school_years where name = p_year and status = 'upcoming' for update;
  if not found then raise exception 'Only an upcoming school year can be opened.'; end if;
  update school_years set status = 'closed' where status = 'current';
  update school_years set status = 'current' where name = p_year;
  -- A year that was skipped can no longer be opened.
  update school_years set status = 'closed' where status = 'upcoming' and name < p_year;
  update sections set active = (school_year = p_year) where active is distinct from (school_year = p_year);
  update profiles set section_id = null where role = 'learner' and section_id in (select id from sections where not active);
  update las set due_date = null where due_date < coalesce(
    (select starts_on from terms where school_year = p_year and term = 1), make_date(left(p_year, 4)::int, 6, 1));
  insert into audit_log(actor,action,meta) values (auth.uid(),'year_started',jsonb_build_object('title',p_year));
end $$;

create or replace function public.delete_school_year(p_year text) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  delete from school_years where name = p_year and status = 'upcoming';
  if not found then raise exception 'Only an upcoming school year can be deleted.'; end if;
  insert into audit_log(actor,action,meta) values (auth.uid(),'year_deleted',jsonb_build_object('title',p_year));
end $$;

create or replace function public.set_terms(p_year text, p_dates date[]) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  if not exists (select 1 from school_years where name = p_year) then raise exception 'Add this school year first.'; end if;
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

create or replace function public.can_review(p_section uuid, p_subject uuid, p_las uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case my_role()
    when 'teacher' then
      exists (select 1 from classes where section_id = p_section and subject_id = p_subject and teacher_id = auth.uid())
      or (exists (select 1 from las where id = p_las and author_id = auth.uid())
          and not exists (select 1 from classes where section_id = p_section and subject_id = p_subject and teacher_id is not null))
    else false end
$$;

drop policy las_insert on public.las;
create policy las_insert on public.las for insert
  with check ((select my_role()) = 'teacher' and author_id = (select auth.uid()) and status in ('draft','pending'));
drop policy las_author_update on public.las;
create policy las_author_update on public.las for update
  using ((select my_role()) = 'teacher' and author_id = (select auth.uid()) and status in ('draft','pending','returned'))
  with check (author_id = (select auth.uid()) and status in ('draft','pending'));
drop policy las_author_delete on public.las;
create policy las_author_delete on public.las for delete
  using ((select my_role()) = 'teacher' and author_id = (select auth.uid()) and status in ('draft','pending','returned'));
drop policy las_files_insert on storage.objects;
create policy las_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'las' and public.my_role() = 'teacher' and (storage.foldername(name))[1] = auth.uid()::text);

-- Take administrators out of classes, advisories and subjects of this year and later.
update public.classes set teacher_id = null where teacher_id in (select id from public.profiles where role <> 'teacher')
  and section_id in (select s.id from public.sections s join public.school_years y on y.name = s.school_year where y.status <> 'closed');
update public.sections set adviser_id = null where adviser_id in (select id from public.profiles where role <> 'teacher')
  and school_year in (select name from public.school_years where status <> 'closed');
update public.subjects set head_id = null where head_id in (select id from public.profiles where role <> 'teacher');

-- ===== Only teachers teach. Classes, advisers and subject heads must be teachers, never administrators. =====
create function public.require_teacher() returns trigger language plpgsql security definer set search_path = public as $$
declare v uuid := (to_jsonb(new)->>tg_argv[0])::uuid;
begin
  if v is not null and not exists (select 1 from profiles where id = v and role = 'teacher') then
    raise exception 'Choose someone with the Teacher role.';
  end if;
  return new;
end $$;
create trigger classes_teacher before insert or update of teacher_id on public.classes for each row execute function public.require_teacher('teacher_id');
create trigger sections_adviser before insert or update of adviser_id on public.sections for each row execute function public.require_teacher('adviser_id');
create trigger subjects_head before insert or update of head_id on public.subjects for each row execute function public.require_teacher('head_id');

-- Someone who stops being a teacher leaves their classes, advisory and subjects. Closed years keep their record.
create function public.leave_teaching() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'teacher' and new.role <> 'teacher' then
    update classes set teacher_id = null where teacher_id = new.id and section_id in
      (select s.id from sections s join school_years y on y.name = s.school_year where y.status <> 'closed');
    update sections set adviser_id = null where adviser_id = new.id and school_year in (select name from school_years where status <> 'closed');
    update subjects set head_id = null where head_id = new.id;
  end if;
  return null;
end $$;
create trigger profiles_leave_teaching after update of role on public.profiles for each row execute function public.leave_teaching();

revoke execute on function public.set_section_active(), public.require_teacher(), public.leave_teaching(), public.my_classes(text), public.add_school_year(text,boolean), public.open_school_year(text), public.delete_school_year(text) from public, anon;
grant execute on function public.my_classes(text), public.add_school_year(text,boolean), public.open_school_year(text), public.delete_school_year(text) to authenticated;

notify pgrst, 'reload schema';
commit;
