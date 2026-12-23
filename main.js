import { createRoom, joinRoom, getRoomCodeFromUrl } from './src/collaboration/rooms.js';
import { createReplayViewTransform, worldToNormalizedPosition, worldToCanvasPoint } from './src/replay/render/geometry.js';

// Configurações dos jogos (movido para dentro do arquivo para evitar problemas de importação)
const x11Formations = {
  '442': {
    red: [
      { id: 'GK', x: 0.05, y: 0.5 },
      { id: 'LE', x: 0.2, y: 0.15 }, { id: 'ZAG', x: 0.2, y: 0.35 }, { id: 'ZAG', x: 0.2, y: 0.65 }, { id: 'LD', x: 0.2, y: 0.85 },
      { id: 'VOL', x: 0.35, y: 0.25 }, { id: 'MC', x: 0.35, y: 0.5 }, { id: 'MC', x: 0.35, y: 0.75 }, { id: 'MEI', x: 0.48, y: 0.47 },
      { id: 'ATA', x: 0.65, y: 0.35 }, { id: 'ATA', x: 0.65, y: 0.65 }
    ],
    blue: [
      { id: 'GK', x: 0.95, y: 0.5 },
      { id: 'LE', x: 0.8, y: 0.15 }, { id: 'ZAG', x: 0.8, y: 0.35 }, { id: 'ZAG', x: 0.8, y: 0.65 }, { id: 'LD', x: 0.8, y: 0.85 },
      { id: 'VOL', x: 0.65, y: 0.25 }, { id: 'MC', x: 0.65, y: 0.5 }, { id: 'MC', x: 0.65, y: 0.75 }, { id: 'MEI', x: 0.52, y: 0.53 },
      { id: 'ATA', x: 0.35, y: 0.35 }, { id: 'ATA', x: 0.35, y: 0.65 }
    ]
  },
  '433': {
    red: [
      { id: 'GK', x: 0.05, y: 0.5 },
      { id: 'LE', x: 0.2, y: 0.15 }, { id: 'ZAG', x: 0.2, y: 0.35 }, { id: 'ZAG', x: 0.2, y: 0.65 }, { id: 'LD', x: 0.2, y: 0.85 },
      { id: 'VOL', x: 0.32, y: 0.5 }, { id: 'MC', x: 0.42, y: 0.3 }, { id: 'MC', x: 0.42, y: 0.7 },
      { id: 'PE', x: 0.58, y: 0.2 }, { id: 'ATA', x: 0.65, y: 0.5 }, { id: 'PD', x: 0.58, y: 0.8 }
    ],
    blue: [
      { id: 'GK', x: 0.95, y: 0.5 },
      { id: 'LE', x: 0.82, y: 0.15 }, { id: 'ZAG', x: 0.82, y: 0.35 }, { id: 'ZAG', x: 0.82, y: 0.65 }, { id: 'LD', x: 0.82, y: 0.85 },
      { id: 'VOL', x: 0.68, y: 0.5 }, { id: 'MC', x: 0.58, y: 0.3 }, { id: 'MC', x: 0.58, y: 0.7 },
      { id: 'PE', x: 0.42, y: 0.2 }, { id: 'ATA', x: 0.35, y: 0.5 }, { id: 'PD', x: 0.42, y: 0.8 }
    ]
  },
  '352': {
    red: [
      { id: 'GK', x: 0.05, y: 0.5 },
      { id: 'ZAG', x: 0.18, y: 0.25 }, { id: 'ZAG', x: 0.18, y: 0.5 }, { id: 'ZAG', x: 0.18, y: 0.75 },
      { id: 'LE', x: 0.32, y: 0.15 }, { id: 'LD', x: 0.32, y: 0.85 },
      { id: 'VOL', x: 0.38, y: 0.5 }, { id: 'MC', x: 0.45, y: 0.3 }, { id: 'MC', x: 0.45, y: 0.7 },
      { id: 'ATA', x: 0.65, y: 0.35 }, { id: 'ATA', x: 0.65, y: 0.65 }
    ],
    blue: [
      { id: 'GK', x: 0.95, y: 0.5 },
      { id: 'ZAG', x: 0.82, y: 0.25 }, { id: 'ZAG', x: 0.82, y: 0.5 }, { id: 'ZAG', x: 0.82, y: 0.75 },
      { id: 'LE', x: 0.68, y: 0.15 }, { id: 'LD', x: 0.68, y: 0.85 },
      { id: 'VOL', x: 0.62, y: 0.5 }, { id: 'MC', x: 0.55, y: 0.3 }, { id: 'MC', x: 0.55, y: 0.7 },
      { id: 'ATA', x: 0.35, y: 0.35 }, { id: 'ATA', x: 0.35, y: 0.65 }
    ]
  },
  '343': {
    red: [
      { id: 'GK', x: 0.05, y: 0.5 },
      { id: 'ZAG', x: 0.18, y: 0.25 }, { id: 'ZAG', x: 0.18, y: 0.5 }, { id: 'ZAG', x: 0.18, y: 0.75 },
      { id: 'LE', x: 0.32, y: 0.15 }, { id: 'LD', x: 0.32, y: 0.85 },
      { id: 'MC', x: 0.45, y: 0.3 }, { id: 'MC', x: 0.45, y: 0.7 }, { id: 'MEI', x: 0.48, y: 0.5 },
      { id: 'ATA', x: 0.65, y: 0.35 }, { id: 'ATA', x: 0.65, y: 0.65 }
    ],
    blue: [
      { id: 'GK', x: 0.95, y: 0.5 },
      { id: 'ZAG', x: 0.82, y: 0.25 }, { id: 'ZAG', x: 0.82, y: 0.5 }, { id: 'ZAG', x: 0.82, y: 0.75 },
      { id: 'LE', x: 0.68, y: 0.15 }, { id: 'LD', x: 0.68, y: 0.85 },
      { id: 'MC', x: 0.55, y: 0.3 }, { id: 'MC', x: 0.55, y: 0.7 }, { id: 'MEI', x: 0.52, y: 0.5 },
      { id: 'ATA', x: 0.35, y: 0.35 }, { id: 'ATA', x: 0.35, y: 0.65 }
    ]
  }
};

const gameConfigs = {
  '3x3': {
    futsal: {
      backgroundImage: 'https://i.imgur.com/UiOK7Gr.png',
      players: [
        { uid: 1, id: 'GK', team: 'red', x: 0.1, y: 0.5, size: 29 },
        { uid: 2, id: 'VL', team: 'red', x: 0.25, y: 0.25, size: 29 },
        { uid: 3, id: 'PV', team: 'red', x: 0.25, y: 0.75, size: 29 },
        { uid: 4, id: 'GK', team: 'blue', x: 0.9, y: 0.5, size: 29 },
        { uid: 5, id: 'VL', team: 'blue', x: 0.75, y: 0.25, size: 29 },
        { uid: 6, id: 'PV', team: 'blue', x: 0.75, y: 0.75, size: 29 },
        { uid: 10, id: '', team: 'ball', x: 0.5, y: 0.5, size: 12 }
      ]
    },
    bigeasy: {
      backgroundImage: 'https://i.imgur.com/rMetuYd.png',
      players: [
        { uid: 1, id: 'GK', team: 'red', x: 0.1, y: 0.5, size: 29 },
        { uid: 2, id: 'VL', team: 'red', x: 0.25, y: 0.25, size: 29 },
        { uid: 3, id: 'PV', team: 'red', x: 0.25, y: 0.75, size: 29 },
        { uid: 4, id: 'GK', team: 'blue', x: 0.9, y: 0.5, size: 29 },
        { uid: 5, id: 'VL', team: 'blue', x: 0.75, y: 0.25, size: 29 },
        { uid: 6, id: 'PV', team: 'blue', x: 0.75, y: 0.75, size: 29 },
        { uid: 10, id: '', team: 'ball', x: 0.5, y: 0.5, size: 12 }
      ]
    }
  },
  '4x4': {
    futsal: {
      backgroundImage: 'https://i.imgur.com/dZgIa0e.png',
      players: [
        { uid: 1, id: 'GK', team: 'red', x: 0.1, y: 0.5, size: 29 },
        { uid: 2, id: 'VL', team: 'red', x: 0.3, y: 0.3, size: 29 },
        { uid: 3, id: 'MC', team: 'red', x: 0.3, y: 0.7, size: 29 },
        { uid: 4, id: 'PV', team: 'red', x: 0.45, y: 0.5, size: 29 },
        { uid: 5, id: 'GK', team: 'blue', x: 0.9, y: 0.5, size: 29 },
        { uid: 6, id: 'VL', team: 'blue', x: 0.7, y: 0.3, size: 29 },
        { uid: 7, id: 'MC', team: 'blue', x: 0.7, y: 0.7, size: 29 },
        { uid: 8, id: 'PV', team: 'blue', x: 0.55, y: 0.5, size: 29 },
        { uid: 10, id: '', team: 'ball', x: 0.5, y: 0.5, size: 12 }
      ]
    },
    bigeasy: {
      backgroundImage: 'https://i.imgur.com/rMetuYd.png',
      players: [
        { uid: 1, id: 'GK', team: 'red', x: 0.1, y: 0.5, size: 29 },
        { uid: 2, id: 'VL', team: 'red', x: 0.3, y: 0.3, size: 29 },
        { uid: 3, id: 'MC', team: 'red', x: 0.3, y: 0.7, size: 29 },
        { uid: 4, id: 'PV', team: 'red', x: 0.45, y: 0.5, size: 29 },
        { uid: 5, id: 'GK', team: 'blue', x: 0.9, y: 0.5, size: 29 },
        { uid: 6, id: 'VL', team: 'blue', x: 0.7, y: 0.3, size: 29 },
        { uid: 7, id: 'MC', team: 'blue', x: 0.7, y: 0.7, size: 29 },
        { uid: 8, id: 'PV', team: 'blue', x: 0.55, y: 0.5, size: 29 },
        { uid: 10, id: '', team: 'ball', x: 0.5, y: 0.5, size: 12 }
      ]
    }
  },
  '7x7': {
    futsal: {
      backgroundImage: 'https://i.imgur.com/n56z593.png',
      players: [
        { uid: 1, id: 'GK', team: 'red', x: 0.05, y: 0.5, size: 25 },
        { uid: 2, id: 'LD', team: 'red', x: 0.2, y: 0.2, size: 25 },
        { uid: 3, id: 'PD', team: 'red', x: 0.35, y: 0.2, size: 25 },
        { uid: 4, id: 'MC', team: 'red', x: 0.15, y: 0.6, size: 25 },
        { uid: 5, id: 'LE', team: 'red', x: 0.2, y: 0.8, size: 25 },
        { uid: 6, id: 'PV', team: 'red', x: 0.35, y: 0.5, size: 25 },
        { uid: 7, id: 'PE', team: 'red', x: 0.35, y: 0.8, size: 25 },

        { uid: 8, id: 'GK', team: 'blue', x: 0.95, y: 0.5, size: 25 },
        { uid: 9, id: 'LD', team: 'blue', x: 0.8, y: 0.2, size: 25 },
        { uid: 10, id: 'PD', team: 'blue', x: 0.65, y: 0.2, size: 25 },
        { uid: 11, id: 'MC', team: 'blue', x: 0.85, y: 0.6, size: 25 },
        { uid: 12, id: 'LE', team: 'blue', x: 0.8, y: 0.8, size: 25 },
        { uid: 13, id: 'PV', team: 'blue', x: 0.65, y: 0.5, size: 25 },
        { uid: 14, id: 'PE', team: 'blue', x: 0.65, y: 0.8, size: 25 },

        { uid: 15, id: '', team: 'ball', x: 0.5, y: 0.5, size: 10 }
      ]
    }
  },
  '11x11': {
    futsal: {
      backgroundImage: 'https://i.imgur.com/TMJUugB.png',
      players: [
        // Time Vermelho (Formação 4-4-2)
        { uid: 1, id: 'GK', team: 'red', x: 0.05, y: 0.5, size: 22 },

        // Defesa
        { uid: 2, id: 'LE', team: 'red', x: 0.2, y: 0.15, size: 22 },
        { uid: 3, id: 'ZAG', team: 'red', x: 0.2, y: 0.35, size: 22 },
        { uid: 4, id: 'ZAG', team: 'red', x: 0.2, y: 0.65, size: 22 },
        { uid: 5, id: 'LD', team: 'red', x: 0.2, y: 0.85, size: 22 },

        // Meio-campo
        { uid: 6, id: 'VOL', team: 'red', x: 0.35, y: 0.25, size: 22 },
        { uid: 7, id: 'MC', team: 'red', x: 0.35, y: 0.5, size: 22 },
        { uid: 8, id: 'MC', team: 'red', x: 0.35, y: 0.75, size: 22 },
        { uid: 9, id: 'MEI', team: 'red', x: 0.48, y: 0.47, size: 22 },

        // Ataque
        { uid: 10, id: 'ATA', team: 'red', x: 0.65, y: 0.35, size: 22 },
        { uid: 11, id: 'ATA', team: 'red', x: 0.65, y: 0.65, size: 22 },

        // Time Azul (Formação 4-4-2)
        { uid: 12, id: 'GK', team: 'blue', x: 0.95, y: 0.5, size: 22 },

        // Defesa
        { uid: 13, id: 'LE', team: 'blue', x: 0.8, y: 0.15, size: 22 },
        { uid: 14, id: 'ZAG', team: 'blue', x: 0.8, y: 0.35, size: 22 },
        { uid: 15, id: 'ZAG', team: 'blue', x: 0.8, y: 0.65, size: 22 },
        { uid: 16, id: 'LD', team: 'blue', x: 0.8, y: 0.85, size: 22 },

        // Meio-campo
        { uid: 17, id: 'VOL', team: 'blue', x: 0.65, y: 0.25, size: 22 },
        { uid: 18, id: 'MC', team: 'blue', x: 0.65, y: 0.5, size: 22 },
        { uid: 19, id: 'MC', team: 'blue', x: 0.65, y: 0.75, size: 22 },
        { uid: 20, id: 'MEI', team: 'blue', x: 0.52, y: 0.53, size: 22 },

        // Ataque
        { uid: 21, id: 'ATA', team: 'blue', x: 0.35, y: 0.35, size: 22 },
        { uid: 22, id: 'ATA', team: 'blue', x: 0.35, y: 0.65, size: 22 },

        // Bola
        { uid: 23, id: '', team: 'ball', x: 0.5, y: 0.5, size: 10 }
      ]
    },
    realsoccer: {
      backgroundImage: 'https://i.imgur.com/VJ0hQX5.png',
      players: [
        // Time Vermelho (Formação 4-3-3)
        { uid: 1, id: 'GK', team: 'red', x: 0.05, y: 0.5, size: 22 },

        // Defesa
        { uid: 2, id: 'LE', team: 'red', x: 0.18, y: 0.15, size: 22 },
        { uid: 3, id: 'ZAG', team: 'red', x: 0.18, y: 0.35, size: 22 },
        { uid: 4, id: 'ZAG', team: 'red', x: 0.18, y: 0.65, size: 22 },
        { uid: 5, id: 'LD', team: 'red', x: 0.18, y: 0.85, size: 22 },

        // Meio-campo
        { uid: 6, id: 'VOL', team: 'red', x: 0.32, y: 0.5, size: 22 },
        { uid: 7, id: 'MC', team: 'red', x: 0.42, y: 0.3, size: 22 },
        { uid: 8, id: 'MC', team: 'red', x: 0.42, y: 0.7, size: 22 },

        // Ataque
        { uid: 9, id: 'PE', team: 'red', x: 0.58, y: 0.2, size: 22 },
        { uid: 10, id: 'ATA', team: 'red', x: 0.65, y: 0.5, size: 22 },
        { uid: 11, id: 'PD', team: 'red', x: 0.58, y: 0.8, size: 22 },

        // Time Azul (Formação 4-3-3)
        { uid: 12, id: 'GK', team: 'blue', x: 0.95, y: 0.5, size: 22 },

        // Defesa
        { uid: 13, id: 'LE', team: 'blue', x: 0.82, y: 0.15, size: 22 },
        { uid: 14, id: 'ZAG', team: 'blue', x: 0.82, y: 0.35, size: 22 },
        { uid: 15, id: 'ZAG', team: 'blue', x: 0.82, y: 0.65, size: 22 },
        { uid: 16, id: 'LD', team: 'blue', x: 0.82, y: 0.85, size: 22 },

        // Meio-campo
        { uid: 17, id: 'VOL', team: 'blue', x: 0.68, y: 0.5, size: 22 },
        { uid: 18, id: 'MC', team: 'blue', x: 0.58, y: 0.3, size: 22 },
        { uid: 19, id: 'MC', team: 'blue', x: 0.58, y: 0.7, size: 22 },

        // Ataque
        { uid: 20, id: 'PE', team: 'blue', x: 0.42, y: 0.2, size: 22 },
        { uid: 21, id: 'ATA', team: 'blue', x: 0.35, y: 0.5, size: 22 },
        { uid: 22, id: 'PD', team: 'blue', x: 0.42, y: 0.8, size: 22 },

        // Bola
        { uid: 23, id: '', team: 'ball', x: 0.5, y: 0.5, size: 8 }
      ]
    }
  }
};

// Classe simples para compatibilidade (hitwebcounter usado no HTML)
class SimpleTracker {

  constructor() {
    this.updateGlobalCounter();
  }

  async updateGlobalCounter() {
    const counterDisplay = document.getElementById('counterDisplay');
    if (!counterDisplay) return;
    try {
  // POST para incrementar via proxy Netlify (evita CORS)
  const response = await fetch('/.netlify/functions/gSheetsProxy', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.count !== undefined) {
          counterDisplay.textContent = data.count.toLocaleString();
        } else {
          counterDisplay.textContent = 'Erro';
        }
      } else {
        counterDisplay.textContent = 'Erro';
      }
    } catch (err) {
      // Fallback: contador local baseado em sessionStorage
      counterDisplay.textContent = '—';
      console.warn('Contador de visitantes indisponível:', err);
    }
  }

  // Métodos para compatibilidade
  async trackVisit() { }
  async trackDownload() { }
  async trackDraw() { }
  async trackLanguageChange() { }
  async trackDiscordClick() { }
  async trackConfigChange() { }
  updateViewerDisplay() { }
}

// Instância global do tracker
const statsTracker = new SimpleTracker();

// --- INTEGRAÇÃO GOOGLE SHEETS API: POSTS (VÍDEOS/TUTORIAIS) ---
// Usar proxy Netlify para evitar CORS no browser
const GOOGLE_SHEETS_API_URL = '/.netlify/functions/gSheetsProxy';

// Carregar posts públicos (vídeos e tutoriais)
async function loadPublicPosts(tipo, listElementId) {
  try {
    const response = await fetch('/.netlify/functions/postsManager?tipo=' + tipo, { method: 'GET', headers: { 'Accept': 'application/json' } });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error('Erro na resposta: ' + (text || response.statusText));
    }
    const contentType = response.headers.get('content-type') || '';
    let data;
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text().catch(() => '');
      throw new Error('Resposta inválida do servidor: ' + (text || contentType));
    }
    if (!data.success && !Array.isArray(data)) throw new Error('Dados inválidos');
    const posts = Array.isArray(data) ? data : [];
    const filtered = posts.filter(p => p.tipo === tipo);
    const list = document.getElementById(listElementId);
    if (!list) return;
    list.innerHTML = '';
    if (filtered.length === 0) {
      list.innerHTML = '<p style="color: #999;">Nenhum item encontrado</p>';
      return;
    }
    filtered.forEach(post => {
      const div = document.createElement('div');
      div.className = 'post-item';
      div.style.cssText = 'padding: 10px; margin: 10px 0; background: #2c2c2c; border-radius: 8px; border: 1px solid #444;';
      if (tipo === 'video') {
        const titleEl = document.createElement('b');
        titleEl.textContent = post.titulo;
        div.appendChild(titleEl);
        div.appendChild(document.createElement('br'));
        if (/^https?:\/\//i.test(post.url || '')) {
          const linkEl = document.createElement('a');
          linkEl.href = post.url;
          linkEl.target = '_blank';
          linkEl.rel = 'noopener noreferrer';
          linkEl.style.color = '#B917FF';
          linkEl.textContent = 'Assistir';
          div.appendChild(linkEl);
        }
      } else {
        const titleEl = document.createElement('b');
        titleEl.textContent = post.titulo;
        div.appendChild(titleEl);
        div.appendChild(document.createElement('br'));
        const contentEl = document.createElement('div');
        contentEl.style.cssText = 'margin-top: 5px; color: #ddd;';
        contentEl.textContent = post.conteudo;
        div.appendChild(contentEl);
      }
      list.appendChild(div);
    });
  } catch (err) {
    console.error('Erro ao carregar posts:', err);
    const list = document.getElementById(listElementId);
    if (list) list.innerHTML = '<p style="color: #ff4444;">Erro ao carregar</p>';
  }
}

