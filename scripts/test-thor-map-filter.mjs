// Aceitação por física/dimensões/jogadores (não nome) + curados na frente
// da geração (avaliação/bifurcação) e da fila + patch do agente + quarentena.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assessBazingaX3Stadium, isBazingaX3Map, sortReplayQueue }
  from './thor-map-filter.mjs';
import { patchAgentSource } from './patch-thor-agent-map-filter.mjs';
import { planReprocess } from './thor-reprocess-quarantine.mjs';
import { selectDailyBifurcations } from '../thor-human-review/bifurcation/engine.mjs';

const summary = {
  name: 'Mapa Renomeado Qualquer', width: 620, height: 270,
  bgWidth: 550, bgHeight: 240, goalWidth: 160, goalCount: 2,
  ballRadius: 6.25, ballBcoef: 0.4, ballDamping: 0.99, ballInvMass: 1.5,
  playerBcoef: 0, playerAccel: 0.11, playerKickingAccel: 0.083,
  playerKickStrength: 5,
};
// Nome qualquer + física/dimensões certas + 3x3 = entra.
assert.equal(assessBazingaX3Stadium(summary, { red: 3, blue: 3 }).accepted, true);
// Nome certo + física/dimensão errada = não entra.
assert.equal(assessBazingaX3Stadium(
  { ...summary, name: 'Futsal x3  by Bazinga', width: 800, height: 400 },
  { red: 3, blue: 3 }).accepted, false);
assert.equal(assessBazingaX3Stadium(
  { ...summary, name: 'Futsal x3  by Bazinga', ballRadius: 10, ballBcoef: 0.9 },
  { red: 3, blue: 3 }).accepted, false);
// Jogadores: 4x3 não entra mesmo com física certa.
assert.equal(assessBazingaX3Stadium(summary, { red: 4, blue: 3 }).accepted, false);
// Só nome, sem física/dimensões: nunca aceita.
assert.equal(isBazingaX3Map('Futsal x3  by Bazinga'), false);
assert.equal(isBazingaX3Map({ name: 'Futsal x3  by Bazinga' }), false);
// Hash de física conhecido + dimensões = entra mesmo sem parâmetros soltos.
assert.equal(assessBazingaX3Stadium({
  name: 'x', width: 620, height: 270,
  physicsSha256: '338a4bc34556e110869c5dd35c33157e7ac39c6988a73924a75eb849b9351532',
}, { red: 3, blue: 3 }).accepted, true);

// Curados furam a fila; dentro do grupo, mais antigo primeiro.
const queue = sortReplayQueue([
  { id: 'scrap-novo', source: 'thehax', queuedAt: '2026-12-28T04:00:00Z' },
  { id: 'curado-novo', source: 'ingest-rar', queuedAt: '2026-12-28T05:00:00Z' },
  { id: 'scrap-velho', source: 'thehax', queuedAt: '2026-12-28T03:00:00Z' },
  { id: 'curado-velho', path: '/var/lib/jojo-hbr2-agent/replay-inbox/replays-103.rar.extraido/a.hbr2', queuedAt: '2026-12-28T04:30:00Z' },
]);
assert.deepEqual(queue.map(x => x.id),
  ['curado-velho', 'curado-novo', 'scrap-velho', 'scrap-novo']);

// Bifurcação: curado elegível ganha as 3 vagas (dúvida + sorteada), mesmo
// fora do reservatório e com dúvida menor que o não-curado.
const cand = (category, id, curated, doubt, randomPool) => ({
  candidateId: id, playId: id, category, doubt, randomPool,
  provenance: { curated, collectionSource: curated ? 'ingest-rar' : 'thehax',
    matchKey: id, sampleIndex: 1000 },
});
const candidates = [];
for (const category of ['com_bola', 'sem_bola', 'defensiva']) {
  candidates.push(cand(category, category + '-curado', true, 0.1, false));
  candidates.push(cand(category, category + '-scrap', false, 0.99, true));
}
const selection = selectDailyBifurcations(candidates, '2026-12-28');
assert.equal(selection.ok, true);
assert.ok(selection.items.every(i => i.provenance.curated === true),
  '3 vagas da bifurcação saem dos curados primeiro');

// Patcher do agente: predicado por nome vira física/dimensões do objeto pai.
const agent = `
import fs from 'node:fs';
function approved(match) {
  if (match.stadiumSummary.name !== 'Futsal x3 by Bazinga from HaxMaps') return 'nome_nao_e_bazinga_x3';
  return null;
}
const fila = items.sort((a, b) => a.queuedAt - b.queuedAt);
`;
const patched = patchAgentSource(agent);
assert.ok(patched.changes >= 2, 'trocas: ' + patched.changes);
assert.match(patched.source, /__thorIsBazingaX3Map\(match\.stadiumSummary\)/);
assert.match(patched.source, /__thorCompareQueue\(a, b\)/);
const runnable = patched.source
  .replace(/^import[^\n]*\n/m, '')
  .replace(/const fila[^\n]*\n/, '');
