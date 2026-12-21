-- LAS CONNECT database, whole-school edition. Run once in a NEW Supabase project: SQL Editor > paste > Run.

-- ===== Helpers =====
create function public.is_allowed_video_url(u text) returns boolean language sql immutable as $$
  select u is not null and char_length(u) <= 500 and u !~ '\s'
    and u ~* '^https://([a-z0-9-]+\.)*(youtube\.com|youtu\.be|drive\.google\.com|docs\.google\.com|facebook\.com|fb\.watch|tiktok\.com|vimeo\.com|dropbox\.com|onedrive\.live\.com|1drv\.ms)(/|$)'
$$;

-- Class codes: 8 characters, no look-alikes (0/O, 1/I/L), from a strong random source.
create function public.new_join_code() returns text language sql volatile as $$
  with r as (select uuid_send(gen_random_uuid()) as b)
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', get_byte(b, i) % 31 + 1, 1), '' order by i)
  from r, unnest(array[0,1,2,3,4,5,10,11]) as i
$$;
create function public.clean_code(p text) returns text language sql immutable as $$
  select regexp_replace(upper(coalesce(p, '')), '[^A-Z0-9]', '', 'g')
$$;

-- ===== Tables =====
create table public.app_settings(key text primary key, value text not null);

create table public.profiles(
  id uuid primary key references auth.users on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 50),
  last_name text not null default '' check (char_length(last_name) <= 50),
  -- "Juan Dela Cruz" for reading, "Dela Cruz, Juan" for lists.
  full_name text not null generated always as (btrim(first_name || ' ' || last_name)) stored,
  list_name text not null generated always as (case when first_name = '' or last_name = '' then first_name || last_name else last_name || ', ' || first_name end) stored,
  email text,
  role text not null default 'learner' check (role in ('learner','teacher','admin')),
  -- A teacher account made by the administrator starts with a temporary password.
  must_change_password boolean not null default false,
  section_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- One year is current. The next one is prepared as upcoming, then opened. Old years are closed but can still be read.
create table public.school_years(
  name text primary key check (name ~ '^\d{4}-\d{4}$' and right(name, 4)::int = left(name, 4)::int + 1),
  status text not null default 'upcoming' check (status in ('upcoming','current','closed'))
);
create unique index school_years_one_current on public.school_years(status) where status = 'current';

create table public.subjects(
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 2 and 80),
  short text not null check (char_length(short) between 1 and 14),
  color text not null default 'forest',
  grades int[] not null check (grades <@ array[7,8,9,10,11,12] and cardinality(grades) > 0),
  head_id uuid references public.profiles(id) on delete set null,
  active boolean not null default true
);

create table public.sections(
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  grade int not null check (grade between 7 and 12),
  school_year text not null references public.school_years(name) on delete cascade,
  adviser_id uuid references public.profiles(id) on delete set null,
  join_code text not null unique default public.new_join_code(),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_year, grade, name)
);
alter table public.profiles add constraint profiles_section_id_fkey foreign key (section_id) references public.sections(id) on delete set null;
create index profiles_section_idx on public.profiles(section_id);

-- The three terms of a school year. The administrator edits them in School > School year.
create table public.terms(
  school_year text not null references public.school_years(name) on delete cascade,
  term int not null check (term between 1 and 3),
  starts_on date not null,
  ends_on date not null,
  primary key (school_year, term),
  check (ends_on > starts_on)
);

-- A class is one subject taught to one section. Learners see a LAS only for subjects their section takes.
create table public.classes(
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid references public.profiles(id) on delete set null,
  unique (section_id, subject_id)
);
create index classes_teacher_idx on public.classes(teacher_id);

