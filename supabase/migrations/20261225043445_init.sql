-- Check in Class: schema, business rules, RLS.
-- Rules that protect attendance data live here, not only in the frontend.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- New functions are callable by everyone unless this is revoked first.
alter default privileges in schema private revoke execute on functions from public;

create type public.member_role as enum ('teacher', 'assistant');
create type public.attendance_status as enum ('present', 'absent', 'leave');

-- ---------------------------------------------------------------- tables

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  nickname text check (char_length(nickname) <= 40),
  avatar_key text check (avatar_key ~ '^[a-z]{1,20}$'),
  photo_path text,
  created_at timestamptz not null default now(),
  check (photo_path is null or split_part(photo_path, '/', 1) = 'staff'
    and split_part(photo_path, '/', 2) = user_id::text)
);

create table public.classrooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid default auth.uid() references public.profiles (user_id) on delete set null,
  default_layout_id uuid,
  created_at timestamptz not null default now()
);

create table public.classroom_members (
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (classroom_id, user_id)
);
create index on public.classroom_members (user_id);

create table public.classroom_invites (
  code text primary key default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  role public.member_role not null,
  created_by uuid default auth.uid() references public.profiles (user_id) on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references public.profiles (user_id) on delete set null,
  used_at timestamptz
);
create index on public.classroom_invites (classroom_id);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  nickname text check (char_length(nickname) <= 40),
  avatar_key text check (avatar_key ~ '^[a-z]{1,20}$'),
  photo_path text,
  photo_consent_at timestamptz,
  uses_wheelchair boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  -- a child's photo needs recorded guardian consent, and stays in its own classroom's folder
  constraint photo_needs_consent check (photo_path is null or photo_consent_at is not null),
  check (photo_path is null or split_part(photo_path, '/', 1) = 'students'
    and split_part(photo_path, '/', 2) = classroom_id::text)
);
create index on public.students (classroom_id);

create table public.layouts (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (classroom_id, id)
);
alter table public.classrooms add constraint default_layout_in_same_classroom
  foreign key (id, default_layout_id) references public.layouts (classroom_id, id);

-- Every save is a new, immutable version. A session points at the version it
-- used, so editing a layout never changes where someone sat in the past.
create table public.layout_versions (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.layouts (id) on delete cascade,
  version int not null,
  plan jsonb not null,
  created_by uuid default auth.uid() references public.profiles (user_id) on delete set null,
  created_at timestamptz not null default now(),
  unique (layout_id, version)
);

create table public.periods (
  id uuid primary key default gen_random_uuid(),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  weekday smallint not null check (weekday between 1 and 7), -- ISO: 1 = Monday
  start_time time not null,
  end_time time not null,
  alert_after_min int not null default 10 check (alert_after_min >= 0),
  layout_id uuid, -- null = the classroom's default layout
  teacher_id uuid references public.profiles (user_id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (start_time < end_time),
  check (alert_after_min * interval '1 minute' <= end_time - start_time),
  foreign key (classroom_id, layout_id) references public.layouts (classroom_id, id)
);
create index on public.periods (classroom_id, weekday);

-- Name and times are copied from the period so later timetable edits do not
-- rewrite the hours already taught.
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.periods (id),
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  date date not null,
  period_name text not null,
  planned_start time not null,
  planned_end time not null,
  alert_after_min int not null,
  layout_version_id uuid not null references public.layout_versions (id),
  is_open boolean not null default true,
  opened_at timestamptz not null default now(),
  opened_by uuid references public.profiles (user_id) on delete set null,
  closed_at timestamptz,
  unique (period_id, date)
);
create index on public.sessions (classroom_id, date);

-- Who taught. No cascade: removing a person must not silently erase hours.
create table public.session_staff (
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id),
  role public.member_role not null,
  primary key (session_id, user_id)
);
create index on public.session_staff (user_id);

create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  student_id uuid not null references public.students (id),
  seat_id text,
  status public.attendance_status not null,
  checked_at timestamptz not null default now(),
  checked_by uuid references public.profiles (user_id) on delete set null,
  constraint one_record_per_student unique (session_id, student_id),
  constraint seat_only_when_present check ((status = 'present') = (seat_id is not null))
);
create unique index one_student_per_seat on public.attendance (session_id, seat_id)
  where status = 'present';
create index on public.attendance (student_id);

-- ---------------------------------------------------------------- access helpers
-- SECURITY DEFINER so policies can look at membership without recursing into
-- RLS. They live in a schema the Data API does not expose.

