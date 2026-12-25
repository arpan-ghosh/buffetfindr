import { NextRequest } from "next/server";
import { adminJson, withAdmin } from "@/lib/admin-api";

// GET    /api/admin/messages            the inbox, newest first
// GET    /api/admin/messages?match=<id> restaurants that look like the one in a message
// PATCH  { id, status?, admin_notes? }
// DELETE { id }                         for spam, or when someone asks us to delete their details

const STATUSES = ["new", "in_progress", "done", "spam"];
const MAX_NOTES = 5000;
const MAX_MESSAGES = 300;

export const GET = (req: NextRequest) => withAdmin(req, async sql => {
  const match = req.nextUrl.searchParams.get("match");
  if (match !== null) {
    const [message] = await sql`SELECT restaurant, city FROM contact_messages WHERE id = ${match}`;
    if (!message) return adminJson({ error: "Message not found." }, 404);
    const town = String(message.city).split(",")[0].trim().replace(/[\\%_]/g, "\\$&");
    const matches = await sql`
      WITH m AS (SELECT regexp_replace(lower(${message.restaurant}::text), '[^[:alnum:]]', '', 'g') AS name),
           r AS (
             SELECT place_id, name, address, is_buffet, regexp_replace(lower(name), '[^[:alnum:]]', '', 'g') AS plain
             FROM restaurants WHERE address ILIKE ${`%${town}%`}
           )
      SELECT r.place_id, r.name, r.address FROM r, m
      WHERE length(m.name) >= 3 AND length(r.plain) >= 3
        AND (strpos(r.plain, m.name) > 0 OR strpos(m.name, r.plain) > 0)
      ORDER BY (r.plain = m.name) DESC, r.is_buffet DESC NULLS LAST, r.name
      LIMIT 3
    `;
    return adminJson({ matches });
  }
  const [messages, counts] = await Promise.all([
    sql`
      SELECT id, restaurant, city, person, email, buffet, message, status, email_status, admin_notes, created_at
      FROM contact_messages
      ORDER BY (status IN ('new', 'in_progress')) DESC, created_at DESC
      LIMIT ${MAX_MESSAGES}
    `,
    sql`SELECT status, count(*)::int AS n FROM contact_messages GROUP BY status`,
  ]);
  return adminJson({ messages, counts: Object.fromEntries(counts.map(c => [c.status, c.n])), limit: MAX_MESSAGES });
});

export const PATCH = (req: NextRequest) => withAdmin(req, async sql => {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const id = typeof body?.id === "string" ? body.id : "";
  const status = body?.status === undefined ? null : body.status;
  const notes = body?.admin_notes === undefined ? null : body.admin_notes;
  if (!id || (status === null && notes === null)) return adminJson({ error: "Nothing to change." }, 400);
  if (status !== null && !STATUSES.includes(status as string)) return adminJson({ error: "Unknown status." }, 400);
  if (notes !== null && (typeof notes !== "string" || notes.length > MAX_NOTES)) {
    return adminJson({ error: `Notes can be up to ${MAX_NOTES} characters.` }, 400);
  }
  const rows = await sql`
    UPDATE contact_messages
    SET status = COALESCE(${status as string | null}::text, status),
        admin_notes = COALESCE(${notes as string | null}::text, admin_notes),
        updated_at = now()
    WHERE id = ${id}
    RETURNING id
  `;
  return rows.length ? adminJson({ ok: true }) : adminJson({ error: "Message not found." }, 404);
});

export const DELETE = (req: NextRequest) => withAdmin(req, async sql => {
  const body = await req.json().catch(() => null) as { id?: unknown } | null;
  if (typeof body?.id !== "string") return adminJson({ error: "Message id required." }, 400);
  const rows = await sql`DELETE FROM contact_messages WHERE id = ${body.id} RETURNING id`;
  return rows.length ? adminJson({ ok: true }) : adminJson({ error: "Message not found." }, 404);
});
