#!/usr/bin/env node
// THOR 17:45 gerar -> 18:00 postar (America/Sao_Paulo).
//
// Pedido do jojos (28/12/2026): comecar a gerar as coisas 17:45, postar
// quando tiver pronto, mas se ficar pronto antes, espera as 18:00.
// "As coisas" = avaliacao humana (5) + bifurcacao A/B (3) + diario.
// Desafio publico (22:30/00:00), absorcao (04:00), estudo 24h e
// model-cycle (18:00) NAO mudam.
//
// Como funciona, sem mexer nos geradores:
//  1. GERA em sequencia (VPS fraca, nada em paralelo) com a API
//     desligada no ambiente do filho: avaliacao salva local
//     (publication=local_only) e bifurcacao com --no-publish.
//     Nada aparece no site nessa fase.
//  2. Se terminou antes das 18:00 (janela 17:30-18:00), ESPERA ate
//     18:00 em ponto. Se a geracao passou das 18:00, nao espera nada:
//     posta na hora que ficar pronto.
//  3. POSTA rodando os mesmos geradores com a API ligada: conjunto ja
//     salvo e republicado como esta (idempotente, nunca regenera nem
//     sobrescreve o dia). Diario roda por ultimo (thor-schedule diario,
//     tambem idempotente por dia).
// Falha numa parte nao bloqueia as outras; exit != 0 se algo falhar e
// a linha RESUMO diz o que gerou/postou. Memoria/cofre/neural intactos:
// geradores sao somente leitura sobre a memoria, como sempre.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TZ = 'America/Sao_Paulo';
const JANELA_INICIO_SEG = 17 * 3600 + 30 * 60; // 17:30
const POSTAR_SEG = 18 * 3600;                  // 18:00

// Segundos desde a meia-noite em America/Sao_Paulo para um instante.
export function segundosSaoPaulo(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);
  const v = t => Number(parts.find(p => p.type === t)?.value || 0);
  return v('hour') * 3600 + v('minute') * 60 + v('second');
}

// Quanto esperar ate as 18:00. Fora da janela 17:30-18:00 espera 0:
// depois das 18:00 posta na hora; de manha (manual) nao segura nada.
export function msAte18h(date = new Date()) {
  const agora = segundosSaoPaulo(date);
  if (agora < JANELA_INICIO_SEG || agora >= POSTAR_SEG) return 0;
  return (POSTAR_SEG - agora) * 1000;
}

const espera = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString(), ...a);

function rodar(rotulo, script, args = [], envExtra = {}) {
  return new Promise(resolve => {
    log(rotulo, '->', script, args.join(' '));
    const filho = spawn(process.execPath,
      ['--max-old-space-size=192', path.join(ROOT, script), ...args],
      { cwd: ROOT, env: { ...process.env, ...envExtra }, stdio: 'inherit' });
    filho.on('error', e => { log(rotulo, 'FALHOU spawn:', e.message); resolve(false); });
    filho.on('close', code => {
      log(rotulo, code === 0 ? 'ok' : 'FALHOU exit ' + code);
      resolve(code === 0);
    });
  });
}

// Geradores rodavam como ubuntu; este servico roda como root (diario le
// thor-schedule.env 600). Devolve a posse das pastas de saida pra ubuntu
// nao quebrar um rollback pros timers antigos. Best effort.
function devolverPosse() {
  if (process.getuid?.() !== 0) return;
  const base = process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent';
  for (const dir of ['thor-human-review-challenges', 'thor-bifurcations']) {
    try {
      const alvo = path.join(base, dir);
      if (!fs.existsSync(alvo)) continue;
      // uid/gid do ubuntu via dono da pasta base, sem hardcode.
      const st = fs.statSync(base);
      const pilha = [alvo];
      while (pilha.length) {
        const atual = pilha.pop();
        fs.chownSync(atual, st.uid, st.gid);
        if (fs.statSync(atual).isDirectory())
          for (const nome of fs.readdirSync(atual)) pilha.push(path.join(atual, nome));
      }
    } catch (e) { log('aviso posse', dir, e.message); }
  }
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const semApi = { THOR_REVIEW_API_URL: '', THOR_REVIEW_PASSWORD_1: '' };
  const resultado = {};
  if (dryRun) {
    console.log(JSON.stringify({ dryRun: true, root: ROOT,
      segundosSaoPaulo: segundosSaoPaulo(), msAte18h: msAte18h(),
      plano: ['coletar nomes HBRA limite/cache', 'gerar avaliacao sem API', 'gerar bifurcacao --no-publish',
        'esperar ate 18:00 se pronto antes', 'postar avaliacao',
        'postar bifurcacao', 'diario'] }, null, 1));
    return;
  }
  // 0) Nomes HBRA primeiro: limite/cache do coletor, rating externo
  // descartado. Falha aqui nao bloqueia avaliacao/bifurcacao/diario.
  resultado.coletouNomes = await rodar('coletar nomes HBRA (limite/cache)',
    'thor-human-review/server/coletar-nomes-hbr2.mjs');
  // 1) Gerar (sem postar).
  resultado.gerouAvaliacao = await rodar('gerar avaliacao (5)',
    'scripts/generate-thor-daily-challenge.mjs', [], semApi);
  resultado.gerouBifurcacao = await rodar('gerar bifurcacao (3)',
    'scripts/generate-thor-bifurcations.mjs', ['--no-publish'], semApi);
  devolverPosse();
  // 2) Pronto antes das 18:00? Espera. Passou das 18:00? Posta ja.
  const aguardar = msAte18h();
  if (aguardar > 0) {
    log('pronto antes das 18:00; esperando',
      Math.ceil(aguardar / 1000), 's pra postar as 18:00 em ponto');
    await espera(aguardar);
  } else log('sem espera: postando agora (ja e 18:00 ou passou)');
  // 3) Postar (republica o salvo; diario por ultimo).
  resultado.postouAvaliacao = await rodar('postar avaliacao (5)',
    'scripts/generate-thor-daily-challenge.mjs');
  resultado.postouBifurcacao = await rodar('postar bifurcacao (3)',
    'scripts/generate-thor-bifurcations.mjs');
  resultado.diario = await rodar('diario', 'scripts/thor-schedule.mjs', ['diario']);
  devolverPosse();
  const falhou = Object.entries(resultado).filter(([, ok]) => !ok).map(([k]) => k);
  console.log('RESUMO: 17:45 nomes HBRA+gerar -> 18:00 postar+diario nomes atualizados | ' +
    Object.entries(resultado).map(([k, ok]) => k + '=' + (ok ? 'ok' : 'FALHOU')).join(' ') +
    (falhou.length ? ' | ver erro acima' : ' | tudo postado'));
  if (falhou.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(e => { console.error('FALHOU thor-1745:', e?.message || e); process.exit(1); });
