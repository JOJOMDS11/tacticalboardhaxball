import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

async function unusedPort() {
  const server = createServer();
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', error => error ? reject(error) : resolve()));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function waitForServer(baseUrl, child) {
  const deadline = Date.now() + 12_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('Servidor de ranking encerrou antes do health check.');
    try {
      const response = await fetch(baseUrl + '/health', { signal: AbortSignal.timeout(500) });
      if (response.ok) return;
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Servidor de ranking não iniciou a tempo.');
}
async function startServer({ port, dataDir }) {
  const child = spawn(process.execPath, ['server/rooms-server.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ROOMS_HOST: '127.0.0.1',
      ROOMS_PORT: String(port),
      ROOMS_DATA_DIR: dataDir,
      ROOMS_ALLOW_LOOPBACK_ORIGINS: 'true'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  child.stdout.on('data', chunk => { logs += chunk.toString(); });
  child.stderr.on('data', chunk => { logs += chunk.toString(); });
  const baseUrl = 'http://127.0.0.1:' + port;
  try {
    await waitForServer(baseUrl, child);
  } catch (error) {
    child.kill('SIGTERM');
    throw new Error(error.message + '\n' + logs);
  }
  return { child, baseUrl, logs: () => logs };
}
async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolve => child.once('exit', resolve)),
    new Promise(resolve => setTimeout(resolve, 2500))
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
}
async function api(baseUrl, route, { token, method = 'GET', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(baseUrl + route, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(3000)
  });
  const data = await response.json();
  return { status: response.status, data };
}

const dataDir = await mkdtemp(path.join(os.tmpdir(), 'jojo-challenge-ranking-'));
const port = await unusedPort();
let instance = await startServer({ port, dataDir });
try {
  const config = await api(instance.baseUrl, '/api/challenge/config');
  assert.equal(config.status, 200);
  assert.equal(config.data.guestEnabled, true);
  assert.equal(config.data.googleEnabled, false);

  const created = await api(instance.baseUrl, '/api/challenge/guest', { method: 'POST', body: { nickname: '  Jojo   Tester  ' } });
  assert.equal(created.status, 201);
  assert.equal(created.data.profile.displayName, 'Jojo Tester');
  assert.ok(created.data.token.length >= 40);
  const token = created.data.token;

  const me = await api(instance.baseUrl, '/api/challenge/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.profile.id, created.data.profile.id);

  const renamed = await api(instance.baseUrl, '/api/challenge/guest', { method: 'POST', token, body: { nickname: 'JOJO 10' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.profile.displayName, 'JOJO 10');

  const noAuth = await api(instance.baseUrl, '/api/challenge/runs', { method: 'POST', body: { board: 'infinite-global' } });
  assert.equal(noAuth.status, 401);

  const started = await api(instance.baseUrl, '/api/challenge/runs', { method: 'POST', token, body: { board: 'infinite-global' } });
  assert.equal(started.status, 201);
  const runId = started.data.runId;

  const invalidScore = await api(instance.baseUrl, '/api/challenge/runs/' + runId + '/finish', {
    method: 'POST', token, body: { score: 6000, wins: 1, hard: false }
  });
  assert.equal(invalidScore.status, 400, 'score must fit the server-side maximum-per-win sanity bound');

  const wrongPlayer = await api(instance.baseUrl, '/api/challenge/guest', { method: 'POST', body: { nickname: 'Outro Jogador' } });
  const wrongFinish = await api(instance.baseUrl, '/api/challenge/runs/' + runId + '/finish', {
    method: 'POST', token: wrongPlayer.data.token, body: { score: 1500, wins: 1, hard: false }
  });
  assert.equal(wrongFinish.status, 404, 'a player must not finish another player\'s run');

  await new Promise(resolve => setTimeout(resolve, 1600));
  const finished = await api(instance.baseUrl, '/api/challenge/runs/' + runId + '/finish', {
    method: 'POST', token, body: { score: 1500, wins: 1, hard: false }
  });
  assert.equal(finished.status, 200);
  assert.equal(finished.data.accepted, true);
  assert.equal(finished.data.score, 1500);

  const duplicate = await api(instance.baseUrl, '/api/challenge/runs/' + runId + '/finish', {
    method: 'POST', token, body: { score: 2000, wins: 1, hard: true }
  });
  assert.equal(duplicate.status, 200);
  assert.equal(duplicate.data.duplicate, true);
  assert.equal(duplicate.data.score, 1500, 'the same run must not be scored twice');

  const globalBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=infinite-global', { token });
  assert.equal(globalBoard.status, 200);
  assert.equal(globalBoard.data.entries[0].nickname, 'JOJO 10');
  assert.equal(globalBoard.data.entries[0].score, 1500);
  assert.equal(globalBoard.data.entries[0].isSelf, true);
  const weeklyBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=infinite-weekly');
  assert.equal(weeklyBoard.status, 200);
  assert.equal(weeklyBoard.data.entries[0].score, 1500);

  const fixedStart = await api(instance.baseUrl, '/api/challenge/runs', { method: 'POST', token, body: { board: 'fixed-1' } });
  await new Promise(resolve => setTimeout(resolve, 1600));
  const fixedFinish = await api(instance.baseUrl, '/api/challenge/runs/' + fixedStart.data.runId + '/finish', {
    method: 'POST', token, body: { score: 1200, wins: 1, hard: true }
  });
  assert.equal(fixedFinish.status, 200);
  const fixedBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=fixed-1');
  assert.equal(fixedBoard.data.entries[0].score, 1200);

  await stopServer(instance.child);
  instance = await startServer({ port, dataDir });
  const persistedMe = await api(instance.baseUrl, '/api/challenge/me', { token });
  assert.equal(persistedMe.status, 200, 'guest token must remain valid after VPS service restart');
  const persistedBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=infinite-global');
  assert.equal(persistedBoard.data.entries[0].score, 1500);

  console.log('Challenge ranking API tests passed: guest identity, rename, ownership, score bounds, duplicate protection, weekly/global/fixed boards, persistence.');
} finally {
  await stopServer(instance.child);
  await rm(dataDir, { recursive: true, force: true });
}
