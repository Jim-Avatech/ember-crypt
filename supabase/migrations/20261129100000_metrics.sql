-- Ember Crypt play metrics (v1.10). Separate from the unused cloud-save supabase/schema.sql.
--
-- Model: friends join with an invite code + nickname and get a random WRITE KEY (kept on their device; only its
-- sha256 is stored). There is no Supabase Auth user for players (anonymous sign-ins are off on this project), so
-- everything goes through RPCs:
--   * tables + logic live in the `metrics` schema, which is NOT exposed by the Data API;
--   * the only API surface is thin SECURITY INVOKER wrappers in `public` (no SECURITY DEFINER in public);
--   * the wrappers call SECURITY DEFINER functions in `metrics`, which check the key / is_admin themselves;
--   * RLS is on for every table, with an explicit deny policy for anon and authenticated.
-- `players.is_admin` is only ever set by SQL run by the project owner, never by a client.
-- `players.auth_uid` is reserved so email sign-in / cloud saves can be linked later.

create schema if not exists metrics;
revoke all on schema metrics from public;
-- usage lets the invoker wrappers in public reach the definer functions; the schema is not in the API's exposed list
grant usage on schema metrics to anon, authenticated;
alter default privileges in schema metrics revoke all on tables from anon, authenticated, public;
alter default privileges in schema metrics revoke all on functions from anon, authenticated, public;

-- ------------------------------------------------------------------ tables
create table metrics.invite_codes (
  id         bigint generated always as identity primary key,
  code_hash  text not null unique,                  -- sha256 of the lower-cased code with spaces and dashes removed
  max_uses   int,                                   -- null = unlimited (friends)
  uses       int not null default 0,
  revoked    boolean not null default false,
  created_at timestamptz not null default now()
);

create table metrics.players (
  id          uuid primary key default gen_random_uuid(),
  nickname    text not null,
  nickname_key text not null unique,                -- lower(nickname): unique ignoring case
  key_hash    text not null unique,                 -- sha256 of the write key
  device      text unique,                          -- the device's random account id: one device = one player
  invite_id   bigint references metrics.invite_codes (id) on delete set null,
  auth_uid    uuid unique,                          -- reserved for a later Supabase Auth link
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  constraint players_nick_ok check (nickname = btrim(nickname) and char_length(nickname) between 2 and 20)
);
create index players_invite_id_idx on metrics.players (invite_id);

create table metrics.heroes (
  player_id   uuid not null references metrics.players (id) on delete cascade,
  hid         text not null,
  cls         text,
  name        text,
  level       int not null default 1,
  max_floor   int not null default 1,
  tower_best  int not null default 0,
  ver         text,
  snapshot    jsonb,                                -- latest hero snapshot: gear (both sets), stats, skills, resists, counters
  snapshot_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (player_id, hid)
);

create table metrics.events (
  player_id   uuid not null references metrics.players (id) on delete cascade,
  id          uuid not null,                        -- made on the phone, so a retried batch is an idempotent upsert
  hid         text,
  type        text not null,
  ver         text not null,                        -- game version that produced it
  ts          timestamptz not null,
  floor       int,
  lvl         int,
  cls         text,
  sess        text,
  d           jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  primary key (player_id, id)
);
create index events_player_ts_idx on metrics.events (player_id, ts);
create index events_type_ts_idx on metrics.events (type, ts);
create index events_hero_idx on metrics.events (player_id, hid, type);
create index events_type_ver_floor_idx on metrics.events (type, ver, floor);

create table metrics.redeem_attempts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  ok boolean not null
);
create index redeem_attempts_at_idx on metrics.redeem_attempts (at);

alter table metrics.invite_codes enable row level security;
alter table metrics.players enable row level security;
alter table metrics.heroes enable row level security;
alter table metrics.events enable row level security;
alter table metrics.redeem_attempts enable row level security;
revoke all on all tables in schema metrics from anon, authenticated, public;
-- nothing is readable or writable through the Data API directly; every access is an RPC below
create policy "no direct access" on metrics.invite_codes for all to anon, authenticated using (false) with check (false);
create policy "no direct access" on metrics.players for all to anon, authenticated using (false) with check (false);
create policy "no direct access" on metrics.heroes for all to anon, authenticated using (false) with check (false);
create policy "no direct access" on metrics.events for all to anon, authenticated using (false) with check (false);
create policy "no direct access" on metrics.redeem_attempts for all to anon, authenticated using (false) with check (false);

