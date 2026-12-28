#!/usr/bin/env node
// Sincroniza votos de bifurcação: API -> VPS (append-only) -> repositório
// PRIVADO de dados (nunca a main do site), confirmando a publicação antes de
// considerar o voto protegido. Voto nunca é apagado nem sobrescrito: arquivo
// existente com conteúdo diferente é erro, não substituição. Sem repo
// privado configurado, os votos ficam na VPS + store privado da API e a
// sincronização tenta de novo na próxima rodada (timer).
// Nunca toca tactical-knowledge.json nem qualquer conhecimento do THOR.
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';

const exec = promisify(execFile);
const ROOT = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const VOTES_DIR = path.resolve(process.env.THOR_BIFURCATION_VOTES_DIR ||
  path.join(ROOT, 'thor-bifurcation-votes'));
const API_URL = (process.env.THOR_REVIEW_API_URL || '').replace(/\/$/, '');
const OWNER_PASSWORD = process.env.THOR_REVIEW_PASSWORD_1 || '';
const REPO_DIR = process.env.THOR_VOTES_REPO_DIR
  ? path.resolve(process.env.THOR_VOTES_REPO_DIR) : null;
const REPO_PRIVATE_CONFIRMED = process.env.THOR_VOTES_REPO_PRIVATE_CONFIRMED === '1';

export function isProtectedVotePath(file) {
  const normalized = String(file).replaceAll('\\', '/');
  return normalized.includes('thor-bifurcation-votes/') ||
    normalized.includes('bifurcation-votes/') ||
    normalized.includes('bifurcation-summaries/') ||
    normalized.endsWith('tactical-knowledge.json');
}
// Limpeza (candidatos não votados/vídeos regeneráveis após 30 dias) nunca
// pode tocar votos, resumos nem conhecimento: esta é a trava testada.
export function cleanupCandidates(files) {
  return (files || []).filter(file => !isProtectedVotePath(file));
}
const hash = text => createHash('sha256').update(text).digest('hex');

