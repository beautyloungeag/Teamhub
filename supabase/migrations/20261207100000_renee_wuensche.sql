-- Renées Wünsche vom 02.12.2026 (Mail «Termin und Info Ella»)
-- 1) Geburtstag (nur Tag und Monat, Jahr immer 2000) und Mitteilungspause je Person
-- 2) Zuständige Person einer Meldung/Idee als Verweis (assignee_id), sie sieht und bearbeitet «ihre» Meldung
-- 3) Mitarbeiterinnen sehen Ideen/Learning nur noch aus dem eigenen Studio (Wunsch 4)
-- 4) News mit Verweis auf Wissensartikel, Schulung oder Geburtstagskind
-- 5) Kommentare an News, Wissensartikeln und Terminen
-- 6) Team-Listen: gemeinsame Listen je Studio, jeder Eintrag mit Person, Datum, Uhrzeit

alter table public.employees add column if not exists birthday date;
alter table public.employees add column if not exists push_paused_until timestamptz;
alter table public.employees drop constraint if exists employees_birthday_year;
alter table public.employees add constraint employees_birthday_year check (birthday is null or extract(year from birthday) = 2000);

CREATE OR REPLACE FUNCTION teamhub_private.guard_employee_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  actor public.employees;
  personal text[] := array['lang','photo_path','about','notify_prefs','updated_at','birthday','push_paused_until'];
  device_fields text[] := array['last_seen_at','app_installed_at','push_enabled','updated_at'];
begin
  if auth.role() = 'service_role' then return new; end if;
  if auth.uid() is null then
    if coalesce(auth.role(), '') = '' and current_user in ('postgres','supabase_admin','supabase_auth_admin','service_role') then return new; end if;
    raise exception 'employee_write_forbidden' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id or new.auth_user_id is distinct from old.auth_user_id
      or new.email is distinct from old.email or new.created_at is distinct from old.created_at
      or new.phorest_staff_id is distinct from old.phorest_staff_id then
      raise exception 'employee_identity_immutable' using errcode = '42501';
    end if;
    if current_user in ('postgres','supabase_admin','service_role')
      and (to_jsonb(new) - device_fields) = (to_jsonb(old) - device_fields) then return new; end if;
    if current_user not in ('postgres','supabase_admin','service_role') and
      (new.last_seen_at is distinct from old.last_seen_at
       or new.app_installed_at is distinct from old.app_installed_at
       or new.push_enabled is distinct from old.push_enabled) then
      raise exception 'employee_device_fields_server_owned' using errcode = '42501';
    end if;
  end if;

  select * into actor from public.current_employee();
  if actor.id is null then raise exception 'employee_write_forbidden' using errcode = '42501'; end if;

  if tg_op = 'INSERT' then
    if actor.app_role <> 'buero' or new.auth_user_id is not null or new.phorest_staff_id is not null then
      raise exception 'employee_create_forbidden' using errcode = '42501';
    end if;
    new.created_at := clock_timestamp(); new.updated_at := new.created_at;
  elsif actor.app_role = 'buero' then
    if new.id = actor.id and (new.app_role is distinct from old.app_role
      or new.branch_id is distinct from old.branch_id or new.extra_branch_ids is distinct from old.extra_branch_ids
      or new.active is distinct from old.active) then
      raise exception 'employee_self_authorization_change' using errcode = '42501';
    end if;
  elsif new.id = actor.id then
    if (to_jsonb(new) - personal) is distinct from (to_jsonb(old) - personal) then
      raise exception 'employee_self_authorization_change' using errcode = '42501';
    end if;
    if new.photo_path is not null and new.photo_path is distinct from old.photo_path
      and split_part(new.photo_path, '/', 1) <> actor.id::text then
      raise exception 'profile_photo_owner_mismatch' using errcode = '42501';
    end if;
  elsif actor.app_role = 'filialleitung' then
    if old.app_role = 'buero' or old.branch_id = 'buero'
      or not (old.branch_id = any(array_prepend(actor.branch_id, actor.extra_branch_ids)))
      or (to_jsonb(new) - array['job_title','skills','active','updated_at','staff_kind','deputy_id','birthday'])
        is distinct from (to_jsonb(old) - array['job_title','skills','active','updated_at','staff_kind','deputy_id','birthday']) then
      raise exception 'employee_lead_write_forbidden' using errcode = '42501';
    end if;
    if new.staff_kind is not null and old.app_role <> 'mitarbeiterin' then
      raise exception 'employee_lead_write_forbidden' using errcode = '42501';
    end if;
  else
    raise exception 'employee_write_forbidden' using errcode = '42501';
  end if;

  if new.staff_kind is not null and new.app_role <> 'mitarbeiterin' then new.staff_kind := null; end if;
  if new.deputy_id = new.id then raise exception 'deputy_self'; end if;
  if (tg_op = 'INSERT' or new.extra_branch_ids is distinct from old.extra_branch_ids)
    and exists (select 1 from unnest(new.extra_branch_ids) b where b is null or not exists (select 1 from public.branches x where x.id = b)) then
    raise exception 'unknown_branch';
  end if;
  if (tg_op = 'INSERT' or new.skills is distinct from old.skills)
    and exists (select 1 from unnest(new.skills) s where s is null or not exists (select 1 from public.skills x where x.name = s)) then
    raise exception 'unknown_skill';
  end if;
  return new;
