-- LAS CONNECT: teachers make LAS only for the subjects and grades they teach,
-- and the database records who approved or returned each LAS.
-- ONLY for a project where update-add-teachers.sql was already run. New projects need only schema.sql.
-- SQL Editor > paste all > Run. It is safe to run again. Your data is kept.
begin;

drop trigger if exists las_teaches on public.las;
-- A teacher makes LAS only for a subject and grade they teach, this school year or the next.
create or replace function public.las_check_teaches() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if my_role() = 'teacher' and (tg_op = 'INSERT' or (new.subject_id, new.grade) is distinct from (old.subject_id, old.grade))
     and not exists (select 1 from classes c join sections s on s.id = c.section_id join school_years y on y.name = s.school_year
       where c.teacher_id = auth.uid() and c.subject_id = new.subject_id and s.grade = new.grade and y.status <> 'closed') then
    raise exception 'You can only make a LAS for a subject and grade you teach.';
  end if;
  return new;
end $$;
create trigger las_teaches before insert or update of subject_id, grade on public.las for each row execute function public.las_check_teaches();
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
  -- The person who approves or returns is recorded by the database, not by the app.
  if auth.uid() is not null and new.status in ('published','returned') and new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  end if;
  return new;
end $$;
revoke execute on function public.las_check_teaches() from public, anon, authenticated;

commit;
