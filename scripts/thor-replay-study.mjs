#!/usr/bin/env node
// Estudo de replay 24h do THOR: streaming leve na VPS 1GB (nice, heap
// 160MB, lote pequeno por rodada via timer). Ele vê jogada curta, marca
// no cofre por critério DELE (excepcional/dúvida/ruim + novidade) e
// exclui sozinho o que já tem parecida resolvida — mesmo sem feedback
// por dias. Tudo reflexão, opinião dele manda; feedback dos professores
// é opinião pra refletir, nunca verdade. Cursor local evita reler tudo;
// conexão via thor-conexao.mjs (login fresco); sem conexão, outbox
// persistente guarda e drena depois — nunca sobrescreve nem finge.
import fs from 'node:fs';
import path from 'node:path';
import { streamMemoryAudit } from '../thor-human-review/challenge/from-memory.mjs';
import { candidatesForExperience } from '../thor-human-review/bifurcation/engine.mjs';
import { cofreEntryFromStudy, COFRE_CAP }
  from '../thor-human-review/bifurcation/cofre.mjs';
import { thorApi } from './thor-conexao.mjs';

const DATA = process.env.HBR2_DATA_DIR || '/var/lib/jojo-hbr2-agent';
const MEMORY = process.env.HBR2_REPLAY_FEATURES_FILE ||
  path.join(DATA, 'replay-features.jsonl');
const STATE = path.join(DATA, 'thor-cofre-estudo.json');
const MAX_MATCHES = Math.min(40, Math.max(1,
  Number(process.env.THOR_STUDY_MATCHES || 8)));
const date = new Intl.DateTimeFormat('en-CA',
  { timeZone: 'America/Sao_Paulo' }).format(new Date());
let state = { cursor: 0, seenPlayIds: [], vault: [] };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE, 'utf8')) }; }
catch { /* primeira rodada */ }
const seen = new Set(state.seenPlayIds.slice(-4000));
const vault = (state.vault || []).slice(0, COFRE_CAP);
const novas = [], excluir = [];
let matches = 0, vistas = 0, jaParecida = 0;
const audit = await streamMemoryAudit(MEMORY, { onExperience: exp => {
  if (matches >= MAX_MATCHES || seen.has(exp.playId)) return;
  seen.add(exp.playId); vistas++;
  for (const item of candidatesForExperience(exp)) {
    const { entry, verdict } = cofreEntryFromStudy(item,
      { date, vaultEntries: [...vault, ...novas] });
    if (entry) { novas.push(entry); vault.push(entry); }
    else if (verdict?.motivo === 'ja_tem_parecida_no_cofre') jaParecida++;
    if (novas.length >= 60) break;
  }
  // conta partida distinta de forma barata pelo matchKey
  matches = new Set([...seen].slice(-200)).size > 0
    ? Math.min(MAX_MATCHES, Math.ceil(vistas / 6)) : matches;
} });
// Exclui sozinho: bom com muita parecida vista depois = já virou padrão.
for (const e of vault) {
  if (e.marca === 'bom' && (e.estudo?.similaresVistos || 0) >= 10)
    excluir.push({ playId: e.playId, motivo: 'excluiu_sozinho_virou_padrao' });
}
state = { cursor: (state.cursor || 0) + vistas,
  seenPlayIds: [...seen].slice(-4000),
  vault: vault.filter(e => !excluir.some(x => x.playId === e.playId))
    .slice(0, COFRE_CAP), updatedAt: new Date().toISOString() };
try { fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(STATE, JSON.stringify(state)); } catch { /* declara abaixo */ }
// Outbox persistente: marca de rodada anterior sem conexão NÃO se perde
// nem é sobrescrita; drena primeiro quando a conexão volta. Só limpa
// depois do POST confirmado pelo site.
const OUTBOX = path.join(DATA, 'thor-cofre-estudo-outbox.json');
let pending = { entries: [], excluir: [] };
try { pending = { ...pending, ...JSON.parse(fs.readFileSync(OUTBOX, 'utf8')) }; }
catch { /* sem pendência */ }
const mergeBy = (a, b, key) => [...new Map([...a, ...b]
  .filter(x => x && key(x)).map(x => [key(x), x])).values()];
const entriesPost = mergeBy(pending.entries || [], novas, e => e.entryId);
const excluirPost = mergeBy(pending.excluir || [], excluir, e => e.playId);
let posted = false, postError = null;
if (entriesPost.length || excluirPost.length) {
  try {
    const data = await thorApi('/cofre/estudo', { method: 'POST',
      body: { entries: entriesPost, excluir: excluirPost } });
    posted = true;
    try { fs.unlinkSync(OUTBOX); } catch { /* já limpo */ }
    console.log('POST /cofre/estudo ok', JSON.stringify(data).slice(0, 300));
  } catch (error) {
    postError = String(error?.message || error);
    try { fs.mkdirSync(DATA, { recursive: true });
      fs.writeFileSync(OUTBOX, JSON.stringify(
        { date, entries: entriesPost, excluir: excluirPost })); }
    catch { /* declara no log */ }
    console.error('Estudo NÃO postou (guardado no outbox ' + OUTBOX +
      ', drena na próxima rodada): ' + postError);
  }
}
// Publica os totais reais da memória da VPS pra página Modelos não
// mostrar o candidato velho do GitHub (43/15). Todo ciclo, mesmo sem marca.
try { await thorApi('/memoria', { method: 'POST', body: {
  records: audit.records, distinctMatches: audit.distinctMatches,
  curated: audit.curated, stateSamples: audit.stateSamples } }); }
catch (e) { console.error('Memória não postou: ' + (e?.message || e)); }
console.log(JSON.stringify({ estudo: 'replay-24h', date, vistas,
  marcadas: novas.length, criterios: novas.map(e => e.criterio),
  jaParecida, excluidasSozinho: excluir.length, posted,
  pendenteOutbox: posted ? 0 : entriesPost.length,
  registrosMemoria: audit.records, cofreLocal: state.vault.length }));
if (postError) process.exit(1);
