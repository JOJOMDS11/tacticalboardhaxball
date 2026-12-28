// Protege a página de avaliação humana. A API valida a sessão de novo no
// servidor; esta borda só evita entregar a página sem login individual.
const COOKIE = 'thor_review_session';
const enc = new TextEncoder();
function secret() { try { return String(globalThis.Netlify.env.get('THOR_REVIEW_SESSION_SECRET') || ''); } catch { return ''; } }
async function valid(token) {
  const s = secret();
  if (s.length < 32 || !token) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  try {
    const key = await crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const sig = Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    if (!await crypto.subtle.verify('HMAC', key, sig, enc.encode(payload))) return false;
    const data = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return ['avaliador-1', 'avaliador-2', 'avaliador-3', 'avaliador-4', 'avaliador-5'].includes(data.reviewerId) && data.expiresAt > Date.now() / 1000
      ? data : null;
  } catch { return null; }
}
function loginPage() {
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">' +
  '<title>Avaliação humana · THOR</title><style>' +
  ':root{color-scheme:dark;font-family:Inter,system-ui,sans-serif;background:#090914;color:#f5f2ff}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at 20% 0%,#241947 0,transparent 48%),#090914}main{width:min(430px,100%);padding:30px;border:1px solid #393153;border-radius:20px;background:linear-gradient(180deg,#171529,#10101c);box-shadow:0 24px 80px #0008}.mark{width:44px;height:44px;display:grid;place-items:center;border-radius:13px;background:linear-gradient(135deg,#9c7aff,#5737c7);font-weight:900}.eyebrow{margin:20px 0 6px;color:#bba9ff;font-size:11px;font-weight:800;letter-spacing:.15em;text-transform:uppercase}h1{margin:0;font-size:27px}p{color:#aaa4bc;font-size:13px;line-height:1.5}label{display:block;margin:18px 0 7px;font-size:12px;color:#c7c0dc}input,select{width:100%;padding:13px 14px;border:1px solid #4b4269;border-radius:11px;background:#0d0c18;color:#fff;font:inherit}button{width:100%;margin-top:14px;padding:12px;border:1px solid #8f70ee;border-radius:11px;background:#7655dd;color:#fff;font:700 14px system-ui;cursor:pointer}#error{min-height:20px;color:#ff9aa2;font-size:12px}' +
  '</style></head><body><main><div class="mark">TH</div><div class="eyebrow">Central HBR2 · acesso individual</div>' +
  '<h1>THOR · avaliação e bifurcação</h1><p>Cada avaliador entra com o seu acesso (até 5 independentes). As avaliações e votos ficam separados e nenhum sobrescreve o outro.</p>' +
  '<form id="f"><label>Avaliador</label><select id="slot"><option value="1">jojos</option><option value="2">kun</option><option value="3">avaliador 3</option><option value="4">avaliador 4</option><option value="5">avaliador 5</option></select>' +
  '<label>Senha</label><input id="pw" type="password" autocomplete="current-password" required maxlength="256">' +
  '<button type="submit">Entrar</button><p id="error" role="alert"></p></form></main><script>' +
  'fetch("/api/thor-review/evaluators").then(r=>r.json()).then(d=>{const sel=document.getElementById("slot");if(sel&&d.evaluators&&d.evaluators.length){sel.replaceChildren(...d.evaluators.map(e=>{const o=document.createElement("option");o.value=e.slot;o.textContent=e.name;return o;}));}}).catch(()=>{});' +
  'document.getElementById("f").addEventListener("submit",async e=>{e.preventDefault();const r=await fetch("/api/thor-review/login",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({slot:document.getElementById("slot").value,password:document.getElementById("pw").value})});if(r.ok)location.reload();else document.getElementById("error").textContent=(await r.json().catch(()=>({}))).error||"Não foi possível entrar.";});' +
  '</script></body></html>';
}
export default async function thorReviewAuth(request, context) {
  const cookie = String(request.headers.get('cookie') || '').split(';')
    .map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  const session = await valid(cookie ? cookie.slice(COOKIE.length + 1) : '');
  const path = new URL(request.url).pathname;
  // Página de modelos é só do adm (jojos = avaliador-1). Kun e demais
  // avaliadores não veem adm/modelos, mesmo logados na avaliação.
  if ((path === '/hbr2-modelos.html' || path === '/hbr2-modelos') && session && session.reviewerId !== 'avaliador-1')
    return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8">' +
      '<meta name="robots" content="noindex,nofollow"><title>Modelos · só adm</title>' +
      '<body style="font:16px system-ui;background:#090914;color:#f5f2ff;padding:40px">' +
      '<h1>Modelos é só do adm</h1><p>Esta página é só do jojos. ' +
      '<a style="color:#bba9ff" href="/hbr2-avaliacao.html">Voltar pra avaliação humana</a></p></body></html>',
      { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store, private', 'X-Robots-Tag': 'noindex, nofollow' } });
  if (session) return context.next();
  return new Response(loginPage(), { status: 401, headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, private',
    'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY' } });
}
export const config = { path: ['/hbr2-avaliacao.html', '/hbr2-avaliacao', '/hbr2-bifurcacao.html', '/hbr2-bifurcacao', '/hbr2-modelos.html', '/hbr2-modelos'] };
