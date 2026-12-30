import http from 'node:http';
import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { createChallengeRankingStore } from './challenge-ranking-store.js';
import { createCommunityChallengeStore } from './community-challenge-store.js';
import { generateInfiniteScenarioForAccount, replayScenarioSolution, HBR2_MINIMUM_BUILD_UP_PASSES } from '../worker/hbr2-challenge-engine.mjs';

const PORT = Number(process.env.ROOMS_PORT || 3400);
const HOST = process.env.ROOMS_HOST || '127.0.0.1';
const DATA_DIR = process.env.ROOMS_DATA_DIR || path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'rooms.json');
const challengeRanking = createChallengeRankingStore(DATA_DIR);
const community = createCommunityChallengeStore(DATA_DIR);
const communityCreateLimits = new Map();
const communityRateLimits = new Map();
const HBR2_AGENT_DATA_DIR = path.resolve(process.env.HBR2_AGENT_DATA_DIR || '/var/lib/jojo-hbr2-agent');
const DEFAULT_ALLOWED_ORIGINS = [
  'https://haxballboard.netlify.app',
  'https://tacticalboardhaxball.netlify.app'
];
const ALLOWED_ORIGINS = (process.env.ROOMS_ALLOWED_ORIGINS
  ? process.env.ROOMS_ALLOWED_ORIGINS.split(',')
  : DEFAULT_ALLOWED_ORIGINS)
  .map(value => String(value).trim())
  .filter(value => value && value !== '*')
  .filter(value => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' && parsed.origin === value;
    } catch (_) {
      return false;
    }
  });
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const MAX_REPLAY_BYTES = 8 * 1024 * 1024;
const MAX_DRAWING_CHARS = 1_800_000;
const MAX_ROOM_DRAWING_CHARS = boundedPositiveInteger('ROOMS_MAX_ROOM_DRAWING_CHARS', 6_000_000, 12_000_000);
const MAX_TOTAL_DRAWING_CHARS = boundedPositiveInteger('ROOMS_MAX_TOTAL_DRAWING_CHARS', 12_000_000, 24_000_000);
const MAX_PERSISTED_ROOMS_BYTES = 64 * 1024 * 1024;
const MAX_ROOM_MEMBERS = 10;
const MAX_DRAWING_MEMBERS = 3;
// Defaults sized for the 1 GiB EC2 instance; environment overrides are clamped.
const MAX_ACTIVE_ROOMS = boundedPositiveInteger('ROOMS_MAX_ACTIVE_ROOMS', 20, 60);
const MAX_ACTIVE_PARTICIPANTS = boundedPositiveInteger('ROOMS_MAX_ACTIVE_PARTICIPANTS', 100, 300);
const MAX_ACTIVE_SSE_CONNECTIONS = boundedPositiveInteger('ROOMS_MAX_SSE_CONNECTIONS', 60, 120);
const MAX_RATE_LIMIT_ENTRIES = boundedPositiveInteger('ROOMS_MAX_RATE_LIMIT_ENTRIES', 2500, 10000);
const MAX_PENDING_REPLAY_UPLOADS = boundedPositiveInteger('ROOMS_MAX_PENDING_REPLAY_UPLOADS', 100, 1000);
const MEMBER_RECONNECT_GRACE_MS = 2 * 60 * 1000;
const MEMBER_AWAY_AFTER_MS = 10 * 60 * 1000;
const MEMBER_KICK_AFTER_MS = 20 * 60 * 1000;
const ROOM_TTL_MS = 30 * 60 * 1000;
const CURSOR_MIN_INTERVAL_MS = 100;
const S3_UPLOAD_URL_TTL_SECONDS = 15 * 60;
const S3_DOWNLOAD_URL_TTL_SECONDS = 15 * 60;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CURSOR_COLORS = ['#B917FF', '#28C7FA', '#FFB454', '#45D483', '#FF6685', '#A5B4FC', '#F4D35E', '#F78C6B', '#23C7A5', '#A3E635', '#818CF8', '#FB7185', '#E879F9', '#FBBF24', '#67E8F9', '#C4B5FD'];

function boundedPositiveInteger(name, fallback, maximum) {
  const parsed = Number(process.env[name]);
  return Number.isSafeInteger(parsed) && parsed >= 1
    ? Math.min(parsed, maximum)
    : fallback;
}

const rooms = new Map();
const pixRateLimits = new Map();
const pixStatusRateLimits = new Map();
const webhookRateLimits = new Map();
const roomJoinRateLimits = new Map();
const memberActionRateLimits = new Map();
const memberDrawingRateLimits = new Map();
const memberChatRateLimits = new Map();
const replayUploadRateLimits = new Map();
const challengeGuestRateLimits = new Map();
const challengeProfileRateLimits = new Map();
const challengeGoogleRateLimits = new Map();
const challengeRunRateLimits = new Map();
const challengeInfiniteRateLimits = new Map();
const hbr2PlaytestRateLimits = new Map();
const hbr2PlaytestSummaryRateLimits = new Map();
const challengeResultRateLimits = new Map();
const pendingReplayUploads = new Map();
const activeEventStreams = new Set();
let persistTimer = null;
let awsCredentialsCache = null;

async function recordGoogleAnalytics(eventName, ip) {
  const endpoint = String(process.env.GOOGLE_SHEETS_WEB_APP_URL || '').trim();
  const secret = String(process.env.GOOGLE_SHEETS_SHARED_SECRET || '');
  if (!endpoint || secret.length < 32) return;
  const visitorHash = ip
    ? createHmac('sha256', secret).update(String(ip)).digest('hex')
    : '';
  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, event: eventName, visitorHash }).toString(),
      redirect: 'follow',
      signal: AbortSignal.timeout(4000)
    });
  } catch (_) {
    // Analytics é auxiliar: falhas nunca podem impedir a criação da sala.
  }
}

function touchRoom(room, now = Date.now()) {
  room.lastActivityAt = now;
  room.expiresAt = now + ROOM_TTL_MS;
}
function publicReplayFile(file) {
  if (!file) return null;
  return {
    name: file.name,
    type: file.type || 'application/octet-stream',
    size: Number(file.size) || 0,
    uploadedBy: file.uploadedBy,
    uploadedAt: file.uploadedAt
  };
}
function pruneRoomMembers(room, now = Date.now()) {
  let changed = false;
  for (const [uid, member] of room.members) {
    if (uid === room.hostUid || member.online) continue;
    const disconnectedAt = Number(member.disconnectedAt) || 0;
    if (!disconnectedAt || now - disconnectedAt < MEMBER_RECONNECT_GRACE_MS) continue;
    const client = room.clients.get(uid);
    if (client && !client.writableEnded) client.end();
    room.clients.delete(uid);
    room.cursors.delete(uid);
    room.members.delete(uid);
    changed = true;
  }
  if (changed) {
    broadcast(room, 'cursors', Object.fromEntries(room.cursors));
    broadcastMembers(room);
    schedulePersist();
  }
}
function normalizeIp(value) {
  const candidate = String(value || '').trim().replace(/^::ffff:/i, '');
  return isIP(candidate) ? candidate : '';
}
function clientIp(req) {
  const remote = normalizeIp(req.socket?.remoteAddress) || 'unknown';
  // Node binds to loopback; only the local Caddy reverse proxy can forward public traffic.
  if (remote === '127.0.0.1' || remote === '::1') {
    const forwardedParts = String(req.headers['x-forwarded-for'] || '').split(',').map(normalizeIp).filter(Boolean);
    const forwarded = forwardedParts.at(-1) || '';
    if (forwarded) return forwarded;
  }
  return remote;
}
function pruneRateLimitMap(map, now = Date.now()) {
  for (const [entryKey, entry] of map) {
    const entryWindowMs = Number(entry.windowMs) || 0;
    if (entryWindowMs > 0 && now - entry.startedAt >= entryWindowMs) {
      map.delete(entryKey);
    }
  }
}

function consumeRateLimit(map, key, limit, windowMs, now = Date.now()) {
  const id = String(key || 'unknown');
  let previous = map.get(id);

  if (previous && now - previous.startedAt >= (Number(previous.windowMs) || windowMs)) {
    map.delete(id);
    previous = null;
  }

  if (!previous) {
    if (map.size >= MAX_RATE_LIMIT_ENTRIES) {
      pruneRateLimitMap(map, now);
      // Fail closed: never evict a still-active entry to make room for a new key.
      if (map.size >= MAX_RATE_LIMIT_ENTRIES) return false;
    }
    map.set(id, { startedAt: now, count: 1, windowMs });
    return true;
  }

  if (previous.count >= limit) return false;
  previous.count += 1;
  return true;
}

function prunePendingReplayUploads(now = Date.now()) {
  for (const [key, item] of pendingReplayUploads) {
    if (item.expiresAt <= now) pendingReplayUploads.delete(key);
  }
}

function activeRoomCount(now = Date.now()) {
  let count = 0;
  for (const room of rooms.values()) {
    if (room.expiresAt > now) count += 1;
  }
  return count;
}

function activeParticipantCount(now = Date.now()) {
  let count = 0;
  for (const room of rooms.values()) {
    if (room.expiresAt <= now) continue;
    for (const [uid, member] of room.members) {
      const disconnectedAt = Number(member.disconnectedAt) || 0;
      if (
        uid === room.hostUid ||
        member.online ||
        (disconnectedAt > 0 && now - disconnectedAt < MEMBER_RECONNECT_GRACE_MS)
      ) {
        count += 1;
      }
    }
  }
  return count;
}

