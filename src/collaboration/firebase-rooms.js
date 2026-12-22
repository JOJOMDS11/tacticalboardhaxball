const VERSION = '13.5.1';
const CDN = `https://www.gstatic.com/firebasejs/${VERSION}/`;
let sdkPromise;
let clientPromise;

async function sdk() {
  if (!sdkPromise) sdkPromise = Promise.all([
    import(/* @vite-ignore */ CDN + 'firebase-app.js'),
    import(/* @vite-ignore */ CDN + 'firebase-auth.js'),
    import(/* @vite-ignore */ CDN + 'firebase-database.js')
  ]).then(([app, auth, database]) => ({ app, auth, database }));
  return sdkPromise;
}

function config() {
  const env = import.meta.env || {};
  const result = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    databaseURL: env.VITE_FIREBASE_DATABASE_URL,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID
  };
  const missing = ['apiKey','authDomain','databaseURL','projectId','appId'].filter(key => !result[key]);
  if (missing.length) throw new Error('Configuração Firebase ausente: ' + missing.join(', ') + '.');
  return result;
}

async function client() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const modules = await sdk();
      const app = modules.app.getApps().length ? modules.app.getApp() : modules.app.initializeApp(config());
      const auth = modules.auth.getAuth(app);
      const credential = auth.currentUser ? { user: auth.currentUser } : await modules.auth.signInAnonymously(auth);
      return { db: modules.database.getDatabase(app), user: credential.user, api: modules.database };
    })().catch(error => { clientPromise = null; throw error; });
  }
  return clientPromise;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomCode() {
  const values = new Uint8Array(12);
  crypto.getRandomValues(values);
  return Array.from(values, value => ALPHABET[value & 31]).join('');
}
function cleanCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 12);
}
function cleanName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24) || 'Convidado';
}
function path(code, suffix = '') {
  return 'rooms/' + code + (suffix ? '/' + suffix : '');
}
function toBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
function fromBase64(data, name, type) {
  const binary = atob(data), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], name || 'replay.hbr2', { type: type || 'application/octet-stream' });
}