// Adicionar post (admin)
async function addPost(tipo, titulo, conteudo, url) {
  try {
    const secret = (typeof contentManager !== 'undefined' && contentManager.adminPassword) || '';
    const params = new URLSearchParams({
      tipo,
      titulo,
      conteudo,
      url: url || '',
      secret
    });
    const response = await fetch('/.netlify/functions/postsManager?' + params.toString(), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    const contentType = response.headers.get('content-type') || '';
    let data;
    if (contentType.includes('application/json')) data = await response.json();
    else {
      const text = await response.text().catch(() => '');
      throw new Error('Resposta inválida do servidor: ' + (text || contentType));
    }
    if (!response.ok || !data.success) throw new Error(data.error || 'Erro desconhecido');
    
    // Recarregar lista após adicionar
    if (tipo === 'video') loadPublicPosts('video', 'publicVideosList');
    if (tipo === 'tutorial') loadPublicPosts('tutorial', 'publicTutorialsList');
    
    // Mostrar sucesso
    alert('Post adicionado com sucesso!');
  } catch (err) {
    console.error('Erro ao adicionar post:', err);
    alert('Erro ao adicionar post: ' + err.message);
  }
}

// Inicialização das abas de vídeos e tutoriais
document.addEventListener('DOMContentLoaded', () => {
  // Vídeos públicos
  // Tutoriais públicos
});

// Funções para admin (chamadas nos botões)
window.addVideo = function() {
  const titulo = document.getElementById('videoTitle').value;
  const url = document.getElementById('videoUrl').value;
  if (titulo && url) {
    addPost('video', titulo, '', url);
    document.getElementById('videoTitle').value = '';
    document.getElementById('videoUrl').value = '';
  }
};

window.addTutorial = function() {
  const titulo = document.getElementById('tutorialTitle').value;
  const conteudo = document.getElementById('tutorialContent').value;
  if (titulo && conteudo) {
    addPost('tutorial', titulo, conteudo, '');
    document.getElementById('tutorialTitle').value = '';
    document.getElementById('tutorialContent').value = '';
  }
};

const twitchEmbed = document.querySelector('.stream-embed');
if (twitchEmbed) {
  const twitchUrl = new URL('https://player.twitch.tv/');
  twitchUrl.searchParams.set('channel', 'jphmdx');
  twitchUrl.searchParams.append('parent', window.location.hostname);
  twitchUrl.searchParams.append('parent', 'tacticalboardhaxball.netlify.app');
  twitchUrl.searchParams.set('muted', 'false');
  twitchEmbed.src = twitchUrl.toString();
}

const board = document.getElementById("board");
const draw = document.getElementById("drawLayer");
const playersLayer = document.getElementById("players");

// Verificar se os elementos existem
if (!board || !draw || !playersLayer) {
  console.error('Elementos HTML não encontrados!', { board, draw, playersLayer });
}

const ctx = draw?.getContext("2d");
let mode = 'line';
let drawing = false;
let erasing = false;
let last = null;
let startPos = null;
let history = [];
const maxHistory = 10;
let currentLang = 'pt';
try {
  const savedLanguage = new URLSearchParams(window.location.search).get('lang') || localStorage.getItem('haxball-language');
  if (['pt', 'en', 'tr', 'es'].includes(savedLanguage)) currentLang = savedLanguage;
} catch (_) { /* Prefer Portuguese when browser storage is unavailable. */ }
let currentTeamSize = '3x3';
let currentMapType = 'futsal';

// Sistema de shadow para jogadores
let shadows = [];
let dragginWithShadow = false;
let shadowOriginalPos = null;
let shadowsEnabled = true;

// Sistema de duas cores para desenho
let primaryColor = '#B917FF';
let secondaryColor = '#ff0000';
let redShadowColor = '#ff4444';
let blueShadowColor = '#4444ff';

// Usar as configurações
let players = [...gameConfigs[currentTeamSize][currentMapType].players];
let roomSession=null, applyingRemoteRoomState=false, roomLastPlayerPublish=0;
let latestRoomMembers=[], selectedRoomMemberUid=null;
const remoteRoomDrawingLayers=new Map(); let latestRoomDrawings={};

// Objeto com as traduções
const translations = {
  pt: {
    drawOnBtn: "Ativar Desenho",
    drawOffBtn: "Desativar Desenho",
    eraseBtn: "Borracha",
    clearBtn: "Limpar",
    colorLabel: "Cor:",
    downloadBtn: "Baixar PNG",
    freeBtn: "Livre",
    lineBtn: "Linha",
    squareBtn: "Quadrado",
    triangleBtn: "Triângulo",
    circleBtn: "Círculo",
    arrowBtn: "Seta",
    strokeSizeLabel: "Tamanho do Traço:",
    eraserSizeLabel: "Tamanho da Borracha:",
    discordMessage: "ENTRE AGORA MESMO EM NOSSO DISCORD PARA PARTICIPAR DOS EVENTOS.",
    creditsLabel: "Feito por:",
    helpProject: "Ajude o projeto",
    teamSizeLabel: "Tamanho do Time:",
    mapTypeLabel: "Tipo de Mapa:",
    currentModeLabel: "— 3x3 Futsal",
    comingSoon: "Em breve!",
    primaryColorLabel: "Cor Primária:",
    secondaryColorLabel: "Cor Secundária:",
    tipsButton: "💡 Dicas",
    viewerCount: "Visitantes",
    toggleShadowBtn: "Ativar Sombra"
  },
  en: {
    drawOnBtn: "Activate Draw",
    drawOffBtn: "Deactivate Draw",
    eraseBtn: "Eraser",
    clearBtn: "Clear",
    colorLabel: "Color:",
    downloadBtn: "Download PNG",
    freeBtn: "Free",
    lineBtn: "Line",
    squareBtn: "Square",
    triangleBtn: "Triangle",
    circleBtn: "Circle",
    arrowBtn: "Arrow",
    strokeSizeLabel: "Stroke Size:",
    eraserSizeLabel: "Eraser Size:",
    discordMessage: "JOIN OUR DISCORD NOW TO PARTICIPATE IN EVENTS.",
    creditsLabel: "Made by:",
    helpProject: "Help the project",
    teamSizeLabel: "Team Size:",
    mapTypeLabel: "Map Type:",
    currentModeLabel: "— 3x3 Futsal",
    comingSoon: "Coming soon!",
    primaryColorLabel: "Primary Color:",
    secondaryColorLabel: "Secondary Color:",
    tipsButton: "💡 Tips",
    viewerCount: "Visitors",
    toggleShadowBtn: "Toggle Shadow"
  },
  tr: {
    drawOnBtn: "Çizimi Etkinleştir",
    drawOffBtn: "Çizimi Devre Dışı Bırak",
    eraseBtn: "Silgi",
    clearBtn: "Temizle",
    colorLabel: "Renk:",
    downloadBtn: "PNG İndir",
    freeBtn: "Serbest",
    lineBtn: "Çizgi",
    squareBtn: "Kare",
    triangleBtn: "Üçgen",
    circleBtn: "Çember",
    arrowBtn: "Ok",
    strokeSizeLabel: "Çizgi Kalınlığı:",
    eraserSizeLabel: "Silgi Boyutu:",
    discordMessage: "ETKİNLİKLERE KATILMAK İÇİN DISCORD'UMUZA HEMEN KATILIN.",
    creditsLabel: "Yapılan:",
    helpProject: "Projeye yardım et",
    teamSizeLabel: "Takım Boyutu:",
    mapTypeLabel: "Harita Tipi:",
    currentModeLabel: "— 3x3 Futsal",
    comingSoon: "Yakında!",
    primaryColorLabel: "Birincil Renk:",
    secondaryColorLabel: "İkincil Renk:",
    tipsButton: "💡 İpuçları",
    viewerCount: "Ziyaretçiler",
    toggleShadowBtn: "Gölge Aç/Kapat"
  },
  es: {
    drawOnBtn: "Activar Dibujo",
    drawOffBtn: "Desactivar Dibujo",
    eraseBtn: "Goma",
    clearBtn: "Limpiar",
    colorLabel: "Color:",
    downloadBtn: "Descargar PNG",
    freeBtn: "Libre",
    lineBtn: "Línea",
    squareBtn: "Cuadrado",
    triangleBtn: "Triángulo",
    circleBtn: "Círculo",
    arrowBtn: "Flecha",
    strokeSizeLabel: "Grosor del Trazo:",
    eraserSizeLabel: "Tamaño de la Goma:",
    discordMessage: "ÚNETE A NUESTRO DISCORD AHORA PARA PARTICIPAR EN LOS EVENTOS.",
    creditsLabel: "Hecho por:",
    helpProject: "Ayuda al proyecto",
    teamSizeLabel: "Tamaño del Equipo:",
    mapTypeLabel: "Tipo de Mapa:",
    currentModeLabel: "— 3x3 Futsal",
    comingSoon: "¡Próximamente!",
    primaryColorLabel: "Color Primario:",
    secondaryColorLabel: "Color Secundario:",
    tipsButton: "💡 Consejos",
    viewerCount: "Visitantes",
    toggleShadowBtn: "Activar Sombra"
  }
};


const replayTranslations = {
 pt:{boardTab:"Quadro Tático",streamTab:"Stream",replaysTab:"Replays",newOption:"NOVA OPÇÃO",videosTab:"Vídeos",shopTab:"Loja",title:"Sala de Replays",hint:"Crie ou entre em uma sala para conversar, desenhar e assistir a replays HBR2 juntos.",import:"⬆ Importar .hbr2",importTab:"Replays",close:"Fechar replay",restore:"Restaurar posições do frame",speed:"Velocidade",players:"Jogadores",events:"Eventos — clique para ir ao momento",footnote:"Os movimentos vêm dos frames gravados. Pause para analisar e desenhar no campo.",roomTitle:"Sala compartilhada",roomHint:"Crie uma sala e convide outras pessoas pelo link ou código.",namePlaceholder:"Seu nome",codePlaceholder:"Código da sala",create:"CRIAR SALA",join:"ENTRAR",roomStatus:"Crie uma sala ou entre com um código de convite.",permissionNotice:"Somente visualização: o dono da sala precisa liberar sua permissão para desenhar.",invite:"Convite",copy:"Copiar convite",leave:"Sair da sala",participants:"Participantes",chat:"Chat da sala",messagePlaceholder:"Escreva uma mensagem...",send:"Enviar",owner:"Dono",online:"Online",offline:"Offline",canDraw:"Pode desenhar",viewOnly:"Somente visualizar",allowDraw:"Liberar desenho",revokeDraw:"Retirar desenho",creating:"Criando sala...",joining:"Entrando na sala...",createError:"Não foi possível criar a sala: ",joinError:"Não foi possível entrar na sala: ",inviteDetected:"Convite detectado. Informe seu nome e entre na sala.",connected:"Conectado à sala ",left:"Você saiu da sala. O quadro continua disponível localmente.",copied:"Link do convite copiado.",drawBlocked:"O dono da sala ainda não liberou sua permissão para desenhar.",permissionGranted:"Permissão de desenho liberada.",permissionRevoked:"Permissão de desenho retirada.",replayLoaded:"Replay compartilhado carregado na sala.",replayShared:"Replay carregado e compartilhado com a sala.",replayNotShared:"Replay local carregado, mas não foi possível compartilhar: ",videoTitle:"Vídeos JOJO Haxball",videoText:"Os vídeos e conteúdos do JOJO Haxball estão no nosso canal oficial.",videoLink:"ABRIR CANAL NO YOUTUBE"},
 en:{boardTab:"Tactical Board",streamTab:"Stream",replaysTab:"Replays",newOption:"NEW OPTION",videosTab:"Videos",shopTab:"Shop",title:"Replay Room",hint:"Create or join a room to chat, draw and watch HBR2 replays together.",import:"⬆ Import .hbr2",importTab:"Replays",close:"Close replay",restore:"Restore frame positions",speed:"Speed",players:"Players",events:"Events — select one to jump to it",footnote:"Movement comes from recorded frames. Pause to analyse and draw on the pitch.",roomTitle:"Shared room",roomHint:"Create a room and invite others with its link or code.",namePlaceholder:"Your name",codePlaceholder:"Room code",create:"CREATE ROOM",join:"JOIN",roomStatus:"Create a room or join with an invite code.",permissionNotice:"View only: the room owner must grant you drawing permission.",invite:"Invite",copy:"Copy invite",leave:"Leave room",participants:"Participants",chat:"Room chat",messagePlaceholder:"Write a message...",send:"Send",owner:"Owner",online:"Online",offline:"Offline",canDraw:"Can draw",viewOnly:"View only",allowDraw:"Allow drawing",revokeDraw:"Remove drawing access",creating:"Creating room...",joining:"Joining room...",createError:"Could not create the room: ",joinError:"Could not join the room: ",inviteDetected:"Invite detected. Enter your name and join the room.",connected:"Connected to room ",left:"You left the room. The board is still available locally.",copied:"Invite link copied.",drawBlocked:"The room owner has not granted you permission to draw yet.",permissionGranted:"Drawing permission granted.",permissionRevoked:"Drawing permission removed.",replayLoaded:"Shared replay loaded in the room.",replayShared:"Replay loaded and shared with the room.",replayNotShared:"Replay loaded locally, but could not be shared: ",videoTitle:"JOJO Haxball Videos",videoText:"JOJO Haxball videos and content are published on our official channel.",videoLink:"OPEN YOUTUBE CHANNEL"},
 tr:{boardTab:"Taktik Tahtası",streamTab:"Yayın",replaysTab:"Tekrarlar",newOption:"YENİ SEÇENEK",videosTab:"Videolar",shopTab:"Mağaza",title:"Tekrar Odası",hint:"Birlikte sohbet etmek, çizim yapmak ve HBR2 tekrarlarını izlemek için oda oluşturun veya katılın.",import:"⬆ .hbr2 yükle",importTab:"Tekrarlar",close:"Tekrarı kapat",restore:"Kare konumlarını geri yükle",speed:"Hız",players:"Oyuncular",events:"Olaylar — ilgili ana gitmek için seçin",footnote:"Hareketler kaydedilmiş karelerden gelir. Sahada analiz ve çizim yapmak için duraklatın.",roomTitle:"Paylaşımlı oda",roomHint:"Bir oda oluşturun ve bağlantı veya kod ile başkalarını davet edin.",namePlaceholder:"Adınız",codePlaceholder:"Oda kodu",create:"ODA OLUŞTUR",join:"KATIL",roomStatus:"Bir oda oluşturun veya davet koduyla katılın.",permissionNotice:"Salt görüntüleme: çizim izni için oda sahibinin size izin vermesi gerekir.",invite:"Davet",copy:"Daveti kopyala",leave:"Odadan ayrıl",participants:"Katılımcılar",chat:"Oda sohbeti",messagePlaceholder:"Mesaj yazın...",send:"Gönder",owner:"Sahip",online:"Çevrimiçi",offline:"Çevrimdışı",canDraw:"Çizim yapabilir",viewOnly:"Salt görüntüleme",allowDraw:"Çizime izin ver",revokeDraw:"Çizim iznini kaldır",creating:"Oda oluşturuluyor...",joining:"Odaya katılınıyor...",createError:"Oda oluşturulamadı: ",joinError:"Odaya katılınamadı: ",inviteDetected:"Davet bulundu. Adınızı girip odaya katılın.",connected:"Odaya bağlandı: ",left:"Odadan ayrıldınız. Tahta yerel olarak kullanılabilir.",copied:"Davet bağlantısı kopyalandı.",drawBlocked:"Oda sahibi henüz çizim izni vermedi.",permissionGranted:"Çizim izni verildi.",permissionRevoked:"Çizim izni kaldırıldı.",replayLoaded:"Paylaşılan tekrar odaya yüklendi.",replayShared:"Tekrar yüklendi ve odayla paylaşıldı.",replayNotShared:"Tekrar yerel olarak yüklendi ancak paylaşılamadı: ",videoTitle:"JOJO Haxball Videoları",videoText:"JOJO Haxball videoları ve içerikleri resmi kanalımızda yayınlanır.",videoLink:"YOUTUBE KANALINI AÇ"},
 es:{boardTab:"Pizarra táctica",streamTab:"Directo",replaysTab:"Replays",newOption:"NUEVA OPCIÓN",videosTab:"Vídeos",shopTab:"Tienda",title:"Sala de Replays",hint:"Crea o entra en una sala para chatear, dibujar y ver replays HBR2 juntos.",import:"⬆ Importar .hbr2",importTab:"Replays",close:"Cerrar replay",restore:"Restaurar posiciones del frame",speed:"Velocidad",players:"Jugadores",events:"Eventos — selecciona para ir al momento",footnote:"Los movimientos vienen de los frames grabados. Pausa para analizar y dibujar en el campo.",roomTitle:"Sala compartida",roomHint:"Crea una sala e invita a otras personas mediante el enlace o código.",namePlaceholder:"Tu nombre",codePlaceholder:"Código de la sala",create:"CREAR SALA",join:"ENTRAR",roomStatus:"Crea una sala o entra con un código de invitación.",permissionNotice:"Solo lectura: el dueño de la sala debe darte permiso para dibujar.",invite:"Invitación",copy:"Copiar invitación",leave:"Salir de la sala",participants:"Participantes",chat:"Chat de la sala",messagePlaceholder:"Escribe un mensaje...",send:"Enviar",owner:"Dueño",online:"En línea",offline:"Desconectado",canDraw:"Puede dibujar",viewOnly:"Solo lectura",allowDraw:"Permitir dibujar",revokeDraw:"Quitar permiso de dibujo",creating:"Creando sala...",joining:"Entrando en la sala...",createError:"No se pudo crear la sala: ",joinError:"No se pudo entrar en la sala: ",inviteDetected:"Invitación detectada. Escribe tu nombre y entra en la sala.",connected:"Conectado a la sala ",left:"Saliste de la sala. El tablero sigue disponible localmente.",copied:"Enlace de invitación copiado.",drawBlocked:"El dueño de la sala todavía no te ha dado permiso para dibujar.",permissionGranted:"Permiso para dibujar concedido.",permissionRevoked:"Permiso para dibujar retirado.",replayLoaded:"Replay compartido cargado en la sala.",replayShared:"Replay cargado y compartido con la sala.",replayNotShared:"Replay cargado localmente, pero no se pudo compartir: ",videoTitle:"Vídeos de JOJO Haxball",videoText:"Los vídeos y contenidos de JOJO Haxball están en nuestro canal oficial.",videoLink:"ABRIR CANAL DE YOUTUBE"}
};
function replayText(key) {
  return (replayTranslations[currentLang] || replayTranslations.pt)[key] || replayTranslations.pt[key] || key;
}
function translateReplayDock() {
  const texts = replayTranslations[currentLang] || replayTranslations.pt;
  document.querySelectorAll('[data-replay-i18n]').forEach(el => {
    const key = el.getAttribute('data-replay-i18n');
    if (texts[key]) el.textContent = texts[key];
  });
  document.querySelectorAll('[data-replay-placeholder]').forEach(el => {
    const key = el.getAttribute('data-replay-placeholder');
    if (texts[key]) el.setAttribute('placeholder', texts[key]);
  });
  document.querySelectorAll('[data-replay-aria]').forEach(el => {
    const key = el.getAttribute('data-replay-aria');
    if (texts[key]) el.setAttribute('aria-label', texts[key]);
  });
}

function updateCurrentModeLabel() {
  const teamSize = currentTeamSize;
  const mapType = currentMapType.charAt(0).toUpperCase() + currentMapType.slice(1);
  document.getElementById('currentModeLabel').textContent = `— ${teamSize} ${mapType}`;
}

function populateSelects() {
  const teamSizeSelect = document.getElementById('teamSizeSelect');
  const mapTypeSelect = document.getElementById('mapTypeSelect');

  teamSizeSelect.innerHTML = '';
  mapTypeSelect.innerHTML = '';

  Object.keys(gameConfigs).forEach(teamSize => {
    const option = document.createElement('option');
    option.value = teamSize;
    option.textContent = teamSize;
    if (teamSize === currentTeamSize) option.selected = true;
    teamSizeSelect.appendChild(option);
  });

  if (gameConfigs[currentTeamSize]) {
    Object.keys(gameConfigs[currentTeamSize]).forEach(mapType => {
      const option = document.createElement('option');
      option.value = mapType;
      option.textContent = mapType.charAt(0).toUpperCase() + mapType.slice(1);
      if (mapType === currentMapType) option.selected = true;
      mapTypeSelect.appendChild(option);
    });
  }
}

function updateTexts() {
  // Verificar se os elementos existem antes de aplicar textos
  const elements = {
    'drawOnBtn': translations[currentLang].drawOnBtn,
    'drawOffBtn': translations[currentLang].drawOffBtn,
    'eraseBtn': translations[currentLang].eraseBtn,
    'clearBtn': translations[currentLang].clearBtn,
    'downloadBtn': translations[currentLang].downloadBtn,
    'freeBtn': translations[currentLang].freeBtn,
    'lineBtn': translations[currentLang].lineBtn,
    'squareBtn': translations[currentLang].squareBtn,
    'triangleBtn': translations[currentLang].triangleBtn,
    'circleBtn': translations[currentLang].circleBtn,
    'arrowBtn': translations[currentLang].arrowBtn,
    'tipsBtn': translations[currentLang].tipsButton,
    'toggleShadowBtn': shadowsEnabled ?
      (currentLang === 'pt' ? 'Desativar Sombra' :
        currentLang === 'en' ? 'Disable Shadow' :
          currentLang === 'tr' ? 'Gölgeyi Kapat' : 'Desactivar Sombra') :
      translations[currentLang].toggleShadowBtn
  };

  // Aplicar textos aos elementos
  Object.keys(elements).forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = elements[id];
    } else {
      console.warn(`Elemento não encontrado: ${id}`);
    }
  });

  // Labels
  const labels = {
    'strokeSizeLabel': translations[currentLang].strokeSizeLabel,
    'eraserSizeLabel': translations[currentLang].eraserSizeLabel,
    'primaryColorLabel': translations[currentLang].primaryColorLabel,
    'secondaryColorLabel': translations[currentLang].secondaryColorLabel,
    'creditsLabel': translations[currentLang].creditsLabel,
    'helpProjectLabel': translations[currentLang].helpProject,
    'teamSizeLabel': translations[currentLang].teamSizeLabel,
    'mapTypeLabel': translations[currentLang].mapTypeLabel
  };

  Object.keys(labels).forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.textContent = labels[id];
    }
  });

  // Discord message
  const discordLink = document.querySelector('.discord-message a');
  if (discordLink) {
    discordLink.textContent = translations[currentLang].discordMessage;
  }

  document.querySelectorAll('.language-selector img').forEach(img => {
    img.classList.remove('active');
  });
  document.getElementById(`flag-${currentLang}`).classList.add('active');

  // Traduzir também os blocos editoriais e a navegação da página.
  document.body.dataset.language = currentLang;
  document.documentElement.lang = currentLang === 'en' ? 'en' : (currentLang === 'es' ? 'es' : (currentLang === 'tr' ? 'tr' : 'pt-BR'));
  document.querySelectorAll('[data-i18n-pt][data-i18n-en]').forEach(element => {
    element.textContent = element.getAttribute(currentLang === 'en' ? 'data-i18n-en' : 'data-i18n-pt');
  });
  document.title = currentLang === 'en'
    ? 'Haxball Tactical Board | JOJO Haxball'
    : 'Quadro Tático Haxball | JOJO Haxball';
  const yearElement = document.getElementById('siteYear');
  if (yearElement) yearElement.textContent = new Date().getFullYear();

  statsTracker.updateViewerDisplay();
  updateCurrentModeLabel();
  translateReplayDock();
}

