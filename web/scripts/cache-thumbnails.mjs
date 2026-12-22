// Saves one photo per buffet into the public "thumbnails" bucket (Neon Object Storage),
// so showing it no longer calls Google. data/thumbs.json lists what is saved.
//
//   npm run thumbs                 shows what is left and the cost; sends nothing to Google
//   npm run thumbs -- --max 20     downloads at most 20 photos
//
// Needs Node 22, and in web/.env.local: GOOGLE_PLACES_API_KEY plus the AWS_* storage
// variables from `neon env pull`.
// Each restaurant takes one photo request ($7 per 1,000 after 1,000 free a month). The
// current photo name is looked up first (free, but with its own daily quota). The names in
// data/ often expire, so they are not used: each failed try would spend a request.
// Images are stored as WebP. Saved restaurants are skipped, so it is
// safe to run again. It waits out a per-minute limit; it stops at --max, on any other 403
// or 429 (or five waits without progress), or if an upload fails. A photo stays in .thumbs-cache/ until it is uploaded, so it is never
// paid for twice.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WIDTH = 600; // sharp on retina cards; Google charges the same for any width
const MAX_FAILURES_IN_A_ROW = 5;

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(web, "data");
const cacheDir = path.join(web, ".thumbs-cache");
const BUCKET = "thumbnails";
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const manifestPath = path.join(dataDir, "thumbs.json");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function readMax(args) {
  if (args.length === 0) return 0;
  const n = Number(args[1]);
  if (args[0] !== "--max" || args.length !== 2 || !Number.isInteger(n) || n < 1) {
    fail("Usage: npm run thumbs -- --max <number of photos>");
  }
  return n;
}

/** Buffets that have photos, best first, so a partial run covers the most visible ones. */
function buffetsWithPhotos() {
  const byId = new Map();
  for (const file of readdirSync(dataDir).filter(f => f.endsWith("_buffets.json"))) {
    for (const r of JSON.parse(readFileSync(path.join(dataDir, file), "utf8"))) {
      if (/^[A-Za-z0-9_-]{10,255}$/.test(r.place_id) && r.photo_refs?.length) byId.set(r.place_id, r);
    }
  }
  return [...byId.values()].sort(
    (a, b) => (b.buffet_score ?? 0) - (a.buffet_score ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0),
  );
}

/** Writes through a temporary file so an interrupted run never leaves half a file. */
function writeSafely(file, contents) {
  writeFileSync(`${file}.tmp`, contents);
  renameSync(`${file}.tmp`, file);
}

function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (bytes.subarray(1, 4).toString() === "PNG") return "png";
  if (bytes.subarray(8, 12).toString() === "WEBP") return "webp";
  return null;
}

class Refused extends Error {}

async function google(url, key, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20_000) });
  if (res.status === 403 || res.status === 429) {
    const body = (await res.text().catch(() => "")).replaceAll(key, "<key>").replace(/\s+/g, " ");
    throw new Refused(`Google answered ${res.status}: ${body.slice(0, 500)}`);
  }
  if (!res.ok) throw new Error(`Google answered ${res.status}`);
  return res;
}

const max = readMax(process.argv.slice(2));
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const all = buffetsWithPhotos();
const todo = all.filter(r => !manifest[r.place_id]);

console.log(`${all.length} buffets have photos; ${all.length - todo.length} saved, ${todo.length} to go.`);

if (!max) {
  const dollars = n => `$${((n * 7) / 1000).toFixed(2)}`;
  console.log(
    `Downloading the rest costs between ${dollars(Math.max(todo.length - 1000, 0))} and ${dollars(todo.length)}, ` +
      "depending on how much of this month's 1,000 free photos is left.",
  );
  console.log("Nothing was sent to Google. To download, add: -- --max <number>");
  process.exit(0);
}

const key = process.env.GOOGLE_PLACES_API_KEY;
if (!key) fail("GOOGLE_PLACES_API_KEY is not set. Add the server key to web/.env.local.");
if (!process.env.AWS_ENDPOINT_URL_S3 || !process.env.AWS_SECRET_ACCESS_KEY) {
  fail("Storage variables are missing. Run `neon env pull` in web/.");
}
mkdirSync(cacheDir, { recursive: true });

const { Files } = await import("files-sdk");
const { neon } = await import("files-sdk/neon");
const bucket = new Files({ adapter: neon({ bucket: BUCKET }) });
try {
  await bucket.list({ limit: 1 }); // find storage problems before paying for any photo
} catch (err) {
  fail(`Cannot reach the ${BUCKET} bucket: ${err.message}`);
}

class UploadFailed extends Error {}

const sharp = await import("sharp").then(m => m.default, () => null);

