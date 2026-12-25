import { neon } from "@neondatabase/serverless";

/** Query function for the live database, or null when none is configured (plain local dev). */
export const getSql = () => (process.env.DATABASE_URL ? neon(process.env.DATABASE_URL) : null);
