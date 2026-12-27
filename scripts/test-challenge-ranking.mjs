import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createChallengeRankingStore } from '../server/challenge-ranking-store.js';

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

const roomsServerSource = readFileSync(new URL('../server/rooms-server.js', import.meta.url), 'utf8');
const challengeHtml = readFileSync(new URL('../desafio-v24.html', import.meta.url), 'utf8');
const publishedChallengeHtml = readFileSync(new URL('../public/desafio-v13.html', import.meta.url), 'utf8');
const robotChallengeHtml = readFileSync(new URL('../robo-replays/desafio-v13.html', import.meta.url), 'utf8');
assert.equal(publishedChallengeHtml, challengeHtml, 'the public V24 compatibility page must stay byte-for-byte synchronized');
assert.equal(robotChallengeHtml, challengeHtml, 'the HBR2 robot reference page must stay byte-for-byte synchronized');
assert.match(challengeHtml, /challengeApi\('\/api\/challenge\/infinite\/scenario'/, 'Infinite mode must request its next scenario from the HBR2 API');
assert.match(challengeHtml, /response\?\.source!==\s*'HBR2'/, 'Infinite mode must reject non-HBR2 scenarios instead of silently falling back');
assert.match(roomsServerSource, /generateInfiniteScenarioForAccount/, 'the VPS API must invoke the HBR2 scenario engine');
assert.match(roomsServerSource, /const liveKnowledge = knowledge/, 'the Infinite API must use the latest THOR memory instead of overwriting it with an older model snapshot');
assert.match(roomsServerSource, /liveKnowledge\.motifs \|\| liveKnowledge\.concepts \|\| liveKnowledge\.patterns/, 'the live THOR tactical motifs must guide generation immediately');
assert.match(roomsServerSource, /totalBudgetMs: 7000/, 'Infinite generation must have a bounded response budget');
assert.match(roomsServerSource, /candidatesEvaluated/, 'failed generation must expose structured diagnostics');
assert.match(roomsServerSource, /technicalModel\?\.training\?\.achieved80 === true/, 'the low-confidence technical model must not block immediate candidate search');
assert.match(roomsServerSource, /liveKnowledge\.motifs \|\| liveKnowledge\.concepts \|\| liveKnowledge\.patterns/, 'live THOR motifs must continue guiding generation even before the technical MLP reaches 80%');
assert.match(challengeHtml, /Pontuação local deste navegador:/, 'local daily points must not be presented as server-ranked points');
assert.match(challengeHtml, /Isso não confirma registro no ranking/, 'local-only daily score must explicitly disclaim server registration');
assert.match(roomsServerSource, /\/api\/challenge\/infinite\/scenario/, 'the VPS API must expose the authenticated Infinite scenario route');
assert.match(roomsServerSource, /tactical-knowledge\.json/, 'the Infinite API must read the VPS HBR2 tactical knowledge');
assert.match(roomsServerSource, /totalBudgetMs: 7000/, 'Infinite generation must use a bounded immediate-search budget');
assert.match(roomsServerSource, /maxCandidates: 36/, 'Infinite generation must spread its budget across multiple tactic families');
assert.match(roomsServerSource, /replayCheck\.ok/, 'every retried Infinite scenario must still pass replay validation');
assert.doesNotMatch(challengeHtml, /raw\.githubusercontent\.com\/JOJOMDS11\/tacticalboardhaxball\/dados\/desafios\.json/, 'the removed dados branch must not trigger a 404 on every game load');
assert.match(challengeHtml, /const reaisProntos=Promise\.resolve\(\)/, 'legacy optional challenge data must not block game loading on the removed 404 URL');
assert.match(challengeHtml, /gate\.id='challengeNameGate'/, 'the name gate must be created as an accessible modal');
assert.match(challengeHtml, /role="dialog" aria-modal="true"/, 'the name gate must be an accessible dialog');
assert.match(challengeHtml, /function hasChallengePublicName\(\)/, 'the start gate must validate a real public nickname');
assert.match(challengeHtml, /function runChallengeAfterName\(action\)/, 'the start gate must hold the requested action until the player has a name');
assert.match(challengeHtml, /const fac=botao\('Fácil · sem tempo',\(\)=>runChallengeAfterName\(\(\)=>modo\(0\)\)\)/, 'Easy mode must be gated');
assert.match(challengeHtml, /,dif=botao\('Difícil · 90s',\(\)=>runChallengeAfterName\(\(\)=>modo\(1\)\)\)/, 'Hard mode must be gated');
assert.match(challengeHtml, /const ini=botao\('',\(\)=>runChallengeAfterName\(\(\)=>\{joga\(\);void abreSeq\('dia'\)\}\),'iniciar'\)/, 'daily challenge start must be gated');
assert.match(challengeHtml, /const inf=botao\('∞ Modo Infinito',\(\)=>runChallengeAfterName\(/, 'Infinite mode must be gated');
assert.match(challengeHtml, /challengeConfig\?\.googleEnabled&&challengeConfig\?\.googleClientId/, 'the gate must expose the existing Google sign-in only when configured');
assert.match(challengeHtml, /await saveChallengeNickname\(\{preventDefault\(\)\{\}\}\)/, 'the modal nickname must reuse the existing profile save flow');
assert.match(challengeHtml, /id="repeatSame" hidden>↻ Repetir esta jogada<\/button>/, 'the HBR2 Infinite death screen must offer a same-scenario replay');
assert.match(challengeHtml, /lives=Math\.max\(0,lives-1\);\s*popup\(r\.ev\.who===0\?/, 'a defensive interception must consume exactly one life');
assert.match(challengeHtml, /lives=Math\.max\(0,lives-1\);popup\('Finalização não convertida\./, 'a missed shot in Infinite must consume one life instead of ending the run immediately');
assert.match(challengeHtml, /const infiniteContinue=n==5&&!DIA&&lives>0;[\s\S]*setTimeout\(\(\)=>\{if\(n===5&&!DIA&&lives>0\)\{close0\(\);void novo\(\)\}\},900\)/, 'an Infinite failure with lives remaining must automatically load the next HBR2 map');
assert.match(challengeHtml, /const finalInfinite=n==5&&!DIA&&lives<=0;/, 'Infinite must end only when all three lives are exhausted');
assert.match(challengeHtml, /<option value="challenge-global">Desafio — Global \(5 desafios\)<\/option>/, 'the official ranking must aggregate all five standard challenges');
assert.match(challengeHtml, /return startChallengeRankedRun\('challenge-global'\)/, 'the standard five-challenge series must use one aggregate run');
assert.match(challengeHtml, /finishChallengeRankedRun\(challengeSeriesScore,challengeSeriesWins,hard\)/, 'the completed official series must submit accumulated points');
assert.match(challengeHtml, /n===challengeSeriesNext/, 'the official ranking must only count the five challenges in order');
assert.match(challengeHtml, /challengeSeriesNext===S\.length/, 'the global result must be sent only after challenge five');
assert.doesNotMatch(challengeHtml, /startChallengeRankedRun\('daily-challenge'\)/, 'the local daily challenge must not be mixed into the official ranking');
assert.match(challengeHtml, /askGoogleStatsMigration/, 'Google linking must ask whether to retain visitor stats');
assert.match(challengeHtml, /Sim, manter stats/, 'the Google migration prompt must expose the keep-stats choice');
assert.match(challengeHtml, /Não, manter separado/, 'the Google migration prompt must expose the no-merge choice');
assert.match(challengeHtml, /order-action/, 'planned actions must be selectable for editing');
assert.match(challengeHtml, /order-delete/, 'planned actions must have a separate delete control');
assert.match(challengeHtml, /selectedOrder\?\.type==='move'/, 'selecting a movement must enable target editing');
assert.match(challengeHtml, /selectedOrder\?\.type==='shot'/, 'selected shot must be visually distinct');
assert.match(challengeHtml, /o\.k\?\.manualTarget/, 'a manually edited direct pass must keep its chosen target instead of recalculating it');
assert.match(challengeHtml, /action\.manualTarget=true/, 'editing the first pass target must activate manual targeting');
assert.match(challengeHtml, /selectedOrder\?\.type==='carry'/, 'carry must be selectable as an editable planned action');
assert.match(challengeHtml, /drag==='c'/, 'the carry target must support dragging on the field');
assert.match(challengeHtml, /\$\('again'\)\.hidden=Boolean\(window\.HBR2_DAILY_CANDIDATE\)/, 'official wins must expose the replay button while HBR2 candidate playtests do not');
assert.match(challengeHtml, /\$\('repeatSame'\)\.hidden=!\(window\.HBR2_DAILY_CANDIDATE&&finalInfinite&&GEN\?\.hbr2&&!GEN\?\.won\)/, 'same-scenario replay must be restricted to the secret HBR2 playtest, never public Infinite mode');
assert.match(challengeHtml, /\$\('repeatSame'\)\.onclick=\(\)=>\{if\(!window\.HBR2_DAILY_CANDIDATE\|\|n!==5\|\|DIA\|\|!GEN\?\.hbr2\)return/, 'the replay handler must refuse execution outside the secret HBR2 playtest');
assert.match(challengeHtml, /challengeRunId=null;challengeRunPromise=Promise\.resolve\(null\);challengeRunFinished=true;load\(\)/, 'debug replays must not add duplicate points to the ranking');
assert.match(challengeHtml, /<canvas id="c" width="1200" height="540">/, 'the Haxball field dimensions must remain unchanged');
assert.match(challengeHtml, /player:Object\.freeze\(\{radius:15,invMass:0\.5,bCoef:0,damping:0\.96,acceleration:0\.11/, 'the player physics constants must remain present');
assert.match(challengeHtml, /ball:Object\.freeze\(\{radius:6\.25,bCoef:0\.4,invMass:1\.5,damping:0\.99\}\)/, 'the ball physics constants must remain present');

const dataDir = await mkdtemp(path.join(os.tmpdir(), 'jojo-challenge-ranking-'));

// Store-level coverage: Google is only a private account key; the player owns the public nickname.
{
  const legacyGuestDir = path.join(dataDir, 'legacy-guest-store');
  const legacyGuestStore = createChallengeRankingStore(legacyGuestDir);
  const legacyGuest = legacyGuestStore.createProfile({ displayName: 'Jogador-OLD1', provider: 'guest', nicknameSet: false });
  const migratedGuestStore = createChallengeRankingStore(legacyGuestDir);
  const migratedGuestProfile = migratedGuestStore.profileForToken(legacyGuest.token);
  assert.equal(migratedGuestStore.publicProfile(migratedGuestProfile).nicknameSet, true, 'existing guest profiles must be upgraded to use their generated public alias');
  assert.equal(migratedGuestProfile.displayName, 'Jogador-OLD1', 'existing guest aliases must be preserved during migration');
  const migratedDisk = JSON.parse(readFileSync(path.join(legacyGuestDir, 'challenge-ranking.json'), 'utf8'));
  assert.equal(migratedDisk.profiles[0].nicknameSet, true, 'the guest ranking migration must persist the anonymous alias across restarts');

  const store = createChallengeRankingStore(path.join(dataDir, 'google-link-store'));
  const guest = store.createProfile({ displayName: 'Nome Público', provider: 'guest', nicknameSet: true });
  const guestProfile = store.profileForToken(guest.token);
  const started = store.startRun(guestProfile, 'fixed-2');
  await new Promise(resolve => setTimeout(resolve, 1600));
  const finished = store.finishRun(guestProfile, { runId: started.runId, score: 1350, wins: 1, hard: true });
  assert.equal(finished.accepted, true);

  const googleAccount = store.linkGoogle(null, { sub: 'private-google-subject-test' });
  const emptyGoogleProfile = store.profileForToken(googleAccount.token);
  assert.equal(store.publicProfile(emptyGoogleProfile).nicknameSet, false);
  assert.throws(
    () => store.startRun(emptyGoogleProfile, 'fixed-1'),
    /Escolha seu nome público/,
    'a Google identity must choose a public nickname before ranked matches'
  );

  const linked = store.linkGoogle(guestProfile, { sub: 'private-google-subject-test', preserveStats: true, displayName: 'Nome Editado' });
  const linkedProfile = store.profileForToken(linked.token);
  const publicProfile = store.publicProfile(linkedProfile);
  assert.equal(publicProfile.provider, 'google');
  assert.equal(publicProfile.displayName, 'Nome Editado', 'the player may confirm or change their public nickname while linking Google');
  assert.equal(publicProfile.nicknameSet, true);
  assert.equal(publicProfile.stats.matchesPlayed, 1, 'guest match history must be transferred');
  assert.equal(publicProfile.stats.totalWins, 1);
  assert.equal(publicProfile.stats.totalPoints, 1350);
  assert.equal(Object.hasOwn(publicProfile, 'email'), false, 'Google email must never be exposed in the public profile');
  assert.equal(Object.hasOwn(publicProfile, 'googleSub'), false, 'Google subject must remain private');
  const history = store.history(linkedProfile);
  assert.equal(history.entries.length, 1);
  assert.equal(history.entries[0].score, 1350);
  assert.equal(history.entries[0].hard, true);
  assert.equal(store.leaderboard('fixed-2').entries[0].nickname, 'Nome Editado');

  const separateGuest = store.createProfile({ displayName: 'Visitante Separado', provider: 'guest', nicknameSet: true });
  const separateGuestProfile = store.profileForToken(separateGuest.token);
  const separateRun = store.startRun(separateGuestProfile, 'fixed-3');
  await new Promise(resolve => setTimeout(resolve, 1600));
  store.finishRun(separateGuestProfile, { runId: separateRun.runId, score: 850, wins: 1, hard: false });
  const existingBeforeNoMerge = store.publicProfile(linkedProfile).stats.totalPoints;
  const noMerge = store.linkGoogle(separateGuestProfile, { sub: 'private-google-subject-test', preserveStats: false, displayName: 'Visitante Separado' });
  const googleProfileAfterNoMerge = store.profileForToken(noMerge.token);
  assert.equal(noMerge.statsMerged, false, 'choosing not to keep visitor stats must not merge them');
  assert.equal(store.publicProfile(googleProfileAfterNoMerge).stats.totalPoints, existingBeforeNoMerge, 'the existing Google account stats must remain unchanged');
  assert.equal(store.publicProfile(googleProfileAfterNoMerge).displayName, 'Visitante Separado', 'the selected public nickname must remain editable even when stats are not merged');
  assert.equal(store.publicProfile(store.profileForToken(separateGuest.token)).stats.totalPoints, 850, 'guest stats must remain in the separate visitor profile');
  assert.equal(store.history(googleProfileAfterNoMerge).entries.length, 1, 'the Google history must not receive the visitor match');
}

const port = await unusedPort();
let instance = await startServer({ port, dataDir });
try {
  const config = await api(instance.baseUrl, '/api/challenge/config');
  assert.equal(config.status, 200);
  assert.equal(config.data.guestEnabled, true);
  assert.equal(config.data.googleEnabled, false);

  const created = await api(instance.baseUrl, '/api/challenge/guest', { method: 'POST', body: { nickname: '  Jojo   Tester  ', nicknameSet: false } });
  assert.equal(created.status, 201);
  assert.equal(created.data.profile.displayName, 'Jojo Tester');
  assert.equal(created.data.profile.nicknameSet, true, 'anonymous visitors must be ranked with their generated public name');
  assert.ok(created.data.token.length >= 40);
  const token = created.data.token;

  const me = await api(instance.baseUrl, '/api/challenge/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.profile.id, created.data.profile.id);

  const renamed = await api(instance.baseUrl, '/api/challenge/profile', { method: 'POST', token, body: { nickname: 'JOJO 10' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.profile.displayName, 'JOJO 10');
  assert.equal(renamed.data.profile.nicknameSet, true);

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

  const dailyStart = await api(instance.baseUrl, '/api/challenge/runs', { method: 'POST', token, body: { board: 'daily-challenge' } });
  assert.equal(dailyStart.status, 201);
  await new Promise(resolve => setTimeout(resolve, 1600));
  const dailyFinish = await api(instance.baseUrl, '/api/challenge/runs/' + dailyStart.data.runId + '/finish', {
    method: 'POST', token, body: { score: 1800, wins: 1, hard: true }
  });
  assert.equal(dailyFinish.status, 200, 'daily scoring must accept the real challenge score range');
  const dailyBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=daily-challenge');
  assert.equal(dailyBoard.status, 200);
  assert.equal(dailyBoard.data.entries[0].score, 1800);
  assert.ok(dailyBoard.data.date, 'daily board must be scoped to the Sao Paulo date');

  const fixedStart = await api(instance.baseUrl, '/api/challenge/runs', { method: 'POST', token, body: { board: 'fixed-1' } });
  await new Promise(resolve => setTimeout(resolve, 1600));
  const fixedFinish = await api(instance.baseUrl, '/api/challenge/runs/' + fixedStart.data.runId + '/finish', {
    method: 'POST', token, body: { score: 1200, wins: 1, hard: true }
  });
  assert.equal(fixedFinish.status, 200);
  const fixedBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=fixed-1');
  assert.equal(fixedBoard.data.entries[0].score, 1200);

  const challengeSeriesStart = await api(instance.baseUrl, '/api/challenge/runs', { method: 'POST', token, body: { board: 'challenge-global' } });
  assert.equal(challengeSeriesStart.status, 201);
  await new Promise(resolve => setTimeout(resolve, 1600));
  const challengeSeriesFinish = await api(instance.baseUrl, '/api/challenge/runs/' + challengeSeriesStart.data.runId + '/finish', {
    method: 'POST', token, body: { score: 8000, wins: 5, hard: false }
  });
  assert.equal(challengeSeriesFinish.status, 200, 'combined scores from the five official challenges must be accepted');
  const challengeGlobal = await api(instance.baseUrl, '/api/challenge/leaderboard?board=challenge-global', { token });
  assert.equal(challengeGlobal.status, 200);
  assert.equal(challengeGlobal.data.entries[0].score, 8000);
  assert.equal(challengeGlobal.data.entries[0].nickname, 'JOJO 10');

  const historyResult = await api(instance.baseUrl, '/api/challenge/history', { token });
  assert.equal(historyResult.status, 200);
  assert.equal(historyResult.data.stats.matchesPlayed, 8);
  assert.equal(historyResult.data.stats.totalWins, 8);
  assert.equal(historyResult.data.stats.totalPoints, 12500);
  assert.equal(historyResult.data.stats.hardMatches, 2);
  assert.equal(historyResult.data.stats.fixedChallengesWon, 6);
  assert.equal(historyResult.data.entries.length, 4);

  await stopServer(instance.child);
  instance = await startServer({ port, dataDir });
  const persistedMe = await api(instance.baseUrl, '/api/challenge/me', { token });
  assert.equal(persistedMe.status, 200, 'guest token must remain valid after VPS service restart');
  const persistedBoard = await api(instance.baseUrl, '/api/challenge/leaderboard?board=infinite-global');
  assert.equal(persistedBoard.data.entries[0].score, 1500);
  const persistedHistory = await api(instance.baseUrl, '/api/challenge/history', { token });
  assert.equal(persistedHistory.data.stats.matchesPlayed, 8);
  assert.equal(persistedHistory.data.stats.fixedChallengesWon, 6);
  assert.equal(persistedHistory.data.entries.length, 4);

  console.log('Challenge ranking API tests passed: guest identity, public nickname, private Google linking, merged history and stats, ownership, score bounds, duplicate protection, weekly/global/fixed boards, persistence.');
} finally {
  await stopServer(instance.child);
  await rm(dataDir, { recursive: true, force: true });
}
