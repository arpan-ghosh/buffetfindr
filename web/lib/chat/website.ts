// Reads a few pages of a restaurant's own website. Server only.
//
// The address comes from the database, so it is treated as hostile: only public hosts,
// checked again at every redirect and at the moment of connecting; small and slow-limited
// downloads; robots.txt respected. What comes back is plain text and is never trusted.
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import type { Page } from "./types";

const AGENT = "BuffetFindrBot";
const USER_AGENT = `${AGENT}/1.0 (+https://www.buffetfindr.com)`;
const MAX_BYTES = 600_000;
const MAX_PAGE_CHARS = 4_000;
const MAX_EXTRA_PAGES = 2;
const MAX_REDIRECTS = 4;
const PAGE_TIMEOUT_MS = 6_000;
const SITE_TIMEOUT_MS = 12_000;

/** Social networks, directories and delivery apps: not the restaurant's own site, and
 *  their terms forbid automated reading. */
const NOT_OWN_SITE =
  /(^|\.)(facebook|instagram|twitter|x|tiktok|youtube|linktr|yelp|tripadvisor|google|goo|doordash|ubereats|grubhub|postmates|seamless|zomato|swiggy|opentable|deliveroo|just-eat|justeat|skipthedishes|foodpanda|beyondmenu|slicelife|menupages|toasttab|clover|chownow)\.[a-z]{2,3}(\.[a-z]{2})?$/i;

// ── Which addresses may be contacted ─────────────────────────────────────────

const blocked = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(address, prefix, "ipv4");

/** Global IPv6 ranges that can tunnel to private IPv4, or are documentation only. */
const blocked6 = new net.BlockList();
blocked6.addSubnet("2001::", 32, "ipv6");
blocked6.addSubnet("2001:db8::", 32, "ipv6");
blocked6.addSubnet("2002::", 16, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  // IPv6: global unicast (2000::/3) only, so loopback, link-local, mapped and NAT64 are out.
  if (family === 6) return /^[23][0-9a-f]{3}:/i.test(address) && !blocked6.check(address, "ipv6");
  return false;
}

/** The URL if it may be fetched: http(s), default port, a named public-looking host. */
export function fetchableUrl(raw: string, base?: URL): URL | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/\.$/, "");
  if (net.isIP(host) || host.startsWith("[") || !host.includes(".")) return null;
  if (/\.(local|localhost|internal|lan|home|arpa)$/i.test(host)) return null;
  url.hash = "";
  return url;
}

export function isReadableSite(website: string | null | undefined): boolean {
  const url = website ? fetchableUrl(website) : null;
  return !!url && !NOT_OWN_SITE.test(url.hostname);
}

// ── Fetching ─────────────────────────────────────────────────────────────────

export interface RawResponse {
  status: number;
  headers: Record<string, string | undefined>;
  body: Buffer;
}

export type Transport = (url: URL, signal: AbortSignal) => Promise<RawResponse>;

/** Checks the address the socket is about to use, so a DNS answer can't change after a check. */
export const lookupPublic: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true, family: options.family }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    if (!addresses.length || !addresses.every(a => isPublicAddress(a.address))) {
      return callback(new Error(`blocked address for ${hostname}`), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

/** The real download. Only tests pass another `lookup`, to reach a server on this machine. */
export const httpTransport = (lookup: net.LookupFunction = lookupPublic): Transport => (url, signal) =>
  new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.get(
      url,
      {
        agent: false, // no pooled sockets: every connection goes through the lookup check
        lookup,
        signal,
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,text/plain", "Accept-Encoding": "identity" },
      },
      res => {
        const chunks: Buffer[] = [];
        let size = 0;
        const done = () => {
          const headers = res.headers as Record<string, string | undefined>;
          resolve({ status: res.statusCode ?? 0, headers, body: Buffer.concat(chunks) });
        };
        res.on("data", (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= MAX_BYTES) {
            done(); // enough; the rest is not read
            res.destroy();
          }
        });
        res.on("end", done);
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });

const request = httpTransport();

function decode({ headers, body }: RawResponse): string {
  const encoding = headers["content-encoding"];
  const options = { maxOutputLength: MAX_BYTES * 6, finishFlush: zlib.constants.Z_SYNC_FLUSH };
  let bytes = body;
  if (encoding === "gzip" || encoding === "deflate") bytes = zlib.unzipSync(body, options);
  else if (encoding === "br") bytes = zlib.brotliDecompressSync(body, { maxOutputLength: MAX_BYTES * 6 });
  const charset = headers["content-type"]?.match(/charset=["']?([\w-]+)/i)?.[1];
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes); // a charset name we don't know
  }
}

/** Follows redirects by hand so that each hop is checked. Null if there is nothing usable. */
async function fetchText(
  start: URL,
  transport: Transport,
  signal: AbortSignal,
  allowed: (url: URL) => Promise<boolean> = async () => true,
): Promise<{ url: URL; status: number; type: string; text: string } | null> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await allowed(url))) return null;
    const response = await transport(url, AbortSignal.any([signal, AbortSignal.timeout(PAGE_TIMEOUT_MS)]));
    const location = response.headers.location;
    if (response.status >= 300 && response.status < 400 && location) {
      const next = fetchableUrl(location, url);
      if (!next) return null;
      url = next;
      continue;
    }
    return { url, status: response.status, type: response.headers["content-type"] ?? "", text: decode(response) };
  }
  return null;
}