-- ------------------------------------------------------------------ helpers (not callable by the API roles)
create function metrics.hash(p text) returns text
language sql immutable set search_path = ''
as $$ select encode(extensions.digest(convert_to(coalesce(p, ''), 'utf8'), 'sha256'), 'hex') $$;

create function metrics.clean_nick(p text) returns text
language sql immutable set search_path = ''
as $$ select regexp_replace(btrim(coalesce(p, '')), '\s+', ' ', 'g') $$;

create function metrics.nick_ok(p text) returns boolean
language sql immutable set search_path = ''
as $$ select p ~ '^[[:alnum:]][[:alnum:] _.-]{0,18}[[:alnum:]]$' $$;

create function metrics.player_by_key(p_key text) returns metrics.players
language sql stable security definer set search_path = ''
as $$ select * from metrics.players where key_hash = metrics.hash(p_key) and coalesce(p_key, '') <> '' $$;

-- ------------------------------------------------------------------ player-facing functions
create function metrics.redeem_invite(p_code text, p_nickname text, p_device text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_code text := lower(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g'));
  v_nick text := metrics.clean_nick(p_nickname);
  v_inv  metrics.invite_codes;
  v_pl   metrics.players;
  v_key  text;
begin
  delete from metrics.redeem_attempts where at < now() - interval '1 day';
  if (select count(*) from metrics.redeem_attempts where at > now() - interval '10 minutes' and not ok) >= 20 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  end if;
  if not metrics.nick_ok(v_nick) then
    return jsonb_build_object('ok', false, 'error', 'bad_nickname');
  end if;
  if p_device is null or char_length(p_device) not between 6 and 64 or p_device !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('ok', false, 'error', 'bad_device');
  end if;

  select * into v_inv from metrics.invite_codes
   where code_hash = metrics.hash(v_code) and not revoked and (max_uses is null or uses < max_uses)
   for update;
  if not found then
    insert into metrics.redeem_attempts (ok) values (false);
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  insert into metrics.redeem_attempts (ok) values (true);

  v_key := encode(extensions.gen_random_bytes(24), 'hex');

  select * into v_pl from metrics.players where device = p_device;
  if found then
    -- this device already has a player: give it a fresh key (recovers a lost key) and allow a new nickname
    if exists (select 1 from metrics.players where nickname_key = lower(v_nick) and id <> v_pl.id) then
      return jsonb_build_object('ok', false, 'error', 'nickname_taken');
    end if;
    update metrics.players
       set key_hash = metrics.hash(v_key), nickname = v_nick, nickname_key = lower(v_nick), last_seen = now()
     where id = v_pl.id
     returning * into v_pl;
  else
    if exists (select 1 from metrics.players where nickname_key = lower(v_nick)) then
      return jsonb_build_object('ok', false, 'error', 'nickname_taken');
    end if;
    begin
      insert into metrics.players (nickname, nickname_key, key_hash, device, invite_id)
      values (v_nick, lower(v_nick), metrics.hash(v_key), p_device, v_inv.id)
      returning * into v_pl;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'nickname_taken');
    end;
    update metrics.invite_codes set uses = uses + 1 where id = v_inv.id;
  end if;
  return jsonb_build_object('ok', true, 'player', v_pl.id, 'key', v_key, 'nickname', v_pl.nickname, 'admin', v_pl.is_admin);
end;
$$;

create function metrics.whoami(p_key text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is null then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  return jsonb_build_object('ok', true, 'player', v_pl.id, 'nickname', v_pl.nickname, 'admin', v_pl.is_admin);
end;
$$;

create function metrics.rename_player(p_key text, p_nickname text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl   metrics.players := metrics.player_by_key(p_key);
  v_nick text := metrics.clean_nick(p_nickname);
begin
  if v_pl.id is null then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  if not metrics.nick_ok(v_nick) then return jsonb_build_object('ok', false, 'error', 'bad_nickname'); end if;
  if exists (select 1 from metrics.players where nickname_key = lower(v_nick) and id <> v_pl.id) then
    return jsonb_build_object('ok', false, 'error', 'nickname_taken');
  end if;
  begin
    update metrics.players set nickname = v_nick, nickname_key = lower(v_nick), last_seen = now() where id = v_pl.id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'nickname_taken');
  end;
  return jsonb_build_object('ok', true, 'nickname', v_nick);
end;
$$;

create function metrics.delete_my_data(p_key text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is null then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  delete from metrics.players where id = v_pl.id; -- heroes and events go with it (on delete cascade)
  return jsonb_build_object('ok', true);
end;
$$;

-- A batch of events (at most 50). Idempotent: an event id already stored is ignored. Bad events are skipped, not fatal.
create function metrics.ingest_events(p_key text, p_events jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl      metrics.players := metrics.player_by_key(p_key);
  e         jsonb;
  d         jsonb;
  v_type    text;
  v_ts      timestamptz;
  v_ms      numeric;
  v_hid     text;
  v_ok      boolean;
  v_rows    int;
  v_n       int := 0;
  v_skipped int := 0;
  v_ids     text[] := array[]::text[];
  c_types   constant text[] := array['session_start','session_end','hero_create','floor_enter','floor_clear','floor_leave',
    'kills','boss_kill','death','level_up','craft','gold_spend','respec','tower_floor','play','snapshot'];
begin
  if v_pl.id is null then return jsonb_build_object('ok', false, 'error', 'bad_key'); end if;
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) > 50 then
    return jsonb_build_object('ok', false, 'error', 'bad_batch');
  end if;
  if (select count(*) from metrics.events where player_id = v_pl.id and received_at > now() - interval '1 hour') >= 6000 then
    return jsonb_build_object('ok', false, 'error', 'rate_limited');
  end if;

  for e in select value from jsonb_array_elements(p_events) loop
    begin
      v_type := e->>'type';
      d := coalesce(e->'d', '{}'::jsonb);
      v_ok := v_type = any (c_types)
        and jsonb_typeof(d) = 'object'
        and char_length(coalesce(e->>'ver', '')) between 1 and 16
        and length(d::text) <= case when v_type = 'snapshot' then 30000 else 4000 end;
      -- fields the admin views add up must really be numbers
      if v_ok then
        v_ok := case v_type
          when 'play' then jsonb_typeof(d->'s') = 'number' and (d->>'s')::numeric between 0 and 86400 and (d->>'day') ~ '^\d{4}-\d{2}-\d{2}$'
          when 'kills' then jsonb_typeof(d->'n') = 'number' and jsonb_typeof(d->'window_s') = 'number' and (d->>'n')::numeric between 0 and 100000 and (d->>'window_s')::numeric between 0 and 100000
          when 'floor_clear' then jsonb_typeof(d->'dur_s') = 'number'
          when 'gold_spend' then jsonb_typeof(d->'amount') = 'number' and (d->>'amount')::numeric between 0 and 1000000000
          else true end;
      end if;
      if not v_ok then v_skipped := v_skipped + 1; continue; end if;

      v_ms := (e->>'ts')::numeric;
      v_ts := to_timestamp(v_ms / 1000.0);
      if v_ts < now() - interval '45 days' or v_ts > now() + interval '1 day' then v_ts := now(); end if;
      v_hid := nullif(left(e->>'hid', 40), '');
      if v_hid is not null and v_hid !~ '^[A-Za-z0-9_-]+$' then v_hid := null; end if;

      -- the newest snapshot of a hero lives on its heroes row; routine ones are not kept as events
      if v_type = 'snapshot' and v_hid is not null then
        insert into metrics.heroes (player_id, hid, cls, name, level, max_floor, tower_best, ver, snapshot, snapshot_at)
        values (v_pl.id, v_hid, left(e->>'cls', 20), left(d->>'name', 20), coalesce(least(greatest((e->>'lvl')::int, 1), 99), 1),
                coalesce(least(greatest((d->>'max_floor')::int, 1), 200), 1), coalesce(least(greatest((d->>'tower_best')::int, 0), 100000), 0),
                left(e->>'ver', 16), d, v_ts)
        on conflict (player_id, hid) do update set
          cls = coalesce(excluded.cls, metrics.heroes.cls), name = coalesce(excluded.name, metrics.heroes.name),
          level = greatest(metrics.heroes.level, excluded.level), max_floor = greatest(metrics.heroes.max_floor, excluded.max_floor),
          tower_best = greatest(metrics.heroes.tower_best, excluded.tower_best), ver = excluded.ver, updated_at = now(),
          snapshot = case when metrics.heroes.snapshot_at is null or excluded.snapshot_at >= metrics.heroes.snapshot_at then excluded.snapshot else metrics.heroes.snapshot end,
          snapshot_at = case when metrics.heroes.snapshot_at is null or excluded.snapshot_at >= metrics.heroes.snapshot_at then excluded.snapshot_at else metrics.heroes.snapshot_at end;
        v_n := v_n + 1;
        if d->>'reason' = 'periodic' then continue; end if;
      elsif v_hid is not null then
        insert into metrics.heroes (player_id, hid, cls, level, ver)
        values (v_pl.id, v_hid, left(e->>'cls', 20), coalesce(least(greatest((e->>'lvl')::int, 1), 99), 1), left(e->>'ver', 16))
        on conflict (player_id, hid) do update set
          level = greatest(metrics.heroes.level, excluded.level), cls = coalesce(excluded.cls, metrics.heroes.cls),
          ver = excluded.ver, updated_at = now();
      end if;

      insert into metrics.events (player_id, id, hid, type, ver, ts, floor, lvl, cls, sess, d)
      values (v_pl.id, (e->>'id')::uuid, v_hid, v_type, left(e->>'ver', 16), v_ts,
              least(greatest((e->>'floor')::int, 0), 10000), least(greatest((e->>'lvl')::int, 1), 99),
              left(e->>'cls', 20), left(e->>'sess', 24), d)
      on conflict (player_id, id) do nothing;
      get diagnostics v_rows = row_count;
      v_n := v_n + v_rows;
    exception when others then
      v_skipped := v_skipped + 1;
    end;
  end loop;

  update metrics.players set last_seen = now() where id = v_pl.id;
  return jsonb_build_object('ok', true, 'accepted', v_n, 'skipped', v_skipped, 'admin', v_pl.is_admin);
end;
$$;

-- ------------------------------------------------------------------ admin functions (is_admin checked here, server-side)
create function metrics.admin_overview(p_key text, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl metrics.players := metrics.player_by_key(p_key);
  v_today text := to_char(now() at time zone 'America/Detroit', 'YYYY-MM-DD');
  r jsonb;
begin
  if v_pl.id is null or not v_pl.is_admin then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select jsonb_build_object(
    'ok', true,
    'players', (select count(*) from metrics.players),
    'heroes', (select count(*) from metrics.heroes),
    'active_7d', (select count(distinct player_id) from metrics.events where ts > now() - interval '7 days' and (p_ver is null or ver = p_ver)),
    'sessions', (select count(*) from metrics.events where type = 'session_start' and (p_ver is null or ver = p_ver)),
    'play_s', (select coalesce(sum((d->>'s')::numeric), 0) from metrics.events where type = 'play' and (p_ver is null or ver = p_ver)),
    'play_today_s', (select coalesce(sum((d->>'s')::numeric), 0) from metrics.events where type = 'play' and d->>'day' = v_today and (p_ver is null or ver = p_ver)),
    'deaths', (select count(*) from metrics.events where type = 'death' and (p_ver is null or ver = p_ver)),
    'kills', (select coalesce(sum((d->>'n')::numeric), 0) from metrics.events where type = 'kills' and (p_ver is null or ver = p_ver)),
    'versions', (select coalesce(jsonb_agg(ver order by ver desc), '[]'::jsonb) from (select distinct ver from metrics.events) v),
    'days', (select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'players', coalesce(p.players, 0), 'play_s', coalesce(p.play_s, 0), 'deaths', coalesce(x.deaths, 0)) order by g.day), '[]'::jsonb)
      from (select to_char(s::date, 'YYYY-MM-DD') as day from generate_series((now() at time zone 'America/Detroit')::date - 13, (now() at time zone 'America/Detroit')::date, interval '1 day') s) g
      left join (select d->>'day' as day, count(distinct player_id) as players, sum((d->>'s')::numeric) as play_s from metrics.events where type = 'play' and (p_ver is null or ver = p_ver) group by 1) p on p.day = g.day
      left join (select to_char(ts at time zone 'America/Detroit', 'YYYY-MM-DD') as day, count(*) as deaths from metrics.events where type = 'death' and ts > now() - interval '16 days' and (p_ver is null or ver = p_ver) group by 1) x on x.day = g.day)
  ) into r;
  return r;
end;
$$;

create function metrics.admin_players(p_key text, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl metrics.players := metrics.player_by_key(p_key);
  v_today text := to_char(now() at time zone 'America/Detroit', 'YYYY-MM-DD');
begin
  if v_pl.id is null or not v_pl.is_admin then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object(
    'ok', true,
    'players', (select coalesce(jsonb_agg(r order by (r->>'last_seen') desc), '[]'::jsonb) from (
      select jsonb_build_object('player', p.id, 'nickname', p.nickname, 'last_seen', p.last_seen, 'joined', p.created_at,
        'heroes', (select count(*) from metrics.heroes h where h.player_id = p.id),
        'play_total_s', coalesce(a.total, 0), 'play_today_s', coalesce(a.today, 0), 'sessions', coalesce(a.sessions, 0)) as r
      from metrics.players p
      left join (select player_id,
          sum((d->>'s')::numeric) filter (where type = 'play') as total,
          sum((d->>'s')::numeric) filter (where type = 'play' and d->>'day' = v_today) as today,
          count(*) filter (where type = 'session_start') as sessions
        from metrics.events where type in ('play', 'session_start') and (p_ver is null or ver = p_ver) group by player_id) a on a.player_id = p.id) q),
    'heroes', (select coalesce(jsonb_agg(r order by (r->>'level')::int desc), '[]'::jsonb) from (
      select jsonb_build_object('player', h.player_id, 'nickname', p.nickname, 'hid', h.hid, 'name', h.name, 'cls', h.cls,
        'level', h.level, 'max_floor', h.max_floor, 'tower_best', h.tower_best, 'ver', h.ver, 'updated', h.updated_at,
        'play_total_s', coalesce(a.total, 0), 'play_today_s', coalesce(a.today, 0),
        'deaths', greatest(coalesce(a.deaths, 0), coalesce((h.snapshot->'life'->>'deaths')::int, 0)),
        'bosses', greatest(coalesce(a.bosses, 0), coalesce((h.snapshot->'life'->>'bossKills')::int, 0)),
        'crafts', greatest(coalesce(a.crafts, 0), coalesce((h.snapshot->'life'->>'crafts')::int, 0)),
        'gold_spent', greatest(coalesce(a.gold, 0), coalesce((h.snapshot->'life'->>'goldSpent')::numeric, 0))) as r
      from metrics.heroes h
      join metrics.players p on p.id = h.player_id
      left join (select player_id, hid,
          sum((d->>'s')::numeric) filter (where type = 'play') as total,
          sum((d->>'s')::numeric) filter (where type = 'play' and d->>'day' = v_today) as today,
          count(*) filter (where type = 'death') as deaths,
          count(*) filter (where type = 'boss_kill') as bosses,
          count(*) filter (where type = 'craft') as crafts,
          sum((d->>'amount')::numeric) filter (where type = 'gold_spend') as gold
        from metrics.events where hid is not null and (p_ver is null or ver = p_ver) group by player_id, hid) a on a.player_id = h.player_id and a.hid = h.hid) q)
  );
end;
$$;

create function metrics.admin_hero(p_key text, p_player uuid, p_hid text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl metrics.players := metrics.player_by_key(p_key);
  h metrics.heroes;
begin
  if v_pl.id is null or not v_pl.is_admin then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select * into h from metrics.heroes where player_id = p_player and hid = p_hid;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object(
    'ok', true,
    'hero', jsonb_build_object('hid', h.hid, 'name', h.name, 'cls', h.cls, 'level', h.level, 'max_floor', h.max_floor, 'tower_best', h.tower_best,
      'ver', h.ver, 'snapshot_at', h.snapshot_at, 'created', h.created_at),
    'nickname', (select nickname from metrics.players where id = p_player),
    'snapshot', h.snapshot,
    'play_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 's', s) order by day), '[]'::jsonb) from (
      select d->>'day' as day, sum((d->>'s')::numeric) as s from metrics.events
       where player_id = p_player and hid = p_hid and type = 'play' group by 1 order by 1 desc limit 30) q),
    'recent_deaths', (select coalesce(jsonb_agg(jsonb_build_object('ts', ts, 'floor', floor, 'lvl', lvl, 'cause', d->>'cause_name', 'elem', d->>'elem', 'boss', d->'boss') order by ts desc), '[]'::jsonb) from (
      select * from metrics.events where player_id = p_player and hid = p_hid and type = 'death' order by ts desc limit 10) q),
    'milestones', (select coalesce(jsonb_agg(jsonb_build_object('ts', ts, 'type', type, 'lvl', lvl, 'floor', floor, 'boss', d->>'boss') order by ts desc), '[]'::jsonb) from (
      select * from metrics.events where player_id = p_player and hid = p_hid and type in ('level_up', 'boss_kill') order by ts desc limit 20) q)
  );
end;
$$;

create function metrics.admin_balance(p_key text, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is null or not v_pl.is_admin then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object(
    'ok', true,
    'versions', (select coalesce(jsonb_agg(ver order by ver desc), '[]'::jsonb) from (select distinct ver from metrics.events) v),
    -- where each class dies: deaths and floor entries per floor and class
    'deaths_by_floor', (select coalesce(jsonb_agg(jsonb_build_object('floor', floor, 'cls', cls, 'entries', entries, 'deaths', deaths) order by floor, cls), '[]'::jsonb) from (
      select floor, cls, count(*) filter (where type = 'floor_enter') as entries, count(*) filter (where type = 'death') as deaths
        from metrics.events where type in ('floor_enter', 'death') and floor > 0 and (p_ver is null or ver = p_ver) group by floor, cls) q),
    -- time to clear a floor
    'clear_times', (select coalesce(jsonb_agg(jsonb_build_object('floor', floor, 'n', n, 'median_s', med, 'p90_s', p90) order by floor), '[]'::jsonb) from (
      select floor, count(*) as n,
             percentile_cont(0.5) within group (order by (d->>'dur_s')::numeric) as med,
             percentile_cont(0.9) within group (order by (d->>'dur_s')::numeric) as p90
        from metrics.events where type = 'floor_clear' and floor > 0 and (p_ver is null or ver = p_ver) group by floor) q),
    -- kills per active minute, by floor and by hero level band
    'kill_speed_floor', (select coalesce(jsonb_agg(jsonb_build_object('floor', floor, 'kills', k, 'minutes', round(w / 60, 2), 'kpm', round(k / nullif(w / 60, 0), 2)) order by floor), '[]'::jsonb) from (
      select floor, sum((d->>'n')::numeric) as k, sum((d->>'window_s')::numeric) as w
        from metrics.events where type = 'kills' and floor > 0 and (p_ver is null or ver = p_ver) group by floor) q where w > 0),
    'kill_speed_level', (select coalesce(jsonb_agg(jsonb_build_object('band', band, 'kills', k, 'minutes', round(w / 60, 2), 'kpm', round(k / nullif(w / 60, 0), 2)) order by band), '[]'::jsonb) from (
      select (lvl / 5) * 5 as band, sum((d->>'n')::numeric) as k, sum((d->>'window_s')::numeric) as w
        from metrics.events where type = 'kills' and floor > 0 and (p_ver is null or ver = p_ver) group by 1) q where w > 0),
    -- early game (floors 1-10): death rate per game version and per day
    'early_by_ver', (select coalesce(jsonb_agg(jsonb_build_object('ver', ver, 'entries', entries, 'deaths', deaths) order by ver), '[]'::jsonb) from (
      select ver, count(*) filter (where type = 'floor_enter') as entries, count(*) filter (where type = 'death') as deaths
        from metrics.events where type in ('floor_enter', 'death') and floor between 1 and 10 group by ver) q),
    'early_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'entries', entries, 'deaths', deaths) order by day), '[]'::jsonb) from (
      select to_char(ts at time zone 'America/Detroit', 'YYYY-MM-DD') as day, count(*) filter (where type = 'floor_enter') as entries, count(*) filter (where type = 'death') as deaths
        from metrics.events where type in ('floor_enter', 'death') and floor between 1 and 10 and ts > now() - interval '30 days' and (p_ver is null or ver = p_ver) group by 1) q),
    -- boss wall
    'bosses', (select coalesce(jsonb_agg(jsonb_build_object('boss', boss, 'kills', n, 'median_ttk_s', med) order by n desc), '[]'::jsonb) from (
      select d->>'boss' as boss, count(*) as n,
             percentile_cont(0.5) within group (order by (d->>'ttk_s')::numeric) filter (where jsonb_typeof(d->'ttk_s') = 'number') as med
        from metrics.events where type = 'boss_kill' and (p_ver is null or ver = p_ver) group by 1 limit 40) q)
  );
