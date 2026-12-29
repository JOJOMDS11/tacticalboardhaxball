const COOKIE_NAME = "jojo_hbr2_dashboard_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const MAX_ATTEMPTS = 8;
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000;
const loginAttempts = new Map();
const encoder = new TextEncoder();

function readSecret(name) {
  try { return String(globalThis.Netlify.env.get(name) || ""); }
  catch { return ""; }
}

function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function createSession(secret) {
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(encoder.encode(JSON.stringify({ issuedAt: now, expiresAt: now + SESSION_TTL_SECONDS, nonce: crypto.randomUUID() })));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload)));
  return payload + "." + base64UrlEncode(signature);
}

async function isValidSession(token, secret) {
  if (!token || token.length > 2048) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    const now = Math.floor(Date.now() / 1000);
    if (!Number.isInteger(payload.issuedAt) || !Number.isInteger(payload.expiresAt)) return false;
    if (payload.issuedAt > now + 60 || payload.expiresAt <= now) return false;
    if (payload.expiresAt - payload.issuedAt !== SESSION_TTL_SECONDS) return false;
    if (typeof payload.nonce !== "string" || payload.nonce.length < 16) return false;
    return await crypto.subtle.verify("HMAC", await hmacKey(secret), base64UrlDecode(parts[1]), encoder.encode(parts[0]));
  } catch { return false; }
}

function cookieValue(request, name) {
  for (const item of String(request.headers.get("cookie") || "").split(";")) {
    const separator = item.indexOf("=");
    if (separator >= 0 && item.slice(0, separator).trim() === name) return item.slice(separator + 1).trim();
  }
  return "";
}


// Sessao do avaliador adm (login unificado nome+senha): cookie
// thor_review_session assinado com THOR_REVIEW_SESSION_SECRET, papel
// owner. Quem ja entrou como jojos nao digita segunda senha da
// Central pra abrir lab/latest/v5; kun (guest) continua negado.
async function isValidThorOwnerSession(request) {
  const secret = readSecret("THOR_REVIEW_SESSION_SECRET");
  const token = cookieValue(request, "thor_review_session");
  if (!secret || !token || token.length > 2048) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    const now = Math.floor(Date.now() / 1000);
    if (payload.role !== "owner" || payload.reviewerId !== "avaliador-1") return false;
    if (!Number.isInteger(payload.issuedAt) || !Number.isInteger(payload.expiresAt)) return false;
    if (payload.issuedAt > now + 60 || payload.expiresAt <= now) return false;
    if (payload.expiresAt - payload.issuedAt !== SESSION_TTL_SECONDS) return false;
    return await crypto.subtle.verify("HMAC", await hmacKey(secret),
      base64UrlDecode(parts[1]), encoder.encode(parts[0]));
  } catch { return false; }
}

function secureHeaders(extra = {}) {
  return {
    "Cache-Control": "no-store, no-cache, must-revalidate, private",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    ...extra
  };
}

function loginPage() {
  const html = [
    "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">",
    '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">',
    "<title>Acesso interno · HBR2</title><style>",
    ':root{color-scheme:dark;font-family:Inter,system-ui,sans-serif;background:#090914;color:#f5f2ff}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at 20% 0%,#241947 0,transparent 48%),#090914}main{width:min(430px,100%);padding:30px;border:1px solid #393153;border-radius:20px;background:linear-gradient(180deg,#171529,#10101c);box-shadow:0 24px 80px #0008}.mark{width:44px;height:44px;display:grid;place-items:center;border-radius:13px;background:linear-gradient(135deg,#9c7aff,#5737c7);font-weight:900;font-size:18px}.eyebrow{margin:20px 0 6px;color:#bba9ff;font-size:11px;font-weight:800;letter-spacing:.15em;text-transform:uppercase}h1{margin:0;font-size:27px;line-height:1.15}p{color:#aaa4bc;font-size:13px;line-height:1.5}label{display:block;margin:22px 0 7px;font-size:12px;color:#c7c0dc}input{width:100%;padding:13px 14px;border:1px solid #4b4269;border-radius:11px;background:#0d0c18;color:#fff;font:inherit;outline:none}input:focus{border-color:#a58aff;box-shadow:0 0 0 3px #9b7cff25}button{width:100%;margin-top:14px;padding:12px;border:1px solid #8f70ee;border-radius:11px;background:#7655dd;color:#fff;font:700 14px system-ui;cursor:pointer}button:disabled{opacity:.6;cursor:wait}#error{min-height:20px;margin:12px 0 0;color:#ff9aa2;font-size:12px}footer{margin-top:18px;color:#7f7897;font-size:11px}',
    "</style></head><body><main><div class=\"mark\">H2</div>",
    '<div class="eyebrow">Acesso restrito · JOJO Haxball</div><h1>Central HBR2</h1>',
    "<p>Digite a senha privada para abrir os modelos, relatórios e testes do THOR.</p>",
    '<form id="loginForm"><label for="password">Senha de acesso</label><input id="password" name="password" type="password" autocomplete="current-password" required maxlength="256" autofocus>',
    '<button id="submitButton" type="submit">Entrar na central</button><p id="error" role="alert" aria-live="polite"></p></form><footer>Sessão protegida · expira após 12 horas</footer></main>',
    "<script>",
    'const form=document.getElementById("loginForm"),button=document.getElementById("submitButton"),error=document.getElementById("error");form.addEventListener("submit",async event=>{event.preventDefault();if(button.disabled)return;button.disabled=true;button.textContent="Verificando…";error.textContent="";try{const response=await fetch("/_hbr2/auth/login",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({password:document.getElementById("password").value})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.error||"Senha incorreta.");window.location.replace(location.pathname.startsWith("/hbr2-desafio")?location.pathname+location.search:"/hbr2-modelos.html");}catch(problem){error.textContent=problem.message||"Não foi possível validar o acesso.";button.disabled=false;button.textContent="Entrar na central";document.getElementById("password").focus();}});',
    "</script></body></html>"
  ];
  return html.join("");
}