// ── robots.txt ───────────────────────────────────────────────────────────────

/** Wildcard match of a robots.txt path pattern (`*` and a final `$`), without regexes. */
function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const parts = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (let i = 1; i < parts.length; i++) {
    const last = i === parts.length - 1;
    if (anchored && last) return path.length - parts[i].length >= at && path.endsWith(parts[i]);
    const found = path.indexOf(parts[i], at);
    if (found < 0) return false;
    at = found + parts[i].length;
  }
  return !anchored || at === path.length;
}

export function robotsAllows(robots: string, path: string): boolean {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let agentsOpen = false;
  for (const line of robots.split(/\r?\n/)) {
    const found = line.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!found) continue;
    const field = found[1].toLowerCase();
    if (field === "user-agent") {
      if (!agentsOpen) groups.push({ agents: [], rules: [] });
      groups[groups.length - 1].agents.push(found[2].toLowerCase());
      agentsOpen = true;
    } else if (field === "allow" || field === "disallow") {
      agentsOpen = false;
      if (found[2]) groups[groups.length - 1]?.rules.push({ allow: field === "allow", path: found[2] });
    }
  }
  const named = groups.filter(g => g.agents.some(a => a && a !== "*" && AGENT.toLowerCase().includes(a)));
  const rules = (named.length ? named : groups.filter(g => g.agents.includes("*"))).flatMap(g => g.rules);
  // The longest matching rule wins; Allow wins a tie.
  const best = rules
    .filter(r => matches(r.path, path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best ? best.allow : true;
}

// ── HTML to text ─────────────────────────────────────────────────────────────

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", middot: "·", pound: "£",
};