end $function$;

create or replace function public.update_my_birthday(p_month int, p_day int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_month is null or p_day is null then
    update public.employees set birthday = null, updated_at = now() where auth_user_id = auth.uid() and active;
    return;
  end if;
  update public.employees set birthday = make_date(2000, p_month, p_day), updated_at = now() where auth_user_id = auth.uid() and active;
end $$;
revoke all on function public.update_my_birthday(int, int) from public, anon;
grant execute on function public.update_my_birthday(int, int) to authenticated;

create or replace function public.update_my_push_pause(p_until timestamptz)
returns void language sql security definer set search_path = public as $$
  update public.employees set push_paused_until = case when p_until is null or p_until <= now() then null else least(p_until, now() + interval '120 days') end, updated_at = now()
  where auth_user_id = auth.uid() and active
$$;
revoke all on function public.update_my_push_pause(timestamptz) from public, anon;
grant execute on function public.update_my_push_pause(timestamptz) to authenticated;

-- 2) Zuständige Person als Verweis. Die Oberfläche speichert weiter den Namen (oder «Facility»);
--    der Verweis wird daraus gesetzt, wenn der Name eindeutig zu einer aktiven Person passt.
alter table public.tickets add column if not exists assignee_id uuid references public.employees(id) on delete set null;
create index if not exists tickets_assignee_id on public.tickets(assignee_id) where assignee_id is not null;
create or replace function teamhub_private.ticket_assignee_ref() returns trigger
language plpgsql security definer set search_path = '' as $$
declare hit uuid; n int;
begin
  if new.assignee is null or btrim(new.assignee) = '' then new.assignee_id := null; return new; end if;
  select count(*), min(id::text)::uuid into n, hit from public.employees e
   where e.active and btrim(e.first_name || ' ' || e.last_name) = btrim(new.assignee);
  new.assignee_id := case when n = 1 then hit end;
  return new;
end $$;
drop trigger if exists ticket_assignee_ref on public.tickets;
create trigger ticket_assignee_ref before insert or update on public.tickets
  for each row execute function teamhub_private.ticket_assignee_ref();
-- Bestand: Verweis aus dem Namen setzen (der Trigger rechnet bei jedem Speichern neu)
update public.tickets set assignee = assignee where assignee is not null;

-- 3) Lesen: eigene, zuständige, Büro, Leitung des Studios; sonst nur eigenes Studio oder «alle Studios»
drop policy if exists tickets_read on public.tickets;
create policy tickets_read on public.tickets for select to authenticated using (
  public.is_staff() and (created_by = public.my_employee_id() or assignee_id = public.my_employee_id() or public.is_buero()
    or (kind <> 'Anliegen' and (public.leads_branch(branch_id) or branch_id = any(public.my_branches()) or all_studios))));