create function private.member_role(p_classroom uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select role from public.classroom_members
  where classroom_id = p_classroom and user_id = (select auth.uid())
$$;

create function private.is_member(p_classroom uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.member_role(p_classroom) is not null
$$;

create function private.is_teacher(p_classroom uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.member_role(p_classroom) = 'teacher', false)
$$;

create function private.session_classroom(p_session uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select classroom_id from public.sessions where id = p_session
$$;

create function private.layout_classroom(p_layout uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select classroom_id from public.layouts where id = p_layout
$$;

-- Self, people in my classrooms, and people who taught there before leaving.
create function private.can_see_person(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid())
    or exists (
      select 1 from public.classroom_members a
      join public.classroom_members b using (classroom_id)
      where a.user_id = (select auth.uid()) and b.user_id = p_user)
    or exists (
      select 1 from public.session_staff ss
      join public.sessions s on s.id = ss.session_id
      join public.classroom_members m on m.classroom_id = s.classroom_id
      where m.user_id = (select auth.uid()) and ss.user_id = p_user)
$$;

-- Storage paths: students/<classroom>/<student>/<file>, staff/<user>/<file>.
-- Compared as text so a malformed path is refused instead of raising.
create function private.can_read_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case split_part(p_name, '/', 1)
    when 'students' then exists (
      select 1 from public.classroom_members
      where classroom_id::text = split_part(p_name, '/', 2) and user_id = (select auth.uid()))
    when 'staff' then exists (
      select 1 from public.profiles
      where user_id::text = split_part(p_name, '/', 2) and private.can_see_person(user_id))
    else false end
$$;

create function private.can_write_photo(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case split_part(p_name, '/', 1)
    when 'students' then exists (
      select 1 from public.classroom_members
      where classroom_id::text = split_part(p_name, '/', 2)
        and user_id = (select auth.uid()) and role = 'teacher')
    when 'staff' then split_part(p_name, '/', 2) = (select auth.uid())::text
    else false end
$$;

grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------- triggers

create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, left(coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'ครู'), 80));
  return new;
end $$;
create trigger on_new_user after insert on auth.users
  for each row execute function private.on_new_user();

create function private.on_new_classroom() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.classroom_members (classroom_id, user_id, role)
  values (new.id, new.created_by, 'teacher');
  return new;
end $$;
create trigger on_new_classroom after insert on public.classrooms
  for each row execute function private.on_new_classroom();

create function private.keep_one_teacher() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Lock the classroom so two teachers leaving at once cannot both succeed.
  -- No row means the classroom itself is being deleted.
  perform 1 from public.classrooms where id = old.classroom_id for update;
  if found and old.role = 'teacher' and auth.uid() is not null and not exists (
    select 1 from public.classroom_members
    where classroom_id = old.classroom_id and role = 'teacher' and user_id <> old.user_id)
  then
    raise exception 'last_teacher' using errcode = 'P0001';
  end if;
  return old;
end $$;
create trigger keep_one_teacher before delete on public.classroom_members
  for each row execute function private.keep_one_teacher();

create function private.on_layout_version() returns trigger
language plpgsql security definer set search_path = '' as $$
declare seats jsonb := new.plan -> 'seats';
begin
  if jsonb_typeof(new.plan -> 'objects') is distinct from 'array'
    or jsonb_typeof(seats) is distinct from 'array'
    or jsonb_array_length(seats) > 200
    or jsonb_array_length(new.plan -> 'objects') > 300
    or octet_length(new.plan::text) > 300000
    or exists (select 1 from jsonb_array_elements(seats) s
      where coalesce(s ->> 'id', '') = ''
        or coalesce(s ->> 'type', '') not in ('chair', 'wheelchair', 'floor', 'off')
        or jsonb_typeof(s -> 'x') is distinct from 'number'
        or jsonb_typeof(s -> 'y') is distinct from 'number')
    or (select count(distinct s ->> 'id') <> count(*) from jsonb_array_elements(seats) s)
  then
    raise exception 'invalid_plan' using errcode = 'P0001';
  end if;
  perform 1 from public.layouts where id = new.layout_id for update;
  select coalesce(max(version), 0) + 1 into new.version
    from public.layout_versions where layout_id = new.layout_id;
  new.created_by := auth.uid();
  new.created_at := now();
  return new;
end $$;
create trigger on_layout_version before insert on public.layout_versions
  for each row execute function private.on_layout_version();

create function private.on_open_session() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.periods; layout uuid;
begin
  select * into p from public.periods where id = new.period_id and archived_at is null;
  if not found then raise exception 'period_not_found' using errcode = 'P0001'; end if;
  new.date := (now() at time zone 'Asia/Bangkok')::date;
  if extract(isodow from new.date) <> p.weekday then
    raise exception 'not_today' using errcode = 'P0001';
  end if;
  select coalesce(p.layout_id, c.default_layout_id) into layout
    from public.classrooms c where c.id = p.classroom_id;
  select v.id into new.layout_version_id from public.layout_versions v
    where v.layout_id = layout order by v.version desc limit 1;
  if new.layout_version_id is null then
    raise exception 'no_layout' using errcode = 'P0001';
  end if;
  new.classroom_id := p.classroom_id;
  new.period_name := p.name;
  new.planned_start := p.start_time;
  new.planned_end := p.end_time;
  new.alert_after_min := p.alert_after_min;
  new.is_open := true;
  new.opened_at := now();
  new.opened_by := auth.uid();
  new.closed_at := null;
  return new;
end $$;
create trigger on_open_session before insert on public.sessions
  for each row execute function private.on_open_session();

-- The person opening the session, plus the period's assigned teacher, are
-- recorded as teaching it. The list can be corrected while it is open.
create function private.on_session_opened() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.session_staff (session_id, user_id, role)
  select new.id, m.user_id, m.role from public.classroom_members m
  where m.classroom_id = new.classroom_id and (m.user_id = new.opened_by
    or m.user_id = (select teacher_id from public.periods where id = new.period_id));
  return new;
end $$;
create trigger on_session_opened after insert on public.sessions
  for each row execute function private.on_session_opened();

create function private.on_session_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_open and not old.is_open and not private.is_teacher(old.classroom_id) then
    raise exception 'teacher_only' using errcode = '42501';
  end if;

  if old.is_open and not new.is_open then
    if exists (select 1 from public.students s
      where s.classroom_id = old.classroom_id and s.active and not exists (
        select 1 from public.attendance a where a.session_id = old.id and a.student_id = s.id))
    then
      raise exception 'still_pending' using errcode = 'P0001';
    end if;
    -- Correcting an old session later must not stretch its actual duration.
    if old.closed_at is null or old.date = (now() at time zone 'Asia/Bangkok')::date then
      new.closed_at := now();
    end if;
  end if;

  if new.layout_version_id <> old.layout_version_id then
    if not old.is_open then raise exception 'session_closed' using errcode = 'P0001'; end if;
    if private.layout_classroom((select layout_id from public.layout_versions where id = new.layout_version_id))
      is distinct from old.classroom_id
    then
      raise exception 'invalid_layout' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.attendance a
      where a.session_id = old.id and a.status = 'present' and not exists (
        select 1 from public.layout_versions v, jsonb_array_elements(v.plan -> 'seats') s
        where v.id = new.layout_version_id and s ->> 'id' = a.seat_id and s ->> 'type' <> 'off'))
    then
      raise exception 'seat_in_use' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
create trigger on_session_update before update on public.sessions
  for each row execute function private.on_session_update();

create function private.on_attendance() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.sessions; r public.attendance;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  -- Share lock: closing the session waits for this write, and the reverse.
  select * into s from public.sessions where id = r.session_id for share;
  if not found then return r; end if; -- the session itself is being deleted
  if not s.is_open then raise exception 'session_closed' using errcode = 'P0001'; end if;
  if tg_op = 'DELETE' then return old; end if;

  if tg_op = 'INSERT' and not exists (select 1 from public.students
    where id = new.student_id and classroom_id = s.classroom_id and active)
  then
    raise exception 'student_not_in_class' using errcode = 'P0001';
  end if;
  if new.status = 'present' and new.seat_id is not null and not exists (
    select 1 from public.layout_versions v, jsonb_array_elements(v.plan -> 'seats') seat
    where v.id = s.layout_version_id and seat ->> 'id' = new.seat_id and seat ->> 'type' <> 'off')
  then
    raise exception 'seat_not_available' using errcode = 'P0001';
  end if;

  -- Moving seats keeps the time the student was first marked present.
  if tg_op = 'INSERT' or new.status <> old.status then
    new.checked_at := now();
    new.checked_by := auth.uid();
  end if;
  return new;
end $$;
create trigger on_attendance before insert or update or delete on public.attendance
  for each row execute function private.on_attendance();

create function private.on_session_staff() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.sessions; r public.session_staff;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select * into s from public.sessions where id = r.session_id for share;
  if not found then return r; end if;
  if not s.is_open then raise exception 'session_closed' using errcode = 'P0001'; end if;
  if tg_op = 'DELETE' then return old; end if;
  select m.role into new.role from public.classroom_members m
    where m.classroom_id = s.classroom_id and m.user_id = new.user_id;
  if new.role is null then raise exception 'not_a_member' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger on_session_staff before insert or delete on public.session_staff
  for each row execute function private.on_session_staff();

create function private.on_period() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.teacher_id is not null and not exists (select 1 from public.classroom_members
    where classroom_id = new.classroom_id and user_id = new.teacher_id)
  then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger on_period before insert or update of teacher_id on public.periods
  for each row execute function private.on_period();

-- ---------------------------------------------------------------- RPC

create function private.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare i public.classroom_invites;
begin
  if auth.uid() is null then raise exception 'invite_invalid' using errcode = 'P0001'; end if;
  select * into i from public.classroom_invites
    where code = upper(btrim(p_code)) for update;
  if not found or i.used_at is not null or i.expires_at < now() then
    raise exception 'invite_invalid' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.classroom_members
    where classroom_id = i.classroom_id and user_id = auth.uid())
  then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  insert into public.classroom_members values (i.classroom_id, auth.uid(), i.role);
  update public.classroom_invites set used_by = auth.uid(), used_at = now() where code = i.code;
  return i.classroom_id;
end $$;

create function public.accept_invite(p_code text) returns uuid
language sql security invoker set search_path = '' as $$ select private.accept_invite(p_code) $$;

-- Returns today's session for the period, creating it once.
create function public.open_session(p_period uuid) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare result uuid;
begin
  insert into public.sessions (period_id) values (p_period)
    on conflict (period_id, date) do nothing;
  select id into result from public.sessions
    where period_id = p_period and date = (now() at time zone 'Asia/Bangkok')::date;
  return result;
end $$;

-- Hours. Only finished sessions count. Both scheduled minutes and actual
-- (open to close) minutes are returned, so the counting rule can change
-- without touching stored data.
create function public.student_hours(p_classroom uuid, p_from date, p_to date)
returns table (student_id uuid, present int, absent int, on_leave int,
  scheduled_min int, actual_min int)
language sql stable security invoker set search_path = '' as $$
  select a.student_id,
    count(*) filter (where a.status = 'present')::int,
    count(*) filter (where a.status = 'absent')::int,
    count(*) filter (where a.status = 'leave')::int,
    coalesce(sum(extract(epoch from s.planned_end - s.planned_start) / 60)
      filter (where a.status = 'present'), 0)::int,
    coalesce(sum(extract(epoch from s.closed_at - s.opened_at) / 60)
      filter (where a.status = 'present'), 0)::int
  from public.sessions s join public.attendance a on a.session_id = s.id
  where s.classroom_id = p_classroom and s.date between p_from and p_to and not s.is_open
  group by a.student_id
$$;

create function public.staff_hours(p_classroom uuid, p_from date, p_to date)
returns table (user_id uuid, role public.member_role, taught int,
  scheduled_min int, actual_min int)
language sql stable security invoker set search_path = '' as $$
  select t.user_id, t.role, count(*)::int,
    coalesce(sum(extract(epoch from s.planned_end - s.planned_start) / 60), 0)::int,
    coalesce(sum(extract(epoch from s.closed_at - s.opened_at) / 60), 0)::int
  from public.sessions s join public.session_staff t on t.session_id = s.id
  where s.classroom_id = p_classroom and s.date between p_from and p_to and not s.is_open
  group by t.user_id, t.role
$$;

-- ---------------------------------------------------------------- grants

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function private.accept_invite(text) to authenticated;
grant execute on function public.accept_invite(text), public.open_session(uuid),
  public.student_hours(uuid, date, date), public.staff_hours(uuid, date, date) to authenticated;

grant select on all tables in schema public to authenticated;
grant update (display_name, nickname, avatar_key, photo_path) on public.profiles to authenticated;
grant insert (id, name), update (name, default_layout_id) on public.classrooms to authenticated;
grant delete on public.classroom_members to authenticated;
grant insert (classroom_id, role), delete on public.classroom_invites to authenticated;
grant insert (id, classroom_id, display_name, nickname, avatar_key, photo_path, photo_consent_at, uses_wheelchair, active),
  update (display_name, nickname, avatar_key, photo_path, photo_consent_at, uses_wheelchair, active)
  on public.students to authenticated;
grant insert (id, classroom_id, name), update (name, archived_at) on public.layouts to authenticated;
grant insert (layout_id, plan) on public.layout_versions to authenticated;
grant insert (id, classroom_id, name, weekday, start_time, end_time, alert_after_min, layout_id, teacher_id),
  update (name, weekday, start_time, end_time, alert_after_min, layout_id, teacher_id, archived_at)
  on public.periods to authenticated;
grant insert (period_id), update (is_open, layout_version_id) on public.sessions to authenticated;
grant insert (session_id, user_id), delete on public.session_staff to authenticated;
grant insert (session_id, student_id, seat_id, status), update (seat_id, status), delete
  on public.attendance to authenticated;

-- ---------------------------------------------------------------- RLS

alter table public.profiles enable row level security;
alter table public.classrooms enable row level security;
alter table public.classroom_members enable row level security;
alter table public.classroom_invites enable row level security;
alter table public.students enable row level security;
alter table public.layouts enable row level security;
alter table public.layout_versions enable row level security;
alter table public.periods enable row level security;
alter table public.sessions enable row level security;
alter table public.session_staff enable row level security;
alter table public.attendance enable row level security;

create policy "see people in my classrooms" on public.profiles for select to authenticated
  using (private.can_see_person(user_id));
create policy "edit own profile" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "members read" on public.classrooms for select to authenticated
  using (private.is_member(id));
create policy "create own" on public.classrooms for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "teachers edit" on public.classrooms for update to authenticated
  using (private.is_teacher(id)) with check (private.is_teacher(id));

create policy "members read" on public.classroom_members for select to authenticated
  using (private.is_member(classroom_id));
create policy "teachers remove, anyone leaves" on public.classroom_members for delete to authenticated
  using (private.is_teacher(classroom_id) or user_id = (select auth.uid()));

create policy "teachers read" on public.classroom_invites for select to authenticated
  using (private.is_teacher(classroom_id));
create policy "teachers invite" on public.classroom_invites for insert to authenticated
  with check (private.is_teacher(classroom_id));
create policy "teachers revoke" on public.classroom_invites for delete to authenticated
  using (private.is_teacher(classroom_id));

create policy "members read" on public.students for select to authenticated
  using (private.is_member(classroom_id));
create policy "teachers add" on public.students for insert to authenticated
  with check (private.is_teacher(classroom_id));
create policy "teachers edit" on public.students for update to authenticated
  using (private.is_teacher(classroom_id)) with check (private.is_teacher(classroom_id));

create policy "members read" on public.layouts for select to authenticated
  using (private.is_member(classroom_id));
create policy "teachers add" on public.layouts for insert to authenticated
  with check (private.is_teacher(classroom_id));
create policy "teachers edit" on public.layouts for update to authenticated
  using (private.is_teacher(classroom_id)) with check (private.is_teacher(classroom_id));

create policy "members read" on public.layout_versions for select to authenticated
  using (private.is_member(private.layout_classroom(layout_id)));
create policy "teachers save" on public.layout_versions for insert to authenticated
  with check (private.is_teacher(private.layout_classroom(layout_id)));

create policy "members read" on public.periods for select to authenticated
  using (private.is_member(classroom_id));
create policy "teachers add" on public.periods for insert to authenticated
  with check (private.is_teacher(classroom_id));
create policy "teachers edit" on public.periods for update to authenticated
  using (private.is_teacher(classroom_id)) with check (private.is_teacher(classroom_id));

create policy "members read" on public.sessions for select to authenticated
  using (private.is_member(classroom_id));
create policy "members open" on public.sessions for insert to authenticated
  with check (private.is_member(classroom_id));
create policy "members update" on public.sessions for update to authenticated
  using (private.is_member(classroom_id)) with check (private.is_member(classroom_id));

create policy "members read" on public.session_staff for select to authenticated
  using (private.is_member(private.session_classroom(session_id)));
create policy "members add" on public.session_staff for insert to authenticated
  with check (private.is_member(private.session_classroom(session_id)));
create policy "members remove" on public.session_staff for delete to authenticated
  using (private.is_member(private.session_classroom(session_id)));

create policy "members read" on public.attendance for select to authenticated
  using (private.is_member(private.session_classroom(session_id)));
create policy "members check" on public.attendance for insert to authenticated
  with check (private.is_member(private.session_classroom(session_id)));
create policy "members change" on public.attendance for update to authenticated
  using (private.is_member(private.session_classroom(session_id)))
  with check (private.is_member(private.session_classroom(session_id)));
create policy "members return" on public.attendance for delete to authenticated
  using (private.is_member(private.session_classroom(session_id)));

-- ---------------------------------------------------------------- photos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg']);

create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and private.can_read_photo(name));
create policy "photos add" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and private.can_write_photo(name));
create policy "photos remove" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and private.can_write_photo(name));
