-- v1.11: nickname only, dashboard open to every player.
--   * join_player(nickname, device): creates the player (or re-keys this device's player) with no invite code. The invite table
--     and redeem_invite stay in place but unused. New players are throttled (30 per 10 minutes, whole project).
--   * the four admin_* reads now only need a valid player key; metrics.can_view() is the single place a permission can be
--     added later (is_admin stays in the schema, unused for reads, and is never set by a client).
--   * write isolation is unchanged: ingest_events / rename_player / delete_my_data only ever touch the caller's own rows.
-- Same attributes as before: SECURITY DEFINER in the private `metrics` schema with an empty search_path; the API only sees
-- the SECURITY INVOKER wrappers in `public`.

create function metrics.can_view(p metrics.players) returns boolean
language sql stable set search_path = ''
as $$ select p.id is not null $$;
revoke all on function metrics.can_view(metrics.players) from public, anon, authenticated;

create function metrics.join_player(p_nickname text, p_device text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_nick text := metrics.clean_nick(p_nickname);
  v_pl   metrics.players;
  v_key  text;
begin
  if not metrics.nick_ok(v_nick) then
    return jsonb_build_object('ok', false, 'error', 'bad_nickname');
  end if;
  if p_device is null or char_length(p_device) not between 6 and 64 or p_device !~ '^[A-Za-z0-9_-]+$' then
    return jsonb_build_object('ok', false, 'error', 'bad_device');
  end if;
  v_key := encode(extensions.gen_random_bytes(24), 'hex');
  select * into v_pl from metrics.players where device = p_device;
  if found then
    -- this device already has a player: a fresh key (recovers a lost one) and a new nickname if asked
    if exists (select 1 from metrics.players where nickname_key = lower(v_nick) and id <> v_pl.id) then
      return jsonb_build_object('ok', false, 'error', 'nickname_taken');
    end if;
    update metrics.players
       set key_hash = metrics.hash(v_key), nickname = v_nick, nickname_key = lower(v_nick), last_seen = now()
     where id = v_pl.id
     returning * into v_pl;
  else
    if (select count(*) from metrics.players where created_at > now() - interval '10 minutes') >= 30 then
      return jsonb_build_object('ok', false, 'error', 'too_many_attempts');
    end if;
    if exists (select 1 from metrics.players where nickname_key = lower(v_nick)) then
      return jsonb_build_object('ok', false, 'error', 'nickname_taken');
    end if;
    begin
      insert into metrics.players (nickname, nickname_key, key_hash, device)
      values (v_nick, lower(v_nick), metrics.hash(v_key), p_device)
      returning * into v_pl;
    exception when unique_violation then
      return jsonb_build_object('ok', false, 'error', 'nickname_taken');
    end;
  end if;
  return jsonb_build_object('ok', true, 'player', v_pl.id, 'key', v_key, 'nickname', v_pl.nickname);
end;
$$;

create function public.join_player(p_nickname text, p_device text) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.join_player(p_nickname, p_device) $$;

revoke all on function metrics.join_player(text, text) from public, anon, authenticated;
grant execute on function metrics.join_player(text, text) to anon, authenticated;
revoke all on function public.join_player(text, text) from public;
grant execute on function public.join_player(text, text) to anon, authenticated;


create or replace function metrics.admin_overview(p_key text, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl metrics.players := metrics.player_by_key(p_key);
  v_today text := to_char(now() at time zone 'America/Detroit', 'YYYY-MM-DD');
  r jsonb;
begin
  if v_pl.id is not null then update metrics.players set last_seen = now() where id = v_pl.id; end if;
  if v_pl.id is null or not metrics.can_view(v_pl) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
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

create or replace function metrics.admin_players(p_key text, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl metrics.players := metrics.player_by_key(p_key);
  v_today text := to_char(now() at time zone 'America/Detroit', 'YYYY-MM-DD');
begin
  if v_pl.id is not null then update metrics.players set last_seen = now() where id = v_pl.id; end if;
  if v_pl.id is null or not metrics.can_view(v_pl) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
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

create or replace function metrics.admin_hero(p_key text, p_player uuid, p_hid text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_pl metrics.players := metrics.player_by_key(p_key);
  h metrics.heroes;
begin
  if v_pl.id is not null then update metrics.players set last_seen = now() where id = v_pl.id; end if;
  if v_pl.id is null or not metrics.can_view(v_pl) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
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

create or replace function metrics.admin_balance(p_key text, p_ver text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is not null then update metrics.players set last_seen = now() where id = v_pl.id; end if;
  if v_pl.id is null or not metrics.can_view(v_pl) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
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
