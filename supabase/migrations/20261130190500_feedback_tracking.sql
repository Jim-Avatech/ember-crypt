-- v1.20: close the loop on feedback. Every bug / idea gets logged (in-game, from chat, from Discord) and marked through to
-- resolution: new -> triaged (daily digest) -> planned (approved) -> fixed (with the version that shipped it) or wontfix.
--   * source        where it came from: in-game (default, the form), chat, discord
--   * triaged_at    set when status becomes 'triaged' (a trigger sets it, so the digest's plain UPDATE needs nothing extra)
--   * fixed_in      the release that shipped the fix, e.g. 'v1.19'
--   * resolved_at   set when status becomes 'fixed' or 'wontfix' (same trigger; an explicit value is kept)
-- RLS stays on with no policies and no table grants for anon/authenticated. Reads / triage still go through the admin
-- functions (admin player key) or the project owner's SQL; admin_feedback returns the new columns and admin_feedback_set
-- can set fixed_in.

alter table public.feedback
  add column source      text default 'in-game' check (source in ('in-game', 'chat', 'discord')),
  add column triaged_at  timestamptz,
  add column fixed_in    text check (fixed_in is null or fixed_in ~ '^v[0-9]+(\.[0-9]+)+$'),
  add column resolved_at timestamptz;
create index feedback_source_idx on public.feedback (source, created_at desc);

create function public.feedback_stamp() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  if new.status = 'triaged' and new.triaged_at is null then new.triaged_at := now(); end if;
  if new.status in ('fixed', 'wontfix') and new.resolved_at is null then new.resolved_at := now(); end if;
  return new;
end;
$$;
create trigger feedback_stamp_trg before insert or update on public.feedback
  for each row execute function public.feedback_stamp();
revoke all on function public.feedback_stamp() from public, anon, authenticated;

create or replace function metrics.admin_feedback(p_key text, p_status text default null, p_limit int default 200) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key);
begin
  if v_pl.id is null or not coalesce(v_pl.is_admin, false) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object(
    'ok', true,
    'counts', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from public.feedback group by status) c),
    'items', (select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb) from (
      select id, created_at, client_ts, category, message, status, reply, replied_at, player_id, nickname, device, ver, cls, lvl, floor, context,
             source, triaged_at, fixed_in, resolved_at
        from public.feedback
       where (p_status is null or p_status = '' or status = p_status)
       order by created_at desc
       limit greatest(1, least(coalesce(p_limit, 200), 500))) r)
  );
end;
$$;

-- admin_feedback_set gains p_fixed_in: new signature, so the old one goes
drop function public.admin_feedback_set(text, uuid, text, text);
drop function metrics.admin_feedback_set(text, uuid, text, text);
create function metrics.admin_feedback_set(p_key text, p_id uuid, p_status text, p_reply text default null, p_fixed_in text default null) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_pl metrics.players := metrics.player_by_key(p_key); v_rows int;
begin
  if v_pl.id is null or not coalesce(v_pl.is_admin, false) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  if p_status is not null and p_status not in ('new', 'triaged', 'planned', 'fixed', 'wontfix') then
    return jsonb_build_object('ok', false, 'error', 'bad_status');
  end if;
  if p_reply is not null and char_length(p_reply) > 1000 then return jsonb_build_object('ok', false, 'error', 'bad_reply'); end if;
  if p_fixed_in is not null and p_fixed_in <> '' and p_fixed_in !~ '^v[0-9]+(\.[0-9]+)+$' then return jsonb_build_object('ok', false, 'error', 'bad_version'); end if;
  update public.feedback
     set status = coalesce(p_status, status),
         reply = case when p_reply is null then reply else nullif(btrim(p_reply), '') end,
         replied_at = case when p_reply is null then replied_at when btrim(p_reply) = '' then null else now() end,
         fixed_in = case when p_fixed_in is null then fixed_in else nullif(btrim(p_fixed_in), '') end
   where id = p_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  return jsonb_build_object('ok', true);
end;
$$;
create function public.admin_feedback_set(p_key text, p_id uuid, p_status text, p_reply text default null, p_fixed_in text default null) returns jsonb
language sql security invoker set search_path = '' as $$ select metrics.admin_feedback_set(p_key, p_id, p_status, p_reply, p_fixed_in) $$;
revoke all on function metrics.admin_feedback_set(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function metrics.admin_feedback_set(text, uuid, text, text, text) to anon, authenticated;
revoke all on function public.admin_feedback_set(text, uuid, text, text, text) from public;
grant execute on function public.admin_feedback_set(text, uuid, text, text, text) to anon, authenticated;
