/** Fields of the two /for-restaurants forms (corrections and the pilot), shared by the page and /api/contact. */
export const CORRECTION_FIELDS = {
  restaurant: { label: "Restaurant name", max: 120, required: true },
  city: { label: "City, state or province, and country", max: 120, required: true },
  person: { label: "Your name and role", max: 120, required: false },
  email: { label: "Your email", max: 200, required: true },
  buffet: { label: "Buffet days, hours and price", max: 300, required: false },
  message: { label: "What should we fix or add?", max: 2000, required: false },
} as const;

export type CorrectionField = keyof typeof CORRECTION_FIELDS;
export type CorrectionForm = Record<CorrectionField, string>;

export type ContactTopic = "correction" | "pilot";
export const contactTopic = (body: unknown): ContactTopic =>
  (body as { topic?: unknown } | null)?.topic === "pilot" ? "pilot" : "correction";

/** Starts every saved pilot message, so it stands out in the admin inbox. */
export const PILOT_NOTE = "Asked about the free 60-day sponsored pilot.";
export const PILOT_MESSAGE_LABEL = "Anything you'd like to ask?";

const KEYS = Object.keys(CORRECTION_FIELDS) as CorrectionField[];

export function validateCorrection(body: unknown): { form: CorrectionForm } | { error: string } {
  const input = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const form = {} as CorrectionForm;
  for (const key of KEYS) {
    const { label, max, required } = CORRECTION_FIELDS[key];
    let value = typeof input[key] === "string" ? (input[key] as string).trim() : "";
    if (key !== "message") value = value.replace(/\s+/g, " "); // keeps line breaks out of the subject
    if (required && !value) return { error: `${label} is required.` };
    if (value.length > max) return { error: `${label} is too long.` };
    form[key] = value;
  }
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(form.email)) return { error: "Please enter a valid email address." };
  if (contactTopic(body) === "pilot") form.message = [PILOT_NOTE, form.message].filter(Boolean).join("\n\n");
  if (!form.buffet && !form.message) return { error: "Please tell us what to fix or add." };
  return { form };
}

export function correctionLines(form: CorrectionForm): string[] {
  const pilot = form.message.startsWith(PILOT_NOTE);
  return KEYS.filter(k => form[k]).map(k => (k === "message" && pilot ? form[k] : `${CORRECTION_FIELDS[k].label}: ${form[k]}`));
}