const goodSummary = { name: 'renomeado', width: 620, height: 270, bgWidth: 550,
  bgHeight: 240, ballRadius: 6.25, ballBcoef: 0.4, ballDamping: 0.99 };
assert.equal(eval(runnable + '; approved({stadiumSummary:' +
  JSON.stringify(goodSummary) + '})'), null);
assert.equal(eval(runnable + '; approved({stadiumSummary:{name:"Futsal x3 by Bazinga",width:800,height:400}})'),
  'nome_nao_e_bazinga_x3');
assert.equal(patchAgentSource(patched.source).already, true);
assert.equal(patchAgentSource('const x = 1;').changes, 0);

// Quarentena: plano põe curado antes da quarentena comum.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'thor-quarentena-'));
const curated = path.join(tmp, 'replays-103-curados');
const quarantine = path.join(tmp, 'quarentena');
fs.mkdirSync(curated); fs.mkdirSync(quarantine);
fs.writeFileSync(path.join(curated, 'a.hbr2'), 'HBR2');
fs.writeFileSync(path.join(quarantine, 'b.hbr2'), 'HBR2');
fs.writeFileSync(path.join(quarantine, 'c.txt'), 'x');
const plan = planReprocess({ THOR_QUARANTINE_DIRS: quarantine + ':' + curated });
assert.deepEqual(plan.map(x => x.dir), [curated, quarantine]);
assert.deepEqual(plan.map(x => x.replays), [1, 1]);
fs.rmSync(tmp, { recursive: true, force: true });

console.log('test-thor-map-filter OK');

// Regressão 28/12: import multilinha — helper NÃO pode cair dentro das
// chaves (SyntaxError: Unexpected reserved word em function __thorNear),
// e arquivo já quebrado assim tem que ser reparado pelo patcher.
import { execFileSync } from 'node:child_process';
const multi = `import fs from 'node:fs';
import {
  readFile,
  writeFile,
} from 'node:fs/promises';
function approved(match) {
  if (match.stadiumSummary.name !== 'Futsal x3 by Bazinga from HaxMaps') return 'nome_nao_e_bazinga_x3';
  return null;
}
`;
const checkSyntax = (src, label) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thor-syntax-'));
  const f = path.join(dir, 'worker.mjs');
  fs.writeFileSync(f, src);
  execFileSync(process.execPath, ['--check', f]); // lança se inválido
  fs.rmSync(dir, { recursive: true, force: true });
  return label;
};
const patchedMulti = patchAgentSource(multi);
assert.ok(patchedMulti.changes >= 1);
checkSyntax(patchedMulti.source, 'multilinha');
assert.ok(patchedMulti.source.indexOf('function __thorNear') >
  patchedMulti.source.indexOf("from 'node:fs/promises'"),
  'helper depois do import multilinha inteiro');
assert.equal(patchAgentSource(patchedMulti.source).already, true);
// Simula o arquivo quebrado da VPS: helper logo após a 1ª linha do import.
const { HELPER } = await import('./patch-thor-agent-map-filter.mjs');
const broken = multi.replace("import {\n", "import {\n" + HELPER)
  .replace("match.stadiumSummary.name !== 'Futsal x3 by Bazinga from HaxMaps'",
    '!__thorIsBazingaX3Map(match.stadiumSummary)');
assert.throws(() => checkSyntax(broken, 'quebrado'));
const repaired = patchAgentSource(broken);
assert.equal(repaired.repaired, true);
checkSyntax(repaired.source, 'reparado');
assert.match(repaired.source, /__thorIsBazingaX3Map\(match\.stadiumSummary\)/);
console.log('test-thor-map-filter multilinha/reparo OK');

// Regressão 28/12 (2): main() grava temp e roda node --check nele — o temp
// TEM que terminar em .mjs, senão ERR_UNKNOWN_FILE_EXTENSION e nada repara.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thor-main-'));
  const f = path.join(dir, 'hbr2-tactical-agent.mjs');
  fs.writeFileSync(f, broken);
  execFileSync(process.execPath,
    [path.join(path.dirname(new URL(import.meta.url).pathname), 'patch-thor-agent-map-filter.mjs'), f],
    { stdio: 'pipe' }); // lança se main falhar (ex.: temp sem extensão)
  execFileSync(process.execPath, ['--check', f]);
  assert.ok(!fs.existsSync(f + '.tmp.mjs'), 'temp removido após rename');
  fs.rmSync(dir, { recursive: true, force: true });
  console.log('test-thor-map-filter main/temp .tmp.mjs OK');
}
