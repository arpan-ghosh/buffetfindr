// One streamed model call to Azure (Microsoft Foundry), signed in as the website's managed
// identity by exchanging this project's Vercel OIDC token. No key or client secret is stored
// anywhere. Server only.
import { MAX_OUTPUT_TOKENS } from "./config";
import { ModelError, type ModelRequest } from "./model";

export interface AzureConfig {
  /** https://<resource>.openai.azure.com */
  endpoint: string;
  deployment: string;
  tenantId: string;
  clientId: string;
  /** "" sends none. */
  reasoningEffort: string;
}

const GUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
/** The access token is only ever sent to hosts like these. */
const AZURE_HOST = /^[a-z0-9-]+\.(openai|services\.ai|cognitiveservices)\.azure\.com$/i;
const SCOPE = "https://ai.azure.com/.default";
const TIMEOUT_MS = 30_000;

/** Null unless every setting is present and well formed, which keeps the chat off. */
export function azureConfig(env: Record<string, string | undefined> = process.env): AzureConfig | null {
  const { CHAT_AZURE_ENDPOINT, CHAT_AZURE_DEPLOYMENT, CHAT_AZURE_TENANT_ID, CHAT_AZURE_CLIENT_ID } = env;
  if (!CHAT_AZURE_DEPLOYMENT || !GUID.test(CHAT_AZURE_TENANT_ID ?? "") || !GUID.test(CHAT_AZURE_CLIENT_ID ?? "")) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(CHAT_AZURE_ENDPOINT ?? "");
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.pathname !== "/" || !AZURE_HOST.test(url.hostname)) {
    return null;
  }
  return {
    endpoint: url.origin,
    deployment: CHAT_AZURE_DEPLOYMENT,
    tenantId: CHAT_AZURE_TENANT_ID!,
    clientId: CHAT_AZURE_CLIENT_ID!,
    // Reasoning is billed, so keep it short: gpt-oss can't switch it off, newer GPT models can.
    reasoningEffort:
      env.CHAT_REASONING_EFFORT ??
      (/^gpt-oss/i.test(CHAT_AZURE_DEPLOYMENT) ? "low" : /^gpt-(5\.\d|6)/i.test(CHAT_AZURE_DEPLOYMENT) ? "none" : ""),
  };
}

let cached: { identity: string; token: string; expiresAt: number } | undefined; // per server instance

export async function accessToken(config: AzureConfig, oidcToken: string): Promise<string> {
  const identity = `${config.tenantId}/${config.clientId}`;
  if (cached?.identity === identity && Date.now() < cached.expiresAt - 60_000) return cached.token;

  const response = await fetch(`https://login.microsoftonline.com/${config.tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: config.clientId,
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: oidcToken,
      scope: SCOPE,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) {
    // Only the error codes: descriptions repeat identifiers.
    throw new ModelError("failed", `Azure sign-in failed: ${response.status} ${body.error ?? ""} ${body.error_codes ?? ""}`);
  }
  cached = { identity, token: body.access_token, expiresAt: Date.now() + Number(body.expires_in) * 1000 };
  return cached.token;
}

export function chatBody(config: AzureConfig, { system, messages }: ModelRequest) {
  return {
    model: config.deployment,
    messages: [{ role: "system", content: system }, ...messages.map(m => ({ role: m.role, content: m.text }))],
    stream: true,
    stream_options: { include_usage: true },
    max_completion_tokens: MAX_OUTPUT_TOKENS,
    ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
  };
}

/** The JSON payloads of a server-sent event stream, up to "[DONE]". */
export async function* serverEvents(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += done ? `${decoder.decode()}\n` : decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        yield JSON.parse(data);
      }
      if (done) throw new ModelError("failed", "the model stream was cut off");
      if (buffer.length > 1_000_000) throw new ModelError("failed", "the model stream is malformed");
    }
  } finally {
    reader.cancel().catch(() => {}); // stop the model if nobody is reading any more
  }
}

export async function* streamChat(
  config: AzureConfig,
  token: string,
  request: ModelRequest,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const response = await fetch(`${config.endpoint}/openai/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(chatBody(config, request)),
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok || !response.body) {
    const { error } = await response.json().catch(() => ({ error: undefined }));
    const kind = response.status === 429 ? "busy" : error?.code === "content_filter" ? "refused" : "failed";
    throw new ModelError(kind, `Azure returned ${response.status} ${error?.code ?? ""} ${String(error?.message ?? "").slice(0, 200)}`);
  }

  let finished = "";
  for await (const event of serverEvents(response.body)) {
    if (event.error) throw new ModelError("failed", `Azure stream error ${event.error.code ?? ""}`);
    const choice = event.choices?.[0];
    // gpt-oss sends its thinking as `reasoning_content`; visitors only get `content`.
    if (typeof choice?.delta?.content === "string" && choice.delta.content) yield choice.delta.content;
    if (choice?.finish_reason) finished = choice.finish_reason;
    if (event.usage) console.log(`[chat] tokens in=${event.usage.prompt_tokens} out=${event.usage.completion_tokens}`);
  }
  // Anything else is a partial answer: fail, so that it is shown as cut off and never saved.
  if (finished !== "stop") {
    throw new ModelError(finished === "content_filter" ? "refused" : "failed", `answer ended early: ${finished || "no reason"}`);
  }
}
