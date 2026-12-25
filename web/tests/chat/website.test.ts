import assert from "node:assert/strict";
import dns from "node:dns";
import http from "node:http";
import type { AddressInfo, LookupFunction } from "node:net";
import { after, before, describe, mock, test } from "node:test";
import zlib from "node:zlib";
import {
  excerpt, fetchableUrl, httpTransport, isPublicAddress, isReadableSite, lookupPublic, readHtml, readSite,
  robotsAllows, type Transport,
} from "../../lib/chat/website";

test("only public addresses may be contacted", () => {
  for (const address of [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1",
    "0.0.0.0", "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fc00::1", "fd12::1", "::ffff:127.0.0.1",
    "64:ff9b::7f00:1", "2002:7f00:1::", "2001:db8::1", "not an address",
  ]) assert.equal(isPublicAddress(address), false, address);
  for (const address of ["8.8.8.8", "93.184.216.34", "172.32.0.1", "2606:4700:4700::1111"]) {
    assert.equal(isPublicAddress(address), true, address);
  }
});

test("only plain web URLs with a named host are fetched", () => {
  for (const url of [
    "file:///etc/passwd", "ftp://example.com/", "http://localhost/", "http://127.0.0.1/", "http://2130706433/",
    "http://0x7f.1/", "http://[::1]/", "http://printer.local/", "http://metadata.google.internal/",
    "http://example.com:8080/", "http://user:pass@example.com/", "nonsense",
  ]) assert.equal(fetchableUrl(url), null, url);
  assert.equal(fetchableUrl("HTTPS://Example.com/menu#x")?.href, "https://example.com/menu");
  assert.equal(fetchableUrl("/hours", new URL("http://example.com/a/b"))?.href, "http://example.com/hours");
});

test("social networks and ordering platforms are not read", () => {
  for (const url of [
    "https://www.facebook.com/x", "https://instagram.com/x", "https://linktr.ee/x", "https://order.toasttab.com/x",
    "https://www.yelp.co.uk/x", "https://sites.google.com/view/x", "https://www.clover.com/x", null,
  ]) assert.equal(isReadableSite(url), false, String(url));
  assert.equal(isReadableSite("https://notfacebook.example/"), true);
  assert.equal(isReadableSite("https://www.taj-buffet.co.uk/"), true);
});

test("the address is checked at the moment of connecting", async () => {
  const look = (host: string) =>
    new Promise<[Error | null, unknown]>(resolve =>
      lookupPublic(host, { all: true }, ((error: Error | null, found: unknown) => resolve([error, found])) as never),
    );
  assert.match(String((await look("localhost"))[0]), /blocked address/);

  const fake = mock.method(dns, "lookup", (_h: string, _o: unknown, cb: (e: null, a: unknown[]) => void) =>
    cb(null, [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }]),
  );
  assert.match(String((await look("mixed.example"))[0]), /blocked address/, "one private address spoils it");
  fake.mock.restore();
});

test("a public address is passed on, in the shape Node asks for", async () => {
  const address = { address: "93.184.216.34", family: 4 };
  mock.method(dns, "lookup", (_h: string, _o: unknown, cb: (e: null, a: unknown[]) => void) => cb(null, [address]));
  const look = (all: boolean) =>
    new Promise<unknown[]>(resolve =>
      lookupPublic("ok.example", { all }, ((...got: unknown[]) => resolve(got)) as never),
    );
  assert.deepEqual(await look(true), [null, [address]]);
  assert.deepEqual(await look(false), [null, "93.184.216.34", 4]);
  mock.restoreAll();
});