function unescapeHtml(text: string): string {
  return text.replace(/&(#x?[0-9a-f]{1,6}|[a-z]{2,8});/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name.toLowerCase()] ?? whole;
    const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const HIDDEN = new Set(["script", "style", "noscript", "svg", "template", "iframe"]);
const BLOCK = /^(p|br|div|li|ul|ol|h[1-6]|tr|table|section|article|header|footer|nav|dt|dd)$/;

const attribute = (tag: string, name: string) => {
  const found = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return found ? unescapeHtml(found[1] ?? found[2] ?? found[3] ?? "") : "";
};

/** One pass over the HTML: the visible text, the title, the description and the links.
 *  Scans with indexOf so that a broken page cannot make it slow. */
export function readHtml(html: string): { title: string; text: string; links: { href: string; label: string }[] } {
  const lower = html.toLowerCase();
  const out: string[] = [];
  const links: { href: string; label: string }[] = [];
  let title = "";
  let description = "";
  let link: { href: string; label: string } | null = null;

  const push = (raw: string) => {
    const text = unescapeHtml(raw.replace(/\s+/g, " "));
    out.push(text);
    if (link && link.label.length < 80) link.label += text;
  };

  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open < 0) {
      push(html.slice(at));
      break;
    }
    push(html.slice(at, open));
    if (lower.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      at = end < 0 ? html.length : end + 3;
      continue;
    }
    if (!/[a-zA-Z/!?]/.test(html[open + 1] ?? "")) {
      push("<"); // "lunch < $15" is text, not a tag
      at = open + 1;
      continue;
    }
    const close = html.indexOf(">", open + 1);
    if (close < 0) break;
    at = close + 1;
    if (close - open > 3000) continue;
    const tag = html.slice(open + 1, close);
    const name = tag.match(/^\/?\s*([a-zA-Z][\w-]*)/)?.[1].toLowerCase();
    if (!name) continue;
    const closing = tag.startsWith("/");

    if (!closing && (HIDDEN.has(name) || name === "title") && !tag.endsWith("/")) {
      const end = lower.indexOf(`</${name}`, at);
      if (name === "title") title ||= unescapeHtml(html.slice(at, end < 0 ? at + 200 : end)).trim();
      const after = end < 0 ? -1 : html.indexOf(">", end);
      at = after < 0 ? html.length : after + 1;
    } else if (name === "meta" && /^description$/i.test(attribute(tag, "name"))) {
      description = attribute(tag, "content");
    } else if (name === "a") {
      if (closing) link = null;
      else {
        link = { href: attribute(tag, "href"), label: "" };
        if (link.href) links.push(link);
      }
      out.push(" ");
    } else {
      out.push(BLOCK.test(name) ? "\n" : " ");
    }
  }

  // Menus and footers repeat; keep each line once.
  const lines = new Set(
    `${description}\n${out.join("")}`
      .split("\n")
      .map(line => line.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  );
  return { title: title.replace(/\s+/g, " ").slice(0, 150), text: [...lines].join("\n"), links };
}

/** The part of a long page most likely to answer a visitor's question. */
export function excerpt(text: string, max = MAX_PAGE_CHARS): string {
  if (text.length <= max) return text;
  const wanted =
    /buffet|lunch|dinner|brunch|price|[$£€]\s?\d|hours|open|closed|mon|sat|sun|week|park|vegan|vegetarian|halal|jain|gluten|reserv|cater|kid|child|wheelchair|delivery|takeout|address/i;
  // Some pages are one enormous line; cut those up so parts of them can be picked.
  const lines = text.split("\n").flatMap(l => (l.length > 400 ? (l.match(/.{1,400}(?=\s|$)|.{1,400}/g) ?? [l]) : [l]));
  const keep = new Set<number>();
  let size = 0;
  const add = (i: number) => {
    if (i < 0 || i >= lines.length || keep.has(i) || size + lines[i].length + 1 > max) return;
    keep.add(i);
    size += lines[i].length + 1;
  };
  lines.forEach((line, i) => {
    if (wanted.test(line)) [i - 1, i, i + 1].forEach(add);
  });
  lines.forEach((_, i) => add(i)); // fill what is left from the top
  return [...keep].sort((a, b) => a - b).map(i => lines[i]).join("\n");
}

// ── A whole site ─────────────────────────────────────────────────────────────

const PAGE_PRIORITY = [/buffet/i, /lunch|brunch/i, /menu/i, /hour|timing/i, /faq|about|contact|visit|location/i];

const bareHost = (url: URL) => url.hostname.replace(/^www\./, "");

/** The home page and up to two pages about the buffet, menu or hours. */
export async function readSite(website: string, transport: Transport = request): Promise<Page[]> {
  const start = fetchableUrl(website);
  if (!start || !isReadableSite(website)) return [];
  const signal = AbortSignal.timeout(SITE_TIMEOUT_MS);

  const robots = new Map<string, Promise<string | null>>();
  /** Null means "keep out": the site errored when asked for its rules. */
  const rulesFor = (origin: string) => {
    let rules = robots.get(origin);
    if (!rules) {
      rules = fetchText(new URL("/robots.txt", origin), transport, signal)
        .then(r => (!r || r.status >= 500 ? null : r.status === 200 ? r.text : ""))
        .catch(() => null);
      robots.set(origin, rules);
    }
    return rules;
  };
  const allowed = async (url: URL) => {
    if (NOT_OWN_SITE.test(url.hostname)) return false;
    const rules = await rulesFor(url.origin);
    return rules !== null && robotsAllows(rules, url.pathname + url.search);
  };

  const load = async (url: URL) => {
    const got = await fetchText(url, transport, signal, allowed);
    if (!got || got.status !== 200 || !/text\/(html|plain)/i.test(got.type)) return null;
    const html = /html/i.test(got.type) ? readHtml(got.text) : { title: "", text: got.text, links: [] };
    const content = excerpt(html.text.trim());
    return { url: got.url, links: html.links, page: { url: got.url.href, title: html.title, content } };
  };

  const home = await load(start);
  if (!home) return [];

  const ranked = new Map<string, number>();
  for (const { href, label } of home.links) {
    const url = fetchableUrl(href, home.url);
    if (!url || bareHost(url) !== bareHost(home.url) || url.pathname === home.url.pathname) continue;
    if (/\.(pdf|jpe?g|png|gif|webp|zip|docx?)$/i.test(url.pathname)) continue;
    const rank = PAGE_PRIORITY.findIndex(p => p.test(`${url.pathname} ${label}`));
    if (rank >= 0) ranked.set(url.href, Math.min(rank, ranked.get(url.href) ?? rank));
  }
  const extras = [...ranked].sort((a, b) => a[1] - b[1]).slice(0, MAX_EXTRA_PAGES);
  const more = await Promise.all(extras.map(([href]) => load(new URL(href)).catch(() => null)));

  const seen = new Set<string>();
  return [home, ...more]
    .flatMap(found => (found ? [found.page] : []))
    .filter(page => page.content.length >= 40 && !seen.has(page.content) && !!seen.add(page.content));
}
