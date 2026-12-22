// Copies of Google photos kept in the public "thumbnails" bucket, so each is bought once.
// Saving needs PHOTO_STORE_KEY_ID and PHOTO_STORE_SECRET (the storage keys from
// `neon env pull`; not named AWS_*, which Vercel reserves). Without them nothing is saved.
import { createHash } from "node:crypto";

const STORE = "https://br-round-scene-aptuiqoe.storage.c-7.us-east-1.aws.neon.tech"; // as in next.config.ts
const BUCKET = "thumbnails";
const keyId = process.env.PHOTO_STORE_KEY_ID;
const secret = process.env.PHOTO_STORE_SECRET;

export const canStorePhotos = !!(keyId && secret);

/** One name per Google photo, so asking for one photo can never overwrite another. */
export const photoKey = (placeId: string, ref: string) =>
  `${placeId}-${createHash("sha256").update(ref).digest("hex").slice(0, 12)}.jpg`;

export async function isStored(key: string): Promise<boolean> {
  try {
    const res = await fetch(`${STORE}/${BUCKET}/${key}`, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(2000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** A failure only means the photo is bought again next time, so it is logged, not thrown. */
export async function storePhoto(key: string, bytes: ArrayBuffer, contentType: string) {
  try {
    const { Files } = await import("files-sdk");
    const { neon } = await import("files-sdk/neon");
    const files = new Files({
      adapter: neon({ bucket: BUCKET, endpoint: STORE, region: "us-east-1", accessKeyId: keyId, secretAccessKey: secret }),
    });
    await files.upload(key, new Uint8Array(bytes), { contentType, cacheControl: "public, max-age=2592000" });
  } catch (err) {
    console.warn("[photo] could not save a copy:", err instanceof Error ? err.message : err);
  }
}