// Event listeners para as bandeiras
document.getElementById('flag-pt').addEventListener('click', () => {
  currentLang = 'pt';
  try { localStorage.setItem('haxball-language', 'pt'); } catch (_) {}
  updateTexts();
  statsTracker.trackLanguageChange('pt');
});
document.getElementById('flag-en').addEventListener('click', () => {
  currentLang = 'en';
  try { localStorage.setItem('haxball-language', 'en'); } catch (_) {}
  updateTexts();
  statsTracker.trackLanguageChange('en');
});
document.getElementById('flag-tr').addEventListener('click', () => {
  currentLang = 'tr';
  try { localStorage.setItem('haxball-language', 'tr'); } catch (_) {}
  updateTexts();
  statsTracker.trackLanguageChange('tr');
});
document.getElementById('flag-es').addEventListener('click', () => {
  currentLang = 'es';
  try { localStorage.setItem('haxball-language', 'es'); } catch (_) {}
  updateTexts();
  statsTracker.trackLanguageChange('es');
});

// Event listeners para configurações de jogo
document.getElementById('teamSizeSelect').addEventListener('change', (e) => {
  const newTeamSize = e.target.value;

  if (gameConfigs[newTeamSize]) {
    const availableMaps = Object.keys(gameConfigs[newTeamSize]);
    const newMapType = availableMaps.includes(currentMapType) ? currentMapType : availableMaps[0];

    changeGameConfig(newTeamSize, newMapType);
    statsTracker.trackConfigChange('team_size', newTeamSize);
  } else {
    e.target.value = currentTeamSize;
    alert(translations[currentLang].comingSoon);
  }
});

document.getElementById('mapTypeSelect').addEventListener('change', (e) => {
  const newMapType = e.target.value;

  if (gameConfigs[currentTeamSize] && gameConfigs[currentTeamSize][newMapType]) {
    changeGameConfig(currentTeamSize, newMapType);
    statsTracker.trackConfigChange('map_type', newMapType);
  } else {
    e.target.value = currentMapType;
    alert(translations[currentLang].comingSoon);
  }
});

function roomSetStatus(message,isError=false){const el=document.getElementById('roomStatus');if(!el)return;el.textContent=message;el.classList.toggle('error',Boolean(isError));}
function roomCanDraw(){return !roomSession||Boolean(roomSession.canDraw);}
function requireRoomDrawAccess(){if(roomCanDraw())return true;roomSetStatus(replayText('drawBlocked'),true);return false;}
function updateRoomDrawingAccess(){const readOnly=Boolean(roomSession&&!roomSession.canDraw);document.body.classList.toggle('room-readonly',readOnly);const notice=document.getElementById('roomPermissionNotice');if(notice)notice.hidden=!readOnly;}
function roomSnapshot(){return{teamSize:currentTeamSize,mapType:currentMapType,redFormation:document.getElementById('redFormationSelect')?.value||'442',blueFormation:document.getElementById('blueFormationSelect')?.value||'442',players:window.hbr2BoardReplay?.analysis?[]:players.map(p=>({uid:p.uid,id:p.id,team:p.team,x:p.x,y:p.y,size:p.size})),primaryColor,secondaryColor,redShadowColor,blueShadowColor,shadowsEnabled};}
function roomPublishBoard(){if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis&&roomCanDraw())roomSession.publishBoard(roomSnapshot()).catch(e=>roomSetStatus('Falha ao sincronizar quadro: '+e.message,true));}
function roomPublishSettings(){if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis&&roomCanDraw())roomSession.publishSettings(roomSnapshot()).catch(e=>roomSetStatus('Falha ao sincronizar configurações: '+e.message,true));}
function roomPublishDrawing(){const surface=roomDrawingSurface();if(roomSession&&!applyingRemoteRoomState&&roomCanDraw())roomSession.publishDrawing(surface.draw.toDataURL('image/png'),surface.type).catch(e=>roomSetStatus(e.message,true));}
function applyRemoteRoomState(state,session=roomSession){
 if(!state||!session||window.hbr2BoardReplay?.analysis)return;
 applyingRemoteRoomState=true;let configChanged=false;
 try{
  const cfg=state.config||{};
  if(cfg.updatedBy&&cfg.updatedBy!==session.uid){
   const size=gameConfigs[cfg.teamSize]?cfg.teamSize:currentTeamSize,map=gameConfigs[size]?.[cfg.mapType]?cfg.mapType:currentMapType;
   const red=['442','433','352','343'].includes(cfg.redFormation)?cfg.redFormation:'442',blue=['442','433','352','343'].includes(cfg.blueFormation)?cfg.blueFormation:'442';
   configChanged=size!==currentTeamSize||map!==currentMapType||(size==='11x11'&&(red!==document.getElementById('redFormationSelect').value||blue!==document.getElementById('blueFormationSelect').value));
   if(configChanged){document.getElementById('redFormationSelect').value=red;document.getElementById('blueFormationSelect').value=blue;changeGameConfig(size,map);}
  }
  const s=state.settings||{};
  if(s.updatedBy&&s.updatedBy!==session.uid){
   if(typeof s.primaryColor==='string')primaryColor=s.primaryColor;if(typeof s.secondaryColor==='string')secondaryColor=s.secondaryColor;
   if(typeof s.redShadowColor==='string')redShadowColor=s.redShadowColor;if(typeof s.blueShadowColor==='string')blueShadowColor=s.blueShadowColor;
   if(typeof s.shadowsEnabled==='boolean')shadowsEnabled=s.shadowsEnabled;
   document.getElementById('primaryColorPicker').value=primaryColor;document.getElementById('secondaryColorPicker').value=secondaryColor;
   document.getElementById('redShadowColorPicker').value=redShadowColor;document.getElementById('blueShadowColorPicker').value=blueShadowColor;updateTexts();
  }
  Object.entries(state.players||{}).forEach(([uid,item])=>{
   if(!item||item.updatedBy===session.uid||(drag&&String(drag.p.uid)===String(uid)))return;
   const p=players.find(x=>String(x.uid)===String(uid));if(!p)return;
   p.x=Math.max(0,Math.min(1,Number(item.x)||0));p.y=Math.max(0,Math.min(1,Number(item.y)||0));
   if(item.id!==undefined)p.id=String(item.id);
   if(['red','blue','ball','spectator'].includes(item.team)&&item.team!==p.team){p.team=item.team;p.el.classList.remove('red','blue','ball','spectator');p.el.classList.add(p.team);}
   p.el.textContent=p.id||'';
  });
  placePlayers();
 }finally{applyingRemoteRoomState=false;}
 if(configChanged&&roomSession)roomSession.publishDrawing(draw.toDataURL('image/png')).catch(e=>roomSetStatus(e.message,true));
}
function roomDrawingSurface(){
 const replay=window.hbr2BoardReplay;
 return replay?.analysis&&replay.annotationCanvas
  ?{type:'replay',board:replay.replayBoard,playersLayer:replay.replayPlayersLayer,draw:replay.annotationCanvas,cursor:document.getElementById('replayCursorLayer')}
  :{type:'tactical',board,playersLayer,draw,cursor:document.getElementById('roomCursorLayer')};
}
function renderRoomDrawings(drawings,session=roomSession){
 latestRoomDrawings=drawings||{};const active=new Set();const surface=roomDrawingSurface();
 if(!surface.board||!surface.draw)return;
 Object.entries(latestRoomDrawings).forEach(([uid,record])=>{
  const selected=record?.surfaces?.[surface.type]||(!record?.surfaces&&((record?.surface||'tactical')===surface.type?record:null));
  if(!selected?.dataUrl||uid===session?.uid)return;
  active.add(uid);let layer=remoteRoomDrawingLayers.get(uid);
  if(!layer){layer=document.createElement('canvas');layer.className='room-remote-drawing';layer.dataset.roomMember=uid;remoteRoomDrawingLayers.set(uid,layer);}
  if(layer.parentElement!==surface.board)surface.board.insertBefore(layer,surface.playersLayer||null);
  const stamp=String(selected.updatedAt||'')+'|'+surface.type+'|'+surface.draw.width+'x'+surface.draw.height;
  if(layer.dataset.updatedAt===stamp)return;
  layer.dataset.updatedAt=stamp;layer.width=surface.draw.width;layer.height=surface.draw.height;
  const ctx=layer.getContext('2d');ctx.clearRect(0,0,layer.width,layer.height);
  const img=new Image();img.onload=()=>{if(layer.isConnected)ctx.drawImage(img,0,0,layer.width,layer.height);};img.src=selected.dataUrl;
 });
 for(const [uid,layer] of remoteRoomDrawingLayers)if(!active.has(uid)){layer.remove();remoteRoomDrawingLayers.delete(uid);}
}
function clearRoomDrawingLayers(){
 for(const layer of remoteRoomDrawingLayers.values())layer.remove();
 remoteRoomDrawingLayers.clear();latestRoomDrawings={};
 ['roomCursorLayer','replayCursorLayer'].forEach(id=>{const el=document.getElementById(id);if(el)el.replaceChildren();});
}
function renderRoomMembers(members,session=roomSession){
 const list=document.getElementById('roomParticipants'),panel=document.getElementById('roomMemberPermissionPanel');
 if(!list)return;
 latestRoomMembers=Array.isArray(members)?members:[];
 list.replaceChildren();
 if(!latestRoomMembers.some(m=>m.uid===selectedRoomMemberUid&&!m.isHost))selectedRoomMemberUid=null;
 latestRoomMembers.forEach(m=>{
  const li=document.createElement('li');li.className='room-member-row '+(m.online?'online':'offline')+(m.uid===selectedRoomMemberUid?' selected':'');
  const select=document.createElement('button');select.type='button';select.className='room-member-select';
  const identity=document.createElement('strong');identity.textContent=m.name||'Convidado';
  const details=document.createElement('span');
  const tags=[];if(m.isHost)tags.push(replayText('owner'));tags.push(m.online?replayText('online'):replayText('offline'));tags.push(m.canDraw?replayText('canDraw'):replayText('viewOnly'));
  details.textContent=tags.join(' · ');select.append(identity,details);
  select.addEventListener('click',()=>{selectedRoomMemberUid=m.uid===selectedRoomMemberUid?null:m.uid;renderRoomMembers(latestRoomMembers,session);});
  li.appendChild(select);list.appendChild(li);
 });
 if(panel){
  panel.replaceChildren();
  const selected=latestRoomMembers.find(m=>m.uid===selectedRoomMemberUid&&!m.isHost);
  if(!session?.isHost||!selected){panel.hidden=true;}
  else{
   panel.hidden=false;
   const title=document.createElement('strong');title.textContent='Permissões de '+(selected.name||'participante');
   const status=document.createElement('p');status.textContent=selected.canDraw?'Este participante pode desenhar no quadro compartilhado.':'Este participante está em somente visualização.';
   const action=document.createElement('button');action.type='button';action.textContent=selected.canDraw?'Revogar permissão de desenho':'Permitir que desenhe';
   action.disabled=!selected.online;
   action.addEventListener('click',async()=>{
    action.disabled=true;
    try{
     await session.setDrawPermission(selected.uid,!selected.canDraw);
     selected.canDraw=!selected.canDraw;
     roomSetStatus(selected.canDraw?'Permissão de desenho concedida.':'Permissão de desenho revogada.');
     renderRoomMembers(latestRoomMembers,session);
    }catch(error){roomSetStatus(error.message,true);action.disabled=false;}
   });
   panel.append(title,status,action);
  }
 }
 updateRoomDrawingAccess();
}
function renderRoomCursors(cursors,session=roomSession){
 const layer=roomDrawingSurface().cursor;if(!layer)return;layer.replaceChildren();
 Object.values(cursors||{}).forEach(cursor=>{
  if(!cursor||cursor.uid===session?.uid)return;
  const marker=document.createElement('div');marker.className='room-cursor';
  marker.style.left=(Math.max(0,Math.min(1,Number(cursor.x)||0))*100)+'%';
  marker.style.top=(Math.max(0,Math.min(1,Number(cursor.y)||0))*100)+'%';
  marker.style.setProperty('--cursor-color',cursor.color||'#B917FF');
  const arrow=document.createElement('span');arrow.className='room-cursor-arrow';arrow.textContent='↖';
  const label=document.createElement('span');label.className='room-cursor-label';label.textContent=cursor.name||'Convidado';
  marker.append(arrow,label);layer.appendChild(marker);
 });
}
function renderRoomChat(messages){const list=document.getElementById('roomMessages');list.replaceChildren();(messages||[]).slice(-60).forEach(m=>{const row=document.createElement('div');row.className='room-message';const name=document.createElement('b');name.textContent=(m.name||'Convidado')+':';const body=document.createElement('span');body.textContent=m.text||'';row.append(name,body);list.appendChild(row);});list.scrollTop=list.scrollHeight;}
function roomCallbacks(){return{
  onBoardState:(state,session)=>applyRemoteRoomState(state,session),
  onMembers:(members,session)=>renderRoomMembers(members,session),
  onDrawings:(drawings,session)=>renderRoomDrawings(drawings,session),
  onChat:renderRoomChat,
  onCursors:(cursors,session)=>renderRoomCursors(cursors,session),
  onPermission:(data)=>{const member=latestRoomMembers.find(m=>m.uid===data.uid);if(member){member.canDraw=Boolean(data.canDraw);renderRoomMembers(latestRoomMembers,roomSession);}},
  onAccess:(canDraw)=>{updateRoomDrawingAccess();if(!canDraw){drag=null;drawing=false;roomSetStatus(replayText('drawBlocked'),true);}},
  onReplayFile:(record,session)=>{const replay=window.hbr2BoardReplay,key=[record.uploadedBy,record.uploadedAt,record.size,record.name].join(':');if(!replay||replay.sharedReplayKey===key||(record.uploadedBy===session.uid&&replay.currentFile))return;try{replay.sharedReplayKey=key;replay.loadFile(session.fileFromRecord(record),{fromRoom:true});roomSetStatus(replayText('replayLoaded'));}catch(e){roomSetStatus('Não foi possível abrir o replay: '+e.message,true);}},
  onReplayState:state=>{const replay=window.hbr2BoardReplay;if(!replay)return;replay.pendingRoomReplayState=state;if(replay.analysis||state.closed)replay.applyRemoteReplayState(state);},
  onExpired:()=>roomSetStatus('Esta sala expirou. Crie uma nova sala para continuar.',true),
  onError:error=>roomSetStatus('Conexão com a sala interrompida: '+error.message,true)
};}
async function attachRoomSession(session){roomSession=session;document.getElementById('activeRoomPanel').hidden=false;document.getElementById('roomCodeText').textContent=session.code;const url=new URL(location.href);url.searchParams.set('room',session.code);document.getElementById('roomInviteLink').value=url.toString();document.getElementById('roomCodeInput').value=session.code;document.getElementById('createRoomButton').disabled=true;document.getElementById('joinRoomButton').disabled=true;updateRoomDrawingAccess();if(session.canDraw){const surface=roomDrawingSurface();await session.publishDrawing(surface.draw.toDataURL('image/png'),surface.type);}if(window.hbr2BoardReplay?.analysis&&window.hbr2BoardReplay?.currentFile&&session.canDraw)session.publishReplayFile(window.hbr2BoardReplay.currentFile).catch(e=>roomSetStatus(e.message,true));roomSetStatus(replayText('connected')+session.code);}
async function leaveCollaborativeRoom(){const replay=window.hbr2BoardReplay;if(replay?.roomSyncTimer){clearInterval(replay.roomSyncTimer);replay.roomSyncTimer=null;}if(roomSession)await roomSession.leave();roomSession=null;clearRoomDrawingLayers();document.getElementById('activeRoomPanel').hidden=true;document.getElementById('createRoomButton').disabled=false;document.getElementById('joinRoomButton').disabled=false;const url=new URL(location.href);url.searchParams.delete('room');history.replaceState({},'',url);roomSetStatus(replayText('left'));document.body.classList.remove('room-readonly');}
function setupRoomCollaboration(){
  const name=document.getElementById('roomNameInput');
  try{name.value=localStorage.getItem('hbr-room-name')||'';}catch(_){}
  name.addEventListener('change',()=>{try{localStorage.setItem('hbr-room-name',name.value.trim().slice(0,24));}catch(_){}});
  const inviteCode=getRoomCodeFromUrl();
  if(inviteCode){document.getElementById('roomCodeInput').value=inviteCode;roomSetStatus(replayText('inviteDetected'));requestAnimationFrame(()=>document.querySelector('[data-tab="replays"]')?.click());}
  const buttons=[document.getElementById('createRoomButton'),document.getElementById('joinRoomButton')];
  document.getElementById('createRoomButton').addEventListener('click',async()=>{
    buttons.forEach(b=>b.disabled=true);roomSetStatus(replayText('creating'));
    try{await attachRoomSession(await createRoom(name.value,roomSnapshot(),roomCallbacks()));}
    catch(e){buttons.forEach(b=>b.disabled=false);roomSetStatus(replayText('createError')+e.message,true);}
  });
  document.getElementById('joinRoomButton').addEventListener('click',async()=>{
    buttons.forEach(b=>b.disabled=true);roomSetStatus(replayText('joining'));
    try{await attachRoomSession(await joinRoom(document.getElementById('roomCodeInput').value,name.value,roomCallbacks()));}
    catch(e){buttons.forEach(b=>b.disabled=false);roomSetStatus(replayText('joinError')+e.message,true);}
  });
  document.getElementById('copyRoomInviteButton').addEventListener('click',async()=>{
    const input=document.getElementById('roomInviteLink');
    try{await navigator.clipboard.writeText(input.value);roomSetStatus(replayText('copied'));}
    catch(_){input.focus();input.select();roomSetStatus(replayText('copy'));}
  });
  document.getElementById('leaveRoomButton').addEventListener('click',()=>leaveCollaborativeRoom().catch(e=>roomSetStatus(e.message,true)));
  const send=async()=>{
    const input=document.getElementById('roomMessageInput');
    if(!roomSession||!input.value.trim())return;
    try{await roomSession.sendChat(input.value);input.value='';}
    catch(e){roomSetStatus('Falha no chat: '+e.message,true);}
  };
  document.getElementById('sendRoomMessageButton').addEventListener('click',send);
  document.getElementById('roomMessageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}});
  window.addEventListener('resize',()=>{if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
  let lastCursorAt=0;
  const bindCursorTarget=target=>{
   if(!target)return;
   target.addEventListener('pointermove',event=>{
    if(!roomSession)return;
    const now=Date.now();if(now-lastCursorAt<70)return;
    const rect=target.getBoundingClientRect();if(!rect.width||!rect.height)return;
    lastCursorAt=now;
    roomSession.publishCursor({x:Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(event.clientY-rect.top)/rect.height))}).catch(()=>{});
   });
   target.addEventListener('pointerleave',()=>{if(roomSession)setTimeout(()=>roomSession?.publishCursor(null).catch(()=>{}),60);});
  };
  bindCursorTarget(board);
  bindCursorTarget(document.getElementById('replayBoard'));
}

function changeGameConfig(teamSize, mapType) {
  if(roomSession&&!roomCanDraw()&&!applyingRemoteRoomState){roomSetStatus(replayText('drawBlocked'),true);populateSelects();return;}
  currentTeamSize = teamSize;
  currentMapType = mapType;

  // Exibir seletores de formação apenas para x11
  const formationSelectors = document.getElementById('formationSelectors');
  if (teamSize === '11x11') {
    formationSelectors.style.display = 'flex';
  } else {
    formationSelectors.style.display = 'none';
  }

  playersLayer.innerHTML = '';
  let config = gameConfigs[teamSize][mapType];
  players = [...config.players];

  // Se x11, aplicar formação customizada se selecionada
  if (teamSize === '11x11') {
    const redFormation = document.getElementById('redFormationSelect').value;
    const blueFormation = document.getElementById('blueFormationSelect').value;
    // Atualiza jogadores red
    let redPlayers = x11Formations[redFormation].red.map((p, i) => ({
      uid: i + 1,
      id: p.id,
      team: 'red',
      x: p.x,
      y: p.y,
      size: 22
    }));
    // Atualiza jogadores blue
    let bluePlayers = x11Formations[blueFormation].blue.map((p, i) => ({
      uid: i + 12,
      id: p.id,
      team: 'blue',
      x: p.x,
      y: p.y,
      size: 22
    }));
    // Bola
    let ball = { uid: 23, id: '', team: 'ball', x: 0.5, y: 0.5, size: 10 };
    players = [...redPlayers, ...bluePlayers, ball];
  }

  board.style.backgroundImage = `url('${config.backgroundImage}')`;

  players.forEach(p => {
    const el = document.createElement("div");
    el.className = `player ${p.team}`;
    el.textContent = p.id;
    el.dataset.uid = p.uid;
    el.style.setProperty('--size', `${p.size}px`);
    playersLayer.appendChild(el);
    p.el = el;
  });

  placePlayers();

  ctx.clearRect(0, 0, draw.width, draw.height);
  history = [];
  shadows = [];

  populateSelects();
  updateCurrentModeLabel();
  if(roomSession&&!applyingRemoteRoomState){roomPublishBoard();roomPublishDrawing();}
}

document.querySelector('.discord-message a').addEventListener('click', () => {
  statsTracker.trackDiscordClick();
});

function saveState() {
  if (history.length >= maxHistory) {
    history.shift();
  }
  history.push(draw.toDataURL());
}

function undo() {
  if (history.length > 0) {
    history.pop();
    if (history.length > 0) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, draw.width, draw.height);
        ctx.drawImage(img, 0, 0);
        drawShadows(); // Redesenhar shadows após undo
        roomPublishDrawing();
      };
      img.src = history[history.length - 1];
    } else {
      ctx.clearRect(0, 0, draw.width, draw.height);
      drawShadows(); // Desenhar apenas shadows se não há histórico
      roomPublishDrawing();
    }
  }
}

