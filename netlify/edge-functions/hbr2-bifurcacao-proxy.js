const COOKIE_NAME = "jojo_hbr2_dashboard_session";
const encoder = new TextEncoder();

function env(name) { try { return String(globalThis.Netlify.env.get(name) || ""); } catch { return ""; } }
function decode64(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function key(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify", "sign"]);
}
function cookie(request) {
  for (const part of String(request.headers.get("cookie") || "").split(";")) {
    const at = part.indexOf("=");
    if (at >= 0 && part.slice(0, at).trim() === COOKIE_NAME) return part.slice(at + 1).trim();
  }
  return "";
}
async function validSession(token, secret) {
  if (!token || token.length > 2048) return false;
  const [payloadPart, signaturePart, extra] = token.split(".");
  if (!payloadPart || !signaturePart || extra) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(decode64(payloadPart)));
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(payload.issuedAt) || !Number.isInteger(payload.expiresAt) || payload.issuedAt > now + 60 || payload.expiresAt <= now || payload.expiresAt - payload.issuedAt !== 43200) return false;
    return crypto.subtle.verify("HMAC", await key(secret), decode64(signaturePart), encoder.encode(payloadPart));
  } catch { return false; }
}
function b64url(bytes) {
  let raw = ""; for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function signRequest(method, pathname, body, secret) {
  const timestamp = String(Date.now());
  const nonce = crypto.randomUUID();
  const bodyHash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(body)))].map(v => v.toString(16).padStart(2, "0")).join("");
  const message = [method.toUpperCase(), pathname, timestamp, nonce, bodyHash].join("\n");
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await key(secret), encoder.encode(message)));
  return { timestamp, nonce, signature: [...signature].map(v => v.toString(16).padStart(2, "0")).join("") };
}
function response(status, data) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
export default async function hbr2BifurcacaoProxy(request) {
  const sessionSecret = env("HBR2_DASHBOARD_SESSION_SECRET");
  const bifSecret = env("BIF_HMAC_SECRET");
  const origin = env("BIF_API_ORIGIN").replace(/\/$/, "");
  if (sessionSecret.length < 32 || bifSecret.length < 32 || !/^https:\/\//.test(origin)) return response(503, { error: "bifurcacao_not_configured" });
  if (!(await validSession(cookie(request), sessionSecret))) return response(401, { error: "unauthorized" });
  const url = new URL(request.url);
  const suffix = url.pathname.replace(/^\/_hbr2\/bif/, "") || "/";
  if (!/^\/(api\/(day|history|vote|preference-candidate)|health)$/.test(suffix)) return response(404, { error: "not_found" });
  if (request.method !== "GET" && request.method !== "POST") return response(405, { error: "method_not_allowed" });
  const body = request.method === "POST" ? await request.text() : "";
  if (body.length > 65536) return response(413, { error: "payload_too_large" });
  const target = new URL(origin + suffix + (request.method === "GET" ? url.search : ""));
  const signed = await signRequest(request.method, target.pathname + target.search, body, bifSecret);
  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers: { "Content-Type": "application/json", "X-Bif-Timestamp": signed.timestamp, "X-Bif-Nonce": signed.nonce, "X-Bif-Signature": signed.signature },
      body: request.method === "POST" ? body : undefined,
      signal: AbortSignal.timeout(8000)
    });
    const text = await upstream.text();
    return new Response(text, { status: upstream.status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return response(502, { error: "bifurcacao_service_unavailable" });
  }
}
export const config = { path: ["/_hbr2/bif/*"] };