create table public.las(
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('pdf','typed')),
  title text not null check (char_length(title) between 3 and 150),
  subject_id uuid not null references public.subjects(id),
  grade int not null check (grade between 7 and 12),
  term int not null check (term between 1 and 3),
  week int check (week between 1 and 20),
  competency text not null default '',
  objectives text not null default '',
  body_md text,
  file_path text,
  version int not null default 1,
  due_date date,
  author_id uuid not null references public.profiles(id),
  status text not null default 'draft' check (status in ('draft','pending','published','returned','archived')),
  comment text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (kind = 'typed' or file_path is not null)
);
create index las_filter_idx on public.las(status, grade, subject_id, term);
create index las_author_idx on public.las(author_id);
create index las_file_idx on public.las(file_path);

-- section, subject and grade are copied at submission time, so records stay true after a learner moves up.
create table public.submissions(
  id uuid primary key default gen_random_uuid(),
  las_id uuid not null references public.las(id) on delete cascade,
  learner_id uuid not null references public.profiles(id),
  section_id uuid not null references public.sections(id),
  subject_id uuid not null references public.subjects(id),
  grade int not null,
  client_submission_id uuid not null unique,
  answer_text text not null default '' check (char_length(answer_text) <= 5000),
  video_url text check (video_url is null or public.is_allowed_video_url(video_url)),
  status text not null default 'submitted' check (status in ('submitted','reviewed')),
  is_late boolean not null default false,
  score numeric(5,2) check (score is null or score between 0 and 100),
  feedback text,
  client_created_at timestamptz,
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  unique (las_id, learner_id),
  check (answer_text <> '' or video_url is not null)
);
create index submissions_class_idx on public.submissions(section_id, subject_id, status, submitted_at desc);
create index submissions_learner_idx on public.submissions(learner_id, submitted_at desc);
create index submissions_recent_idx on public.submissions(submitted_at desc);

-- Used for a moment while the administrator creates a teacher account. Nobody can read it; only the functions below use it.
create table public.teacher_invites(
  email text primary key check (email = lower(btrim(email)) and email ~ '^\S+@\S+\.\S+$' and char_length(email) <= 254),
  first_name text not null check (btrim(first_name) <> '' and char_length(first_name) <= 50),
  last_name text not null check (btrim(last_name) <> '' and char_length(last_name) <= 50),
  code text not null unique default public.new_join_code(),
  created_at timestamptz not null default now()
);

create table public.audit_log(
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  target_type text,
  target_id uuid,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_action_idx on public.audit_log(action, id desc);

-- ===== Who am I (inactive users get nothing, so every policy denies them) =====
create function public.my_role() returns text language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active
$$;
create function public.my_section() returns uuid language sql stable security definer set search_path = public as $$
  select p.section_id from profiles p join sections s on s.id = p.section_id
  where p.id = auth.uid() and p.active and p.role = 'learner' and s.active
$$;
create function public.my_grade() returns int language sql stable security definer set search_path = public as $$
  select grade from sections where id = my_section()
$$;
create function public.my_subjects() returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(c.subject_id), '{}') from classes c join subjects s on s.id = c.subject_id
  where c.section_id = my_section() and s.active
