// Short-lived AWS credentials traded for this project's Vercel OIDC token, so no AWS
// keys are stored anywhere. Server only.
import { Sha256 } from "@smithy/core/checksum";
import { SignatureV4 } from "@smithy/signature-v4";
import { AWS_ACCOUNT, AWS_REGION } from "./config";

export interface Credentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  /** Milliseconds since the epoch. */
  expiresAt: number;
}

let cached: Credentials | undefined; // per server instance

export function roleIsInOurAccount(arn: string | undefined): arn is string {
  return new RegExp(`^arn:aws:iam::${AWS_ACCOUNT}:role/[\\w+=,.@/-]+$`).test(arn ?? "");
}

export async function awsCredentials(oidcToken: string): Promise<Credentials> {
  if (cached && Date.now() < cached.expiresAt - 60_000) return cached;

  const roleArn = process.env.CHAT_ROLE_ARN;
  if (!roleIsInOurAccount(roleArn)) throw new Error(`CHAT_ROLE_ARN is not a role in account ${AWS_ACCOUNT}`);

  const response = await fetch(`https://sts.${AWS_REGION}.amazonaws.com/`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      Action: "AssumeRoleWithWebIdentity",
      Version: "2011-06-15",
      RoleArn: roleArn,
      RoleSessionName: "chat",
      DurationSeconds: "900",
      WebIdentityToken: oidcToken,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`AWS sign-in failed with ${response.status}`);
  const found = (await response.json()).AssumeRoleWithWebIdentityResponse.AssumeRoleWithWebIdentityResult
    .Credentials;

  cached = {
    accessKeyId: found.AccessKeyId,
    secretAccessKey: found.SecretAccessKey,
    sessionToken: found.SessionToken,
    expiresAt: typeof found.Expiration === "number" ? found.Expiration * 1000 : Date.parse(found.Expiration),
  };
  return cached;
}

/** A signed POST to a Bedrock runtime path. */
export async function postToBedrock(
  credentials: Credentials,
  path: string,
  body: string,
  signal: AbortSignal,
): Promise<Response> {
  const hostname = `bedrock-runtime.${AWS_REGION}.amazonaws.com`;
  const signer = new SignatureV4({ service: "bedrock", region: AWS_REGION, credentials, sha256: Sha256 });
  const signed = await signer.sign({
    method: "POST",
    protocol: "https:",
    hostname,
    path,
    headers: { host: hostname, "content-type": "application/json" },
    body,
  });
  const headers = { ...signed.headers };
  delete headers.host; // fetch sets it from the URL
  return fetch(`https://${hostname}${path}`, { method: "POST", headers, body, cache: "no-store", signal });
}