end;
$$;

-- ------------------------------------------------------------------ the API: thin SECURITY INVOKER wrappers in public
create function public.redeem_invite(p_code text, p_nickname text, p_device text) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.redeem_invite(p_code, p_nickname, p_device) $$;
create function public.whoami(p_key text) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.whoami(p_key) $$;
create function public.rename_player(p_key text, p_nickname text) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.rename_player(p_key, p_nickname) $$;
create function public.delete_my_data(p_key text) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.delete_my_data(p_key) $$;
create function public.ingest_events(p_key text, p_events jsonb) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.ingest_events(p_key, p_events) $$;
create function public.admin_overview(p_key text, p_ver text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_overview(p_key, p_ver) $$;
create function public.admin_players(p_key text, p_ver text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_players(p_key, p_ver) $$;
create function public.admin_hero(p_key text, p_player uuid, p_hid text) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_hero(p_key, p_player, p_hid) $$;
create function public.admin_balance(p_key text, p_ver text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_balance(p_key, p_ver) $$;

-- grants: nothing by default; only the nine entry points, for the API roles
revoke all on function metrics.hash(text), metrics.clean_nick(text), metrics.nick_ok(text), metrics.player_by_key(text) from public, anon, authenticated;
revoke all on function
  metrics.redeem_invite(text, text, text), metrics.whoami(text), metrics.rename_player(text, text), metrics.delete_my_data(text),
  metrics.ingest_events(text, jsonb), metrics.admin_overview(text, text), metrics.admin_players(text, text),
  metrics.admin_hero(text, uuid, text), metrics.admin_balance(text, text)
  from public, anon, authenticated;
grant execute on function
  metrics.redeem_invite(text, text, text), metrics.whoami(text), metrics.rename_player(text, text), metrics.delete_my_data(text),
  metrics.ingest_events(text, jsonb), metrics.admin_overview(text, text), metrics.admin_players(text, text),
  metrics.admin_hero(text, uuid, text), metrics.admin_balance(text, text)
  to anon, authenticated;
revoke all on function
  public.redeem_invite(text, text, text), public.whoami(text), public.rename_player(text, text), public.delete_my_data(text),
  public.ingest_events(text, jsonb), public.admin_overview(text, text), public.admin_players(text, text),
  public.admin_hero(text, uuid, text), public.admin_balance(text, text)
  from public;
grant execute on function
  public.redeem_invite(text, text, text), public.whoami(text), public.rename_player(text, text), public.delete_my_data(text),
  public.ingest_events(text, jsonb), public.admin_overview(text, text), public.admin_players(text, text),
  public.admin_hero(text, uuid, text), public.admin_balance(text, text)
  to anon, authenticated;