$$;
-- Subjects this teacher heads. A head approves LAS in the subject, but never their own.
create function public.my_headed() returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from subjects where head_id = auth.uid() and my_role() = 'teacher'
$$;
-- Only teachers score work: the class teacher does. If the class has no teacher yet, the author of the LAS does.
create function public.can_review(p_section uuid, p_subject uuid, p_las uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case my_role()
    when 'teacher' then
      exists (select 1 from classes where section_id = p_section and subject_id = p_subject and teacher_id = auth.uid())
      or (exists (select 1 from las where id = p_las and author_id = auth.uid())
          and not exists (select 1 from classes where section_id = p_section and subject_id = p_subject and teacher_id is not null))
    else false end
$$;

-- ===== New account: a learner, or a teacher when the administrator added them. A class code joins that section, the staff code joins none. =====
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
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
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- The administrator creates a teacher account. This returns a one-time code; the administrator's browser then signs the
-- teacher up with it and a temporary password. Adding the same email again replaces the old code.
create function public.add_teacher(p_email text, p_first text, p_last text) returns text language plpgsql security definer set search_path = public as $$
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
create function public.password_changed() returns void language sql security definer set search_path = public as $$
  update profiles set must_change_password = false where id = auth.uid() and must_change_password;
$$;

create function public.join_section(p_code text) returns uuid language plpgsql security definer set search_path = public as $$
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

-- Only sections of the current year are active: their codes work and their learners see lessons.
create function public.set_section_active() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.active := exists (select 1 from school_years where name = new.school_year and status = 'current');
  return new;
end $$;
create trigger sections_active before insert on public.sections for each row execute function public.set_section_active();

-- ===== A new section takes every active subject of its grade. Remove the ones it does not take. =====
create function public.fill_section_classes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into classes(section_id, subject_id)
  select new.id, s.id from subjects s where s.active and new.grade = any(s.grades)
  on conflict do nothing;
  return null;
end $$;
create trigger sections_fill after insert on public.sections for each row execute function public.fill_section_classes();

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

-- ===== LAS guards =====
create function public.las_before_update() returns trigger language plpgsql security definer set search_path = public as $$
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
create trigger las_touch before update on public.las for each row execute function public.las_before_update();

-- A subject head's own LAS is published when they submit it. Nobody else approves it; the administrator does not teach.
create function public.las_head_publish() returns trigger language plpgsql security definer set search_path = public as $$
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

-- A teacher makes LAS only for a subject and grade they teach, this school year or the next.
create function public.las_check_teaches() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if my_role() = 'teacher' and (tg_op = 'INSERT' or (new.subject_id, new.grade) is distinct from (old.subject_id, old.grade))
     and not exists (select 1 from classes c join sections s on s.id = c.section_id join school_years y on y.name = s.school_year
       where c.teacher_id = auth.uid() and c.subject_id = new.subject_id and s.grade = new.grade and y.status <> 'closed') then
    raise exception 'You can only make a LAS for a subject and grade you teach.';
  end if;
  return new;
end $$;
create trigger las_teaches before insert or update of subject_id, grade on public.las for each row execute function public.las_check_teaches();

-- ===== Audit triggers =====

create function public.audit_las() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into audit_log(actor,action,target_type,target_id,meta) values (auth.uid(),'las_created','las',new.id,jsonb_build_object('title',new.title,'status',new.status));
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    insert into audit_log(actor,action,target_type,target_id,meta) values (auth.uid(),'las_'||new.status,'las',new.id,jsonb_build_object('title',new.title,'from',old.status,'comment',new.comment));
  elsif tg_op = 'DELETE' then
    insert into audit_log(actor,action,target_type,target_id,meta) values (auth.uid(),'las_deleted','las',old.id,jsonb_build_object('title',old.title));
  end if;
  return null;
end $$;
create trigger las_audit after insert or update or delete on public.las for each row execute function public.audit_las();

create function public.audit_profiles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- A learner joining a section is logged by join_section(); a year change is logged once by open_school_year().
  if (new.role, new.active, new.full_name) is distinct from (old.role, old.active, old.full_name)
     or (new.section_id is distinct from old.section_id and new.section_id is not null and auth.uid() is distinct from new.id) then
    insert into audit_log(actor,action,target_type,target_id,meta) values (auth.uid(),'user_changed','profile',new.id,
      jsonb_build_object('role',new.role,'active',new.active,'old_role',old.role,'old_active',old.active));
  end if;
  return null;
end $$;
create trigger profiles_audit after update on public.profiles for each row execute function public.audit_profiles();

-- ===== Learner submits work (idempotent; this is the ONLY way to write submissions) =====
create function public.submit_work(p_client_id uuid, p_las_id uuid, p_answer text, p_video text, p_created_at timestamptz default null)
returns public.submissions language plpgsql security definer set search_path = public as $$
declare v_las las; v_sub submissions; v_late boolean; v_at timestamptz;
begin
  if my_role() is distinct from 'learner' then raise exception 'Only learners can submit work'; end if;
  select * into v_sub from submissions where client_submission_id = p_client_id and learner_id = auth.uid();
  if found then return v_sub; end if;
  select * into v_las from las where id = p_las_id and status = 'published' and grade = my_grade() and subject_id = any(my_subjects());
  if not found then raise exception 'This resource is not available to you'; end if;
  p_answer := btrim(coalesce(p_answer,''));
  p_video := nullif(btrim(coalesce(p_video,'')),'');
  if p_answer = '' and p_video is null then raise exception 'Add an answer or a video link'; end if;
  if char_length(p_answer) > 5000 then raise exception 'Answer is too long (max 5000 characters)'; end if;
  if p_video is not null and not is_allowed_video_url(p_video) then
    raise exception 'Video link must be a https link from YouTube, Google Drive, Facebook, TikTok, Vimeo, Dropbox or OneDrive';
  end if;
  v_at := least(coalesce(p_created_at, now()), now());
  v_late := v_las.due_date is not null and v_at >= ((v_las.due_date + 1)::timestamp at time zone 'Asia/Manila');
  select * into v_sub from submissions where las_id = p_las_id and learner_id = auth.uid();
  if found then
    if v_sub.status = 'reviewed' then raise exception 'This work was already reviewed and cannot be changed'; end if;
    update submissions set client_submission_id = p_client_id, answer_text = p_answer, video_url = p_video, is_late = v_late,
      section_id = my_section(), submitted_at = now(), client_created_at = p_created_at where id = v_sub.id returning * into v_sub;
  else
    insert into submissions(las_id, learner_id, section_id, subject_id, grade, client_submission_id, answer_text, video_url, is_late, client_created_at)
    values (p_las_id, auth.uid(), my_section(), v_las.subject_id, v_las.grade, p_client_id, p_answer, p_video, v_late, p_created_at)
    returning * into v_sub;
  end if;
  insert into audit_log(actor,action,target_type,target_id,meta)
  values (auth.uid(),'submission_received','submission',v_sub.id,jsonb_build_object('las_id',p_las_id,'title',v_las.title));
  return v_sub;
end $$;

create function public.grade_submission(p_id uuid, p_score numeric, p_feedback text)
returns public.submissions language plpgsql security definer set search_path = public as $$
declare v submissions;
begin
  select * into v from submissions where id = p_id and can_review(section_id, subject_id, las_id);
  if not found then raise exception 'Not allowed'; end if;
  if p_score is not null and (p_score < 0 or p_score > 100) then raise exception 'Score must be from 0 to 100'; end if;
  update submissions set score = p_score, feedback = nullif(btrim(coalesce(p_feedback,'')),''), status = 'reviewed',
    reviewed_by = auth.uid(), reviewed_at = now() where id = p_id returning * into v;
  insert into audit_log(actor,action,target_type,target_id,meta)
  select auth.uid(),'submission_reviewed','submission',p_id,jsonb_build_object('title',title) from las where id = v.las_id;
  return v;
end $$;

create function public.reopen_submission(p_id uuid)
returns public.submissions language plpgsql security definer set search_path = public as $$
declare v submissions;
begin
  select * into v from submissions where id = p_id and can_review(section_id, subject_id, las_id);
  if not found then raise exception 'Not allowed'; end if;
  update submissions set status = 'submitted', reviewed_by = null, reviewed_at = null where id = p_id returning * into v;
  insert into audit_log(actor,action,target_type,target_id,meta)
  select auth.uid(),'submission_reopened','submission',p_id,jsonb_build_object('title',title) from las where id = v.las_id;
  return v;
end $$;

-- ===== Names and counts the screens need, without opening up other people's profiles =====
create function public.las_names(p_ids uuid[])
returns table(las_id uuid, title text, author_name text, reviewer_name text)
language sql stable security definer set search_path = public as $$
  select l.id, l.title, a.full_name, r.full_name
  from las l join profiles a on a.id = l.author_id left join profiles r on r.id = l.reviewed_by
  where l.id = any(p_ids) and my_role() is not null and (
    l.author_id = auth.uid() or my_role() = 'admin' or l.subject_id = any(my_headed())
    or (l.status = 'published' and (my_role() = 'teacher' or (l.grade = my_grade() and l.subject_id = any(my_subjects()))))
    or exists (select 1 from submissions s where s.las_id = l.id and s.learner_id = auth.uid())
  )
$$;

create function public.my_learning()
returns table(subject_id uuid, name text, short text, color text, teacher_name text, published int, submitted int)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.short, s.color, t.full_name,
    (select count(*)::int from las l where l.status = 'published' and l.grade = my_grade() and l.subject_id = s.id),
    (select count(*)::int from submissions x join las l on l.id = x.las_id
      where x.learner_id = auth.uid() and l.status = 'published' and l.grade = my_grade() and l.subject_id = s.id)
  from classes c join subjects s on s.id = c.subject_id left join profiles t on t.id = c.teacher_id
  where c.section_id = my_section() and s.active order by s.name
$$;

-- Published LAS the learner has not sent yet, the most urgent first.
create function public.my_todo(p_limit int default 20) returns setof public.las
language sql stable security definer set search_path = public as $$
  select l.* from las l
  where l.status = 'published' and l.grade = my_grade() and l.subject_id = any(my_subjects())
    and not exists (select 1 from submissions s where s.las_id = l.id and s.learner_id = auth.uid())
  order by (l.due_date is null), l.due_date, l.published_at desc, l.id limit least(p_limit, 50)
$$;

-- Without a year: the current one. A closed year counts the learners who sent work, because they have moved on.
create function public.my_classes(p_year text default null)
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

create function public.school_report() returns jsonb language plpgsql stable security definer set search_path = public as $$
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

-- ===== School setup (administrator) =====
create function public.renew_join_code(p_section uuid) returns text language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  update sections set join_code = new_join_code() where id = p_section returning join_code into v;
  return v;
end $$;

create function public.add_subject_to_sections(p_subject uuid) returns int language plpgsql security definer set search_path = public as $$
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

-- Prepare a later year without touching the current one. It can start as a copy: same sections and teachers, new class codes.
create function public.add_school_year(p_year text, p_copy boolean) returns int language plpgsql security definer set search_path = public as $$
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

-- Close the current year and make this one current. Learners join their new section with its code.
-- Past work and scores are kept. Due dates from before the new year are cleared.
create function public.open_school_year(p_year text) returns void language plpgsql security definer set search_path = public as $$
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

create function public.delete_school_year(p_year text) returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'admin' then raise exception 'Not allowed'; end if;
  delete from school_years where name = p_year and status = 'upcoming';
  if not found then raise exception 'Only an upcoming school year can be deleted.'; end if;
  insert into audit_log(actor,action,meta) values (auth.uid(),'year_deleted',jsonb_build_object('title',p_year));
end $$;

-- Six dates: start and end of Term 1, 2 and 3. All are saved together or not at all.
create function public.set_terms(p_year text, p_dates date[]) returns void language plpgsql security definer set search_path = public as $$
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

-- ===== Privileges. Row level security below decides which rows. =====
revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.las, public.sections, public.subjects, public.classes to authenticated;
grant select on public.submissions, public.audit_log, public.terms, public.school_years to authenticated;
grant execute on function public.my_role(), public.my_section(), public.my_grade(), public.my_subjects(), public.my_headed(),
  public.can_review(uuid,uuid,uuid), public.new_join_code(), public.join_section(text),
  public.submit_work(uuid,uuid,text,text,timestamptz), public.grade_submission(uuid,numeric,text), public.reopen_submission(uuid),
  public.las_names(uuid[]), public.my_learning(), public.my_todo(int), public.my_classes(text), public.school_report(),
  public.renew_join_code(uuid), public.add_subject_to_sections(uuid), public.add_school_year(text,boolean),
  public.open_school_year(text), public.delete_school_year(text),
  public.set_terms(text,date[]), public.add_teacher(text,text,text), public.password_changed() to authenticated;

revoke execute on function public.las_check_teaches(), public.las_head_publish() from authenticated;

-- ===== Row level security. "(select f())" runs once per query, not once per row. =====
alter table public.profiles enable row level security;
alter table public.subjects enable row level security;
alter table public.sections enable row level security;
alter table public.classes enable row level security;
alter table public.las enable row level security;
alter table public.submissions enable row level security;
alter table public.audit_log enable row level security;
alter table public.terms enable row level security;
alter table public.school_years enable row level security;
alter table public.app_settings enable row level security;
alter table public.teacher_invites enable row level security;

create policy subjects_select on public.subjects for select using ((select my_role()) is not null);
create policy subjects_admin on public.subjects for all using ((select my_role()) = 'admin') with check ((select my_role()) = 'admin');
create policy sections_select on public.sections for select using ((select my_role()) in ('teacher','admin') or id = (select my_section()));
create policy sections_admin on public.sections for all using ((select my_role()) = 'admin') with check ((select my_role()) = 'admin');
create policy school_years_select on public.school_years for select using ((select my_role()) is not null);
create policy terms_select on public.terms for select using ((select my_role()) is not null);
create policy classes_select on public.classes for select using ((select my_role()) in ('teacher','admin') or section_id = (select my_section()));
create policy classes_admin on public.classes for all using ((select my_role()) = 'admin') with check ((select my_role()) = 'admin');

create policy profiles_select on public.profiles for select using (
  id = (select auth.uid()) or (select my_role()) = 'admin'
  or ((select my_role()) = 'teacher' and role = 'learner' and (
    section_id in (select c.section_id from public.classes c where c.teacher_id = (select auth.uid()))
    or section_id in (select s.id from public.sections s where s.adviser_id = (select auth.uid()))
    or exists (select 1 from public.submissions x where x.learner_id = profiles.id)
  ))
);
create policy profiles_admin_update on public.profiles for update using ((select my_role()) = 'admin') with check ((select my_role()) = 'admin');

create policy las_select on public.las for select using (
  (select my_role()) is not null and (
    author_id = (select auth.uid()) or (select my_role()) = 'admin'
    or subject_id = any((select my_headed())::uuid[])
    or (status = 'published' and ((select my_role()) = 'teacher'
      or (grade = (select my_grade()) and subject_id = any((select my_subjects())::uuid[]))))
  )
);
create policy las_insert on public.las for insert
  with check ((select my_role()) = 'teacher' and author_id = (select auth.uid())
    and (status in ('draft','pending') or (status = 'published' and subject_id = any((select my_headed())::uuid[]))));
create policy las_author_update on public.las for update
  using ((select my_role()) = 'teacher' and author_id = (select auth.uid()) and status in ('draft','pending','returned'))
  with check (author_id = (select auth.uid())
    and (status in ('draft','pending') or (status = 'published' and subject_id = any((select my_headed())::uuid[]))));
create policy las_head_update on public.las for update
  using (subject_id = any((select my_headed())::uuid[]) and author_id <> (select auth.uid()) and status in ('pending','published'))
  with check (subject_id = any((select my_headed())::uuid[]) and author_id <> (select auth.uid()) and status in ('published','returned','archived'));
-- The administrator does not approve or return LAS, but can take down a published one.
create policy las_admin_update on public.las for update using ((select my_role()) = 'admin' and status = 'published')
  with check ((select my_role()) = 'admin' and status = 'archived');
create policy las_author_delete on public.las for delete
  using ((select my_role()) = 'teacher' and author_id = (select auth.uid()) and status in ('draft','pending','returned'));
create policy las_admin_delete on public.las for delete using ((select my_role()) = 'admin');

-- Same rule as can_review(), written out so the database can use its indexes on large lists.
create policy submissions_select on public.submissions for select using (
  learner_id = (select auth.uid()) or (select my_role()) = 'admin'
  or ((select my_role()) = 'teacher' and (
    exists (select 1 from public.classes c where c.section_id = submissions.section_id and c.subject_id = submissions.subject_id and c.teacher_id = (select auth.uid()))
    or (exists (select 1 from public.las l where l.id = submissions.las_id and l.author_id = (select auth.uid()))
      and not exists (select 1 from public.classes c where c.section_id = submissions.section_id and c.subject_id = submissions.subject_id and c.teacher_id is not null))
  ))
);
create policy audit_select on public.audit_log for select using ((select my_role()) = 'admin');

-- ===== Storage: private bucket, PDF only, 10 MB =====
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('las', 'las', false, 10485760, array['application/pdf']) on conflict (id) do nothing;
create policy las_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'las' and public.my_role() = 'teacher' and (storage.foldername(name))[1] = auth.uid()::text);
create policy las_files_select on storage.objects for select to authenticated
  using (bucket_id = 'las' and (exists (select 1 from public.las l where l.file_path = storage.objects.name)
    or (public.my_role() in ('teacher','admin') and (storage.foldername(name))[1] = auth.uid()::text)));