-- Die zuständige Person darf den Stand ändern (z. B. In Arbeit, Erledigt), aber nicht weiterreichen oder umschreiben
drop policy if exists tickets_update_assignee on public.tickets;
create policy tickets_update_assignee on public.tickets for update to authenticated
  using (public.is_staff() and assignee_id = public.my_employee_id())
  with check (public.is_staff() and assignee_id = public.my_employee_id());
create or replace function teamhub_private.guard_ticket_assignee_write() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() = 'service_role' or auth.uid() is null then return new; end if;
  if public.is_buero() or (old.kind <> 'Anliegen' and public.leads_branch(old.branch_id)) then return new; end if;
  if old.assignee_id = public.my_employee_id()
     and (to_jsonb(new) - array['status','updated_at']) is not distinct from (to_jsonb(old) - array['status','updated_at']) then
    return new;
  end if;
  raise exception 'ticket_write_forbidden' using errcode = '42501';
end $$;
drop trigger if exists ticket_assignee_write_guard on public.tickets;
create trigger ticket_assignee_write_guard before update on public.tickets
  for each row execute function teamhub_private.guard_ticket_assignee_write();

-- 4) News mit Verweis
alter table public.news add column if not exists article_id uuid references public.wiki_articles(id) on delete set null;
alter table public.news add column if not exists event_id uuid references public.events(id) on delete set null;
alter table public.news add column if not exists birthday_of uuid references public.employees(id) on delete cascade;
create unique index if not exists news_birthday_once on public.news(birthday_of, ((publish_at at time zone 'Europe/Zurich')::date)) where birthday_of is not null;

-- 5) Kommentare an News, Wissensartikeln und Terminen
create table if not exists public.content_comments (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('news','wiki','event')),
  target_id uuid not null,
  author_id uuid references public.employees(id) on delete set null default public.my_employee_id(),
  author_name text not null default '',
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  notified_at timestamptz
);
create index if not exists content_comments_target on public.content_comments(target_kind, target_id, created_at);
alter table public.content_comments enable row level security;
create or replace function public.can_see_content(k text, t uuid) returns boolean
language sql stable security invoker set search_path = public as $$
  select case k
    when 'news' then exists (select 1 from public.news n where n.id = t)
    when 'wiki' then exists (select 1 from public.wiki_articles w where w.id = t)
    when 'event' then exists (select 1 from public.events e where e.id = t)
    else false end
$$;
grant execute on function public.can_see_content(text, uuid) to authenticated;
drop policy if exists cc_read on public.content_comments;
create policy cc_read on public.content_comments for select to authenticated
  using (public.is_staff() and public.can_see_content(target_kind, target_id));
drop policy if exists cc_insert on public.content_comments;
create policy cc_insert on public.content_comments for insert to authenticated
  with check (public.is_staff() and author_id = public.my_employee_id() and notified_at is null and public.can_see_content(target_kind, target_id));
drop policy if exists cc_delete on public.content_comments;
create policy cc_delete on public.content_comments for delete to authenticated
  using (author_id = public.my_employee_id() or public.is_buero());
create or replace function teamhub_private.content_comment_author() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.author_id := public.my_employee_id();
  new.author_name := coalesce((select btrim(first_name || ' ' || last_name) from public.employees where id = new.author_id), '');
  new.created_at := now(); new.notified_at := null; new.body := btrim(new.body);
  return new;
end $$;
drop trigger if exists content_comment_author on public.content_comments;
create trigger content_comment_author before insert on public.content_comments
  for each row execute function teamhub_private.content_comment_author();

