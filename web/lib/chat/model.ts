// The one thing the chat asks of a model provider. azure.ts implements it; an Amazon Bedrock
// implementation is in the git history.
import type { Turn } from "./types";

export interface ModelRequest {
  system: string;
  /** Alternating user / assistant messages, ending with the user's. */
  messages: Turn[];
}

/** Yields the words of the answer as they arrive. */
export type CallModel = (request: ModelRequest) => AsyncIterable<string>;

export class ModelError extends Error {
  name = "ModelError";
  constructor(
    public kind: "busy" | "refused" | "failed",
    message: string,
  ) {
    super(message);
  }
}
