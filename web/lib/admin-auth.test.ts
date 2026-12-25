import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import {
  ADMIN_COOKIE, SESSION_SECONDS, adminMode, checkAdminRequest, createSession, isValidAdminCookie, loginKey, verifyLogin,
} from "./admin-auth";
import { hashPassword, isPasswordHash } from "./password";

const PASSWORD = "not a real password";
const HOST = "www.example.test";
let hash = "";

function env(vars: Record<string, string>) {
  for (const k of ["ADMIN_USERNAME", "ADMIN_PASSWORD_HASH", "ADMIN_SECRET"]) delete process.env[k];
  Object.assign(process.env, vars);
}
const request = (method = "GET", headers: Record<string, string> = {}) =>
  new NextRequest(`https://${HOST}/api/admin`, { method, headers: { host: HOST, ...headers } });
const withCookie = (cookie: string) => ({ cookie: `${ADMIN_COOKIE}=${cookie}` });

beforeEach(async () => {
  hash ||= await hashPassword(PASSWORD);
  env({ ADMIN_USERNAME: "owner", ADMIN_PASSWORD_HASH: hash });
});

test("the username and password both have to be right", async () => {
  assert.ok(isPasswordHash(hash));
  assert.equal(await verifyLogin({ username: "Owner", password: PASSWORD }), true);
  assert.equal(await verifyLogin({ username: "owner", password: "wrong" }), false);
  assert.equal(await verifyLogin({ username: "other", password: PASSWORD }), false);
  assert.equal(await verifyLogin({ username: ["owner"], password: { a: 1 } }), false);
  assert.equal(await verifyLogin(null), false);
});

test("ADMIN_SECRET works until both new values are set, then stops", async () => {
  env({ ADMIN_SECRET: "old-secret", ADMIN_USERNAME: "owner" });
  assert.equal(adminMode(), "secret");
  assert.equal(await verifyLogin({ secret: "old-secret" }), true);
  assert.equal(checkAdminRequest(request("GET", { authorization: "Bearer old-secret" })).ok, true);
  const oldCookie = createSession();
  assert.ok(isValidAdminCookie(oldCookie));

  env({ ADMIN_SECRET: "old-secret", ADMIN_USERNAME: "owner", ADMIN_PASSWORD_HASH: hash });
  assert.equal(adminMode(), "password");
  assert.equal(await verifyLogin({ secret: "old-secret" }), false);
  assert.equal(checkAdminRequest(request("GET", { authorization: "Bearer old-secret" })).ok, false);
  assert.equal(isValidAdminCookie(oldCookie), false);
});

test("a damaged hash does not lock the owner out of the old login, and nothing set means no login", () => {
  env({ ADMIN_SECRET: "s", ADMIN_USERNAME: "owner", ADMIN_PASSWORD_HASH: "oops" });
  assert.equal(adminMode(), "secret");
  env({});
  assert.equal(adminMode(), null);
  const res = checkAdminRequest(request());
  assert.equal(res.ok || res.status, 503);
});

test("sessions don't depend on ADMIN_SECRET, expire, and can't be edited", async () => {
  const cookie = createSession();
  env({ ADMIN_USERNAME: "owner", ADMIN_PASSWORD_HASH: hash, ADMIN_SECRET: "added later" });
  assert.ok(isValidAdminCookie(cookie));
  assert.equal(isValidAdminCookie(cookie, Date.now() + (SESSION_SECONDS + 1) * 1000), false);
  const parts = cookie.split(".");
  parts[1] = String(Number(parts[1]) + 9999);
  assert.equal(isValidAdminCookie(parts.join(".")), false);
  assert.equal(isValidAdminCookie(undefined), false);
  env({ ADMIN_USERNAME: "owner", ADMIN_PASSWORD_HASH: await hashPassword("a new password") });
  assert.equal(isValidAdminCookie(cookie), false, "a new password signs everyone out");
});

test("changes must come from our own page", () => {
  const cookie = withCookie(createSession());
  assert.equal(checkAdminRequest(request("GET", cookie)).ok, true);
  assert.equal(checkAdminRequest(request("PATCH", { ...cookie, origin: `https://${HOST}` })).ok, true);
  for (const origin of ["https://evil.test", "null", `https://${HOST}.evil.test`]) {
    const res = checkAdminRequest(request("PATCH", { ...cookie, origin }));
    assert.equal(res.ok || res.status, 403, origin);
  }
  const none = checkAdminRequest(request("DELETE", cookie));
  assert.equal(none.ok || none.status, 403);
});

test("login attempts are counted per address, and per /64 for IPv6", () => {
  const key = (ip: string) => loginKey(request("POST", { "x-forwarded-for": ip }));
  assert.notEqual(key("192.0.2.1"), key("192.0.2.2"));
  assert.equal(key("2001:db8::1"), key("2001:0db8:0:0:ffff::2"));
  assert.notEqual(key("2001:db8:0:1::1"), key("2001:db8:0:2::1"));
  assert.ok(!key("192.0.2.1").includes("192"));
});