async function writeExclusive(file, content) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o750 });
  try {
    await fs.writeFile(file, content, { mode: 0o640, flag: 'wx' });
    return 'created';
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existing = await fs.readFile(file, 'utf8');
    if (hash(existing) !== hash(content))
      throw new Error('Arquivo de voto já existe com conteúdo diferente (nunca sobrescrever): ' + file);
    return 'already_existed';
  }
}
async function git(args, cwd) {
  const { stdout } = await exec('git', args, { cwd, timeout: 120000 });
  return stdout.trim();
}
async function login() {
  const response = await fetch(API_URL + '/api/thor-review/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: OWNER_PASSWORD }),
    signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error('Login na API falhou com HTTP ' + response.status + '.');
  return (response.headers.get('set-cookie') || '').split(';')[0];
}

// Auditoria somente leitura da limpeza atual (item 9 do plano): timers do
// systemd, crontabs e rotinas com remoção, relatando o que seria apagado.
// Não muda limpeza nenhuma; só confirma que votos estão fora dela.
export async function auditCleanup() {
  const findings = [];
  const scan = async (dir, pattern) => {
    let names = [];
    try { names = await fs.readdir(dir); } catch { return; }
    for (const name of names.filter(n => pattern.test(n))) {
      try {
        const content = await fs.readFile(path.join(dir, name), 'utf8');
        for (const line of content.split('\n'))
          if (/\b(rm|find\b.*-delete|tmpfiles|cleanup|limpeza)\b/i.test(line) &&
              /thor|hbr2|jojo/i.test(content))
            findings.push({ file: path.join(dir, name), line: line.trim().slice(0, 200),
              touchesVotes: isProtectedVotePath(line) });
      } catch { /* ilegível: relata ausência, não inventa */ }
    }
  };
  await scan('/etc/systemd/system', /\.(timer|service)$/);
  await scan('/etc/cron.d', /.*/);
  try {
    const crontab = await fs.readFile('/etc/crontab', 'utf8');
    if (/thor|hbr2/i.test(crontab)) findings.push({ file: '/etc/crontab',
      line: 'menciona thor/hbr2', touchesVotes: isProtectedVotePath(crontab) });
  } catch { /* sem crontab */ }
  return { readOnly: true, findings,
    votesProtected: findings.every(f => !f.touchesVotes),
    note: 'Nenhuma limpeza foi criada ou alterada; votos/resumos/conhecimento estão fora de qualquer remoção.' };
}

async function main() {
  if (process.argv.includes('--audit-cleanup')) {
    console.log(JSON.stringify(await auditCleanup(), null, 2));
    return;
  }
  if (!API_URL || !OWNER_PASSWORD)
    throw new Error('THOR_REVIEW_API_URL e THOR_REVIEW_PASSWORD_1 são obrigatórios no ambiente privado.');
  const cookie = await login();
  const exported = await fetch(API_URL + '/api/thor-review/bifurcation/votes/export',
    { headers: { Cookie: cookie }, signal: AbortSignal.timeout(30000) });
  const body = await exported.json().catch(() => ({}));
  if (!exported.ok) throw new Error('Exportação de votos falhou: ' + (body.error || exported.status));
  const votes = body.votes || [];
  let created = 0, existed = 0;
  const localFiles = [];
  for (const vote of votes) {
    const { sync, ...record } = vote;
    const relative = path.join(vote.date, vote.itemId, vote.reviewerId + '.json');
    const content = JSON.stringify(record, null, 2) + '\n';
    const result = await writeExclusive(path.join(VOTES_DIR, relative), content);
    if (result === 'created') created++; else existed++;
    localFiles.push({ vote, relative, content });
  }
  let repo = { status: 'not_configured',
    reason: 'THOR_VOTES_REPO_DIR não configurado: votos protegidos na VPS + store privado, repo privado pendente.' };
  if (REPO_DIR) {
    if (!REPO_PRIVATE_CONFIRMED)
      throw new Error('Confirme THOR_VOTES_REPO_PRIVATE_CONFIRMED=1 (repositório privado de dados, nunca a main do site).');
    const remote = await git(['remote', 'get-url', 'origin'], REPO_DIR).catch(() => '');
    if (/tacticalboardhaxball/i.test(remote))
      throw new Error('Repositório de votos não pode ser o repo do site.');
    for (const { relative, content } of localFiles)
      await writeExclusive(path.join(REPO_DIR, 'bifurcation-votes', relative), content);
    await git(['add', 'bifurcation-votes'], REPO_DIR);
    const status = await git(['status', '--porcelain'], REPO_DIR);
    if (status)
      await git(['-c', 'user.name=thor-votes-sync', '-c', 'user.email=thor-votes@localhost',
        'commit', '-m', 'votos de bifurcação do THOR (append-only)'], REPO_DIR);
    const branch = await git(['rev-parse', '--abbrev-ref', 'HEAD'], REPO_DIR);
    await git(['push', 'origin', branch], REPO_DIR);
    const localHead = await git(['rev-parse', 'HEAD'], REPO_DIR);
    const remoteHead = (await git(['ls-remote', 'origin', branch], REPO_DIR)).split(/\s+/)[0];
    if (localHead !== remoteHead)
      throw new Error('Publicação no repo privado não confirmada (HEAD remoto difere).');
    // Confirma cada voto ainda sem ack com este commit.
    let acked = 0;
    for (const { vote } of localFiles) {
      if (vote.sync?.repoCommit === localHead) continue;
      const ack = await fetch(API_URL + '/api/thor-review/bifurcation/votes/sync-ack',
        { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ voteId: vote.voteId, repoCommit: localHead }),
          signal: AbortSignal.timeout(20000) });
      if (!ack.ok) throw new Error('sync-ack falhou com HTTP ' + ack.status + '.');
      acked++;
    }
    repo = { status: 'published_and_verified', commit: localHead, acked };
  }
  console.log(JSON.stringify({ ok: true, votes: votes.length, created, existed,
    votesDir: VOTES_DIR, repo, deleted: 0, knowledgeTouched: false }, null, 2));
}
if (import.meta.url === 'file://' + process.argv[1])
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