create policy las_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'las' and ((storage.foldername(name))[1] = auth.uid()::text or public.my_role() = 'admin'));

-- ===== Starting subjects. Check them against your curriculum; edit any time in School > Subjects. =====
insert into public.subjects(name, short, color, grades) values
  ('Filipino', 'Filipino', 'crimson', '{7,8,9,10}'),
  ('English', 'English', 'ocean', '{7,8,9,10}'),
  ('Mathematics', 'Math', 'indigo', '{7,8,9,10}'),
  ('Science', 'Science', 'teal', '{7,8,9,10}'),
  ('Araling Panlipunan', 'AP', 'rust', '{7,8,9,10}'),
  ('Values Education', 'Values', 'plum', '{7,8,9,10}'),
  ('MAPEH', 'MAPEH', 'rose', '{7,8,9,10}'),
  ('Technology and Livelihood Education', 'TLE', 'olive', '{7,8,9,10}'),
  ('Effective Communication', 'EffCom', 'ocean', '{11}'),
  ('General Mathematics', 'GenMath', 'indigo', '{11}'),
  ('General Science', 'GenSci', 'teal', '{11}'),
  ('Life and Career Skills', 'Life Skills', 'violet', '{11}'),
  ('Pag-aaral ng Kasaysayan at Lipunang Pilipino', 'Kasaysayan', 'rust', '{11}');

-- ===== The first school year =====
insert into public.school_years(name, status) values ('2026-2027', 'current');

-- ===== Term dates for 2026-2027, as reported for DepEd Order No. 009, s. 2026. Check them in School > School year. =====
insert into public.terms(school_year, term, starts_on, ends_on) values
  ('2026-2027', 1, '2026-06-08', '2026-09-15'),
  ('2026-2027', 2, '2026-09-16', '2026-12-18'),
  ('2026-2027', 3, '2027-01-04', '2027-04-08');

-- ===== After running =====
-- 1) Set the staff code. The first administrator signs up with it (the administrator then adds teachers in Users):
-- insert into app_settings(key,value) values ('staff_code','CHANGE-THIS-CODE');
-- 2) Sign up in the app with the staff code, then make yourself the first administrator:
-- update profiles set role='admin' where email='you@example.com';
