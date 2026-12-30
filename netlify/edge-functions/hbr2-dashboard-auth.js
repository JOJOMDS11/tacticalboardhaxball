// Modelos aba normal so adm (jojos 29/12): sem tela de senha Central HBR2.
// Quem ja esta logado como adm (sessao avaliador) entra; resto = erro/negado.
export default async function hbr2DashboardAuth(request, context) {
  const url = new URL(request.url);
  for (let tent = 0; tent < 3; tent++) { // retry: falha transitoria nao derruba adm logado
    try {
      const meRes = await fetch(new URL('/api/thor-review/me', url.origin), {
        headers: { cookie: request.headers.get('cookie') || '' },
      });
      if (meRes.ok) {
        const me = await meRes.json().catch(() => null);
        if (me && (me.role === 'owner' || me.reviewerId === 'avaliador-1')) return context.next();
        break; // logado mas nao-adm: negado de verdade
      }
      if (meRes.status === 401 || meRes.status === 403) break;
    } catch (_) {}
    await new Promise(r => setTimeout(r, 400 * (tent + 1)));
  }
  return new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Acesso negado</title><body style="font:16px system-ui;background:#090914;color:#f5f2ff;padding:40px;text-align:center"><h1>Acesso negado</h1><p>Modelos e so do adm.</p><p><a style="color:#ffe14a" href="/avaliacao">Voltar pra Avaliacao</a></p></body></html>',
    { status: 403, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });
}
export const config = { path: ["/hbr2-modelos.html", "/modelos"] };
