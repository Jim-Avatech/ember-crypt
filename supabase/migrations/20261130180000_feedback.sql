-- v1.17: in-game feedback / bug reports.
--   * public.feedback: one row per report (category, message up to 1000 chars, auto-attached game context as jsonb), with a
--     status (new / triaged / planned / fixed / wontfix) and a reply for a later "thanks, logged" message.
--   * RLS is on and there are NO direct policies and no table grants for anon/authenticated: the API roles cannot read or write
--     the table at all (same pattern as saves / put_save and the private metrics schema). The anon role (the build's
--     publishable key, the one telemetry uses) can only INSERT through submit_feedback(), which validates the report, caps its
--     size, is idempotent on the client's uuid and rate-limits (10 an hour per player/device, 300 an hour project-wide).
--     Sending does not need a nickname or stats sharing: with a valid player key the report is attributed to that player,
--     otherwise it is anonymous (device id only).
--   * Reading and triage are admin-only: admin_feedback() / admin_feedback_set() need a player key whose player is_admin
--     (the service role bypasses RLS as usual). The project's secret key is never shipped to the client.
--   * delete_my_data() now also removes the player's reports.

create table public.feedback (
  id          uuid primary key,
  created_at  timestamptz not null default now(),
  client_ts   timestamptz,
  category    text not null check (category in ('bug', 'balance', 'idea', 'other')),
  message     text not null check (char_length(message) between 1 and 1000),
  status      text not null default 'new' check (status in ('new', 'triaged', 'planned', 'fixed', 'wontfix')),
  reply       text check (reply is null or char_length(reply) <= 1000),
  replied_at  timestamptz,
  player_id   uuid references metrics.players (id) on delete set null,
  nickname    text,
  device      text,
  ver         text,
  cls         text,
  lvl         int,
  floor       int,
  context     jsonb not null default '{}'::jsonb check (jsonb_typeof(context) = 'object' and octet_length(context::text) <= 30000)
);
create index feedback_created_idx on public.feedback (created_at desc);
create index feedback_status_idx on public.feedback (status, created_at desc);
create index feedback_device_idx on public.feedback (device, created_at desc);
create index feedback_player_idx on public.feedback (player_id, created_at desc);
alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;

