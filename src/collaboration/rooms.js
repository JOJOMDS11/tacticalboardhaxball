const API_BASE = String(import.meta.env.VITE_ROOMS_API_URL || '').trim().replace(/\/+$/, '');

function apiUrl(path) {
  if (!API_BASE) {
    throw new Error('Servidor próprio de salas não configurado. Defina VITE_ROOMS_API_URL com o endereço HTTPS da VPS.');
  }
  return API_BASE + path;
}
function cleanCode(value) {
  return String(value || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 12);
}
function cleanName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 24) || 'Convidado';
}
function sessionStorageKey(code) {
  return 'jojo-haxball-room:' + code;
}
function readSavedSession(code) {
  try {
    const value = JSON.parse(localStorage.getItem(sessionStorageKey(code)) || 'null');
    return value && value.token ? value : null;
  } catch (_) {
    return null;
  }
}
function saveSession(code, member) {
  try {
    localStorage.setItem(sessionStorageKey(code), JSON.stringify({ uid: member.uid, token: member.token }));
  } catch (_) {}
}
async function jsonRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    cache: 'no-store',
    signal: options.signal || AbortSignal.timeout(8000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'O servidor de salas recusou a solicitação (' + response.status + ').');
  return data;
}

class RoomSession {
  constructor(payload) {
    this.code = payload.code;
    this.uid = payload.member.uid;
    this.name = payload.member.name;
    this.token = payload.member.token;
    this.isHost = Boolean(payload.member.isHost);
    this.canDraw = Boolean(payload.member.canDraw);
    this.chatMuted = Boolean(payload.member.chatMuted);
    this.meta = payload.snapshot?.meta || {};
    this.callbacks = {};
    this.closed = false;
    this.abortController = null;
    this.eventTask = null;
    this.hasConnectedOnce = false;
  }
  async watch(callbacks = {}) {
    this.callbacks = callbacks;
    this.eventTask = this.reconnectEvents();
    return this;
  }
  async reconnectEvents() {
    let retryDelay = 1000;
    while (!this.closed) {
      const controller = new AbortController();
      this.abortController = controller;
      let connectDeadline;
      try {
        connectDeadline = setTimeout(() => controller.abort(new Error('Tempo limite ao abrir a conexão da sala.')), 8000);
        const response = await fetch(apiUrl('/api/rooms/' + this.code + '/events'), {
          headers: { Authorization: 'Bearer ' + this.token, Accept: 'text/event-stream' },
          cache: 'no-store',
          signal: controller.signal
        });
        // O fluxo SSE é persistente por projeto, mas o handshake HTTP nunca pode ficar pendente.
        if (!response.ok || !response.body) {
          const error = await response.json().catch(() => ({}));
          if(connectDeadline)clearTimeout(connectDeadline);connectDeadline=null;
          const failure = new Error(error.error || 'Não foi possível conectar ao fluxo em tempo real.');
          failure.status = response.status;
          if (response.status === 401) {
            this.closed = true;
            this.callbacks.onError?.(failure);
            return;
          }
          if (response.status === 404) {
            this.closed = true;
            this.callbacks.onExpired?.(this);
            return;
          }
          throw failure;
        }
        clearTimeout(connectDeadline);connectDeadline=null;
        const wasConnected = this.hasConnectedOnce;
        this.hasConnectedOnce = true;
        retryDelay = 1000;
        this.callbacks.onConnectionState?.(wasConnected ? 'reconnected' : 'connected', this);
        await this.consumeEvents(response);
        if (!this.closed) throw new Error('A conexão em tempo real foi encerrada.');
      } catch (error) {
        if(connectDeadline)clearTimeout(connectDeadline);
        if (this.closed || error.name === 'AbortError') return;
        this.callbacks.onConnectionState?.('reconnecting', this, error);
        await new Promise(resolve => setTimeout(resolve, retryDelay));
        retryDelay = Math.min(retryDelay * 2, 15000);
      }
    }
  }
  async consumeEvents(response) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (!this.closed) {
      const part = await reader.read();
      if (part.done) break;
      buffer += decoder.decode(part.value, { stream: true });
      let splitAt;
      while ((splitAt = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, splitAt);
        buffer = buffer.slice(splitAt + 2);
        let eventName = 'message';
        let dataText = '';
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataText += line.slice(5).trim();
        }
        if (!dataText) continue;
        try { this.handleEvent(eventName, JSON.parse(dataText)); }
        catch (error) { this.callbacks.onError?.(error); }
      }
    }
  }
  handleEvent(eventName, data) {
    if (eventName === 'snapshot') {
      this.meta = data.meta || this.meta;
      const self = data.member || {};
      this.isHost = Boolean(self.isHost);
      this.canDraw = Boolean(self.canDraw);
      this.chatMuted = Boolean(self.chatMuted);
      this.callbacks.onBoardState?.(data.state || null, this);
      this.callbacks.onMembers?.(data.members || [], this);
      this.callbacks.onDrawings?.(data.drawings || {}, this);
      this.callbacks.onChat?.(data.chat || [], this);
      this.callbacks.onCursors?.(data.cursors || {}, this);
      if (data.replay?.file) this.callbacks.onReplayFile?.(data.replay.file, this);
      if (data.replay?.state) this.callbacks.onReplayState?.(data.replay.state, this);
      this.callbacks.onReplayAnnotations?.(data.replay?.annotations || {}, this);
      this.callbacks.onReplayChallenge?.(data.replay?.challenge || null, this);
      this.callbacks.onReplayResponses?.(data.replay?.responses || {}, this);
      this.callbacks.onAccess?.(this.canDraw, this);
      return;
    }
    if (eventName === 'members') {
      this.callbacks.onMembers?.(data || [], this);
      const self = (data || []).find(item => item.uid === this.uid);
      if (self) {
        this.isHost = Boolean(self.isHost);
        this.canDraw = Boolean(self.canDraw);
        this.chatMuted = Boolean(self.chatMuted);
        this.callbacks.onAccess?.(this.canDraw, this);
      }
    } else if (eventName === 'board') this.callbacks.onBoardState?.(data, this);
    else if (eventName === 'drawings') this.callbacks.onDrawings?.(data || {}, this);
    else if (eventName === 'chat') this.callbacks.onChat?.(data || [], this);
    else if (eventName === 'cursors') this.callbacks.onCursors?.(data || {}, this);
    else if (eventName === 'replay-file') this.callbacks.onReplayFile?.(data, this);
    else if (eventName === 'replay-state') this.callbacks.onReplayState?.(data, this);
    else if (eventName === 'replay-annotations') this.callbacks.onReplayAnnotations?.(data || {}, this);
    else if (eventName === 'replay-challenge') this.callbacks.onReplayChallenge?.(data || null, this);
    else if (eventName === 'replay-responses') this.callbacks.onReplayResponses?.(data || {}, this);
    else if (eventName === 'permission') {
      if (data.uid === this.uid) {
        this.canDraw = Boolean(data.canDraw);
        this.callbacks.onAccess?.(this.canDraw, this);
      }
      this.callbacks.onPermission?.(data, this);
    } else if (eventName === 'kicked') {
      this.closed = true;
      this.abortController?.abort();
      this.callbacks.onKicked?.(this, data || {});
    } else if (eventName === 'expired') {
      this.closed = true;
      this.callbacks.onExpired?.(this);
    }
  }
  async request(type, payload = {}) {
    if (this.closed) throw new Error('Você não está mais conectado à sala.');
    return jsonRequest(apiUrl('/api/rooms/' + this.code + '/actions'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.token },
      body: JSON.stringify({ type, payload })
    });
  }
  async publishBoard(snapshot) {
    return this.request('board.publish', { snapshot });
  }
  async publishSettings(snapshot) {
    return this.request('settings.publish', { snapshot });
  }
  async publishPlayer(player) {
    return this.request('player.publish', { player });
  }
  async publishDrawing(dataUrl, surface = 'tactical') {
    if (typeof dataUrl !== 'string' || dataUrl.length > 1800000) {
      throw new Error('O desenho passou do limite de compartilhamento.');
    }
    return this.request('drawing.publish', { dataUrl, surface: surface === 'replay' ? 'replay' : 'tactical' });
  }
  async sendChat(value) {
    if (this.chatMuted && !this.isHost) throw new Error('Você foi silenciado pelo dono da sala.');
    const text = String(value || '').trim().slice(0, 500);
    if (text) return this.request('chat.send', { text });
  }
  async publishReplayFile(file) {
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith('.hbr2')) {
      throw new Error('Selecione um arquivo .hbr2 válido.');
    }
    if (file.size < 1 || file.size > 8 * 1024 * 1024) {
      throw new Error('O replay precisa ter até 8 MB para ser compartilhado.');
    }
    const upload = await jsonRequest(apiUrl('/api/rooms/' + this.code + '/replay-upload'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.token },
      body: JSON.stringify({ name: file.name, size: file.size })
    });
    const form = new FormData();
    for (const [key, value] of Object.entries(upload.fields || {})) form.append(key, String(value));
    form.append('file', file, file.name);
    const uploaded = await fetch(upload.uploadUrl, {
      method: 'POST',
      body: form,
      cache: 'no-store'
    });
    if (!uploaded.ok) {
      throw new Error('O armazenamento privado recusou o upload do replay (HTTP ' + uploaded.status + ').');
    }
    return this.request('replay.file', {
      record: { key: upload.objectKey, name: file.name, size: file.size }
    });
  }
  async fileFromRecord(record) {
    if (!record?.uploadedAt || Number(record.size) < 1 || Number(record.size) > 8 * 1024 * 1024) {
      throw new Error('Replay compartilhado inválido ou acima do limite.');
    }
    const signed = await jsonRequest(apiUrl('/api/rooms/' + this.code + '/replay-download'), {
      method: 'GET',
      headers: { Authorization: 'Bearer ' + this.token }
    });
    const response = await fetch(signed.downloadUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível baixar o replay do armazenamento privado (HTTP ' + response.status + ').');
    const blob = await response.blob();
    if (blob.size !== Number(record.size) || blob.size > 8 * 1024 * 1024) {
      throw new Error('O tamanho do replay baixado não corresponde ao arquivo compartilhado.');
    }
    return new File([blob], record.name || 'replay.hbr2', { type: record.type || 'application/octet-stream' });
  }
  async publishReplayState(state) {
    if (!state) return;
    return this.request('replay.state', { state });
  }
  async publishReplayAnnotations(annotations) {
    if (!Array.isArray(annotations) || annotations.length > 500 || JSON.stringify(annotations).length > 1200000) {
      throw new Error('As anotações ultrapassaram o limite de compartilhamento.');
    }
    return this.request('replay.annotations', { annotations });
  }
  async publishReplayChallenge(challenge) {
    return this.request('replay.challenge', { challenge: challenge || null });
  }
  async publishReplayResponse(response) {
    return this.request('replay.response', response || {});
  }
  async publishCursor(cursor) {
    return this.request('cursor.publish', { cursor });
  }
  async setDrawPermission(uid, canDraw) {
    return this.request('permission.set', { targetUid: uid, canDraw: Boolean(canDraw) });
  }
  async setChatMuted(uid, muted) {
    return this.request('chat.mute', { targetUid: uid, muted: Boolean(muted) });
  }
  async kickMember(uid) {
    return this.request('member.kick', { targetUid: uid });
  }
  async clearMemberDrawings(uid) {
    return this.request('member.drawings.clear', { targetUid: uid });
  }
  async publishActivity() {
    return this.request('member.activity');
  }
  async leave() {
    if (this.closed) return;
    try { await this.request('room.leave'); } catch (_) {}
    this.closed = true;
    this.abortController?.abort();
  }
}

