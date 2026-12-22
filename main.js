import { createRoom, joinRoom, getRoomCodeFromUrl } from './src/collaboration/firebase-rooms.js';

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
  loadPublicPosts('video', 'publicVideosList');
  // Tutoriais públicos
  loadPublicPosts('tutorial', 'publicTutorialsList');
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
  pt:{title:"🎬 Replay HBR2 no Quadro Tático",hint:"Importe um arquivo .hbr2 para posicionar jogadores e bola neste mesmo campo.",import:"⬆ Importar .hbr2",importTab:"Importar Replay",close:"Fechar replay",restore:"Restaurar posições do frame",speed:"Velocidade",players:"Jogadores",events:"Eventos — clique para ir ao momento",footnote:"Os movimentos vêm dos frames gravados. Pause para arrastar marcadores e desenhar no campo."},
  en:{title:"🎬 HBR2 replay on the Tactical Board",hint:"Import an .hbr2 file to place its players and ball on this same pitch.",import:"⬆ Import .hbr2",importTab:"Import Replay",close:"Close replay",restore:"Restore frame positions",speed:"Speed",players:"Players",events:"Events — select one to jump to it",footnote:"Movement comes from recorded frames. Pause to drag markers and draw on the pitch."},
  tr:{title:"🎬 HBR2 tekrarı Taktik Tahtada",hint:"Oyuncuları ve topu aynı sahada görüntülemek için .hbr2 dosyası yükleyin.",import:"⬆ .hbr2 yükle",importTab:"Replay yükle",close:"Replay'i kapat",restore:"Kare konumlarını geri yükle",speed:"Hız",players:"Oyuncular",events:"Olaylar — ilgili ana gitmek için seçin",footnote:"Oynatma, kaydedilmiş konumları kullanır. Durdurulduğunda işaretçileri sürükleyebilirsiniz."},
  es:{title:"🎬 Replay HBR2 en el cuadro táctico",hint:"Importa un archivo .hbr2 para mostrar jugadores y balón en este mismo campo.",import:"⬆ Importar .hbr2",importTab:"Importar replay",close:"Cerrar replay",restore:"Restaurar posiciones",speed:"Velocidad",players:"Jugadores",events:"Eventos — selecciona para ir al momento",footnote:"La reproducción utiliza las posiciones grabadas. Pausa para mover marcadores y dibujar."}
};
function translateReplayDock() {
  const texts = replayTranslations[currentLang] || replayTranslations.pt;
  document.querySelectorAll('[data-replay-i18n]').forEach(el => {
    const key = el.getAttribute('data-replay-i18n');
    if (texts[key]) el.textContent = texts[key];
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
function roomSnapshot(){return{teamSize:currentTeamSize,mapType:currentMapType,redFormation:document.getElementById('redFormationSelect')?.value||'442',blueFormation:document.getElementById('blueFormationSelect')?.value||'442',players:window.hbr2BoardReplay?.analysis?[]:players.map(p=>({uid:p.uid,id:p.id,team:p.team,x:p.x,y:p.y,size:p.size})),primaryColor,secondaryColor,redShadowColor,blueShadowColor,shadowsEnabled};}
function roomPublishBoard(){if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis)roomSession.publishBoard(roomSnapshot()).catch(e=>roomSetStatus('Falha ao sincronizar quadro: '+e.message,true));}
function roomPublishSettings(){if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis)roomSession.publishSettings(roomSnapshot()).catch(e=>roomSetStatus('Falha ao sincronizar configurações: '+e.message,true));}
function roomPublishDrawing(){if(roomSession&&!applyingRemoteRoomState)roomSession.publishDrawing(draw.toDataURL('image/png')).catch(e=>roomSetStatus('Falha ao compartilhar desenho: '+e.message,true));}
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
function renderRoomDrawings(drawings,session=roomSession){
 latestRoomDrawings=drawings||{};const active=new Set();
 Object.entries(latestRoomDrawings).forEach(([uid,record])=>{
  if(!record?.dataUrl||uid===session?.uid)return;active.add(uid);let layer=remoteRoomDrawingLayers.get(uid);
  if(!layer){layer=document.createElement('canvas');layer.className='room-remote-drawing';layer.dataset.roomMember=uid;board.insertBefore(layer,playersLayer);remoteRoomDrawingLayers.set(uid,layer);}
  const stamp=String(record.updatedAt||'')+'|'+draw.width+'x'+draw.height;if(layer.dataset.updatedAt===stamp)return;layer.dataset.updatedAt=stamp;layer.width=draw.width;layer.height=draw.height;
  const ctx=layer.getContext('2d');ctx.clearRect(0,0,layer.width,layer.height);const img=new Image();img.onload=()=>{if(layer.isConnected)ctx.drawImage(img,0,0,layer.width,layer.height);};img.src=record.dataUrl;
 });
 for(const [uid,layer] of remoteRoomDrawingLayers)if(!active.has(uid)){layer.remove();remoteRoomDrawingLayers.delete(uid);}
}
function clearRoomDrawingLayers(){for(const layer of remoteRoomDrawingLayers.values())layer.remove();remoteRoomDrawingLayers.clear();latestRoomDrawings={};}
function renderRoomMembers(members){const list=document.getElementById('roomParticipants');list.replaceChildren();(members||[]).forEach(m=>{const li=document.createElement('li');li.className=m.online?'online':'offline';li.textContent=m.name+(m.isHost?' · Host':'')+(m.online?' · Online':' · Offline');list.appendChild(li);});}
function renderRoomChat(messages){const list=document.getElementById('roomMessages');list.replaceChildren();(messages||[]).slice(-60).forEach(m=>{const row=document.createElement('div');row.className='room-message';const name=document.createElement('b');name.textContent=(m.name||'Convidado')+':';const body=document.createElement('span');body.textContent=m.text||'';row.append(name,body);list.appendChild(row);});list.scrollTop=list.scrollHeight;}
function roomCallbacks(){return{
 onBoardState:(s,session)=>applyRemoteRoomState(s,session),onMembers:renderRoomMembers,onDrawings:(d,session)=>renderRoomDrawings(d,session),onChat:renderRoomChat,
 onReplayFile:(record,session)=>{const replay=window.hbr2BoardReplay,key=[record.uploadedBy,record.uploadedAt,record.size,record.name].join(':');if(!replay||replay.sharedReplayKey===key||(record.uploadedBy===session.uid&&replay.currentFile))return;try{replay.sharedReplayKey=key;replay.loadFile(session.fileFromRecord(record),{fromRoom:true});roomSetStatus('Replay compartilhado está sendo carregado.');}catch(e){roomSetStatus('Não foi possível abrir o replay: '+e.message,true);}},
 onReplayState:s=>{const replay=window.hbr2BoardReplay;if(!replay)return;replay.pendingRoomReplayState=s;if(replay.analysis||s.closed)replay.applyRemoteReplayState(s);}
};}
async function attachRoomSession(session){roomSession=session;document.getElementById('activeRoomPanel').hidden=false;document.getElementById('roomCodeText').textContent=session.code;const url=new URL(location.href);url.searchParams.set('room',session.code);document.getElementById('roomInviteLink').value=url.toString();document.getElementById('roomCodeInput').value=session.code;document.getElementById('createRoomButton').disabled=true;document.getElementById('joinRoomButton').disabled=true;await session.publishDrawing(draw.toDataURL('image/png'));if(window.hbr2BoardReplay?.analysis&&window.hbr2BoardReplay?.currentFile)session.publishReplayFile(window.hbr2BoardReplay.currentFile).catch(e=>roomSetStatus(e.message,true));roomSetStatus('Conectado à sala '+session.code+'. O quadro está sendo compartilhado.');}
async function leaveCollaborativeRoom(){const replay=window.hbr2BoardReplay;if(replay?.roomSyncTimer){clearInterval(replay.roomSyncTimer);replay.roomSyncTimer=null;}if(roomSession)await roomSession.leave();roomSession=null;clearRoomDrawingLayers();document.getElementById('activeRoomPanel').hidden=true;document.getElementById('createRoomButton').disabled=false;document.getElementById('joinRoomButton').disabled=false;const url=new URL(location.href);url.searchParams.delete('room');history.replaceState({},'',url);roomSetStatus('Você saiu da sala. O quadro continua disponível localmente.');}
function setupRoomCollaboration(){
 const name=document.getElementById('roomNameInput');try{name.value=localStorage.getItem('hbr-room-name')||'';}catch(_){}
 name.addEventListener('change',()=>{try{localStorage.setItem('hbr-room-name',name.value.trim().slice(0,24));}catch(_){}});
 const inviteCode=getRoomCodeFromUrl();if(inviteCode){document.getElementById('roomCodeInput').value=inviteCode;roomSetStatus('Link de convite detectado. Informe seu nome e clique em ENTRAR.');}
 const buttons=[document.getElementById('createRoomButton'),document.getElementById('joinRoomButton')];
 document.getElementById('createRoomButton').addEventListener('click',async()=>{buttons.forEach(b=>b.disabled=true);try{await attachRoomSession(await createRoom(name.value,roomSnapshot(),roomCallbacks()));}catch(e){buttons.forEach(b=>b.disabled=false);roomSetStatus('Não foi possível criar sala: '+e.message+'. Verifique login anônimo e regras Firebase.',true);}});
 document.getElementById('joinRoomButton').addEventListener('click',async()=>{buttons.forEach(b=>b.disabled=true);try{await attachRoomSession(await joinRoom(document.getElementById('roomCodeInput').value,name.value,roomCallbacks()));}catch(e){buttons.forEach(b=>b.disabled=false);roomSetStatus('Não foi possível entrar: '+e.message+'. Confira o código e a configuração Firebase.',true);}});
 document.getElementById('copyRoomInviteButton').addEventListener('click',async()=>{const input=document.getElementById('roomInviteLink');try{await navigator.clipboard.writeText(input.value);roomSetStatus('Link copiado.');}catch(_){input.focus();input.select();roomSetStatus('Copie o link selecionado.');}});
 document.getElementById('leaveRoomButton').addEventListener('click',()=>leaveCollaborativeRoom().catch(e=>roomSetStatus(e.message,true)));
 const send=async()=>{const input=document.getElementById('roomMessageInput');if(!roomSession||!input.value.trim())return;try{await roomSession.sendChat(input.value);input.value='';}catch(e){roomSetStatus('Falha no chat: '+e.message,true);}};
 document.getElementById('sendRoomMessageButton').addEventListener('click',send);document.getElementById('roomMessageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}});
 window.addEventListener('resize',()=>{if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
}

function changeGameConfig(teamSize, mapType) {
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
  constructor() {
    this.currentTab = 'tactical';
    this.initTabs();
  }

  initTabs() {
    const tabButtons = document.querySelectorAll('.tab');
    const tabContents = document.querySelectorAll('.tab-content');

    tabButtons.forEach(button => {
      button.addEventListener('click', () => {
        if (button.id === 'replayImportTabBtn') {
          this.switchTab('tactical');
          document.getElementById('hbr2FileInput')?.click();
          return;
        }
        const tabName = button.dataset.tab;
        if (tabName) this.switchTab(tabName);
      });
    });
  }

  switchTab(tabName) {
    // Remover classe active de todas as abas
    document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    // Adicionar classe active na aba selecionada
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    document.getElementById(`${tabName}-tab`).classList.add('active');

    this.currentTab = tabName;

    // Inicializar recursos específicos da aba
    switch (tabName) {
      case 'stream':
        // Stream já é carregada via iframe, não precisa de inicialização especial
        break;
      case 'videos':
        if (!this.videosInitialized && window.contentManager) {
          window.contentManager.loadPublicVideos();
          this.videosInitialized = true;
        }
        break;
      case 'tutorials':
        if (!this.tutorialsInitialized && window.contentManager) {
          window.contentManager.loadPublicTutorials();
          this.tutorialsInitialized = true;
        }
        break;
      case 'loja':
        // Loja é estática, não precisa de inicialização
        break;
    }
  }

}

// Sistema de Reprodutor HBR2

class HBR2BoardReplay {
  constructor() {
    this.worker=null; this.analysis=null; this.frames=[]; this.frameCursor=0; this.playCursor=0;
    this.isPlaying=false; this.animationId=null; this.lastAnimationTime=0; this.speed=1;
    this.snapshot=null; this.replayPlayers=[]; this.playerByReplayId=new Map(); this.events=[];
    this.scale={halfX:420,halfY:200}; this.stadium=null; this.stadiumCanvas=null; this.resizeHandler=null; this.positionsEvery=2;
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
    if(!this.fileInput||!this.importButton) return;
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
    this.timeline.addEventListener('input',()=>{this.pause();this.setFrame(Number(this.timeline.value));});
    this.speedSelect.addEventListener('change',()=>{
      this.speed=Number(this.speedSelect.value)||1;
      if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
        this._remotePlaybackOwner=roomSession.uid;
        roomSession.publishReplayState({frameIndex:this.frameCursor,playing:this.isPlaying,speed:this.speed}).catch(error=>roomSetStatus(error.message,true));
      }
    });
    board.addEventListener('pointerdown',()=>{if(this.isPlaying)this.pause();});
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
        if(!this.analysis||!this.stadium)return;
        this.calculateScale();
        this.renderStadium();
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
    this.analysis=null;this.frames=[];this.events=[];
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
    this.frameCursor=0;this.playCursor=0;this.buildReplayEvents();this.captureBoard();this.calculateScale();
    if(this.stadium)this.renderStadium();
    this.createReplayMarkers();
    this.renderEventList();this.renderStats();
    this.timeline.max=String(this.frames.length-1);this.timeline.value='0';
    document.getElementById('replayControls').hidden=false;document.getElementById('replayAnalysis').hidden=false;
    document.getElementById('replayCloseBtn').disabled=false;
    document.getElementById('replayFileMeta').textContent=filename+' · '+(bytes/1024).toFixed(1)+' KB · HBR2 v'+data.header.version+' · '+this.formatTime(data.totalFrames/60)+' · '+this.frames.length.toLocaleString()+' frames';
    document.getElementById('replayTotalTime').textContent=this.formatTime(data.totalFrames/60);
    this.setStatus(this.stadium?'Replay carregado com o estádio original e posições reais. Pause para analisar e desenhar.':'Replay carregado com posições reais; este arquivo não forneceu geometria completa do estádio.');
    this.setFrame(0);
  }
  captureBoard() {
    if(this.snapshot)return;
    this.snapshot={players:players.slice(),backgroundImage:board.style.backgroundImage,backgroundColor:board.style.backgroundColor,
      teamSizeDisabled:document.getElementById('teamSizeSelect').disabled,mapTypeDisabled:document.getElementById('mapTypeSelect').disabled};
    document.getElementById('teamSizeSelect').disabled=true;document.getElementById('mapTypeSelect').disabled=true;
  }
  createMarker(p,label,title) {
    const el=document.createElement('div');el.className='player replay-marker '+p.team;
    el.title=title||[p.name,p.country,p.team].filter(Boolean).join(' · ')||label;el.dataset.uid=String(p.uid);
    if(p.country)el.dataset.country=String(p.country);
    const glyph=document.createElement('span');glyph.className='replay-marker-glyph';glyph.textContent=label||'●';el.appendChild(glyph);
    if(!p.isBall&&p.name){
      const nameTag=document.createElement('span');nameTag.className='replay-player-name';nameTag.textContent=p.name;el.appendChild(nameTag);
    }
    if(p.color)el.style.backgroundColor=p.color;
    el.style.setProperty('--size',(p.size||28)+'px');p.el=el;playersLayer.appendChild(el);
  }
  createReplayMarkers() {
    playersLayer.innerHTML='';this.playerByReplayId.clear();
    const entries=this.analysis.playerEntries||[],teamByName=new Map();
    (this.analysis.matches||[]).forEach(m=>{
      (m.redTeam||[]).forEach(name=>{if(!teamByName.has(name))teamByName.set(name,'red');});
      (m.blueTeam||[]).forEach(name=>{if(!teamByName.has(name))teamByName.set(name,'blue');});
    });
    const teamById=new Map((this.analysis.playersAtEnd||[]).map(p=>[
      String(p.id),p.team==='Blue'?'blue':(p.team==='Red'?'red':'spectator')
    ]));
    const pxPerUnit=Math.min(board.clientWidth/(2*this.scale.halfX),board.clientHeight/(2*this.scale.halfY));
    const recordedPlayerRadius=Number(this.stadium&&this.stadium.playerPhysics&&this.stadium.playerPhysics.radius);
    const size=Number.isFinite(recordedPlayerRadius)&&recordedPlayerRadius>0?Math.max(18,Math.min(34,recordedPlayerRadius*2*pxPerUnit)):(entries.length>12?22:28);
    this.replayPlayers=entries.map(entry=>{
      const name=entry.name||('Player '+entry.id),team=teamByName.get(name)||(entry.team==='Red'?'red':(entry.team==='Blue'?'blue':teamById.get(String(entry.id))))||'spectator';
      const number=entry.number===null||entry.number===undefined?null:Number(entry.number);
      return {uid:entry.id,replayId:String(entry.id),name,country:entry.country||'',number:Number.isFinite(number)?number:null,id:'●',team,x:.5,y:.5,size,isBall:false};
    });
    this.replayPlayers.forEach(p=>{this.playerByReplayId.set(p.replayId,p);this.createMarker(p,p.number===null?'●':String(p.number),p.name);});
    const ballPhysics=this.stadium&&this.stadium.ballPhysics||{};
    const recordedBallRadius=Number(ballPhysics.radius);
    const ballSize=Number.isFinite(recordedBallRadius)&&recordedBallRadius>0?Math.max(8,Math.min(24,recordedBallRadius*2*pxPerUnit)):12;
    const ballColor=ballPhysics.color&&ballPhysics.color!=='transparent'?'#'+String(ballPhysics.color).replace(/^#/,'').padStart(6,'0'):'#f4f4f5';
    this.ballPlayer={uid:'replay-ball',replayId:'ball',name:'Bola',id:'',team:'ball',x:.5,y:.5,size:ballSize,isBall:true,color:ballColor};
    this.createMarker(this.ballPlayer,'●','Bola');players=[...this.replayPlayers,this.ballPlayer];placePlayers();
  }
  renderStadium() {
    if(!this.stadium)return;
    if(!this.stadiumCanvas){
      const canvas=document.createElement('canvas');canvas.className='replay-stadium-layer';
      canvas.style.position='absolute';canvas.style.inset='0';canvas.style.width='100%';canvas.style.height='100%';
      canvas.style.zIndex='0';canvas.style.pointerEvents='none';
      board.insertBefore(canvas,board.firstChild);this.stadiumCanvas=canvas;
    }
    board.style.backgroundImage='none';
    const rect=board.getBoundingClientRect(),width=Math.max(1,rect.width),height=Math.max(1,rect.height);
    const dpr=Math.min(2,window.devicePixelRatio||1);
    this.stadiumCanvas.width=Math.round(width*dpr);this.stadiumCanvas.height=Math.round(height*dpr);
    const ctx=this.stadiumCanvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const stadium=this.stadium,bg=stadium.bg||{};
    const halfX=Math.max(1,this.scale.halfX||Number(stadium.width)||420);
    const halfY=Math.max(1,this.scale.halfY||Number(stadium.height)||200);
    const worldWidth=2*halfX,worldHeight=2*halfY;
    const px=Math.max(.01,Math.min((width-24)/worldWidth,(height-24)/worldHeight));
    const ox=width/2,oy=height/2;
    const color=(value,fallback)=>{
      if(value===null||value===undefined||value===''||String(value).toLowerCase()==='transparent')return fallback;
      const raw=String(value).replace(/^#/,'');
      return /^[0-9a-f]{3,8}$/i.test(raw)?'#'+raw.padStart(6,'0'):fallback;
    };
    const bgRawWidth=Math.max(0,Number(bg.width)||halfX),bgRawHeight=Math.max(0,Number(bg.height)||halfY);
    const bgHalfWidth=bgRawWidth>halfX*1.4?bgRawWidth/2:bgRawWidth;
    const bgHalfHeight=bgRawHeight>halfY*1.4?bgRawHeight/2:bgRawHeight;
    const bgWidth=2*bgHalfWidth,bgHeight=2*bgHalfHeight;
    const left=ox-bgWidth*px/2,top=oy-bgHeight*px/2,fieldWidth=bgWidth*px,fieldHeight=bgHeight*px;
    const bgColor=color(bg.color,'#252a31');
    ctx.fillStyle=bgColor;ctx.fillRect(0,0,width,height);
    const fieldSurface=bg.type==='grass'?'#5f8f50':(bg.type==='hockey'?'#e7edf2':null);
    const fieldLine=bg.type==='hockey'?'#E9CC6E':'#C7E6BD';
    if(fieldSurface){
      const corner=Math.max(0,Math.min(Number(bg.cornerRadius)||0,Math.min(bgHalfWidth,bgHalfHeight)))*px;
      ctx.beginPath();
      if(typeof ctx.roundRect==='function')ctx.roundRect(left,top,fieldWidth,fieldHeight,corner);
      else{
        ctx.moveTo(left+corner,top);ctx.lineTo(left+fieldWidth-corner,top);
        ctx.quadraticCurveTo(left+fieldWidth,top,left+fieldWidth,top+corner);
        ctx.lineTo(left+fieldWidth,top+fieldHeight-corner);
        ctx.quadraticCurveTo(left+fieldWidth,top+fieldHeight,left+fieldWidth-corner,top+fieldHeight);
        ctx.lineTo(left+corner,top+fieldHeight);
        ctx.quadraticCurveTo(left,top+fieldHeight,left,top+fieldHeight-corner);
        ctx.lineTo(left,top+corner);ctx.quadraticCurveTo(left,top,left+corner,top);ctx.closePath();
      }
      ctx.fillStyle=fieldSurface;ctx.fill();
      ctx.strokeStyle=fieldLine;ctx.lineWidth=Math.max(1,2*px);ctx.stroke();
      ctx.beginPath();ctx.setLineDash(bg.type==='hockey'?[12*px,12*px]:[]);
      ctx.moveTo(ox,top);ctx.lineTo(ox,top+fieldHeight);
      const kickoffRadius=Math.max(0,Number(bg.kickOffRadius)||0)*px;
      if(kickoffRadius>0)ctx.moveTo(ox+kickoffRadius,oy),ctx.arc(ox,oy,kickoffRadius,0,Math.PI*2);
      ctx.stroke();ctx.setLineDash([]);
    }
    const point=(x,y)=>[ox+(Number(x)||0)*px,oy+(Number(y)||0)*px];
    const vertices=stadium.vertexes||[];
    ctx.lineCap='round';ctx.lineJoin='round';
    (stadium.segments||[]).forEach(segment=>{
      if(segment.vis===false)return;
      const a=vertices[Number(segment.v0)],b=vertices[Number(segment.v1)];
      if(!a||!b)return;
      const [x1,y1]=point(a.x,a.y),[x2,y2]=point(b.x,b.y);
      ctx.beginPath();ctx.moveTo(x1,y1);
      const center=segment.center,radius=Number(segment.radius);
      if(Array.isArray(center)&&Number.isFinite(center[0])&&Number.isFinite(center[1])&&Number.isFinite(radius)&&radius>0&&Number.isFinite(Number(segment.curveF))){
        const [cx,cy]=point(center[0],center[1]);
        ctx.arc(cx,cy,radius*px,Math.atan2(y1-cy,x1-cx),Math.atan2(y2-cy,x2-cx),false);
      }else ctx.lineTo(x2,y2);
      ctx.strokeStyle=color(segment.color,'#eef2f7');ctx.lineWidth=Math.max(1,3*px);ctx.stroke();
    });
    (stadium.goals||[]).forEach(goal=>{
      if(!Array.isArray(goal.p0)||!Array.isArray(goal.p1))return;
      const [x1,y1]=point(goal.p0[0],goal.p0[1]),[x2,y2]=point(goal.p1[0],goal.p1[1]);
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
      ctx.strokeStyle='#f8fafc';ctx.lineWidth=Math.max(2,3*px);ctx.stroke();
    });
    (stadium.joints||[]).forEach(joint=>{
      const discs=stadium.discs||[],a=discs[Number(joint.d0)-1],b=discs[Number(joint.d1)-1];
      if(!a||!b||!Array.isArray(a.pos)||!Array.isArray(b.pos)||joint.color==='transparent')return;
      const [x1,y1]=point(a.pos[0],a.pos[1]),[x2,y2]=point(b.pos[0],b.pos[1]);
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);
      ctx.strokeStyle=color(joint.color,'#fff');ctx.lineWidth=Math.max(1,2*px);ctx.stroke();
    });
    (stadium.discs||[]).forEach(disc=>{
      if(!Array.isArray(disc.pos)||Number(disc.radius)<0)return;
      const [x,y]=point(disc.pos[0],disc.pos[1]),radius=Math.max(1,(Number(disc.radius)||5)*px);
      ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
      if(disc.color!=='transparent'){ctx.fillStyle=color(disc.color,'#d1d5db');ctx.fill();}
      ctx.strokeStyle='#000';ctx.lineWidth=Math.max(1,1.5*px);ctx.stroke();
    });
  }
  calculateScale() {
    let maxX=0,maxY=0;
    this.frames.forEach(frame=>{
      if(frame.ball){maxX=Math.max(maxX,Math.abs(frame.ball[0]||0));maxY=Math.max(maxY,Math.abs(frame.ball[1]||0));}
      (frame.players||[]).forEach(p=>{maxX=Math.max(maxX,Math.abs(p[1]||0));maxY=Math.max(maxY,Math.abs(p[2]||0));});
    });
    const stadium=this.stadium||(this.analysis.matches||[]).map(m=>m.stadiumSummary||m.stadium).find(Boolean)||{};
    const w=Number(stadium.width||0),h=Number(stadium.height||0);
    this.scale.halfX=Math.max(1,w?(w>maxX*1.4?w/2:w):maxX*1.08||420);
    this.scale.halfY=Math.max(1,h?(h>maxY*1.4?h/2:h):maxY*1.08||200);
  }
  toBoardPosition(x,y) {
    const edge=.035;
    return {x:Math.max(edge,Math.min(1-edge,.5+x/(2*this.scale.halfX))),
      y:Math.max(edge,Math.min(1-edge,.5+y/(2*this.scale.halfY)))};
  }
  applyFrame(index) {
    const frame=this.frames[Math.max(0,Math.min(this.frames.length-1,index))];if(!frame)return;
    const positions=new Map((frame.players||[]).map(row=>[String(row[0]),row]));
    this.replayPlayers.forEach(p=>{
      const point=positions.get(p.replayId);
      if(!point||!Number.isFinite(point[1])||!Number.isFinite(point[2])){p.el.hidden=true;return;}
      p.el.hidden=false;
      const recordedTeam=point[3]==='Red'?'red':(point[3]==='Blue'?'blue':'spectator');
      if(p.team!==recordedTeam){
        p.team=recordedTeam;p.el.classList.remove('red','blue','spectator');p.el.classList.add(recordedTeam);
      }
      const pos=this.toBoardPosition(point[1],point[2]);p.x=pos.x;p.y=pos.y;
    });
    if(frame.ball&&Number.isFinite(frame.ball[0])&&Number.isFinite(frame.ball[1])){
      this.ballPlayer.el.hidden=false;const pos=this.toBoardPosition(frame.ball[0],frame.ball[1]);this.ballPlayer.x=pos.x;this.ballPlayer.y=pos.y;
    }else this.ballPlayer.el.hidden=true;
    this.applyRecordedTeamColors(frame.tick||0);
    placePlayers();
  }
  applyRecordedTeamColors(tick) {
    const events=this.analysis&&this.analysis.teamColorEvents||[];
    let active=null;
    for(const change of events){if(Number(change.tick||0)>tick)break;active=change.teams||null;}
    const hex=value=>'#'+(Number(value)>>>0).toString(16).padStart(6,'0').slice(-6);
    this.replayPlayers.forEach(player=>{
      const el=player.el,team=active&&active[player.team];
      if(!team||!Array.isArray(team.colors)||!team.colors.length){el.style.background='';el.style.color='';return;}
      const colors=team.colors.map(hex);
      if(colors.length===1)el.style.background=colors[0];
      else{
        const stops=colors.map((value,index)=>{
          const start=(100*index/colors.length).toFixed(2),end=(100*(index+1)/colors.length).toFixed(2);
          return value+' '+start+'%, '+value+' '+end+'%';
        }).join(', ');
        el.style.background='linear-gradient('+(90+(Number(team.angle)||0)*180/128)+'deg, '+stops+')';
      }
      el.style.color=hex(team.textColor);
    });
  }
  setFrame(index,fromPlayback=false) {
    if(!this.frames.length)return;
    this.frameCursor=Math.max(0,Math.min(this.frames.length-1,Math.round(index)));
    if(!fromPlayback)this.playCursor=this.frameCursor;
    this.applyFrame(this.frameCursor);
    const frame=this.frames[this.frameCursor];this.timeline.value=String(this.frameCursor);
    document.getElementById('replayCurrentTime').textContent=this.formatTime((frame.tick||0)/60);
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
    const goals=(this.analysis.goalTimes||[]).map(g=>({type:'goal',tick:Number(g.replayTick||0),player:g.player||'',data:g}));
    const shots=(this.analysis.shots||[]).map(s=>({type:'shot',tick:Number(s.tick||0),player:s.player||'',data:s}));
    this.events=[...goals,...shots].sort((a,b)=>a.tick-b.tick);
  }
  renderEventList() {
    const list=document.getElementById('replayEventList');list.replaceChildren();
    if(!this.events.length){const p=document.createElement('p');p.className='replay-footnote';p.textContent=currentLang==='en'?'No goals or shots detected.':'Nenhum gol ou chute detectado.';list.appendChild(p);return;}
    this.events.forEach(event=>{
      const button=document.createElement('button');button.type='button';
      button.className='replay-event-button '+event.type;
      const label=event.type==='goal'?(currentLang==='en'?'GOAL':'GOL'):(currentLang==='en'?'SHOT':'CHUTE');
      button.textContent=label+' · '+(event.player||(currentLang==='en'?'Unknown player':'Jogador não identificado'))+' · '+this.formatTime(event.tick/60);
      button.addEventListener('click',()=>{this.pause();this.setFrame(this.findFrameByTick(event.tick));});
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
    cards.replaceChildren();tableWrap.replaceChildren();
    (this.analysis.matches||[]).forEach((m,index)=>{
      const total=(m.possRed||0)+(m.possBlue||0),red=total?Math.round(100*m.possRed/total):0,blue=total?100-red:0;
      const values=[
        [currentLang==='en'?'Match':'Partida',String(index+1)],
        ['Placar',String(m.scoreRed||0)+' × '+String(m.scoreBlue||0)],
        ['Chutes',String(m.shotsRed||0)+' × '+String(m.shotsBlue||0)],
        ['Passes',String(m.passesRed||0)+' × '+String(m.passesBlue||0)],
        ['Posse',red+'% × '+blue+'%'],
        ['Kicks',String(m.kicksRed||0)+' × '+String(m.kicksBlue||0)]
      ];
      values.forEach(([label,value])=>{const card=document.createElement('div');card.className='replay-stat-card';const b=document.createElement('b');b.textContent=value;const s=document.createElement('span');s.textContent=label;card.append(b,s);cards.appendChild(card);});
      if(index===0){
        const table=document.createElement('table');table.className='replay-table';
        const head=document.createElement('tr');
        ['Jogador','Equipe','Gols','Assist.','Kicks'].forEach(t=>{const th=document.createElement('th');th.textContent=t;head.appendChild(th);});
        table.appendChild(head);
        (m.player||[]).forEach(p=>{const row=document.createElement('tr');[p.nick||'',p.team||'',p.goals||0,p.assists||0,p.kicks||0].forEach(v=>{const td=document.createElement('td');td.textContent=String(v);row.appendChild(td);});table.appendChild(row);});
        if(m.spaceMode){const row=document.createElement('tr');const td=document.createElement('td');td.colSpan=5;td.textContent='Toques na bola registrados: '+(m.touches||[]).length;row.appendChild(td);table.appendChild(row);}
        tableWrap.appendChild(table);
      }
    });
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
    this.restoreBoard();document.getElementById('replayControls').hidden=true;document.getElementById('replayAnalysis').hidden=true;
    this.closeButton.disabled=true;this.finishProgress();this.setStatus('Replay fechado. O quadro tático original foi restaurado.');
  }
  restoreBoard() {
    if(!this.snapshot)return;
    playersLayer.innerHTML='';players=this.snapshot.players;
    players.forEach(p=>{if(p.el)playersLayer.appendChild(p.el);});
    if(this.stadiumCanvas){this.stadiumCanvas.remove();this.stadiumCanvas=null;}
    board.style.backgroundImage=this.snapshot.backgroundImage;board.style.backgroundColor=this.snapshot.backgroundColor||'';
    this.stadium=null;
    document.getElementById('teamSizeSelect').disabled=this.snapshot.teamSizeDisabled;
    document.getElementById('mapTypeSelect').disabled=this.snapshot.mapTypeDisabled;
    placePlayers();this.snapshot=null;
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
  setupRoomCollaboration();

  // Inicializar ContentManager
  contentManager = new ContentManager();
  window.contentManager = contentManager; // Tornar acessível globalmente

  // Rastrear visita após carregamento
  setTimeout(() => {
    statsTracker.trackVisit();
  }, 100);
});