function drawingChars(record) {
  if (record?.surfaces && typeof record.surfaces === 'object') {
    return Object.values(record.surfaces).reduce((total, surface) => total + String(surface?.dataUrl || '').length, 0);
  }
  return String(record?.dataUrl || '').length;
}
function roomDrawingChars(room) {
  return Object.values(room.drawings || {}).reduce((total, record) => total + drawingChars(record), 0);
}
function totalDrawingChars() {
  let total = 0;
  for (const room of rooms.values()) total += roomDrawingChars(room);
  return total;
}
function isSafePngDataUrl(value) {
  const prefix = 'data:image/png;base64,';
  if (typeof value !== 'string' || !value.startsWith(prefix) || value.length > MAX_DRAWING_CHARS) return false;
  const encoded = value.slice(prefix.length);
  if (!encoded || encoded.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) return false;
  const header = Buffer.from(encoded.slice(0, 32), 'base64');
  if (header.length < 24) return false;
  if (!header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return false;
  if (header.readUInt32BE(8) !== 13 || header.toString('ascii', 12, 16) !== 'IHDR') return false;
  const width = header.readUInt32BE(16);
  const height = header.readUInt32BE(20);
  return width > 0 && height > 0 && width <= 4096 && height <= 4096 && width * height <= 16_777_216;
}
function awsEncode(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, char =>
    '%' + char.charCodeAt(0).toString(16).toUpperCase()
  );
}
function awsCanonicalQuery(entries) {
  return entries
    .map(([key, value]) => [awsEncode(key), awsEncode(value)])
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]))
    .map(([key, value]) => key + '=' + value)
    .join('&');
}
function awsSigningKey(secret, dateStamp, region) {
  const dateKey = createHmac('sha256', 'AWS4' + secret).update(dateStamp).digest();
  const regionKey = createHmac('sha256', dateKey).update(region).digest();
  const serviceKey = createHmac('sha256', regionKey).update('s3').digest();
  return createHmac('sha256', serviceKey).update('aws4_request').digest();
}
function s3Settings() {
  const bucket = String(process.env.ROOMS_S3_BUCKET || '').trim();
  if (!bucket) throw Object.assign(new Error('O armazenamento privado de replays ainda não foi configurado (ROOMS_S3_BUCKET).'), { status: 503 });
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) || bucket.includes('..')) {
    throw Object.assign(new Error('O nome do bucket S3 configurado é inválido.'), { status: 500 });
  }
  const region = String(process.env.ROOMS_S3_REGION || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || 'us-east-2').trim();
  return { bucket, region, host: 's3.' + region + '.amazonaws.com' };
}
async function getAwsCredentials() {
  const envAccess = String(process.env.AWS_ACCESS_KEY_ID || '').trim();
  const envSecret = String(process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  if (envAccess && envSecret) {
    return { accessKeyId: envAccess, secretAccessKey: envSecret, sessionToken: String(process.env.AWS_SESSION_TOKEN || '').trim() };
  }
  if (awsCredentialsCache && awsCredentialsCache.expiration > Date.now() + 60_000) return awsCredentialsCache;
  if (String(process.env.AWS_EC2_METADATA_DISABLED || '').toLowerCase() === 'true') {
    throw Object.assign(new Error('Credenciais AWS ausentes. Anexe um perfil IAM à instância EC2.'), { status: 503 });
  }
  const metadataBase = 'http://169.254.169.254/latest';
  const tokenResponse = await fetch(metadataBase + '/api/token', {
    method: 'PUT',
    headers: { 'X-aws-ec2-metadata-token-ttl-seconds': '21600' },
    signal: AbortSignal.timeout(2500)
  });
  if (!tokenResponse.ok) throw new Error('Não foi possível obter token IMDSv2 para as credenciais IAM.');
  const token = await tokenResponse.text();
  const metadataHeaders = { 'X-aws-ec2-metadata-token': token };
  const roleResponse = await fetch(metadataBase + '/meta-data/iam/security-credentials/', {
    headers: metadataHeaders, signal: AbortSignal.timeout(2500)
  });
  if (!roleResponse.ok) throw new Error('A instância EC2 não possui um perfil IAM acessível.');
  const roleName = (await roleResponse.text()).trim().split(/\s+/)[0];
  if (!roleName) throw new Error('Nenhuma função IAM foi encontrada nos metadados da EC2.');
  const credentialsResponse = await fetch(metadataBase + '/meta-data/iam/security-credentials/' + encodeURIComponent(roleName), {
    headers: metadataHeaders, signal: AbortSignal.timeout(2500)
  });
  if (!credentialsResponse.ok) throw new Error('Não foi possível ler as credenciais temporárias da função IAM.');
  const credentials = await credentialsResponse.json();
  if (credentials.Code !== 'Success' || !credentials.AccessKeyId || !credentials.SecretAccessKey) {
    throw new Error('A AWS não retornou credenciais IAM válidas para a instância.');
  }
  awsCredentialsCache = {
    accessKeyId: credentials.AccessKeyId,
    secretAccessKey: credentials.SecretAccessKey,
    sessionToken: credentials.Token || '',
    expiration: Date.parse(credentials.Expiration) || Date.now() + 30 * 60 * 1000
  };
  return awsCredentialsCache;
}
async function presignS3Get(objectKey, expiresSeconds) {
  const { bucket, region, host } = s3Settings();
  let credentials;
  try { credentials = await getAwsCredentials(); }
  catch (error) { if (!error.status) error.status = 503; throw error; }
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = dateStamp + '/' + region + '/s3/aws4_request';
  const canonicalUri = '/' + awsEncode(bucket) + '/' + objectKey.split('/').map(awsEncode).join('/');
  const signedHeaders = 'host';
  const canonicalHeaders = 'host:' + host + '\n';
  const query = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', credentials.accessKeyId + '/' + scope],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(expiresSeconds)],
    ['X-Amz-SignedHeaders', signedHeaders]
  ];
  if (credentials.sessionToken) query.push(['X-Amz-Security-Token', credentials.sessionToken]);
  const canonicalQuery = awsCanonicalQuery(query);
  const canonicalRequest = ['GET', canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = [
    'AWS4-HMAC-SHA256', amzDate, scope,
    createHash('sha256').update(canonicalRequest).digest('hex')
  ].join('\n');
  const signature = createHmac('sha256', awsSigningKey(credentials.secretAccessKey, dateStamp, region))
    .update(stringToSign).digest('hex');
  return { url: 'https://' + host + canonicalUri + '?' + canonicalQuery + '&X-Amz-Signature=' + signature };
}
async function presignS3Post(objectKey, expiresSeconds) {
  const { bucket, region, host } = s3Settings();
  let credentials;
  try { credentials = await getAwsCredentials(); }
  catch (error) { if (!error.status) error.status = 503; throw error; }
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = dateStamp + '/' + region + '/s3/aws4_request';
  const credential = credentials.accessKeyId + '/' + scope;
  const fields = {
    key: objectKey,
    'Content-Type': 'application/octet-stream',
    'x-amz-algorithm': 'AWS4-HMAC-SHA256',
    'x-amz-credential': credential,
    'x-amz-date': amzDate
  };
  const conditions = [
    { bucket },
    { key: objectKey },
    { 'Content-Type': 'application/octet-stream' },
    { 'x-amz-algorithm': 'AWS4-HMAC-SHA256' },
    { 'x-amz-credential': credential },
    { 'x-amz-date': amzDate },
    ['content-length-range', 1, MAX_REPLAY_BYTES + 65_536]
  ];
  if (credentials.sessionToken) {
    fields['x-amz-security-token'] = credentials.sessionToken;
    conditions.push({ 'x-amz-security-token': credentials.sessionToken });
  }
  const policy = Buffer.from(JSON.stringify({
    expiration: new Date(Date.now() + expiresSeconds * 1000).toISOString(),
    conditions
  })).toString('base64');
  const signature = createHmac('sha256', awsSigningKey(credentials.secretAccessKey, dateStamp, region))
    .update(policy).digest('hex');
  fields.policy = policy;
  fields['x-amz-signature'] = signature;
  return { url: 'https://' + host + '/' + awsEncode(bucket), fields };
}
async function signedS3Request(method, objectKey) {
  const { bucket, region, host } = s3Settings();
  let credentials;
  try { credentials = await getAwsCredentials(); }
  catch (error) { if (!error.status) error.status = 503; throw error; }
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = dateStamp + '/' + region + '/s3/aws4_request';
  const canonicalUri = '/' + awsEncode(bucket) + '/' + objectKey.split('/').map(awsEncode).join('/');
  const payloadHash = createHash('sha256').update('').digest('hex');
  const headers = { 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  if (credentials.sessionToken) headers['x-amz-security-token'] = credentials.sessionToken;
  const signedHeaders = ['host', ...Object.keys(headers)].sort().join(';');
  const canonicalHeaders = [['host', host], ...Object.entries(headers)]
    .sort((a, b) => a[0].toLowerCase().localeCompare(b[0].toLowerCase()))
    .map(([key, value]) => key.toLowerCase() + ':' + String(value).trim() + '\n')
    .join('');
  const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const stringToSign = [
    'AWS4-HMAC-SHA256', amzDate, scope,
    createHash('sha256').update(canonicalRequest).digest('hex')
  ].join('\n');
  const signature = createHmac('sha256', awsSigningKey(credentials.secretAccessKey, dateStamp, region))
    .update(stringToSign).digest('hex');
  headers.Authorization = 'AWS4-HMAC-SHA256 Credential=' + credentials.accessKeyId + '/' + scope +
    ', SignedHeaders=' + signedHeaders + ', Signature=' + signature;
  const response = await fetch('https://' + host + canonicalUri, {
    method, headers, signal: AbortSignal.timeout(12_000)
  });
  if (method === 'HEAD' && response.status === 404) return null;
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error('S3 ' + method + ' falhou (HTTP ' + response.status + '): ' + detail.slice(0, 240));
  }
  return response;
}
async function deleteReplayObject(objectKey) {
  if (!objectKey || !process.env.ROOMS_S3_BUCKET) return;
  try { await signedS3Request('DELETE', objectKey); }
  catch (error) { console.error('[rooms] não foi possível remover replay do S3:', error.message); }
}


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
function nextMemberColor(room,isHost,uid) {
  if(isHost)return CURSOR_COLORS[0];
  const used=new Set(Array.from(room.members.values(),member=>String(member.color||'').toUpperCase()));
  return CURSOR_COLORS.slice(1).find(color=>!used.has(color.toUpperCase()))||colorForUid(uid,false);
}
function memberPublic(member, room) {
  return {
    uid: member.uid,
    name: member.name,
    online: Boolean(member.online),
    presence: member.online ? (Date.now() - (Number(member.lastActivityAt) || Date.now()) >= MEMBER_AWAY_AFTER_MS ? 'away' : 'online') : 'offline',
    isHost: member.uid === room.hostUid,
    canDraw: member.uid === room.hostUid || Boolean(member.canDraw),
    chatMuted: Boolean(member.chatMuted),
    color: member.color
  };
}
function membersList(room) {
  return Array.from(room.members.values()).map(member => memberPublic(member, room));
}
function snapshot(room, uid) {
  const member = room.members.get(uid);
  const replay = { ...room.replay, file: publicReplayFile(room.replay?.file) };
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
    replay,
    cursors: Object.fromEntries(room.cursors)
  };
}
function sendJson(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer'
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
const MAX_SSE_BUFFERED_BYTES = 4 * 1024 * 1024;

function encodeEventFrame(event, data) {
  return 'event: ' + event + '\n' + 'data: ' + JSON.stringify(data) + '\n\n';
}

function writeEventFrame(res, frame) {
  if (res.writableEnded || res.destroyed) return false;
  // A slow client is disconnected and can reconnect from a fresh snapshot.
  if (res.writableLength > MAX_SSE_BUFFERED_BYTES) {
    res.end();
    return false;
  }
  return res.write(frame);
}

function sendEvent(res, event, data) {
  return writeEventFrame(res, encodeEventFrame(event, data));
}

function broadcast(room, event, data) {
  // Serialize once per broadcast, not once per recipient.
  const frame = encodeEventFrame(event, data);
  for (const res of room.clients.values()) writeEventFrame(res, frame);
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
        lastActivityAt: room.lastActivityAt,
        state: room.state,
        drawings: room.drawings,
        chat: room.chat,
        replay: room.replay,
        members: Array.from(room.members.values()).map(member => ({
          uid: member.uid,
          name: member.name,
          tokenHash: member.tokenHash,
          canDraw: Boolean(member.canDraw),
          chatMuted: Boolean(member.chatMuted),
          color: member.color,
          joinedAt: member.joinedAt,
          lastActivityAt: Number(member.lastActivityAt) || Number(member.joinedAt) || Date.now(),
          online: false
        }))
      }));
      const serialized = JSON.stringify(rows);
      if (Buffer.byteLength(serialized) > MAX_PERSISTED_ROOMS_BYTES) {
        throw new Error('snapshot exceeds the configured persistence size limit; previous file was preserved');
      }
      const temp = DATA_FILE + '.tmp';
      fs.writeFileSync(temp, serialized, { mode: 0o600 });
      fs.renameSync(temp, DATA_FILE);
    } catch (error) {
      console.error('[rooms] persistence failed:', error.message);
    }
  }, 350);
}
function loadPersistedRooms() {
  let sanitizedLegacyReplay = false;
  try {
    const savedFileSize = fs.statSync(DATA_FILE).size;
    if (savedFileSize > MAX_PERSISTED_ROOMS_BYTES) {
      console.error('[rooms] saved rooms file exceeds the configured size limit; file preserved and not loaded.');
      return;
    }
    const rows = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    for (const saved of Array.isArray(rows) ? rows : []) {
      if (saved.replay?.file && !saved.replay.file.objectKey) sanitizedLegacyReplay = true;
      if (!saved.code || !saved.expiresAt || saved.expiresAt <= Date.now()) continue;
      const lastActivityAt = Number(saved.lastActivityAt) || Number(saved.createdAt) || Date.now();
      const expiresAt = Math.min(Number(saved.expiresAt) || (lastActivityAt + ROOM_TTL_MS), lastActivityAt + ROOM_TTL_MS);
      if (expiresAt <= Date.now()) continue;
      const members = new Map();
      let cursorSlot = 0;
      for (const member of saved.members || []) {
        const isHost = member.uid === saved.hostUid;
        members.set(member.uid, {
          ...member,
          color: isHost ? CURSOR_COLORS[0] : colorForUid(member.uid, false, cursorSlot++),
          online: false,
          disconnectedAt: Date.now(),
          lastActivityAt: Date.now(),
          presence: 'offline',
          lastCursorAt: 0
        });
      }
      rooms.set(saved.code, {
        ...saved,
        lastActivityAt,
        expiresAt,
        replay: {
          file: null, state: null, annotations: {}, challenge: null, responses: {},
          ...(saved.replay || {}),
          // Legacy Base64 files are not restored into memory or room persistence.
          file: saved.replay?.file?.objectKey ? saved.replay.file : null
        },
        members,
        clients: new Map(),
        cursors: new Map()
      });
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('[rooms] could not load saved rooms:', error.message);
  }
  if (sanitizedLegacyReplay) {
    console.warn('[rooms] legacy Base64 replay records found; rewriting rooms.json without embedded replay bytes.');
    schedulePersist();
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
    chatMuted: false,
    color: nextMemberColor(room,isHost,uid),
    joinedAt: Date.now(),
    online: false,
    disconnectedAt: Date.now(),
    lastActivityAt: Date.now(),
    presence: 'offline',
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
      member.disconnectedAt = Date.now();
      member.lastActivityAt = Date.now();
      member.presence = 'offline';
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
    const chunks = [];
    let byteLength = 0;
    let settled = false;
    const fail = error => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const declaredLength = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      req.pause();
      fail(Object.assign(new Error('A solicitação ultrapassou o limite permitido.'), { status: 413 }));
      return;
    }
    req.on('data', chunk => {
      if (settled) return;
      byteLength += chunk.length;
      if (byteLength > MAX_BODY_BYTES) {
        req.pause();
        fail(Object.assign(new Error('A solicitação ultrapassou o limite permitido.'), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (!byteLength) return resolve({});
      const body = Buffer.concat(chunks, byteLength).toString('utf8');
      try { resolve(JSON.parse(body)); }
      catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', error => fail(error));
    req.on('aborted', () => fail(Object.assign(new Error('Solicitação interrompida.'), { status: 400 })));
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
  const now = Date.now();
  if (activeRoomCount(now) >= MAX_ACTIVE_ROOMS) {
    throw Object.assign(new Error('O servidor atingiu o limite de salas ativas. Tente novamente mais tarde.'), { status: 503 });
  }
  if (activeParticipantCount(now) >= MAX_ACTIVE_PARTICIPANTS) {
    throw Object.assign(new Error('O servidor atingiu o limite global de participantes. Tente novamente mais tarde.'), { status: 503 });
  }

  let code = randomCode();
  while (rooms.has(code)) code = randomCode();
  const hostUid = randomBytes(10).toString('hex');
  const token = randomBytes(32).toString('base64url');
  const room = {
    code,
    hostUid,
    hostName: cleanName(name),
    createdAt: now,
    lastActivityAt: now,
    expiresAt: now + ROOM_TTL_MS,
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
    joinedAt: now,
    online: false,
    disconnectedAt: now,
    lastActivityAt: now,
    presence: 'offline',
    lastCursorAt: 0
  };
  room.members.set(hostUid, member);
  room.state = normalizeInitialState(initialState, hostUid);
  rooms.set(code, room);
  schedulePersist();
  return { room, member, token };
}
function findRoute(pathname) {
  const match = pathname.match(/^\/api\/rooms\/([A-Z2-9]{12})\/(join|events|actions|replay-upload|replay-download)$/i);
  return match ? { code: cleanCode(match[1]), action: match[2].toLowerCase() } : null;
}
const ALLOW_LOOPBACK_ORIGINS = process.env.ROOMS_ALLOW_LOOPBACK_ORIGINS === 'true';
function isAllowedOrigin(origin) {
  // Opt-in for the isolated local Playwright server only; disabled in production.
  if (ALLOW_LOOPBACK_ORIGINS && origin === 'http://127.0.0.1:4173') return true;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' &&
      parsed.origin === origin &&
      /^deploy-preview-\d+--haxballboard\.netlify\.app$/i.test(parsed.hostname);
  } catch (_) {
    return false;
  }
}
function setCors(req, res) {
  const origin = String(req.headers.origin || '');
  if (!origin || isAllowedOrigin(origin)) {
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
function removeRoomMember(room, targetUid, reason = 'owner') {
  const target=room.members.get(String(targetUid||''));
  if(!target||target.uid===room.hostUid)return false;
  const connection=room.clients.get(target.uid);
  if(connection)sendEvent(connection,'kicked',{reason,message:reason==='inactivity'?'Você foi removido automaticamente após 20 minutos sem atividade.':'Você foi removido pelo dono da sala.'});
  room.clients.delete(target.uid);room.members.delete(target.uid);room.cursors.delete(target.uid);delete room.drawings[target.uid];
  if(room.replay?.annotations)delete room.replay.annotations[target.uid];
  if(room.replay?.responses)delete room.replay.responses[target.uid];
  if(room.state?.players){for(const [key,player] of Object.entries(room.state.players))if(player?.updatedBy===target.uid)delete room.state.players[key];}
  if(connection&&!connection.writableEnded)connection.end();
  broadcast(room,'cursors',Object.fromEntries(room.cursors));broadcast(room,'drawings',room.drawings);
  broadcast(room,'replay-annotations',room.replay.annotations||{});broadcast(room,'replay-responses',room.replay.responses||{});
  broadcast(room,'board',room.state);broadcastMembers(room);schedulePersist();
  return true;
}
async function actionResponse(room, member, type, payload) {
  const payloadData = payload && typeof payload === 'object' ? payload : {};
  const mayDraw = member.uid === room.hostUid || Boolean(member.canDraw);
  if (type === 'member.activity') {
    const wasAway=member.presence==='away'||Date.now()-(Number(member.lastActivityAt)||Date.now())>=MEMBER_AWAY_AFTER_MS;
    member.lastActivityAt=Date.now();member.presence='online';touchRoom(room);
    if(wasAway)broadcastMembers(room);
    return {ok:true};
  } else if (type === 'board.publish') {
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
    if (!isSafePngDataUrl(dataUrl)) {
      throw Object.assign(new Error('A imagem do desenho precisa ser um PNG válido, ter dimensões seguras e respeitar o limite individual.'), { status: 413 });
    }
    const surface = payloadData.surface === 'replay' ? 'replay' : 'tactical';
    const previous = room.drawings[member.uid] || {};
    const surfaces = { ...(previous.surfaces || {}) };
    if (previous.dataUrl && !previous.surface && !surfaces.tactical) {
      surfaces.tactical = { dataUrl: previous.dataUrl, updatedAt: previous.updatedAt || 0, updatedBy: previous.updatedBy || member.uid };
    }
    const previousDataUrl = String(surfaces[surface]?.dataUrl || '');
    const nextRoomDrawingChars = roomDrawingChars(room) - previousDataUrl.length + dataUrl.length;
    const nextTotalDrawingChars = totalDrawingChars() - previousDataUrl.length + dataUrl.length;
    if (nextRoomDrawingChars > MAX_ROOM_DRAWING_CHARS || nextTotalDrawingChars > MAX_TOTAL_DRAWING_CHARS) {
      throw Object.assign(new Error('O limite de armazenamento de desenhos ativos foi atingido. Remova desenhos antigos ou tente novamente mais tarde.'), { status: 413 });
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
  } else if (type === 'chat.mute') {
    if (member.uid !== room.hostUid) throw Object.assign(new Error('Somente o dono pode silenciar participantes.'), { status: 403 });
    const target = room.members.get(String(payloadData.targetUid || ''));
    if (!target || target.uid === room.hostUid || typeof payloadData.muted !== 'boolean') {
      throw Object.assign(new Error('Participante ou estado de silêncio inválido.'), { status: 400 });
    }
    target.chatMuted = payloadData.muted;
    broadcastMembers(room);
    schedulePersist();
  } else if (type === 'chat.send') {
    if (member.chatMuted && member.uid !== room.hostUid) {
      throw Object.assign(new Error('Você foi silenciado pelo dono da sala e não pode enviar mensagens.'), { status: 403 });
    }
    const message = String(payloadData.text || '').trim().slice(0, 500);
    if (!message) throw Object.assign(new Error('Digite uma mensagem antes de enviar.'), { status: 400 });
    room.chat.push({ id: randomBytes(8).toString('hex'), uid: member.uid, name: member.name, color: member.color, text: message, createdAt: Date.now() });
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
    const objectKey = String(record.key || '');
    const pending = pendingReplayUploads.get(objectKey);
    if (!pending || pending.uid !== member.uid || pending.roomCode !== room.code || pending.expiresAt <= Date.now()) {
      throw Object.assign(new Error('Envio do replay inválido ou expirado. Gere um novo envio.'), { status: 403 });
    }
    const name = String(record.name || 'replay.hbr2').replace(/\\/g, '/').split('/').pop().slice(0, 180);
    const expectedSize = Number(record.size);
    if (!name.toLowerCase().endsWith('.hbr2') || !Number.isInteger(expectedSize) || expectedSize < 1 || expectedSize > MAX_REPLAY_BYTES) {
      throw Object.assign(new Error('Arquivo HBR2 inválido ou acima do limite de 8 MB.'), { status: 413 });
    }
    if (!objectKey.startsWith('rooms/' + room.code + '/') || !objectKey.endsWith('.hbr2')) {
      throw Object.assign(new Error('Chave de armazenamento do replay inválida.'), { status: 400 });
    }
    const head = await signedS3Request('HEAD', objectKey);
    const actualSize = Number(head?.headers.get('content-length') || 0);
    if (!head || actualSize !== expectedSize || actualSize < 1 || actualSize > MAX_REPLAY_BYTES) {
      throw Object.assign(new Error('O arquivo enviado ao armazenamento privado não corresponde ao tamanho informado.'), { status: 400 });
    }
    pendingReplayUploads.delete(objectKey);
    const previousKey = room.replay.file?.objectKey;
    room.replay.file = {
      objectKey,
      name,
      type: 'application/octet-stream',
      size: actualSize,
      uploadedBy: member.uid,
      uploadedAt: Date.now()
    };
    broadcast(room, 'replay-file', publicReplayFile(room.replay.file));
    if (previousKey && previousKey !== objectKey) void deleteReplayObject(previousKey);
    schedulePersist();
  } else if (type === 'replay.state') {
    // patch2101: sem permissao de desenho nao controla nada da sala:
    // play/pause, tempo, velocidade, linha de passe/chute, camera, loop.
    if (!mayDraw) throw Object.assign(new Error('O dono da sala precisa liberar sua permissão para controlar o replay.'), { status: 403 });
    const s = payloadData.state || {};
    const previousLoop = room.replay.state?.annotationLoop || null;
    const rawLoop = s.annotationLoop && typeof s.annotationLoop === 'object' ? s.annotationLoop : null;
    const loopStart = Number(rawLoop?.startFrame);
    const loopEnd = Number(rawLoop?.endFrame);
    const loopMatch = Number(rawLoop?.matchIndex);
    const validLoopStart = Number.isInteger(loopStart) && loopStart >= 0 && loopStart <= 1_000_000;
    const validLoopEnd = validLoopStart && Number.isInteger(loopEnd) && loopEnd > loopStart && loopEnd <= 1_000_000;
    const annotationLoop = rawLoop ? {
      startFrame: validLoopStart ? loopStart : null,
      endFrame: validLoopEnd ? loopEnd : null,
      matchIndex: Number.isInteger(loopMatch) && loopMatch >= 0 && loopMatch <= 1000 ? loopMatch : 0,
      enabled: Boolean(rawLoop.enabled) && validLoopEnd,
      capturing: Boolean(rawLoop.capturing) && validLoopStart && !validLoopEnd
    } : (previousLoop || { startFrame: null, endFrame: null, matchIndex: 0, enabled: false, capturing: false });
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
      passLinesEnabled: Boolean(s.passLinesEnabled),
      shotLaneEnabled: Boolean(s.shotLaneEnabled),
      selectedHeatPlayerId: /^[A-Za-z0-9_-]{1,64}$/.test(String(s.selectedHeatPlayerId || '')) ? String(s.selectedHeatPlayerId) : '',
      annotationLoop,
      closed: Boolean(s.closed),
      updatedBy: member.uid,
      updatedAt: Date.now()
    };
    if (rawLoop) {
      const loopChanged = !previousLoop ||
        Number(previousLoop.startFrame) !== Number(annotationLoop.startFrame) ||
        Number(previousLoop.endFrame) !== Number(annotationLoop.endFrame) ||
        Number(previousLoop.matchIndex) !== Number(annotationLoop.matchIndex) ||
        Boolean(previousLoop.enabled) !== Boolean(annotationLoop.enabled) ||
        Boolean(previousLoop.capturing) !== Boolean(annotationLoop.capturing);
      if (loopChanged && (annotationLoop.enabled || previousLoop?.enabled || previousLoop?.capturing)) {
        room.replay.annotations = room.replay.annotations || {};
        let annotationsChanged = false;
        if (previousLoop?.enabled && (
          !annotationLoop.enabled ||
          Number(previousLoop.startFrame) !== Number(annotationLoop.startFrame) ||
          Number(previousLoop.endFrame) !== Number(annotationLoop.endFrame) ||
          Number(previousLoop.matchIndex) !== Number(annotationLoop.matchIndex)
        )) {
          for (const [uid, list] of Object.entries(room.replay.annotations)) {
            room.replay.annotations[uid] = (Array.isArray(list) ? list : []).map(item => {
              if (!item || Number(item.matchIndex) !== Number(previousLoop.matchIndex) ||
                  Number(item.loopStartFrame) !== Number(previousLoop.startFrame) ||
                  Number(item.loopEndFrame) !== Number(previousLoop.endFrame)) return item;
              const copy = { ...item };
              delete copy.loopStartFrame;
              delete copy.loopEndFrame;
              annotationsChanged = true;
              return copy;
            });
          }
        }
        if (annotationLoop.enabled) {
          for (const [uid, list] of Object.entries(room.replay.annotations)) {
            room.replay.annotations[uid] = (Array.isArray(list) ? list : []).map(item => {
              if (!item || Number(item.matchIndex) !== annotationLoop.matchIndex ||
                  Number(item.frameIndex) < annotationLoop.startFrame || Number(item.frameIndex) > annotationLoop.endFrame ||
                  (Number(item.loopStartFrame) === annotationLoop.startFrame && Number(item.loopEndFrame) === annotationLoop.endFrame)) return item;
              annotationsChanged = true;
              return { ...item, loopStartFrame: annotationLoop.startFrame, loopEndFrame: annotationLoop.endFrame };
            });
          }
        }
        if (annotationsChanged) broadcast(room, 'replay-annotations', room.replay.annotations);
      }
    }
    broadcast(room, 'replay-state', room.replay.state);
    schedulePersist();
  } else if (type === 'cursor.publish') {
    if ((member.uid !== room.hostUid && !member.canDraw) && payloadData.cursor !== null && payloadData.cursor !== undefined) {
      throw Object.assign(new Error('O dono da sala precisa liberar sua permissão de desenho antes de compartilhar o mouse.'), { status: 403 });
    }
    const now = Date.now();
    if (now - (member.lastCursorAt || 0) < CURSOR_MIN_INTERVAL_MS) return { throttled: true };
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
    if (payloadData.canDraw && !target.canDraw) {
      const currentDrawers = Array.from(room.members.values()).filter(item => item.uid === room.hostUid || item.canDraw).length;
      if (currentDrawers >= MAX_DRAWING_MEMBERS) {
        throw Object.assign(new Error('A sala permite desenho pelo dono e por até dois convidados.'), { status: 409 });
      }
    }
    target.canDraw = payloadData.canDraw;
    if(!target.canDraw&&room.cursors.has(target.uid)){
      room.cursors.delete(target.uid);
      broadcast(room,'cursors',Object.fromEntries(room.cursors));
    }
    broadcastMembers(room);
    broadcast(room, 'permission', { uid: target.uid, canDraw: target.canDraw });
    schedulePersist();
  } else if (type === 'member.drawings.clear') {
    if (member.uid !== room.hostUid) throw Object.assign(new Error('Somente o dono da sala pode limpar desenhos de outro participante.'), { status: 403 });
    const target=room.members.get(String(payloadData.targetUid||''));
    if(!target||target.uid===room.hostUid)throw Object.assign(new Error('Participante inválido para limpeza.'),{status:400});
    delete room.drawings[target.uid];
    if(room.replay?.annotations)delete room.replay.annotations[target.uid];
    if(room.replay?.responses)delete room.replay.responses[target.uid];
    broadcast(room,'drawings',room.drawings);
    broadcast(room,'replay-annotations',room.replay.annotations||{});
    broadcast(room,'replay-responses',room.replay.responses||{});
    schedulePersist();
  } else if (type === 'member.kick') {
    if (member.uid !== room.hostUid) throw Object.assign(new Error('Somente o dono da sala pode expulsar participantes.'), { status: 403 });
    const targetUid=String(payloadData.targetUid||'');
    if(!room.members.has(targetUid)||targetUid===room.hostUid)throw Object.assign(new Error('Participante inválido para expulsão.'),{status:400});
    removeRoomMember(room,targetUid,'owner');
  } else if (type === 'room.leave') {
    // patch2101: dono saiu = replay excluido da sala (sala nova nao abre antigo)
    if (member.uid === room.hostUid && room.replay?.file) {
      const oldKey = room.replay.file.objectKey;
      room.replay = { file: null, state: { closed: true, playing: false, frameIndex: 0, updatedBy: member.uid, updatedAt: Date.now() }, annotations: {}, challenge: null, responses: {} };
      if (oldKey) void deleteReplayObject(oldKey);
      broadcast(room, 'replay-state', room.replay.state);
      broadcast(room, 'replay-annotations', {});
    }
    member.online = false;
    member.disconnectedAt = Date.now();
    room.clients.delete(member.uid);
    room.cursors.delete(member.uid);
    broadcast(room, 'cursors', Object.fromEntries(room.cursors));
    broadcastMembers(room);
    schedulePersist();
  } else {
    throw Object.assign(new Error('Ação de sala desconhecida.'), { status: 400 });
  }
  touchRoom(room);
  if (type !== 'cursor.publish' && type !== 'member.activity') schedulePersist();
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
    return sendJson(res, 200, { ok: true });
  }
  if (req.method === 'GET' && url.pathname === '/api/challenge/config') {
    const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    return sendJson(res, 200, { googleEnabled: Boolean(googleClientId), googleClientId: googleClientId || null, guestEnabled: challengeRanking.ready });
  }
  if (req.method === 'GET' && url.pathname === '/api/donations/pix/config') {
    return sendJson(res, 200, { enabled:Boolean(String(process.env.MERCADOPAGO_ACCESS_TOKEN||'').trim()),payerEmailFallbackConfigured:Boolean(String(process.env.MERCADOPAGO_PAYER_EMAIL||process.env.DONATION_NOTIFICATION_EMAIL||'').trim()),notificationEmailConfigured:Boolean(String(process.env.RESEND_API_KEY||'').trim()&&String(process.env.DONATION_NOTIFICATION_EMAIL||'').trim()&&String(process.env.DONATION_EMAIL_FROM||'').trim()) });
  }
  try {
    if (req.method === 'POST' && url.pathname === '/api/challenge/guest') {
      if (!consumeRateLimit(challengeGuestRateLimits, clientIp(req), 12, 60 * 60_000)) {
        return sendJson(res, 429, { error: 'Muitas criações de visitante. Tente novamente mais tarde.' });
      }
      const body = await readJson(req);
      const current = challengeRanking.profileForToken(getBearer(req));
      if (current) {
        const profile = challengeRanking.renameProfile(current, body.nickname || current.displayName);
        return sendJson(res, 200, { profile, reused: true });
      }
      const created = challengeRanking.createProfile({ displayName: body.nickname, provider: 'guest', nicknameSet: true });
      return sendJson(res, 201, { ...created, reused: false });
    }
    if (req.method === 'POST' && url.pathname === '/api/challenge/profile') {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (!profile) return sendJson(res, 401, { error: 'Entre na sua conta para editar o perfil.' });
      if (!consumeRateLimit(challengeProfileRateLimits, profile.id, 10, 60 * 60_000)) {
        return sendJson(res, 429, { error: 'Muitas alterações de apelido. Tente novamente mais tarde.' });
      }
      const body = await readJson(req);
      return sendJson(res, 200, { profile: challengeRanking.renameProfile(profile, body.nickname) });
    }
    if (req.method === 'GET' && url.pathname === '/api/challenge/me') {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (!profile) return sendJson(res, 401, { error: 'Identidade de jogador inválida. Entre novamente.' });
      return sendJson(res, 200, { profile: challengeRanking.publicProfile(profile) });
    }
    if (req.method === 'GET' && url.pathname === '/api/challenge/history') {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (!profile) return sendJson(res, 401, { error: 'Entre na sua conta para consultar o histórico.' });
      return sendJson(res, 200, challengeRanking.history(profile, 30));
    }
    if (req.method === 'POST' && url.pathname === '/api/challenge/google') {
      if (!consumeRateLimit(challengeGoogleRateLimits, clientIp(req), 8, 10 * 60_000)) {
        return sendJson(res, 429, { error: 'Muitas tentativas de login Google. Aguarde alguns minutos.' });
      }
      const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
      if (!googleClientId) return sendJson(res, 503, { error: 'O login Google ainda não foi configurado no servidor.' });
      const body = await readJson(req);
      const idToken = String(body.idToken || '').trim();
      if (idToken.length < 100 || idToken.length > 10_000) return sendJson(res, 400, { error: 'Credencial Google inválida.' });
      let claims;
      try {
        const response = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { signal: AbortSignal.timeout(8_000) });
        if (!response.ok) return sendJson(res, 401, { error: 'O Google não validou este login.' });
        claims = await response.json();
      } catch (_) {
        return sendJson(res, 502, { error: 'Não foi possível validar o login Google agora.' });
      }
      const expiresAt = Number(claims.exp) * 1000;
      const validIssuer = claims.iss === 'accounts.google.com' || claims.iss === 'https://accounts.google.com';
      if (claims.aud !== googleClientId || !validIssuer || !claims.sub || !(claims.email_verified === true || claims.email_verified === 'true') || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
        return sendJson(res, 401, { error: 'A credencial Google expirou ou não pertence a este aplicativo.' });
      }
      const current = challengeRanking.profileForToken(getBearer(req));
      const keepStats = body.keepStats !== false;
      const linked = challengeRanking.linkGoogle(current, {
        sub: String(claims.sub),
        preserveStats: keepStats,
        displayName: body.nickname
      });
      return sendJson(res, 200, linked);
    }
    if (req.method === 'GET' && url.pathname === '/api/challenge/hbr2-playtest/summary') {
      const ip = clientIp(req);
      if (!consumeRateLimit(hbr2PlaytestSummaryRateLimits, ip, 60, 60_000)) {
        return sendJson(res, 429, { error: 'Muitas consultas do resumo HBR2. Aguarde um minuto.' });
      }
      const date = String(url.searchParams.get('date') || '').trim();
      const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T00:00:00.000Z') : null;
      if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
        return sendJson(res, 400, { error: 'Data da versão experimental HBR2 inválida.' });
      }
      let candidate;
      let evaluationArtifact;
      try {
        const folder = path.join(HBR2_AGENT_DATA_DIR, 'models', date);
        candidate = JSON.parse(await fs.promises.readFile(path.join(folder, 'modelo.json'), 'utf8'));
        evaluationArtifact = JSON.parse(await fs.promises.readFile(path.join(folder, 'avaliacao.json'), 'utf8').catch(error => {
          if (error.code === 'ENOENT') return '{}';
          throw error;
        }));
      } catch (error) {
        console.warn('[hbr2-playtest] resumo da versão indisponível:', date, error.message);
        return sendJson(res, 404, { error: 'O resumo desta versão HBR2 ainda não está disponível no VPS.' });
      }
      if (candidate?.schema !== 'hbr2-tactical-model-v1' || candidate?.status !== 'candidate' || candidate?.date !== date) {
        return sendJson(res, 409, { error: 'A data não corresponde a um modelo candidato HBR2 válido.' });
      }
      let playtest = { generatedCount: 0, uniqueCount: 0, lastGeneratedAt: null };
      try {
        const modelStatsKey = createHash('sha256').update(String(candidate.modelId)).digest('hex').slice(0, 16);
        const stats = JSON.parse(await fs.promises.readFile(path.join(DATA_DIR, 'hbr2-playtest', date + '-' + modelStatsKey + '.json'), 'utf8'));
        if (stats?.modelId === candidate.modelId) {
          playtest = {
            generatedCount: Number(stats.generatedCount) || 0,
            uniqueCount: Number(stats.uniqueCount) || 0,
            lastGeneratedAt: stats.lastGeneratedAt || null
          };
        }
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn('[hbr2-playtest] estatísticas não puderam ser lidas:', error.message);
      }
      const categories = {};
      for (const [key, item] of Object.entries(candidate.categories || {})) {
        categories[key] = {
          confidence: item?.confidence || 'baixa',
          observations: Number(item?.observations) || 0,
          features: (Array.isArray(item?.features) ? item.features : []).map(feature => ({
            label: String(feature?.label || 'Sem nome').slice(0, 100),
            count: Number(feature?.count) || 0,
            observed: feature?.observed === true
          }))
        };
      }
      const comparison = evaluationArtifact?.comparison || {};
      const evaluation = evaluationArtifact?.evaluation || {};
      const compactBenchmark = value => value ? {
        attempts: Number(value.attempts) || 0,
        generated: Number(value.generated) || 0,
        uniqueFingerprints: Number(value.uniqueFingerprints) || 0,
        averagePasses: Number(value.averagePasses) || 0,
        averageMovements: Number(value.averageMovements) || 0,
        multiPassShare: Number(value.multiPassShare) || 0,
        threePlayerShare: Number(value.threePlayerShare) || 0,
        categoryDiversity: Number(value.categoryDiversity) || 0,
        exactlyOneShotShare: Number(value.exactlyOneShotShare) || 0,
        technicalGuidanceShare: Number(value.technicalGuidanceShare) || 0
      } : null;
      return sendJson(res, 200, {
        ok: true,
        candidate: { date, modelId: candidate.modelId, comparedTo: candidate.comparedTo || null, status: candidate.status },
        learning: {
          acceptedMatchCount: Number(candidate.acceptedMatchCount) || 0,
          sourceReplayCount: Number(candidate.sourceReplayCount) || 0,
          confidence: candidate.dataQuality?.confidence || 'amostra_ainda_pequena',
          minimumSuggestedMatches: Number(candidate.dataQuality?.minimumSuggestedMatches) || 50,
          categories
        },
        comparison: {
          newEvidence: Array.isArray(comparison.newEvidence) ? comparison.newEvidence.length : 0,
          increased: Array.isArray(comparison.increased) ? comparison.increased.length : 0,
          decreased: Array.isArray(comparison.decreased) ? comparison.decreased.length : 0,
          unchanged: Number(comparison.unchanged) || 0
        },
        benchmark: {
          status: evaluation.status || 'nao_executado',
          reason: String(evaluation.reason || '').slice(0, 400),
          baseline: compactBenchmark(evaluation.baseline),
          candidate: compactBenchmark(evaluation.proposed)
        },
        technical: {
          status: candidate.technicalGuidance?.status || 'waiting_for_evidence',
          eventCount: Number(candidate.technicalReportSummary?.eventCount) || 0,
          distinctMatches: Number(candidate.technicalReportSummary?.distinctMatches) || 0,
          validationMatches: Number(candidate.technicalReportSummary?.validationMatches) || 0,
          validationAccuracy: candidate.technicalReportSummary?.validationAccuracy ?? null,
          validationBalancedAccuracy: candidate.technicalReportSummary?.validationBalancedAccuracy ?? null,
          achieved80: candidate.technicalReportSummary?.achieved80 === true
        },
        playtest
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/challenge/hbr2-playtest/scenario') {
      const ip = clientIp(req);
      if (!consumeRateLimit(hbr2PlaytestRateLimits, ip, 12, 60_000)) {
        return sendJson(res, 429, { error: 'Muitos pedidos de cenário para playtest. Aguarde um minuto.' });
      }
      const body = await readJson(req);
      const date = String(body.candidateModelDate || '').trim();
      const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(date + 'T00:00:00.000Z') : null;
      if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
        return sendJson(res, 400, { error: 'Data da versão experimental HBR2 inválida.' });
      }
      let candidate;
      try {
        candidate = JSON.parse(await fs.promises.readFile(path.join(HBR2_AGENT_DATA_DIR, 'models', date, 'modelo.json'), 'utf8'));
      } catch (error) {
        console.warn('[hbr2-playtest] modelo candidato não encontrado:', date, error.message);
        return sendJson(res, 404, { error: 'A versão experimental solicitada não está instalada no VPS. Atualize o runtime e execute o ciclo HBR2.' });
      }
      const knowledge = candidate?.generatorKnowledge;
      const validCandidate = candidate?.schema === 'hbr2-tactical-model-v1' &&
        candidate?.status === 'candidate' &&
        candidate?.date === date &&
        knowledge?.schemaVersion === 1 &&
        knowledge.motifs && typeof knowledge.motifs === 'object' &&
        !Array.isArray(knowledge.motifs);
      if (!validCandidate) return sendJson(res, 409, { error: 'O modelo solicitado não é uma versão candidata HBR2 válida.' });

      const statsDir = path.join(DATA_DIR, 'hbr2-playtest');
      // Cada modelo candidato mantém seu próprio histórico; evita 409 quando uma nova
      // versão é publicada na mesma data e o arquivo antigo pertence ao modelId anterior.
      const modelStatsKey = createHash('sha256').update(String(candidate.modelId)).digest('hex').slice(0, 16);
      const statsFile = path.join(statsDir, date + '-' + modelStatsKey + '.json');
      await fs.promises.mkdir(statsDir, { recursive: true, mode: 0o750 });
      let stats = { schemaVersion: 1, date, modelId: candidate.modelId, generatedCount: 0, uniqueCount: 0, fingerprints: [], scenarios: [] };
      try {
        stats = JSON.parse(await fs.promises.readFile(statsFile, 'utf8'));
        if (stats?.modelId !== candidate.modelId || !Array.isArray(stats.scenarios) || !Array.isArray(stats.fingerprints)) {
          // Preserva o histórico incompatível para auditoria e recria um histórico
          // limpo vinculado ao modelId exato desta candidata. Um arquivo antigo
          // nunca deve impedir a geração de novos cenários.
          const archivedFile = statsFile + '.incompatible-' + Date.now() + '.json';
          await fs.promises.rename(statsFile, archivedFile);
          console.warn('[hbr2-playtest] histórico incompatível arquivado:', path.basename(archivedFile));
          stats = { schemaVersion: 1, date, modelId: candidate.modelId, generatedCount: 0, uniqueCount: 0, fingerprints: [], scenarios: [] };
        }
      } catch (error) {
        if (error.code !== 'ENOENT') {
          console.error('[hbr2-playtest] histórico de teste inválido:', error.message);
          return sendJson(res, 503, { error: 'O histórico deste playtest está ilegível; preserve o arquivo e verifique o armazenamento.' });
        }
      }

      let generated = null;
      let lastFailure = 'no_candidate_found';
      const attempts = 4;
      for (let attempt = 1; attempt <= attempts && !generated; attempt++) {
        const result = await generateInfiniteScenarioForAccount({
          history: stats.scenarios.slice(-300),
          knowledge,
          technicalModel: candidate.technicalModel,
          techniqueLibrary: candidate.techniqueLibrary,
          seed: randomUUID(),
          budgetMs: 1200,
          maxCandidates: 24,
          minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES
        });
        if (!result.ok) {
          lastFailure = result.reason || 'no_candidate_found';
          continue;
        }
        const replayCheck = replayScenarioSolution(result.scenario, { minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES });
        if (!replayCheck.ok) {
          lastFailure = replayCheck.reason || 'replay_validation_failed';
          continue;
        }
        generated = result;
      }
      if (!generated) {
        console.warn('[hbr2-playtest] não encontrou cenário validado:', date, lastFailure);
        return sendJson(res, 503, { error: 'A HBR2 tentou novas variações e não encontrou um cenário validado. Nenhuma jogada foi contabilizada; tente novamente.' });
      }

      const scenario = generated.scenario;
      const fingerprint = String(scenario.fingerprint || '');
      if (!fingerprint) return sendJson(res, 503, { error: 'O cenário não possui identificador de originalidade; foi descartado.' });
      const knownFingerprints = new Set(stats.fingerprints);
      const isNew = !knownFingerprints.has(fingerprint);
      if (isNew) {
        stats.uniqueCount = (Number(stats.uniqueCount) || 0) + 1;
        stats.fingerprints.push(fingerprint);
        stats.fingerprints = stats.fingerprints.slice(-10_000);
      }
      stats.generatedCount = (Number(stats.generatedCount) || 0) + 1;
      stats.scenarios.push({ ...generated.historyEntry, fingerprint, scenarioId: scenario.id, servedAt: Date.now() });
      stats.scenarios = stats.scenarios.slice(-300);
      stats.lastGeneratedAt = new Date().toISOString();
      stats.updatedAt = stats.lastGeneratedAt;
      const temporary = statsFile + '.' + randomUUID() + '.tmp';
      await fs.promises.writeFile(temporary, JSON.stringify(stats), { mode: 0o640, flag: 'wx' });
      await fs.promises.rename(temporary, statsFile);

      return sendJson(res, 200, {
        source: 'HBR2_PLAYTEST',
        scenario,
        learning: {
          sourceReplayCount: Number(knowledge.sourceReplayCount) || 0,
          acceptedMatchCount: Number(knowledge.acceptedMatchCount) || 0,
          lowConfidence: (Number(knowledge.acceptedMatchCount) || 0) < 50,
          modelId: candidate.modelId,
          modelDate: candidate.date,
          modelStatus: 'candidate',
          technicalGuidanceUsed: scenario.learningContext?.technicalModelUsed === true
        },
        playtest: {
          generatedCount: stats.generatedCount,
          uniqueCount: stats.uniqueCount,
          isNew
        }
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/challenge/infinite/scenario') {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (!profile) return sendJson(res, 401, { error: 'Entre com sua conta ou visitante para receber um cenário HBR2.' });
      if (profile.nicknameSet === false) return sendJson(res, 400, { error: 'Escolha seu nome público antes de jogar.' });
      if (!consumeRateLimit(challengeInfiniteRateLimits, profile.id, 6, 60_000)) {
        return sendJson(res, 429, { error: 'Muitos cenários solicitados. Aguarde um minuto.' });
      }

      const body = await readJson(req);
      const candidateModelDate = String(body.candidateModelDate || '').trim();
      let knowledge;
      let activeModel = null;
      let responseSource = 'HBR2';

      if (candidateModelDate) {
        const parsedCandidateDate = /^\d{4}-\d{2}-\d{2}$/.test(candidateModelDate)
          ? new Date(candidateModelDate + 'T00:00:00.000Z')
          : null;
        if (!parsedCandidateDate || Number.isNaN(parsedCandidateDate.getTime()) ||
            parsedCandidateDate.toISOString().slice(0, 10) !== candidateModelDate) {
          return sendJson(res, 400, { error: 'Data da versão experimental HBR2 inválida.' });
        }
        let candidateModel;
        try {
          candidateModel = JSON.parse(await fs.promises.readFile(
            path.join(HBR2_AGENT_DATA_DIR, 'models', candidateModelDate, 'modelo.json'), 'utf8'
          ));
        } catch (error) {
          console.warn('[hbr2-infinite] versão candidata não encontrada:', candidateModelDate, error.message);
          return sendJson(res, 404, { error: 'A versão experimental HBR2 solicitada não está disponível no VPS.' });
        }
        const generatorKnowledge = candidateModel?.generatorKnowledge;
        const validCandidate = candidateModel?.schema === 'hbr2-tactical-model-v1' &&
          candidateModel?.status === 'candidate' &&
          candidateModel?.date === candidateModelDate &&
          generatorKnowledge?.schemaVersion === 1 &&
          generatorKnowledge.motifs && typeof generatorKnowledge.motifs === 'object' &&
          !Array.isArray(generatorKnowledge.motifs);
        if (!validCandidate) {
          return sendJson(res, 409, { error: 'O modelo solicitado não é uma versão candidata HBR2 válida.' });
        }
        knowledge = generatorKnowledge;
        activeModel = { id: candidateModel.modelId, date: candidateModel.date, status: 'candidate', technicalModel: candidateModel.technicalModel || null, techniqueLibrary: candidateModel.techniqueLibrary || null };
        responseSource = 'HBR2_CANDIDATE';
      } else {
        try {
          knowledge = JSON.parse(await fs.promises.readFile(path.join(HBR2_AGENT_DATA_DIR, 'tactical-knowledge.json'), 'utf8'));
        } catch (error) {
          console.error('[hbr2-infinite] conhecimento tático indisponível:', error.message);
          return sendJson(res, 503, { error: 'A memória tática HBR2 está temporariamente indisponível no VPS.' });
        }
        try {
          const approved = JSON.parse(await fs.promises.readFile(path.join(HBR2_AGENT_DATA_DIR, 'models', 'active.json'), 'utf8'));
          const generatorKnowledge = approved?.generatorKnowledge;
          const validModel = approved?.schema === 'hbr2-tactical-model-v1' &&
            ['baseline', 'approved'].includes(approved.status) &&
            generatorKnowledge?.schemaVersion === 1 &&
            generatorKnowledge.motifs && typeof generatorKnowledge.motifs === 'object' &&
            !Array.isArray(generatorKnowledge.motifs);
          if (validModel) {
            // A memória do THOR é atualizada continuamente pela fila de replays.
            // O snapshot de modelo pode ser mais antigo; use o conhecimento vivo
            // para orientar a geração imediata e o snapshot apenas para a trilha
            // técnica aprovada. Nunca descarte os conceitos recém-ingestados.
            const liveKnowledge = knowledge;
            knowledge = {
              ...generatorKnowledge,
              ...liveKnowledge,
              sourceReplayCount: Number(liveKnowledge.sourceReplayCount) || Number(generatorKnowledge.sourceReplayCount) || 0,
              acceptedMatchCount: Number(liveKnowledge.acceptedMatchCount) || Number(generatorKnowledge.acceptedMatchCount) || 0,
              motifs: liveKnowledge.motifs || liveKnowledge.concepts || liveKnowledge.patterns || generatorKnowledge.motifs
            };
            activeModel = { id: approved.modelId, date: approved.date || null, status: approved.status, technicalModel: approved.technicalModel || null, techniqueLibrary: approved.techniqueLibrary || null };
          } else {
            console.warn('[hbr2-infinite] modelo ativo inválido; mantendo a memória tática legada.');
          }
        } catch (error) {
          if (error.code !== 'ENOENT') console.warn('[hbr2-infinite] não foi possível ler o modelo aprovado; mantendo a memória legada:', error.message);
        }
      }

      const accountHash = createHash('sha256').update(profile.id).digest('hex');
      const historyDir = path.join(DATA_DIR, 'hbr2-infinite-history');
      const historyFile = path.join(historyDir, accountHash + '.json');
      await fs.promises.mkdir(historyDir, { recursive: true, mode: 0o750 });
      let history = { schemaVersion: 1, scenarios: [] };
      try {
        history = JSON.parse(await fs.promises.readFile(historyFile, 'utf8'));
        if (!Array.isArray(history.scenarios)) throw new Error('Histórico HBR2 incompatível.');
      } catch (error) {
        if (error.code !== 'ENOENT') {
          console.error('[hbr2-infinite] histórico inválido:', error.message);
          return sendJson(res, 503, { error: 'O histórico de cenários desta conta precisa ser reparado.' });
        }
      }

      // One bounded search spans all THOR-weighted tactical families. The
      // engine records candidate and rejection counts; it never weakens proof.
      const generationStartedAt = Date.now();
      const generationDiagnostics = {};
      const candidate = await generateInfiniteScenarioForAccount({
        history: history.scenarios.slice(-300),
        knowledge,
        // The technical MLP is a weak proxy until held-out-by-match
        // evaluation reaches the declared 80% target. Do not let an
        // under-evidenced model trigger exhaustive candidate scoring and
        // starve the immediate search. Live THOR tactical motifs still guide
        // all six tactic families on every request.
        technicalModel: activeModel?.technicalModel?.training?.achieved80 === true
          ? activeModel.technicalModel
          : null,
        techniqueLibrary: activeModel?.technicalModel?.training?.achieved80 === true
          ? activeModel?.techniqueLibrary || null
          : null,
        seed: randomUUID(),
        budgetMs: 1100,
        totalBudgetMs: 7000,
        maxCandidates: 36,
        minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES,
        maximumPasses: 3,
        diagnostics: generationDiagnostics
      });
      if (!candidate.ok) {
        const elapsedMs = Date.now() - generationStartedAt;
        const diagnostic = {
          elapsedMs,
          historyCount: Math.min(history.scenarios.length, 300),
          modelId: activeModel?.id || null,
          modelDate: activeModel?.date || null,
          modelStatus: activeModel?.status || 'legacy_live_memory',
          sourceReplayCount: Number(knowledge.sourceReplayCount) || 0,
          acceptedMatchCount: Number(knowledge.acceptedMatchCount) || 0,
          ...candidate.diagnostics
        };
        console.warn('[hbr2-infinite] busca encerrada sem solução validada:', JSON.stringify(diagnostic));
        return sendJson(res, 503, {
          error: 'A HBR2 consultou a memória tática e executou a busca, mas não encontrou uma sequência reproduzível dentro do limite de 7 segundos. Nenhuma jogada foi publicada.',
          reason: candidate.reason || 'no_goal_solution_confirmed_with_active_defense',
          diagnostics: {
            elapsedMs,
            candidatesEvaluated: Number(candidate.diagnostics?.candidatesEvaluated) || 0,
            templatesConsidered: candidate.diagnostics?.templatesConsidered || [],
            passSearchFailed: Number(candidate.diagnostics?.passSearchFailed) || 0,
            possessionLostDuringBuildUp: Number(candidate.diagnostics?.possessionLostDuringBuildUp) || 0,
            shotSearchFailed: Number(candidate.diagnostics?.shotSearchFailed) || 0,
            replayRejected: Number(candidate.diagnostics?.replayRejected) || 0,
            replayReasons: candidate.diagnostics?.replayReasons || {},
            nearDuplicateRejected: Number(candidate.diagnostics?.nearDuplicateRejected) || 0,
            sourceReplayCount: Number(knowledge.sourceReplayCount) || 0,
            acceptedMatchCount: Number(knowledge.acceptedMatchCount) || 0
          }
        });
      }
      const replayStartedAt = Date.now();
      const replayCheck = replayScenarioSolution(candidate.scenario, { minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES });
      const replayValidationMs = Date.now() - replayStartedAt;
      if (!replayCheck.ok) {
        console.error('[hbr2-infinite] cenário rejeitado na revalidação obrigatória:', replayCheck.reason);
        return sendJson(res, 503, {
          error: 'A HBR2 encontrou um candidato, mas a revalidação independente rejeitou a reprodução. Nenhuma jogada foi publicada.',
          reason: replayCheck.reason || 'replay_validation_failed',
          diagnostics: { elapsedMs: Date.now() - generationStartedAt, replayValidationMs }
        });
      }
      const generated = candidate;
      const generationElapsedMs = Date.now() - generationStartedAt;
      const scenario = generated.scenario;
      history.scenarios.push({
        ...generated.historyEntry,
        fingerprint: scenario.fingerprint,
        scenarioId: scenario.id,
        servedAt: Date.now(),
        modelId: activeModel?.id || null,
        modelDate: activeModel?.date || null,
        modelStatus: activeModel?.status || 'legacy_unapproved_memory'
      });
      history.scenarios = history.scenarios.slice(-300);
      history.updatedAt = new Date().toISOString();
      const temporary = historyFile + '.' + randomUUID() + '.tmp';
      await fs.promises.writeFile(temporary, JSON.stringify(history), { mode: 0o600, flag: 'wx' });
      await fs.promises.rename(temporary, historyFile);

      return sendJson(res, 200, {
        source: responseSource,
        scenario,
        learning: {
          sourceReplayCount: Number(knowledge.sourceReplayCount) || 0,
          acceptedMatchCount: Number(knowledge.acceptedMatchCount) || 0,
          lowConfidence: (Number(knowledge.acceptedMatchCount) || 0) < 50,
          modelId: activeModel?.id || null,
          modelDate: activeModel?.date || null,
          modelStatus: activeModel?.status || 'legacy_unapproved_memory',
          technicalGuidanceUsed: scenario.learningContext?.technicalModelUsed === true
        },
        generation: {
          elapsedMs: generationElapsedMs,
          replayValidationMs,
          candidatesEvaluated: Number(candidate.diagnostics?.candidatesEvaluated) || 0,
          tactic: scenario.category,
          sourceReplayCount: Number(knowledge.sourceReplayCount) || 0,
          acceptedMatchCount: Number(knowledge.acceptedMatchCount) || 0
        }
      });
    }
    if (url.pathname === '/api/challenge/community') {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (req.method === 'GET') return sendJson(res, 200, community.list(profile?.id));
      if (req.method === 'POST') {
        if (profile && !consumeRateLimit(communityCreateLimits, profile.id, 5, 60 * 60_000)) return sendJson(res, 429, { error: 'Limite de 5 desafios por hora.' });
        return sendJson(res, 201, community.create(profile, await readJson(req)));
      }
    }
    const communityRate = url.pathname.match(/^\/api\/challenge\/community\/([0-9a-f-]{36})\/rate$/i);
    if (req.method === 'POST' && communityRate) {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (profile && !consumeRateLimit(communityRateLimits, profile.id, 60, 60 * 60_000)) return sendJson(res, 429, { error: 'Muitas notas seguidas. Aguarde.' });
      return sendJson(res, 200, community.rate(profile, communityRate[1], (await readJson(req)).stars));
    }
    if (req.method === 'POST' && url.pathname === '/api/challenge/runs') {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (!profile) return sendJson(res, 401, { error: 'Entre como visitante para registrar sua pontuação.' });
      if (!consumeRateLimit(challengeRunRateLimits, profile.id, 30, 60_000)) return sendJson(res, 429, { error: 'Muitas partidas iniciadas em sequência.' });
      const body = await readJson(req);
      return sendJson(res, 201, challengeRanking.startRun(profile, String(body.board || '')));
    }
    const challengeFinish = url.pathname.match(/^\/api\/challenge\/runs\/([0-9a-f-]{36})\/finish$/i);
    if (req.method === 'POST' && challengeFinish) {
      const profile = challengeRanking.profileForToken(getBearer(req));
      if (!profile) return sendJson(res, 401, { error: 'Identidade do jogador inválida.' });
      if (!consumeRateLimit(challengeResultRateLimits, profile.id, 40, 60 * 60_000)) return sendJson(res, 429, { error: 'Muitos resultados enviados. Aguarde.' });
      const body = await readJson(req);
      return sendJson(res, 200, challengeRanking.finishRun(profile, { runId: challengeFinish[1], score: body.score, wins: body.wins, hard: body.hard }));
    }
    if (req.method === 'GET' && url.pathname === '/api/challenge/leaderboard') {
      const board = String(url.searchParams.get('board') || 'infinite-global');
      const profile = challengeRanking.profileForToken(getBearer(req));
      return sendJson(res, 200, challengeRanking.leaderboard(board, profile?.id || ''));
    }
    if(req.method==='POST'&&url.pathname==='/api/donations/pix/webhook'){
      if (!consumeRateLimit(webhookRateLimits, clientIp(req), 120, 60_000)) return sendJson(res,429,{error:'Muitas notificações recebidas. Tente novamente mais tarde.'});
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
      const ip=clientIp(req);
      if (!consumeRateLimit(pixStatusRateLimits, ip, 40, 60_000)) return sendJson(res,429,{error:'Muitas consultas de status PIX. Aguarde um minuto.'});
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
      const ip=clientIp(req);
      if (!consumeRateLimit(pixRateLimits, ip, 5, 60_000)) return sendJson(res,429,{error:'Muitas tentativas de PIX. Aguarde um minuto e tente novamente.'});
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
      if (!consumeRateLimit(memberActionRateLimits, 'create:' + clientIp(req), 10, 60_000)) {
        return sendJson(res, 429, { error: 'Muitas salas criadas em sequência. Aguarde um minuto.' });
      }
      const body = await readJson(req);
      const created = makeRoom(body.name, body.initialState);
      void recordGoogleAnalytics('room_created', clientIp(req));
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
    pruneRoomMembers(room);
    if (req.method === 'POST' && route.action === 'replay-upload') {
      const member = authorize(req, room);
      if (!member) return sendJson(res, 401, { error: 'Sessão da sala inválida. Entre novamente.' });
      if (member.uid !== room.hostUid && !member.canDraw) return sendJson(res, 403, { error: 'Você não tem permissão para compartilhar um replay.' });
      if (!consumeRateLimit(replayUploadRateLimits, member.uid, 3, 60_000)) return sendJson(res, 429, { error: 'Muitos envios de replay. Aguarde um minuto.' });
      const body = await readJson(req);
      const name = String(body.name || 'replay.hbr2').replace(/\\/g, '/').split('/').pop().slice(0, 180);
      const size = Number(body.size);
      if (!name.toLowerCase().endsWith('.hbr2') || !Number.isInteger(size) || size < 1 || size > MAX_REPLAY_BYTES) {
        return sendJson(res, 413, { error: 'Arquivo HBR2 inválido ou acima do limite de 8 MB.' });
      }
      prunePendingReplayUploads();
      if (pendingReplayUploads.size >= MAX_PENDING_REPLAY_UPLOADS) {
        return sendJson(res, 503, { error: 'O servidor atingiu o limite temporário de envios de replay. Tente novamente mais tarde.' });
      }
      const objectKey = 'rooms/' + room.code + '/' + randomUUID() + '.hbr2';
      const signed = await presignS3Post(objectKey, S3_UPLOAD_URL_TTL_SECONDS);
      prunePendingReplayUploads();
      if (pendingReplayUploads.size >= MAX_PENDING_REPLAY_UPLOADS) {
        return sendJson(res, 503, { error: 'O servidor atingiu o limite temporário de envios de replay. Tente novamente mais tarde.' });
      }
      pendingReplayUploads.set(objectKey, { roomCode: room.code, uid: member.uid, name, size, expiresAt: Date.now() + S3_UPLOAD_URL_TTL_SECONDS * 1000 });
      touchRoom(room);
      return sendJson(res, 200, { uploadUrl: signed.url, fields: signed.fields, objectKey, expiresIn: S3_UPLOAD_URL_TTL_SECONDS });
    }
    if (req.method === 'GET' && route.action === 'replay-download') {
      const member = authorize(req, room);
      if (!member) return sendJson(res, 401, { error: 'Sessão da sala inválida. Entre novamente.' });
      const objectKey = String(room.replay.file?.objectKey || '');
      if (!objectKey) return sendJson(res, 404, { error: 'Esta sala ainda não possui replay compartilhado.' });
      const signed = await presignS3Get(objectKey, S3_DOWNLOAD_URL_TTL_SECONDS);
      touchRoom(room);
      return sendJson(res, 200, { downloadUrl: signed.url, expiresIn: S3_DOWNLOAD_URL_TTL_SECONDS });
    }
    if (req.method === 'POST' && route.action === 'join') {
      if (!consumeRateLimit(roomJoinRateLimits, clientIp(req) + ':' + room.code, 30, 60_000)) {
        return sendJson(res, 429, { error: 'Muitas tentativas de entrada nesta sala. Aguarde um minuto.' });
      }
      const body = await readJson(req);
      const resumed = resumeMember(room, body.name, body.resumeToken);
      if (!resumed && room.members.size >= MAX_ROOM_MEMBERS) {
        return sendJson(res, 409, { error: 'Esta sala já atingiu o limite de 10 participantes.' });
      }
      if (!resumed && activeParticipantCount() >= MAX_ACTIVE_PARTICIPANTS) {
        return sendJson(res, 503, { error: 'O servidor atingiu o limite global de participantes. Tente novamente mais tarde.' });
      }
      const created = resumed || createMember(room, body.name, false);
      touchRoom(room);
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
      const old = room.clients.get(member.uid);
      if (old && old !== res) {
        activeEventStreams.delete(old);
        if (!old.writableEnded) old.end();
      }
      if (activeEventStreams.size >= MAX_ACTIVE_SSE_CONNECTIONS) {
        return sendJson(res, 503, { error: 'O servidor atingiu o limite de conexões em tempo real. Tente novamente em instantes.' });
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      activeEventStreams.add(res);
      res.write('retry: 2500\n\n');
      room.clients.set(member.uid, res);
      member.online = true;
      member.disconnectedAt = 0;
      member.lastActivityAt = Date.now();
      member.presence = 'online';
      touchRoom(room);
      sendEvent(res, 'snapshot', snapshot(room, member.uid));
      broadcastMembers(room);
      const heartbeat = setInterval(() => {
        if (!res.writableEnded) res.write(': keepalive\n\n');
      }, 25000);
      res.on('close', () => {
        clearInterval(heartbeat);
        activeEventStreams.delete(res);
        if (room.clients.get(member.uid) === res) {
          room.clients.delete(member.uid);
          member.online = false;
          member.disconnectedAt = Date.now();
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
      const type = String(body.type || '');
      if (type === 'drawing.publish' && !consumeRateLimit(memberDrawingRateLimits, member.uid, 8, 10_000)) {
        return sendJson(res, 429, { error: 'Muitas atualizações de desenho em sequência. Aguarde alguns segundos.' });
      }
      if (type !== 'cursor.publish' && !consumeRateLimit(memberActionRateLimits, member.uid, 80, 10_000)) {
        return sendJson(res, 429, { error: 'Muitas ações em sequência. Aguarde um instante e tente novamente.' });
      }
      if (type === 'chat.send' && !consumeRateLimit(memberChatRateLimits, member.uid, 8, 10_000)) {
        return sendJson(res, 429, { error: 'Você enviou mensagens muito rapidamente. Aguarde alguns segundos.' });
      }
      const result = await actionResponse(room, member, type, body.payload || {});
      return sendJson(res, 200, result);
    }
    return sendJson(res, 405, { error: 'Método não permitido.' });
  } catch (error) {
    const status = Number(error.status) || 500;
    if (status === 413) {
      res.shouldKeepAlive = false;
      res.setHeader('Connection', 'close');
    }
    return sendJson(res, status, { error: error.message || 'Erro interno da sala.' });
  }
});

const cleanup = setInterval(() => {
  const now = Date.now();
  let removedExpiredRoom = false;
  for (const [code, room] of rooms) {
    let presenceChanged=false;
    for(const [uid,member] of room.members){
      if(!member.online)continue;
      const inactiveFor=now-(Number(member.lastActivityAt)||now);
      const presence=inactiveFor>=MEMBER_AWAY_AFTER_MS?'away':'online';
      if(member.presence!==presence){member.presence=presence;presenceChanged=true;}
      // Keep room ownership stable; the host can be marked away but is never auto-kicked.
      if(uid!==room.hostUid&&inactiveFor>=MEMBER_KICK_AFTER_MS)removeRoomMember(room,uid,'inactivity');
    }
    if(presenceChanged)broadcastMembers(room);
    pruneRoomMembers(room, now);
    if (room.expiresAt > now) continue;
    for (const res of room.clients.values()) {
      sendEvent(res, 'expired', { code });
      res.end();
    }
    rooms.delete(code);
    removedExpiredRoom = true;
    if (room.replay.file?.objectKey) void deleteReplayObject(room.replay.file.objectKey);
  }
  prunePendingReplayUploads(now);
  if (removedExpiredRoom) schedulePersist();
}, 15 * 1000);
cleanup.unref();

server.headersTimeout = 10_000;
server.requestTimeout = 20_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 50;
server.maxConnections = 150;

server.listen(PORT, HOST, () => {
  console.log('[rooms] listening on http://' + HOST + ':' + PORT);
});