function notConfiguredPage() {
  const html = "<!doctype html><html lang=\"pt-BR\"><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>HBR2 protegido</title><body style=\"font:16px system-ui;background:#090914;color:#f5f2ff;padding:40px\"><h1>Central HBR2 protegida</h1><p>A senha ainda não foi configurada nas variáveis privadas do Netlify. O conteúdo permanece bloqueado.</p></body></html>";
  return new Response(html, { status: 503, headers: secureHeaders({ "Content-Type": "text/html; charset=utf-8" }) });
}

function isRateLimited(ip) {
  const now = Date.now();
  const current = loginAttempts.get(ip);
  if (!current || current.resetAt <= now) { loginAttempts.set(ip, { count: 0, resetAt: now + ATTEMPT_WINDOW_MS }); return false; }
  return current.count >= MAX_ATTEMPTS;
}

function recordFailure(ip) {
  const now = Date.now();
  const current = loginAttempts.get(ip);
  if (!current || current.resetAt <= now) loginAttempts.set(ip, { count: 1, resetAt: now + ATTEMPT_WINDOW_MS });
  else current.count += 1;
  if (loginAttempts.size > 1000) for (const [key, value] of loginAttempts) if (value.resetAt <= now) loginAttempts.delete(key);
}

async function passwordMatches(supplied, expected) {
  const [left, right] = await Promise.all([crypto.subtle.digest("SHA-256", encoder.encode(supplied)), crypto.subtle.digest("SHA-256", encoder.encode(expected))]);
  const a = new Uint8Array(left), b = new Uint8Array(right);
  let mismatch = 0;
  for (let index = 0; index < a.length; index += 1) mismatch |= a[index] ^ b[index];
  return mismatch === 0;
}

export default async function hbr2DashboardAuth(request, context) {
  const url = new URL(request.url);
  // Login unificado do adm: a Central aceita a senha do jojos
  // (THOR_REVIEW_PASSWORD_1, avaliador-1) e, se existir, a senha antiga
  // da central (HBR2_DASHBOARD_PASSWORD). Senha de convidado (kun =
  // THOR_REVIEW_PASSWORD_2) nunca entra aqui: modelos é só do adm.
  const passwords = [readSecret("THOR_REVIEW_PASSWORD_1"), readSecret("HBR2_DASHBOARD_PASSWORD")]
    .filter((value, index, all) => value.length >= 12 && all.indexOf(value) === index);
  const sessionSecret = readSecret("HBR2_DASHBOARD_SESSION_SECRET") || readSecret("THOR_REVIEW_SESSION_SECRET");
  const configured = passwords.length > 0 && sessionSecret.length >= 32;

  if (url.pathname === "/_hbr2/auth/login") {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: secureHeaders({ Allow: "POST" }) });
    if (!configured) return Response.json({ error: "A proteção da central ainda não foi configurada." }, { status: 503, headers: secureHeaders() });
    const ip = String(context?.ip || "unknown").slice(0, 80);
    if (isRateLimited(ip)) return Response.json({ error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." }, { status: 429, headers: secureHeaders({ "Retry-After": "600" }) });
    let body;
    try { if (Number(request.headers.get("content-length") || 0) > 4096) throw new Error("payload too large"); body = await request.json(); }
    catch { return Response.json({ error: "Solicitação de login inválida." }, { status: 400, headers: secureHeaders() }); }
    const supplied = typeof body?.password === "string" ? body.password : "";
    let matched = false;
    if (supplied && supplied.length <= 256) {
      for (const candidate of passwords) matched = (await passwordMatches(supplied, candidate)) || matched;
    }
    if (!matched) { recordFailure(ip); return Response.json({ error: "Senha incorreta." }, { status: 401, headers: secureHeaders() }); }
    loginAttempts.delete(ip);
    const token = await createSession(sessionSecret);
    return Response.json({ ok: true, expiresIn: SESSION_TTL_SECONDS }, {
      status: 200,
      headers: secureHeaders({ "Set-Cookie": COOKIE_NAME + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" + SESSION_TTL_SECONDS })
    });
  }

  if (url.pathname === "/_hbr2/auth/logout") {
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: secureHeaders({ Allow: "POST" }) });
    return new Response(null, { status: 204, headers: secureHeaders({ "Set-Cookie": COOKIE_NAME + "=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" }) });
  }

  const isPrivateLab = url.pathname === "/hbr2-desafio" || url.pathname.startsWith("/hbr2-desafio/");
  if (url.pathname === "/hbr2-desafio/versions.json" && (request.method === "GET" || request.method === "HEAD")) return context.next(); // so indice de versoes; paginas do lab seguem so adm
  if (isPrivateLab) {
    if (!configured) return notConfiguredPage();
    if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: secureHeaders({ Allow: "GET, HEAD" }) });
    if (await isValidSession(cookieValue(request, COOKIE_NAME), sessionSecret)) return context.next();
    if (await isValidThorOwnerSession(request)) return context.next(); // jojos ja logado: sem segunda senha
    return new Response(loginPage(), { status: 401, headers: secureHeaders({ "Content-Type": "text/html; charset=utf-8" }) });
  }
  return context.next();
}

export const config = { path: ["/hbr2-desafio", "/hbr2-desafio/*", "/_hbr2/auth/login", "/_hbr2/auth/logout"] };
