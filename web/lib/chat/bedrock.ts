// One streamed model call through Bedrock's ConverseStream API. Server only.
import { EventStreamCodec } from "@smithy/core/event-streams";
import { fromUtf8, toUtf8 } from "@smithy/core/serde";
import { postToBedrock, type Credentials } from "./aws";
import { MAX_OUTPUT_TOKENS, MODEL_ID } from "./config";
import type { Turn } from "./types";

export interface ModelRequest {
  system: string;
  /** Alternating user / assistant messages, ending with the user's. */
  messages: Turn[];
}

/** Yields the words of the answer as they arrive. */
export type CallModel = (request: ModelRequest) => AsyncIterable<string>;

const TIMEOUT_MS = 30_000;
const MAX_FRAME = 1_000_000;
const codec = new EventStreamCodec(toUtf8, fromUtf8);

/** Splits AWS's binary event stream into its messages. */
export async function* eventFrames(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  let buffer = new Uint8Array(0);
  try {
    while (true) {
      while (buffer.length >= 4) {
        const length = new DataView(buffer.buffer, buffer.byteOffset, 4).getUint32(0);
        if (length < 16 || length > MAX_FRAME) throw new Error("bad event stream frame");
        if (buffer.length < length) break;
        const message = codec.decode(buffer.subarray(0, length));
        buffer = buffer.slice(length);
        const header = (name: string) => String(message.headers[name]?.value ?? "");
        yield {
          messageType: header(":message-type"),
          eventType: header(":event-type") || header(":exception-type"),
          body: toUtf8(message.body),
        };
      }
      const { done, value } = await reader.read();
      if (done) break;
      const joined = new Uint8Array(buffer.length + value.length);
      joined.set(buffer);
      joined.set(value, buffer.length);
      buffer = joined;
    }
    if (buffer.length) throw new Error("event stream was cut off");
  } finally {
    reader.cancel().catch(() => {}); // stop the model if nobody is reading any more
  }
}

export function converseBody({ system, messages }: ModelRequest) {
  return {
    system: [{ text: system }],
    messages: messages.map(m => ({ role: m.role, content: [{ text: m.text }] })),
    inferenceConfig: { maxTokens: MAX_OUTPUT_TOKENS, temperature: 0.2 },
    // gpt-oss reasons before answering; "low" keeps that (billed) part short.
    ...(MODEL_ID.startsWith("openai.gpt-oss") ? { additionalModelRequestFields: { reasoning_effort: "low" } } : {}),
  };
}

export async function* converseStream(
  credentials: Credentials,
  request: ModelRequest,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await postToBedrock(
    credentials,
    `/model/${encodeURIComponent(MODEL_ID)}/converse-stream`,
    JSON.stringify(converseBody(request)),
    signal ? AbortSignal.any([signal, timeout]) : timeout,
  );
  if (!response.ok || !response.body) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    throw new Error(`Bedrock returned ${response.status} ${detail}`);
  }

  let stopped = false;
  for await (const frame of eventFrames(response.body)) {
    if (frame.messageType !== "event") throw new Error(`Bedrock stream error: ${frame.eventType}`);
    const data = JSON.parse(frame.body || "{}");
    if (frame.eventType === "contentBlockDelta") {
      // `delta.reasoningContent` is the model thinking aloud; visitors only get the text.
      if (typeof data.delta?.text === "string") yield data.delta.text;
    } else if (frame.eventType === "messageStop") {
      stopped = true;
    } else if (frame.eventType === "metadata" && data.usage) {
      console.log(`[chat] tokens in=${data.usage.inputTokens} out=${data.usage.outputTokens}`);
    }
  }
  if (!stopped) throw new Error("Bedrock stream ended early");
}
