import { NextRequest } from "next/server";
import { adminJson, periodDays, withAdmin } from "@/lib/admin-api";

/** Votes per restaurant (all time, with the period's share) and per day for the last `days` days. */
export const GET = (req: NextRequest) => withAdmin(req, async sql => {
  const days = periodDays(req);
  const [restaurants, daily] = await Promise.all([
    sql`
      SELECT f.place_id, r.name, r.address, r.state, r.buffet_score, r.buffet_schedule, r.is_buffet, r.verified,
             count(*) FILTER (WHERE f.vote = 'up')::int AS up_votes,
             count(*) FILTER (WHERE f.vote = 'down')::int AS down_votes,
             count(*) FILTER (WHERE f.vote = 'up' AND f.recent)::int AS up_recent,
             count(*) FILTER (WHERE f.vote = 'down' AND f.recent)::int AS down_recent,
             max(f.created_at) AS last_vote_at
      FROM (
        SELECT *, (created_at AT TIME ZONE 'America/New_York')::date > (now() AT TIME ZONE 'America/New_York')::date - ${days}::int AS recent
        FROM restaurant_feedback
      ) f
      LEFT JOIN restaurants r ON r.place_id = f.place_id
      GROUP BY f.place_id, r.id
      ORDER BY down_votes DESC, last_vote_at DESC
      LIMIT 1000
    `,
    sql`
      SELECT d.day::date::text AS day,
             count(f.id) FILTER (WHERE f.vote = 'up')::int AS up,
             count(f.id) FILTER (WHERE f.vote = 'down')::int AS down
      FROM generate_series(
        (now() AT TIME ZONE 'America/New_York')::date - ${days - 1}::int, (now() AT TIME ZONE 'America/New_York')::date, interval '1 day'
      ) AS d(day)
      LEFT JOIN restaurant_feedback f ON (f.created_at AT TIME ZONE 'America/New_York')::date = d.day::date
      GROUP BY d.day ORDER BY d.day
    `,
  ]);
  return adminJson({ days, restaurants, daily });
});
