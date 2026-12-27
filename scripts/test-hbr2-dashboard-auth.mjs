import assert from "node:assert/strict";
import hbr2DashboardAuth, { config } from "../netlify/edge-functions/hbr2-dashboard-auth.js";

const env = { HBR2_DASHBOARD_PASSWORD: "x".repeat(24), HBR2_DASHBOARD_SESSION_SECRET: "a".repeat(64) };
globalThis.Netlify = { env: { get: name => env[name] || null } };
assert.ok(config.path.includes("/hbr2-modelos.html"));
assert.ok(config.path.includes("/hbr2-bifurcacao.html"));
assert.ok(config.path.includes("/_hbr2/auth/login"));
const context = { ip: "203.0.113.10", next: async () => new Response("private dashboard", { status: 200 }) };

const denied = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/hbr2-modelos.html"), context);
assert.equal(denied.status, 401);
assert.match(await denied.text(), /Central HBR2/);

const wrong = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/_hbr2/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "wrong-password" }) }), context);
assert.equal(wrong.status, 401);

const login = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/_hbr2/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: env.HBR2_DASHBOARD_PASSWORD }) }), context);
assert.equal(login.status, 200);
const cookie = login.headers.get("set-cookie");
assert.ok(cookie && cookie.includes("HttpOnly") && cookie.includes("Secure") && cookie.includes("SameSite=Strict"));
const cookiePair = cookie.split(";")[0];

assert.ok(cookie.includes("Path=/;"));
const bifAllowed = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/hbr2-bifurcacao.html", { headers: { cookie: cookiePair } }), context);
assert.equal(bifAllowed.status, 200);
const allowed = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/hbr2-modelos.html?utm_source=test", { headers: { cookie: cookiePair } }), context);
assert.equal(allowed.status, 200);
assert.equal(await allowed.text(), "private dashboard");

const logout = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/_hbr2/auth/logout", { method: "POST" }), context);
assert.equal(logout.status, 204);
assert.match(logout.headers.get("set-cookie") || "", /Max-Age=0/);

env.HBR2_DASHBOARD_PASSWORD = "";
const unconfigured = await hbr2DashboardAuth(new Request("https://haxballboard.netlify.app/hbr2-modelos.html"), context);
assert.equal(unconfigured.status, 503);
console.log("HBR2 dashboard authentication tests passed.");
