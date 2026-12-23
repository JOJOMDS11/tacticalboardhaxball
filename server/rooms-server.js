import http from 'node:http';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.ROOMS_PORT || 3400);
const HOST = process.env.ROOMS_HOST || '127.0.0.1';
const DATA_DIR = process.env.ROOMS_DATA_DIR || path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');
const ALLOWED_ORIGINS = (process.env.ROOMS_ALLOWED_ORIGINS || '*').split(',').map(v => v.trim()).filter(Boolean);
const MAX_BODY_BYTES = 14 * 1024 * 1024;
const MAX_REPLAY_BYTES = 8 * 1024 * 1024;
const MAX_DRAWING_CHARS = 1_800_000;
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CURSOR_COLORS = ['#B917FF', '#28C7FA', '#FFB454', '#45D483', '#FF6685', '#A5B4FC', '#F4D35E', '#F78C6B', '#23C7A5', '#A3E635', '#818CF8', '#FB7185', '#E879F9', '#FBBF24', '#67E8F9', '#C4B5FD'];

const rooms = new Map();
const pixRateLimits = new Map();
const pixStatusRateLimits = new Map();
let persistTimer = null;

function randomCode() {
  const bytes = randomBytes(12);
  return Array.from(bytes, byte => CODE_ALPHABET[byte & 31]).join('');
}
function cleanCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 12);
}
function cleanName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24) || 'Convidado';
}
function hashToken(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}
function tokensMatch(raw, storedHash) {
  if (!raw || !storedHash) return false;
  const a = Buffer.from(hashToken(raw), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
function colorForUid(uid, isHost = false, slot = null) {
  if (isHost) return CURSOR_COLORS[0];
  let hash = 0;
  for (const char of String(uid)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const index = Number.isInteger(slot) ? Math.max(0, slot) : hash;
  return CURSOR_COLORS[1 + (index % (CURSOR_COLORS.length - 1))];
}
function memberPublic(member, room) {
  return {
    uid: member.uid,
    name: member.name,
    online: Boolean(member.online),
    isHost: member.uid === room.hostUid,
    canDraw: member.uid === room.hostUid || Boolean(member.canDraw),
    color: member.color
  };
}
function membersList(room) {
  return Array.from(room.members.values()).map(member => memberPublic(member, room));
}
function snapshot(room, uid) {
  const member = room.members.get(uid);
  return {
    meta: {
      hostUid: room.hostUid,
      hostName: room.hostName,
      createdAt: room.createdAt,
      expiresAt: room.expiresAt
    },
    member: member ? memberPublic(member, room) : null,
    members: membersList(room),
    state: room.state,
    drawings: room.drawings,
    chat: room.chat.slice(-60),
    replay: room.replay,
    cursors: Object.fromEntries(room.cursors)
  };
}
function sendJson(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(value));
}
function readDonationNotificationLog(){
  try{return JSON.parse(fs.readFileSync(path.join(DATA_DIR,'donation-notifications.json'),'utf8'))||{};}catch(_){return{};}
}
function writeDonationNotificationLog(records){
  fs.mkdirSync(DATA_DIR,{recursive:true});const file=path.join(DATA_DIR,'donation-notifications.json'),temp=file+'.tmp';
  fs.writeFileSync(temp,JSON.stringify(records),{mode:0o600});fs.renameSync(temp,file);
}
function escapeEmailHtml(value){return String(value||'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
async function sendDonationApprovalEmail(payment){
  const id=String(payment?.id||'');if(!/^\d+$/.test(id))return false;
  const apiKey=String(process.env.RESEND_API_KEY||'').trim(),to=String(process.env.DONATION_NOTIFICATION_EMAIL||'').trim(),from=String(process.env.DONATION_EMAIL_FROM||'').trim();
  if(!apiKey||!to||!from)return false;
  const records=readDonationNotificationLog(),existing=records[id];if(existing?.state==='sent')return true;if(existing?.state==='sending'&&Date.now()-Number(existing.updatedAt||0)<120000)return false;
  records[id]={state:'sending',updatedAt:Date.now()};writeDonationNotificationLog(records);
  const metadata=payment.metadata&&typeof payment.metadata==='object'?payment.metadata:{},donor=String(metadata.donor_name||'Não informado').slice(0,80),message=String(metadata.donor_message||'').slice(0,120),amount=Number(payment.transaction_amount)||0;
  const subject='PIX aprovado · JOJO Haxball · R$ '+amount.toFixed(2).replace('.',',');
  const html='<h2>Doação PIX aprovada</h2><p><b>Valor:</b> R$ '+amount.toFixed(2).replace('.',',')+'</p><p><b>Nome:</b> '+escapeEmailHtml(donor)+'</p><p><b>Mensagem:</b><br>'+escapeEmailHtml(message||'Sem mensagem').replace(/\n/g,'<br>')+'</p><p><b>Pagamento:</b> '+escapeEmailHtml(id)+'</p>';
  try{
    const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json',Accept:'application/json','User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'},body:JSON.stringify({from,to:[to],subject,html}),signal:AbortSignal.timeout(12000)});
    if(!response.ok){const detail=await response.text().catch(()=> '');throw new Error('Resend HTTP '+response.status+' '+detail.slice(0,240));}
    records[id]={state:'sent',sentAt:Date.now()};writeDonationNotificationLog(records);return true;
  }catch(error){records[id]={state:'failed',failedAt:Date.now(),reason:String(error.message||error).slice(0,300)};writeDonationNotificationLog(records);console.error('[donations] approval email failed:',error.message);return false;}
}
async function fetchApprovedDonationPayment(paymentId){
  const accessToken=String(process.env.MERCADOPAGO_ACCESS_TOKEN||'').trim();if(!accessToken)return null;
  const response=await fetch('https://api.mercadopago.com/v1/payments/'+encodeURIComponent(String(paymentId)),{headers:{Authorization:'Bearer '+accessToken,Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!response.ok)return null;const payment=await response.json().catch(()=>null);
  if(!payment||!String(payment.description||'').startsWith('Doação JOJO Haxball'))return null;return payment;
}
function sendEvent(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  res.write('event: ' + event + '\n');
  res.write('data: ' + JSON.stringify(data) + '\n\n');
}
function broadcast(room, event, data) {
  for (const res of room.clients.values()) sendEvent(res, event, data);
}
function broadcastMembers(room) {
  broadcast(room, 'members', membersList(room));
}
function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const rows = Array.from(rooms.values()).map(room => ({
        code: room.code,
        hostUid: room.hostUid,
        hostName: room.hostName,
        createdAt: room.createdAt,
        expiresAt: room.expiresAt,
        state: room.state,
        drawings: room.drawings,
        chat: room.chat,
        replay: room.replay,
        members: Array.from(room.members.values()).map(member => ({
          uid: member.uid,
          name: member.name,
          tokenHash: member.tokenHash,
          canDraw: Boolean(member.canDraw),
          color: member.color,
          joinedAt: member.joinedAt,
          online: false
        }))
      }));
      const temp = DATA_FILE + '.tmp';
      fs.writeFileSync(temp, JSON.stringify(rows), { mode: 0o600 });
      fs.renameSync(temp, DATA_FILE);
    } catch (error) {
      console.error('[rooms] persistence failed:', error.message);
    }
  }, 350);
}
function loadPersistedRooms() {
  try {
    const rows = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    for (const saved of Array.isArray(rows) ? rows : []) {
      if (!saved.code || !saved.expiresAt || saved.expiresAt <= Date.now()) continue;
      const members = new Map();
      let cursorSlot = 0;
      for (const member of saved.members || []) {
        const isHost = member.uid === saved.hostUid;
        members.set(member.uid, {
          ...member,
          color: isHost ? CURSOR_COLORS[0] : colorForUid(member.uid, false, cursorSlot++),
          online: false,
          lastCursorAt: 0
        });
      }
      rooms.set(saved.code, {
        ...saved,
        replay: { file: null, state: null, annotations: {}, challenge: null, responses: {}, ...(saved.replay || {}) },
        members,
        clients: new Map(),
        cursors: new Map()
      });
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('[rooms] could not load saved rooms:', error.message);
  }
}
function createMember(room, name, isHost, resumeToken) {
  const uid = randomBytes(10).toString('hex');
  const token = randomBytes(32).toString('base64url');
  const member = {
    uid,
    name: cleanName(name),
    tokenHash: hashToken(token),
    canDraw: Boolean(isHost),
    color: colorForUid(uid, false, Math.max(0, room.members.size - 1)),
    joinedAt: Date.now(),
    online: false,
    lastCursorAt: 0
  };
  room.members.set(uid, member);
  return { member, token };
}
function resumeMember(room, name, resumeToken) {
  if (!resumeToken) return null;
  for (const member of room.members.values()) {
    if (tokensMatch(resumeToken, member.tokenHash)) {
      member.name = cleanName(name || member.name);
      member.online = false;
      return { member, token: resumeToken };
    }
  }
  return null;
}
function normalizeInitialState(input, uid) {
  const safe = input && typeof input === 'object' ? input : {};
  const players = {};
  for (const player of Array.isArray(safe.players) ? safe.players.slice(0, 24) : []) {
    if (!player || player.uid === undefined) continue;
    const key = String(player.uid).slice(0, 64);
    players[key] = {
      uid: key,
      id: String(player.id || '').slice(0, 24),
      team: ['red', 'blue', 'ball', 'spectator'].includes(player.team) ? player.team : 'spectator',
      x: Math.max(0, Math.min(1, Number(player.x) || 0)),
      y: Math.max(0, Math.min(1, Number(player.y) || 0)),
      size: Math.max(6, Math.min(64, Number(player.size) || 29)),
      updatedBy: uid,
      updatedAt: Date.now()
    };
  }
  return {
    config: {
      teamSize: ['3x3', '4x4', '7x7', '11x11'].includes(safe.teamSize) ? safe.teamSize : '3x3',
      mapType: String(safe.mapType || 'futsal').slice(0, 40),
      redFormation: ['442', '433', '352', '343'].includes(safe.redFormation) ? safe.redFormation : '442',
      blueFormation: ['442', '433', '352', '343'].includes(safe.blueFormation) ? safe.blueFormation : '442',
      updatedBy: uid,
      updatedAt: Date.now()
    },
    settings: {
      primaryColor: String(safe.primaryColor || '#B917FF').slice(0, 32),
      secondaryColor: String(safe.secondaryColor || '#ff0000').slice(0, 32),
      redShadowColor: String(safe.redShadowColor || '#ff4444').slice(0, 32),
      blueShadowColor: String(safe.blueShadowColor || '#4444ff').slice(0, 32),
      shadowsEnabled: Boolean(safe.shadowsEnabled),
      updatedBy: uid,
      updatedAt: Date.now()
    },
    players
  };
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('A solicitação ultrapassou o limite permitido.'), { status: 413 }));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
function getBearer(req) {
  const value = String(req.headers.authorization || '');
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}
function authorize(req, room) {
  const token = getBearer(req);
  if (!token) return null;
  for (const member of room.members.values()) {
    if (tokensMatch(token, member.tokenHash)) return member;
  }
  return null;
}
function requireDraw(member) {
  return member.uid === member.roomHostUid || Boolean(member.canDraw);
}
function makeRoom(name, initialState) {
  let code = randomCode();
  while (rooms.has(code)) code = randomCode();
  const hostUid = randomBytes(10).toString('hex');
  const token = randomBytes(32).toString('base64url');
  const room = {
    code,
    hostUid,
    hostName: cleanName(name),
    createdAt: Date.now(),
    expiresAt: Date.now() + ROOM_TTL_MS,
    state: null,
    drawings: {},
    chat: [],
    replay: { file: null, state: null, annotations: {}, challenge: null, responses: {} },
    members: new Map(),
    clients: new Map(),
    cursors: new Map()
  };
  const member = {
    uid: hostUid,
    name: room.hostName,
    tokenHash: hashToken(token),
    canDraw: true,
    color: colorForUid(hostUid, true),
    joinedAt: Date.now(),
    online: false,
    lastCursorAt: 0
  };
  room.members.set(hostUid, member);
  room.state = normalizeInitialState(initialState, hostUid);
  rooms.set(code, room);
  schedulePersist();
  return { room, member, token };
}
function findRoute(pathname) {
  const match = pathname.match(/^\/api\/rooms\/([A-Z2-9]{12})\/(join|events|actions)$/i);
  return match ? { code: cleanCode(match[1]), action: match[2].toLowerCase() } : null;
}
function setCors(req, res) {
  const origin = String(req.headers.origin || '');
  if (ALLOWED_ORIGINS.includes('*')) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  } else if (!origin || ALLOWED_ORIGINS.includes(origin)) {
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else {
    return false;
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  return true;
}
function actionResponse(room, member, type, payload) {
  const payloadData = payload && typeof payload === 'object' ? payload : {};
  const mayDraw = member.uid === room.hostUid || Boolean(member.canDraw);
  if (type === 'board.publish') {
    if (!mayDraw) throw Object.assign(new Error('O dono da sala ainda não liberou o desenho para você.'), { status: 403 });
    room.state = normalizeInitialState(payloadData.snapshot, member.uid);
    broadcast(room, 'board', room.state);
  } else if (type === 'settings.publish') {
    if (!mayDraw) throw Object.assign(new Error('Você não tem permissão para editar o quadro.'), { status: 403 });
    const s = payloadData.snapshot || {};
    room.state = room.state || { config: {}, settings: {}, players: {} };
    room.state.settings = {
      primaryColor: String(s.primaryColor || '#B917FF').slice(0, 32),
      secondaryColor: String(s.secondaryColor || '#ff0000').slice(0, 32),
      redShadowColor: String(s.redShadowColor || '#ff4444').slice(0, 32),
      blueShadowColor: String(s.blueShadowColor || '#4444ff').slice(0, 32),
      shadowsEnabled: Boolean(s.shadowsEnabled),
      updatedBy: member.uid,
      updatedAt: Date.now()
    };
    broadcast(room, 'board', room.state);
  } else if (type === 'player.publish') {
    if (!mayDraw) throw Object.assign(new Error('Você não tem permissão para mover jogadores.'), { status: 403 });
    const p = payloadData.player;
    if (!p || p.uid === undefined) throw Object.assign(new Error('Jogador inválido.'), { status: 400 });
    const key = String(p.uid).slice(0, 64);
    room.state = room.state || { config: {}, settings: {}, players: {} };
    room.state.players = room.state.players || {};
    room.state.players[key] = {
      uid: key,
      id: String(p.id || '').slice(0, 24),
      team: ['red', 'blue', 'ball', 'spectator'].includes(p.team) ? p.team : 'spectator',
      x: Math.max(0, Math.min(1, Number(p.x) || 0)),
      y: Math.max(0, Math.min(1, Number(p.y) || 0)),
      size: Math.max(6, Math.min(64, Number(p.size) || 29)),
      updatedBy: member.uid,
      updatedAt: Date.now()
    };
    broadcast(room, 'board', room.state);
  } else if (type === 'drawing.publish') {
    if (!mayDraw) throw Object.assign(new Error('Você não tem permissão para desenhar.'), { status: 403 });
    const dataUrl = String(payloadData.dataUrl || '');
    if (!dataUrl.startsWith('data:image/png;base64,') || dataUrl.length > MAX_DRAWING_CHARS) {
      throw Object.assign(new Error('A imagem do desenho é inválida ou ultrapassa o limite.'), { status: 413 });
    }
    const surface = payloadData.surface === 'replay' ? 'replay' : 'tactical';
    const previous = room.drawings[member.uid] || {};
    const surfaces = { ...(previous.surfaces || {}) };
    if (previous.dataUrl && !previous.surface && !surfaces.tactical) {
      surfaces.tactical = { dataUrl: previous.dataUrl, updatedAt: previous.updatedAt || 0, updatedBy: previous.updatedBy || member.uid };
    }
    surfaces[surface] = { dataUrl, updatedAt: Date.now(), updatedBy: member.uid };
    room.drawings[member.uid] = {
      surfaces,
      dataUrl,
      surface,
      updatedAt: surfaces[surface].updatedAt,
      updatedBy: member.uid
    };
    broadcast(room, 'drawings', room.drawings);
    schedulePersist();
  } else if (type === 'chat.send') {
    const message = String(payloadData.text || '').trim().slice(0, 500);
    if (!message) throw Object.assign(new Error('Digite uma mensagem antes de enviar.'), { status: 400 });
    room.chat.push({ id: randomBytes(8).toString('hex'), uid: member.uid, name: member.name, text: message, createdAt: Date.now() });
    room.chat = room.chat.slice(-200);
    broadcast(room, 'chat', room.chat.slice(-60));
    schedulePersist();
  } else if (type === 'replay.annotations') {
    if (!mayDraw) throw Object.assign(new Error('Você não tem permissão para editar as anotações do replay.'), { status: 403 });
    const annotations = Array.isArray(payloadData.annotations) ? payloadData.annotations.slice(-500) : [];
    if (JSON.stringify(annotations).length > 1200000) {
      throw Object.assign(new Error('As anotações ultrapassaram o limite de compartilhamento.'), { status: 413 });
    }
    room.replay.annotations = room.replay.annotations || {};
    room.replay.annotations[member.uid] = annotations;
    broadcast(room, 'replay-annotations', room.replay.annotations);
    schedulePersist();
  } else if (type === 'replay.challenge') {
    if (member.uid !== room.hostUid) throw Object.assign(new Error('Somente o dono pode iniciar ou encerrar um desafio.'), { status: 403 });
    const challenge = payloadData.challenge;
    if (challenge === null || challenge === undefined) {
      room.replay.challenge = null;
      room.replay.responses = {};
    } else {
      const question = String(challenge.question || '').trim().slice(0, 240);
      if (!question) throw Object.assign(new Error('Escreva a pergunta do desafio.'), { status: 400 });
      room.replay.challenge = {
        id: String(challenge.id || randomBytes(8).toString('hex')).slice(0, 100),
        question,
        frameIndex: Math.max(0, Math.floor(Number(challenge.frameIndex) || 0)),
        matchIndex: Math.max(0, Math.floor(Number(challenge.matchIndex) || 0)),
        tick: Math.max(0, Number(challenge.tick) || 0),
        fileHash: String(challenge.fileHash || '').slice(0, 80),
        createdAt: Date.now(),
        createdBy: member.uid
      };
      room.replay.responses = {};
    }
    broadcast(room, 'replay-challenge', room.replay.challenge);
    broadcast(room, 'replay-responses', room.replay.responses);
    schedulePersist();
  } else if (type === 'replay.response') {
    if (!mayDraw) throw Object.assign(new Error('O dono da sala precisa liberar sua permissão para responder ao desafio.'), { status: 403 });
    const challenge = room.replay.challenge;
    if (!challenge || String(payloadData.challengeId || '') !== String(challenge.id)) {
      throw Object.assign(new Error('Este desafio não está mais aberto.'), { status: 409 });
    }
    const annotations = Array.isArray(payloadData.annotations) ? payloadData.annotations.slice(-200) : [];
    if (JSON.stringify(annotations).length > 600000) {
      throw Object.assign(new Error('A resposta ultrapassou o limite de compartilhamento.'), { status: 413 });
    }
    room.replay.responses = room.replay.responses || {};
    room.replay.responses[member.uid] = {
      uid: member.uid,
      name: member.name,
      color: member.color,
      annotations,
      submittedAt: Date.now()
    };
    broadcast(room, 'replay-responses', room.replay.responses);
    schedulePersist();
  } else if (type === 'replay.file') {
    if (!mayDraw) throw Object.assign(new Error('Você não tem permissão para compartilhar um replay.'), { status: 403 });
    const record = payloadData.record || {};
    const data = String(record.data || '');
    if (!String(record.name || '').toLowerCase().endsWith('.hbr2') || !/^[A-Za-z0-9+/=]+$/.test(data) || Number(record.size) > MAX_REPLAY_BYTES || data.length > Math.ceil(MAX_REPLAY_BYTES * 4 / 3) + 8) {
      throw Object.assign(new Error('Arquivo HBR2 inválido ou acima do limite de 8 MB.'), { status: 413 });
    }
    room.replay.file = {
      name: String(record.name).slice(0, 180),
      type: 'application/octet-stream',
      size: Number(record.size) || 0,
      data,
      uploadedBy: member.uid,
      uploadedAt: Date.now()
    };
    broadcast(room, 'replay-file', room.replay.file);
    schedulePersist();
  } else if (type === 'replay.state') {
    // Participantes somente leitura também podem controlar a reprodução compartilhada.
    const s = payloadData.state || {};
    room.replay.state = {
      frameIndex: Math.max(0, Math.floor(Number(s.frameIndex) || 0)),
      playing: Boolean(s.playing),
      speed: Math.max(0.1, Math.min(8, Number(s.speed) || 1)),
      zoom: Math.max(0.5, Math.min(3, Number(s.zoom) || 1)),
      cameraOffsetX:Math.max(-1500,Math.min(1500,Number(s.cameraOffsetX)||0)),
      cameraOffsetY:Math.max(-1000,Math.min(1000,Number(s.cameraOffsetY)||0)),
      followTarget: (s.followTarget === 'ball' || /^[A-Za-z0-9_-]{1,64}$/.test(String(s.followTarget||''))) ? String(s.followTarget||'') : '',
      connectedMatches: s.connectedMatches && Number.isInteger(Number(s.connectedMatches.first)) && Number.isInteger(Number(s.connectedMatches.second)) && Number(s.connectedMatches.first) !== Number(s.connectedMatches.second)
        ? { first: Math.max(0, Math.min(100, Math.floor(Number(s.connectedMatches.first)))), second: Math.max(0, Math.min(100, Math.floor(Number(s.connectedMatches.second)))), swap: Boolean(s.connectedMatches.swap) }
        : null,
      closed: Boolean(s.closed),
      updatedBy: member.uid,
      updatedAt: Date.now()
    };
    broadcast(room, 'replay-state', room.replay.state);
    schedulePersist();
  } else if (type === 'cursor.publish') {
    const now = Date.now();
    if (now - (member.lastCursorAt || 0) < 45) return { throttled: true };
    member.lastCursorAt = now;
    if (payloadData.cursor === null || payloadData.cursor === undefined) {
      room.cursors.delete(member.uid);
    } else {
      const x = Number(payloadData.cursor.x), y = Number(payloadData.cursor.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw Object.assign(new Error('Posição do cursor inválida.'), { status: 400 });
      room.cursors.set(member.uid, {
        uid: member.uid,
        name: member.name,
        color: member.color,
        x: Math.max(0, Math.min(1, x)),
        y: Math.max(0, Math.min(1, y)),
        updatedAt: now
      });
    }
    broadcast(room, 'cursors', Object.fromEntries(room.cursors));
  } else if (type === 'permission.set') {
    if (member.uid !== room.hostUid) throw Object.assign(new Error('Somente o dono da sala pode mudar permissões.'), { status: 403 });
    const target = room.members.get(String(payloadData.targetUid || ''));
    if (!target || target.uid === room.hostUid || typeof payloadData.canDraw !== 'boolean') {
      throw Object.assign(new Error('Participante ou permissão inválida.'), { status: 400 });
    }
    target.canDraw = payloadData.canDraw;
    broadcastMembers(room);
    broadcast(room, 'permission', { uid: target.uid, canDraw: target.canDraw });
    schedulePersist();
  } else if (type === 'room.leave') {
    member.online = false;
    room.clients.delete(member.uid);
    room.cursors.delete(member.uid);
    broadcast(room, 'cursors', Object.fromEntries(room.cursors));
    broadcastMembers(room);
    schedulePersist();
  } else {
    throw Object.assign(new Error('Ação de sala desconhecida.'), { status: 400 });
  }
  if (type !== 'cursor.publish') schedulePersist();
  return { ok: true };
}

loadPersistedRooms();

const server = http.createServer(async (req, res) => {
  if (!setCors(req, res)) return sendJson(res, 403, { error: 'Origem não autorizada.' });
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }
  const url = new URL(req.url || '/', 'http://localhost');
  if (req.method === 'GET' && (url.pathname === '/health' || url.pathname === '/healthz')) {
    return sendJson(res, 200, { ok: true, service: 'jojo-haxball-rooms', rooms: rooms.size });
  }
  if (req.method === 'GET' && url.pathname === '/api/donations/pix/config') {
    return sendJson(res, 200, { enabled:Boolean(String(process.env.MERCADOPAGO_ACCESS_TOKEN||'').trim()),payerEmailFallbackConfigured:Boolean(String(process.env.MERCADOPAGO_PAYER_EMAIL||process.env.DONATION_NOTIFICATION_EMAIL||'').trim()),notificationEmailConfigured:Boolean(String(process.env.RESEND_API_KEY||'').trim()&&String(process.env.DONATION_NOTIFICATION_EMAIL||'').trim()&&String(process.env.DONATION_EMAIL_FROM||'').trim()) });
  }
  try {
    if(req.method==='POST'&&url.pathname==='/api/donations/pix/webhook'){
      const notice=await readJson(req).catch(()=>({}));
      const paymentId=String(notice?.data?.id||notice?.id||url.searchParams.get('data.id')||url.searchParams.get('id')||'').match(/^\d+$/)?.[0];
      if(paymentId){
        try{const payment=await fetchApprovedDonationPayment(paymentId);if(payment&&String(payment.status)==='approved')await sendDonationApprovalEmail(payment);}
        catch(error){console.error('[donations] webhook verification failed:',error.message);}
      }
      return sendJson(res,200,{ok:true});
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/donations/pix/')) {
      const match=url.pathname.match(/^\/api\/donations\/pix\/(\d+)\/status$/);
      if(!match)return sendJson(res,400,{error:'Identificador de pagamento PIX inválido.'});
      const now=Date.now(),ip=String(req.socket?.remoteAddress||'unknown'),limit=pixStatusRateLimits.get(ip);
      if(limit&&now-limit.startedAt<60_000&&limit.count>=40)return sendJson(res,429,{error:'Muitas consultas de status PIX. Aguarde um minuto.'});
      if(!limit||now-limit.startedAt>=60_000)pixStatusRateLimits.set(ip,{startedAt:now,count:1});
      else limit.count++;
      const accessToken=String(process.env.MERCADOPAGO_ACCESS_TOKEN||'').trim();
      if(!accessToken)return sendJson(res,503,{error:'A consulta de pagamento PIX ainda não está configurada no servidor.'});
      let mpResponse;
      try{
        mpResponse=await fetch('https://api.mercadopago.com/v1/payments/'+match[1],{
          method:'GET',
          headers:{Authorization:'Bearer '+accessToken,Accept:'application/json'},
          signal:AbortSignal.timeout(10_000)
        });
      }catch(_){
        return sendJson(res,502,{error:'Não foi possível consultar o Mercado Pago agora.'});
      }
      if(mpResponse.status===404)return sendJson(res,404,{error:'Pagamento PIX não encontrado.'});
      if(!mpResponse.ok)return sendJson(res,502,{error:'O Mercado Pago não conseguiu confirmar o status deste PIX.'});
      const payment=await mpResponse.json().catch(()=>({}));
      if(!String(payment.description||'').startsWith('Doação JOJO Haxball'))return sendJson(res,404,{error:'Pagamento não pertence a uma doação JOJO Haxball.'});
      const paymentStatus=String(payment.status||'pending');
      if(paymentStatus==='approved')await sendDonationApprovalEmail(payment);
      return sendJson(res,200,{
        id:String(payment.id||match[1]),
        status:paymentStatus,
        statusDetail:String(payment.status_detail||''),
        approved:paymentStatus==='approved',
        amount:Number(payment.transaction_amount)||0,
        expirationDate:payment.date_of_expiration||null
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/donations/pix') {
      const now=Date.now(),ip=String(req.socket?.remoteAddress||'unknown');
      const limit=pixRateLimits.get(ip);
      if(limit&&now-limit.startedAt<60_000&&limit.count>=5) return sendJson(res,429,{error:'Muitas tentativas de PIX. Aguarde um minuto e tente novamente.'});
      if(!limit||now-limit.startedAt>=60_000)pixRateLimits.set(ip,{startedAt:now,count:1});
      else limit.count++;
      const body=await readJson(req);
      const amount=Math.round(Number(body.amount)*100)/100;
      const submittedEmail=String(body.email||'').trim().slice(0,160);
      const email=submittedEmail||String(process.env.MERCADOPAGO_PAYER_EMAIL||process.env.DONATION_NOTIFICATION_EMAIL||'').trim().slice(0,160);
      const name=String(body.name||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,80);
      const message=String(body.message||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,120);
      if(!Number.isFinite(amount)||amount<1||amount>1000)return sendJson(res,400,{error:'Informe um valor entre R$ 1,00 e R$ 1.000,00.'});
      if(!email.includes('@')||!email.includes('.')||email.includes(' '))return sendJson(res,503,{error:'O e-mail do doador é opcional, mas o Mercado Pago exige um e-mail de cobrança. Configure MERCADOPAGO_PAYER_EMAIL na VPS uma única vez.'});
      const accessToken=String(process.env.MERCADOPAGO_ACCESS_TOKEN||'').trim();
      if(!accessToken)return sendJson(res,503,{error:'O PIX personalizado ainda não foi ativado no servidor. O administrador precisa configurar as credenciais do Mercado Pago na VPS.'});
      const description=['Doação JOJO Haxball',name?('· '+name):'',message?('· '+message):''].filter(Boolean).join(' ').slice(0,240);
      let mpResponse;
      try{
        mpResponse=await fetch('https://api.mercadopago.com/v1/payments',{
          method:'POST',
          headers:{
            Authorization:'Bearer '+accessToken,
            'Content-Type':'application/json',
            Accept:'application/json',
            'X-Idempotency-Key':randomUUID()
          },
          body:JSON.stringify({
            transaction_amount:amount,
            description,
            payment_method_id:'pix',
            payer:{email,...(name?{first_name:name.slice(0,50)}:{})},
            metadata:{donor_name:name,donor_message:message},
            notification_url:String(process.env.MERCADOPAGO_WEBHOOK_URL||'https://18.116.232.141.sslip.io/api/donations/pix/webhook')
          }),
          signal:AbortSignal.timeout(15_000)
        });
      }catch(error){
        return sendJson(res,502,{error:'Não foi possível conectar ao Mercado Pago. Tente novamente.'});
      }
      const payment=await mpResponse.json().catch(()=>({}));
      if(!mpResponse.ok){
        const message=Number(mpResponse.status)===401||Number(mpResponse.status)===403
          ?'O Mercado Pago recusou as credenciais configuradas na VPS.'
          :'O Mercado Pago não conseguiu criar esta cobrança PIX (HTTP '+mpResponse.status+').';
        return sendJson(res,502,{error:message});
      }
      const transaction=payment.point_of_interaction?.transaction_data||{};
      if(!transaction.qr_code||!transaction.qr_code_base64){
        return sendJson(res,502,{error:'O Mercado Pago não retornou o QR Code PIX. Confira a configuração da conta.'});
      }
      return sendJson(res,201,{
        id:String(payment.id||''),
        status:String(payment.status||'pending'),
        amount,
        qrCodeBase64:transaction.qr_code_base64,
        qrCode:transaction.qr_code,
        ticketUrl:transaction.ticket_url||'',
        expirationDate:payment.date_of_expiration||null
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const body = await readJson(req);
      const created = makeRoom(body.name, body.initialState);
      return sendJson(res, 201, {
        code: created.room.code,
        member: { uid: created.member.uid, name: created.member.name, token: created.token, isHost: true, canDraw: true, color: created.member.color },
        snapshot: snapshot(created.room, created.member.uid)
      });
    }
    const route = findRoute(url.pathname);
    if (!route) return sendJson(res, 404, { error: 'Rota não encontrada.' });
    const room = rooms.get(route.code);
    if (!room || room.expiresAt <= Date.now()) return sendJson(res, 404, { error: 'Sala não encontrada ou expirada.' });
    if (req.method === 'POST' && route.action === 'join') {
      const body = await readJson(req);
      const resumed = resumeMember(room, body.name, body.resumeToken);
      const created = resumed || createMember(room, body.name, false);
      schedulePersist();
      return sendJson(res, 200, {
        code: room.code,
        member: { uid: created.member.uid, name: created.member.name, token: created.token, isHost: created.member.uid === room.hostUid, canDraw: created.member.uid === room.hostUid || Boolean(created.member.canDraw), color: created.member.color },
        snapshot: snapshot(room, created.member.uid)
      });
    }
    if (req.method === 'GET' && route.action === 'events') {
      const member = authorize(req, room);
      if (!member) return sendJson(res, 401, { error: 'Sessão da sala inválida. Entre novamente.' });
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.write('retry: 2500\n\n');
      const old = room.clients.get(member.uid);
      if (old && old !== res && !old.writableEnded) old.end();
      room.clients.set(member.uid, res);
      member.online = true;
      sendEvent(res, 'snapshot', snapshot(room, member.uid));
      broadcastMembers(room);
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(': keepalive\n\n');
      }, 25000);
      res.on('close', () => {
        clearInterval(heartbeat);
        if (room.clients.get(member.uid) === res) {
          room.clients.delete(member.uid);
          member.online = false;
          room.cursors.delete(member.uid);
          broadcast(room, 'cursors', Object.fromEntries(room.cursors));
          broadcastMembers(room);
          schedulePersist();
        }
      });
      return;
    }
    if (req.method === 'POST' && route.action === 'actions') {
      const member = authorize(req, room);
      if (!member) return sendJson(res, 401, { error: 'Sessão da sala inválida. Entre novamente.' });
      const body = await readJson(req);
      const result = actionResponse(room, member, String(body.type || ''), body.payload || {});
      return sendJson(res, 200, result);
    }
    return sendJson(res, 405, { error: 'Método não permitido.' });
  } catch (error) {
    return sendJson(res, Number(error.status) || 500, { error: error.message || 'Erro interno da sala.' });
  }
});

const cleanup = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (room.expiresAt > now) continue;
    for (const res of room.clients.values()) {
      sendEvent(res, 'expired', { code });
      res.end();
    }
    rooms.delete(code);
  }
  schedulePersist();
}, 60 * 60 * 1000);
cleanup.unref();

server.listen(PORT, HOST, () => {
  console.log('[rooms] listening on http://' + HOST + ':' + PORT);
});