-- 6) Team-Listen
create table if not exists public.team_lists (
  id uuid primary key default gen_random_uuid(),
  branch_id text not null references public.branches(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  created_by uuid references public.employees(id) on delete set null default public.my_employee_id(),
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create table if not exists public.team_list_entries (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.team_lists(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_by uuid references public.employees(id) on delete set null default public.my_employee_id(),
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid references public.employees(id) on delete set null,
  done_by_name text
);
create index if not exists team_lists_branch on public.team_lists(branch_id) where archived_at is null;
create index if not exists team_list_entries_list on public.team_list_entries(list_id, created_at);
alter table public.team_lists enable row level security;
alter table public.team_list_entries enable row level security;
create or replace function public.in_team_branch(b text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_staff() and (public.is_buero() or b = any(public.my_branches()) or b = any(coalesce(public.covered_branches(), '{}')))
$$;
grant execute on function public.in_team_branch(text) to authenticated;
drop policy if exists tl_read on public.team_lists;
create policy tl_read on public.team_lists for select to authenticated using (public.in_team_branch(branch_id));
drop policy if exists tl_insert on public.team_lists;
create policy tl_insert on public.team_lists for insert to authenticated with check (public.in_team_branch(branch_id));
drop policy if exists tl_update on public.team_lists;
create policy tl_update on public.team_lists for update to authenticated
  using (public.in_team_branch(branch_id) and (created_by = public.my_employee_id() or public.leads_branch(branch_id)))
  with check (public.in_team_branch(branch_id));
drop policy if exists tl_delete on public.team_lists;
create policy tl_delete on public.team_lists for delete to authenticated
  using (public.in_team_branch(branch_id) and (created_by = public.my_employee_id() or public.leads_branch(branch_id)));
drop policy if exists tle_read on public.team_list_entries;
create policy tle_read on public.team_list_entries for select to authenticated
  using (exists (select 1 from public.team_lists l where l.id = list_id));
drop policy if exists tle_insert on public.team_list_entries;
create policy tle_insert on public.team_list_entries for insert to authenticated
  with check (exists (select 1 from public.team_lists l where l.id = list_id and l.archived_at is null));
drop policy if exists tle_update on public.team_list_entries;
create policy tle_update on public.team_list_entries for update to authenticated
  using (exists (select 1 from public.team_lists l where l.id = list_id))
  with check (exists (select 1 from public.team_lists l where l.id = list_id));
drop policy if exists tle_delete on public.team_list_entries;
create policy tle_delete on public.team_list_entries for delete to authenticated
  using (created_by = public.my_employee_id() or exists (select 1 from public.team_lists l where l.id = list_id and public.leads_branch(l.branch_id)));
-- Person, Datum und Uhrzeit stempelt die Datenbank, nicht das Gerät
create or replace function teamhub_private.team_list_stamp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.my_employee_id(); nm text := coalesce((select btrim(first_name || ' ' || last_name) from public.employees where id = public.my_employee_id()), '');
begin
  if tg_table_name = 'team_lists' then
    if tg_op = 'INSERT' then new.created_by := me; new.created_by_name := nm; new.created_at := now(); new.title := btrim(new.title);
    else new.created_by := old.created_by; new.created_by_name := old.created_by_name; new.created_at := old.created_at; new.branch_id := old.branch_id; end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := me; new.created_by_name := nm; new.created_at := now(); new.body := btrim(new.body); new.done_at := null; new.done_by := null; new.done_by_name := null;
    return new;
  end if;
  -- Ändern: nur abhaken/zurücknehmen; Text ändern nur die Person, die ihn geschrieben hat
  new.list_id := old.list_id; new.created_by := old.created_by; new.created_by_name := old.created_by_name; new.created_at := old.created_at;
  if new.body is distinct from old.body and old.created_by is distinct from me then new.body := old.body; end if;
  new.body := btrim(new.body);
  if new.done_at is not null and old.done_at is null then new.done_at := now(); new.done_by := me; new.done_by_name := nm;
  elsif new.done_at is null then new.done_by := null; new.done_by_name := null;
  else new.done_at := old.done_at; new.done_by := old.done_by; new.done_by_name := old.done_by_name; end if;
  return new;
end $$;
drop trigger if exists team_list_stamp on public.team_lists;
create trigger team_list_stamp before insert or update on public.team_lists for each row execute function teamhub_private.team_list_stamp();
drop trigger if exists team_list_entry_stamp on public.team_list_entries;
create trigger team_list_entry_stamp before insert or update on public.team_list_entries for each row execute function teamhub_private.team_list_stamp();
drop trigger if exists audit on public.team_lists;
create trigger audit after insert or delete or update on public.team_lists for each row execute function public.audit_row();
