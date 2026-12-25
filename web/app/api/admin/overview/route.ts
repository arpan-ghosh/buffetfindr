import { NextRequest } from "next/server";
import { adminJson, periodDays, withAdmin } from "@/lib/admin-api";

/** What needs attention now, and totals for the last `days` days against the days before. */
export const GET = (req: NextRequest) => withAdmin(req, async sql => {
  const days = periodDays(req);
  const [attention, events, votes, incoming] = await Promise.all([
    sql`
      SELECT
        (SELECT count(*)::int FROM contact_messages WHERE status = 'new') AS new_messages,
        (SELECT count(*)::int FROM contact_messages WHERE status = 'in_progress') AS open_messages,
        (SELECT count(*)::int FROM contact_messages WHERE email_status = 'failed' AND status = 'new') AS email_failures,
        (SELECT count(*)::int FROM restaurant_submissions WHERE COALESCE(status, 'pending') = 'pending') AS pending_submissions,
        (SELECT count(*)::int FROM (
          SELECT f.place_id FROM restaurant_feedback f
          JOIN restaurants r ON r.place_id = f.place_id AND r.is_buffet = true AND r.buffet_schedule IS DISTINCT FROM 'DISCONTINUED'
          GROUP BY f.place_id
          HAVING count(*) FILTER (WHERE f.vote = 'down') >= 2
             AND count(*) FILTER (WHERE f.vote = 'down') >= count(*) FILTER (WHERE f.vote = 'up')
        ) d) AS disputed,
        (SELECT count(*)::int FROM restaurants WHERE is_buffet = true AND buffet_schedule IS DISTINCT FROM 'DISCONTINUED') AS active_buffets,
        (SELECT count(*)::int FROM restaurants WHERE is_buffet = true AND buffet_schedule = 'DISCONTINUED') AS discontinued
    `,
    sql`
      WITH t AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today)
      SELECT event,
             COALESCE(sum(count) FILTER (WHERE day > today - ${days}::int), 0)::int AS now,
             COALESCE(sum(count) FILTER (WHERE day <= today - ${days}::int), 0)::int AS before
      FROM analytics_daily, t
      WHERE day > today - ${days * 2}::int
      GROUP BY event
    `,
    sql`
      WITH t AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today)
      SELECT count(*) FILTER (WHERE vote = 'up' AND d > today - ${days}::int)::int AS up_now,
             count(*) FILTER (WHERE vote = 'down' AND d > today - ${days}::int)::int AS down_now,
             count(*) FILTER (WHERE vote = 'up' AND d <= today - ${days}::int)::int AS up_before,
             count(*) FILTER (WHERE vote = 'down' AND d <= today - ${days}::int)::int AS down_before
      FROM (SELECT vote, (created_at AT TIME ZONE 'America/New_York')::date AS d FROM restaurant_feedback) f, t
      WHERE d > today - ${days * 2}::int
    `,
    sql`
      WITH t AS (SELECT (now() AT TIME ZONE 'America/New_York')::date AS today)
      SELECT kind,
             count(*) FILTER (WHERE d > today - ${days}::int)::int AS now,
             count(*) FILTER (WHERE d <= today - ${days}::int)::int AS before
      FROM (
        SELECT 'messages' AS kind, (created_at AT TIME ZONE 'America/New_York')::date AS d FROM contact_messages WHERE status <> 'spam'
        UNION ALL
        SELECT 'submissions', (submitted_at AT TIME ZONE 'America/New_York')::date FROM restaurant_submissions
      ) x, t
      WHERE d > today - ${days * 2}::int
      GROUP BY kind
    `,
  ]);
  const [since] = await sql`SELECT min(day)::text AS first_day, ((now() AT TIME ZONE 'America/New_York')::date - min(day) + 1)::int AS days_collected FROM analytics_daily`;

  const totals: Record<string, { now: number; before: number }> = {};
  for (const r of [...events.map(e => ({ ...e, kind: e.event })), ...incoming] as { kind: string; now: number; before: number }[]) {
    totals[r.kind] = { now: r.now, before: r.before };
  }
  const v = votes[0];
  totals.votes_up = { now: v.up_now, before: v.up_before };
  totals.votes_down = { now: v.down_now, before: v.down_before };
  return adminJson({ days, attention: attention[0], totals, firstDay: since.first_day, daysCollected: since.days_collected ?? 0 });
});
