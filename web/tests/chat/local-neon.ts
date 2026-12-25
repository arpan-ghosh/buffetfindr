// Runs the app's real Neon HTTP queries against a throwaway local Postgres, so the SQL in
// lib/chat/store.ts is tested as written. Set CHAT_TEST_PG_PORT to a server on 127.0.0.1
// that lets user "test" in without a password. Each test file drops and recreates its own
// database there (test files run in parallel).
import { readdirSync, readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { Client, neonConfig } from "@neondatabase/serverless";

export const PG_PORT = Number(process.env.CHAT_TEST_PG_PORT ?? 0);
export const FAKE_DATABASE_URL = "postgresql://test:test@db.local.invalid/chat_test";
let database = "chat_test";

/** The driver's WebSocket, carried over a plain TCP socket to local Postgres. */
class TcpSocket {
  private listeners: Record<string, ((event: unknown) => void)[]> = {};
  private socket = net.connect(PG_PORT, "127.0.0.1", () => this.emit("open", {}));
  constructor() {
    this.socket.on("data", d =>
      this.emit("message", { data: d.buffer.slice(d.byteOffset, d.byteOffset + d.length) }),
    );
    this.socket.on("error", e => this.emit("error", e));
    this.socket.on("close", () => this.emit("close", {}));
  }
  addEventListener(name: string, listener: (event: unknown) => void) {
    (this.listeners[name] ||= []).push(listener);
  }
  private emit(name: string, event: unknown) {
    this.listeners[name]?.forEach(listener => listener(event));
  }
  send(data: Uint8Array) {
    this.socket.write(Buffer.from(data));
  }
  close() {
    this.socket.end();
  }
}

async function connect(name: string) {
  const client = new Client({ host: "127.0.0.1", port: PG_PORT, user: "test", password: "x", database: name, ssl: false });
  await client.connect();
  return client;
}

async function run(client: Client, { query, params }: { query: string; params: unknown[] }) {
  // Values come back as Postgres's own text, as Neon sends them. (The driver's types don't cover this.)
  const result = (await client.query({
    text: query,
    values: params,
    rowMode: "array",
    types: { getTypeParser: () => (value: string) => value },
  } as never)) as unknown as {
    command: string;
    rowCount: number;
    rows: unknown[][];
    fields: { name: string; dataTypeID: number }[];
  };
  return {
    command: result.command,
    rowCount: result.rowCount,
    rows: result.rows,
    fields: result.fields.map(f => ({ name: f.name, dataTypeID: f.dataTypeID })),
  };
}

/** Answers what the Neon HTTP driver would have sent to Neon. */
export async function neonHttp(init: RequestInit): Promise<Response> {
  const body = JSON.parse(String(init.body));
  const client = await connect(database);
  try {
    if (!body.queries) return Response.json(await run(client, body));
    await client.query("BEGIN");
    const results = [];
    for (const query of body.queries) results.push(await run(client, query));
    await client.query("COMMIT");
    return Response.json({ results });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    const e = error as Error & { code?: string };
    return Response.json({ message: e.message, code: e.code }, { status: 400 });
  } finally {
    await client.end();
  }
}

export function useLocalNeon(name: string) {
  database = name;
  neonConfig.webSocketConstructor = TcpSocket as never;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineConnect = false;
  neonConfig.wsProxy = () => "local";
  neonConfig.fetchFunction = (_url: string, init: RequestInit) => neonHttp(init);
}

/** A fresh database with every migration in drizzle/ applied, plus synthetic rows. */
export async function freshDatabase(rows: Record<string, unknown>[] = []) {
  const admin = await connect("postgres");
  await admin.query(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${database}`);
  await admin.end();

  const client = await connect(database);
  const folder = path.join(__dirname, "../../drizzle");
  for (const file of readdirSync(folder).filter(f => f.endsWith(".sql")).sort()) {
    for (const statement of readFileSync(path.join(folder, file), "utf8").split("--> statement-breakpoint")) {
      await client.query(statement);
    }
  }
  for (const row of rows) {
    const columns = Object.keys(row);
    await client.query(
      `INSERT INTO restaurants (${columns.join(", ")}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")})`,
      columns.map(c => (Array.isArray(row[c]) ? JSON.stringify(row[c]) : row[c])),
    );
  }
  return client;
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Made-up restaurants: no real listing or Google content. */
export function syntheticRestaurant(over: Record<string, unknown> = {}) {
  return {
    place_id: "TEST_place_saffron_01",
    name: "Saffron Test Kitchen",
    address: "1 Example Road, Testville, MD 20000, USA",
    state: "MD",
    lat: 39.08,
    lng: -77.15,
    phone: "(555) 010-0100",
    website: "http://saffron.example/",
    rating: 4.4,
    review_count: 12,
    hours: DAYS.map(d => `${d}: 11:00 AM – 9:00 PM`),
    buffet_score: 80,
    buffet_confidence: "HIGH",
    is_buffet: true,
    active: true,
    buffet_evidence: [],
    photo_refs: [],
    types: [],
    ...over,
  };
}