export async function createPixDonation(details = {}) {
  const payload = await jsonRequest(apiUrl('/api/donations/pix'), {
    method: 'POST',
    body: JSON.stringify({
      amount: Number(details.amount),
      email: String(details.email || '').trim(),
      name: String(details.name || '').trim().slice(0, 80),
      message: String(details.message || '').trim().slice(0, 120)
    })
  });
  return payload;
}

export async function getPixDonationStatus(paymentId) {
  const id = String(paymentId || '').replace(/\D/g, '');
  if (!id) throw new Error('Identificador do pagamento PIX inválido.');
  return jsonRequest(apiUrl('/api/donations/pix/' + encodeURIComponent(id) + '/status'));
}

export async function createRoom(nameValue, initialState, callbacks) {
  const payload = await jsonRequest(apiUrl('/api/rooms'), {
    method: 'POST',
    body: JSON.stringify({ name: cleanName(nameValue), initialState })
  });
  saveSession(payload.code, payload.member);
  const session = new RoomSession(payload);
  await session.watch(callbacks);
  return session;
}

export async function joinRoom(codeValue, nameValue, callbacks) {
  const code = cleanCode(codeValue);
  if (code.length !== 12) throw new Error('O código precisa ter 12 caracteres.');
  const saved = readSavedSession(code);
  const payload = await jsonRequest(apiUrl('/api/rooms/' + code + '/join'), {
    method: 'POST',
    body: JSON.stringify({ name: cleanName(nameValue), resumeToken: saved?.token || '' })
  });
  saveSession(code, payload.member);
  const session = new RoomSession(payload);
  await session.watch(callbacks);
  return session;
}

export function getRoomCodeFromUrl() {
  return cleanCode(new URL(window.location.href).searchParams.get('room'));
}
