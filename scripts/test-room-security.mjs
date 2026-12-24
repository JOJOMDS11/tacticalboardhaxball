import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const PNG_HEADER = Buffer.alloc(24);
PNG_HEADER.set([137, 80, 78, 71, 13, 10, 26, 10]);
PNG_HEADER.writeUInt32BE(13, 8);
PNG_HEADER.write('IHDR', 12, 'ascii');
PNG_HEADER.writeUInt32BE(1, 16);
PNG_HEADER.writeUInt32BE(1, 20);
const PNG_DATA_URL = 'data:image/png;base64,' + PNG_HEADER.toString('base64');
const client = await readFile(new URL('../src/collaboration/rooms.js', import.meta.url), 'utf8');
const serverSource = await readFile(new URL('../server/rooms-server.js', import.meta.url), 'utf8');
const app = await readFile(new URL('../main.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

assert.match(client, /VITE_ROOMS_API_URL/);
assert.doesNotMatch(client, /firebase|signInAnonymously|Realtime Database/i);
assert.match(client, /publishCursor/);
assert.match(client, /reconnectEvents/,'SSE connections must reconnect automatically');
assert.ok(client.includes('retryDelay = Math.min(retryDelay * 2, 15000)'), 'SSE retry delay must use bounded exponential backoff');
assert.match(client, /replay-upload/,'HBR2 uploads must go directly to private object storage');
assert.doesNotMatch(client, /toBase64|fromBase64/,'browser must not Base64-encode shared HBR2 files');
assert.match(client, /setDrawPermission/);
assert.match(client, /kickMember/,'room client must expose participant ejection');
assert.match(client,/clearMemberDrawings/,'the host must be able to clear one participant\'s drawings');
assert.match(client,/publishActivity/,'connected members must report real user activity');
assert.match(client, /eventName === 'kicked'/,'removed participants must receive a terminal kicked event');
assert.ok(client.includes('/api/donations/pix'), 'custom PIX requests must use the private rooms-server endpoint');
assert.doesNotMatch(client + app + html, /MERCADOPAGO_ACCESS_TOKEN/, 'private Mercado Pago token must never ship in frontend code');
assert.match(serverSource, /X-Idempotency-Key/, 'PIX creation must prevent duplicate charges with an idempotency key');
assert.match(serverSource, /payment_method_id:'pix'/, 'PIX creation must explicitly select the Pix payment method');
assert.match(serverSource, /permission\.set/);
assert.match(serverSource, /type === 'member\.kick'/,'the rooms server must implement participant ejection');
assert.match(serverSource,/MEMBER_AWAY_AFTER_MS = 10 \* 60 \* 1000/,'members must become away after ten minutes of inactivity');
assert.match(serverSource,/MEMBER_KICK_AFTER_MS = 20 \* 60 \* 1000/,'inactive guests must be removed after twenty minutes');
assert.match(serverSource,/type === 'member\.activity'/,'room activity must be reported to the server');
assert.match(serverSource,/type === 'member\.drawings\.clear'/,'the host must be able to clear drawings from one member');
assert.match(serverSource, /Somente o dono da sala pode expulsar participantes/,'only the room owner may eject a participant');
assert.match(serverSource, /zoom: Math\.max\(0\.5, Math\.min\(3, Number\(s\.zoom\) \|\| 1\)\)/, 'room replay state must persist the synchronized camera zoom');
assert.match(serverSource,/cameraOffsetX:/,'room replay state must synchronize horizontal camera panning');
assert.match(serverSource,/cameraOffsetY:/,'room replay state must synchronize vertical camera panning');
assert.match(serverSource,/sendDonationApprovalEmail\(payment\)/,'approved PIX payments must trigger a deduplicated notification email');
assert.match(serverSource,/MERCADOPAGO_PAYER_EMAIL\|\|process\.env\.DONATION_NOTIFICATION_EMAIL/,'donor email can be omitted when a private payer fallback is configured');
assert.match(serverSource, /connectedMatches: s\.connectedMatches/, 'room replay state must synchronize the selected first and second periods');
assert.match(serverSource, /followTarget: \(s\.followTarget === 'ball'/, 'room replay state must synchronize follow-camera target');
assert.match(serverSource, /member\.uid !== room\.hostUid/);
assert.match(serverSource, /!mayDraw/);
assert.match(serverSource, /text\/event-stream/);
assert.match(serverSource, /Authorization/);
assert.match(serverSource, /MAX_REPLAY_BYTES/);
assert.match(serverSource, /MAX_ROOM_MEMBERS = 10/);
assert.match(serverSource, /MAX_DRAWING_MEMBERS = 3/);
assert.match(serverSource, /MAX_ACTIVE_ROOMS = boundedPositiveInteger/);
assert.match(serverSource, /MAX_ACTIVE_PARTICIPANTS = boundedPositiveInteger/);
assert.match(serverSource, /MAX_RATE_LIMIT_ENTRIES = boundedPositiveInteger/);
assert.match(serverSource, /MAX_PENDING_REPLAY_UPLOADS = boundedPositiveInteger/);
assert.match(serverSource, /MAX_ACTIVE_SSE_CONNECTIONS = boundedPositiveInteger/);
assert.match(serverSource, /MAX_ROOM_DRAWING_CHARS = boundedPositiveInteger/);
assert.match(serverSource, /MAX_TOTAL_DRAWING_CHARS = boundedPositiveInteger/);
assert.match(serverSource, /memberDrawingRateLimits/);
assert.match(serverSource, /Serialize once per broadcast/);
assert.match(serverSource, /MAX_SSE_BUFFERED_BYTES/);
assert.match(serverSource, /server\.headersTimeout = 10_000/);
assert.match(serverSource, /server\.requestTimeout = 20_000/);
assert.match(serverSource, /ROOMS_ALLOW_LOOPBACK_ORIGINS === 'true'/, 'loopback CORS must require an explicit test-only flag');
assert.ok(serverSource.includes("origin === 'http://127.0.0.1:4173'"), 'local CORS exception must allow only the exact Playwright origin');
assert.match(serverSource, /function isSafePngDataUrl/);
assert.match(serverSource, /MAX_PERSISTED_ROOMS_BYTES/);
assert.match(serverSource, /entry[.]windowMs/, 'each rate-limit entry must retain its own window duration');
assert.match(serverSource, /Fail closed: never evict a still-active entry/, 'full rate-limit maps must reject new keys instead of evicting active limits');
assert.match(serverSource, /function activeRoomCount/);
assert.match(serverSource, /function activeParticipantCount/);
assert.ok(serverSource.includes('ROOM_TTL_MS = 30 * 60 * 1000'), 'room TTL must be 30 minutes');
assert.match(serverSource, /async function presignS3Post/);
assert.ok(serverSource.includes('function clientIp(req)'), 'PIX limiter must resolve the real IP behind the local proxy');
assert.ok(!serverSource.includes('const data = String(record.data'), 'HBR2 files must not be retained as Base64 in room state');
assert.match(app, /\.setDrawPermission/);
assert.match(app, /roomSession\.publishCursor/);
assert.match(app, /roomCanDraw/);
assert.match(app, /playing:this\.isPlaying,speed:this\.speed,zoom:this\.zoom/, 'replay camera zoom must be synchronized to room members');
assert.match(app, /renderRoomCursors/);
assert.match(app, /uid===session\?\.uid/, 'local cursor must not be rendered as a remote cursor');
assert.match(app, /kickPresses/, 'Replay must track the X key even without ball contact');
assert.match(app, /layoutReplayNameTags/, 'Replay player labels must avoid colliding with other players');
assert.match(app, /deferredRoomPlaybackState/, 'MP4 export must defer remote state without broadcasting its temporary frames');
assert.match(app, /createPixDonation/, 'PIX donation form must use the server-side payment endpoint');
assert.match(app, /selectedRoomMemberUid/);
assert.match(app, /renderHeatmaps/);
assert.match(app, /this\.replayPlayersLayer\.innerHTML/);
assert.match(client, /surface === 'replay'/);
assert.match(serverSource, /surfaces\[surface\]/);
assert.match(html, /id="replayBoard"/);
assert.match(html, /id="replayScorebar"/);
assert.match(html, /data-heatmap-team=/);
assert.match(html, /data-tab="replays"/);
assert.match(html, /id="roomMessages"/);
const roomChatRenderer = app.slice(app.indexOf('function appendRoomChatText'), app.indexOf('function roomCallbacks'));
assert.ok(roomChatRenderer.includes('document.createTextNode('), 'untrusted chat text must be inserted through text nodes, not HTML');
assert.match(roomChatRenderer, /name\.textContent=\(message\?\.name\|\|member\?\.name\|\|'Convidado'\)/, 'participant names must be rendered as text, not HTML');
assert.match(roomChatRenderer, /appendRoomChatText\(bubble,message\?\.text\|\|''\)/, 'chat bubbles must use the safe text/timecode renderer');
assert.doesNotMatch(roomChatRenderer, /\.innerHTML\s*=/, 'chat messages must never be interpreted as HTML');
assert.match(html, /id="roomParticipantCount"/,'the room panel must show the participant count');
assert.match(html, /id="roomCursorLayer"/);
assert.match(html, /id="replayTimelineMarkers"/, 'Replay timeline must show goals and X press markers');
assert.match(html, /id="replayFollowTarget"/, 'Replay must expose ball/player camera follow');
assert.match(html, /id="replayImportBtn"[\s\S]*?Importar \.hbr2/, 'the replay import control must remain available in the shared-room panel');
assert.match(html, /id="pixDonationDialog"/, 'custom PIX donation dialog must be present');
assert.doesNotMatch(html, /replayPlayerDossierDetails[^>]* open/, 'player dossier must start collapsed');
assert.match(html, /id="replayChallengePanel" class="replay-challenge-panel" hidden/, 'coaching challenge is hidden for now');
assert.doesNotMatch(html, /Tutoriais e dicas/);

const portServer = createServer();
await new Promise(resolve => portServer.listen(0, '127.0.0.1', resolve));
const port = portServer.address().port;
await new Promise(resolve => portServer.close(resolve));
const dataDir = await mkdtemp(path.join(os.tmpdir(), 'jojo-rooms-test-'));
const child = spawn(process.execPath, [new URL('../server/rooms-server.js', import.meta.url).pathname], {
  env: { ...process.env, ROOMS_HOST: '127.0.0.1', ROOMS_PORT: String(port), ROOMS_DATA_DIR: dataDir, ROOMS_ALLOWED_ORIGINS: 'https://haxballboard.netlify.app,https://tacticalboardhaxball.netlify.app', MERCADOPAGO_ACCESS_TOKEN: '' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let logs = '';
child.stdout.on('data', chunk => { logs += chunk.toString(); });
child.stderr.on('data', chunk => { logs += chunk.toString(); });
const base = 'http://127.0.0.1:' + port;
async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const response = await fetch(base + '/health');
      if (response.ok) return;
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error('Rooms server did not start: ' + logs);
}
async function post(url, body, token) {
  const response = await fetch(base + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {})
  });
  return { response, data: await response.json() };
}
try {
  await waitForServer();
  const publicHealth = await fetch(base + '/health');
  assert.deepEqual(await publicHealth.json(), { ok: true }, 'health endpoint must not disclose room counts or storage configuration');
  const allowedCors = await fetch(base + '/health', { headers: { Origin: 'https://haxballboard.netlify.app' } });
  assert.equal(allowedCors.headers.get('access-control-allow-origin'), 'https://haxballboard.netlify.app', 'configured production origin must be allowed');
  const previewOrigin = 'https://deploy-preview-33--haxballboard.netlify.app';
  const previewCors = await fetch(base + '/health', { headers: { Origin: previewOrigin } });
  assert.equal(previewCors.headers.get('access-control-allow-origin'), previewOrigin, `this site's exact Netlify deploy-preview hostname must be allowed`);
  const previewPreflight = await fetch(base + '/api/rooms', {
    method: 'OPTIONS',
    headers: {
      Origin: previewOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type'
    }
  });
  assert.equal(previewPreflight.status, 204, `room creation preflight must succeed from this site's Netlify preview`);
  assert.equal(previewPreflight.headers.get('access-control-allow-origin'), previewOrigin, 'the preview preflight must receive the matching CORS origin');
  const blockedCors = await fetch(base + '/health', { headers: { Origin: 'https://evil.example' } });
  assert.equal(blockedCors.status, 403, 'unknown browser origins must be rejected by the room server');
  const pixConfigResponse=await fetch(base+'/api/donations/pix/config');
  assert.equal(pixConfigResponse.status,200);
  assert.deepEqual(await pixConfigResponse.json(),{enabled:false,payerEmailFallbackConfigured:false,notificationEmailConfigured:false},'PIX must stay disabled until the private Mercado Pago token is configured');
  const invalidPix=await post('/api/donations/pix',{amount:0,email:'jojo@example.com'});
  assert.equal(invalidPix.response.status,400,'invalid PIX amount is rejected before payment creation');
  const unconfiguredPix=await post('/api/donations/pix',{amount:10,email:'jojo@example.com'});
  assert.equal(unconfiguredPix.response.status,503,'valid PIX request explains that private credentials are not configured');
  const invalidPixStatus=await fetch(base+'/api/donations/pix/not-a-payment/status');
  assert.equal(invalidPixStatus.status,400,'PIX status endpoint rejects malformed payment IDs');
  const unconfiguredPixStatus=await fetch(base+'/api/donations/pix/123456789/status');
  assert.equal(unconfiguredPixStatus.status,503,'PIX status endpoint never exposes payment status without the private server token');
  const created = await post('/api/rooms', { name: 'Dono', initialState: { teamSize: '3x3', mapType: 'futsal', players: [] } });
  assert.equal(created.response.status, 201);
  const code = created.data.code;
  assert.ok(created.data.snapshot.meta.expiresAt - created.data.snapshot.meta.createdAt <= 30 * 60 * 1000 + 1000, 'new rooms must expire after 30 minutes of inactivity');
  const hostToken = created.data.member.token;
  const joined = await post('/api/rooms/' + code + '/join', { name: 'Convidado' });
  assert.equal(joined.response.status, 200);
  const guestToken = joined.data.member.token;
  const deniedInitialCursor = await post('/api/rooms/' + code + '/actions', {
    type: 'cursor.publish', payload: { cursor: { x: 0.3, y: 0.4 } }
  }, guestToken);
  assert.equal(deniedInitialCursor.response.status, 403, 'a read-only participant cannot publish a visible mouse before drawing permission is granted');
  assert.equal(joined.data.member.canDraw, false);
  assert.equal(created.data.member.color, '#B917FF', 'the room owner cursor must use purple');
  assert.notEqual(joined.data.member.color, created.data.member.color, 'guest cursors must use a different colour');
  const noStorageUpload = await post('/api/rooms/' + code + '/replay-upload', { name: 'test.hbr2', size: 12 }, hostToken);
  assert.equal(noStorageUpload.response.status, 503, 'shared HBR2 upload must fail closed until private S3 storage is configured');

  const viewerPlayback = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.state', payload: { state: {
      frameIndex: 12, playing: false, speed: 1, followTarget: 'ball',
      passLinesEnabled: true, shotLaneEnabled: true, selectedHeatPlayerId: '7',
      annotationLoop: { startFrame: 10, endFrame: 20, matchIndex: 0, enabled: true, capturing: false }
    } }
  }, guestToken);
  assert.equal(viewerPlayback.response.status, 200, 'view-only participants can control shared replay playback');

  const denied = await post('/api/rooms/' + code + '/actions', {
    type: 'drawing.publish', payload: { dataUrl: PNG_DATA_URL }
  }, guestToken);
  assert.equal(denied.response.status, 403, 'participants cannot draw until the host grants permission');

  const guestCannotOpenChallenge = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.challenge', payload: { challenge: { question: 'O que você faria?', frameIndex: 12 } }
  }, guestToken);
  assert.equal(guestCannotOpenChallenge.response.status, 403, 'only the host can open coaching challenges');
  const hostChallenge = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.challenge', payload: { challenge: { id: 'challenge-1', question: 'O que você faria?', frameIndex: 12, matchIndex: 0, tick: 720 } }
  }, hostToken);
  assert.equal(hostChallenge.response.status, 200, 'the host can open a challenge');
  const guestCannotRespond = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.response', payload: { challengeId: 'challenge-1', annotations: [] }
  }, guestToken);
  assert.equal(guestCannotRespond.response.status, 403, 'a participant without drawing permission cannot submit a response');

  const grant = await post('/api/rooms/' + code + '/actions', {
    type: 'permission.set', payload: { targetUid: joined.data.member.uid, canDraw: true }
  }, hostToken);
  assert.equal(grant.response.status, 200);
  const allowed = await post('/api/rooms/' + code + '/actions', {
    type: 'drawing.publish', payload: { dataUrl: PNG_DATA_URL, surface: 'tactical' }
  }, guestToken);
  assert.equal(allowed.response.status, 200, 'granted participants can draw on the tactical board');
  const allowedReplay = await post('/api/rooms/' + code + '/actions', {
    type: 'drawing.publish', payload: { dataUrl: PNG_DATA_URL, surface: 'replay' }
  }, guestToken);
  assert.equal(allowedReplay.response.status, 200, 'granted participants can draw on the replay without replacing the tactical drawing');

  const annotations = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.annotations', payload: { annotations: [{ id: 'focus-1', type: 'focus', frameIndex: 12, matchIndex: 0, p1: { x: -20, y: -10 }, p2: { x: 20, y: 10 }, author: 'Convidado' }] }
  }, guestToken);
  assert.equal(annotations.response.status, 200, 'granted participants can publish structured frame annotations');
  const loopSync = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.state', payload: { state: {
      frameIndex: 12, playing: false, speed: 1, followTarget: 'ball',
      passLinesEnabled: true, shotLaneEnabled: true, selectedHeatPlayerId: '7',
      annotationLoop: { startFrame: 9, endFrame: 21, matchIndex: 0, enabled: true, capturing: false }
    } }
  }, guestToken);
  assert.equal(loopSync.response.status, 200, 'the loop interval must be synchronized after annotations are created');
  const response = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.response', payload: { challengeId: 'challenge-1', annotations: [{ id: 'move-1', type: 'move', frameIndex: 12, matchIndex: 0, playerId: '7', origin: { x: 0, y: 0 }, dest: { x: 30, y: 20 } }] }
  }, guestToken);
  assert.equal(response.response.status, 200, 'a participant with drawing permission can submit a coaching response');
  const guestCannotCloseChallenge = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.challenge', payload: { challenge: null }
  }, guestToken);
  assert.equal(guestCannotCloseChallenge.response.status, 403, 'only the host can close coaching challenges');

  const cursor = await post('/api/rooms/' + code + '/actions', {
    type: 'cursor.publish', payload: { cursor: { x: 0.4, y: 0.6 } }
  }, guestToken);
  assert.equal(cursor.response.status, 200);
  const throttledCursor = await post('/api/rooms/' + code + '/actions', {
    type: 'cursor.publish', payload: { cursor: { x: 0.41, y: 0.61 } }
  }, guestToken);
  assert.equal(throttledCursor.response.status, 200);
  assert.equal(throttledCursor.data.throttled, true, 'cursor updates must be throttled server-side');

  const chat = await post('/api/rooms/' + code + '/actions', {
    type: 'chat.send', payload: { text: '<img src=x onerror=alert(1)>' }
  }, guestToken);
  assert.equal(chat.response.status, 200);