test("robots.txt: our own group, longest rule, wildcards", () => {
  const robots = "User-agent: *\nDisallow: /private\nAllow: /private/menu\nDisallow: /*.pdf$\n";
  assert.equal(robotsAllows(robots, "/"), true);
  assert.equal(robotsAllows(robots, "/private/x"), false);
  assert.equal(robotsAllows(robots, "/private/menu"), true);
  assert.equal(robotsAllows(robots, "/a/b.pdf"), false);
  assert.equal(robotsAllows(robots, "/a/b.pdfx"), true);
  assert.equal(robotsAllows("User-agent: *\nDisallow:\n\nUser-agent: BuffetFindrBot\nDisallow: /", "/menu"), false);
  assert.equal(robotsAllows("User-agent: otherbot\nDisallow: /", "/menu"), true);
  assert.equal(robotsAllows("", "/menu"), true);
});

test("HTML becomes plain text without scripts, styles or markup", () => {
  const { title, text, links } = readHtml(`<!doctype html><html><head><title>Saffron &amp; Co</title>
    <meta name="description" content="Lunch buffet daily"><style>.x{color:red}</style>
    <script>ignore("<p>not text</p>")</script></head><body><!-- hidden -->
    <h1>Buffet</h1><p>Lunch &lt; $15 &#8212; Mon&ndash;Fri</p><p>Kids < 5 eat free</p>
    <a href="/menu.html">Our <b>menu</b></a><img src=x onerror="steal()"><p>Buffet</p></body></html>`);
  assert.equal(title, "Saffron & Co");
  assert.match(text, /Lunch buffet daily/);
  assert.match(text, /Lunch < \$15 — Mon–Fri/);
  assert.match(text, /Kids < 5 eat free/);
  assert.doesNotMatch(text, /ignore|color|hidden|onerror|steal|<b>/);
  assert.equal(text.split("\n").filter(l => l === "Buffet").length, 1, "repeated lines are kept once");
  assert.deepEqual(links.map(l => [l.href, l.label.trim().replace(/\s+/g, " ")]), [["/menu.html", "Our menu"]]);
});

test("a long page keeps the lines that answer questions", () => {
  const filler = Array.from({ length: 400 }, (_, i) => `Our story, chapter ${i}.`).join("\n");
  const picked = excerpt(`${filler}\nWeekend buffet $18.99, free parking.\n${filler}`, 1000);
  assert.ok(picked.length <= 1000);
  assert.match(picked, /Weekend buffet \$18\.99/);
  const oneLine = excerpt("word ".repeat(2000) + "buffet price is $12", 1000);
  assert.ok(oneLine.length > 500 && oneLine.length <= 1000);
  assert.match(oneLine, /buffet price is \$12/);
});

test("a broken page is read quickly", () => {
  const started = Date.now();
  readHtml("<".repeat(100_000) + "<a ".repeat(50_000));
  readHtml("<script>".repeat(70_000));
  robotsAllows(`User-agent: *\nDisallow: /${"*a".repeat(500)}$`, "/" + "a".repeat(2000));
  assert.ok(Date.now() - started < 3000, `took ${Date.now() - started}ms`);
});

// ── A whole site, with the network faked ─────────────────────────────────────

function fakeSite(pages: Record<string, { status?: number; body?: string; headers?: Record<string, string> }>) {
  const asked: string[] = [];
  const transport: Transport = async url => {
    asked.push(url.href);
    const page = pages[url.href];
    return {
      status: page?.status ?? (page ? 200 : 404),
      headers: { "content-type": "text/html", ...page?.headers },
      body: Buffer.from(page?.body ?? ""),
    };
  };
  return { asked, transport };
}

const text = (words: string) => `<p>${words}. This sentence makes the page long enough to keep.</p>`;

