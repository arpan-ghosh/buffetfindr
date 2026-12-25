// Settings for the restaurant chat. Server only.

/** The only AWS account the chat may use. A role in any other account is refused. */
export const AWS_ACCOUNT = "652185430563";
export const AWS_REGION = "us-east-1";

/** Cheapest open-weight model on Bedrock that fits; infra/chat/chat.yaml grants this one only. */
export const MODEL_ID = process.env.CHAT_MODEL_ID || "openai.gpt-oss-20b-1:0";

export const MAX_QUESTION = 300;
/** Earlier messages sent with a follow-up question, and how much of each. */
export const MAX_HISTORY = 4;
export const MAX_HISTORY_CHARS = 600;
/** Output cap per model call. gpt-oss counts its reasoning against this too. */
export const MAX_OUTPUT_TOKENS = 700;

/** How long text read from a restaurant's own website is kept, then read again. */
export const SITE_FACT_DAYS = 14;
/** A website that could not be read is left alone this long. */
export const SITE_RETRY_HOURS = 24;
export const ANSWER_CACHE_DAYS = 7;

/** A typo in a cap switches that thing off; it never leaves it uncapped. */
function cap(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** Caps counted in the database, per UTC day and month. Set any to 0 to switch it off. */
export function limits() {
  return {
    dailyCalls: cap("CHAT_DAILY_CALLS", 200),
    monthlyCalls: cap("CHAT_MONTHLY_CALLS", 3000),
    dailySearches: cap("CHAT_DAILY_SEARCHES", 30),
    monthlySearches: cap("CHAT_MONTHLY_SEARCHES", 500),
    dailySiteReads: cap("CHAT_DAILY_SITE_READS", 200),
    monthlySiteReads: cap("CHAT_MONTHLY_SITE_READS", 3000),
    /** Per visitor, per day. */
    visitorQuestions: cap("CHAT_VISITOR_DAILY_QUESTIONS", 30),
    visitorWarms: cap("CHAT_VISITOR_DAILY_WARMS", 60),
  };
}

export type Limits = ReturnType<typeof limits>;