const muted = await post('/api/rooms/' + code + '/actions', {
    type: 'chat.mute', payload: { targetUid: joined.data.member.uid, muted: true }
  }, hostToken);
  assert.equal(muted.response.status, 200, 'the room owner can mute a participant in chat');
  const mutedSend = await post('/api/rooms/' + code + '/actions', {
    type: 'chat.send', payload: { text: 'Esta mensagem deve ser bloqueada' }
  }, guestToken);
  assert.equal(mutedSend.response.status, 403, 'a muted participant cannot bypass the disabled composer');
  const unmuted = await post('/api/rooms/' + code + '/actions', {
    type: 'chat.mute', payload: { targetUid: joined.data.member.uid, muted: false }
  }, hostToken);
  assert.equal(unmuted.response.status, 200, 'the room owner can unmute a participant');
  const chatAgain = await post('/api/rooms/' + code + '/actions', {
    type: 'chat.send', payload: { text: 'Chat liberado novamente' }
  }, guestToken);
  assert.equal(chatAgain.response.status, 200, 'an unmuted participant can send messages again');

  const revoked = await post('/api/rooms/' + code + '/actions', {
    type: 'permission.set', payload: { targetUid: joined.data.member.uid, canDraw: false }
  }, hostToken);
  assert.equal(revoked.response.status, 200);
  const deniedAgain = await post('/api/rooms/' + code + '/actions', {
    type: 'drawing.publish', payload: { dataUrl: PNG_DATA_URL }
  }, guestToken);
  assert.equal(deniedAgain.response.status, 403);

  const forged = await post('/api/rooms/' + code + '/actions', {
    type: 'permission.set', payload: { targetUid: created.data.member.uid, canDraw: false }
  }, guestToken);
  assert.equal(forged.response.status, 403, 'only the room host can change drawing permissions');
  const closeChallenge = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.challenge', payload: { challenge: null }
  }, hostToken);
  assert.equal(closeChallenge.response.status, 200, 'the host can close a coaching challenge');
  const staleResponse = await post('/api/rooms/' + code + '/actions', {
    type: 'replay.response', payload: { challengeId: 'challenge-1', annotations: [] }
  }, hostToken);
  assert.equal(staleResponse.response.status, 409, 'responses to a closed challenge must be rejected');

  const events = await fetch(base + '/api/rooms/' + code + '/events', {
    headers: { Authorization: 'Bearer ' + hostToken, Accept: 'text/event-stream' }
  });
  assert.equal(events.status, 200);
  const reader = events.body.getReader();
  let eventText = '';
  for (let i = 0; i < 5 && !eventText.includes('event: snapshot'); i++) {
    const part = await reader.read();
    if (part.done) break;
    eventText += new TextDecoder().decode(part.value);
  }
  assert.match(eventText, /event: snapshot/);
  const snapshotEvent = eventText.split('\n\n').find(block =>
    block.split('\n').some(line => line.trim() === 'event: snapshot')
  );
  assert.ok(snapshotEvent, 'room snapshot event should be present');
  const snapshotDataLine = snapshotEvent.split('\n').find(line => line.startsWith('data:'));
  assert.ok(snapshotDataLine, 'room snapshot should contain a JSON payload');
  const snapshot = JSON.parse(snapshotDataLine.slice(5).trim());
  assert.equal(snapshot.replay.annotations[joined.data.member.uid][0].id, 'focus-1', 'frame annotations must persist in the room snapshot');
  assert.equal(snapshot.replay.annotations[joined.data.member.uid][0].loopStartFrame, 9, 'annotations in the captured interval must be pinned to its start');
  assert.equal(snapshot.replay.annotations[joined.data.member.uid][0].loopEndFrame, 21, 'annotations in the captured interval must be pinned to its end');
  assert.equal(snapshot.replay.state.passLinesEnabled, true, 'pass lines must be synchronized globally');
  assert.equal(snapshot.replay.state.shotLaneEnabled, true, 'shot-lane visibility must be synchronized globally');
  assert.equal(snapshot.replay.state.selectedHeatPlayerId, '7', 'the selected pass-line player must be synchronized globally');
  assert.equal(snapshot.replay.state.annotationLoop.enabled, true, 'loop state must be synchronized globally');
  assert.equal(snapshot.replay.state.annotationLoop.startFrame, 9);
  assert.equal(snapshot.replay.state.annotationLoop.endFrame, 21);
  assert.equal(snapshot.replay.challenge, null, 'a closed coaching challenge must be absent from the room snapshot');
  assert.ok(snapshot.chat.some(item => item.text === '<img src=x onerror=alert(1)>'), 'hostile chat markup must be preserved as inert text for safe DOM rendering');
  const drawings = snapshot.drawings[joined.data.member.uid].surfaces;
  assert.equal(drawings.tactical.dataUrl, PNG_DATA_URL);
  assert.equal(drawings.replay.dataUrl, PNG_DATA_URL);
  assert.notEqual(drawings.tactical.updatedAt, undefined);
  assert.notEqual(drawings.replay.updatedAt, undefined);
  await reader.cancel();

  const guestCannotKickHost=await post('/api/rooms/'+code+'/actions',{type:'member.kick',payload:{targetUid:created.data.member.uid}},guestToken);
  assert.equal(guestCannotKickHost.response.status,403,'viewers cannot eject the room owner or anyone else');
  const hostCannotKickSelf=await post('/api/rooms/'+code+'/actions',{type:'member.kick',payload:{targetUid:created.data.member.uid}},hostToken);
  assert.equal(hostCannotKickSelf.response.status,400,'the owner cannot eject themselves');
  const kicked=await post('/api/rooms/'+code+'/actions',{type:'member.kick',payload:{targetUid:joined.data.member.uid}},hostToken);
  assert.equal(kicked.response.status,200,'the room owner can eject a participant');
  const removedGuestAction=await post('/api/rooms/'+code+'/actions',{type:'chat.send',payload:{text:'Ainda estou aqui?'}},guestToken);
  assert.equal(removedGuestAction.response.status,401,'an ejected participant token must no longer authorize room actions');
  const replacementGuest=await post('/api/rooms/'+code+'/join',{name:'Participante reserva'});
  assert.equal(replacementGuest.response.status,200,'ejecting a participant must free a slot immediately');

  const cappedRoom = await post('/api/rooms', { name: 'Dono limite', initialState: { teamSize: '3x3', mapType: 'futsal', players: [] } });
  assert.equal(cappedRoom.response.status, 201);
  const cappedCode = cappedRoom.data.code;
  const cappedHostToken = cappedRoom.data.member.token;
  const cappedGuests = [];
  for (let index = 0; index < 9; index++) {
    const entry = await post('/api/rooms/' + cappedCode + '/join', { name: 'Convidado ' + (index + 1) });
    assert.equal(entry.response.status, 200, 'the room must allow up to ten participants including the owner');
    cappedGuests.push(entry.data);
  }
  const eleventh = await post('/api/rooms/' + cappedCode + '/join', { name: 'Participante 11' });
  assert.equal(eleventh.response.status, 409, 'the room must reject an eleventh participant');
  for (const guest of cappedGuests.slice(0, 2)) {
    const permitted = await post('/api/rooms/' + cappedCode + '/actions', {
      type: 'permission.set', payload: { targetUid: guest.member.uid, canDraw: true }
    }, cappedHostToken);
    assert.equal(permitted.response.status, 200, 'the owner may authorize two additional drawers');
  }
  const fourthDrawer = await post('/api/rooms/' + cappedCode + '/actions', {
    type: 'permission.set', payload: { targetUid: cappedGuests[2].member.uid, canDraw: true }
  }, cappedHostToken);
  assert.equal(fourthDrawer.response.status, 409, 'a fourth drawing participant must be rejected');

  const forwardedIp = '198.51.100.42';
  for (let attempt = 0; attempt < 5; attempt++) {
    const allowedAttempt = await fetch(base + '/api/donations/pix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': forwardedIp },
      body: JSON.stringify({ amount: 10, email: 'jojo@example.com' })
    });
    assert.equal(allowedAttempt.status, 503, 'first five donation attempts reach the configured-credentials check');
  }
  const blockedAttempt = await fetch(base + '/api/donations/pix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': forwardedIp },
    body: JSON.stringify({ amount: 10, email: 'jojo@example.com' })
  });
  assert.equal(blockedAttempt.status, 429, 'PIX rate limit must use the forwarded client IP behind the loopback proxy');
} finally {
  child.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 150));
  await rm(dataDir, { recursive: true, force: true });
}

