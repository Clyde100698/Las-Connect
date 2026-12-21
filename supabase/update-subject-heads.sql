-- LAS CONNECT: subject heads publish their own LAS when they submit it. The administrator no longer approves or
-- returns LAS, but can still take down (archive) a published one. A subject without a head waits for one.
-- ONLY for a project where update-teacher-subjects.sql was already run. New projects need only schema.sql.
-- SQL Editor > paste all > Run. It is safe to run again. Your data is kept.
begin;

drop trigger if exists las_head_publish on public.las;
-- A subject head's own LAS is published when they submit it. Nobody else approves it; the administrator does not teach.
create or replace function public.las_head_publish() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending')
     and auth.uid() = new.author_id and exists (select 1 from subjects where id = new.subject_id and head_id = new.author_id) then
    new.status := 'published';
    new.comment := null;
    new.reviewed_by := new.author_id;
    new.reviewed_at := now();
    new.published_at := now();
  end if;
  return new;
end $$;
create trigger las_head_publish before insert or update of status on public.las for each row execute function public.las_head_publish();

drop policy if exists las_insert on public.las;
drop policy if exists las_author_update on public.las;
drop policy if exists las_admin_update on public.las;
create policy las_insert on public.las for insert
  with check ((select my_role()) = 'teacher' and author_id = (select auth.uid())
    and (status in ('draft','pending') or (status = 'published' and subject_id = any((select my_headed())::uuid[]))));
create policy las_author_update on public.las for update
  using ((select my_role()) = 'teacher' and author_id = (select auth.uid()) and status in ('draft','pending','returned'))
  with check (author_id = (select auth.uid())
    and (status in ('draft','pending') or (status = 'published' and subject_id = any((select my_headed())::uuid[]))));
-- The administrator does not approve or return LAS, but can take down a published one.
create policy las_admin_update on public.las for update using ((select my_role()) = 'admin' and status = 'published')
  with check ((select my_role()) = 'admin' and status = 'archived');

create or replace function public.school_report() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'las', (select coalesce(jsonb_object_agg(status, n), '{}') from (select status, count(*) n from las group by 1) q),
    'users', (select coalesce(jsonb_object_agg(role, n), '{}') from (select role, count(*) n from profiles where active group by 1) q),
    'submissions', (select jsonb_build_object('total', count(*), 'reviewed', count(*) filter (where status = 'reviewed'),
      'late', count(*) filter (where is_late)) from submissions),
    'no_section', (select count(*) from profiles where role = 'learner' and active and section_id is null),
    'no_teacher', (select count(*) from classes c join sections s on s.id = c.section_id where s.active and c.teacher_id is null),
    'sections', (select coalesce(jsonb_agg(q order by q.grade, q.name), '[]') from (
      select sec.id, sec.name, sec.grade,
        (select count(*) from profiles p where p.section_id = sec.id and p.role = 'learner' and p.active) learners,
        (select count(*) from las l join classes c on c.subject_id = l.subject_id and c.section_id = sec.id
          where l.status = 'published' and l.grade = sec.grade) sheets,
        (select count(*) from submissions x join las l on l.id = x.las_id join profiles p on p.id = x.learner_id
          where x.section_id = sec.id and l.status = 'published' and p.active and p.section_id = sec.id) sent,
        (select count(*) from submissions x where x.section_id = sec.id and x.status = 'submitted') waiting
      from sections sec where sec.active) q),
    'subjects', (select coalesce(jsonb_agg(q order by q.name), '[]') from (
      select s.id, s.name, s.color, s.head_id,
        (select count(*) from las l where l.subject_id = s.id and l.status = 'published') published,
        (select count(*) from las l where l.subject_id = s.id and l.status = 'pending') pending
      from subjects s where s.active) q));
end $$;

-- A head's own LAS that was already waiting is published now, as if they had just submitted it.
update public.las l set status = 'published', comment = null, reviewed_by = l.author_id, reviewed_at = now()
where l.status = 'pending' and exists (select 1 from public.subjects s where s.id = l.subject_id and s.head_id = l.author_id);

revoke execute on function public.las_head_publish() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
