import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { correctionLines, validateCorrection } from "@/lib/correction-form";

// Until a domain is verified in Resend, onboarding@resend.dev can only write to the
// Resend account's own address. Set CONTACT_FROM_EMAIL once a domain is verified.
const FROM = process.env.CONTACT_FROM_EMAIL || "BuffetFindr <onboarding@resend.dev>";

// Best effort: each server instance counts separately.
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const recent = new Map<string, number[]>();

function tooMany(ip: string): boolean {
  const now = Date.now();
  if (recent.size > 5000) recent.clear();
  const hits = (recent.get(ip) ?? []).filter(t => now - t < WINDOW_MS);
  if (hits.length >= MAX_PER_WINDOW) return true;
  recent.set(ip, [...hits, now]);
  return false;
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (body?.company) return NextResponse.json({ success: true }); // hidden field: only bots fill it in

  const result = validateCorrection(body);
  if ("error" in result) return fail(result.error, 400);
  if (!process.env.RESEND_API_KEY) return fail("Sending from this page isn't available right now.", 503);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  if (tooMany(ip)) return fail("Too many messages. Please try again later.", 429);

  const { form } = result;
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: FROM,
      to: SUPPORT_EMAIL,
      replyTo: form.email,
      subject: `Listing correction: ${form.restaurant} (${form.city})`,
      text: correctionLines(form).join("\n"),
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("[contact] send failed:", err instanceof Error ? err.message : err);
    return fail("We couldn't send your message.", 502);
  }
  return NextResponse.json({ success: true });
}