async function withTemporaryRoomsServer(overrides, run) {
  const listener = createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const testPort = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  const testDataDir = await mkdtemp(path.join(os.tmpdir(), 'jojo-rooms-capacity-'));
  const testChild = spawn(process.execPath, [new URL('../server/rooms-server.js', import.meta.url).pathname], {
    env: {
      ...process.env,
      ROOMS_HOST: '127.0.0.1',
      ROOMS_PORT: String(testPort),
      ROOMS_DATA_DIR: testDataDir,
      ROOMS_ALLOWED_ORIGINS: 'https://haxballboard.netlify.app,https://tacticalboardhaxball.netlify.app',
      MERCADOPAGO_ACCESS_TOKEN: '',
      ...overrides
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let testLogs = '';
  testChild.stdout.on('data', chunk => { testLogs += chunk.toString(); });
  testChild.stderr.on('data', chunk => { testLogs += chunk.toString(); });
  const testBase = 'http://127.0.0.1:' + testPort;

  try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
      try {
        const response = await fetch(testBase + '/health');
        if (response.ok) {
          ready = true;
          break;
        }
      } catch (_) {}
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(ready, 'capacity test rooms server must start: ' + testLogs);
    await run(testBase);
  } finally {
    testChild.kill('SIGTERM');
    await new Promise(resolve => setTimeout(resolve, 150));
    await rm(testDataDir, { recursive: true, force: true });
  }
}

async function capacityPost(testBase, url, body) {
  const response = await fetch(testBase + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  return { response, data: await response.json() };
}

await withTemporaryRoomsServer({
  ROOMS_MAX_ACTIVE_ROOMS: '2',
  ROOMS_MAX_ACTIVE_PARTICIPANTS: '20',
  ROOMS_MAX_RATE_LIMIT_ENTRIES: '20'
}, async testBase => {
  const first = await capacityPost(testBase, '/api/rooms', { name: 'Sala 1' });
  const second = await capacityPost(testBase, '/api/rooms', { name: 'Sala 2' });
  const third = await capacityPost(testBase, '/api/rooms', { name: 'Sala 3' });
  assert.equal(first.response.status, 201);
  assert.equal(second.response.status, 201);
  assert.equal(third.response.status, 503, 'the server must reject room creation after the global active-room cap');
});

await withTemporaryRoomsServer({
  ROOMS_MAX_ACTIVE_ROOMS: '10',
  ROOMS_MAX_ACTIVE_PARTICIPANTS: '3',
  ROOMS_MAX_RATE_LIMIT_ENTRIES: '20'
}, async testBase => {
  const first = await capacityPost(testBase, '/api/rooms', { name: 'Sala A' });
  const second = await capacityPost(testBase, '/api/rooms', { name: 'Sala B' });
  assert.equal(first.response.status, 201);
  assert.equal(second.response.status, 201);

  const allowedJoin = await capacityPost(testBase, '/api/rooms/' + first.data.code + '/join', { name: 'Terceiro participante' });
  assert.equal(allowedJoin.response.status, 200, 'the global participant limit must allow its final available slot');

  const blockedJoin = await capacityPost(testBase, '/api/rooms/' + second.data.code + '/join', { name: 'Quarto participante' });
  assert.equal(blockedJoin.response.status, 503, 'the server must reject joins after the global participant cap');
});

await withTemporaryRoomsServer({
  ROOMS_MAX_ACTIVE_ROOMS: '10',
  ROOMS_MAX_ACTIVE_PARTICIPANTS: '20',
  ROOMS_MAX_RATE_LIMIT_ENTRIES: '2'
}, async testBase => {
  for (const ip of ['198.51.100.10', '198.51.100.11']) {
    const response = await fetch(testBase + '/api/donations/pix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ amount: 10, email: 'jojo@example.com' })
    });
    assert.equal(response.status, 503, 'rate-limit maps must accept entries up to their configured capacity');
  }

  const knownKeyStillWorks = await fetch(testBase + '/api/donations/pix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.10' },
    body: JSON.stringify({ amount: 10, email: 'jojo@example.com' })
  });
  assert.equal(knownKeyStillWorks.status, 503, 'a full map must preserve an existing active rate-limit entry');

  const excessKey = await fetch(testBase + '/api/donations/pix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.12' },
    body: JSON.stringify({ amount: 10, email: 'jojo@example.com' })
  });
  assert.equal(excessKey.status, 429, 'a full rate-limit map must fail closed for new keys');
});

console.log('Room auth, global capacity caps, bounded rate-limit maps, 10-member cap, 3-drawer cap, host-only ejection, 30-minute idle expiry, SSE retry, cursor throttling, private S3 fail-closed behaviour and PIX rate limits passed.');