create function metrics.submit_feedback(p_report jsonb, p_key text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl   metrics.players := metrics.player_by_key(p_key);
  v_id   uuid;
  v_cat  text;
  v_msg  text;
  v_ctx  jsonb;
  v_dev  text;
  v_ts   timestamptz;
  v_n    int;
  v_rows int;
begin
  if jsonb_typeof(p_report) is distinct from 'object' then return jsonb_build_object('ok', false, 'error', 'bad_report'); end if;
  v_msg := btrim(coalesce(p_report->>'message', ''));
  v_cat := lower(coalesce(p_report->>'category', ''));
  if v_cat not in ('bug', 'balance', 'idea', 'other') or char_length(v_msg) not between 1 and 1000 then
    return jsonb_build_object('ok', false, 'error', 'bad_report');
  end if;
  begin
    v_id := (p_report->>'id')::uuid;
  exception when others then
    return jsonb_build_object('ok', false, 'error', 'bad_report');
  end;
  v_ctx := coalesce(p_report->'context', '{}'::jsonb);
  if jsonb_typeof(v_ctx) is distinct from 'object' or octet_length(v_ctx::text) > 30000 then
    return jsonb_build_object('ok', false, 'error', 'bad_report');
  end if;
  v_dev := left(coalesce(p_report->>'device', ''), 64);
  if v_dev <> '' and v_dev !~ '^[A-Za-z0-9_-]+$' then v_dev := ''; end if;
  v_ts := case when (p_report->>'ts') ~ '^[0-9]{10,14}$' then to_timestamp(((p_report->>'ts')::numeric) / 1000) else null end;
  -- a retried send is not a second report
  if exists (select 1 from public.feedback where id = v_id) then return jsonb_build_object('ok', true, 'dup', true); end if;
  select count(*) into v_n from public.feedback
   where created_at > now() - interval '1 hour'
     and ((v_pl.id is not null and player_id = v_pl.id) or (v_dev <> '' and device = v_dev));
  if v_n >= 10 then return jsonb_build_object('ok', false, 'error', 'rate_limited'); end if;
  if (select count(*) from public.feedback where created_at > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;
  insert into public.feedback (id, client_ts, category, message, player_id, nickname, device, ver, cls, lvl, floor, context)
  values (v_id, v_ts, v_cat, v_msg, v_pl.id, v_pl.nickname, nullif(v_dev, ''),
          left(p_report->>'ver', 20), left(p_report->>'cls', 20),
          case when (p_report->>'lvl') ~ '^[0-9]{1,4}$' then (p_report->>'lvl')::int end,
          case when (p_report->>'floor') ~ '^[0-9]{1,4}$' then (p_report->>'floor')::int end,
          v_ctx)
  on conflict (id) do nothing;
  get diagnostics v_rows = row_count;
  return jsonb_build_object('ok', true, 'dup', v_rows = 0);
end;
$$;

create function metrics.admin_feedback(p_key text, p_status text default null, p_limit int default 200) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is null or not coalesce(v_pl.is_admin, false) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object(
    'ok', true,
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.feedback group by status) c),
    'items', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) from (
      select id, created_at, client_ts, category, message, status, reply, replied_at, player_id, nickname, device, ver, cls, lvl, floor, context
        from public.feedback
       where (p_status is null or p_status = '' or status = p_status)
       order by created_at desc
       limit greatest(1, least(coalesce(p_limit, 200), 500))) r)
  );
end;
$$;

create function metrics.admin_feedback_set(p_key text, p_id uuid, p_status text, p_reply text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key); v_rows int;
begin
  if v_pl.id is null or not coalesce(v_pl.is_admin, false) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_status is not null and p_status not in ('new', 'triaged', 'planned', 'fixed', 'wontfix') then
    return jsonb_build_object('ok', false, 'error', 'bad_status');
  end if;
  if p_reply is not null and char_length(p_reply) > 1000 then return jsonb_build_object('ok', false, 'error', 'bad_reply'); end if;
  update public.feedback
     set status = coalesce(p_status, status),
         reply = case when p_reply is null then reply else nullif(btrim(p_reply), '') end,
         replied_at = case when p_reply is null then replied_at when btrim(p_reply) = '' then null else now() end
   where id = p_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function metrics.delete_my_data(p_key text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is null then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  delete from public.feedback where player_id = v_pl.id;
  delete from metrics.players where id = v_pl.id; -- heroes and events go with it (on delete cascade)
  return jsonb_build_object('ok', true);
end;
$$;

create function public.submit_feedback(p_report jsonb, p_key text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.submit_feedback(p_report, p_key) $$;
create function public.admin_feedback(p_key text, p_status text default null, p_limit int default 200) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_feedback(p_key, p_status, p_limit) $$;
create function public.admin_feedback_set(p_key text, p_id uuid, p_status text, p_reply text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_feedback_set(p_key, p_id, p_status, p_reply) $$;

revoke all on function metrics.submit_feedback(jsonb, text), metrics.admin_feedback(text, text, int), metrics.admin_feedback_set(text, uuid, text, text) from public, anon, authenticated;
grant execute on function metrics.submit_feedback(jsonb, text), metrics.admin_feedback(text, text, int), metrics.admin_feedback_set(text, uuid, text, text) to anon, authenticated;
revoke all on function public.submit_feedback(jsonb, text), public.admin_feedback(text, text, int), public.admin_feedback_set(text, uuid, text, text) from public;
grant execute on function public.submit_feedback(jsonb, text), public.admin_feedback(text, text, int), public.admin_feedback_set(text, uuid, text, text) to anon, authenticated;