/** WebP at the same size is about half the bytes. Keeps the original if that isn't possible. */
async function compress(bytes, ext) {
  if (!sharp) return { bytes, ext };
  try {
    const smaller = await sharp(bytes).webp({ quality: 75 }).toBuffer();
    return smaller.length < bytes.length ? { bytes: smaller, ext: "webp" } : { bytes, ext };
  } catch {
    return { bytes, ext };
  }
}

/** Uploads under a name that changes with the content, so it can be cached forever. */
async function publish(placeId, original, originalExt, author) {
  const { bytes, ext } = await compress(original, originalExt);
  const name = `${placeId}-${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}.${ext}`;
  try {
    await bucket.upload(name, bytes, {
      contentType: TYPES[ext],
      cacheControl: "public, max-age=31536000, immutable",
    });
  } catch (err) {
    throw new UploadFailed(err.message);
  }
  manifest[placeId] = { src: `/thumbs/${name}`, by: author?.displayName, byUrl: author?.uri };
  writeSafely(manifestPath, `${JSON.stringify(manifest, null, 1)}\n`);
}

/** A photo that was downloaded earlier but not uploaded. */
function cached(placeId) {
  const meta = path.join(cacheDir, `${placeId}.json`);
  if (!existsSync(meta)) return null;
  const { ext, author } = JSON.parse(readFileSync(meta, "utf8"));
  return { bytes: readFileSync(path.join(cacheDir, `${placeId}.${ext}`)), ext, author };
}

function forget(placeId, ext) {
  unlinkSync(path.join(cacheDir, `${placeId}.${ext}`));
  unlinkSync(path.join(cacheDir, `${placeId}.json`));
}

let requested = 0; // photo requests sent, which is what --max limits
let saved = 0;
let failuresInARow = 0;

async function requestPhoto(name) {
  requested++;
  try {
    return await google(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=${WIDTH}&key=${key}`, key);
  } catch (err) {
    if (err instanceof Refused) requested--; // refused requests are not billed
    throw err;
  }
}

const perMinute = err => err instanceof Refused && /per ?minute/i.test(err.message);
const MAX_WAITS_IN_A_ROW = 5;
let waitsInARow = 0;

async function lookUp(placeId) {
  const list = await google(`https://places.googleapis.com/v1/places/${placeId}`, key, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "photos" },
  });
  return (await list.json()).photos ?? [];
}

for (let i = 0; i < todo.length; i++) {
  const r = todo[i];
  if (requested >= max) break;
  try {
    const earlier = cached(r.place_id);
    if (earlier) {
      await publish(r.place_id, earlier.bytes, earlier.ext, earlier.author);
      forget(r.place_id, earlier.ext);
      saved++;
      continue;
    }
    const found = await lookUp(r.place_id);
    if (!found.length) {
      console.log(`no photo: ${r.name}`);
      continue;
    }
    const name = found[0].name;
    if (!/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(name)) throw new Error("unexpected photo name");
    const author = found[0].authorAttributions?.[0];
    const media = await requestPhoto(name);
    const bytes = Buffer.from(await media.arrayBuffer());
    const ext = imageType(bytes);
    if (!ext) throw new Error("the response was not an image");

    writeSafely(path.join(cacheDir, `${r.place_id}.${ext}`), bytes);
    writeSafely(path.join(cacheDir, `${r.place_id}.json`), JSON.stringify({ ext, author }));
    await publish(r.place_id, bytes, ext, author);
    forget(r.place_id, ext);
    saved++;
    failuresInARow = 0;
    waitsInARow = 0;
    if (saved % 25 === 0) console.log(`${saved} saved...`);
  } catch (err) {
    if (perMinute(err) && waitsInARow < MAX_WAITS_IN_A_ROW) {
      // A per-minute limit clears by itself, so wait and try the same restaurant again.
      if (!waitsInARow) console.log("Google's per-minute limit reached; waiting a minute.");
      waitsInARow++;
      await new Promise(resolve => setTimeout(resolve, 61_000));
      i--;
      continue;
    }
    if (err instanceof Refused || err instanceof UploadFailed) {
      console.error(`Stopped. ${err instanceof UploadFailed ? "Upload failed: " : ""}${err.message}`);
      process.exitCode = 1;
      break;
    }
    console.error(`failed: ${r.name} (${err.message.replaceAll(key, "<key>")})`);
    if (++failuresInARow >= MAX_FAILURES_IN_A_ROW) {
      console.error(`Stopped after ${MAX_FAILURES_IN_A_ROW} failures in a row.`);
      process.exitCode = 1;
      break;
    }
  }
}

console.log(`Done: ${saved} saved from ${requested} photo requests. ${todo.length - saved} still to go.`);
