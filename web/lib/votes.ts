import type { NeonQueryFunction } from "@neondatabase/serverless";

export type Vote = "up" | "down";
export const isVote = (v: unknown): v is Vote => v === "up" || v === "down";

/**
 * Saves a tap on Yes or No and returns the new totals. `previous` is what this visitor had
 * chosen before: that vote is taken back first, and tapping the same answer again only
 * takes it back. Votes are anonymous, so the newest matching one stands in for theirs.
 */
export async function saveVote(sql: NeonQueryFunction<false, false>, placeId: string, vote: Vote, previous: Vote | null) {
  const results = await sql.transaction([
    sql`
      DELETE FROM restaurant_feedback WHERE id = (
        SELECT id FROM restaurant_feedback
        WHERE place_id = ${placeId} AND vote = ${previous ?? ""}
        ORDER BY id DESC LIMIT 1 FOR UPDATE SKIP LOCKED
      )`,
    sql`INSERT INTO restaurant_feedback (place_id, vote) SELECT ${placeId}, ${vote} WHERE ${previous !== vote}::boolean`,
    sql`
      SELECT count(*) FILTER (WHERE vote = 'up')::int AS up, count(*) FILTER (WHERE vote = 'down')::int AS down
      FROM restaurant_feedback WHERE place_id = ${placeId}`,
  ]);
  const { up, down } = results[2][0] as { up: number; down: number };
  return { up, down };
}