function resizeCanvas() {
  if (!draw || !board || !ctx) {
    console.error('Canvas ou elementos não encontrados para resize');
    return;
  }

  draw.width = board.clientWidth;
  draw.height = board.clientHeight;

  if (history.length > 0) {
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      drawShadows(); // Redesenhar shadows após redimensionar
    };
    img.src = history[history.length - 1];
  } else {
    drawShadows(); // Desenhar shadows mesmo sem histórico
  }
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Inicializar jogadores
players.forEach(p => {
  const el = document.createElement("div");
  el.className = `player ${p.team}`;
  el.textContent = p.id;
  el.dataset.uid = p.uid;
  // Aplicar tamanho personalizado
  el.style.setProperty('--size', `${p.size}px`);
  playersLayer.appendChild(el);
  p.el = el;
});

function placePlayers() {
  const rect = board.getBoundingClientRect();
  players.forEach(p => {
    const size = p.size || 29; // Usar tamanho do config ou padrão
    p.el.style.left = (p.x * rect.width - size / 2) + "px";
    p.el.style.top = (p.y * rect.height - size / 2) + "px";
  });
}
placePlayers();
window.addEventListener("resize", placePlayers);

// Sistema de drag e shadow
let drag = null;
board.addEventListener("pointerdown", e => {
  if(!requireRoomDrawAccess())return;
  const t = e.target.closest('.player');
  if (!t) return;

  const rect = board.getBoundingClientRect();
  const uniqueId = t.dataset.uid;
  const p = players.find(pp => pp.uid == uniqueId);
  if (!p) return;

  const size = p.size || 29;

  // Se for botão direito, criar shadow E mover o jogador (se shadow estiver ativado)
  if (e.button === 2) {
    e.preventDefault();
    if (shadowsEnabled) {
      dragginWithShadow = true;
      shadowOriginalPos = { x: p.x, y: p.y, player: p };
    }
    drag = { p, offsetX: e.clientX - rect.left - (p.x * rect.width), offsetY: e.clientY - rect.top - (p.y * rect.height) };
    t.setPointerCapture(e.pointerId);
    return;
  }

  // Botão esquerdo - drag normal
  drag = { p, offsetX: e.clientX - rect.left - (p.x * rect.width), offsetY: e.clientY - rect.top - (p.y * rect.height) };
  t.setPointerCapture(e.pointerId);
});

window.addEventListener("pointermove", e => {
  if (!drag) return;
  const rect = board.getBoundingClientRect();
  const size = drag.p.size || 29;

  drag.p.x = (e.clientX - rect.left - drag.offsetX) / rect.width;
  drag.p.y = (e.clientY - rect.top - drag.offsetY) / rect.height;

  const minX = (size / 2) / rect.width;
  const maxX = 1 - (size / 2) / rect.width;
  const minY = (size / 2) / rect.height;
  const maxY = 1 - (size / 2) / rect.height;

  drag.p.x = Math.max(minX, Math.min(drag.p.x, maxX));
  drag.p.y = Math.max(minY, Math.min(drag.p.y, maxY));

  placePlayers();
  if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis&&Date.now()-roomLastPlayerPublish>90){roomLastPlayerPublish=Date.now();roomSession.publishPlayer(drag.p).catch(e=>roomSetStatus(e.message,true));}

  // Se estiver arrastando com shadow, redesenhar o canvas com o shadow temporário
  if (dragginWithShadow && shadowOriginalPos) {
    ctx.clearRect(0, 0, draw.width, draw.height);
    if (history.length > 0) {
      const lastState = new Image();
      lastState.src = history[history.length - 1];
      ctx.drawImage(lastState, 0, 0);
    }

    // Desenhar shadows existentes
    drawShadows();

    // Desenhar shadow temporário na posição original
    const startX = shadowOriginalPos.x * rect.width;
    const startY = shadowOriginalPos.y * rect.height;
    const endX = drag.p.x * rect.width;
    const endY = drag.p.y * rect.height;

    // Linha de movimento
    ctx.strokeStyle = '#ffff00';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shadow do player na posição original
    const shadowSize = drag.p.size || 29;
    ctx.save();
    ctx.globalAlpha = 0.5;

    ctx.beginPath();
    ctx.arc(startX, startY, shadowSize / 2 - 2, 0, Math.PI * 2);
    ctx.fillStyle = drag.p.team === 'red' ? '#e53935' : drag.p.team === 'blue' ? '#1e88e5' : '#B917FF';
    ctx.fill();
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (drag.p.id) {
      ctx.font = `bold ${Math.max(10, shadowSize * 0.4)}px Arial, sans-serif`;
      ctx.fillStyle = 'white';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(drag.p.id, startX, startY);
    }

    ctx.restore();
  }
});

window.addEventListener("pointerup", e => {
  if (dragginWithShadow && shadowOriginalPos) {
    // Criar shadow permanente
    shadows.push({
      startX: shadowOriginalPos.x,
      startY: shadowOriginalPos.y,
      endX: drag.p.x,
      endY: drag.p.y,
      playerId: drag.p.uid,
      playerSize: drag.p.size || 29,
      playerTeam: drag.p.team,
      playerText: drag.p.id
    });

    // Limpar e redesenhar tudo
    ctx.clearRect(0, 0, draw.width, draw.height);
    if (history.length > 0) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0);
        drawShadows();
        saveState();
      };
      img.src = history[history.length - 1];
    } else {
      drawShadows();
      saveState();
    }

    dragginWithShadow = false;
    shadowOriginalPos = null;
  }

  const movedPlayer=drag&&drag.p;
  drag = null;
  if(movedPlayer&&roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis)roomSession.publishPlayer(movedPlayer).catch(e=>roomSetStatus(e.message,true));
});