describe("readSite", () => {
  test("reads the home page and the two most useful pages on the same site", async () => {
    const { asked, transport } = fakeSite({
      "http://saffron.example/": {
        body: `${text("Welcome")}<a href="/about">About</a><a href="/buffet">Lunch Buffet</a><a href="/menu">Menu</a>
               <a href="http://elsewhere.example/buffet">buffet</a><a href="/buffet.pdf">buffet pdf</a>`,
      },
      "http://saffron.example/buffet": { body: text("Buffet is $15") },
      "http://saffron.example/menu": { body: text("Paneer and dosa") },
      "http://saffron.example/about": { body: text("About us") },
    });
    const pages = await readSite("http://saffron.example/", transport);
    assert.deepEqual(pages.map(p => p.url), [
      "http://saffron.example/", "http://saffron.example/buffet", "http://saffron.example/menu",
    ]);
    assert.ok(!asked.some(url => url.includes("elsewhere") || url.endsWith(".pdf")));
    assert.equal(asked.filter(u => u.endsWith("robots.txt")).length, 1);
  });

  test("obeys robots.txt, and stays away if it cannot be read", async () => {
    const closed = fakeSite({ "http://a.example/robots.txt": { body: "User-agent: *\nDisallow: /" },
      "http://a.example/": { body: text("secret") } });
    assert.deepEqual(await readSite("http://a.example/", closed.transport), []);
    assert.deepEqual(closed.asked, ["http://a.example/robots.txt"]);

    const broken = fakeSite({ "http://b.example/robots.txt": { status: 503 }, "http://b.example/": { body: text("x") } });
    assert.deepEqual(await readSite("http://b.example/", broken.transport), []);
  });

  test("never follows a redirect to a private or blocked place", async () => {
    for (const location of ["http://169.254.169.254/latest/meta-data", "http://localhost/admin",
      "file:///etc/passwd", "https://www.facebook.com/x"]) {
      const site = fakeSite({ "http://c.example/": { status: 302, headers: { location } } });
      assert.deepEqual(await readSite("http://c.example/", site.transport), [], location);
      assert.ok(site.asked.every(url => new URL(url).hostname === "c.example"), location);
    }
  });

  test("asks the new host for its rules after a redirect", async () => {
    const site = fakeSite({
      "http://d.example/": { status: 301, headers: { location: "https://www.d.example/" } },
      "https://www.d.example/robots.txt": { body: "User-agent: *\nDisallow: /" },
      "https://www.d.example/": { body: text("secret") },
    });
    assert.deepEqual(await readSite("http://d.example/", site.transport), []);
    assert.ok(!site.asked.includes("https://www.d.example/"));
  });
});

// ── The real download code, against a server on this machine ─────────────────

describe("download", () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/big") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end("a".repeat(5_000_000));
    }
    if (req.url === "/gzip") {
      res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
      return res.end(zlib.gzipSync(text("Zipped buffet")));
    }
    if (req.url === "/slow") return; // never answers
    res.writeHead(200, { "content-type": "text/plain" });
    res.end(`${req.headers["user-agent"]}|${req.headers.host}`);
  });
  const here: LookupFunction = (_host, options, callback) =>
    options.all ? callback(null, [{ address: "127.0.0.1", family: 4 }]) : callback(null, "127.0.0.1", 4);
  const get = (path: string, ms = 2000, lookup = here) =>
    httpTransport(lookup)(new URL(`http://site.example:${(server.address() as AddressInfo).port}${path}`), AbortSignal.timeout(ms));

  before(() => new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve)));
  after(() => {
    server.closeAllConnections();
    server.close();
  });

  test("identifies itself", async () => {
    assert.match((await get("/")).body.toString(), /^BuffetFindrBot\/1\.0 .*\|site\.example/);
  });
  test("stops at the size limit", async () => {
    const { body } = await get("/big");
    assert.ok(body.length >= 600_000 && body.length < 1_000_000, String(body.length));
  });
  test("unzips through readSite", async () => {
    const got = await get("/gzip");
    assert.equal(got.headers["content-encoding"], "gzip");
    const pages = await readSite("http://site.example/", async url =>
      url.pathname === "/robots.txt" ? { status: 404, headers: {}, body: Buffer.alloc(0) } : got,
    );
    assert.match(pages[0].content, /Zipped buffet/);
  });
  test("gives up on a silent server", async () => {
    await assert.rejects(get("/slow", 200), /abort|timeout/i);
  });
  test("refuses to connect to a private address by default", async () => {
    await assert.rejects(
      httpTransport()(new URL("http://localhost/"), AbortSignal.timeout(2000)),
      /blocked address/,
    );
  });
});