class RoomSession {
  constructor(clientInfo, code, name, meta) {
    this.db = clientInfo.db;
    this.uid = clientInfo.user.uid;
    this.user = clientInfo.user;
    this.api = clientInfo.api;
    this.code = code;
    this.name = name;
    this.meta = meta || {};
    this.unsubscribers = [];
    this.closed = false;
  }
  ref(suffix = '') { return this.api.ref(this.db, path(this.code, suffix)); }
  async watch(callbacks = {}) {
    const presence = this.ref('presence');
    const members = this.ref('members');
    let presenceData = {}, membersData = {};
    const notifyMembers = () => callbacks.onMembers?.(Object.entries(membersData).map(([uid, item]) => ({
      uid, name: item?.name || 'Convidado', online: Boolean(presenceData[uid]?.online),
      isHost: uid === this.meta.hostUid
    })), this);
    const add = unsubscribe => this.unsubscribers.push(unsubscribe);
    add(this.api.onValue(this.ref('state'), snap => callbacks.onBoardState?.(snap.val() || null, this)));
    add(this.api.onValue(members, snap => { membersData = snap.val() || {}; notifyMembers(); }));
    add(this.api.onValue(presence, snap => { presenceData = snap.val() || {}; notifyMembers(); }));
    add(this.api.onValue(this.ref('drawings'), snap => callbacks.onDrawings?.(snap.val() || {}, this)));
    add(this.api.onValue(
      this.api.query(this.ref('chat'), this.api.orderByKey(), this.api.limitToLast(60)),
      snap => callbacks.onChat?.(Object.entries(snap.val() || {}).map(([id, item]) => ({ id, ...item })), this)
    ));
    add(this.api.onValue(this.ref('replay/file'), snap => {
      const record = snap.val();
      if (record) callbacks.onReplayFile?.(record, this);
    }));
    add(this.api.onValue(this.ref('replay/state'), snap => {
      const state = snap.val();
      if (state && state.updatedBy !== this.uid) callbacks.onReplayState?.(state, this);
    }));
    return this;
  }
  async publishBoard(snapshot) {
    if (this.closed || !snapshot) return;
    const stamp = Date.now();
    await this.api.update(this.api.ref(this.db), {
      [path(this.code, 'state/config')]: {
        teamSize: snapshot.teamSize, mapType: snapshot.mapType,
        redFormation: snapshot.redFormation || '442', blueFormation: snapshot.blueFormation || '442',
        updatedBy: this.uid, updatedAt: stamp
      },
      [path(this.code, 'state/settings')]: {
        primaryColor: snapshot.primaryColor, secondaryColor: snapshot.secondaryColor,
        redShadowColor: snapshot.redShadowColor, blueShadowColor: snapshot.blueShadowColor,
        shadowsEnabled: Boolean(snapshot.shadowsEnabled), updatedBy: this.uid, updatedAt: stamp
      }
    });
    await Promise.all((snapshot.players || []).map(player => this.publishPlayer(player)));
  }
  async publishSettings(snapshot) {
    if (this.closed || !snapshot) return;
    await this.api.set(this.ref('state/settings'), {
      primaryColor: snapshot.primaryColor,
      secondaryColor: snapshot.secondaryColor,
      redShadowColor: snapshot.redShadowColor,
      blueShadowColor: snapshot.blueShadowColor,
      shadowsEnabled: Boolean(snapshot.shadowsEnabled),
      updatedBy: this.uid,
      updatedAt: Date.now()
    });
  }
  async publishPlayer(player) {
    if (this.closed || !player || player.uid === undefined) return;
    const playerRef = this.ref('state/players/' + String(player.uid));
    await this.api.runTransaction(playerRef, current => ({
      ...(current || {}), uid: String(player.uid), id: String(player.id || ''),
      team: String(player.team || 'spectator'),
      x: Math.max(0, Math.min(1, Number(player.x) || 0)),
      y: Math.max(0, Math.min(1, Number(player.y) || 0)),
      size: Math.max(6, Math.min(64, Number(player.size) || 29)),
      updatedBy: this.uid, updatedAt: Date.now()
    }));
  }
  async publishDrawing(dataUrl) {
    if (this.closed) return;
    if (typeof dataUrl !== 'string' || dataUrl.length > 1800000) {
      throw new Error('O desenho passou do limite de compartilhamento de 1,8 MB.');
    }
    await this.api.set(this.ref('drawings/' + this.uid), {
      dataUrl, updatedAt: Date.now(), updatedBy: this.uid
    });
  }
  async sendChat(value) {
    if (this.closed) return;
    const text = String(value || '').trim().slice(0, 500);
    if (!text) return;
    await this.api.set(this.api.push(this.ref('chat')), {
      uid: this.uid, name: this.name, text, createdAt: this.api.serverTimestamp()
    });
  }
  async publishReplayFile(file) {
    if (this.closed) return;
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.hbr2')) {
      throw new Error('Selecione um arquivo .hbr2 válido.');
    }
    if (file.size > 1800000) {
      throw new Error('O replay tem mais de 1,8 MB. É necessário configurar Firebase Storage para esse arquivo.');
    }
    const data = toBase64(new Uint8Array(await file.arrayBuffer()));
    await this.api.set(this.ref('replay/file'), {
      name: file.name, type: file.type || 'application/octet-stream', size: file.size,
      data, uploadedBy: this.uid, uploadedAt: Date.now()
    });
  }
  fileFromRecord(record) {
    if (!record?.data || record.size > 1800000) throw new Error('Replay compartilhado inválido ou acima do limite.');
    return fromBase64(record.data, record.name, record.type);
  }
  async publishReplayState(state) {
    if (this.closed || !state) return;
    await this.api.set(this.ref('replay/state'), {
      frameIndex: Math.max(0, Number(state.frameIndex) || 0),
      playing: Boolean(state.playing), speed: Math.max(0.1, Math.min(8, Number(state.speed) || 1)),
      updatedBy: this.uid, updatedAt: Date.now()
    });
  }
  async leave() {
    if (this.closed) return;
    this.closed = true;
    this.unsubscribers.splice(0).forEach(unsub => { try { unsub(); } catch (_) {} });
    await Promise.allSettled([
      this.api.remove(this.ref('presence/' + this.uid)),
      this.api.remove(this.ref('drawings/' + this.uid))
    ]);
    await this.api.remove(this.ref('members/' + this.uid)).catch(() => {});
  }
}

async function joinInternal(codeValue, nameValue, callbacks) {
  const code = cleanCode(codeValue);
  if (code.length !== 12) throw new Error('O código precisa ter 12 caracteres.');
  const info = await client(), name = cleanName(nameValue);
  await info.api.set(info.api.ref(info.db, path(code, 'members/' + info.user.uid)), {
    name, joinedAt: Date.now()
  });
  const metaSnap = await info.api.get(info.api.ref(info.db, path(code, 'meta')));
  const session = new RoomSession(info, code, name, metaSnap.val() || {});
  const presenceRef = session.ref('presence/' + session.uid);
  await info.api.onDisconnect(presenceRef).remove();
  await info.api.set(presenceRef, { online: true, updatedAt: Date.now() });
  await session.watch(callbacks);
  return session;
}

export async function createRoom(nameValue, initialState, callbacks) {
  const info = await client(), name = cleanName(nameValue);
  let lastError;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const meta = {
      hostUid: info.user.uid, hostName: name, createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000, version: 1
    };
    const metaRef = info.api.ref(info.db, path(code, 'meta'));
    try {
      await info.api.set(metaRef, meta);
      const session = await joinInternal(code, name, callbacks);
      await session.publishBoard(initialState);
      return session;
    } catch (error) {
      lastError = error;
      try { await info.api.remove(metaRef); } catch (_) {}
      if (attempt === 4) throw error;
    }
  }
  throw lastError || new Error('Não foi possível criar a sala.');
}

export async function joinRoom(code, name, callbacks) {
  return joinInternal(code, name, callbacks);
}

export function getRoomCodeFromUrl() {
  return cleanCode(new URL(window.location.href).searchParams.get('room'));
}
