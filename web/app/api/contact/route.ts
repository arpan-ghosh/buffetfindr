import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { contactTopic, correctionLines, validateCorrection, type ContactTopic, type CorrectionForm } from "@/lib/correction-form";
import { getSql } from "@/lib/db";

// Messages are saved for the admin inbox first; the email to support is a bonus copy. Success
// means saved, so a failed email never loses a message or worries the visitor.

// Until a domain is verified in Resend, onboarding@resend.dev can only write to the
// Resend account's own address. Set CONTACT_FROM_EMAIL once a domain is verified.
const FROM = process.env.CONTACT_FROM_EMAIL || "BuffetFindr <onboarding@resend.dev>";
const EMAIL_TIMEOUT_MS = 8000;
const MAX_BODY = 20_000;

// Per visitor, best effort: each server instance counts separately, in memory only.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map<string, number[]>();
// Counted in the database, so they hold everywhere.
const MAX_PER_EMAIL_PER_DAY = 10;
const MAX_PER_DAY = 300;

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const hits = (recent.get(ip) ?? []).filter(t => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) return true;
  recent.set(ip, [...hits, now]);
  return false;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

async function sendCopy(form: CorrectionForm, topic: ContactTopic): Promise<"sent" | "failed" | "not_configured"> {
  if (!process.env.RESEND_API_KEY) return "not_configured";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { error } = await Promise.race([
      new Resend(process.env.RESEND_API_KEY).emails.send({
        from: FROM,
        to: SUPPORT_EMAIL,
        replyTo: form.email,
        subject: `${topic === "pilot" ? "Pilot question" : "Listing correction"}: ${form.restaurant} (${form.city})`,
        text: correctionLines(form).join("\n"),
      }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("timed out")), EMAIL_TIMEOUT_MS); }),
    ]);
    if (error) throw new Error(error.message);
    return "sent";
  } catch (err) {
    console.error("[contact] saved, but the email copy failed:", err instanceof Error ? err.message : err);
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  const text = await req.text().catch(() => "");
  if (text.length > MAX_BODY) return fail("That message is too long.", 413);
  let body: Record<string, unknown> | null = null;
  try { body = JSON.parse(text); } catch { /* validated below */ }
  if (body?.company) return NextResponse.json({ success: true }); // hidden field: only bots fill it in

  const result = validateCorrection(body);
  if ("error" in result) return fail(result.error, 400);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return fail("Too many messages. Please try again later.", 429);

  const { form } = result;
  const sql = getSql();
  if (!sql) return fail("Sending from this page isn't available right now.", 503);

  const id = randomUUID();
  try {
    const [counts] = await sql`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE lower(email) = lower(${form.email}))::int AS same_email,
             count(*) FILTER (WHERE lower(email) = lower(${form.email}) AND restaurant = ${form.restaurant} AND city = ${form.city}
               AND person IS NOT DISTINCT FROM ${form.person || null}
               AND buffet IS NOT DISTINCT FROM ${form.buffet || null}
               AND message IS NOT DISTINCT FROM ${form.message || null})::int AS repeats
      FROM contact_messages
      WHERE created_at > now() - interval '24 hours'
    `;
    if (counts.repeats > 0) return NextResponse.json({ success: true }); // sent twice: already saved
    if (counts.same_email >= MAX_PER_EMAIL_PER_DAY || counts.total >= MAX_PER_DAY) {
      return fail("Too many messages. Please try again later.", 429);
    }
    await sql`
      INSERT INTO contact_messages (id, restaurant, city, person, email, buffet, message)
      VALUES (${id}, ${form.restaurant}, ${form.city}, ${form.person || null}, ${form.email}, ${form.buffet || null}, ${form.message || null})
    `;
  } catch (err) {
    console.error("[contact] not saved:", err instanceof Error ? err.message : err);
    return fail("We couldn't send your message.", 503);
  }

  const emailStatus = await sendCopy(form, contactTopic(body));
  if (emailStatus !== "not_configured") {
    await sql`UPDATE contact_messages SET email_status = ${emailStatus} WHERE id = ${id}`.catch(() => {});
  }
  return NextResponse.json({ success: true });
}
