/** The row of `restaurants` the chat reads. It is Google Places content: never copy it elsewhere. */
export interface Listing {
  place_id: string;
  name: string;
  address: string | null;
  state: string | null;
  phone: string | null;
  website: string | null;
  rating: number | null;
  review_count: number | null;
  price_level: string | null;
  business_status: string | null;
  hours: string[] | null;
  buffet_schedule: string | null;
  is_buffet: boolean | null;
  buffet_confidence: string | null;
}

export type SourceType = "website" | "search";

/** A page or search result, as fetched. */
export interface Page {
  url: string;
  title: string;
  content: string;
}

/** A page held in the knowledge store. */
export interface Fact extends Page {
  source_type: SourceType;
  fetched_at: string;
  expires_at: string;
}

/** What the visitor is told an answer came from. */
export interface ChatSource {
  label: string;
  url?: string;
}

export interface Turn {
  role: "user" | "assistant";
  text: string;
}
