// THOR livre sem preset — todos os sistemas (jojos 02/01/2027).
// Le mapa + desenho, mostra o pensamento cru e botao da alternativa real.
// "Nenhuma dessas" abre comentario; comentario volta pra mente/absorcao.
import { pensamento, diarioCru, inboxCru, filtroExpressivo, MENTE_FREE }
  from '../../thor-human-review/server/mente-free.mjs';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status, headers: { 'content-type': 'application/json; charset=utf-8' }
});

export default async function handler(req) {
  if (req.method === 'GET')
    return json({ ok: true, versao: 'fix0200', mente: MENTE_FREE });
  let corpo = {};
  try { corpo = await req.json(); } catch { corpo = {}; }
  const modo = String(corpo.modo || corpo.sistema || 'opiniao');
  const cena = corpo.cena || corpo.scene || corpo;
  const base = { versao: 'fix0200', mente: MENTE_FREE, modo };

  if (modo === 'diario')
    return json({ ...base, diario: diarioCru(corpo.fatos || corpo), nenhumaDessas: true });
  if (modo === 'inbox')
    return json({ ...base, resposta: inboxCru(corpo), nenhumaDessas: true, comentarioAberto: true });
  if (modo === 'comentario') {
    const texto = filtroExpressivo(String(corpo.texto || corpo.comentario || ''));
    if (!texto) return json({ ...base, ok: false, erro: 'comentario vazio' }, 400);
    // Recibo honesto: guardado aqui pra absorcao ler; quem confirma a
    // gravacao definitiva e a rota do sistema de origem.
    return json({ ...base, ok: true, recebido: texto,
      pensamento: 'Li teu comentário do jeito que tu escreveu. Ele entra na minha absorção como opinião tua, não como ordem.' });
  }
  const p = pensamento(cena, { sistema: modo, pergunta: corpo.pergunta || '' });
  return json({ ...base, ...p, resposta: p.pensamento });
}
export const config = { path: '/api/thor-livre' };
