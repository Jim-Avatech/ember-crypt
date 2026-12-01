# Feedback triage: how a daily digest reads the `feedback` table

Spec only. No routine exists yet; this is what one would do. Project `jruamgtlxpvrjaclmgct`, table `public.feedback`
(migration `supabase/migrations/20261130180000_feedback.sql`).

## Access

- The table has RLS on, no policies, and no grants for `anon` / `authenticated`: the game can only add reports through
  `submit_feedback()`. Reading is done as an admin (the `pangolin` player, `metrics.players.is_admin`) or with the
  service role by the project owner, from a trusted place, never the game or a client.
- The digest should read through SQL (Supabase `execute_sql` / the SQL editor) and write status changes with a plain
  `update`. The in-game dashboard (`#/admin` → Feedback) uses `admin_feedback()` / `admin_feedback_set()`.
- Never print a player key, `key_hash`, or the `device` id in a digest. A nickname is fine; the `device` column is only for
  telling duplicates apart.

## The query (new reports since the last digest, newest first)

```sql
select id, created_at, category, message, nickname, ver, cls, lvl, floor,
       context->>'where'                       as where_,
       (context->>'act')::int                  as act,
       (context->>'level')::int                as level_in_act,
       (context->>'tower_floor')::int          as tower_floor,
       context->'death'                        as death,
       context->>'life'                        as life,
       context->'skills'                       as skills,
       context->'gear'                         as gear,
       device
  from public.feedback
 where status = 'new'
   and created_at > now() - interval '24 hours'      -- or: > the last digest's run time
 order by created_at desc
 limit 200;
```

Counts for the header line:

```sql
select category, status, count(*) from public.feedback
 where created_at > now() - interval '7 days' group by 1, 2 order by 1, 2;
```

## Fields to use

| Field | Use |
| --- | --- |
| `category` | `bug`, `balance`, `idea`, `other`: the digest's sections, in that order |
| `message` | the player's words (max 1000 chars): quote it, lightly trimmed, never rewrite it |
| `nickname` / `device` | who: `nickname`, else "anonymous". `device` only for duplicate grouping |
| `ver` | the game version. Flag reports from an older version than the live one ("may be fixed") |
| `cls`, `lvl`, `floor` | hero class, level, floor (0 = town) |
| `context.where` | `town` / `dungeon` / `tower`; with `act`, `level`, `tower_floor` for the place |
| `context.death` | `{cause, cause_name, boss, elem, dot, ago_s}` of the latest death. `ago_s` under ~120 means the report is about that death |
| `context.life`, `mana` | `cur/max` at the moment they pressed Report |
| `context.gear`, `skills` | one line each (slot → "name (quality, ilvl)", "Skill Lnn") |
| `context.recent` | the last ~30 moments, `[{s: seconds ago, type, ...}]`: read when a bug report is unclear |
| `context.device` | `ua`, screen and viewport size: for "only on iPhone / small screens" bugs |
| `status`, `reply` | `new` → `triaged` → `planned` / `fixed` / `wontfix`; `reply` is kept for a later "thanks" message |

## Grouping duplicates

Do it in two passes, cheap first:

1. **Same place:** group balance and bug reports by `(category, floor, context->'death'->>'cause_name')` (deaths) or
   `(category, floor)`. Three or more in a group is one theme: "Cave Brute, floor 8: 5 reports, classes sorceress ×3, amazon ×2".
2. **Same words:** within a category, lower-case the `message`, strip punctuation, and compare the sets of words longer than
   3 letters. Two reports that share most of their key words (Jaccard 0.5 or more) are duplicates; keep the earliest as the
   head. A model can do this step better than SQL: send it the short list of `(id, category, floor, first 200 chars)` and ask
   it to cluster.
3. The same `device` sending the same text twice is one report. The `id` is already unique per send (a retried send never
   duplicates), so any repeat here is a player pressing Send twice.

Rank a group by: number of distinct devices, then how recent, then `bug` over `balance` over `idea` over `other`.
`balance` reports that mention a death with `ago_s` under 120 and the same `cause_name` strengthen the balance data
(compare with the dashboard's Balance tab for that floor before concluding anything).

## The digest

- **Header:** "N new reports since <time, America/Denver> (bugs b, balance a, ideas i, other o)", then the live version.
- **Per group:** one line (theme, count, who, version spread), a quote of the clearest message, and the one context line that
  matters (floor, class/level, cause of death). Link nothing sensitive.
- **Quiet days:** if there are none, say so in one line, or send nothing.
- **After sending:** mark what was included as `triaged` (a plain `update public.feedback set status = 'triaged' where id = any(...)`)
  so the next digest only sees new ones. Do not change `fixed` / `planned` / `wontfix` automatically, and do not write
  `reply` automatically.
- **Test reports:** the release test report is marked `wontfix` with a reply of "test"; ignore anything with that reply.

## Housekeeping

- Reports of players who use "Delete my data" in Settings are deleted with them (`delete_my_data`).
- Optional, once a quarter: `delete from public.feedback where status in ('fixed','wontfix') and created_at < now() - interval '180 days';`