// Funções de desenho
function getPos(e) {
  if (!draw) return { x: 0, y: 0 };
  const rect = draw.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function drawShadows() {
  if (!ctx || !board) return;

  const rect = board.getBoundingClientRect();

  shadows.forEach(shadow => {
    const startX = shadow.startX * rect.width;
    const startY = shadow.startY * rect.height;
    const endX = shadow.endX * rect.width;
    const endY = shadow.endY * rect.height;

    // Desenhar linha de movimento
    const lineColor = shadow.playerTeam === 'red' ? redShadowColor : shadow.playerTeam === 'blue' ? blueShadowColor : '#ffff00';
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Desenhar shadow do player na posição final
    const shadowSize = shadow.playerSize;
    ctx.save();
    ctx.globalAlpha = 0.5;

    // Círculo do player shadow
    ctx.beginPath();
    ctx.arc(endX, endY, shadowSize / 2 - 2, 0, Math.PI * 2);
    const shadowFillColor = shadow.playerTeam === 'red' ? redShadowColor : shadow.playerTeam === 'blue' ? blueShadowColor : '#B917FF';
    ctx.fillStyle = shadowFillColor;
    ctx.fill();
    ctx.strokeStyle = 'black';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Texto do player shadow
    if (shadow.playerText) {
      ctx.font = `bold ${Math.max(10, shadowSize * 0.4)}px Arial, sans-serif`;
      ctx.fillStyle = 'white';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(shadow.playerText, endX, endY);
    }

    ctx.restore();
  });
}

function drawShape(e) {
  const pos = getPos(e);
  ctx.clearRect(0, 0, draw.width, draw.height);
  if (history.length > 0) {
    const lastState = new Image();
    lastState.src = history[history.length - 1];
    ctx.drawImage(lastState, 0, 0);
  }

  // Usar cor primária ou secundária dependendo do botão do mouse
  const color = e.button === 2 ? secondaryColor : primaryColor;
  ctx.strokeStyle = color;
  ctx.lineWidth = document.getElementById("sizePicker").value;
  ctx.lineCap = "round";
  ctx.beginPath();

  if (mode === 'line') {
    ctx.moveTo(startPos.x, startPos.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  } else if (mode === 'square') {
    const width = pos.x - startPos.x;
    const height = pos.y - startPos.y;
    ctx.strokeRect(startPos.x, startPos.y, width, height);
  } else if (mode === 'triangle') {
    ctx.moveTo(startPos.x, startPos.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.lineTo(startPos.x + (pos.x - startPos.x) / 2, startPos.y);
    ctx.closePath();
    ctx.stroke();
  } else if (mode === 'circle') {
    const dx = pos.x - startPos.x;
    const dy = pos.y - startPos.y;
    const radius = Math.sqrt(dx * dx + dy * dy) / 2;
    ctx.arc(startPos.x + dx / 2, startPos.y + dy / 2, radius, 0, 2 * Math.PI);
    ctx.stroke();
  } else if (mode === 'arrow') {
    const headlen = 15;
    const angle = Math.atan2(pos.y - startPos.y, pos.x - startPos.x);
    ctx.moveTo(startPos.x, startPos.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(pos.x - headlen * Math.cos(angle - Math.PI / 6), pos.y - headlen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(pos.x - headlen * Math.cos(angle + Math.PI / 6), pos.y - headlen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
  }
}

function startDraw(e) {
  if(!requireRoomDrawAccess())return;
  if (erasing) {
    drawing = true;
    last = getPos(e);
    return;
  }
  if (mode === null) return;

  // Salvar estado antes de começar a desenhar (para Ctrl+Z)
  saveState();

  drawing = true;

  if (mode === 'free') {
    last = getPos(e);
    // Usar cor primária ou secundária dependendo do botão do mouse
    const color = e.button === 2 ? secondaryColor : primaryColor;
    ctx.strokeStyle = color;
    ctx.lineWidth = document.getElementById("sizePicker").value;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
  } else {
    startPos = getPos(e);
    last = getPos(e);
  }
}

function moveDraw(e) {
  if (!drawing) return;

  if (erasing) {
    const pos = getPos(e);
    ctx.lineWidth = document.getElementById("eraserSizePicker").value;
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    last = pos;
  } else if (mode === 'free') {
    const pos = getPos(e);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    last = pos;
  } else {
    drawShape(e);
  }
}

function endDraw(e) {
  if (drawing) {
    if (!erasing) {
      if (mode === 'free') {
        // Para desenho livre, não precisa fazer nada especial
      } else {
        drawShape(e); // Desenha a forma final
      }

      // Desenhar shadows por cima
      drawShadows();
      saveState(); // Salva o estado
    }
    drawing = false;
    if(roomSession&&!applyingRemoteRoomState)roomPublishDrawing();
    last = null;
    startPos = null;
    ctx.globalCompositeOperation = "source-over";
  }
}

// Event listeners para desenho
draw.addEventListener("mousedown", startDraw);
draw.addEventListener("mousemove", moveDraw);
window.addEventListener("mouseup", endDraw);
draw.addEventListener("mouseleave", endDraw);

// Prevenir menu de contexto no canvas para permitir botão direito
draw.addEventListener("contextmenu", e => e.preventDefault());

// Event listeners para botão direito
draw.addEventListener("contextmenu", e => e.preventDefault());
board.addEventListener("contextmenu", e => {
  if (e.target.closest('.player')) {
    e.preventDefault();
  }
});

// Ctrl+Z para desfazer e sistema de atalhos
window.addEventListener('keydown', (e) => {
  // Verificar se está na aba do quadro tático
  const tacticalTab = document.getElementById('tactical-tab');
  const isVisible = tacticalTab && tacticalTab.classList.contains('active');

  if (!isVisible) return;

  if (e.ctrlKey && (e.key === 'z' || e.key === 'Z')) {
    e.preventDefault();
    console.log('Ctrl+Z pressed, undoing...', 'History length:', history.length);
    undo();
  }

  // Ctrl+D para toggle modo de desenho (padrão do Photoshop para brush tool)
  if (e.ctrlKey && (e.key === 'd' || e.key === 'D')) {
    e.preventDefault();
    toggleDrawMode();
  }

  // Ctrl+S para toggle modo shadow (similar ao Photoshop para shadow/effects)
  if (e.ctrlKey && (e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    toggleShadowMode();
  }

  // Ctrl+L para limpar tudo (desenhos + shadows)
  if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) {
    e.preventDefault();
    clearEverything();
  }
});

// Função para toggle modo de desenho
function toggleDrawMode() {
  if(!requireRoomDrawAccess())return;
  if (mode !== null && !erasing) {
    // Desenho está ativo, desativar
    mode = null;
    erasing = false;
    draw.style.pointerEvents = "none";
    updateActiveButtons('drawOffBtn');
    console.log('Modo de desenho desativado (Ctrl+D)');
  } else {
    // Desenho não está ativo, ativar e desativar shadow
    shadowsEnabled = false;
    erasing = false;
    mode = 'line';
    draw.style.pointerEvents = "auto";
    updateActiveButtons('drawOnBtn');
    document.getElementById("lineBtn").classList.add('active');
    console.log('Modo de desenho ativado (Ctrl+D)');
    statsTracker.trackDraw();
  }
  updateTexts();
  roomPublishSettings();
}

// Função para toggle modo shadow
function toggleShadowMode() {
  if(!requireRoomDrawAccess())return;
  if (shadowsEnabled) {
    // Shadow está ativo, desativar
    shadowsEnabled = false;
    console.log('Modo shadow desativado (Ctrl+S)');
  } else {
    // Shadow não está ativo, ativar e desativar desenho
    shadowsEnabled = true;
    erasing = false;
    mode = null;
    draw.style.pointerEvents = "none";
    updateActiveButtons('toggleShadowBtn');
    console.log('Modo shadow ativado (Ctrl+S)');
  }
  updateTexts();
  roomPublishSettings();
}

// Função para limpar tudo (desenhos + shadows)
function clearEverything() {
  if(!requireRoomDrawAccess())return;
  // Limpar desenhos
  ctx.clearRect(0, 0, draw.width, draw.height);
  history = [];

  // Limpar shadows
  shadows = [];
  roomPublishDrawing();

  console.log('Tudo limpo: desenhos e shadows (Ctrl+Shift+C)');
}

// Função para mostrar mensagens de conflito entre modos
function showModeConflictMessage(requestedMode) {
  const messages = {
    pt: {
      shadowBlocked: "⚠️ Você está com desenho ativo!\n\nDesative o desenho primeiro ou use Ctrl+S para ativar sombra automaticamente.",
      drawBlocked: "⚠️ Você está com sombra ativa!\n\nDesative a sombra primeiro ou use Ctrl+D para ativar desenho automaticamente."
    },
    en: {
      shadowBlocked: "⚠️ You have drawing active!\n\nDisable drawing first or use Ctrl+S to activate shadow automatically.",
      drawBlocked: "⚠️ You have shadow active!\n\nDisable shadow first or use Ctrl+D to activate drawing automatically."
    },
    tr: {
      shadowBlocked: "⚠️ Çizim aktif!\n\nÖnce çizimi devre dışı bırakın veya gölgeyi otomatik olarak etkinleştirmek için Ctrl+S kullanın.",
      drawBlocked: "⚠️ Gölge aktif!\n\nÖnce gölgeyi devre dışı bırakın veya çizimi otomatik olarak etkinleştirmek için Ctrl+D kullanın."
    },
    es: {
      shadowBlocked: "⚠️ ¡Tienes dibujo activo!\n\nDesactiva el dibujo primero o usa Ctrl+S para activar sombra automáticamente.",
      drawBlocked: "⚠️ ¡Tienes sombra activa!\n\nDesactiva la sombra primero o usa Ctrl+D para activar dibujo automáticamente."
    }
  };

  alert(messages[currentLang][requestedMode]);
}

// Função para gerenciar o estado ativo dos botões
function updateActiveButtons(activeButtonId) {
  document.querySelectorAll('.shape-menu button, #drawOnBtn, #eraseBtn, #drawOffBtn').forEach(btn => {
    btn.classList.remove('active');
  });
  if (activeButtonId) {
    document.getElementById(activeButtonId).classList.add('active');
  }
}

// Event listeners dos botões
// Event listeners para seletores de formação x11
document.getElementById('redFormationSelect').addEventListener('change', () => {
  if (currentTeamSize === '11x11') changeGameConfig(currentTeamSize, currentMapType);
});
document.getElementById('blueFormationSelect').addEventListener('change', () => {
  if (currentTeamSize === '11x11') changeGameConfig(currentTeamSize, currentMapType);
});

// Sistema de Abas
class TabSystem {
  constructor(){this.currentTab='tactical';this.initTabs();}
  initTabs(){
    document.querySelectorAll('.tab').forEach(button=>{
      button.addEventListener('click',()=>{const tabName=button.dataset.tab;if(tabName)this.switchTab(tabName);});
    });
  }
  switchTab(tabName){
    const activeButton=document.querySelector('[data-tab="' + tabName + '"]');
    const activeContent=document.getElementById(tabName + '-tab');
    if(!activeButton||!activeContent)return;
    document.querySelectorAll('.tab').forEach(tab=>tab.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content=>content.classList.remove('active'));
    activeButton.classList.add('active');activeContent.classList.add('active');this.currentTab=tabName;
    if(tabName==='replays')requestAnimationFrame(()=>{window.hbr2BoardReplay?.resizeHandler?.();if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
    if(tabName==='tactical')requestAnimationFrame(()=>{resizeCanvas();placePlayers();if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
  }
}

// Sistema de Reprodutor HBR2

class HBR2BoardReplay {
  constructor() {
    this.worker=null; this.analysis=null; this.frames=[]; this.frameCursor=0; this.playCursor=0;
    this.isPlaying=false; this.animationId=null; this.lastAnimationTime=0; this.speed=1;
    this.snapshot=null; this.replayPlayers=[]; this.playerByReplayId=new Map(); this.events=[]; this.activeEventFilter='all';
    this.scale={halfX:420,halfY:200}; this.stadium=null; this.stadiumCanvas=null; this.viewTransform=null; this.resizeHandler=null; this.positionsEvery=2; this.stadiumTextureImages=new Map();
    this.roomSyncTimer=null;this._applyingRemoteReplay=false;this._loadingSharedReplay=false;
    this._remotePlaybackOwner=null;this.sharedReplayKey=null;this.pendingRoomReplayState=null;this.currentFile=null;
  }
  init() {
    this.fileInput=document.getElementById('hbr2FileInput');
    this.importButton=document.getElementById('replayImportBtn');
    this.closeButton=document.getElementById('replayCloseBtn');
    this.playButton=document.getElementById('replayPlayBtn');
    this.timeline=document.getElementById('replayTimeline');
    this.speedSelect=document.getElementById('replaySpeed');
    this.replayBoard=document.getElementById('replayBoard');
    this.replayPlayersLayer=document.getElementById('replayPlayers');
    this.annotationCanvas=document.getElementById('replayDrawLayer');
    this.annotationContext=this.annotationCanvas?.getContext('2d');
    this.annotationEnabled=false;this.annotationMode='free';this.annotationDrawing=false;this.annotationStart=null;this.annotationLast=null;this.annotationColor='#b917ff';this.annotationSize=3;this.annotationDpr=1;this.annotationHistory=[];
    this.heatmapTeam='red';this.selectedHeatPlayerId=null;
    if(!this.fileInput||!this.importButton) return;
    this.bindAnnotationTools();
    this.replayBoard?.addEventListener('pointerdown',()=>{if(this.isPlaying)this.pause();});
    window.addEventListener('keydown',event=>this.handleReplayHotkeys(event));
    document.querySelectorAll('[data-heatmap-team]').forEach(button=>button.addEventListener('click',()=>{
      this.heatmapTeam=button.dataset.heatmapTeam;
      document.querySelectorAll('[data-heatmap-team]').forEach(item=>item.classList.toggle('active',item===button));
      this.renderHeatmaps();
    }));
    document.querySelectorAll('[data-replay-event-filter]').forEach(button=>button.addEventListener('click',()=>{
      this.activeEventFilter=button.dataset.replayEventFilter||'all';
      document.querySelectorAll('[data-replay-event-filter]').forEach(item=>item.classList.toggle('active',item===button));
      this.renderEventList();
    }));
    this.importButton.addEventListener('click',()=>this.fileInput.click());
    this.fileInput.addEventListener('change',e=>{
      const file=e.target.files&&e.target.files[0];
      if(file) this.loadFile(file);
      this.fileInput.value='';
    });
    this.closeButton.addEventListener('click',()=>this.closeReplay());
    this.playButton.addEventListener('click',()=>this.togglePlayback());
    document.getElementById('replayBackBtn').addEventListener('click',()=>{this.pause();this.setFrame(this.frameCursor-1);});
    document.getElementById('replayForwardBtn').addEventListener('click',()=>{this.pause();this.setFrame(this.frameCursor+1);});
    document.getElementById('replayResetFrameBtn').addEventListener('click',()=>{this.pause();this.setFrame(this.frameCursor);});
    document.getElementById('replaySeekBackBtn').addEventListener('click',()=>this.skipSeconds(-5));
    document.getElementById('replaySeekForwardBtn').addEventListener('click',()=>this.skipSeconds(5));
    this.timeline.addEventListener('input',()=>{this.pause();this.setFrame(Number(this.timeline.value));});
    this.speedSelect.addEventListener('change',()=>{
      this.speed=Number(this.speedSelect.value)||1;
      if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
        this._remotePlaybackOwner=roomSession.uid;
        roomSession.publishReplayState({frameIndex:this.frameCursor,playing:this.isPlaying,speed:this.speed}).catch(error=>roomSetStatus(error.message,true));
      }
    });
    this.resizeReplayAnnotations();
    const dropArea=document.getElementById('hbr2ReplayDock');
    dropArea.addEventListener('dragover',e=>{e.preventDefault();dropArea.classList.add('dragover');});
    dropArea.addEventListener('dragleave',()=>dropArea.classList.remove('dragover'));
    dropArea.addEventListener('drop',e=>{
      e.preventDefault();dropArea.classList.remove('dragover');
      const file=Array.from(e.dataTransfer.files||[]).find(f=>f.name.toLowerCase().endsWith('.hbr2'));
      if(file)this.loadFile(file);else this.setStatus('Arraste um arquivo .hbr2 válido para esta área.',true);
    });
    if(!this.resizeHandler){
      this.resizeHandler=()=>{
        if(!this.analysis)return;
        this.resizeReplayAnnotations();
        this.calculateScale();
        if(this.stadium)this.renderStadium();
        this.resizeReplayMarkers();
        this.applyFrame(this.frameCursor);
      };
      window.addEventListener('resize',this.resizeHandler);
    }
  }
  setStatus(message,isError=false) {
    const el=document.getElementById('replayStatus');if(!el)return;
    el.textContent=message;el.style.color=isError?'#ff8b8b':'#aaa';
  }
  finishProgress(){document.getElementById('replayProgressWrap').hidden=true;}
  async loadFile(file,options={}) {
    this._loadingSharedReplay=Boolean(options.fromRoom);
    if(!file.name.toLowerCase().endsWith('.hbr2')){this._loadingSharedReplay=false;this.setStatus('Escolha um arquivo com extensão .hbr2.',true);return;}
    if(file.size>50*1024*1024){this._loadingSharedReplay=false;this.setStatus('O arquivo ultrapassa o limite de 50 MB.',true);return;}
    if(this.worker)this.worker.terminate();
    this.pause();
    if(this.snapshot)this.restoreBoard();
    this.analysis=null;this.frames=[];this.events=[];this.clearAnnotations(false);
    document.getElementById('replayScorebar').hidden=true;
    document.getElementById('replayControls').hidden=true;
    document.getElementById('replayAnalysis').hidden=true;
    this.closeButton.disabled=true;
    this.setStatus('Lendo arquivo HBR2…');
    document.getElementById('replayProgressWrap').hidden=false;
    document.getElementById('replayProgressBar').style.width='0%';
    document.getElementById('replayProgressText').textContent='0%';
    try {
      const buffer=await file.arrayBuffer();
      if(buffer.byteLength<12)throw new Error('O arquivo é muito pequeno para ser um replay HBR2.');
      const bytes=new Uint8Array(buffer);
      if(bytes[0]!==72||bytes[1]!==66||bytes[2]!==82||bytes[3]!==50)throw new Error('O arquivo não contém o cabeçalho HBR2. Selecione um replay do HaxBall.');
      const version=new DataView(buffer).getUint32(4,false);
      if(![1,2,3].includes(version))throw new Error('Versão HBR2 não suportada: '+version);
      this.worker=new Worker(new URL('./src/replay/replay.worker.js',import.meta.url),{type:'module'});
      this.worker.onmessage=e=>{
        const message=e.data||{};
        if(message.type==='progress'){
          const pct=Math.max(0,Math.min(100,Math.round((message.progress||0)*100)));
          document.getElementById('replayProgressBar').style.width=pct+'%';
          document.getElementById('replayProgressText').textContent=pct+'%';
          this.setStatus('Decodificando os frames reais da gravação… '+pct+'%');return;
        }
        if(message.type==='error'){this._loadingSharedReplay=false;this.finishProgress();this.setStatus(message.message||'Falha ao decodificar o replay.',true);return;}
        if(message.type==='complete'){
          this.finishProgress();
          try{
            this.activateReplay(message.data,file.name,file.size);
            this.currentFile=file;
            if(roomSession&&!options.fromRoom){
              roomSession.publishReplayState({frameIndex:0,playing:false,speed:this.speed,closed:false})
                .then(()=>roomSession.publishReplayFile(file))
                .then(()=>roomSetStatus('Replay carregado e compartilhado com a sala.'))
                .catch(error=>roomSetStatus('Replay local carregado, mas não compartilhado: '+error.message,true));
            }
            const pending=this.pendingRoomReplayState;
            this.pendingRoomReplayState=null;
            this._loadingSharedReplay=false;
            if(pending)this.applyRemoteReplayState(pending);
          }catch(error){this._loadingSharedReplay=false;this.setStatus(error.message||'Não foi possível exibir os dados do replay.',true);}
        }
      };
      this.worker.onerror=e=>{this._loadingSharedReplay=false;this.finishProgress();this.setStatus('Erro no decodificador: '+(e.message||'falha no worker.'),true);};
      this.worker.postMessage({buffer},[buffer]);
    } catch(error){this._loadingSharedReplay=false;this.finishProgress();this.setStatus(error.message||'Não foi possível abrir o arquivo.',true);}
  }
  activateReplay(data,filename,bytes) {
    if(!data||!Array.isArray(data.positions)||!data.positions.length)throw new Error('O arquivo foi reconhecido, mas não contém frames reproduzíveis.');
    this.analysis=data;this.frames=data.positions;this.positionsEvery=data.positionsEvery||2;
    this.stadium=(data.matches||[]).map(m=>m.stadium).find(st=>st&&Array.isArray(st.vertexes)&&Array.isArray(st.segments))||null;
    this.frameCursor=0;this.playCursor=0;this.buildReplayEvents();this.captureBoard();this.resizeReplayAnnotations();this.calculateScale();
    if(this.stadium)this.renderStadium();
    this.createReplayMarkers();
    this.renderEventList();this.renderStats();
    document.getElementById('replayScorebar').hidden=false;
    if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);
    this.timeline.max=String(this.frames.length-1);this.timeline.value='0';
    document.getElementById('replayControls').hidden=false;document.getElementById('replayTimelineRow').hidden=false;document.getElementById('replayAnalysis').hidden=false;
    document.getElementById('replayScorebar').hidden=false;
    document.getElementById('replayCloseBtn').disabled=false;
    document.getElementById('replayFileMeta').textContent=filename+' · '+(bytes/1024).toFixed(1)+' KB · HBR2 v'+data.header.version+' · '+this.formatTime(data.totalFrames/60)+' · '+this.frames.length.toLocaleString()+' frames';
    document.getElementById('replayTotalTime').textContent=this.formatTime(data.totalFrames/60);
    this.setStatus(this.stadium?'Replay carregado com o estádio original e posições reais. Pause para analisar e desenhar.':'Replay carregado com posições reais; este arquivo não forneceu geometria completa do estádio.');
    this.setFrame(0);
  }
  bindAnnotationTools() {
    const toggle=document.getElementById('replayDrawToggle');
    toggle?.addEventListener('click',()=>this.setAnnotationEnabled(!this.annotationEnabled));
    document.querySelectorAll('[data-replay-tool]').forEach(button=>button.addEventListener('click',()=>this.setAnnotationTool(button.dataset.replayTool)));
    document.getElementById('replayEraseBtn')?.addEventListener('click',()=>this.setAnnotationTool('eraser'));
    document.getElementById('replayUndoDrawBtn')?.addEventListener('click',()=>this.undoAnnotations());
    document.getElementById('replayClearDrawBtn')?.addEventListener('click',()=>this.clearAnnotations(true));
    document.getElementById('replayDrawColor')?.addEventListener('input',event=>{this.annotationColor=event.target.value;});
    document.getElementById('replayDrawSize')?.addEventListener('input',event=>{this.annotationSize=Number(event.target.value)||3;});
    if(this.annotationCanvas){
      this.annotationCanvas.style.pointerEvents='none';
      this.annotationCanvas.addEventListener('pointerdown',event=>this.startAnnotation(event));
      this.annotationCanvas.addEventListener('pointermove',event=>this.moveAnnotation(event));
      this.annotationCanvas.addEventListener('pointerup',event=>this.endAnnotation(event));
      this.annotationCanvas.addEventListener('pointercancel',event=>this.endAnnotation(event));
      this.annotationCanvas.addEventListener('contextmenu',event=>event.preventDefault());
    }
  }
  setAnnotationEnabled(enabled) {
    this.annotationEnabled=Boolean(enabled);
    if(this.annotationCanvas){this.annotationCanvas.style.pointerEvents=this.annotationEnabled?'auto':'none';this.annotationCanvas.style.cursor=this.annotationEnabled?'crosshair':'default';}
    const button=document.getElementById('replayDrawToggle');
    if(button){button.textContent=this.annotationEnabled?'✎ Desativar desenho':'✎ Ativar desenho';button.classList.toggle('active',this.annotationEnabled);}
    if(!this.annotationEnabled)this.annotationDrawing=false;
  }
  setAnnotationTool(mode) {
    this.annotationMode=mode;
    document.querySelectorAll('[data-replay-tool]').forEach(button=>button.classList.toggle('active',button.dataset.replayTool===mode));
    document.getElementById('replayEraseBtn')?.classList.toggle('active',mode==='eraser');
    this.setAnnotationEnabled(true);
  }
  resizeReplayAnnotations() {
    if(!this.annotationCanvas||!this.replayBoard)return;
    const rect=this.replayBoard.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const dpr=Math.min(2,window.devicePixelRatio||1),width=Math.round(rect.width*dpr),height=Math.round(rect.height*dpr);
    if(this.annotationCanvas.width===width&&this.annotationCanvas.height===height)return;
    const old=this.annotationCanvas.width&&this.annotationCanvas.height?this.annotationCanvas.toDataURL('image/png'):null;
    this.annotationCanvas.width=width;this.annotationCanvas.height=height;this.annotationDpr=dpr;
    this.annotationContext=this.annotationCanvas.getContext('2d');this.annotationContext.setTransform(dpr,0,0,dpr,0,0);
    if(old){const image=new Image();image.onload=()=>{if(this.annotationCanvas?.isConnected)this.annotationContext.drawImage(image,0,0,rect.width,rect.height);};image.src=old;}
  }
  annotationPoint(event) {
    const rect=this.annotationCanvas.getBoundingClientRect();return{x:event.clientX-rect.left,y:event.clientY-rect.top};
  }
  pushAnnotationHistory() {
    if(!this.annotationCanvas?.width||!this.annotationCanvas?.height)return;
    this.annotationHistory.push(this.annotationCanvas.toDataURL('image/png'));
    if(this.annotationHistory.length>15)this.annotationHistory.shift();
  }
  undoAnnotations() {
    if(!this.annotationHistory.length||!this.annotationCanvas||!this.annotationContext)return;
    const previous=this.annotationHistory.pop();
    const image=new Image();
    image.onload=()=>{
      const ctx=this.annotationContext;ctx.save();ctx.setTransform(1,0,0,1,0,0);
      ctx.clearRect(0,0,this.annotationCanvas.width,this.annotationCanvas.height);
      ctx.drawImage(image,0,0,this.annotationCanvas.width,this.annotationCanvas.height);
      ctx.restore();if(this.annotationDpr)ctx.setTransform(this.annotationDpr,0,0,this.annotationDpr,0,0);
      if(roomSession)roomPublishDrawing();
    };
    image.src=previous;
  }
  startAnnotation(event) {
    if(!this.annotationEnabled||!this.analysis)return;
    if(!requireRoomDrawAccess())return;
    event.preventDefault();this.pushAnnotationHistory();const point=this.annotationPoint(event);
    this.annotationDrawing=true;this.annotationStart=point;this.annotationLast=point;
    try{this.annotationCanvas.setPointerCapture(event.pointerId);}catch(_){}
    const ctx=this.annotationContext;ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=this.annotationColor;ctx.fillStyle=this.annotationColor;ctx.lineWidth=this.annotationSize;
    if(this.annotationMode==='free'||this.annotationMode==='eraser'){
      ctx.globalCompositeOperation=this.annotationMode==='eraser'?'destination-out':'source-over';
      if(this.annotationMode==='eraser')ctx.lineWidth=this.annotationSize*5;
      ctx.beginPath();ctx.moveTo(point.x,point.y);
    }
    ctx.restore();
  }
  moveAnnotation(event) {
    if(!this.annotationDrawing||!['free','eraser'].includes(this.annotationMode))return;
    const point=this.annotationPoint(event),ctx=this.annotationContext;
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    ctx.globalCompositeOperation=this.annotationMode==='eraser'?'destination-out':'source-over';
    ctx.strokeStyle=this.annotationColor;ctx.lineWidth=this.annotationMode==='eraser'?this.annotationSize*5:this.annotationSize;
    ctx.beginPath();ctx.moveTo(this.annotationLast.x,this.annotationLast.y);ctx.lineTo(point.x,point.y);ctx.stroke();ctx.restore();
    this.annotationLast=point;
  }
  endAnnotation(event) {
    if(!this.annotationDrawing)return;
    const point=event?this.annotationPoint(event):this.annotationLast,start=this.annotationStart,ctx=this.annotationContext;
    if(start&&point&&!['free','eraser'].includes(this.annotationMode)){
      ctx.save();ctx.globalCompositeOperation='source-over';ctx.strokeStyle=this.annotationColor;ctx.fillStyle=this.annotationColor;
      ctx.lineWidth=this.annotationSize;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
      if(this.annotationMode==='line'||this.annotationMode==='arrow'){
        ctx.moveTo(start.x,start.y);ctx.lineTo(point.x,point.y);ctx.stroke();
        if(this.annotationMode==='arrow'){
          const angle=Math.atan2(point.y-start.y,point.x-start.x),head=14;
          ctx.beginPath();ctx.moveTo(point.x,point.y);
          ctx.lineTo(point.x-head*Math.cos(angle-Math.PI/6),point.y-head*Math.sin(angle-Math.PI/6));
          ctx.lineTo(point.x-head*Math.cos(angle+Math.PI/6),point.y-head*Math.sin(angle+Math.PI/6));
          ctx.closePath();ctx.fill();
        }
      }else if(this.annotationMode==='square'){ctx.strokeRect(start.x,start.y,point.x-start.x,point.y-start.y);}
      else if(this.annotationMode==='triangle'){ctx.moveTo(start.x,start.y);ctx.lineTo(point.x,point.y);ctx.lineTo((start.x+point.x)/2,start.y);ctx.closePath();ctx.stroke();}
      else if(this.annotationMode==='circle'){const dx=point.x-start.x,dy=point.y-start.y;ctx.ellipse((start.x+point.x)/2,(start.y+point.y)/2,Math.abs(dx)/2,Math.abs(dy)/2,0,0,Math.PI*2);ctx.stroke();}
      ctx.restore();
    }
    this.annotationDrawing=false;this.annotationStart=null;this.annotationLast=null;
    if(roomSession)roomPublishDrawing();
  }
  clearAnnotations(publish=true) {
    if(publish)this.pushAnnotationHistory();
    else this.annotationHistory=[];
    if(this.annotationCanvas&&this.annotationContext){
      this.annotationContext.save();this.annotationContext.setTransform(1,0,0,1,0,0);
      this.annotationContext.clearRect(0,0,this.annotationCanvas.width,this.annotationCanvas.height);
      this.annotationContext.restore();
      if(this.annotationDpr)this.annotationContext.setTransform(this.annotationDpr,0,0,this.annotationDpr,0,0);
    }
    if(publish&&roomSession)roomPublishDrawing();
  }
  placeReplayPlayers() {
    if(!this.replayBoard)return;
    const rect=this.replayBoard.getBoundingClientRect();if(!rect.width||!rect.height)return;
    [...this.replayPlayers,...(this.ballPlayer?[this.ballPlayer]:[])].forEach(player=>{
      if(!player.el)return;
      player.el.style.left=(player.x*rect.width-player.size/2)+'px';
      player.el.style.top=(player.y*rect.height-player.size/2)+'px';
    });
  }
  skipSeconds(seconds) {
    if(!this.frames.length)return;
    const frame=this.frames[this.frameCursor],targetTick=(Number(frame?.tick)||0)+(Number(seconds)||0)*60;
    this.pause();this.setFrame(this.findFrameByTick(Math.max(0,targetTick)));
  }
  handleReplayHotkeys(event) {
    if(!this.analysis||!document.getElementById('replays-tab')?.classList.contains('active'))return;
    const target=event.target;
    if(target&&(/INPUT|TEXTAREA|SELECT/.test(target.tagName)||target.isContentEditable))return;
    if(event.ctrlKey&&!event.altKey&&!event.metaKey){
      const key=event.key.toLowerCase();
      if(key==='z'){event.preventDefault();this.undoAnnotations();return;}
      if(key==='d'){event.preventDefault();this.setAnnotationEnabled(!this.annotationEnabled);return;}
      if(key==='l'){event.preventDefault();this.clearAnnotations(true);return;}
      return;
    }
    if(event.altKey||event.metaKey)return;
    if(event.code==='Space'){event.preventDefault();this.togglePlayback();return;}
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
      event.preventDefault();this.skipSeconds((event.key==='ArrowLeft'?-1:1)*(event.shiftKey?15:5));return;
    }
    if(event.key==='Home'){event.preventDefault();this.pause();this.setFrame(0);return;}
    if(event.key==='End'){event.preventDefault();this.pause();this.setFrame(this.frames.length-1);return;}
    if(event.key==='['||event.key===']'){
      event.preventDefault();const values=Array.from(this.speedSelect.options).map(option=>Number(option.value));
      const index=Math.max(0,values.indexOf(this.speed));
      this.speed=values[Math.max(0,Math.min(values.length-1,index+(event.key===']'?1:-1)))]||1;
      this.speedSelect.value=String(this.speed);this.speedSelect.dispatchEvent(new Event('change'));
    }
  }
  updateScoreboard(frame) {
    const bar=document.getElementById('replayScorebar');if(!bar||!frame)return;
    const tick=Number(frame.tick)||0,matchIndex=Math.max(0,Number(frame.matchIndex)||0);
    const match=(this.analysis?.matches||[])[matchIndex]||(this.analysis?.matches||[])[0]||{};
    const scored=(this.analysis?.goalTimes||[]).filter(goal=>Number(goal.match)===matchIndex&&Number(goal.replayTick)<=tick);
    const last=scored[scored.length-1],score=last?.currentScore||match.scoreAtStart||[0,0];
    document.getElementById('replayScoreRed').textContent=String(Number(score[0])||0);
    document.getElementById('replayScoreBlue').textContent=String(Number(score[1])||0);
    const gameTicks=Number(frame.gameTicks);
    document.getElementById('replayClock').textContent=this.formatTime(gameTicks>=0?gameTicks/60:tick/60);
  }
  drawHeatmap(canvas,mode,value) {
    if(!canvas)return;
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#2b402d';ctx.fillRect(0,0,w,h);
    const left=22,top=18,fieldW=w-44,fieldH=h-36;
    ctx.strokeStyle='rgba(244,249,240,.72)';ctx.lineWidth=2;ctx.strokeRect(left,top,fieldW,fieldH);
    ctx.beginPath();ctx.moveTo(w/2,top);ctx.lineTo(w/2,h-top);ctx.stroke();
    ctx.beginPath();ctx.arc(w/2,h/2,Math.min(fieldH*.2,fieldW*.12),0,Math.PI*2);ctx.stroke();
    ctx.strokeRect(left,top+fieldH*.27,fieldW*.16,fieldH*.46);
    ctx.strokeRect(w-left-fieldW*.16,top+fieldH*.27,fieldW*.16,fieldH*.46);

    const binsX=40,binsY=15,density=new Uint32Array(binsX*binsY);
    const stride=Math.max(1,Math.floor(this.frames.length/1800));
    for(let index=0;index<this.frames.length;index+=stride){
      const frame=this.frames[index];
      for(const row of frame.players||[]){
        if(mode==='player'&&String(row[0])!==String(value))continue;
        if(mode==='team'&&String(row[3]||'').toLowerCase()!==String(value))continue;
        const px=(Number(row[1])+this.scale.halfX)/(this.scale.halfX*2);
        const py=(Number(row[2])+this.scale.halfY)/(this.scale.halfY*2);
        if(!Number.isFinite(px)||!Number.isFinite(py)||px<0||px>1||py<0||py>1)continue;
        const bx=Math.min(binsX-1,Math.floor(px*binsX)),by=Math.min(binsY-1,Math.floor(py*binsY));
        density[by*binsX+bx]++;
      }
    }
    let max=0;for(const value of density)if(value>max)max=value;
    const color=mode==='player'?[255,106,72]:(value==='blue'?[75,155,255]:[255,92,82]);
    const cellW=fieldW/binsX,cellH=fieldH/binsY,radius=Math.max(cellW,cellH)*1.65;
    ctx.globalCompositeOperation='source-over';
    for(let by=0;by<binsY;by++)for(let bx=0;bx<binsX;bx++){
      const count=density[by*binsX+bx];if(!count||!max)continue;
      const intensity=Math.pow(count/max,.58);
      const x=left+(bx+.5)*cellW,y=top+(by+.5)*cellH;
      const gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
      gradient.addColorStop(0,'rgba('+color.join(',')+','+(0.20+intensity*.24)+')');
      gradient.addColorStop(1,'rgba('+color.join(',')+',0)');
      ctx.fillStyle=gradient;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
    ctx.globalCompositeOperation='source-over';
    if(!max){ctx.fillStyle='#d4d0d8';ctx.font='13px Arial';ctx.textAlign='center';ctx.fillText('Sem posições registradas',w/2,h/2);}
  }
  renderHeatmaps() {
    this.drawHeatmap(document.getElementById('replayTeamHeatmap'),'team',this.heatmapTeam);
    const selected=this.playerMetrics?.find(player=>String(player.id)===String(this.selectedHeatPlayerId));
    const title=document.getElementById('replayPlayerHeatmapTitle'),caption=document.getElementById('replayPlayerHeatmapCaption');
    if(title)title.textContent='Mapa de calor individual'+(selected?' · '+selected.nick:'');
    if(caption)caption.textContent=selected?'Movimentação registrada de '+selected.nick+'.':'Selecione um jogador com atividade na tabela.';
    this.drawHeatmap(document.getElementById('replayPlayerHeatmap'),'player',this.selectedHeatPlayerId);
  }
  captureBoard() {
    if(this.snapshot)return;
    this.snapshot={backgroundImage:this.replayBoard.style.backgroundImage,backgroundColor:this.replayBoard.style.backgroundColor};
    this.replayBoard.classList.add('replay-active');
  }
  createMarker(p,label,title) {
    const el=document.createElement('div');
    el.className='player replay-marker '+p.team;
    el.title=title||[p.name,p.country,p.team].filter(Boolean).join(' · ')||label;
    el.dataset.uid=String(p.uid);
    if(p.country)el.dataset.country=p.country;
    el.style.background='transparent';
    el.style.border='none';
    const avatar=document.createElement('canvas');
    avatar.className='replay-avatar-canvas';
    avatar.width=96;avatar.height=96;
    avatar.setAttribute('aria-hidden','true');
    el.appendChild(avatar);
    p.avatarCanvas=avatar;
    if(!p.isBall&&p.name){
      const nameTag=document.createElement('span');
      nameTag.className='replay-player-name';
      nameTag.textContent=p.name;
      el.appendChild(nameTag);
    }
    el.style.setProperty('--size',(p.size||28)+'px');
    p.el=el;
    this.replayPlayersLayer.appendChild(el);
    this.drawReplayAvatar(p);
  }
  drawReplayAvatar(player) {
    const canvas=player.avatarCanvas;
    if(!canvas)return;
    const ctx=canvas.getContext('2d');
    const width=canvas.width,height=canvas.height,cx=width/2,cy=height/2;
    ctx.clearRect(0,0,width,height);

    // Original HBRA renderer: canvas.arc(disc.x, disc.y, disc.radius) + N.lc(disc.color) + black stroke.
    if(player.isBall){
      const size=Math.max(1,Number(player.size)||20);
      const lineWidth=Math.max(1,width/size);
      ctx.beginPath();
      ctx.arc(cx,cy,Math.max(0,cx-lineWidth/2),0,Math.PI*2,false);
      ctx.fillStyle=player.color||'rgba(255,255,255,255)';
      ctx.strokeStyle='black';
      ctx.lineWidth=lineWidth;
      if((Number(player.colorValue)|0)!==-1)ctx.fill();
      ctx.stroke();
      return;
    }

    const radius=43;
    ctx.save();
    ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.clip();
    const palette=player.renderedPalette||player.teamColors||{};
    const colors=Array.isArray(palette.colors)&&palette.colors.length
      ?palette.colors.map(value=>this.replayColor(value)).filter(Boolean)
      :[player.team==='red'?'#e53935':player.team==='blue'?'#1e88e5':'#7b8491'];
    const angle=(Number(palette.angle)||0)*Math.PI/128;
    ctx.translate(cx,cy);ctx.rotate(angle);
    const stripeWidth=(radius*2)/colors.length;
    colors.forEach((color,index)=>{
      ctx.fillStyle=color;
      ctx.fillRect(-radius+index*stripeWidth,-radius,stripeWidth+2,radius*2);
    });
    ctx.restore();
    ctx.save();ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.clip();
    const display=player.avatarOverride!=null&&player.avatarOverride!==''?String(player.avatarOverride)
      :(player.avatar!=null&&player.avatar!==''?String(player.avatar)
      :(Number(player.number)>0?String(player.number):''));
    const textColor=this.replayColor(palette.textColor)||'#ffffff';
    if(display){
      const clean=Array.from(display).slice(0,12).join('');
      let fontSize=48;
      ctx.font='900 '+fontSize+'px "Arial Black", Arial, sans-serif';
      while(fontSize>11&&ctx.measureText(clean).width>width-12){fontSize-=2;ctx.font='900 '+fontSize+'px "Arial Black", Arial, sans-serif';}
      ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.lineJoin='round';
      ctx.lineWidth=2.5;ctx.strokeStyle='rgba(0,0,0,.55)';ctx.strokeText(clean,cx,cy+16);
      ctx.fillStyle=textColor;ctx.fillText(clean,cx,cy+16);
    }
    ctx.restore();
    ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);
    ctx.strokeStyle='#080a0d';ctx.lineWidth=3;ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,radius-2,0,Math.PI*2);
    ctx.strokeStyle='rgba(255,255,255,.38)';ctx.lineWidth=1;ctx.stroke();
  }
  haxballDiscColor(value) {
    if(typeof value==='number'&&Number.isFinite(value)){
      const color=value>>>0;
      return 'rgba('+[(color&0xff0000)>>>16,(color&0x00ff00)>>>8,color&0x0000ff].join(',')+',255)';
    }
    return this.replayColor(value)||'rgba(255,255,255,255)';
  }
  replayColor(value) {
    if(value===null||value===undefined||value===''||String(value).toLowerCase()==='transparent')return null;
    if(typeof value==='number')return '#'+(value>>>0).toString(16).padStart(6,'0').slice(-6);
    const raw=String(value).replace(/^#/,'');
    if(!/^[0-9a-f]{3,8}$/i.test(raw))return null;
    return '#'+raw.padStart(6,'0').slice(-6);
  }
  resizeReplayMarkers() {
    if(!this.viewTransform)return;
    const playerRadius=Number(this.stadium&&this.stadium.playerPhysics&&this.stadium.playerPhysics.radius);
    const ballRadius=Number(this.stadium&&this.stadium.ballPhysics&&this.stadium.ballPhysics.radius);
    this.replayPlayers.forEach(player=>{
      const radius=Number.isFinite(player.radiusUnits)&&player.radiusUnits>0?player.radiusUnits:
        (Number.isFinite(playerRadius)&&playerRadius>0?playerRadius:15);
      player.size=Math.max(1,radius*2*this.viewTransform.scale);
      player.el.style.setProperty('--size',player.size+'px');
    });
    if(this.ballPlayer){
      const radius=Number.isFinite(this.ballPlayer.radiusUnits)&&this.ballPlayer.radiusUnits>0?this.ballPlayer.radiusUnits:
        (Number.isFinite(ballRadius)&&ballRadius>0?ballRadius:10);
      this.ballPlayer.size=Math.max(1,radius*2*this.viewTransform.scale);
      this.ballPlayer.el.style.setProperty('--size',this.ballPlayer.size+'px');
    }
  }
  createReplayMarkers() {
    this.replayPlayersLayer.innerHTML='';this.playerByReplayId.clear();
    const entries=this.analysis.playerEntries||[],teamByName=new Map();
    (this.analysis.matches||[]).forEach(match=>{
      (match.redTeam||[]).forEach(name=>{if(!teamByName.has(name))teamByName.set(name,'red');});
      (match.blueTeam||[]).forEach(name=>{if(!teamByName.has(name))teamByName.set(name,'blue');});
    });
    const teamById=new Map((this.analysis.playersAtEnd||[]).map(player=>[
      String(player.id),Number(player.team)===1?'red':(Number(player.team)===2?'blue':'spectator')
    ]));
    const playerRadius=Number(this.stadium&&this.stadium.playerPhysics&&this.stadium.playerPhysics.radius);
    const radiusUnits=Number.isFinite(playerRadius)&&playerRadius>0?playerRadius:15;
    this.replayPlayers=entries.map(entry=>{
      const recordedTeam=String(entry.team||'').toLowerCase();
      const team=recordedTeam==='red'?'red':(recordedTeam==='blue'?'blue':
        teamByName.get(entry.name)||teamById.get(String(entry.id))||'spectator');
      const number=entry.number===null||entry.number===undefined?null:Number(entry.number);
      const colors=entry.teamColors||{};
      return {
        uid:entry.id,replayId:String(entry.id),name:entry.name||('Player '+entry.id),
        country:entry.country||'',number:Number.isFinite(number)?number:null,
        avatar:entry.avatar==null?null:String(entry.avatar),
        avatarOverride:entry.avatarOverride==null?null:String(entry.avatarOverride),
        team,teamId:Number(entry.teamId)||0,
        teamColors:{angle:Number(colors.angle)||0,textColor:Number(colors.textColor)>>>0,
          colors:Array.isArray(colors.colors)?colors.colors.slice():[]},
        renderedPalette:null,radiusUnits,x:.5,y:.5,size:28,isBall:false
      };
    });
    this.replayPlayers.forEach(player=>{
      this.playerByReplayId.set(player.replayId,player);
      this.createMarker(player,player.number==null?'':String(player.number),player.name);
    });
    const ballPhysics=this.stadium&&this.stadium.ballPhysics||{};
    const firstBallFrame=(this.frames||[]).find(frame=>Array.isArray(frame.ball))||{};
    const ballRadius=Number(firstBallFrame.ballRadius||ballPhysics.radius);
    const ballColor=this.haxballDiscColor(firstBallFrame.ballColor!==null&&firstBallFrame.ballColor!==undefined?firstBallFrame.ballColor:ballPhysics.color);
    this.ballPlayer={
      uid:'replay-ball',replayId:'ball',name:'Bola',id:'',team:'ball',x:.5,y:.5,
      radiusUnits:Number.isFinite(ballRadius)&&ballRadius>0?ballRadius:10,
      size:12,isBall:true,color:ballColor,colorValue:firstBallFrame.ballColor
    };
    this.createMarker(this.ballPlayer,'','Bola');
    this.resizeReplayMarkers();this.placeReplayPlayers();this.applyRecordedTeamColors(0);
  }
  ensureReplayStadiumTexture(type) {
    if(this.stadiumTextureImages.has(type))return this.stadiumTextureImages.get(type);
    const image=new Image(128,128);
    image.crossOrigin='anonymous';
    this.stadiumTextureImages.set(type,image);
    image.onload=()=>{
      if(this.analysis&&this.stadium&&this.stadiumCanvas)this.renderStadium();
    };
    image.onerror=()=>{
      this.stadiumTextureImages.set(type,null);
      if(this.analysis&&this.stadium&&this.stadiumCanvas)this.renderStadium();
    };
    image.src='https://raw.githubusercontent.com/haxball-stadium-editor/haxball-stadium-editor.github.io/v2.11/'+type+'tile.png';
    return image;
  }
  drawReplayFieldPattern(ctx,x,y,width,height,type) {
    ctx.save();
    const radius=Math.max(0,Math.min(Number(this.stadium?.bg?.cornerRadius)||0,width/2,height/2));
    ctx.beginPath();
    if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,width,height,radius);
    else{
      ctx.moveTo(x+radius,y);ctx.lineTo(x+width-radius,y);
      ctx.quadraticCurveTo(x+width,y,x+width,y+radius);ctx.lineTo(x+width,y+height-radius);
      ctx.quadraticCurveTo(x+width,y+height,x+width-radius,y+height);ctx.lineTo(x+radius,y+height);
      ctx.quadraticCurveTo(x,y+height,x,y+height-radius);ctx.lineTo(x,y+radius);
      ctx.quadraticCurveTo(x,y,x+radius,y);ctx.closePath();
    }
    const source=this.ensureReplayStadiumTexture(type);
    const sourceReady=source&&source.complete&&source.naturalWidth>0&&source.naturalHeight>0;
    if(sourceReady){
      const tileSize=Math.max(1,Math.round(128*this.viewTransform.scale));
      const tile=document.createElement('canvas');tile.width=tileSize;tile.height=tileSize;
      const tileContext=tile.getContext('2d');
      tileContext.drawImage(source,0,0,tileSize,tileSize);
      ctx.fillStyle=ctx.createPattern(tile,'repeat');
      ctx.fill();
      if(type==='grass'){
        ctx.strokeStyle='#C7E6BD';ctx.lineWidth=Math.max(1,2*this.viewTransform.scale);ctx.stroke();
        const centerX=this.viewTransform.originX,centerY=this.viewTransform.originY;
        const kick=Math.max(0,Number(this.stadium.bg.kickOffRadius)||0)*this.viewTransform.scale;
        ctx.beginPath();ctx.moveTo(centerX,y);ctx.lineTo(centerX,y+height);
        if(kick>0)ctx.moveTo(centerX+kick,centerY),ctx.arc(centerX,centerY,kick,0,Math.PI*2);
        ctx.stroke();
      }else{
        ctx.strokeStyle='#E9CC6E';ctx.lineWidth=Math.max(1,2*this.viewTransform.scale);ctx.stroke();
        const centerX=this.viewTransform.originX,centerY=this.viewTransform.originY;
        ctx.beginPath();ctx.setLineDash([12*this.viewTransform.scale,12*this.viewTransform.scale]);
        ctx.moveTo(centerX,y);ctx.lineTo(centerX,y+height);ctx.stroke();ctx.setLineDash([]);
        const kick=Math.max(0,Number(this.stadium.bg.kickOffRadius)||0)*this.viewTransform.scale;
        ctx.strokeStyle='#85ACF3';ctx.beginPath();ctx.arc(centerX,centerY,kick,-Math.PI/2,Math.PI/2,false);ctx.stroke();
        ctx.strokeStyle='#E18977';ctx.beginPath();ctx.arc(centerX,centerY,kick,-Math.PI/2,Math.PI/2,true);ctx.stroke();
        const goalLine=Math.max(0,Number(this.stadium.bg.goalLine)||0);
        const faceoffX=Math.max(0,(Number(this.stadium.bg.width)||0)-goalLine)*this.viewTransform.scale;
        ctx.strokeStyle='#85ACF3';ctx.beginPath();ctx.moveTo(centerX-faceoffX,y);ctx.lineTo(centerX-faceoffX,y+height);ctx.stroke();
        ctx.strokeStyle='#E18977';ctx.beginPath();ctx.moveTo(centerX+faceoffX,y);ctx.lineTo(centerX+faceoffX,y+height);ctx.stroke();
      }
    }else if(type==='grass'){
      const tile=document.createElement('canvas');tile.width=48;tile.height=48;
      const t=tile.getContext('2d');t.fillStyle='#5f8f50';t.fillRect(0,0,48,48);
      t.fillStyle='rgba(255,255,255,.035)';for(let i=0;i<48;i+=8)t.fillRect(i,0,3,48);
      t.fillStyle='rgba(13,47,18,.045)';for(let i=4;i<48;i+=8)t.fillRect(i,0,3,48);
      ctx.fillStyle=ctx.createPattern(tile,'repeat');ctx.fill();
      ctx.strokeStyle='#C7E6BD';ctx.lineWidth=Math.max(1,2*this.viewTransform.scale);ctx.stroke();
      const centerX=this.viewTransform.originX,centerY=this.viewTransform.originY;
      ctx.beginPath();ctx.moveTo(centerX,y);ctx.lineTo(centerX,y+height);
      const kick=Math.max(0,Number(this.stadium.bg.kickOffRadius)||0)*this.viewTransform.scale;
      if(kick>0)ctx.moveTo(centerX+kick,centerY),ctx.arc(centerX,centerY,kick,0,Math.PI*2);
      ctx.stroke();
    }else{
      ctx.fillStyle='#EDF2F7';ctx.fill();ctx.strokeStyle='#E9CC6E';
      ctx.lineWidth=Math.max(1,2*this.viewTransform.scale);ctx.stroke();
      const centerX=this.viewTransform.originX,centerY=this.viewTransform.originY;
      ctx.beginPath();ctx.setLineDash([12*this.viewTransform.scale,12*this.viewTransform.scale]);
      ctx.moveTo(centerX,y);ctx.lineTo(centerX,y+height);ctx.stroke();ctx.setLineDash([]);
      const kick=Math.max(0,Number(this.stadium.bg.kickOffRadius)||0)*this.viewTransform.scale;
      ctx.strokeStyle='#85ACF3';ctx.beginPath();ctx.arc(centerX,centerY,kick,-Math.PI/2,Math.PI/2,false);ctx.stroke();
      ctx.strokeStyle='#E18977';ctx.beginPath();ctx.arc(centerX,centerY,kick,-Math.PI/2,Math.PI/2,true);ctx.stroke();
      const goalLine=Math.max(0,Number(this.stadium.bg.goalLine)||0);
      const faceoffX=Math.max(0,(Number(this.stadium.bg.width)||0)-goalLine)*this.viewTransform.scale;
      ctx.strokeStyle='#85ACF3';ctx.beginPath();ctx.moveTo(centerX-faceoffX,y);ctx.lineTo(centerX-faceoffX,y+height);ctx.stroke();
      ctx.strokeStyle='#E18977';ctx.beginPath();ctx.moveTo(centerX+faceoffX,y);ctx.lineTo(centerX+faceoffX,y+height);ctx.stroke();
    }
    ctx.restore();
  }
  renderStadium() {
    if(!this.stadium)return;
    if(!this.stadiumCanvas){
      const canvas=document.createElement('canvas');canvas.className='replay-stadium-layer';
      canvas.style.position='absolute';canvas.style.inset='0';canvas.style.width='100%';canvas.style.height='100%';
      canvas.style.zIndex='0';canvas.style.pointerEvents='none';this.replayBoard.insertBefore(canvas,this.replayBoard.firstChild);
      this.stadiumCanvas=canvas;
    }
    this.replayBoard.style.backgroundImage='none';
    const rect=this.replayBoard.getBoundingClientRect(),width=Math.max(1,rect.width),height=Math.max(1,rect.height);
    this.viewTransform=createReplayViewTransform(width,height,this.scale.halfX,this.scale.halfY,12);
    const dpr=Math.min(2,window.devicePixelRatio||1);
    this.stadiumCanvas.width=Math.round(width*dpr);this.stadiumCanvas.height=Math.round(height*dpr);
    const ctx=this.stadiumCanvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
    const bg=this.stadium.bg||{};
    const bgColor=this.replayColor(bg.color)||(bg.type==='hockey'?'#555555':'#718C5A');
    ctx.fillStyle=bgColor;ctx.fillRect(0,0,width,height);
    const halfWidth=Math.max(0,Number(bg.width)||0),halfHeight=Math.max(0,Number(bg.height)||0);
    if(halfWidth>0&&halfHeight>0&&(bg.type==='grass'||bg.type==='hockey')){
      const left=this.viewTransform.originX-halfWidth*this.viewTransform.scale;
      const top=this.viewTransform.originY-halfHeight*this.viewTransform.scale;
      this.drawReplayFieldPattern(ctx,left,top,halfWidth*2*this.viewTransform.scale,halfHeight*2*this.viewTransform.scale,bg.type);
    }
    const point=(x,y)=>worldToCanvasPoint(Number(x)||0,Number(y)||0,this.viewTransform);
    ctx.lineCap='round';ctx.lineJoin='round';
    const vertices=this.stadium.vertexes||[];
    (this.stadium.segments||[]).forEach(segment=>{
      if(segment.vis===false)return;
      const stroke=this.replayColor(segment.color);if(!stroke)return;
      const a=vertices[Number(segment.v0)],b=vertices[Number(segment.v1)];if(!a||!b)return;
      const p0=point(a.x,a.y),p1=point(b.x,b.y);ctx.beginPath();ctx.moveTo(p0.x,p0.y);
      const center=segment.center,radius=Number(segment.radius);
      if(Array.isArray(center)&&Number.isFinite(Number(center[0]))&&Number.isFinite(Number(center[1]))&&
        Number.isFinite(radius)&&radius>0&&segment.curveF!==null&&segment.curveF!==undefined){
        const cp=point(center[0],center[1]);
        ctx.arc(cp.x,cp.y,radius*this.viewTransform.scale,Math.atan2(p0.y-cp.y,p0.x-cp.x),
          Math.atan2(p1.y-cp.y,p1.x-cp.x),false);
      }else ctx.lineTo(p1.x,p1.y);
      ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1,3*this.viewTransform.scale);ctx.stroke();
    });
    (this.stadium.joints||[]).forEach(joint=>{
      const stroke=this.replayColor(joint.color);if(!stroke)return;
      const discs=this.stadium.discs||[],a=discs[Number(joint.d0)-1],b=discs[Number(joint.d1)-1];
      if(!a||!b||!Array.isArray(a.pos)||!Array.isArray(b.pos))return;
      const p0=point(a.pos[0],a.pos[1]),p1=point(b.pos[0],b.pos[1]);
      ctx.beginPath();ctx.moveTo(p0.x,p0.y);ctx.lineTo(p1.x,p1.y);
      ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(1,2*this.viewTransform.scale);ctx.stroke();
    });
    (this.stadium.discs||[]).forEach(disc=>{
      const radius=Number(disc.radius);if(!Array.isArray(disc.pos)||!Number.isFinite(radius)||radius<0||radius===0)return;
      const fill=this.replayColor(disc.color),p=point(disc.pos[0],disc.pos[1]),r=radius*this.viewTransform.scale;
      ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      ctx.strokeStyle='#000';ctx.lineWidth=Math.max(1,1.5*this.viewTransform.scale);ctx.stroke();
    });
    this.resizeReplayMarkers();
  }
  calculateScale() {
    let maxX=0,maxY=0;
    this.frames.forEach(frame=>{
      if(frame.ball){maxX=Math.max(maxX,Math.abs(frame.ball[0]||0));maxY=Math.max(maxY,Math.abs(frame.ball[1]||0));}
      (frame.players||[]).forEach(p=>{maxX=Math.max(maxX,Math.abs(p[1]||0));maxY=Math.max(maxY,Math.abs(p[2]||0));});
    });
    const stadium=this.stadium||(this.analysis.matches||[]).map(m=>m.stadiumSummary||m.stadium).find(Boolean)||{};
    const w=Number(stadium.width||0),h=Number(stadium.height||0);
    // HaxBall stadium width/height are world half-extents, not full diameters.
    this.scale.halfX=Math.max(1,w||maxX*1.08||420);
    this.scale.halfY=Math.max(1,h||maxY*1.08||200);
    const rect=this.replayBoard.getBoundingClientRect();
    this.viewTransform=createReplayViewTransform(rect.width,rect.height,this.scale.halfX,this.scale.halfY,12);
  }
  toBoardPosition(x,y) {
    if(!this.viewTransform){
      const rect=this.replayBoard.getBoundingClientRect();
      this.viewTransform=createReplayViewTransform(rect.width,rect.height,this.scale.halfX,this.scale.halfY,12);
    }
    return worldToNormalizedPosition(x,y,this.viewTransform);
  }
  applyFrame(index) {
    const frame=this.frames[Math.max(0,Math.min(this.frames.length-1,index))];if(!frame)return;
    const positions=new Map((frame.players||[]).map(row=>[String(row[0]),row]));
    this.replayPlayers.forEach(player=>{
      const position=positions.get(player.replayId);
      if(!position||!Number.isFinite(position[1])||!Number.isFinite(position[2])){player.el.hidden=true;return;}
      player.el.hidden=false;
      const recordedTeam=position[3]==='Red'?'red':(position[3]==='Blue'?'blue':'spectator');
      if(player.team!==recordedTeam){
        player.team=recordedTeam;player.el.classList.remove('red','blue','spectator');player.el.classList.add(recordedTeam);
      }
      const normalized=this.toBoardPosition(position[1],position[2]);player.x=normalized.x;player.y=normalized.y;
    });
    if(frame.ball&&Number.isFinite(frame.ball[0])&&Number.isFinite(frame.ball[1])){
      this.ballPlayer.el.hidden=false;
      const normalized=this.toBoardPosition(frame.ball[0],frame.ball[1]);
      this.ballPlayer.x=normalized.x;this.ballPlayer.y=normalized.y;
      const frameRadius=Number(frame.ballRadius);
      if(Number.isFinite(frameRadius)&&frameRadius>0&&Math.abs(frameRadius-this.ballPlayer.radiusUnits)>.001){
        this.ballPlayer.radiusUnits=frameRadius;
        this.ballPlayer.size=Math.max(1,frameRadius*2*this.viewTransform.scale);
        this.ballPlayer.el.style.setProperty('--size',this.ballPlayer.size+'px');
        this.drawReplayAvatar(this.ballPlayer);
      }
      if(frame.ballColor!==null&&frame.ballColor!==undefined){
        const frameColor=this.haxballDiscColor(frame.ballColor);
        if(frame.ballColor!==this.ballPlayer.colorValue||frameColor!==this.ballPlayer.color){
          this.ballPlayer.colorValue=frame.ballColor;this.ballPlayer.color=frameColor;this.drawReplayAvatar(this.ballPlayer);
        }
      }
    }else this.ballPlayer.el.hidden=true;
    this.applyRecordedTeamColors(frame.tick||0);this.placeReplayPlayers();
  }
  applyRecordedTeamColors(tick) {
    const events=this.analysis&&this.analysis.teamColorEvents||[];
    let active=null;
    for(const change of events){if(Number(change.tick||0)>tick)break;active=change.teams||null;}
    this.replayPlayers.forEach(player=>{
      const activePalette=active&&active[player.team];
      const palette=activePalette&&Array.isArray(activePalette.colors)&&activePalette.colors.length?activePalette:player.teamColors;
      player.renderedPalette=palette;this.drawReplayAvatar(player);
    });
  }
  setFrame(index,fromPlayback=false) {
    if(!this.frames.length)return;
    this.frameCursor=Math.max(0,Math.min(this.frames.length-1,Math.round(index)));
    if(!fromPlayback)this.playCursor=this.frameCursor;
    this.applyFrame(this.frameCursor);
    const frame=this.frames[this.frameCursor];this.timeline.value=String(this.frameCursor);
    document.getElementById('replayCurrentTime').textContent=this.formatTime((frame.tick||0)/60);
    this.updateScoreboard(frame);
    if(this.frameCursor>=this.frames.length-1&&this.isPlaying)this.pause();
    if(!fromPlayback&&roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      roomSession.publishReplayState({frameIndex:this.frameCursor,playing:this.isPlaying,speed:this.speed}).catch(error=>roomSetStatus(error.message,true));
    }
  }
  togglePlayback(){if(this.isPlaying)this.pause();else this.play();}
  play() {
    if(!this.frames.length)return;
    if(this.frameCursor>=this.frames.length-1){this.frameCursor=0;this.playCursor=0;this.setFrame(0);}
    this.isPlaying=true;this.playButton.textContent='⏸';this.lastAnimationTime=performance.now();
    if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      roomSession.publishReplayState({frameIndex:this.frameCursor,playing:true,speed:this.speed}).catch(error=>roomSetStatus(error.message,true));
    }
    if(this.roomSyncTimer)clearInterval(this.roomSyncTimer);
    if(roomSession)this.roomSyncTimer=setInterval(()=>{
      if(this.isPlaying&&roomSession&&this._remotePlaybackOwner===roomSession.uid)
        roomSession.publishReplayState({frameIndex:this.frameCursor,playing:true,speed:this.speed}).catch(error=>roomSetStatus(error.message,true));
    },2000);
    const animate=now=>{
      if(!this.isPlaying)return;
      const delta=Math.max(0,Math.min(100,now-this.lastAnimationTime));this.lastAnimationTime=now;
      this.playCursor+=(delta/1000)*(60/this.positionsEvery)*this.speed;
      this.setFrame(Math.floor(this.playCursor),true);
      if(this.isPlaying)this.animationId=requestAnimationFrame(animate);
    };
    this.animationId=requestAnimationFrame(animate);
  }
  pause(){
    const wasPlaying=this.isPlaying;this.isPlaying=false;
    if(this.animationId)cancelAnimationFrame(this.animationId);this.animationId=null;
    if(this.roomSyncTimer)clearInterval(this.roomSyncTimer);this.roomSyncTimer=null;
    if(this.playButton)this.playButton.textContent='▶';
    if(wasPlaying&&roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      roomSession.publishReplayState({frameIndex:this.frameCursor,playing:false,speed:this.speed}).catch(error=>roomSetStatus(error.message,true));
    }
  }
  applyRemoteReplayState(state){
    if(!state)return;
    if(state.closed){
      if(this.analysis){
        this._applyingRemoteReplay=true;
        try{this.closeReplay({fromRoom:true});}finally{this._applyingRemoteReplay=false;}
      }else this.pendingRoomReplayState=state;
      return;
    }
    if(!this.analysis||!this.frames.length)return;
    this._applyingRemoteReplay=true;
    try{
      this._remotePlaybackOwner=state.updatedBy||null;
      this.speed=Math.max(.1,Math.min(8,Number(state.speed)||1));
      if(this.speedSelect){const option=Array.from(this.speedSelect.options).find(item=>Number(item.value)===this.speed);if(option)this.speedSelect.value=option.value;}
      const elapsed=state.playing?Math.max(0,Date.now()-Number(state.updatedAt||Date.now()))/1000*(60/this.positionsEvery)*this.speed:0;
      const target=Math.max(0,Math.min(this.frames.length-1,(Number(state.frameIndex)||0)+elapsed));
      this.playCursor=target;this.setFrame(target,true);
      if(state.playing){if(!this.isPlaying)this.play();}else this.pause();
    }finally{this._applyingRemoteReplay=false;}
  }
  formatTime(seconds){const s=Math.max(0,Number(seconds)||0);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');}
  buildReplayEvents() {
    const kicks=(this.analysis.kicks||[]).map(event=>({
      type:'kick',tick:Number(event.tick||0),player:event.player||'',match:Number(event.match)||0,data:event
    }));
    const shots=(this.analysis.shots||[]).map(event=>({
      type:'shot_on_goal',tick:Number(event.tick||0),player:event.player||'',match:Number(event.match)||0,data:event
    }));
    const goals=(this.analysis.goalTimes||[]).map(event=>({
      type:'goal',tick:Number(event.replayTick||0),player:event.player||'',match:Number(event.match)||0,data:event
    }));
    this.events=[...kicks,...shots,...goals].sort((a,b)=>a.tick-b.tick);
  }
  renderEventList() {
    const list=document.getElementById('replayEventList');list.replaceChildren();
    const visible=this.events.filter(event=>this.activeEventFilter==='all'||event.type===this.activeEventFilter);
    if(!visible.length){
      const p=document.createElement('p');p.className='replay-footnote';
      p.textContent=this.events.length?'Nenhum evento deste tipo.':'Nenhum chute ou gol foi detectado no replay.';
      list.appendChild(p);return;
    }
    visible.forEach(event=>{
      const button=document.createElement('button');button.type='button';
      button.className='replay-event-button '+event.type;
      const labels={kick:'CHUTE',shot_on_goal:'CHUTE AO GOL',goal:'GOL'};
      const label=labels[event.type]||'EVENTO';
      const player=event.player||(currentLang==='en'?'Unknown player':'Jogador não identificado');
      button.textContent=label+' · '+player+' · '+this.formatTime(event.tick/60)+' · −10s';
      button.title='Abrir a jogada desde 10 segundos antes do evento';
      button.addEventListener('click',()=>{
        const preRollTick=Math.max(0,event.tick-600);
        this.pause();
        this.setFrame(this.findFrameByTick(preRollTick));
        this.setStatus('Reprodução posicionada 10 segundos antes de '+label.toLowerCase()+'.');
      });
      list.appendChild(button);
    });
  }
  findFrameByTick(tick) {
    let low=0,high=this.frames.length-1;
    while(low<high){const mid=(low+high)>>1;if((this.frames[mid].tick||0)<tick)low=mid+1;else high=mid;}
    return low;
  }
  renderStats() {
    const cards=document.getElementById('replayMatchStats'),tableWrap=document.getElementById('replayPlayerStats');
    const mvpSummary=document.getElementById('replayMvpSummary');
    cards.replaceChildren();tableWrap.replaceChildren();
    const matches=this.analysis?.matches||[],lastMatch=matches[matches.length-1]||{};
    const totalShots=matches.reduce((sum,m)=>sum+(Number(m.shotsRed)||0)+(Number(m.shotsBlue)||0),0);
    const totalKicks=matches.reduce((sum,m)=>sum+(Number(m.kicksRed)||0)+(Number(m.kicksBlue)||0),0);
    const totalPasses=matches.reduce((sum,m)=>sum+(Number(m.passesRed)||0)+(Number(m.passesBlue)||0),0);
    const redPoss=matches.reduce((sum,m)=>sum+(Number(m.possRed)||0),0),bluePoss=matches.reduce((sum,m)=>sum+(Number(m.possBlue)||0),0);
    const possessionTotal=redPoss+bluePoss,redPct=possessionTotal?Math.round(100*redPoss/possessionTotal):0;
    [['Partidas',String(matches.length)],['Placar final',String(lastMatch.scoreRed||0)+' × '+String(lastMatch.scoreBlue||0)],
     ['Chutes ao gol',String(totalShots)],['Passes',String(totalPasses)],['Posse',redPct+'% × '+(100-redPct)+'%'],['Kicks',String(totalKicks)]]
      .forEach(([label,value])=>{const card=document.createElement('div');card.className='replay-stat-card';const bold=document.createElement('b');bold.textContent=value;const caption=document.createElement('span');caption.textContent=label;card.append(bold,caption);cards.appendChild(card);});

    const shotsById=new Map(),shotsByName=new Map(),passesByName=new Map();
    (this.analysis.shots||[]).forEach(shot=>{
      if(shot.playerId!=null){const key=String(shot.playerId);shotsById.set(key,(shotsById.get(key)||0)+1);}
      else if(shot.player){shotsByName.set(shot.player,(shotsByName.get(shot.player)||0)+1);}
    });
    matches.forEach(match=>(match.passes||[]).forEach(pass=>{
      const name=typeof pass==='string'?pass:(pass&&pass.player)||'';
      if(name)passesByName.set(name,(passesByName.get(name)||0)+1);
    }));
    const aggregate=new Map();
    matches.forEach(match=>(match.player||[]).forEach(player=>{
      const key=player.id!=null?String(player.id):String(player.nick||'');if(!key)return;
      const entry=aggregate.get(key)||{id:player.id!=null?player.id:key,nick:player.nick||'Jogador',team:player.team||'',goals:0,assists:0,kicks:0,shots:0,passes:0};
      entry.goals+=Number(player.goals)||0;entry.assists+=Number(player.assists)||0;entry.kicks+=Number(player.kicks)||0;
      entry.passes=passesByName.get(player.nick)||0;
      if(player.team)entry.team=player.team;
      aggregate.set(key,entry);
    }));
    this.playerMetrics=Array.from(aggregate.values()).map(player=>{
      player.shots=shotsById.get(String(player.id))||shotsByName.get(player.nick)||0;
      const impact=player.goals*1.35+player.assists*.85+player.shots*.28+player.passes*.06+player.kicks*.025;
      player.jojoScore=Math.round(Math.max(1,Math.min(10,5.5+impact))*10)/10;
      return player;
    }).filter(player=>player.kicks>0||player.goals>0||player.assists>0||player.shots>0||player.passes>0)
      .sort((a,b)=>b.jojoScore-a.jojoScore||b.goals-a.goals||b.assists-a.assists||b.shots-a.shots);
    const mvp=this.playerMetrics[0]||null;
    if(mvpSummary){
      mvpSummary.replaceChildren();
      const heading=document.createElement('strong');heading.textContent=mvp?'🏆 MVP JOJO · '+mvp.nick:'🏆 MVP JOJO · —';
      const score=document.createElement('span');score.textContent=mvp?'JojoScore '+mvp.jojoScore.toFixed(1)+' / 10':'Nenhuma participação registrada.';
      mvpSummary.append(heading,score);
    }
    if(this.playerMetrics.length){
      const table=document.createElement('table');table.className='replay-table';
      const head=document.createElement('tr');
      ['Jogador','Equipe','Gols','Assist.','Chutes ao gol','Passes','Kicks','JojoScore'].forEach(label=>{const th=document.createElement('th');th.textContent=label;head.appendChild(th);});
      table.appendChild(head);
      this.playerMetrics.forEach((player,index)=>{
        const row=document.createElement('tr');if(index===0)row.classList.add('mvp-row');
        const nameCell=document.createElement('td'),select=document.createElement('button');select.type='button';
        select.className='replay-player-select'+(String(this.selectedHeatPlayerId)===String(player.id)?' active':'');
        select.textContent=player.nick;
        select.addEventListener('click',()=>{
          this.selectedHeatPlayerId=player.id;
          table.querySelectorAll('.replay-player-select').forEach(button=>button.classList.toggle('active',button===select));
          this.renderHeatmaps();
        });
        nameCell.appendChild(select);
        if(index===0){const tag=document.createElement('span');tag.className='replay-mvp-tag';tag.textContent='MVP';nameCell.appendChild(tag);}
        row.appendChild(nameCell);
        [player.team||'—',player.goals,player.assists,player.shots,player.passes,player.kicks,player.jojoScore.toFixed(1)+' / 10']
          .forEach(value=>{const cell=document.createElement('td');cell.textContent=String(value);row.appendChild(cell);});
        table.appendChild(row);
      });
      tableWrap.appendChild(table);
      if(this.selectedHeatPlayerId==null||!this.playerMetrics.some(player=>String(player.id)===String(this.selectedHeatPlayerId)))this.selectedHeatPlayerId=mvp?.id??null;
    }else{
      const note=document.createElement('p');note.className='replay-footnote';note.textContent='Nenhum jogador registrou participação nesta partida.';
      tableWrap.appendChild(note);this.selectedHeatPlayerId=null;
    }
    this.renderHeatmaps();
  }
  closeReplay(options={}) {
    const wasApplyingRemote=this._applyingRemoteReplay;
    this._applyingRemoteReplay=true;
    try{this.pause();}finally{this._applyingRemoteReplay=wasApplyingRemote;}
    if(roomSession&&!options.fromRoom&&!wasApplyingRemote&&!this._loadingSharedReplay){
      roomSession.publishReplayState({frameIndex:this.frameCursor,playing:false,speed:this.speed,closed:true})
        .catch(error=>roomSetStatus('Replay fechado localmente, mas não foi possível sincronizar o fechamento: '+error.message,true));
    }
    if(this.worker)this.worker.terminate();this.worker=null;this.analysis=null;this.frames=[];this.events=[];
    this.currentFile=null;this.pendingRoomReplayState=null;this.sharedReplayKey=null;
    this.restoreBoard();this.clearAnnotations(false);document.getElementById('replayScorebar').hidden=true;document.getElementById('replayControls').hidden=true;document.getElementById('replayTimelineRow').hidden=true;document.getElementById('replayAnalysis').hidden=true;if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);
    this.closeButton.disabled=true;this.finishProgress();this.setStatus('Replay fechado. O quadro tático original foi restaurado.');
  }
  restoreBoard() {
    this.replayPlayersLayer?.replaceChildren();
    if(this.stadiumCanvas){this.stadiumCanvas.remove();this.stadiumCanvas=null;}
    if(this.snapshot){
      this.replayBoard.style.backgroundImage=this.snapshot.backgroundImage||'';
      this.replayBoard.style.backgroundColor=this.snapshot.backgroundColor||'';
    }
    this.replayBoard?.classList.remove('replay-active');
    this.stadium=null;this.viewTransform=null;this.replayPlayers=[];this.ballPlayer=null;this.playerByReplayId.clear();
    this.snapshot=null;
  }
}

// Inicializar sistema de abas
document.addEventListener('DOMContentLoaded', () => {
  const tabSystem = new TabSystem();
});
document.getElementById("drawOnBtn").onclick = () => {
  // Verificar se shadow está ativo e mostrar aviso
  if (shadowsEnabled) {
    showModeConflictMessage('drawBlocked');
    return;
  }
  toggleDrawMode(); // Usa função toggle
};
document.getElementById("drawOffBtn").onclick = () => {
  erasing = false;
  mode = null;
  draw.style.pointerEvents = "none";
  updateActiveButtons('drawOffBtn');
};
document.getElementById("eraseBtn").onclick = () => {
  shadowsEnabled = false; // Desativa shadow ao usar borracha
  erasing = true;
  mode = null;
  draw.style.pointerEvents = "auto";
  updateActiveButtons('eraseBtn');
  updateTexts();
};
document.getElementById("clearBtn").onclick = () => {
  ctx.clearRect(0, 0, draw.width, draw.height);
  history = [];
  shadows = []; // Limpar shadows também
  roomPublishDrawing();
};
document.getElementById("freeBtn").onclick = () => {
  erasing = false;
  mode = 'free';
  draw.style.pointerEvents = "auto";
  updateActiveButtons('freeBtn');
};
document.getElementById("lineBtn").onclick = () => {
  erasing = false;
  mode = 'line';
  draw.style.pointerEvents = "auto";
  updateActiveButtons('lineBtn');
};
document.getElementById("squareBtn").onclick = () => {
  erasing = false;
  mode = 'square';
  draw.style.pointerEvents = "auto";
  updateActiveButtons('squareBtn');
};
document.getElementById("triangleBtn").onclick = () => {
  erasing = false;
  mode = 'triangle';
  draw.style.pointerEvents = "auto";
  updateActiveButtons('triangleBtn');
};
document.getElementById("circleBtn").onclick = () => {
  erasing = false;
  mode = 'circle';
  draw.style.pointerEvents = "auto";
  updateActiveButtons('circleBtn');
};
document.getElementById("arrowBtn").onclick = () => {
  erasing = false;
  mode = 'arrow';
  draw.style.pointerEvents = "auto";
  updateActiveButtons('arrowBtn');
};

// Event listeners para seletores de cor
document.getElementById("primaryColorPicker").addEventListener('change', (e) => {
  primaryColor = e.target.value;
  roomPublishSettings();
});
document.getElementById("secondaryColorPicker").addEventListener('change', (e) => {
  secondaryColor = e.target.value;
  roomPublishSettings();
});
document.getElementById("redShadowColorPicker").addEventListener('change', (e) => {
  redShadowColor = e.target.value;
  roomPublishSettings();
});
document.getElementById("blueShadowColorPicker").addEventListener('change', (e) => {
  blueShadowColor = e.target.value;
  roomPublishSettings();
});

// Event listener para botão de tips
document.getElementById("tipsBtn").onclick = () => {
  const tips = {
    pt: "💡 DICAS:\n\n• Ctrl+Z: Desfazer última ação\n• Ctrl+D: Ativar/Desativar modo desenho\n• Ctrl+S: Ativar/Desativar modo shadow\n• Ctrl+L: Limpar tudo (desenhos + shadows)\n• Botão Esquerdo: Desenhar com cor primária\n• Botão Direito: Desenhar com cor secundária\n• Ative sombra e segure o jogador com botão direito e arraste para criar um rastro de movimento",
    en: "💡 TIPS:\n\n• Ctrl+Z: Undo last action\n• Ctrl+D: Toggle draw mode\n• Ctrl+S: Toggle shadow mode\n• Ctrl+L: Clear everything (drawings + shadows)\n• Left Click: Draw with primary color\n• Right Click: Draw with secondary color\n• Activate shadow and hold the player with right mouse button and drag to create a movement trail",
    tr: "💡 İPUÇLARI:\n\n• Ctrl+Z: Son işlemi geri al\n• Ctrl+D: Çizim modunu aç/kapat\n• Ctrl+S: Gölge modunu aç/kapat\n• Ctrl+L: Her şeyi temizle (çizimler + gölgeler)\n• Sol Tık: Birincil renkle çiz\n• Sağ Tık: İkincil renkle çiz\n• Gölgeyi etkinleştirip oyuncuya sağ tıkla ve sürükle, hareket izi oluştur",
    es: "💡 CONSEJOS:\n\n• Ctrl+Z: Deshacer última acción\n• Ctrl+D: Activar/Desactivar modo dibujo\n• Ctrl+S: Activar/Desactivar modo sombra\n• Ctrl+L: Limpiar todo (dibujos + sombras)\n• Clic Izquierdo: Dibujar con color primario\n• Clic Derecho: Dibujar con color secundario\n• Activa sombra y mantén el jugador con botón derecho y arrastra para crear una estela de movimiento"
  };
  alert(tips[currentLang]);
};

// Event listener para botão de toggle shadow
document.getElementById("toggleShadowBtn").onclick = () => {
  // Verificar se desenho está ativo e mostrar aviso
  if (mode !== null && !erasing) {
    showModeConflictMessage('shadowBlocked');
    return;
  }
  toggleShadowMode(); // Usa função toggle
};

// Função de download PNG com tracking
document.getElementById("downloadBtn").onclick = () => {
  statsTracker.trackDownload();

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = board.clientWidth;
  tempCanvas.height = board.clientHeight;
  const tempCtx = tempCanvas.getContext('2d');

  const bgImage = new Image();
  bgImage.crossOrigin = 'anonymous';
  bgImage.onload = () => {
    tempCtx.drawImage(bgImage, 0, 0, tempCanvas.width, tempCanvas.height);
    tempCtx.drawImage(draw, 0, 0);

    let playersDrawn = 0;
    const totalPlayers = players.length;

    if (totalPlayers === 0) {
      downloadFinalCanvas(tempCanvas);
      return;
    }

    players.forEach(p => {
      const img = new Image();
      img.onload = () => {
        const playerSize = p.size || 29;
        const playerCanvas = document.createElement('canvas');
        playerCanvas.width = playerSize;
        playerCanvas.height = playerSize;
        const playerCtx = playerCanvas.getContext('2d');

        playerCtx.beginPath();
        playerCtx.arc(playerSize / 2, playerSize / 2, playerSize / 2 - 2, 0, Math.PI * 2);
        playerCtx.fillStyle = getComputedStyle(p.el).backgroundColor;
        playerCtx.fill();
        playerCtx.strokeStyle = getComputedStyle(p.el).borderColor;
        playerCtx.lineWidth = 2;
        playerCtx.stroke();

        if (p.id) { // Só desenha texto se não for a bola
          playerCtx.font = `bold ${Math.max(10, playerSize * 0.4)}px Arial, sans-serif`;
          playerCtx.fillStyle = getComputedStyle(p.el).color;
          playerCtx.textAlign = "center";
          playerCtx.textBaseline = "middle";
          playerCtx.fillText(p.el.textContent, playerSize / 2, playerSize / 2);
        }

        const rect = board.getBoundingClientRect();
        const x = p.x * rect.width - playerSize / 2;
        const y = p.y * rect.height - playerSize / 2;
        tempCtx.drawImage(playerCanvas, x, y);

        playersDrawn++;
        if (playersDrawn === totalPlayers) {
          downloadFinalCanvas(tempCanvas);
        }
      };
      img.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    });
  };

  const config = gameConfigs[currentTeamSize][currentMapType];
  bgImage.src = config.backgroundImage;
};

function downloadFinalCanvas(canvas) {
  const link = document.createElement('a');
  link.download = `quadro-tatico-${currentTeamSize}-${currentMapType}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

// Sistema de Autenticação e Gerenciamento de Conteúdo
class ContentManager {
  constructor() {
    // Hash da senha  usando SHA-256 simples
    this.adminPassword = import.meta.env.VITE_ADMIN_PASSWORD || '';
    this.videos = JSON.parse(localStorage.getItem('videos') || '[]');
    this.tutorials = JSON.parse(localStorage.getItem('tutorials') || '[]');
    this.initContent();
  }



  initContent() {
    this.loadPublicVideos();
    this.loadPublicTutorials();
  }

  // Autenticação para Videos
  authenticateVideos() {
    const password = document.getElementById('videosPassword').value;
    if (password === this.adminPassword) {
      document.getElementById('videosLoginForm').style.display = 'none';
      document.getElementById('videosAdminPanel').style.display = 'block';
      this.loadAdminVideos();
    } else {
      alert('Senha incorreta!');
    }
  }

  // Autenticação para Tutorials
  authenticateTutorials() {
    const password = document.getElementById('tutorialsPassword').value;
    if (password === this.adminPassword) {
      document.getElementById('tutorialsLoginForm').style.display = 'none';
      document.getElementById('tutorialsAdminPanel').style.display = 'block';
      this.loadAdminTutorials();
    } else {
      alert('Senha incorreta!');
    }
  }

  // Gerenciamento de Vídeos
  addVideo() {
    const title = document.getElementById('videoTitle').value;
    const url = document.getElementById('videoUrl').value;

    if (!title || !url) {
      alert('Preencha todos os campos!');
      return;
    }

    const videoId = this.extractYouTubeId(url);
    if (!videoId) {
      alert('URL do YouTube inválida!');
      return;
    }

    const video = {
      id: Date.now(),
      title,
      url,
      videoId,
      embedUrl: `https://www.youtube.com/embed/${videoId}`,
      createdAt: new Date().toLocaleDateString()
    };

    this.videos.push(video);
    localStorage.setItem('videos', JSON.stringify(this.videos));

    document.getElementById('videoTitle').value = '';
    document.getElementById('videoUrl').value = '';

    this.loadAdminVideos();
    this.loadPublicVideos();
  }

  escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  extractYouTubeId(url) {
    const regex = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
  }

  removeVideo(id) {
    this.videos = this.videos.filter(video => video.id !== id);
    localStorage.setItem('videos', JSON.stringify(this.videos));
    this.loadAdminVideos();
    this.loadPublicVideos();
  }

  loadAdminVideos() {
    const container = document.getElementById('videosList');
    if (!container) return;
    container.innerHTML = this.videos.map(video => `
      <div class="content-item">
        <h3>${this.escapeHtml(video.title)}</h3>
        <iframe width="100%" height="200" src="${this.escapeHtml(video.embedUrl)}" frameborder="0" allowfullscreen></iframe>
        <p>Adicionado em: ${this.escapeHtml(video.createdAt)}</p>
        <button onclick="contentManager.removeVideo(${video.id})" style="background: #ff4444; color: white; border: none; padding: 5px 10px; border-radius: 3px;">Remover</button>
      </div>
    `).join('');
  }

  loadPublicVideos() {
    const container = document.getElementById('publicVideosList');
    if (!container) return;
    if (this.videos.length === 0) {
      container.innerHTML = '<p style="text-align: center; color: #aaa;">Nenhum vídeo disponível no momento.</p>';
      return;
    }

    container.innerHTML = this.videos.map(video => `
      <div class="content-item">
        <h3>${this.escapeHtml(video.title)}</h3>
        <iframe width="100%" height="200" src="${this.escapeHtml(video.embedUrl)}" frameborder="0" allowfullscreen></iframe>
        <p>Publicado em: ${this.escapeHtml(video.createdAt)}</p>
      </div>
    `).join('');
  }

  // Gerenciamento de Tutoriais
  addTutorial() {
    const title = document.getElementById('tutorialTitle').value;
    const content = document.getElementById('tutorialContent').value;

    if (!title || !content) {
      alert('Preencha todos os campos!');
      return;
    }

    const tutorial = {
      id: Date.now(),
      title,
      content,
      createdAt: new Date().toLocaleDateString()
    };

    this.tutorials.push(tutorial);
    localStorage.setItem('tutorials', JSON.stringify(this.tutorials));

    document.getElementById('tutorialTitle').value = '';
    document.getElementById('tutorialContent').value = '';

    this.loadAdminTutorials();
    this.loadPublicTutorials();
  }

  removeTutorial(id) {
    this.tutorials = this.tutorials.filter(tutorial => tutorial.id !== id);
    localStorage.setItem('tutorials', JSON.stringify(this.tutorials));
    this.loadAdminTutorials();
    this.loadPublicTutorials();
  }

  loadAdminTutorials() {
    const container = document.getElementById('tutorialsList');
    if (!container) return;
    container.innerHTML = this.tutorials.map(tutorial => `
      <div class="content-item">
        <h3>${this.escapeHtml(tutorial.title)}</h3>
        <div>${this.escapeHtml(tutorial.content)}</div>
        <p>Adicionado em: ${this.escapeHtml(tutorial.createdAt)}</p>
        <button onclick="contentManager.removeTutorial(${tutorial.id})" style="background: #ff4444; color: white; border: none; padding: 5px 10px; border-radius: 3px;">Remover</button>
      </div>
    `).join('');
  }

  loadPublicTutorials() {
    const container = document.getElementById('publicTutorialsList');
    if (!container) return;
    if (this.tutorials.length === 0) {
      container.innerHTML = '<p style="text-align: center; color: #aaa;">Nenhum tutorial disponível no momento.</p>';
      return;
    }

    container.innerHTML = this.tutorials.map(tutorial => `
      <div class="content-item">
        <h3>${this.escapeHtml(tutorial.title)}</h3>
        <div>${this.escapeHtml(tutorial.content)}</div>
        <p>Publicado em: ${this.escapeHtml(tutorial.createdAt)}</p>
      </div>
    `).join('');
  }
}

// Funções globais para os botões HTML
let contentManager;

function authenticateVideos() {
  contentManager.authenticateVideos();
}

function authenticateTutorials() {
  contentManager.authenticateTutorials();
}

function addVideo() {
  contentManager.addVideo();
}

function addTutorial() {
  contentManager.addTutorial();
}

// Expor funções no escopo global
window.authenticateVideos = authenticateVideos;
window.authenticateTutorials = authenticateTutorials;
window.addVideo = addVideo;
window.addTutorial = addTutorial;

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
  // Verificar se todos os elementos existem
  const drawBtn = document.getElementById("drawOffBtn");
  if (drawBtn) {
    drawBtn.click();
  }

  populateSelects();
  updateTexts();

  // Certificar que o canvas está configurado
  if (draw && board) {
    resizeCanvas();
  }

  // Importador real HBR2 integrado ao Quadro Tático existente.
  window.hbr2BoardReplay = new HBR2BoardReplay();
  window.hbr2BoardReplay.init();
  document.getElementById('replayTimelineMount')?.appendChild(document.getElementById('replayTimelineRow'));
  document.getElementById('replayAnalysisMount')?.appendChild(document.getElementById('replayAnalysis'));
  setupRoomCollaboration();

  // Inicializar ContentManager
  contentManager = new ContentManager();
  window.contentManager = contentManager; // Tornar acessível globalmente

  // Rastrear visita após carregamento
  setTimeout(() => {
    statsTracker.trackVisit();
  }, 100);
});
