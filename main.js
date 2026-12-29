import { createRoom, joinRoom, getRoomCodeFromUrl, createPixDonation, getPixDonationStatus } from './src/collaboration/rooms.js';
import jojoLogoUrl from './LOGO JOJOS.png';

const jojoBrandImage = new Image();
jojoBrandImage.decoding = 'async';
jojoBrandImage.src = jojoLogoUrl;
for (const icon of document.querySelectorAll('#site-favicon, #site-apple-icon')) {
  icon.href = jojoLogoUrl;
  if (icon.id === 'site-favicon') icon.type = 'image/png';
}
async function ensureJojoBrandImage() {
  if (jojoBrandImage.complete) {
    if (jojoBrandImage.naturalWidth > 0) return jojoBrandImage;
    throw new Error('A logo JOJO não carregou para a marca d’água.');
  }
  await new Promise((resolve, reject) => {
    jojoBrandImage.addEventListener('load', resolve, { once: true });
    jojoBrandImage.addEventListener('error', () => reject(new Error('A logo JOJO não carregou para a marca d’água.')), { once: true });
  });
  return jojoBrandImage;
}
import { createReplayViewTransform, worldToNormalizedPosition, worldToCanvasPoint } from './src/replay/render/geometry.js';
import { encodeGifFrames } from './src/replay/gif-encoder.js';
import { ReplayAnnotationController } from './src/replay/annotations/controller.js';
import { cloneReplayAnnotations } from './src/replay/annotations/model.js';
import { deleteReplayGalleryItem, getReplayGalleryItem, listReplayGallery, saveReplayGalleryItem, updateReplayGalleryItem } from './src/replay/annotations/storage.js';
import { formatClipTime, parseClipTime } from './src/replay/clip-time.js';
import { selectActiveReplayPlayers } from './src/replay/active-roster.js';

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
      backgroundImage: '/assets/stadium-futsal.png',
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
      backgroundImage: '/assets/stadium-bigeasy.png',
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
      backgroundImage: '/assets/stadium-4x4.png',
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
      backgroundImage: '/assets/stadium-bigeasy.png',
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
      backgroundImage: '/assets/stadium-7x7.png',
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
      backgroundImage: '/assets/stadium-11x11.png',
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
      backgroundImage: '/assets/stadium-soccer.png',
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
  }

  async updateGlobalCounter() {
    const counterDisplay = document.getElementById('counterDisplay');
    if (!counterDisplay) return;
    try {
  // POST para incrementar via proxy Netlify (evita CORS)
  const response = await fetch('/.netlify/functions/gSheetsAnalytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(9500),
        cache: 'no-store'
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.count !== undefined) {
          counterDisplay.textContent = data.count.toLocaleString();
        } else {
          counterDisplay.textContent = '—';
        }
      } else {
        counterDisplay.textContent = '—';
      }
    } catch (err) {
      // Fallback: contador local baseado em sessionStorage
      counterDisplay.textContent = '—';
      // A contagem é best-effort e nunca participa do carregamento da interface.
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
const startVisitorCounterAfterLoad = () => {
  window.setTimeout(() => { statsTracker.updateGlobalCounter(); }, 0);
};
if (document.readyState === 'complete') startVisitorCounterAfterLoad();
else window.addEventListener('load', startVisitorCounterAfterLoad, { once: true });

const twitchEmbed = document.querySelector('.stream-embed');
if (twitchEmbed) {
  const twitchUrl = new URL('https://player.twitch.tv/');
  twitchUrl.searchParams.set('channel', 'jphmdx');
  twitchUrl.searchParams.append('parent', window.location.hostname);
  twitchUrl.searchParams.append('parent', 'tacticalboardhaxball.netlify.app');
  twitchUrl.searchParams.set('muted', 'false');
  twitchEmbed.loading = 'lazy';
  let twitchStarted = false;
  const startTwitchWhenVisible = () => {
    if (twitchStarted) return;
    twitchStarted = true;
    let loaded = false;
    const timeout = window.setTimeout(() => {
      if (!loaded) {
        twitchEmbed.src = 'about:blank';
        twitchEmbed.dataset.loadState = 'timeout';
      }
    }, 8000);
    twitchEmbed.addEventListener('load', () => {
      loaded = true;
      clearTimeout(timeout);
      twitchEmbed.dataset.loadState = 'loaded';
    }, { once: true });
    twitchEmbed.src = twitchUrl.toString();
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        startTwitchWhenVisible();
      }
    }, { rootMargin: '180px' });
    observer.observe(twitchEmbed);
  } else {
    window.addEventListener('load', startTwitchWhenVisible, { once: true });
  }
}

const board = document.getElementById("board");
const draw = document.getElementById("drawLayer");
const playersLayer = document.getElementById("players");

// Verificar se os elementos existem
if (!board || !draw || !playersLayer) {
  console.error('Elementos HTML não encontrados!', { board, draw, playersLayer });
}

const ctx = draw?.getContext("2d");
let mode = 'free';
let drawing = false;
let erasing = false;
let last = null;
let startPos = null;
let history = [];
const maxHistory = 10;
let currentLang = (new URLSearchParams(location.search).get('lang')||'').slice(0,2) || 'pt';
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
let shadowsEnabled = false;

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
    discordMessage: "Discord",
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
    toggleShadowBtn: "Sombra"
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
    toggleShadowBtn: "Shadow"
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
    toggleShadowBtn: "Gölge"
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
    toggleShadowBtn: "Sombra"
  }
};


const replayTranslations = {
 pt:{boardTab:"Quadro Tático",streamTab:"Twitch",replaysTab:"Replays",newOption:"NOVA OPÇÃO",videosTab:"YouTube",title:"Sala de Replays",hint:"Crie ou entre em uma sala para conversar, desenhar e assistir a replays HBR2 juntos.",import:"⬆ Importar .hbr2",importTab:"Replays",close:"Fechar replay",restore:"Restaurar posições do frame",speed:"Velocidade",players:"Jogadores",events:"Eventos — clique para ir ao momento",footnote:"Os movimentos vêm dos frames gravados. Pause para analisar e desenhar no campo.",roomTitle:"Sala compartilhada",roomHint:"Crie uma sala e convide outras pessoas pelo link ou código.",namePlaceholder:"Seu nome",codePlaceholder:"Código da sala",create:"CRIAR SALA",join:"ENTRAR",roomStatus:"Crie uma sala ou entre com um código de convite.",permissionNotice:"Somente visualização: o dono da sala precisa liberar sua permissão para desenhar.",invite:"Convite",copy:"Copiar convite",leave:"Sair da sala",participants:"Participantes",chat:"Chat da sala",messagePlaceholder:"Escreva uma mensagem...",send:"Enviar",owner:"Dono",online:"Online",offline:"Offline",canDraw:"Pode desenhar",viewOnly:"Somente visualizar",allowDraw:"Liberar desenho",revokeDraw:"Retirar desenho",creating:"Criando sala...",joining:"Entrando na sala...",createError:"Não foi possível criar a sala: ",joinError:"Não foi possível entrar na sala: ",inviteDetected:"Convite detectado. Informe seu nome e entre na sala.",connected:"Conectado à sala ",left:"Você saiu da sala. O quadro continua disponível localmente.",copied:"Link do convite copiado.",drawBlocked:"O dono da sala ainda não liberou sua permissão para desenhar.",permissionGranted:"Permissão de desenho liberada.",permissionRevoked:"Permissão de desenho retirada.",replayLoaded:"Replay compartilhado carregado na sala.",replayShared:"Replay carregado e compartilhado com a sala.",replayNotShared:"Replay local carregado, mas não foi possível compartilhar: ",videoTitle:"Canal do YouTube JOJO Haxball",videoText:"Assista aos vídeos no canal oficial do JOJO Haxball.",videoLink:"ABRIR CANAL NO YOUTUBE",connectTitle:"Conectar tempos desta gravação",connectHint:"Um arquivo HBR2 pode conter dois tempos registrados como partidas separadas.",firstHalf:"Primeiro tempo",secondHalf:"Segundo tempo",connect:"Conectar partidas",disconnect:"Desconectar",movement:"Movimentação",goals:"Gols",shots:"Chutes ao gol",kicks:"Kicks",passes:"Passes",zoomIn:"＋ Zoom",zoomOut:"－ Zoom"},
 en:{boardTab:"Tactical Board",streamTab:"Twitch",replaysTab:"Replays",newOption:"NEW OPTION",videosTab:"YouTube",title:"Replay Room",hint:"Create or join a room to chat, draw and watch HBR2 replays together.",import:"⬆ Import .hbr2",importTab:"Replays",close:"Close replay",restore:"Restore frame positions",speed:"Speed",players:"Players",events:"Events — select one to jump to it",footnote:"Movement comes from recorded frames. Pause to analyse and draw on the pitch.",roomTitle:"Shared room",roomHint:"Create a room and invite others with its link or code.",namePlaceholder:"Your name",codePlaceholder:"Room code",create:"CREATE ROOM",join:"JOIN",roomStatus:"Create a room or join with an invite code.",permissionNotice:"View only: the room owner must grant you drawing permission.",invite:"Invite",copy:"Copy invite",leave:"Leave room",participants:"Participants",chat:"Room chat",messagePlaceholder:"Write a message...",send:"Send",owner:"Owner",online:"Online",offline:"Offline",canDraw:"Can draw",viewOnly:"View only",allowDraw:"Allow drawing",revokeDraw:"Remove drawing access",creating:"Creating room...",joining:"Joining room...",createError:"Could not create the room: ",joinError:"Could not join the room: ",inviteDetected:"Invite detected. Enter your name and join the room.",connected:"Connected to room ",left:"You left the room. The board is still available locally.",copied:"Invite link copied.",drawBlocked:"The room owner has not granted you permission to draw yet.",permissionGranted:"Drawing permission granted.",permissionRevoked:"Drawing permission removed.",replayLoaded:"Shared replay loaded in the room.",replayShared:"Replay loaded and shared with the room.",replayNotShared:"Replay loaded locally, but could not be shared: ",videoTitle:"JOJO Haxball YouTube Channel",videoText:"Watch JOJO Haxball videos on our official channel.",videoLink:"OPEN YOUTUBE CHANNEL",connectTitle:"Connect periods from this replay",connectHint:"One HBR2 file can contain two periods recorded as separate matches.",firstHalf:"First period",secondHalf:"Second period",connect:"Connect matches",disconnect:"Disconnect",movement:"Movement",goals:"Goals",shots:"Shots on goal",kicks:"Kicks",passes:"Passes",zoomIn:"＋ Zoom",zoomOut:"－ Zoom"},
 tr:{boardTab:"Taktik Tahtası",streamTab:"Twitch",replaysTab:"Tekrarlar",newOption:"YENİ SEÇENEK",videosTab:"YouTube",title:"Tekrar Odası",hint:"Birlikte sohbet etmek, çizim yapmak ve HBR2 tekrarlarını izlemek için oda oluşturun veya katılın.",import:"⬆ .hbr2 yükle",importTab:"Tekrarlar",close:"Tekrarı kapat",restore:"Kare konumlarını geri yükle",speed:"Hız",players:"Oyuncular",events:"Olaylar — ilgili ana gitmek için seçin",footnote:"Hareketler kaydedilmiş karelerden gelir. Sahada analiz ve çizim yapmak için duraklatın.",roomTitle:"Paylaşımlı oda",roomHint:"Bir oda oluşturun ve bağlantı veya kod ile başkalarını davet edin.",namePlaceholder:"Adınız",codePlaceholder:"Oda kodu",create:"ODA OLUŞTUR",join:"KATIL",roomStatus:"Bir oda oluşturun veya davet koduyla katılın.",permissionNotice:"Salt görüntüleme: çizim izni için oda sahibinin size izin vermesi gerekir.",invite:"Davet",copy:"Daveti kopyala",leave:"Odadan ayrıl",participants:"Katılımcılar",chat:"Oda sohbeti",messagePlaceholder:"Mesaj yazın...",send:"Gönder",owner:"Sahip",online:"Çevrimiçi",offline:"Çevrimdışı",canDraw:"Çizim yapabilir",viewOnly:"Salt görüntüleme",allowDraw:"Çizime izin ver",revokeDraw:"Çizim iznini kaldır",creating:"Oda oluşturuluyor...",joining:"Odaya katılınıyor...",createError:"Oda oluşturulamadı: ",joinError:"Odaya katılınamadı: ",inviteDetected:"Davet bulundu. Adınızı girip odaya katılın.",connected:"Odaya bağlandı: ",left:"Odadan ayrıldınız. Tahta yerel olarak kullanılabilir.",copied:"Davet bağlantısı kopyalandı.",drawBlocked:"Oda sahibi henüz çizim izni vermedi.",permissionGranted:"Çizim izni verildi.",permissionRevoked:"Çizim izni kaldırıldı.",replayLoaded:"Paylaşılan tekrar odaya yüklendi.",replayShared:"Tekrar yüklendi ve odayla paylaşıldı.",replayNotShared:"Tekrar yerel olarak yüklendi ancak paylaşılamadı: ",videoTitle:"JOJO Haxball YouTube Kanalı",videoText:"JOJO Haxball videolarını resmi YouTube kanalımızda izleyin.",videoLink:"YOUTUBE KANALINI AÇ",connectTitle:"Bu tekrardaki devreleri birleştir",connectHint:"Tek bir HBR2 dosyası ayrı maçlar olarak kaydedilmiş iki devre içerebilir.",firstHalf:"İlk devre",secondHalf:"İkinci devre",connect:"Maçları birleştir",disconnect:"Ayır",movement:"Hareket",goals:"Goller",shots:"Kaleyi bulan şutlar",kicks:"Kicks",passes:"Paslar",zoomIn:"＋ Yakınlaştır",zoomOut:"－ Uzaklaştır"},
 es:{boardTab:"Pizarra táctica",streamTab:"Twitch",replaysTab:"Replays",newOption:"NUEVA OPCIÓN",videosTab:"YouTube",title:"Sala de Replays",hint:"Crea o entra en una sala para chatear, dibujar y ver replays HBR2 juntos.",import:"⬆ Importar .hbr2",importTab:"Replays",close:"Cerrar replay",restore:"Restaurar posiciones del frame",speed:"Velocidad",players:"Jugadores",events:"Eventos — selecciona para ir al momento",footnote:"Los movimientos vienen de los frames grabados. Pausa para analizar y dibujar en el campo.",roomTitle:"Sala compartida",roomHint:"Crea una sala e invita a otras personas mediante el enlace o código.",namePlaceholder:"Tu nombre",codePlaceholder:"Código de la sala",create:"CREAR SALA",join:"ENTRAR",roomStatus:"Crea una sala o entra con un código de invitación.",permissionNotice:"Solo lectura: el dueño de la sala debe darte permiso para dibujar.",invite:"Invitación",copy:"Copiar invitación",leave:"Salir de la sala",participants:"Participantes",chat:"Chat de la sala",messagePlaceholder:"Escribe un mensaje...",send:"Enviar",owner:"Dueño",online:"En línea",offline:"Desconectado",canDraw:"Puede dibujar",viewOnly:"Solo lectura",allowDraw:"Permitir dibujar",revokeDraw:"Quitar permiso de dibujo",creating:"Creando sala...",joining:"Entrando en la sala...",createError:"No se pudo crear la sala: ",joinError:"No se pudo entrar en la sala: ",inviteDetected:"Invitación detectada. Escribe tu nombre y entra en la sala.",connected:"Conectado a la sala ",left:"Saliste de la sala. El tablero sigue disponible localmente.",copied:"Enlace de invitación copiado.",drawBlocked:"El dueño de la sala todavía no te ha dado permiso para dibujar.",permissionGranted:"Permiso para dibujar concedido.",permissionRevoked:"Permiso para dibujar retirado.",replayLoaded:"Replay compartido cargado en la sala.",replayShared:"Replay cargado y compartido con la sala.",replayNotShared:"Replay cargado localmente, pero no se pudo compartir: ",videoTitle:"Canal de YouTube de JOJO Haxball",videoText:"Mira los vídeos de JOJO Haxball en nuestro canal oficial de YouTube.",videoLink:"ABRIR CANAL DE YOUTUBE",connectTitle:"Conectar los tiempos de esta grabación",connectHint:"Un archivo HBR2 puede contener dos tiempos guardados como partidos separados.",firstHalf:"Primer tiempo",secondHalf:"Segundo tiempo",connect:"Conectar partidos",disconnect:"Desconectar",movement:"Movimiento",goals:"Goles",shots:"Tiros a puerta",kicks:"Kicks",passes:"Pases",zoomIn:"＋ Zoom",zoomOut:"－ Zoom"}
};
Object.assign(replayTranslations.pt,{allEvents:'Todos',kickFilter:'Chute',shotFilter:'Chute ao gol',goalFilter:'Gol',defenseFilter:'Defesa',eventSearch:'Filtrar jogador...',allPeriods:'Todos os tempos',firstPeriod:'Primeiro tempo',secondPeriod:'Segundo tempo',teamRed:'◀ RED TEAM',teamBlue:'BLUE TEAM ▶',newsTitle:'✨ NOVA NOVIDADE DO REPLAY',newsIntro:'O Replay HBR2 ganhou uma área de análise mais completa. Veja o que mudou nesta versão.',newsFidelityTitle:'⚽ Replay fiel ao HBR2',newsFidelityText:'Bola, jogadores, uniformes e estádio são desenhados a partir dos dados gravados, sem substituir o campo por um modelo genérico.',newsConnectTitle:'🔗 Conectar os dois tempos',newsConnectText:'Quando o mesmo arquivo contém os períodos separados, conecte-os. O sistema alinha Red e Blue mesmo quando os lados são invertidos e soma os números.',newsStatsTitle:'📊 Estatísticas por jogador',newsStatsText:'Gols, assistências, chutes ao gol, passes, kicks, defesas estimadas e JojoScore aparecem na mesma análise.',newsMapsTitle:'🗺️ Mapas e eventos',newsMapsText:'Alterne entre movimentação, gols, chutes, kicks e passes. Filtre por jogador e tempo, e clique no lance para abrir 10 segundos antes.',newsDrawTitle:'✍️ Desenho e salas',newsDrawText:'Pause o replay e desenhe a jogada para discutir a estratégia com seu time. Marque trajetórias, espaços e decisões diretamente no campo; compartilhe tudo na sala.',newsSheetsTitle:'📋 Criador de súmulas',newsSheetsText:'Monte súmulas rápidas, completas ou de zoeira, edite emojis, escolha o formato dos nomes e salve até três templates.',newsDismiss:'Entendi',shadowTool:'Shadow'});
Object.assign(replayTranslations.en,{allEvents:'All',kickFilter:'Kick',shotFilter:'Shot on goal',goalFilter:'Goal',defenseFilter:'Save',eventSearch:'Filter player...',allPeriods:'All periods',firstPeriod:'First period',secondPeriod:'Second period',teamRed:'◀ RED TEAM',teamBlue:'BLUE TEAM ▶',newsTitle:'✨ REPLAY UPDATE',newsIntro:'The HBR2 Replay now includes a more complete analysis area. Here is what changed.',newsFidelityTitle:'⚽ HBR2-faithful replay',newsFidelityText:'The ball, players, uniforms and stadium are drawn from recorded data, without replacing the field with a generic model.',newsConnectTitle:'🔗 Connect both halves',newsConnectText:'When one file contains separate periods, connect them. Red and Blue sides are aligned even when teams switch sides, and the stats are combined.',newsStatsTitle:'📊 Player statistics',newsStatsText:'Goals, assists, shots on goal, passes, kicks, estimated saves and performance score are shown together.',newsMapsTitle:'🗺️ Heatmaps and events',newsMapsText:'Switch between movement, goals, shots, kicks and passes. Filter by player and period, then click an event to jump to 10 seconds before it.',newsDrawTitle:'✍️ Drawing and rooms',newsDrawText:'Pause the replay and draw the play to discuss tactics with your team. Mark runs, spaces and decisions on the field, then share it in the room.',newsSheetsTitle:'📋 Match report creator',newsSheetsText:'Create quick, complete or playful reports, edit emojis, choose player-name formats and save up to three templates.',newsDismiss:'Got it',shadowTool:'Shadow'});
Object.assign(replayTranslations.tr,{allEvents:'Tümü',kickFilter:'Şut',shotFilter:'Kaleyi bulan şut',goalFilter:'Gol',defenseFilter:'Kurtarış',eventSearch:'Oyuncu ara...',allPeriods:'Tüm devreler',firstPeriod:'İlk devre',secondPeriod:'İkinci devre',teamRed:'◀ RED TEAM',teamBlue:'BLUE TEAM ▶',newsTitle:'✨ REPLAY YENİLİĞİ',newsIntro:'HBR2 Replay artık daha kapsamlı bir analiz alanına sahip. Bu sürümdeki yenilikler:',newsFidelityTitle:'⚽ HBR2 ile uyumlu replay',newsFidelityText:'Top, oyuncular, formalar ve stadyum kaydedilen verilerden çizilir.',newsConnectTitle:'🔗 İki devreyi bağla',newsConnectText:'Aynı dosyadaki ayrı devreleri bağlayın. Takımlar taraf değiştirse bile hizalanır ve istatistikler birleştirilir.',newsStatsTitle:'📊 Oyuncu istatistikleri',newsStatsText:'Goller, asistler, kaleyi bulan şutlar, paslar, kicks ve tahmini kurtarışlar tek yerde.',newsMapsTitle:'🗺️ Isı haritaları ve olaylar',newsMapsText:'Hareket, gol, şut, kicks ve paslar arasında geçiş yapın; oyuncu ve devreye göre filtreleyin.',newsDrawTitle:'✍️ Çizim ve odalar',newsDrawText:'Replay’i duraklatın ve takımla taktikleri konuşmak için sahaya çizim yapın. Çizimleri odada paylaşın.',newsSheetsTitle:'📋 Maç raporu',newsSheetsText:'Hızlı, ayrıntılı veya eğlenceli raporlar oluşturun; emojileri düzenleyin ve üç şablona kadar kaydedin.',newsDismiss:'Anladım',shadowTool:'Shadow'});
Object.assign(replayTranslations.es,{allEvents:'Todos',kickFilter:'Disparo',shotFilter:'A puerta',goalFilter:'Gol',defenseFilter:'Atajada',eventSearch:'Filtrar jugador...',allPeriods:'Todos los tiempos',firstPeriod:'Primer tiempo',secondPeriod:'Segundo tiempo',teamRed:'◀ RED TEAM',teamBlue:'BLUE TEAM ▶',newsTitle:'✨ NOVEDADES DEL REPLAY',newsIntro:'El Replay HBR2 ahora incluye un área de análisis más completa. Estas son las novedades.',newsFidelityTitle:'⚽ Replay fiel a HBR2',newsFidelityText:'El balón, los jugadores, los uniformes y el estadio se dibujan a partir de los datos grabados.',newsConnectTitle:'🔗 Conectar los dos tiempos',newsConnectText:'Conecta los periodos separados dentro del mismo archivo. Los equipos se alinean incluso cuando cambian de lado y las estadísticas se suman.',newsStatsTitle:'📊 Estadísticas por jugador',newsStatsText:'Goles, asistencias, tiros a puerta, pases, kicks y atajadas estimadas en una sola tabla.',newsMapsTitle:'🗺️ Mapas y eventos',newsMapsText:'Alterna entre movimiento, goles, tiros, kicks y pases. Filtra por jugador y periodo; abre cada jugada diez segundos antes.',newsDrawTitle:'✍️ Dibujo y salas',newsDrawText:'Pausa el replay y dibuja la jugada para discutir la táctica con tu equipo. Comparte las anotaciones en la sala.',newsSheetsTitle:'📋 Creador de actas',newsSheetsText:'Crea actas rápidas, completas o divertidas; edita emojis, formatos de nombres y guarda hasta tres plantillas.',newsDismiss:'Entendido',shadowTool:'Shadow'});
Object.assign(replayTranslations.pt,{mapMode:"Mapa",donatePix:"▦ Doar com PIX",enableDraw:"Ativar",shotTool:"⚽ Linha de chute",cameraPan:"⌖ Mover câmera",customizeHotkeys:"Personalizar atalhos",hotkeysSavedLocally:"As alterações ficam salvas neste navegador.",resetHotkeys:"Restaurar padrão",saveHotkeys:"Salvar atalhos",freeTool:"✎ Livre",lineTool:"／ Linha",squareTool:"□ Quadrado",triangleTool:"△ Triângulo",circleTool:"○ Círculo",arrowTool:"↗ Seta",grabTool:"✋ Mover",ballTool:"⚽ Bola",focusTool:"◎ Foco",eraserTool:"Borracha",undoTool:"↶ Desfazer",clearTool:"Limpar",selectTool:"Selecionar / mover",deleteTool:"Excluir selecionada",toBoard:"➡️ Levar frame ao Quadro",saveFrame:"📷 Salvar frame / foto",hotkeys:"⌨ Atalhos do replay",previous:"← Anterior",next:"Próxima →",openGallery:"↗ Abrir Galeria",downloadMp4:"⬇ Baixar vídeo MP4"});
Object.assign(replayTranslations.en,{mapMode:"Map",donatePix:"▦ Donate with PIX",enableDraw:"✎ Enable drawing",shotTool:"⚽ Shot lane",cameraPan:"⌖ Move camera",customizeHotkeys:"Customize shortcuts",hotkeysSavedLocally:"Changes are saved in this browser.",resetHotkeys:"Restore defaults",saveHotkeys:"Save shortcuts",freeTool:"✎ Freehand",lineTool:"／ Line",squareTool:"□ Square",triangleTool:"△ Triangle",circleTool:"○ Circle",arrowTool:"↗ Arrow",grabTool:"✋ Move",ballTool:"⚽ Ball",focusTool:"◎ Focus",eraserTool:"Eraser",undoTool:"↶ Undo",clearTool:"Clear",selectTool:"Select / move",deleteTool:"Delete selected",toBoard:"➡️ Send frame to Board",saveFrame:"📸 Save frame / image",hotkeys:"⌨ Replay shortcuts",previous:"← Previous",next:"Next →",openGallery:"↗ Open Gallery",downloadMp4:"⬇ Download MP4"});
Object.assign(replayTranslations.tr,{mapMode:"Harita",donatePix:"▦ PIX ile bağış yap",enableDraw:"✎ Çizimi aç",shotTool:"⚽ Şut hattı",cameraPan:"⌖ Kamerayı taşı",customizeHotkeys:"Kısayolları özelleştir",hotkeysSavedLocally:"Değişiklikler bu tarayıcıya kaydedilir.",resetHotkeys:"Varsayılana dön",saveHotkeys:"Kısayolları kaydet",freeTool:"✎ Serbest çizim",lineTool:"／ Çizgi",squareTool:"□ Kare",triangleTool:"△ Üçgen",circleTool:"○ Daire",arrowTool:"↗ Ok",grabTool:"✋ Taşı",ballTool:"⚽ Top",focusTool:"◎ Odak",eraserTool:"Silgi",undoTool:"↶ Geri al",clearTool:"Temizle",selectTool:"Seç / taşı",deleteTool:"Seçileni sil",toBoard:"➡️ Kareyi tahtaya aktar",saveFrame:"📸 Kareyi / resmi kaydet",hotkeys:"⌨ Replay kısayolları",previous:"← Önceki",next:"Sonraki →",openGallery:"↗ Galeriyi aç",downloadMp4:"⬇ MP4 indir"});
Object.assign(replayTranslations.es,{mapMode:"Mapa",donatePix:"▦ Donar con PIX",enableDraw:"✎ Activar dibujo",shotTool:"⚽ Línea de tiro",cameraPan:"⌖ Mover cámara",customizeHotkeys:"Personalizar atajos",hotkeysSavedLocally:"Los cambios se guardan en este navegador.",resetHotkeys:"Restaurar valores",saveHotkeys:"Guardar atajos",freeTool:"✎ Libre",lineTool:"／ Línea",squareTool:"□ Cuadrado",triangleTool:"△ Triángulo",circleTool:"○ Círculo",arrowTool:"↗ Flecha",grabTool:"✋ Mover",ballTool:"⚽ Balón",focusTool:"◎ Enfoque",eraserTool:"Goma",undoTool:"↶ Deshacer",clearTool:"Limpiar",selectTool:"Seleccionar / mover",deleteTool:"Eliminar seleccionado",toBoard:"➡️ Llevar frame al tablero",saveFrame:"📸 Guardar frame / imagen",hotkeys:"⌨ Atajos del replay",previous:"← Anterior",next:"Siguiente →",openGallery:"↗ Abrir galería",downloadMp4:"⬇ Descargar MP4"});
Object.assign(replayTranslations.pt,{hotkeyUndoLabel:"Desfazer",hotkeyDrawLabel:"Ativar/desativar desenho",hotkeyClearLabel:"Limpar anotações",hotkeyGrabLabel:"Modo Mover",hotkeyFocusLabel:"Modo Foco",hotkeyMarkLabel:"Marcar lance",hotkeyCameraLabel:"Ativar/desativar movimento da câmera",hotkeyZoomInLabel:"Zoom +",hotkeyZoomOutLabel:"Zoom −",hotkeyDeleteLabel:"Apagar sob o mouse",hotkeyPanUpLabel:"Câmera para cima",hotkeyPanDownLabel:"Câmera para baixo",hotkeyPanLeftLabel:"Câmera para esquerda",hotkeyPanRightLabel:"Câmera para direita",cameraPanStatus:"Mover câmera: use WASD ou as setas. Pressione C novamente para sair.",shotLaneToggle:"Linha de chute · 1×1 com o goleiro"});
Object.assign(replayTranslations.en,{hotkeyUndoLabel:"Undo",hotkeyDrawLabel:"Toggle drawing",hotkeyClearLabel:"Clear annotations",hotkeyGrabLabel:"Move tool",hotkeyFocusLabel:"Focus tool",hotkeyMarkLabel:"Mark moment",hotkeyCameraLabel:"Toggle camera movement",hotkeyZoomInLabel:"Zoom +",hotkeyZoomOutLabel:"Zoom −",hotkeyDeleteLabel:"Delete under cursor",hotkeyPanUpLabel:"Move camera up",hotkeyPanDownLabel:"Move camera down",hotkeyPanLeftLabel:"Move camera left",hotkeyPanRightLabel:"Move camera right",cameraPanStatus:"Move camera with WASD or arrow keys. Press C again to exit.",shotLaneToggle:"Shot lane · 1v1 with the goalkeeper"});
Object.assign(replayTranslations.tr,{hotkeyUndoLabel:"Geri al",hotkeyDrawLabel:"Çizimi aç/kapat",hotkeyClearLabel:"İşaretleri temizle",hotkeyGrabLabel:"Taşıma aracı",hotkeyFocusLabel:"Odak aracı",hotkeyMarkLabel:"Anı işaretle",hotkeyCameraLabel:"Kamera hareketini aç/kapat",hotkeyZoomInLabel:"Yakınlaştır +",hotkeyZoomOutLabel:"Uzaklaştır −",hotkeyDeleteLabel:"İmlecin altındakini sil",hotkeyPanUpLabel:"Kamerayı yukarı taşı",hotkeyPanDownLabel:"Kamerayı aşağı taşı",hotkeyPanLeftLabel:"Kamerayı sola taşı",hotkeyPanRightLabel:"Kamerayı sağa taşı",cameraPanStatus:"Kamerayı WASD veya ok tuşlarıyla taşı. Çıkmak için C'ye bas.",shotLaneToggle:"Şut hattı · kaleciyle karşı karşıya"});
Object.assign(replayTranslations.es,{hotkeyUndoLabel:"Deshacer",hotkeyDrawLabel:"Activar/desactivar dibujo",hotkeyClearLabel:"Limpiar anotaciones",hotkeyGrabLabel:"Herramienta mover",hotkeyFocusLabel:"Herramienta enfoque",hotkeyMarkLabel:"Marcar jugada",hotkeyCameraLabel:"Activar/desactivar movimiento de cámara",hotkeyZoomInLabel:"Zoom +",hotkeyZoomOutLabel:"Zoom −",hotkeyDeleteLabel:"Borrar debajo del cursor",hotkeyPanUpLabel:"Mover cámara arriba",hotkeyPanDownLabel:"Mover cámara abajo",hotkeyPanLeftLabel:"Mover cámara a la izquierda",hotkeyPanRightLabel:"Mover cámara a la derecha",cameraPanStatus:"Mueve la cámara con WASD o las flechas. Pulsa C para salir.",shotLaneToggle:"Línea de tiro · 1 contra 1 con el portero"});
Object.assign(replayTranslations.pt,{restoreBoard:"Restaurar quadro anterior",whatsNew:"✨ Novidades do Replay",downloadHighlight:"⬇ Baixar seu lance",playerStats:"📊 Jogadores",markMoment:"📌 Marcar lance (M)",challengeQuestion:"🧠 O que você faria?",closeChallenge:"Fechar",createChallenge:"Criar desafio pessoal",saveResponse:"Registrar minha resposta",sendResponse:"Enviar minha resposta à sala",endChallenge:"Encerrar desafio",minimizeGallery:"▁ Minimizar galeria",createScoreSheet:"📋 Criar súmula",downloadLastGoal:"⬇ Baixar último gol",showHotkeys:"💡 Ver atalhos",play:"Reproduzir",previousFrame:"Voltar um frame",nextFrame:"Avançar um frame",backFiveSeconds:"Voltar 5 segundos",forwardFiveSeconds:"Avançar 5 segundos",shadowTool:"◐ Shadow",siteCamera:"Câmera",passLanes:"Linhas de passe livres/bloqueadas"});
Object.assign(replayTranslations.en,{restoreBoard:"Restore previous board",whatsNew:"✨ Replay updates",downloadHighlight:"⬇ Download your highlight",playerStats:"📊 Players",markMoment:"📌 Mark moment (M)",challengeQuestion:"🧠 What would you do?",closeChallenge:"Close",createChallenge:"Create personal challenge",saveResponse:"Save my response",sendResponse:"Send my response to the room",endChallenge:"End challenge",minimizeGallery:"▁ Minimize gallery",createScoreSheet:"📋 Create match sheet",downloadLastGoal:"⬇ Download latest goal",showHotkeys:"💡 View shortcuts",play:"Play",previousFrame:"Previous frame",nextFrame:"Next frame",backFiveSeconds:"Back 5 seconds",forwardFiveSeconds:"Forward 5 seconds",shadowTool:"◐ Shadow",siteCamera:"Camera",passLanes:"Open/blocked passing lanes"});
Object.assign(replayTranslations.tr,{restoreBoard:"Önceki tahtayı geri yükle",whatsNew:"✨ Replay yenilikleri",downloadHighlight:"⬇ Önemli anı indir",playerStats:"📊 Oyuncular",markMoment:"📌 Anı işaretle (M)",challengeQuestion:"🧠 Ne yapardın?",closeChallenge:"Kapat",createChallenge:"Kişisel meydan okuma oluştur",saveResponse:"Yanıtımı kaydet",sendResponse:"Yanıtımı odaya gönder",endChallenge:"Meydan okumayı bitir",minimizeGallery:"▁ Galeriyi küçült",createScoreSheet:"📋 Maç raporu oluştur",downloadLastGoal:"⬇ Son golü indir",showHotkeys:"💡 Kısayolları göster",play:"Oynat",previousFrame:"Önceki kare",nextFrame:"Sonraki kare",backFiveSeconds:"5 saniye geri",forwardFiveSeconds:"5 saniye ileri",shadowTool:"◐ Gölge",siteCamera:"Kamera",passLanes:"Açık/kapalı pas yolları"});
Object.assign(replayTranslations.es,{restoreBoard:"Restaurar tablero anterior",whatsNew:"✨ Novedades del Replay",downloadHighlight:"⬇ Descargar jugada",playerStats:"📊 Jugadores",markMoment:"📌 Marcar jugada (M)",challengeQuestion:"🧠 ¿Qué harías?",closeChallenge:"Cerrar",createChallenge:"Crear desafío personal",saveResponse:"Guardar mi respuesta",sendResponse:"Enviar mi respuesta a la sala",endChallenge:"Finalizar desafío",minimizeGallery:"▁ Minimizar galería",createScoreSheet:"📋 Crear acta del partido",downloadLastGoal:"⬇ Descargar último gol",showHotkeys:"💡 Ver atajos",play:"Reproducir",previousFrame:"Frame anterior",nextFrame:"Siguiente frame",backFiveSeconds:"Retroceder 5 segundos",forwardFiveSeconds:"Avanzar 5 segundos",shadowTool:"◐ Sombra",siteCamera:"Cámara",passLanes:"Líneas de pase libres/bloqueadas"});
Object.assign(replayTranslations.pt,{disableDraw:'✎ Desativar desenho'});
Object.assign(replayTranslations.pt,{supportTitle:'☕ APOIE O JOJO HAXBALL',assistFilter:'Assistência',kickedByOwner:'Você foi removido da sala pelo dono.'});
Object.assign(replayTranslations.en,{supportTitle:'☕ SUPPORT JOJO HAXBALL',assistFilter:'Assist',kickedByOwner:'The room owner removed you from the room.'});
Object.assign(replayTranslations.es,{supportTitle:'☕ APOYA A JOJO HAXBALL',assistFilter:'Asistencia',kickedByOwner:'El dueño te expulsó de la sala.'});
Object.assign(replayTranslations.tr,{supportTitle:'☕ JOJO HAXBALL’I DESTEKLE',assistFilter:'Asist',kickedByOwner:'Oda sahibi seni odadan çıkardı.'});
Object.assign(replayTranslations.en,{disableDraw:'✎ Disable drawing'});
Object.assign(replayTranslations.tr,{disableDraw:'✎ Çizimi kapat'});
Object.assign(replayTranslations.pt,{scoreSheetNav:'📋 Súmula'});
Object.assign(replayTranslations.en,{scoreSheetNav:'📋 Match sheet'});
Object.assign(replayTranslations.es,{scoreSheetNav:'📋 Acta'});
Object.assign(replayTranslations.tr,{scoreSheetNav:'📋 Maç raporu'});
Object.assign(replayTranslations.es,{disableDraw:'✎ Desactivar dibujo'});
Object.assign(replayTranslations.pt,{boardTab:"Quadro Tático",colorOne:"Cor 1",colorTwo:"Cor 2",individualHeatmapTitle:"Mapa de calor individual",teamHeatmapTitle:"Mapa de calor do time",heatmapPlayerCaption:"Mapa de {map} de {player}. Escolha outro mapa ou jogador nos controles acima. A seta indica a direção do ataque.",heatmapPlayerSelect:"Selecione um jogador e escolha o tipo de mapa. A seta indica a direção do ataque.",pauseOnFieldClick:"Pausar ao clicar no campo",focusShade:"Escurecer fora do foco",defaultUniform:"Uniforme padrão",keeperInLine:"GOLEIRO NA LINHA",clearShotLane:"CHUTE LIVRE"});
Object.assign(replayTranslations.en,{boardTab:"Tactical Board",colorOne:"Color 1",colorTwo:"Color 2",individualHeatmapTitle:"Individual heatmap",teamHeatmapTitle:"Team heatmap",heatmapPlayerCaption:"{map} heatmap for {player}. Choose another map or player above. The arrow shows the attack direction.",heatmapPlayerSelect:"Choose a player and a heatmap type. The arrow shows the attack direction.",pauseOnFieldClick:"Pause when clicking the field",focusShade:"Dim outside focus",defaultUniform:"Default uniform",keeperInLine:"GOALKEEPER IN THE WAY",clearShotLane:"OPEN SHOT"});
Object.assign(replayTranslations.tr,{boardTab:"Taktik Tahtası",colorOne:"Renk 1",colorTwo:"Renk 2",individualHeatmapTitle:"Bireysel ısı haritası",teamHeatmapTitle:"Takım ısı haritası",heatmapPlayerCaption:"{player} için {map} haritası. Yukarıdan başka bir harita veya oyuncu seçin. Ok hücum yönünü gösterir.",heatmapPlayerSelect:"Bir oyuncu ve harita türü seçin. Ok hücum yönünü gösterir.",pauseOnFieldClick:"Sahaya tıklayınca duraklat",focusShade:"Odak dışını karart",defaultUniform:"Varsayılan forma",keeperInLine:"KALECİ ŞUT HATTINDA",clearShotLane:"ŞUT AÇIK"});
Object.assign(replayTranslations.es,{boardTab:"Pizarra táctica",colorOne:"Color 1",colorTwo:"Color 2",individualHeatmapTitle:"Mapa de calor individual",teamHeatmapTitle:"Mapa de calor del equipo",heatmapPlayerCaption:"Mapa de {map} de {player}. Elige otro mapa o jugador arriba. La flecha muestra la dirección del ataque.",heatmapPlayerSelect:"Selecciona un jugador y un tipo de mapa. La flecha muestra la dirección del ataque.",pauseOnFieldClick:"Pausar al hacer clic en el campo",focusShade:"Oscurecer fuera del foco",defaultUniform:"Uniforme predeterminado",keeperInLine:"PORTERO EN LA TRAYECTORIA",clearShotLane:"TIRO LIBRE"});
const REPLAY_HOTKEY_STORAGE_KEY='jojo-hbr2-replay-hotkeys-v1';
const REPLAY_HOTKEY_DEFAULTS=Object.freeze({
  undo:'Ctrl+Z',toggleDraw:'Ctrl+D',clear:'Ctrl+L',grab:'P',focus:'F',mark:'M',
  cameraToggle:'C',zoomIn:'1',zoomOut:'2',delete:'Delete',panUp:'W',panDown:'S',panLeft:'A',panRight:'D',
  toolSelect:'V',toolEraser:'E',toolFree:'Q',toolLine:'L',toolArrow:'R',toolSquare:'Shift+Q',
  toolTriangle:'Shift+L',toolCircle:'Shift+O',toolShot:'G',toolShadow:'H',toolBall:'B',
  toolPass:'O',toolKick:'K',togglePassLines:'Alt+I',toggleShotLane:'Alt+U',
  stageAdd:'Ctrl+Shift+N',stagePrevious:',',stageNext:'.',editStage:'Shift+Enter',
  playPlan:'Alt+Space',stopPlan:'Alt+X',captureStart:'Alt+R',capturePause:'Alt+T',
  captureSave:'Alt+G',saveFrame:'Ctrl+Shift+S',followBall:'Shift+F',followFree:'Shift+G',
  playPause:'Space',skipBack:'ArrowLeft',skipForward:'ArrowRight',
  skipBackLong:'Shift+ArrowLeft',skipForwardLong:'Shift+ArrowRight',
  frameBack:'Ctrl+ArrowLeft',frameForward:'Ctrl+ArrowRight',
  firstFrame:'Home',lastFrame:'End',speedDown:'[',speedUp:']',
  restorePositions:'Alt+Backspace',toggleMouse:'Shift+M',
  stageShorter:'Alt+-',stageLonger:'Alt+=',previewZoomOut:'Alt+9',previewZoomIn:'Alt+0'
});
function readReplayHotkeys(){try{return{...REPLAY_HOTKEY_DEFAULTS,...JSON.parse(localStorage.getItem(REPLAY_HOTKEY_STORAGE_KEY)||'{}')};}catch(_){return{...REPLAY_HOTKEY_DEFAULTS};}}
function replayShortcutMatches(event,value){const parts=String(value||'').split('+').map(part=>part.trim().toLowerCase()).filter(Boolean);if(!parts.length)return false;const key=parts.pop(),mods=new Set(parts);const eventKey=String(event.key||'').toLowerCase(),code=String(event.code||'').toLowerCase(),target=key==='spacebar'?'space':key;const keyMatch=target==='space'?(code==='space'||eventKey===' '):eventKey===target||code===target;return keyMatch&&Boolean(event.ctrlKey)===mods.has('ctrl')&&Boolean(event.altKey)===mods.has('alt')&&Boolean(event.metaKey)===mods.has('meta')&&Boolean(event.shiftKey)===mods.has('shift');}
function replayShortcutSignature(value){
  const parts=String(value||'').split('+').map(part=>part.trim().toLowerCase()).filter(Boolean);
  if(!parts.length)return '';
  const key=parts.pop();
  const modifiers=parts.filter(part=>['ctrl','alt','meta','shift'].includes(part)).sort();
  return [...modifiers,key].join('+');
}

Object.assign(replayTranslations.pt,{newsTitle:'✨ NOVIDADES: REPLAY, DESAFIO E SALAS',newsIntro:'Replay HBR2, desafio tático, quadro e salas em tempo real para discutir com seu time. Veja tudo que tem no site.',newsChallengeTitle:'🧠 Desafio Haxball',newsChallengeText:'Planeje movimentos, passes e chute para fazer gol contra a defesa azul, no desafio do dia ou no modo infinito.',newsRoomTitle:'👥 Sala em tempo real',newsRoomText:'Crie uma sala, convide seu time e discutam replay, desenho e tática juntos em tempo real.',newsBoardTitle:'♟️ Quadro tático',newsBoardText:'Monte formações, desenhe jogadas, use sombras e exporte o quadro para explicar a estratégia.',newsHighlightTitle:'🎬 Baixe seu highlight',newsHighlightText:'Exporte o último gol do replay em MP4. Também dá para baixar cada gol diretamente na ficha ou na lista de eventos.',newsGoogleOptional:'Login com Google é opcional. Você pode continuar sem login.',newsDismiss:'Entendi, continuar'});
Object.assign(replayTranslations.en,{newsTitle:'✨ NEW: REPLAY, CHALLENGE AND ROOMS',newsIntro:'HBR2 replay, tactical challenge, board and real-time rooms to discuss with your team. See everything on the site.',newsChallengeTitle:'🧠 Haxball Challenge',newsChallengeText:'Plan moves, passes and a shot to score against the blue defense in the daily or infinite challenge.',newsRoomTitle:'👥 Real-time room',newsRoomText:'Create a room, invite your team and discuss replays, drawings and tactics together in real time.',newsBoardTitle:'♟️ Tactical board',newsBoardText:'Build formations, draw plays, use shadows and export the board to explain your strategy.',newsHighlightTitle:'🎬 Download your highlight',newsHighlightText:'Export the latest replay goal as MP4, or download any goal from the player sheet or event list.',newsGoogleOptional:'Google sign-in is optional. You can continue without signing in.',newsDismiss:'Got it, continue'});
Object.assign(replayTranslations.tr,{newsTitle:'✨ YENİLİK: REPLAY, MEYDAN OKUMA VE ODALAR',newsIntro:'HBR2 replay, taktik meydan okuma, tahta ve takımınla konuşmak için gerçek zamanlı odalar. Sitedeki her şeyi gör.',newsChallengeTitle:'🧠 Haxball Meydan Okuma',newsChallengeText:'Günlük veya sonsuz meydan okumada mavi savunmaya gol atmak için hareketleri, pasları ve şutu planla.',newsRoomTitle:'👥 Gerçek zamanlı oda',newsRoomText:'Oda oluştur, takımını davet et; replay, çizim ve taktikleri gerçek zamanlı birlikte konuşun.',newsBoardTitle:'♟️ Taktik tahtası',newsBoardText:'Dizilişler kur, oyunlar çiz, gölgeleri kullan ve stratejiyi anlatmak için tahtayı dışa aktar.',newsHighlightTitle:'🎬 Önemli anını indir',newsHighlightText:'Replay’deki son golü MP4 olarak dışa aktar veya oyuncu kartından ya da olay listesinden herhangi bir golü indir.',newsGoogleOptional:'Google ile giriş isteğe bağlıdır. Giriş yapmadan devam edebilirsin.',newsDismiss:'Anladım, devam et'});
Object.assign(replayTranslations.es,{newsTitle:'✨ NOVEDADES: REPLAY, DESAFÍO Y SALAS',newsIntro:'Replay HBR2, desafío táctico, pizarra y salas en tiempo real para discutir con tu equipo. Mira todo lo que hay en el sitio.',newsChallengeTitle:'🧠 Desafío Haxball',newsChallengeText:'Planifica movimientos, pases y tiro para marcar contra la defensa azul en el desafío diario o infinito.',newsRoomTitle:'👥 Sala en tiempo real',newsRoomText:'Crea una sala, invita a tu equipo y discutan replay, dibujos y táctica juntos en tiempo real.',newsBoardTitle:'♟️ Pizarra táctica',newsBoardText:'Crea formaciones, dibuja jugadas, usa sombras y exporta la pizarra para explicar la estrategia.',newsHighlightTitle:'🎬 Descarga tu highlight',newsHighlightText:'Exporta el último gol del replay en MP4 o descarga cualquier gol desde la ficha o la lista de eventos.',newsGoogleOptional:'Iniciar sesión con Google es opcional. Puedes continuar sin iniciar sesión.',newsDismiss:'Entendido, continuar'});

function replayText(key) {
  return (replayTranslations[currentLang] || replayTranslations.pt)[key] || replayTranslations.pt[key] || key;
}
function translateReplayDock() {
  const texts = replayTranslations[currentLang] || replayTranslations.pt;
  document.querySelectorAll('[data-replay-i18n]').forEach(el => {
    const key = el.getAttribute('data-replay-i18n');
    if (!texts[key]) return;
    if (el.tagName === 'LABEL' && el.querySelector('input,select,textarea')) {
      const textNode = Array.from(el.childNodes).find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      if (textNode) textNode.textContent = ' ' + texts[key] + ' ';
      else el.insertBefore(document.createTextNode(texts[key]+' '),el.firstChild);
    } else el.textContent = texts[key];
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
    'drawOnBtn': (mode !== null && !erasing && !shadowsEnabled) ? ({
      pt:'Desenho ativo',en:'Drawing active',tr:'Çizim açık',es:'Dibujo activo'
    }[currentLang]||translations[currentLang].drawOnBtn) : translations[currentLang].drawOnBtn,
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
    'toggleShadowBtn': translations[currentLang].toggleShadowBtn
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
    img.classList.toggle('active',img.dataset.lang===currentLang||img.id==='flag-'+currentLang);
  });

  // Traduzir também os blocos editoriais e a navegação da página.
  document.body.dataset.language = currentLang;
  document.documentElement.lang = currentLang === 'en' ? 'en' : (currentLang === 'es' ? 'es' : (currentLang === 'tr' ? 'tr' : 'pt-BR'));
  document.querySelectorAll('[data-i18n-pt][data-i18n-en]').forEach(element => {
    element.textContent = element.getAttribute(currentLang === 'en' ? 'data-i18n-en' : 'data-i18n-pt');
  });
  document.title = ({pt:'Haxball Replay, Quadro Tático e Desafio | JOJO Haxball',en:'Haxball Replay Analyzer, Tactical Board & Challenge | JOJO Haxball',tr:'Haxball Replay Analizi, Taktik Tahtası ve Meydan Okuma | JOJO Haxball',es:'Haxball Replay, Pizarra Táctica y Desafío | JOJO Haxball'}[currentLang]||document.title);
  window.dispatchEvent(new CustomEvent('jojo-language',{detail:currentLang}));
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
document.querySelectorAll('.replay-language-selector').forEach(selector=>selector.addEventListener('click',event=>{
  const flag=event.target.closest('img[data-lang]'),lang=flag?.dataset.lang;
  if(!['pt','en','tr','es'].includes(lang))return;
  currentLang=lang;try{localStorage.setItem('haxball-language',lang);}catch(_){}
  updateTexts();statsTracker.trackLanguageChange(lang);
}));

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
function updateRoomDrawingAccess(){
 const readOnly=Boolean(roomSession&&!roomSession.canDraw);
 document.body.classList.toggle('room-readonly',readOnly);
 const notice=document.getElementById('roomPermissionNotice');if(notice)notice.hidden=!readOnly;
 const upload=document.getElementById('replayImportBtn');
 if(upload){upload.disabled=readOnly;upload.title=readOnly?'O dono precisa liberar sua permissão para importar replays.':'Importar e compartilhar replay HBR2 (limite de 8 MB na sala).';}
 const mouseToggle=document.getElementById('replayToggleMouseBtn'),replay=window.hbr2BoardReplay;
 if(mouseToggle){mouseToggle.disabled=readOnly;mouseToggle.title=readOnly?'O dono precisa liberar a permissão de desenho para alterar a visibilidade do mouse.':'Ocultar ou mostrar os cursores compartilhados';}
 if(readOnly)replay?.setReplayCursorVisibility(false,false);
 updateRoomChatComposer();
}
function roomSnapshot(){const replay=window.hbr2BoardReplay;const keepTacticalPlayers=!replay?.analysis||Boolean(replay.boardFrameTransferSnapshot);return{teamSize:currentTeamSize,mapType:currentMapType,redFormation:document.getElementById('redFormationSelect')?.value||'442',blueFormation:document.getElementById('blueFormationSelect')?.value||'442',players:keepTacticalPlayers?players.map(p=>({uid:p.uid,id:p.id,team:p.team,x:p.x,y:p.y,size:p.size})):[],primaryColor,secondaryColor,redShadowColor,blueShadowColor,shadowsEnabled};}
function roomPublishBoard(){if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis&&roomCanDraw())roomSession.publishBoard(roomSnapshot()).catch(e=>roomSetStatus('Falha ao sincronizar quadro: '+e.message,true));}
function roomPublishSettings(){if(roomSession&&!applyingRemoteRoomState&&!window.hbr2BoardReplay?.analysis&&roomCanDraw())roomSession.publishSettings(roomSnapshot()).catch(e=>roomSetStatus('Falha ao sincronizar configurações: '+e.message,true));}
function roomPublishDrawing(){const surface=roomDrawingSurface();if(roomSession&&!applyingRemoteRoomState&&roomCanDraw())roomSession.publishDrawing(surface.draw.toDataURL('image/png'),surface.type).catch(e=>roomSetStatus(e.message,true));}
function applyRemoteRoomState(state,session=roomSession){
 const isFrameTransfer=Object.keys(state?.players||{}).some(uid=>String(uid).startsWith('hbr2-'));
 if(!state||!session||(window.hbr2BoardReplay?.analysis&&!document.querySelector('.tab[data-tab="tactical"].active')&&!isFrameTransfer))return;
 if(isFrameTransfer&&!document.querySelector('.tab[data-tab="tactical"].active'))document.querySelector('.tab[data-tab="tactical"]')?.click();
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
  const remotePlayers=Object.entries(state.players||{}).filter(([uid,item])=>item&&item.updatedBy!==session.uid&&!(drag&&String(drag.p.uid)===String(uid)));
  const records=remotePlayers.map(([uid,item])=>({uid,id:item.id,team:item.team,x:item.x,y:item.y,size:item.size,title:item.id}));
  const sameRoster=records.length===players.length&&records.every(record=>players.some(player=>String(player.uid)===String(record.uid)));
  const rosterChanged=records.length>0&&!sameRoster;
  const transferredRoster=players.some(player=>String(player.uid).startsWith('hbr2-'))&&records.length===0;
  if(rosterChanged||transferredRoster){
   const replay=window.hbr2BoardReplay;
   if(replay)replay.installTacticalPlayers(records);
   else{
    playersLayer.replaceChildren();
    players=records.map(record=>{
      const p={uid:record.uid,id:record.id||'',team:record.team||'spectator',
        x:Math.max(0,Math.min(1,Number(record.x)||.5)),y:Math.max(0,Math.min(1,Number(record.y)||.5)),size:Number(record.size)||29};
      const el=document.createElement('div');el.className='player '+p.team;el.textContent=p.id;el.dataset.uid=String(p.uid);
      el.title=record.title||p.id;el.style.setProperty('--size',p.size+'px');playersLayer.appendChild(el);p.el=el;return p;
    });
    placePlayers();
   }
  }else{
   remotePlayers.forEach(([uid,item])=>{
    const p=players.find(x=>String(x.uid)===String(uid));if(!p)return;
    p.x=Math.max(0,Math.min(1,Number(item.x)||0));p.y=Math.max(0,Math.min(1,Number(item.y)||0));
    if(item.id!==undefined)p.id=String(item.id);
    if(['red','blue','ball','spectator'].includes(item.team)&&item.team!==p.team){
      p.team=item.team;p.el.classList.remove('red','blue','ball','spectator');p.el.classList.add(p.team);
    }
    p.el.textContent=p.id||'';if(item.size){p.size=Math.max(6,Math.min(64,Number(item.size)||p.size));p.el.style.setProperty('--size',p.size+'px');}
   });
   placePlayers();
  }
 }finally{applyingRemoteRoomState=false;}
 if(configChanged&&roomSession)roomSession.publishDrawing(draw.toDataURL('image/png')).catch(e=>roomSetStatus(e.message,true));
}
function roomDrawingSurface(){
 const replay=window.hbr2BoardReplay;
 const tacticalActive=Boolean(document.querySelector('.tab[data-tab="tactical"].active'));
 return replay?.analysis&&!tacticalActive&&replay.annotationCanvas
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
 latestRoomMembers=Array.isArray(members)?members:[];
 const counter=document.getElementById('roomParticipantCount');if(counter)counter.textContent=latestRoomMembers.length+'/10';
 if(!list)return;
 list.replaceChildren();
 if(!latestRoomMembers.some(m=>m.uid===selectedRoomMemberUid&&!m.isHost))selectedRoomMemberUid=null;
 let selectedRow=null;
 latestRoomMembers.forEach(m=>{
  const li=document.createElement('li');li.className='room-member-row '+(m.online?'online':'offline')+(m.uid===selectedRoomMemberUid?' selected':'');li.dataset.uid=m.uid;
  const select=document.createElement('button');select.type='button';select.className='room-member-select';
  const identity=document.createElement('strong');identity.textContent=m.name||'Convidado';
  const details=document.createElement('span');
  const tags=[];if(m.isHost)tags.push(replayText('owner'));tags.push(m.presence==='away'?replayText('away'):(m.online?replayText('online'):replayText('offline')));tags.push(m.canDraw?replayText('canDraw'):replayText('viewOnly'));if(m.chatMuted)tags.push('chat silenciado');
  details.textContent=tags.join(' · ');select.append(identity,details);
  select.addEventListener('click',()=>{selectedRoomMemberUid=m.uid===selectedRoomMemberUid?null:m.uid;renderRoomMembers(latestRoomMembers,session);});
  li.appendChild(select);list.appendChild(li);
  if(m.uid===selectedRoomMemberUid&&!m.isHost)selectedRow=li;
 });
 if(panel){
  panel.replaceChildren();
  const selected=latestRoomMembers.find(m=>m.uid===selectedRoomMemberUid&&!m.isHost);
  if(!session?.isHost||!selected||!selectedRow){
   panel.hidden=true;
   list.after(panel);
  }else{
   panel.hidden=false;
   const title=document.createElement('strong');title.textContent='Permissões de '+(selected.name||'participante');
   const status=document.createElement('p');status.textContent=selected.canDraw?'Este participante pode desenhar no quadro compartilhado.':'Este participante está em somente visualização.';
   const mute=document.createElement('button');mute.type='button';mute.className='room-mute-member';mute.textContent=selected.chatMuted?'Liberar chat':'Silenciar chat';
   mute.addEventListener('click',async()=>{
    mute.disabled=true;
    try{await session.setChatMuted(selected.uid,!selected.chatMuted);selected.chatMuted=!selected.chatMuted;roomSetStatus(selected.chatMuted?'Participante silenciado no chat.':'Participante pode enviar mensagens novamente.');renderRoomMembers(latestRoomMembers,session);}
    catch(error){roomSetStatus(error.message,true);mute.disabled=false;}
   });
   const action=document.createElement('button');action.type='button';action.className='room-permission-toggle';action.textContent=selected.canDraw?'Revogar permissão de desenho':'Permitir que desenhe';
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
   const clearDrawings=document.createElement('button');clearDrawings.type='button';clearDrawings.className='room-clear-member-drawings';clearDrawings.textContent='Limpar desenhos de '+(selected.name||'participante');
   clearDrawings.addEventListener('click',async()=>{
    if(!window.confirm('Limpar os desenhos e as anotações de '+(selected.name||'este participante')+'?'))return;
    clearDrawings.disabled=true;
    try{await session.clearMemberDrawings(selected.uid);roomSetStatus('Desenhos e anotações de '+(selected.name||'participante')+' removidos.');}
    catch(error){roomSetStatus(error.message,true);clearDrawings.disabled=false;}
   });
   const kick=document.createElement('button');kick.type='button';kick.className='room-kick-member';kick.textContent='Expulsar da sala';kick.disabled=!selected.online;
   kick.addEventListener('click',async()=>{
    if(!window.confirm('Expulsar '+(selected.name||'este participante')+' da sala?'))return;
    kick.disabled=true;
    try{await session.kickMember(selected.uid);selectedRoomMemberUid=null;roomSetStatus('Participante removido da sala.');}
    catch(error){roomSetStatus(error.message,true);kick.disabled=false;}
   });
   const actions=document.createElement('div');actions.className='room-permission-actions';
   actions.append(action,mute,clearDrawings,kick);
   panel.append(title,status,actions);
   selectedRow.appendChild(panel);
  }
 }
 updateRoomDrawingAccess();
}
function updateRoomChatComposer(){
 const input=document.getElementById('roomMessageInput'),send=document.getElementById('sendRoomMessageButton');
 const notice=document.getElementById('roomChatMutedNotice'),muted=Boolean(roomSession?.chatMuted);
 if(input){input.disabled=Boolean(!roomSession||muted);input.readOnly=muted;input.placeholder=muted?'Você foi silenciado pelo dono da sala.':'Escreva uma mensagem...';input.setAttribute('aria-disabled',String(Boolean(!roomSession||muted)));}
 if(send){send.disabled=Boolean(!roomSession||muted);send.title=muted?'Você não pode enviar mensagens nesta sala.':'Enviar mensagem';}
 if(notice){notice.hidden=!muted;notice.textContent=muted?'Você foi silenciado pelo dono da sala.':'';}
}
function renderRoomCursors(cursors,session=roomSession){
 const layer=roomDrawingSurface().cursor;if(!layer)return;
 const nodes=layer._jojoCursorNodes||(layer._jojoCursorNodes=new Map()),seen=new Set();
 Object.entries(cursors||{}).forEach(([uid,cursor])=>{
  if(!cursor||uid===session?.uid)return;seen.add(uid);let marker=nodes.get(uid);
  if(!marker||!marker.isConnected){
   marker=document.createElement('div');marker.className='room-cursor';marker.dataset.uid=uid;
   const arrow=document.createElement('span');arrow.className='room-cursor-arrow';arrow.textContent='↖';
   const label=document.createElement('span');label.className='room-cursor-label';marker.append(arrow,label);
   nodes.set(uid,marker);layer.appendChild(marker);
  }
  marker.style.left=(Math.max(0,Math.min(1,Number(cursor.x)||0))*100)+'%';
  marker.style.top=(Math.max(0,Math.min(1,Number(cursor.y)||0))*100)+'%';
  marker.style.setProperty('--cursor-color',cursor.color||'#B917FF');
  const label=marker.querySelector('.room-cursor-label');if(label&&label.textContent!==(cursor.name||'Convidado'))label.textContent=cursor.name||'Convidado';
 });
 for(const [uid,marker] of nodes){if(!seen.has(uid)){marker.remove();nodes.delete(uid);}}
}
function appendRoomChatText(container,value){
 const text=String(value||''),pattern=/(?<![\d:])(\d{1,3}):([0-5]\d)(?![\d:])/g;
 let cursor=0,match;
 while((match=pattern.exec(text))){
  if(match.index>cursor)container.appendChild(document.createTextNode(text.slice(cursor,match.index)));
  const minutes=Number(match[1]),seconds=Number(match[2]),totalSeconds=minutes*60+seconds;
  const timestampLabel=match[0];
  const link=document.createElement('button');link.type='button';link.className='room-chat-timecode';
  link.textContent=timestampLabel;link.title='Ir para '+timestampLabel+' no Replay';
  link.setAttribute('aria-label','Ir para '+timestampLabel+' no Replay');
  link.addEventListener('click',()=>{
   const activeReplay=window.hbr2BoardReplay;
   if(!activeReplay?.analysis||!Array.isArray(activeReplay.frames)||!activeReplay.frames.length){
    roomSetStatus('Importe ou abra um Replay HBR2 para usar este timecode.',true);return;
   }
   activeReplay.pause();
   activeReplay.setFrame(activeReplay.findFrameByTick(totalSeconds*60));
   activeReplay.setStatus('Replay posicionado em '+timestampLabel+'.');
   activeReplay.publishSharedReplayState();
  });
  container.appendChild(link);cursor=pattern.lastIndex;
 }
 if(cursor<text.length)container.appendChild(document.createTextNode(text.slice(cursor)));
}
let roomChatKnownMessageIds=new Set();
let roomChatSessionUid=null;
let roomChatHasInitialSnapshot=false;
let roomChatUnreadCount=0;
function updateRoomChatToggle(){
 const button=document.getElementById('roomChatToggleBtn'),label=document.getElementById('roomChatToggleLabel'),badge=document.getElementById('roomChatUnreadBadge');
 if(!button)return;
 const open=Boolean(document.querySelector('.replay-room-sidebar')?.classList.contains('room-chat-open'));
 button.setAttribute('aria-expanded',String(open));
 button.setAttribute('aria-label',open?'Fechar chat':'Abrir chat');
 if(label)label.textContent=open?'Fechar chat':'Abrir chat';
 if(badge){badge.textContent=roomChatUnreadCount>99?'99+':String(roomChatUnreadCount);badge.hidden=roomChatUnreadCount<1;}
}
function setRoomChatOpen(open){
 const sidebar=document.querySelector('.replay-room-sidebar');
 if(!sidebar)return;
 sidebar.classList.toggle('room-chat-open',Boolean(open));
 if(open){
  roomChatUnreadCount=0;
  requestAnimationFrame(()=>{
   const list=document.getElementById('roomMessages');if(list)list.scrollTop=list.scrollHeight;
  });
 }
 updateRoomChatToggle();
}
function renderRoomChat(messages,session=roomSession){
 const list=document.getElementById('roomMessages');if(!list)return;list.replaceChildren();
 const incoming=(messages||[]).slice(-60);
 if(session?.uid&&roomChatSessionUid!==session.uid){
  roomChatSessionUid=session.uid;roomChatKnownMessageIds=new Set();roomChatHasInitialSnapshot=false;roomChatUnreadCount=0;
 }
 const sidebar=document.querySelector('.replay-room-sidebar');
 const portrait=window.matchMedia?.('(orientation: portrait)').matches||false;
 const chatOpen=Boolean(sidebar?.classList.contains('room-chat-open'));
 incoming.forEach(message=>{
  const uid=String(message?.uid||''),id=String(message?.id||[uid,message?.createdAt||'',message?.text||''].join(':'));
  if(!roomChatKnownMessageIds.has(id)){
   if(roomChatHasInitialSnapshot&&portrait&&!chatOpen&&roomSession&&uid!==roomSession.uid)roomChatUnreadCount++;
   roomChatKnownMessageIds.add(id);
  }
 });
 roomChatHasInitialSnapshot=true;
 incoming.forEach(message=>{
  const row=document.createElement('div'),uid=String(message?.uid||'');
  const own=Boolean(roomSession&&uid===roomSession.uid);
  const member=latestRoomMembers.find(item=>item.uid===uid);
  const candidate=String(message?.color||member?.color||'#B917FF');
  const color=/^#[0-9a-f]{6}$/i.test(candidate)?candidate:'#B917FF';
  row.className='room-message '+(own?'is-own':'is-other');
  row.dataset.uid=uid;row.style.setProperty('--room-message-color',color);
  const name=document.createElement('b');name.className='room-message-author';
  name.textContent=(message?.name||member?.name||'Convidado');
  const bubble=document.createElement('div');bubble.className='room-message-bubble';
  appendRoomChatText(bubble,message?.text||'');
  row.append(name,bubble);list.appendChild(row);
 });
 list.scrollTop=list.scrollHeight;
 updateRoomChatToggle();
}
function roomCallbacks(){return{
  onBoardState:(state,session)=>applyRemoteRoomState(state,session),
  onMembers:(members,session)=>renderRoomMembers(members,session),
  onDrawings:(drawings,session)=>renderRoomDrawings(drawings,session),
  onChat:renderRoomChat,
  onCursors:(cursors,session)=>renderRoomCursors(cursors,session),
  onPermission:(data)=>{const member=latestRoomMembers.find(m=>m.uid===data.uid);if(member){member.canDraw=Boolean(data.canDraw);renderRoomMembers(latestRoomMembers,roomSession);}},
  onAccess:(canDraw)=>{updateRoomDrawingAccess();if(!canDraw){drag=null;drawing=false;roomSetStatus(replayText('drawBlocked'),true);}const replay=window.hbr2BoardReplay;if(replay?.currentChallenge)replay.applyRemoteRoomChallenge(replay.currentChallenge);},
  onReplayFile:async(record,session)=>{const replay=window.hbr2BoardReplay,key=[record.uploadedBy,record.uploadedAt,record.size,record.name].join(':');if(!replay||replay.sharedReplayKey===key||(record.uploadedBy===session.uid&&replay.currentFile))return;try{const file=await session.fileFromRecord(record);if(roomSession!==session||replay.sharedReplayKey===key)return;replay.sharedReplayKey=key;replay.loadFile(file,{fromRoom:true});window.syncReplayRoomChatGeometry?.();roomSetStatus(replayText('replayLoaded'));}catch(e){roomSetStatus('Não foi possível abrir o replay: '+e.message,true);}},
  onReplayState:state=>{const replay=window.hbr2BoardReplay;if(!replay)return;replay.pendingRoomReplayState=state;if(replay.analysis||state.closed)replay.applyRemoteReplayState(state);},
  onReplayAnnotations:annotations=>{const replay=window.hbr2BoardReplay;if(!replay)return;replay.pendingRoomAnnotations=annotations;if(replay.analysis){replay.applyRemoteRoomAnnotations(annotations);replay.renderReplayJumpCards?.();}},
  onReplayChallenge:challenge=>{const replay=window.hbr2BoardReplay;if(replay)replay.applyRemoteRoomChallenge(challenge);},
  onReplayResponses:responses=>{const replay=window.hbr2BoardReplay;if(replay)replay.applyRemoteRoomChallengeResponses(responses);},
  onExpired:()=>roomSetStatus('Esta sala expirou. Crie uma nova sala para continuar.',true),
  onKicked:(session,data)=>{roomSetStatus(data?.reason==='inactivity'?'Você foi removido automaticamente da sala após 20 minutos sem atividade.':replayText('kickedByOwner'),true);void leaveCollaborativeRoom({keepStatus:true});},
  onConnectionState:(state,session,error)=>{if(state==='reconnecting')roomSetStatus('Conexão perdida. Reconectando à sala automaticamente…',true);else if(state==='reconnected')roomSetStatus('Conexão restaurada. Sala sincronizada novamente.');},
  onError:error=>roomSetStatus('Conexão com a sala interrompida: '+error.message,true)
};}
async function attachRoomSession(session){
 roomSession=session;
 if(roomChatSessionUid!==session.uid){
  roomChatSessionUid=null;roomChatKnownMessageIds=new Set();roomChatHasInitialSnapshot=false;roomChatUnreadCount=0;
 }
 document.getElementById('collaborationDock')?.classList.add('is-connected');
 window.syncReplayRoomChatGeometry?.();
 setRoomChatOpen(false);
 const replay=window.hbr2BoardReplay;
 if(replay){
  replay.setReplayCursorVisibility(false,false);
  replay.roomSession=session;
  replay.roomCanDraw=()=>roomCanDraw();
  replay.roomSetStatus=(message,error=false)=>roomSetStatus(message,error);
  replay.applyRemoteRoomChallenge(replay.currentChallenge);
  replay.applyRemoteRoomChallengeResponses(replay.challengeResponses);
  if(replay.pendingRoomAnnotations&&replay.analysis)replay.applyRemoteRoomAnnotations(replay.pendingRoomAnnotations);
 }
 document.getElementById('activeRoomPanel').hidden=false;
 document.getElementById('roomCodeText').textContent=session.code;
 const url=new URL(location.href);url.searchParams.set('room',session.code);
 document.getElementById('roomInviteLink').value=url.toString();
 document.getElementById('roomCodeInput').value=session.code;
 document.getElementById('createRoomButton').disabled=true;
 document.getElementById('joinRoomButton').disabled=true;
 updateRoomDrawingAccess();
 if(session.canDraw){
  const surface=roomDrawingSurface();
  await session.publishDrawing(surface.draw.toDataURL('image/png'),surface.type);
 }
 if(replay?.analysis&&replay.currentFile&&session.canDraw){
  try{
   await session.publishReplayState(replay.sharedReplayState());
   await session.publishReplayFile(replay.currentFile);
   await session.publishReplayAnnotations(replay.annotationObjects||[]);
  }catch(error){roomSetStatus('Falha ao compartilhar o Replay com a sala: '+error.message,true);}
 }
 roomSetStatus(replayText('connected')+session.code);
}
async function leaveCollaborativeRoom(options={}){const replay=window.hbr2BoardReplay;if(replay?.roomSyncTimer){clearInterval(replay.roomSyncTimer);replay.roomSyncTimer=null;}if(roomSession)await roomSession.leave();roomSession=null;if(replay){replay.roomSession=null;replay.pendingRoomAnnotations=null;replay.applyRemoteRoomAnnotations({});replay.applyRemoteRoomChallenge(null);replay.applyRemoteRoomChallengeResponses({});}clearRoomDrawingLayers();document.getElementById('activeRoomPanel').hidden=true;document.getElementById('collaborationDock')?.classList.remove('is-connected');setRoomChatOpen(false);roomChatKnownMessageIds=new Set();roomChatSessionUid=null;roomChatHasInitialSnapshot=false;roomChatUnreadCount=0;updateRoomChatToggle();document.getElementById('createRoomButton').disabled=false;document.getElementById('joinRoomButton').disabled=false;const url=new URL(location.href);url.searchParams.delete('room');window.history.replaceState({},'',url);if(!options.keepStatus)roomSetStatus(replayText('left'));document.body.classList.remove('room-readonly');}
function setupPixDonation(){
 const dialog=document.getElementById('pixDonationDialog'),form=document.getElementById('pixDonationForm');
 const status=document.getElementById('pixDonationStatus'),result=document.getElementById('pixDonationResult');
 const button=document.getElementById('createPixDonationBtn'),thanksDialog=document.getElementById('pixDonationThanksDialog');
 const amountInput=document.getElementById('pixDonationAmount'),refreshButton=document.getElementById('pixDonationRefreshBtn');
 const storageKey='jojo-haxball-pix-pending-v1';
 let pollTimer=null,activePaymentId='',activePoll=null;
 const money=value=>'R$ '+Number(value||0).toFixed(2).replace('.',',');
 const parseAmount=value=>{let raw=String(value||'').trim().replace(/[^0-9.,]/g,'');if(raw.includes(','))raw=raw.replace(/\./g,'').replace(',','.');else if((raw.match(/\./g)||[]).length>1)raw=raw.replace(/\./g,'');const n=Number(raw);return Number.isFinite(n)?Math.round(n*100)/100:NaN;};
 const formatAmount=value=>Number(value).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
 const savePending=pending=>{try{localStorage.setItem(storageKey,JSON.stringify(pending));}catch(_){}};
 const clearPending=()=>{try{localStorage.removeItem(storageKey);}catch(_){}};
 const stopPolling=(clearStored=false)=>{if(pollTimer)clearTimeout(pollTimer);pollTimer=null;activePaymentId='';activePoll=null;if(clearStored)clearPending();};
 const showThanks=payment=>{stopPolling(true);result.hidden=true;if(refreshButton)refreshButton.hidden=true;if(dialog?.open)dialog.close();const amount=document.getElementById('pixDonationThanksAmount');if(amount)amount.textContent='Sua contribuição de '+money(payment.amount)+' foi confirmada.';if(thanksDialog&&!thanksDialog.open){if(typeof thanksDialog.showModal==='function')thanksDialog.showModal();else thanksDialog.setAttribute('open','');}};
 const startPolling=pending=>{
  const id=String(pending?.id||'');if(!/^\d+$/.test(id))return;
  stopPolling(false);activePaymentId=id;
  const createdAt=Number(pending.createdAt)||Date.now(),expiry=Date.parse(pending.expirationDate||'')||createdAt+30*60*1000;
  const poll=async(manual=false)=>{
   if(activePaymentId!==id)return;if(pollTimer)clearTimeout(pollTimer);
   if(Date.now()-createdAt>45*60*1000){if(status)status.textContent='A cobrança PIX expirou. Gere um novo QR Code para tentar novamente.';stopPolling(true);return;}
   if(manual&&status){status.textContent='Consultando o Mercado Pago…';status.classList.remove('error');}
   if(refreshButton){refreshButton.disabled=true;refreshButton.textContent='↻ Verificando…';}
   try{
    const current=await getPixDonationStatus(id);if(activePaymentId!==id)return;
    if(current.approved||current.status==='approved'){showThanks({amount:current.amount||pending.amount});return;}
    if(['rejected','cancelled','refunded','charged_back'].includes(String(current.status||''))){if(status)status.textContent=current.status==='rejected'?'O Mercado Pago não aprovou este PIX. Gere uma nova cobrança para tentar novamente.':'Esta cobrança PIX foi encerrada. Gere um novo QR Code para contribuir.';stopPolling(true);return;}
    if(Date.now()>expiry+60000){if(status)status.textContent='O prazo deste PIX terminou. Gere um novo QR Code para tentar novamente.';stopPolling(true);return;}
    if(status){status.textContent='PIX criado · '+money(current.amount||pending.amount)+' · aguardando confirmação. Verificação automática a cada 5 segundos.';status.classList.remove('error');}
   }catch(_){if(status){status.textContent='Não foi possível consultar agora. Nova tentativa automática em 5 segundos.';status.classList.remove('error');}}
   finally{if(refreshButton){refreshButton.disabled=false;refreshButton.textContent='↻ Atualizar pagamento';}}
   if(activePaymentId===id)pollTimer=setTimeout(()=>poll(false),5000);
  };
  activePoll=poll;if(refreshButton)refreshButton.hidden=false;poll(false);
 };
 document.querySelectorAll('.openPixDonationBtn').forEach(trigger=>trigger.addEventListener('click',()=>{if(!dialog)return;result.hidden=true;if(refreshButton)refreshButton.hidden=true;if(status){status.textContent='Informe o valor e gere seu QR Code PIX dinâmico.';status.classList.remove('error');}if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}));
 document.querySelectorAll('[data-pix-amount]').forEach(preset=>preset.addEventListener('click',()=>{if(!amountInput)return;amountInput.value=formatAmount(Number(preset.dataset.pixAmount)||0);amountInput.focus();}));
 amountInput?.addEventListener('blur',()=>{const value=parseAmount(amountInput.value);if(Number.isFinite(value)&&value>=0)amountInput.value=formatAmount(value);});
 refreshButton?.addEventListener('click',()=>{if(activePoll)activePoll(true);});
 form?.addEventListener('submit',async event=>{
  event.preventDefault();if(!form.reportValidity())return;const amount=parseAmount(amountInput?.value);
  if(!Number.isFinite(amount)||amount<1||amount>1000){if(status){status.textContent='Informe um valor entre R$ 1,00 e R$ 1.000,00.';status.classList.add('error');}return;}
  if(button){button.disabled=true;button.textContent='⏳ Gerando PIX…';}if(status){status.textContent='Conectando ao Mercado Pago…';status.classList.remove('error');}result.hidden=true;if(refreshButton)refreshButton.hidden=true;
  try{
   const payment=await createPixDonation({amount,name:document.getElementById('pixDonationName').value,email:document.getElementById('pixDonationEmail').value,message:document.getElementById('pixDonationMessage').value});
   if(!payment.id||!payment.qrCode||!payment.qrCodeBase64)throw new Error('O Mercado Pago não retornou o identificador ou QR Code PIX.');
   const image=document.getElementById('pixDonationQrImage');image.src='data:image/png;base64,'+payment.qrCodeBase64;
   document.getElementById('pixDonationCopyCode').value=payment.qrCode;const ticket=document.getElementById('pixDonationTicketLink');ticket.href=payment.ticketUrl||'#';ticket.hidden=!payment.ticketUrl;result.hidden=false;
   const pending={id:String(payment.id),amount:Number(payment.amount),expirationDate:payment.expirationDate||null,createdAt:Date.now()};savePending(pending);if(status)status.textContent='PIX criado · '+money(payment.amount)+' · aguardando confirmação…';startPolling(pending);
  }catch(error){if(status){status.textContent=error?.message||'Não foi possível gerar o PIX.';status.classList.add('error');}}
  finally{if(button){button.disabled=false;button.textContent='Gerar QR Code PIX';}}
 });
 document.getElementById('copyPixDonationCodeBtn')?.addEventListener('click',async()=>{const input=document.getElementById('pixDonationCopyCode');if(!input?.value)return;try{await navigator.clipboard.writeText(input.value);if(status){status.textContent='Código PIX copiado. A confirmação continuará sendo verificada a cada 5 segundos.';status.classList.remove('error');}}catch(_){input.focus();input.select();try{document.execCommand('copy');if(status)status.textContent='Código PIX copiado.';}catch(__){if(status)status.textContent='Selecione e copie o código PIX.';}}});
 try{const pending=JSON.parse(localStorage.getItem(storageKey)||'null');if(pending?.id&&Number(pending.createdAt)>Date.now()-45*60*1000)startPolling(pending);else clearPending();}catch(_){clearPending();}
}

function setupRoomCollaboration(){
  const name=document.getElementById('roomNameInput');
  try{name.value=localStorage.getItem('hbr-room-name')||'';}catch(_){}
  name.addEventListener('change',()=>{try{localStorage.setItem('hbr-room-name',name.value.trim().slice(0,24));}catch(_){}});
  const buttons=[document.getElementById('createRoomButton'),document.getElementById('joinRoomButton')];
  const joinDialog=document.getElementById('roomJoinModal');
  const joinForm=document.getElementById('roomJoinForm');
  const joinNick=document.getElementById('roomJoinNick');
  const joinCode=document.getElementById('roomJoinCode');
  const joinError=document.getElementById('roomJoinError');
  const joinSubmit=document.getElementById('roomJoinSubmit');
  const joinCancel=document.getElementById('roomJoinCancel');
  const openRoomJoinModal=(code=document.getElementById('roomCodeInput').value)=>{
    joinNick.value=name.value.trim().slice(0,24);
    joinCode.value=String(code||document.getElementById('roomCodeInput').value||'').trim().slice(0,12);
    joinError.textContent='';
    if(!joinDialog.open){
      if(typeof joinDialog.showModal==='function')joinDialog.showModal();
      else joinDialog.setAttribute('open','');
    }
    requestAnimationFrame(()=>{joinNick.focus();joinNick.select();});
  };
  joinCancel.addEventListener('click',()=>joinDialog.close());
  joinDialog.addEventListener('cancel',()=>{joinError.textContent='';});
  joinDialog.addEventListener('close',()=>{joinError.textContent='';});
  joinForm.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.target===joinSubmit)return;
    event.preventDefault();
    joinSubmit.click();
  });
  const inviteCode=getRoomCodeFromUrl();
  if(inviteCode){
    document.getElementById('roomCodeInput').value=inviteCode;
    roomSetStatus(replayText('inviteDetected'));
    requestAnimationFrame(()=>{
      document.querySelector('[data-tab="replays"]')?.click();
      openRoomJoinModal(inviteCode);
    });
  }
  document.getElementById('createRoomButton').addEventListener('click',async()=>{
    buttons.forEach(b=>b.disabled=true);roomSetStatus(replayText('creating'));
    try{await attachRoomSession(await createRoom(name.value,roomSnapshot(),roomCallbacks()));}
    catch(e){buttons.forEach(b=>b.disabled=false);roomSetStatus(replayText('createError')+e.message,true);}
  });
  document.getElementById('joinRoomButton').addEventListener('click',()=>openRoomJoinModal());
  joinForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if(joinSubmit.disabled)return;
    const nick=joinNick.value.trim().slice(0,24);
    const code=joinCode.value.trim().slice(0,12);
    joinError.textContent='';
    if(!nick){
      joinError.textContent='Digite seu nick para entrar na sala.';
      joinNick.focus();
      return;
    }
    if(!code){
      joinError.textContent='Informe o código da sala.';
      joinCode.focus();
      return;
    }
    name.value=nick;
    document.getElementById('roomCodeInput').value=code;
    try{localStorage.setItem('hbr-room-name',nick);}catch(_){}
    buttons.forEach(b=>b.disabled=true);
    joinSubmit.disabled=true;joinCancel.disabled=true;
    roomSetStatus(replayText('joining'));
    try{
      await attachRoomSession(await joinRoom(code,nick,roomCallbacks()));
      joinDialog.close();
    }catch(e){
      buttons.forEach(b=>b.disabled=false);
      joinError.textContent=replayText('joinError')+e.message;
      joinNick.focus();
    }finally{
      joinSubmit.disabled=false;joinCancel.disabled=false;
    }
  });
  document.getElementById('copyRoomInviteButton').addEventListener('click',async()=>{
    const input=document.getElementById('roomInviteLink');
    try{await navigator.clipboard.writeText(input.value);roomSetStatus(replayText('copied'));}
    catch(_){input.focus();input.select();roomSetStatus(replayText('copy'));}
  });
  document.getElementById('leaveRoomButton').addEventListener('click',()=>leaveCollaborativeRoom().catch(e=>roomSetStatus(e.message,true)));
  document.getElementById('roomChatToggleBtn')?.addEventListener('click',()=>{
   const sidebar=document.querySelector('.replay-room-sidebar');
   setRoomChatOpen(!sidebar?.classList.contains('room-chat-open'));
  });
  const send=async()=>{
    const input=document.getElementById('roomMessageInput');
    if(!roomSession||roomSession.chatMuted||!input.value.trim())return;
    try{await roomSession.sendChat(input.value);input.value='';}
    catch(e){roomSetStatus('Falha no chat: '+e.message,true);}
  };
  document.getElementById('sendRoomMessageButton').addEventListener('click',send);
  document.getElementById('roomMessageInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}});
  updateRoomChatComposer();
  let lastActivitySentAt=0;
  const reportRoomActivity=event=>{
   if(!roomSession||!event.isTrusted)return;
   const now=Date.now();if(now-lastActivitySentAt<45000)return;
   lastActivitySentAt=now;
   roomSession.publishActivity().catch(()=>{});
  };
  ['pointerdown','keydown','input','change','wheel','touchstart'].forEach(type=>document.addEventListener(type,reportRoomActivity,{capture:true,passive:type==='wheel'||type==='touchstart'}));
  document.querySelectorAll('.tab[data-tab]').forEach(tab=>tab.addEventListener('click',()=>requestAnimationFrame(()=>{if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);})));
  window.addEventListener('resize',()=>{if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
  let lastCursorAt=0;
  const bindCursorTarget=target=>{
   if(!target)return;
   target.addEventListener('pointermove',event=>{
    if(!roomSession||!roomCanDraw())return;
    const now=Date.now();if(now-lastCursorAt<100)return;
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

  board.style.backgroundImage = `url('${config.backgroundImage}'), url('/assets/stadium-futsal-fallback.svg')`;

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

  if (mode === 'focus') {
    const dx=pos.x-startPos.x,dy=pos.y-startPos.y,rx=Math.max(26,Math.abs(dx)/2),ry=Math.max(26,Math.abs(dy)/2),cx=startPos.x+dx/2,cy=startPos.y+dy/2;
    ctx.save();ctx.beginPath();ctx.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);ctx.fillStyle=color;ctx.globalAlpha=.16;ctx.fill();ctx.globalAlpha=1;
    ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,Number(document.getElementById("sizePicker").value)||4);ctx.setLineDash([8,5]);ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(cx,cy,4,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.restore();
  } else if (mode === 'line') {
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
  const target=e.target;
  if(target&&(target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(target.tagName)))return;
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
  if (mode !== null && !erasing && !shadowsEnabled) {
    mode = null;
    erasing = false;
    draw.style.pointerEvents = "none";
    updateActiveButtons(shadowsEnabled ? 'toggleShadowBtn' : null);
    console.log('Modo de desenho desativado (Ctrl+D)');
  } else {
    shadowsEnabled = false;
    erasing = false;
    mode = 'free';
    draw.style.pointerEvents = "auto";
    updateActiveButtons('drawOnBtn');
    document.getElementById("freeBtn")?.classList.add('active');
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
    shadowsEnabled = false;
    updateActiveButtons(null);
    console.log('Modo shadow desativado (Ctrl+S)');
  } else {
    shadowsEnabled = true;
    erasing = false;
    mode = null;
    drawing = false;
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
  document.querySelectorAll('.shape-menu button, .tactical-mode-buttons button, #drawOnBtn, #eraseBtn, #drawOffBtn, #toggleShadowBtn').forEach(btn => {
    btn.classList.remove('active');
  });
  if (activeButtonId) document.getElementById(activeButtonId)?.classList.add('active');
  const drawingIsActive=mode!==null&&!erasing&&!shadowsEnabled;
  const drawButton=document.getElementById('drawOnBtn'),shadowButton=document.getElementById('toggleShadowBtn');
  drawButton?.classList.toggle('active',drawingIsActive);
  drawButton?.setAttribute('aria-pressed',String(drawingIsActive));
  shadowButton?.classList.toggle('active',Boolean(shadowsEnabled));
  shadowButton?.setAttribute('aria-pressed',String(Boolean(shadowsEnabled)));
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
  constructor(){this.currentTab='tactical';this.initTabs();
    const rotaInicial={'/replays':'replays','/replay':'replays','/desafios':'challenge','/desafio':'challenge','/tactical-board':'tactical','/quadro-tatico':'tactical'}[location.pathname]
      ||({desafios:'challenge',desafio:'challenge',replay:'replays',quadro:'tactical',tactical:'tactical'})[new URLSearchParams(location.search).get('tab')]||new URLSearchParams(location.search).get('tab');
    if(rotaInicial&&rotaInicial!=='tactical')requestAnimationFrame(()=>this.switchTab(rotaInicial));
    addEventListener('popstate',e=>{const t=e.state?.tab||{'/replays':'replays','/replay':'replays','/desafios':'challenge','/desafio':'challenge','/tactical-board':'tactical','/quadro-tatico':'tactical','/twitch':'stream','/youtube':'videos'}[location.pathname];if(t){window.__pop1718=1;this.switchTab(t);window.__pop1718=0;}});}
  initTabs(){
    document.querySelectorAll('.tab').forEach(button=>{
      button.addEventListener('click',()=>{const tabName=button.dataset.tab;if(tabName)this.switchTab(tabName);});
    });
  }
  switchTab(tabName){tabName=({desafios:'challenge',desafio:'challenge',replay:'replays',quadro:'tactical'})[tabName]||tabName;
    const activeButton=document.querySelector('[data-tab="' + tabName + '"]');
    const activeContent=document.getElementById(tabName + '-tab');
    if(!activeButton||!activeContent)return;
    document.querySelectorAll('.tab').forEach(tab=>tab.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content=>content.classList.remove('active'));
    activeButton.classList.add('active');activeContent.classList.add('active');this.currentTab=tabName;
    const rota1645={replays:'/replays',challenge:'/desafios',tactical:'/tactical-board',stream:'/twitch',videos:'/youtube'}[tabName];
    if(rota1645&&location.pathname!==rota1645&&!window.__pop1718)window.history.pushState({tab:tabName},'',rota1645);
    if(tabName==='replays')requestAnimationFrame(()=>{window.hbr2BoardReplay?.resizeHandler?.();if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
    if(tabName==='tactical')requestAnimationFrame(()=>{resizeCanvas();placePlayers();if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);});
  }
}

// Sistema de Reprodutor HBR2

Object.assign(replayTranslations.pt,{hideMouse:'Ocultar mouse',showMouse:'Mostrar mouse',away:'Ausente'});
Object.assign(replayTranslations.en,{away:'Away'});
Object.assign(replayTranslations.es,{away:'Ausente'});
Object.assign(replayTranslations.tr,{away:'Uzakta'});
Object.assign(replayTranslations.en,{hideMouse:'Hide cursors',showMouse:'Show cursors'});
Object.assign(replayTranslations.es,{hideMouse:'Ocultar cursores',showMouse:'Mostrar cursores'});
Object.assign(replayTranslations.tr,{hideMouse:'Fareleri gizle',showMouse:'Fareleri göster'});

class HBR2BoardReplay {
  constructor() {
    this.worker=null; this.analysis=null; this.frames=[]; this.frameCursor=0; this.playCursor=0;
    this.isPlaying=false; this.animationId=null; this.lastAnimationTime=0; this.speed=1;
    this.snapshot=null; this.replayPlayers=[]; this.playerByReplayId=new Map(); this.events=[]; this.activeEventFilter='all';this.activeEventSearch='';this.activeEventMatchFilter='all';this.kickFlashByMatchPlayer=new Map();this.currentScoreline={red:0,blue:0};
    this.scale={halfX:420,halfY:200}; this.zoom=1;this.cameraOffsetX=0;this.cameraOffsetY=0;this.cameraPanMode=true; this.stadium=null; this.stadiumCanvas=null; this.replayFallbackFieldImage=null; this.viewTransform=null; this.resizeHandler=null; this.positionsEvery=2; this.stadiumTextureImages=new Map();
    this.connectedMatches=null;this.connectionCandidates=[];this.heatmapMode='movement';this.followTargetId='ball';this.showReplayCursors=false;this.eventPage=0;this.eventPageSize=15;this.deferredRoomPlaybackState=null;this.goalkeepersByMatch=new Map();this.savesByPlayer=new Map();this.estimatedSaveEvents=[];this.manualMvpPlayerId=null;this.useDefaultUniform=false;
    this.roomSyncTimer=null;this._applyingRemoteReplay=false;this._loadingSharedReplay=false;
    this._remotePlaybackOwner=null;this.sharedReplayKey=null;this.pendingRoomReplayState=null;this.currentFile=null;this.replayLoop={startFrame:null,endFrame:null,matchIndex:0,enabled:false,capturing:false};
    this.playbackAnnotationKeys=[];this._exportingClip=false;this.deferredRoomPlaybackState=null;
    this.replayCapture=null;this.replayCaptureTimer=null;this.replayCaptureSegments=[];this.captureSegmentRecording=null;this.activeReplaySegmentId=null;this.cameraDrag=null;
    this.replayGifMode=null;this.galleryFilter='frames';
  }
  init() {
    this.fileInput=document.getElementById('hbr2FileInput');
    this.importButton=document.getElementById('replayImportBtn');
    this.closeButton=document.getElementById('replayCloseBtn');
    this.playButton=document.getElementById('replayPlayBtn');
    this.timeline=document.getElementById('replayTimeline');
    this.speedSelect=document.getElementById('replaySpeed');
    this.followSelect=document.getElementById('replayFollowTarget');
    this.replayBoard=document.getElementById('replayBoard');
    this.replayPlayersLayer=document.getElementById('replayPlayers');
    this.annotationCanvas=document.getElementById('replayDrawLayer');
    this.annotationContext=this.annotationCanvas?.getContext('2d');
    this.annotationEnabled=false;this.annotationMode='free';this.annotationDrawing=false;this.annotationStart=null;this.annotationLast=null;this.annotationShadowTarget=null;this.annotationShadowBaseCanvas=null;this.manualMarkerPositions=new Map();this.manualPositionFrameIndex=null;this.focusedReplayTarget=null;this.annotationColor='#b917ff';this.annotationColor1='#b917ff';this.annotationColor2='#ffb454';this.annotationActiveColor=1;this.annotationSize=3;this.annotationEraserSize=22;this.annotationDpr=1;this.annotationHistory=[];this.annotationObjects=[];this.annotationUndoStack=[];this.annotationRedoStack=[];this.annotationDraft=null;this.annotationSelectedId=null;this.annotationFocusShape='circle';this.focusShadeEnabled=false;this.remoteAnnotationsByUid={};this.replayPassLines=false;this.currentReplayHash=null;this.galleryLimit=30;this.galleryExpanded=true;this.galleryItems=[];this.galleryRestoreIndex=-1;this.currentChallenge=null;this.challengeResponses={};this.tacticalAnimationSteps=[];this.tacticalAnimationHandle=null;this.boardFrameTransferSnapshot=null;
    this.heatmapTeam='red';this.selectedHeatPlayerId=null;this.connectedMatches=null;this.connectionCandidates=[];this.heatmapMode='movement';this.pauseOnBoardClick=false;this.replayShotLane=false;this.replayAutoDetours=true;this.replayHotkeys=readReplayHotkeys();
    if(!this.fileInput||!this.importButton) return;
    this.replayText=replayText;
    this.annotationController=new ReplayAnnotationController(this);
    this.canDrawReplay=()=>requireRoomDrawAccess();
    this.bindAnnotationTools();
    this.bindTacticalBoardTools();
    this.bindScoreSheetTools();
    this.bindReplayHelp();
    this.setupReplayLoopControls();
    this.replayBoard?.setAttribute('tabindex','-1');
    this.replayBoard?.addEventListener('pointerdown',event=>{
      this.replayBoard?.focus({preventScroll:true});
      if(this.annotationController)this.annotationController.lastPointerWorld=this.annotationController.world(event);
      if(this.isPlaying&&this.pauseOnBoardClick)this.pause();
    });
    this.replayBoard?.addEventListener('pointermove',event=>{
      if(this.cameraDrag&&this.cameraDrag.pointerId===event.pointerId){
        const dx=event.clientX-this.cameraDrag.lastX,dy=event.clientY-this.cameraDrag.lastY;
        this.cameraDrag.lastX=event.clientX;this.cameraDrag.lastY=event.clientY;
        const scale=Math.max(.0001,Number(this.viewTransform?.scale)||1);
        this.cameraOffsetX=Math.max(-this.scale.halfX*1.5,Math.min(this.scale.halfX*1.5,this.cameraOffsetX-dx/scale));
        this.cameraOffsetY=Math.max(-this.scale.halfY*1.5,Math.min(this.scale.halfY*1.5,this.cameraOffsetY-dy/scale));
        this.applyFrame(this.frameCursor);event.preventDefault();return;
      }
      if(this.annotationController)this.annotationController.lastPointerWorld=this.annotationController.world(event);
    });
    this.replayBoard?.addEventListener('pointerdown',event=>{
      if(!this.analysis||!this.cameraPanMode||(event.button!==0&&event.button!==1)||(event.button===0&&this.annotationEnabled))return;
      this.cameraDrag={pointerId:event.pointerId,lastX:event.clientX,lastY:event.clientY};
      try{this.replayBoard.setPointerCapture(event.pointerId);}catch(_){}
      event.preventDefault();
    });
    const finishCameraDrag=event=>{
      if(!this.cameraDrag||(event?.pointerId!==undefined&&this.cameraDrag.pointerId!==event.pointerId))return;
      this.cameraDrag=null;
      if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
        this._remotePlaybackOwner=roomSession.uid;
        this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,cameraOffsetX:this.cameraOffsetX,cameraOffsetY:this.cameraOffsetY,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
      }
    };
    this.replayBoard?.addEventListener('pointerup',finishCameraDrag);
    this.replayBoard?.addEventListener('pointercancel',finishCameraDrag);
    window.addEventListener('keydown',event=>this.handleReplayHotkeys(event),{capture:true});
    document.querySelectorAll('[data-heatmap-team]').forEach(button=>button.addEventListener('click',()=>{
      this.heatmapTeam=button.dataset.heatmapTeam;
      document.querySelectorAll('[data-heatmap-team]').forEach(item=>item.classList.toggle('active',item===button));
      this.renderHeatmaps();
    }));
    document.querySelectorAll('[data-heatmap-mode]').forEach(button=>button.addEventListener('click',()=>{
      this.heatmapMode=button.dataset.heatmapMode||'movement';
      document.querySelectorAll('[data-heatmap-mode]').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-pressed',String(active));});
      this.renderHeatmaps();
    }));
    document.getElementById('replayShotLaneToggle')?.addEventListener('click',event=>{this.replayShotLane=!this.replayShotLane;this.syncReplayAnalysisButtons();this.annotationController?.render();this.publishSharedReplayState();});
    document.getElementById('replayCameraMoveToggle')?.addEventListener('click',()=>this.setCameraPanMode(!this.cameraPanMode));
    this.setCameraPanMode(this.cameraPanMode,false);
    document.getElementById('replayToggleMouseBtn')?.addEventListener('click',()=>this.setReplayCursorVisibility(!this.showReplayCursors));
    let savedReplayCursorVisibility='true';
    try{savedReplayCursorVisibility=localStorage.getItem('hbr-replay-show-cursors')??'true';}catch(_){}
    this.setReplayCursorVisibility(savedReplayCursorVisibility!=='false',false);
    document.getElementById('replayHeatmapPlayerSelect')?.addEventListener('change',event=>{
      const selected=this.playerMetrics?.find(player=>String(player.id)===String(event.target.value));
      this.selectedHeatPlayerId=selected?.id??null;
      this.selectedHeatPlayerName=selected?.nick||'';
      this.renderHeatmaps();this.renderPlayerDossier();this.annotationController?.render();this.publishSharedReplayState();
    });
    document.getElementById('replayDefaultUniformToggle')?.addEventListener('change',event=>{
      this.useDefaultUniform=Boolean(event.target.checked);
      this.replayPlayers.forEach(player=>this.drawReplayAvatar(player));
    });
    document.getElementById('replayConnectMatchesBtn')?.addEventListener('click',()=>this.connectSelectedMatches());
    document.getElementById('replayDisconnectMatchesBtn')?.addEventListener('click',()=>this.disconnectMatches());
    document.getElementById('replayZoomInBtn')?.addEventListener('click',()=>this.adjustZoom(1));
    document.getElementById('replayZoomOutBtn')?.addEventListener('click',()=>this.adjustZoom(-1));
    document.querySelectorAll('[data-replay-event-filter]').forEach(button=>button.addEventListener('click',()=>{
      this.activeEventFilter=button.dataset.replayEventFilter||'all';this.eventPage=0;
      document.querySelectorAll('[data-replay-event-filter]').forEach(item=>item.classList.toggle('active',item===button));
      this.renderEventList();
    }));
    document.getElementById('replayEventSearch')?.addEventListener('input',event=>{this.activeEventSearch=event.target.value||'';this.eventPage=0;this.renderEventList();});
    document.getElementById('replayEventPeriodFilter')?.addEventListener('change',event=>{this.activeEventMatchFilter=event.target.value||'all';this.eventPage=0;this.renderEventList();});
    document.getElementById('replayEventPreviousPage')?.addEventListener('click',()=>{this.eventPage=Math.max(0,this.eventPage-1);this.renderEventList();});
    document.getElementById('replayEventNextPage')?.addEventListener('click',()=>{this.eventPage++;this.renderEventList();});
    const openReplayFile=()=>{if(roomSession&&!roomCanDraw()){this.setStatus('O dono da sala precisa liberar sua permissão para importar replays.',true);return;}this.fileInput.click();};
    [this.importButton,document.getElementById('replayImportTopBtn')].filter(Boolean).forEach(button=>button.addEventListener('click',openReplayFile));
    this.fileInput.addEventListener('change',e=>{
      const file=e.target.files&&e.target.files[0];
      if(file) this.loadFile(file);
      this.fileInput.value='';
    });
    this.closeButton.addEventListener('click',()=>this.closeReplay());
    this.playButton.addEventListener('click',()=>this.togglePlayback());
    document.getElementById('replayBackBtn').addEventListener('click',()=>{this.pause();this.setFrame(this.frameCursor-1);});
    document.getElementById('replayForwardBtn').addEventListener('click',()=>{this.pause();this.setFrame(this.frameCursor+1);});
    document.getElementById('replayResetFrameBtn').addEventListener('click',()=>{this.pause();this.resetManualReplayPositions();this.setStatus('Posições originais do frame restauradas.');});
    document.getElementById('replaySeekBackBtn').addEventListener('click',()=>this.skipSeconds(-5));
    document.getElementById('replaySeekForwardBtn').addEventListener('click',()=>this.skipSeconds(5));
    this.timeline.addEventListener('input',()=>{this.pause();this.setFrame(Number(this.timeline.value));});
    this.followSelect?.addEventListener('change',()=>{
      this.followTargetId=String(this.followSelect.value||'');
      if(this.analysis)this.applyFrame(this.frameCursor);else this.updateCameraTransform(this.frameCursor);
      if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
        this._remotePlaybackOwner=roomSession.uid;
        this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,cameraOffsetX:this.cameraOffsetX,cameraOffsetY:this.cameraOffsetY,connectedMatches:this.connectedMatches,followTarget:this.followTargetId});
      }
    });
    this.speedSelect.addEventListener('change',()=>{
      this.speed=Number(this.speedSelect.value)||1;
      if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
        this._remotePlaybackOwner=roomSession.uid;
        this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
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
    if(roomSession&&!options.fromRoom&&!roomCanDraw()){this.setStatus('O dono da sala precisa liberar sua permissão para importar e compartilhar replays.',true);return;}
    if(roomSession&&!options.fromRoom&&file.size>8*1024*1024){this.setStatus('Na sala compartilhada, o HBR2 pode ter no máximo 8 MB. Fora da sala, o limite local é 50 MB.',true);return;}
    this._loadingSharedReplay=Boolean(options.fromRoom);
    if(!file.name.toLowerCase().endsWith('.hbr2')){this._loadingSharedReplay=false;this.setStatus('Escolha um arquivo com extensão .hbr2.',true);return;}
    if(file.size>50*1024*1024){this._loadingSharedReplay=false;this.setStatus('O arquivo ultrapassa o limite de 50 MB.',true);return;}
    if(this.replayGifMode)await this.exitReplayGifMode({resumePrevious:false});
    if(this.worker)this.worker.terminate();
    this.pause();
    if(this.snapshot)this.restoreBoard();
    this.analysis=null;this.frames=[];this.events=[];this.stopReplayCapture();this.annotationObjects=[];this.remoteAnnotationsByUid={};this.playbackAnnotationKeys=[];this.annotationUndoStack=[];this.annotationRedoStack=[];this._annotationUiFrameKey=null;this.annotationController&&(this.annotationController.selectedId=null);this.clearAnnotations(false);
    document.getElementById('replayScorebar').hidden=true;
    
    document.getElementById('replayControls').hidden=true;
    const annotationPanel=document.getElementById('replayStudioAnnotationPanel');if(annotationPanel)annotationPanel.hidden=true;
    document.getElementById('replayAnalysis').hidden=true;
    this.closeButton.disabled=true;
    this.setStatus('Lendo arquivo HBR2…');
    let finishLoad;const loadComplete=new Promise(resolve=>{finishLoad=resolve;});
    document.getElementById('replayProgressWrap').hidden=false;
    document.getElementById('replayProgressBar').style.width='0%';
    document.getElementById('replayProgressText').textContent='0%';
    try {
      const buffer=await file.arrayBuffer();
      if(buffer.byteLength<12)throw new Error('O arquivo é muito pequeno para ser um replay HBR2.');
      const bytes=new Uint8Array(buffer);
      if(globalThis.crypto?.subtle){const digest=await crypto.subtle.digest('SHA-256',buffer);this.currentReplayHash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');}
      else this.currentReplayHash=String(file.size)+'-'+file.lastModified+'-'+file.name;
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
        if(message.type==='error'){this._loadingSharedReplay=false;this.finishProgress();this.setStatus(message.message||'Falha ao decodificar o replay.',true);finishLoad(null);return;}
        if(message.type==='complete'){
          this.finishProgress();
          try{
            this.activateReplay(message.data,file.name,file.size);
            this.currentFile=file;
            if(roomSession&&!options.fromRoom){
              this.publishSharedReplayState({frameIndex:0,playing:false,closed:false})
                .then(()=>roomSession.publishReplayFile(file))
                .then(()=>roomSetStatus('Replay carregado e compartilhado com a sala.'))
                .catch(error=>roomSetStatus('Replay local carregado, mas não compartilhado: '+error.message,true));
            }
            const pending=this.pendingRoomReplayState;
            this.pendingRoomReplayState=null;
            this._loadingSharedReplay=false;
            if(pending)this.applyRemoteReplayState(pending);
            if(this.pendingRoomAnnotations)this.applyRemoteRoomAnnotations(this.pendingRoomAnnotations);
            this.applyRemoteRoomChallenge(this.currentChallenge);
            this.applyRemoteRoomChallengeResponses(this.challengeResponses);
            this.annotationController?.renderList();this.annotationController?.renderTimeline();finishLoad(this);
          }catch(error){this._loadingSharedReplay=false;this.setStatus(error.message||'Não foi possível exibir os dados do replay.',true);finishLoad(null);}
        }
      };
      this.worker.onerror=e=>{this._loadingSharedReplay=false;this.finishProgress();this.setStatus('Erro no decodificador: '+(e.message||'falha no worker.'),true);finishLoad(null);};
      this.worker.postMessage({buffer},[buffer]);
      return await loadComplete;
    } catch(error){this._loadingSharedReplay=false;this.finishProgress();this.setStatus(error.message||'Não foi possível abrir o arquivo.',true);finishLoad(null);return null;}
  }
  activateReplay(data,filename,bytes) {
    if(!data||!Array.isArray(data.positions)||!data.positions.length)throw new Error('O arquivo foi reconhecido, mas não contém frames reproduzíveis.');
    this.analysis=data;this.frames=data.positions;this.positionsEvery=data.positionsEvery||2;this.zoom=1;this.cameraOffsetX=0;this.cameraOffsetY=0;this.followTargetId='ball';this.setCameraPanMode(true);this.connectedMatches=null;this.connectionCandidates=[];this.estimatedSaveEvents=[];this.manualMvpPlayerId=null;this.replayLoop={startFrame:null,endFrame:null,matchIndex:0,enabled:false,capturing:false};
    this.replayCaptureSegments=[];this.captureSegmentRecording=null;this.activeReplaySegmentId=null;
    this.replayActiveStage=1;this.replayStageDurationMs=3000;
    this.stadium=(data.matches||[]).map(m=>m.stadium).find(st=>st&&Array.isArray(st.vertexes)&&Array.isArray(st.segments))||null;
    this.frameCursor=0;this.playCursor=0;this.buildReplayEvents();this.renderReplayJumpCards();this.captureBoard();this.resizeReplayAnnotations();this.calculateScale();
    if(this.stadium)this.renderStadium();
    this.createReplayMarkers();
    this.populateFollowTargets();
    this.renderEventList();this.renderStats();this.renderGallery();
    document.getElementById('replayScorebar').hidden=false;
    
    if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);
    this.timeline.max=String(this.frames.length-1);this.timeline.value='0';
    document.getElementById('replayControls').hidden=false;document.getElementById('replayTimelineRow').hidden=false;document.getElementById('replayAnalysis').hidden=false;
    const annotationPanel=document.getElementById('replayStudioAnnotationPanel');if(annotationPanel)annotationPanel.hidden=false;
    document.getElementById('replayScorebar').hidden=false;
    document.getElementById('replayCloseBtn').disabled=false;
    document.getElementById('replayFileMeta').textContent=filename+' · '+(bytes/1024).toFixed(1)+' KB · HBR2 v'+data.header.version+' · '+this.formatTime(data.totalFrames/60)+' · '+this.frames.length.toLocaleString()+' frames';
    document.getElementById('replayTotalTime').textContent=this.formatTime(data.totalFrames/60);
    this.setStatus(this.stadium?'Replay carregado com o estádio original e posições reais. Pause para analisar e desenhar.':'Replay carregado com posições reais; este arquivo não forneceu geometria completa do estádio.');
    this.setFrame(0);this.updateReplayLoopUi();this.updateReplayCaptureUi();this.annotationController?.syncStageUi?.();
    requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('replayStudioAnalysisBar')?.scrollIntoView({behavior:'smooth',block:'start'})));
  }
  bindAnnotationTools() {
    this.annotationController?.bind();
    document.getElementById('replayDrawColor')?.addEventListener('input',event=>{this.annotationColor1=event.target.value;this.setAnnotationActiveColor(1);});
    document.getElementById('replayDrawColor2')?.addEventListener('input',event=>{this.annotationColor2=event.target.value;this.setAnnotationActiveColor(2);});
    const syncQuickColor=(quickId,mainId,index)=>{
      const quick=document.getElementById(quickId),picker=document.getElementById(mainId);
      if(quick&&picker){
        quick.value=picker.value;
        quick.addEventListener('input',event=>{
          picker.value=event.target.value;
          if(index===1){this.annotationColor1=event.target.value;this.setAnnotationActiveColor(1);}
          else{this.annotationColor2=event.target.value;this.setAnnotationActiveColor(2);}
        });
        picker.addEventListener('input',()=>{quick.value=picker.value;});
      }
    };
    syncQuickColor('replayQuickDrawColor','replayDrawColor',1);
    syncQuickColor('replayQuickDrawColor2','replayDrawColor2',2);
    document.getElementById('replayDrawColor1Label')?.addEventListener('click',()=>this.setAnnotationActiveColor(1));
    document.getElementById('replayDrawColor2Label')?.addEventListener('click',()=>this.setAnnotationActiveColor(2));
    document.getElementById('replayDrawSize')?.addEventListener('input',event=>{this.annotationSize=Number(event.target.value)||3;const output=document.getElementById('replayDrawSizeValue');if(output)output.textContent=this.annotationSize+' px';});
    const strokeOutput=document.getElementById('replayDrawSizeValue');if(strokeOutput)strokeOutput.textContent=this.annotationSize+' px';
    const eraserOutput=document.getElementById('replayEraserSizeValue');if(eraserOutput)eraserOutput.textContent=this.annotationEraserSize+' px';
    document.getElementById('replaySaveFrameBtn')?.addEventListener('click',()=>this.saveGalleryCapture());
    document.getElementById('replayCaptureStartBtn')?.addEventListener('click',()=>this.startReplayCapture());
    document.getElementById('replayCapturePauseBtn')?.addEventListener('click',()=>this.toggleReplayCapturePause());
    document.getElementById('replayCaptureGifBtn')?.addEventListener('click',()=>this.downloadReplayCaptureGif());
    document.getElementById('replayGifUploadBtn')?.addEventListener('click',()=>document.getElementById('replayGifFileInput')?.click());
    document.getElementById('replayGifFileInput')?.addEventListener('change',event=>{
      const file=event.target.files?.[0];if(file)this.importReplayGif(file);event.target.value='';
    });
    document.getElementById('replayGifGalleryBtn')?.addEventListener('click',async()=>{
      await this.setGalleryFilter('gifs');
      const dialog=document.getElementById('replayGalleryDialog');if(dialog&&!dialog.open)dialog.showModal();
    });
    document.getElementById('replayGifStageReturnBtn')?.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();this.exitReplayGifMode();
    });
    ['replayGalleryFramesTab','replayGalleryDialogFramesTab'].forEach(id=>document.getElementById(id)?.addEventListener('click',()=>this.setGalleryFilter('frames')));
    ['replayGalleryGifsTab','replayGalleryDialogGifsTab'].forEach(id=>document.getElementById(id)?.addEventListener('click',()=>this.setGalleryFilter('gifs')));
    document.getElementById('replayGalleryOpenBtn')?.addEventListener('click',async()=>{await this.renderGallery();const dialog=document.getElementById('replayGalleryDialog');if(dialog&&!dialog.open)dialog.showModal();});
    document.getElementById('replayGalleryExpandBtn')?.addEventListener('click',()=>{const items=document.getElementById('replayGalleryItems');this.setGalleryExpanded(Boolean(items?.hidden));});
    document.getElementById('replayGalleryInlinePreviousBtn')?.addEventListener('click',()=>this.restoreGalleryStep(-1));
    document.getElementById('replayGalleryInlineNextBtn')?.addEventListener('click',()=>this.restoreGalleryStep(1));
    document.getElementById('replayExportClipBtn')?.addEventListener('click',()=>this.exportReplayClip());
    document.querySelectorAll('input[name="replayExportFormatChoice"]').forEach(input=>input.addEventListener('change',event=>{
      const format=document.getElementById('replayExportFormat');if(format)format.value=event.target.value;
      this.renderReplayExportPreview();
    }));
    ['replayExportFollowTarget','replayExportShowSiteLink','replayExportSitePosition','replayExportIncludeDrawings'].forEach(id=>{
      document.getElementById(id)?.addEventListener('change',()=>this.renderReplayExportPreview());
    });
    document.getElementById('replayGalleryLimit')?.addEventListener('change',event=>{this.galleryLimit=Math.max(5,Math.min(100,Number(event.target.value)||30));try{localStorage.setItem('hbr-gallery-limit',String(this.galleryLimit));}catch(_){}this.renderGallery();});
    document.getElementById('replayGalleryPreviousBtn')?.addEventListener('click',()=>this.restoreGalleryStep(-1));
    document.getElementById('replayGalleryNextBtn')?.addEventListener('click',()=>this.restoreGalleryStep(1));
    document.getElementById('replayToBoardBtn')?.addEventListener('click',()=>this.sendFrameToTacticalBoard());
    document.getElementById('replayMarkMomentBtn')?.addEventListener('click',()=>this.markCurrentMoment());
    document.getElementById('replayChallengeBtn')?.addEventListener('click',()=>this.createRoomChallenge());
    document.getElementById('replaySubmitChallengeBtn')?.addEventListener('click',()=>this.submitRoomChallengeResponse());
    document.getElementById('replayEndChallengeBtn')?.addEventListener('click',()=>this.endRoomChallenge());
    document.getElementById('replayLocalChallengeSaveBtn')?.addEventListener('click',()=>this.saveLocalChallengeResponse());
    document.getElementById('replayNewsDownloadHighlightBtn')?.addEventListener('click',event=>{document.getElementById('replayWhatsNewDialog')?.close();this.downloadLatestHighlight(event.currentTarget);});
    try{this.galleryLimit=Math.max(5,Math.min(100,Number(localStorage.getItem('hbr-gallery-limit'))||30));}catch(_){}
    const limit=document.getElementById('replayGalleryLimit');if(limit)limit.value=String(this.galleryLimit);
    this.setGalleryExpanded(true);
  }
  setAnnotationActiveColor(index) {
    this.annotationActiveColor=index===2?2:1;
    const picker=document.getElementById(this.annotationActiveColor===2?'replayDrawColor2':'replayDrawColor');
    if(picker){if(this.annotationActiveColor===1)this.annotationColor1=picker.value;else this.annotationColor2=picker.value;}
    this.annotationColor=this.annotationActiveColor===2?this.annotationColor2:this.annotationColor1;
    const quick=document.getElementById(this.annotationActiveColor===2?'replayQuickDrawColor2':'replayQuickDrawColor');
    if(quick&&picker)quick.value=picker.value;
    document.getElementById('replayDrawColor1Label')?.classList.toggle('active',this.annotationActiveColor===1);
    document.getElementById('replayDrawColor2Label')?.classList.toggle('active',this.annotationActiveColor===2);
  }
  setAnnotationEnabled(enabled) { this.annotationController?.setEnabled(enabled); }
  setAnnotationTool(mode) { this.annotationController?.setTool(mode); }
  resizeReplayAnnotations() {
    if(!this.annotationCanvas||!this.replayBoard)return;
    const rect=this.replayBoard.getBoundingClientRect();if(!rect.width||!rect.height)return;
    const dpr=Math.min(2,window.devicePixelRatio||1),width=Math.round(rect.width*dpr),height=Math.round(rect.height*dpr);
    if(this.annotationCanvas.width!==width||this.annotationCanvas.height!==height){
      this.annotationCanvas.width=width;this.annotationCanvas.height=height;this.annotationDpr=dpr;
      this.annotationContext=this.annotationCanvas.getContext('2d');
    }
    this.annotationController?.render();
  }
  annotationPoint(event) { return this.annotationController?.point(event)||{x:0,y:0}; }
  annotationPointWorld(event) { return this.annotationController?.world(event)||{x:0,y:0}; }
  getReplayTargetWorld(target,original=false) { return this.annotationController?.targetWorld(target,original)||{x:0,y:0}; }
  pushAnnotationHistory() { this.annotationController?.snapshotUndo(); }
  undoAnnotations() { this.annotationController?.undo(); }
  publishAnnotationObjects() { this.annotationController?.publish(); }
  applyRemoteRoomAnnotations(data) { this.annotationController?.applyRemote(data); }
  renderAnnotationObjects() { this.annotationController?.render(); }
  renderAnnotationList() { this.annotationController?.renderList(); }
  renderAnnotationTimelineMarkers() { this.annotationController?.renderTimeline(); }
  startAnnotation(event) { this.annotationController?.start(event); }
  moveAnnotation(event) { this.annotationController?.move(event); }
  endAnnotation(event) { this.annotationController?.end(event); }
  clearAnnotations(publish=true) { this.annotationController?.clear(publish); }
  resetManualReplayPositions() { this.annotationController?.resetMoves(); }
  deleteSelectedAnnotation() { this.annotationController?.deleteSelected(); }
  applyReplayFocus() { this.annotationController?.applyFocus(); }
  setReplayFocus(target) {
    if(!target)return;const world=this.getReplayTargetWorld(target),radius=target.isBall?17:25;
    this.annotationController?.snapshotUndo();
    this.annotationController?.add(this.annotationController.make('focus',{
      focusShape:'circle',p1:{x:world.x-radius,y:world.y-radius},p2:{x:world.x+radius,y:world.y+radius},
      playerId:String(target.replayId),playerName:target.name||'Bola',color:'#ffe08a'
    }));
  }
  markCurrentMoment() {
    if(!this.analysis)return;const label=window.prompt('Etiqueta do lance (ex.: erro, boa jogada, pressão):','Boa jogada');if(!label||!label.trim())return;
    const frame=this.frames[this.frameCursor]||{},point={x:0,y:-this.scale.halfY*.86};
    this.annotationController?.snapshotUndo();this.annotationController?.add(this.annotationController.make('bookmark',{label:label.trim().slice(0,60),p1:point,color:'#ffd166'}));
    this.renderReplayJumpCards();
    this.setStatus('Lance marcado em '+this.formatTime((Number(frame.tick)||0)/60)+'.');
  }
  renderReplayJumpCards() {
    const host=document.getElementById('replayCaptureSegmentList');if(!host)return;
    host.replaceChildren();
    const segments=(this.replayCaptureSegments||[]).slice().sort((a,b)=>Number(a.startTick)-Number(b.startTick)).slice(-100);
    if(!segments.length){
      const empty=document.createElement('span');empty.className='replay-card-jump-empty';
      empty.textContent='Nenhum trecho capturado. Digite a minutagem inicial e clique em Ir.';
      host.appendChild(empty);return;
    }
    segments.forEach(segment=>{
      const start=this.formatTime((Number(segment.startTick)||0)/60);
      const end=this.formatTime((Number(segment.endTick)||0)/60);
      const duration=this.formatTime((Number(segment.durationTicks)||0)/60);
      const row=document.createElement('div');row.className='replay-capture-segment'+(segment.id===this.activeReplaySegmentId?' selected':'');
      const select=document.createElement('button');select.type='button';select.className='replay-jump-bookmark';
      select.textContent=start+' → '+end+' · '+duration;
      select.title='Abrir captura '+start+' até '+end+' · duração '+duration;
      select.setAttribute('aria-pressed',String(segment.id===this.activeReplaySegmentId));
      select.addEventListener('click',()=>{
        this.pause(true);
        const prior=this.replayLoop||{};
        if(prior.enabled&&Number.isInteger(prior.startFrame)&&Number.isInteger(prior.endFrame))
          this.annotationController?.clearLoopPins(prior.startFrame,prior.endFrame,prior.matchIndex,true);
        this.activeReplaySegmentId=segment.id;
        this.replayLoop={startFrame:segment.startFrame,endFrame:segment.endFrame,matchIndex:segment.matchIndex,enabled:true,capturing:false};
        this.annotationController?.pinAnnotationsToLoop(segment.startFrame,segment.endFrame,segment.matchIndex,true);
        this.setFrame(segment.startFrame);this.updateReplayLoopUi();this.renderReplayJumpCards();
        this.setStatus('Captura '+start+' → '+end+' selecionada. Desenhe e edite as ações como quiser.');
      });
      const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.title='Excluir captura';
      remove.setAttribute('aria-label','Excluir captura '+start+' até '+end);
      remove.addEventListener('click',()=>{
        const loop=this.replayLoop||{};
        if(this.activeReplaySegmentId===segment.id&&loop.enabled)
          this.annotationController?.clearLoopPins(loop.startFrame,loop.endFrame,loop.matchIndex,true);
        this.replayCaptureSegments=(this.replayCaptureSegments||[]).filter(item=>item.id!==segment.id);
        if(this.activeReplaySegmentId===segment.id){
          this.activeReplaySegmentId=null;this.replayLoop={startFrame:null,endFrame:null,matchIndex:0,enabled:false,capturing:false};
        }
        this.renderReplayJumpCards();this.updateReplayLoopUi('Captura excluída.');
      });
      row.append(select,remove);host.appendChild(row);
    });
  }
  renderPlayerDossier() {
    const panel=document.getElementById('replayPlayerDossier');if(!panel)return;panel.replaceChildren();
    const metric=this.playerMetrics?.find(item=>String(item.id)===String(this.selectedHeatPlayerId));
    if(!metric){const empty=document.createElement('p');empty.textContent='Selecione um jogador na tabela para abrir a ficha.';panel.appendChild(empty);return;}
    const aliases=metric.replayIds||new Set([String(metric.id)]),names=metric.replayNames||new Set([this.normalizeRosterName(metric.nick)]);
    const isPlayer=event=>(event.playerId!=null&&aliases.has(String(event.playerId)))||names.has(this.normalizeRosterName(event.player));
    const passes=(this.analysis.passes||[]).filter(isPlayer),shots=(this.analysis.shots||[]).filter(isPlayer);
    const goals=(this.analysis.goalTimes||[]).filter(event=>names.has(this.normalizeRosterName(event.player)));
    const assists=(this.analysis.goalTimes||[]).flatMap(goalEvent=>{
      const matchIndex=Number(goalEvent.match)||0;
      const match=(this.analysis.matches||[])[matchIndex]||{};
      const goal=(match.goals||[])[Number(goalEvent.goal)]||{};
      const assist=goal.assist;
      if(!assist||typeof assist!=='object'||!assist.player||!names.has(this.normalizeRosterName(assist.player)))return [];
      const expected=assist.shot;
      const assisterName=this.normalizeRosterName(assist.player);
      const priorAssisterKicks=(this.analysis.kicks||[])
        .filter(kick=>Number(kick.match)===matchIndex&&this.normalizeRosterName(kick.player)===assisterName&&Number(kick.tick)<=Number(goalEvent.replayTick||0));
      let assistKick=null,assistTimeSource='goal';
      if(expected&&[expected.x,expected.y].every(value=>Number.isFinite(Number(value)))){
        assistKick=priorAssisterKicks
          .map(kick=>({...kick,distance:Math.hypot(Number(kick.x)-Number(expected.x),Number(kick.y)-Number(expected.y))}))
          .filter(kick=>kick.distance<=2)
          .sort((a,b)=>a.distance-b.distance||Number(b.tick)-Number(a.tick))[0]||null;
        if(assistKick)assistTimeSource='position';
      }
      if(!assistKick){
        assistKick=priorAssisterKicks.sort((a,b)=>Number(b.tick)-Number(a.tick))[0]||null;
        if(assistKick)assistTimeSource='last-kick';
      }
      const scorer=String(goal.scorer||goalEvent.player||'').replace(' (own goal)','');
      return [{tick:assistKick?Number(assistKick.tick):Number(goalEvent.replayTick||0),goalTick:Number(goalEvent.replayTick||0),scorer,source:assistTimeSource}];
    });
    const defenses=(this.estimatedSaveEvents||[]).filter(event=>isPlayer(event));
    const head=document.createElement('div');head.className='replay-dossier-head';
    const title=document.createElement('strong');title.textContent='Ficha · '+metric.nick;
    const totals=document.createElement('span');totals.textContent=passes.length+' passes registrados · '+shots.length+' chutes · '+goals.length+' gols · '+assists.length+' assistências · '+defenses.length+' defesas estimadas';
    head.append(title,totals);panel.appendChild(head);
    const note=document.createElement('p');note.className='replay-footnote';note.textContent='O HBR2 só contabiliza passes quando registra uma recepção da mesma equipe. Passes errados não são inferidos sem confirmação.';panel.appendChild(note);
    const rows=[
      ...passes.map(event=>({type:'Passe registrado',tick:event.tick})),
      ...shots.map(event=>({type:'Chute ao gol',tick:event.tick})),
      ...assists.map(event=>({type:'Assistência para '+(event.scorer||'—'),tick:event.tick,goalTick:event.goalTick,assist:true,assistSource:event.source})),
      ...goals.map(event=>({type:'Gol',tick:event.replayTick,goal:true})),
      ...defenses.map(event=>({type:'Defesa estimada',tick:event.tick}))
    ].sort((a,b)=>Number(a.tick||0)-Number(b.tick||0));
    rows.slice(0,100).forEach(item=>{
      const row=document.createElement('div');row.className='replay-dossier-event-row';
      const jump=document.createElement('button');jump.type='button';jump.className='replay-dossier-event';jump.textContent=this.formatTime((Number(item.tick)||0)/60)+' · '+item.type;
      if(item.assist)jump.title=item.assistSource==='position'?'Timecode do toque registrado do assistente.':item.assistSource==='last-kick'?'A coordenada da assistência não foi registrada; exibindo o último chute do assistente antes do gol.':item.assistSource==='goal'?'O HBR2 não registrou um chute separado do assistente; exibindo o timecode do gol.':'Timecode da assistência.';
      jump.addEventListener('click',()=>{this.pause();this.setFrame(this.findFrameByTick(Math.max(0,(Number(item.tick)||0)-600)));this.focusReplayPlayer(metric);});row.appendChild(jump);
      if(item.goal||item.assist){const download=document.createElement('button');download.type='button';download.className='replay-dossier-download';download.textContent='⬇ MP4';download.title=item.assist?'Baixar o lance da assistência em MP4':'Baixar este gol em MP4';download.addEventListener('click',()=>this.exportReplayHighlight(item.goalTick??item.tick,download));row.appendChild(download);}
      panel.appendChild(row);
    });
  }
  skipSeconds(seconds) {
    if(!this.frames.length)return;
    const frame=this.frames[this.frameCursor],targetTick=(Number(frame?.tick)||0)+(Number(seconds)||0)*60;
    this.pause();this.setFrame(this.findFrameByTick(Math.max(0,targetTick)));
  }
  handleReplayHotkeys(event) {
    const replayTab=document.querySelector('.tab[data-tab="replays"].active');
    if(!this.analysis||!replayTab)return;
    const target=event.target;
    if(target&&(target.isContentEditable||/INPUT|TEXTAREA|SELECT/.test(target.tagName)))return;
    if(event.repeat)return;
    const keys=this.replayHotkeys||REPLAY_HOTKEY_DEFAULTS;
    const matches=name=>replayShortcutMatches(event,keys[name]);
    const handled=callback=>{event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();callback();};
    if(matches('playPause')){handled(()=>this.togglePlayback());return;}
    if(matches('undo')){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation();this.undoAnnotations();return;}
    if(matches('toggleDraw')){handled(()=>this.setAnnotationEnabled(!this.annotationEnabled));return;}
    if(matches('clear')){handled(()=>this.clearAnnotations(true));return;}
    if(matches('cameraToggle')){handled(()=>this.setCameraPanMode(!this.cameraPanMode));return;}
    if(replayShortcutMatches(event,keys.zoomIn)){handled(()=>this.adjustZoom(1));return;}
    if(replayShortcutMatches(event,keys.zoomOut)){handled(()=>this.adjustZoom(-1));return;}
    if(matches('delete')||event.key==='Backspace'){handled(()=>this.annotationController?.deleteAtPointer());return;}
    if(matches('followBall')){handled(()=>{this.followTargetId='ball';if(this.followSelect)this.followSelect.value='ball';this.applyFrame(this.frameCursor);this.publishSharedReplayState();});return;}
    if(matches('followFree')){handled(()=>{this.followTargetId='';if(this.followSelect)this.followSelect.value='';this.applyFrame(this.frameCursor);this.publishSharedReplayState();});return;}
    if(matches('toggleMouse')){handled(()=>this.setReplayCursorVisibility(!this.showReplayCursors));return;}
    if(matches('restorePositions')){handled(()=>document.getElementById('replayResetFrameBtn')?.click());return;}
    if(matches('togglePassLines')){handled(()=>{this.replayPassLines=!this.replayPassLines;this.syncReplayAnalysisButtons();this.annotationController?.render();this.publishSharedReplayState();});return;}
    if(matches('toggleShotLane')){handled(()=>{this.replayShotLane=!this.replayShotLane;this.syncReplayAnalysisButtons();this.annotationController?.render();this.publishSharedReplayState();});return;}
    if(matches('stageAdd')){handled(()=>document.getElementById('replayStageAddBtn')?.click());return;}
    if(matches('editStage')){handled(()=>document.getElementById('replayStageEditBtn')?.click());return;}
    if(matches('stagePrevious')||matches('stageNext')){
      handled(()=>{
        const select=document.getElementById('replayStageSelect');
        const next=Math.max(1,Math.min(30,(Number(this.replayActiveStage)||1)+(matches('stageNext')?1:-1)));
        if(select&&Array.from(select.options).some(option=>Number(option.value)===next)){select.value=String(next);select.dispatchEvent(new Event('change'));}
      });return;
    }
    if(matches('stageShorter')||matches('stageLonger')){
      handled(()=>{
        const duration=document.getElementById('replayStageDuration');
        const options=Array.from(duration?.options||[]).map(option=>Number(option.value));
        const index=Math.max(0,options.indexOf(Number(duration?.value)||Number(this.replayStageDurationMs)||3000));
        if(duration&&options.length){duration.value=String(options[Math.max(0,Math.min(options.length-1,index+(matches('stageLonger')?1:-1)))]);duration.dispatchEvent(new Event('change'));}
      });return;
    }
    if(matches('playPlan')){handled(()=>this.annotationController?.playPlannedPlay());return;}
    if(matches('stopPlan')){handled(()=>this.annotationController?.stopPlannedPlay());return;}
    if(matches('captureStart')){handled(()=>document.getElementById('replayCaptureStartBtn')?.click());return;}
    if(matches('capturePause')){handled(()=>document.getElementById('replayCapturePauseBtn')?.click());return;}
    if(matches('captureSave')){handled(()=>document.getElementById('replayCaptureGifBtn')?.click());return;}
    if(matches('saveFrame')){handled(()=>document.getElementById('replaySaveFrameBtn')?.click());return;}
    if(matches('previewZoomIn')){handled(()=>document.getElementById('replayExportZoomInBtn')?.click());return;}
    if(matches('previewZoomOut')){handled(()=>document.getElementById('replayExportZoomOutBtn')?.click());return;}
    if(matches('skipBackLong')){handled(()=>this.skipSeconds(-15));return;}
    if(matches('skipForwardLong')){handled(()=>this.skipSeconds(15));return;}
    if(matches('skipBack')){handled(()=>this.skipSeconds(-5));return;}
    if(matches('skipForward')){handled(()=>this.skipSeconds(5));return;}
    if(matches('firstFrame')){handled(()=>{this.pause();this.setFrame(0);});return;}
    if(matches('lastFrame')){handled(()=>{this.pause();this.setFrame(this.frames.length-1);});return;}
    if(matches('frameBack')||matches('frameForward')){handled(()=>{this.pause();this.setFrame(this.frameCursor+(matches('frameForward')?1:-1));});return;}
    if(matches('speedDown')||matches('speedUp')){
      handled(()=>{
        const values=Array.from(this.speedSelect.options).map(option=>Number(option.value));
        const index=Math.max(0,values.indexOf(this.speed));
        this.speed=values[Math.max(0,Math.min(values.length-1,index+(matches('speedUp')?1:-1)))]||1;
        this.speedSelect.value=String(this.speed);this.speedSelect.dispatchEvent(new Event('change'));
      });return;
    }
    const toolBindings=[
      ['toolSelect','select'],['toolEraser','eraser'],['toolFree','free'],['toolLine','line'],
      ['toolArrow','arrow'],['toolSquare','square'],['toolTriangle','triangle'],['toolCircle','circle'],
      ['toolShot','shot'],['toolShadow','shadow'],['toolBall','ball'],['toolPass','pass'],['toolKick','kick'],
      ['grab','grab'],['focus','focus']
    ];
    const selectedTool=toolBindings.find(([key])=>matches(key));
    if(selectedTool){handled(()=>this.annotationController?.setTool(selectedTool[1]));return;}
    if(matches('mark')){handled(()=>this.markCurrentMoment());return;}
    if(event.key==='Escape'&&(this.annotationSelectedId||this.focusedReplayTarget)){
      handled(()=>{this.annotationSelectedId=null;this.focusedReplayTarget=null;this.annotationController?.renderList();this.annotationController?.render();});return;
    }
    if(this.cameraPanMode){
      let dx=0,dy=0;
      if(matches('panUp')||event.key==='ArrowUp')dy=-1;
      else if(matches('panDown')||event.key==='ArrowDown')dy=1;
      else if(matches('panLeft'))dx=-1;
      else if(matches('panRight'))dx=1;
      if(dx||dy){event.preventDefault();this.panCamera(dx,dy);return;}
    }
  }
  updateScoreboard(frame) {
    const bar=document.getElementById('replayScorebar');if(!bar||!frame)return;
    const tick=Number(frame.tick)||0,matchIndex=Math.max(0,Number(frame.matchIndex)||0),matches=this.analysis?.matches||[];
    let score=[0,0],clockTicks=Number(frame.gameTicks);
    if(this.connectedMatches&&(matchIndex===this.connectedMatches.first||matchIndex===this.connectedMatches.second)){
      const first=matches[this.connectedMatches.first]||{},second=matches[this.connectedMatches.second]||{};
      if(matchIndex===this.connectedMatches.first){
        const scored=(this.analysis.goalTimes||[]).filter(goal=>Number(goal.match)===matchIndex&&Number(goal.replayTick)<=tick);
        score=scored.length?(scored[scored.length-1].currentScore||[0,0]):(first.scoreAtStart||[0,0]);
      }else{
        const initial=Array.isArray(first.scoreAtStart)?first.scoreAtStart:[0,0];
        const firstFinal=[Number(initial[0])+Number(first.scoreRed||0),Number(initial[1])+Number(first.scoreBlue||0)];
        const secondStart=Array.isArray(second.scoreAtStart)?second.scoreAtStart:[0,0];
        const scored=(this.analysis.goalTimes||[]).filter(goal=>Number(goal.match)===matchIndex&&Number(goal.replayTick)<=tick);
        const current=scored.length?(scored[scored.length-1].currentScore||secondStart):secondStart;
        const delta=[Math.max(0,Number(current[0]||0)-Number(secondStart[0]||0)),Math.max(0,Number(current[1]||0)-Number(secondStart[1]||0))];
        score=this.connectedMatches.swap?[firstFinal[0]+delta[1],firstFinal[1]+delta[0]]:[firstFinal[0]+delta[0],firstFinal[1]+delta[1]];
        clockTicks=Math.max(0,Number(first.gameTicks)||0)+Math.max(0,Number(frame.gameTicks)||0);
      }
    }else{
      const match=matches[matchIndex]||matches[0]||{};
      const scored=(this.analysis?.goalTimes||[]).filter(goal=>Number(goal.match)===matchIndex&&Number(goal.replayTick)<=tick);
      score=scored.length?(scored[scored.length-1].currentScore||match.scoreAtStart||[0,0]):(match.scoreAtStart||[0,0]);
    }
    document.getElementById('replayScoreRed').textContent=String(Number(score[0])||0);
    document.getElementById('replayScoreBlue').textContent=String(Number(score[1])||0);
    document.getElementById('replayClock').textContent=this.formatTime(clockTicks>=0?clockTicks/60:tick/60);
  }
  getActualMatchIndices() {
    const matches=this.analysis?.matches||[];
    return matches.map((match,index)=>index).filter(index=>{
      const match=matches[index]||{};
      const hasBothTeams=(match.redTeam||[]).length>0&&(match.blueTeam||[]).length>0;
      return Number(match.gameTicks)>0||hasBothTeams;
    });
  }
  normalizeRosterName(value) {
    return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
  }
  getRoster(match,side) {
    const names=(match?.[side+'Team']||[]).map(String);
    const normalNames=new Set(names.map(name=>this.normalizeRosterName(name)).filter(Boolean));
    const ids=new Set((match?.player||[]).filter(player=>normalNames.has(this.normalizeRosterName(player.nick))&&player.id!=null).map(player=>String(player.id)));
    return {names:normalNames,ids};
  }
  compareRosters(a,b) {
    const compare=(left,right)=>{
      const first=left.ids.size>=2&&right.ids.size>=2?left.ids:left.names;
      const second=left.ids.size>=2&&right.ids.size>=2?right.ids:right.names;
      let common=0;for(const value of first)if(second.has(value))common++;
      return {common,coverage:common/Math.max(1,Math.min(first.size,second.size)),required:Math.min(2,first.size,second.size)};
    };
    const ids=compare(a,b),names=compare({ids:new Set(),names:a.names},{ids:new Set(),names:b.names});
    return ids.coverage>=names.coverage?ids:names;
  }
  getMatchOrientation(firstIndex,secondIndex) {
    const matches=this.analysis?.matches||[],a=matches[firstIndex],b=matches[secondIndex];if(!a||!b)return null;
    const ar=this.getRoster(a,'red'),ab=this.getRoster(a,'blue'),br=this.getRoster(b,'red'),bb=this.getRoster(b,'blue');
    const direct=[this.compareRosters(ar,br),this.compareRosters(ab,bb)];
    const swapped=[this.compareRosters(ar,bb),this.compareRosters(ab,br)];
    const valid=pair=>pair.every(item=>item.required>0&&item.common>=item.required&&item.coverage>=.6);
    const directScore=Math.min(direct[0].coverage,direct[1].coverage);
    const swappedScore=Math.min(swapped[0].coverage,swapped[1].coverage);
    if(valid(swapped)&&(!valid(direct)||swappedScore>=directScore))return {swap:true,score:swappedScore};
    if(valid(direct))return {swap:false,score:directScore};
    return null;
  }
  detectConnectableMatches() {
    const indices=this.getActualMatchIndices(),candidates=[];
    for(let i=0;i<indices.length;i++)for(let j=i+1;j<indices.length;j++){
      const first=indices[i],second=indices[j],orientation=this.getMatchOrientation(first,second);
      if(orientation)candidates.push({first,second,swap:orientation.swap,score:orientation.score});
    }
    candidates.sort((a,b)=>b.score-a.score||(a.second-a.first)-(b.second-b.first));
    this.connectionCandidates=candidates;return candidates;
  }
  renderMatchConnectionControls() {
    const wrap=document.getElementById('replayMatchConnect');
    const firstSelect=document.getElementById('replayConnectFirstMatch'),secondSelect=document.getElementById('replayConnectSecondMatch');
    const connectButton=document.getElementById('replayConnectMatchesBtn'),disconnectButton=document.getElementById('replayDisconnectMatchesBtn');
    const hint=document.getElementById('replayMatchConnectHint');
    if(!wrap||!firstSelect||!secondSelect||!connectButton||!disconnectButton)return;
    const indices=this.getActualMatchIndices();wrap.hidden=indices.length<2;if(wrap.hidden)return;
    const fill=select=>{
      const selected=select.value;select.replaceChildren();
      indices.forEach((index,order)=>{
        const match=this.analysis.matches[index]||{},option=document.createElement('option');option.value=String(index);
        option.textContent='Partida '+(order+1)+' · '+((match.redTeam||[]).slice(0,2).join(', ')||'Red')+' × '+((match.blueTeam||[]).slice(0,2).join(', ')||'Blue');
        select.appendChild(option);
      });
      if(indices.includes(Number(selected)))select.value=selected;
    };
    fill(firstSelect);fill(secondSelect);
    const suggestion=this.connectionCandidates[0]||null;
    if(!this.connectedMatches&&suggestion){firstSelect.value=String(suggestion.first);secondSelect.value=String(suggestion.second);}
    if(this.connectedMatches){
      firstSelect.value=String(this.connectedMatches.first);secondSelect.value=String(this.connectedMatches.second);
      connectButton.hidden=true;disconnectButton.hidden=false;
      hint.textContent='Tempos conectados. O segundo foi '+(this.connectedMatches.swap?'invertido (Red ↔ Blue).':'mantido nos mesmos lados.')+' Os dados agora formam uma única partida.';
    }else{
      connectButton.hidden=false;disconnectButton.hidden=true;
      hint.textContent=suggestion
        ?'Elencos compatíveis detectados neste mesmo HBR2'+(suggestion.swap?' com Red ↔ Blue invertidos.':' .')+' Conecte para somar os tempos.'
        :'O arquivo contém '+indices.length+' partidas. Escolha os dois períodos da mesma partida para unir as estatísticas.';
    }
  }
  connectSelectedMatches() {
    const selectedFirst=Number(document.getElementById('replayConnectFirstMatch')?.value);
    const selectedSecond=Number(document.getElementById('replayConnectSecondMatch')?.value);
    if(!Number.isInteger(selectedFirst)||!Number.isInteger(selectedSecond)||selectedFirst===selectedSecond){this.setStatus('Selecione duas partidas diferentes para conectar.',true);return;}
    const first=Math.min(selectedFirst,selectedSecond),second=Math.max(selectedFirst,selectedSecond);
    const orientation=this.getMatchOrientation(first,second)||{swap:false};
    this.connectedMatches={first,second,swap:orientation.swap};
    this.renderStats();this.renderEventList();this.renderHeatmaps();
    if(roomSession)this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
    this.setStatus('Tempos conectados. Placar, estatísticas e mapas foram somados.');
    const frame=this.frames[this.frameCursor];if(frame)this.updateScoreboard(frame);
  }
  disconnectMatches() {
    this.connectedMatches=null;this.renderStats();this.renderEventList();this.renderHeatmaps();
    if(roomSession)this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,connectedMatches:null});
    this.setStatus('Partidas separadas novamente.');
  }
  getVisibleMatchIndices() {
    return this.connectedMatches?[this.connectedMatches.first,this.connectedMatches.second]:this.getActualMatchIndices();
  }
  mappedTeam(matchIndex,recordedTeam) {
    const team=String(recordedTeam||'').toLowerCase();
    if((team==='red'||team==='blue')&&this.connectedMatches?.swap&&matchIndex===this.connectedMatches.second)return team==='red'?'blue':'red';
    return team;
  }
  getMatchStadium(matchIndex) {
    const match=this.analysis?.matches?.[matchIndex];
    return match?.stadium||(this.analysis?.matches||[]).map(item=>item.stadium).find(Boolean)||this.stadium;
  }
  getAttackDirection(matchIndex,recordedTeam) {
    const goals=this.getMatchStadium(matchIndex)?.goals||[];
    const opponent=String(recordedTeam||'').toLowerCase()==='red'?'blue':'red';
    const target=goals.filter(goal=>String(goal.team||'').toLowerCase()===opponent);
    if(target.length){
      const xs=target.flatMap(goal=>[Number(goal.p0?.[0]),Number(goal.p1?.[0])]).filter(Number.isFinite);
      if(xs.length)return xs.reduce((sum,x)=>sum+x,0)/xs.length<0?-1:1;
    }
    return String(recordedTeam||'').toLowerCase()==='blue'?-1:1;
  }
  normalizeAttackPosition(x,y,matchIndex,recordedTeam) {
    return {x:this.getAttackDirection(matchIndex,recordedTeam)<0?-Number(x):Number(x),y:Number(y)};
  }
  adjustZoom(direction) { this.setReplayZoom(this.zoom+(direction>0?.15:-.15),false); }
  applyReplayBackgroundZoom() {
    if(!this.replayBoard||this.stadium)return false;
    const zoom=Math.max(.65,Math.min(2.4,Number(this.zoom)||1));
    this.replayBoard.style.backgroundSize=(Math.round(zoom*10000)/100)+'% auto';
    this.replayBoard.style.backgroundPosition='50% 50%';
    return true;
  }
  setReplayZoom(value,fromRoom=false) {
    this.zoom=Math.max(.65,Math.min(2.4,Math.round((Number(value)||1)*100)/100));
    if(this.replayBoard)this.replayBoard.style.setProperty('--replay-zoom',String(this.zoom));
    if(this.analysis){
      this.calculateScale();
      this.applyReplayBackgroundZoom();
      if(this.stadium)this.renderStadium();
      this.resizeReplayMarkers();
      this.applyFrame(this.frameCursor);
    }
    const label=document.getElementById('replayZoomValue');if(label)label.textContent=Math.round(this.zoom*100)+'%';
    if(roomSession&&!fromRoom&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
    }
  }
  drawHeatmapStadium(ctx,width,height,matchIndex) {
    const stadium=this.getMatchStadium(matchIndex)||{};
    const hx=Math.max(1,Number(stadium.width)||this.scale.halfX),hy=Math.max(1,Number(stadium.height)||this.scale.halfY);
    const transform=createReplayViewTransform(width,height,hx,hy,16,1);
    const bg=stadium.bg||{},isHockey=bg.type==='hockey';
    const fieldW=Math.min(Number(bg.width)||hx,hx),fieldH=Math.min(Number(bg.height)||hy,hy);
    const left=transform.originX-fieldW*transform.scale,top=transform.originY-fieldH*transform.scale;
    const right=transform.originX+fieldW*transform.scale,bottom=transform.originY+fieldH*transform.scale;
    const fieldWidth=right-left,fieldHeight=bottom-top,centerX=(left+right)/2,centerY=(top+bottom)/2;
    ctx.save();ctx.fillStyle='#17241d';ctx.fillRect(0,0,width,height);
    ctx.fillStyle=isHockey?'#52616a':'#46764b';ctx.fillRect(left,top,fieldWidth,fieldHeight);
    if(!isHockey){
      ctx.save();ctx.beginPath();ctx.rect(left,top,fieldWidth,fieldHeight);ctx.clip();
      const stripeWidth=Math.max(16,fieldWidth/12);
      for(let i=0;i<12;i+=2){ctx.fillStyle='rgba(207,239,191,.045)';ctx.fillRect(left+i*stripeWidth,top,stripeWidth,fieldHeight);}
      ctx.restore();
    }
    ctx.strokeStyle='rgba(249,252,245,.92)';ctx.fillStyle='rgba(249,252,245,.92)';
    ctx.lineWidth=Math.max(1.35,1.6*transform.scale);ctx.lineJoin='round';ctx.lineCap='round';
    if(!isHockey){
      const penaltyWidth=fieldWidth*.16,penaltyHeight=fieldHeight*.58;
      const sixWidth=fieldWidth*.055,sixHeight=fieldHeight*.27;
      const circleRadius=Math.min(fieldWidth,fieldHeight)*.12;
      ctx.strokeRect(left,top,fieldWidth,fieldHeight);
      ctx.beginPath();ctx.moveTo(centerX,top);ctx.lineTo(centerX,bottom);ctx.stroke();
      ctx.beginPath();ctx.arc(centerX,centerY,circleRadius,0,Math.PI*2);ctx.stroke();
      ctx.beginPath();ctx.arc(centerX,centerY,Math.max(1.4,2*transform.scale),0,Math.PI*2);ctx.fill();
      ctx.strokeRect(left,centerY-penaltyHeight/2,penaltyWidth,penaltyHeight);
      ctx.strokeRect(right-penaltyWidth,centerY-penaltyHeight/2,penaltyWidth,penaltyHeight);
      ctx.strokeRect(left,centerY-sixHeight/2,sixWidth,sixHeight);
      ctx.strokeRect(right-sixWidth,centerY-sixHeight/2,sixWidth,sixHeight);
      ctx.beginPath();ctx.arc(left+penaltyWidth*.68,centerY,Math.max(1.4,2*transform.scale),0,Math.PI*2);ctx.fill();
      ctx.beginPath();ctx.arc(right-penaltyWidth*.68,centerY,Math.max(1.4,2*transform.scale),0,Math.PI*2);ctx.fill();
      const arcRadius=penaltyHeight*.24;
      ctx.beginPath();ctx.arc(left+penaltyWidth,centerY,arcRadius,-Math.PI*.34,Math.PI*.34);ctx.stroke();
      ctx.beginPath();ctx.arc(right-penaltyWidth,centerY,arcRadius,Math.PI*.66,Math.PI*1.34);ctx.stroke();
    }
    const vertices=stadium.vertexes||[];
    (stadium.segments||[]).forEach(segment=>{
      if(segment.vis===false)return;
      const a=vertices[Number(segment.v0)],b=vertices[Number(segment.v1)];if(!a||!b)return;
      const p0=worldToCanvasPoint(a.x,a.y,transform),p1=worldToCanvasPoint(b.x,b.y,transform);
      ctx.beginPath();ctx.moveTo(p0.x,p0.y);
      const center=segment.center,radius=Number(segment.radius);
      if(Array.isArray(center)&&Number.isFinite(radius)&&radius>0&&segment.curveF!==null&&segment.curveF!==undefined){
        const cp=worldToCanvasPoint(center[0],center[1],transform);
        ctx.arc(cp.x,cp.y,radius*transform.scale,Math.atan2(p0.y-cp.y,p0.x-cp.x),Math.atan2(p1.y-cp.y,p1.x-cp.x),false);
      }else ctx.lineTo(p1.x,p1.y);
      ctx.strokeStyle='rgba(249,252,245,.78)';ctx.lineWidth=Math.max(1,1.25*transform.scale);ctx.stroke();
    });
    ctx.restore();return transform;
  }
  drawHeatmapArrow(ctx,width,height,team='red') {
    const direction=team==='blue'?1:-1,y=18,mid=width/2,half=33;
    const x0=direction<0?mid+half:mid-half,x1=direction<0?mid-half:mid+half;
    ctx.save();ctx.strokeStyle='#f4f5e9';ctx.fillStyle='#f4f5e9';ctx.lineWidth=2.4;
    ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke();
    const head=9,angle=direction<0?Math.PI:0;
    ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(x1-head*Math.cos(angle-.55),y-head*Math.sin(angle-.55));
    ctx.lineTo(x1-head*Math.cos(angle+.55),y-head*Math.sin(angle+.55));ctx.closePath();ctx.fill();
    ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillText(team==='blue'?'BLUE TEAM  →':'←  RED TEAM',mid,34);
    ctx.restore();
  }
  collectGoalkeeperStats(matchIndices) {
    const keepers=new Map(),saves=new Map(),matches=this.analysis?.matches||[];
    this.estimatedSaveEvents=[];
    for(const matchIndex of matchIndices){
      const match=matches[matchIndex]||{},stadium=this.getMatchStadium(matchIndex),goals=stadium?.goals||[];
      for(const side of ['red','blue']){
        const ownGoal=goals.find(goal=>String(goal.team||'').toLowerCase()===side);if(!ownGoal)continue;
        const gx=(Number(ownGoal.p0?.[0])+Number(ownGoal.p1?.[0]))/2;
        const gy0=Math.min(Number(ownGoal.p0?.[1]),Number(ownGoal.p1?.[1]));
        const gy1=Math.max(Number(ownGoal.p0?.[1]),Number(ownGoal.p1?.[1]));
        if(![gx,gy0,gy1].every(Number.isFinite))continue;
        const hx=Math.max(1,Number(stadium.width)||this.scale.halfX),totals=new Map(),zones=new Map();
        this.frames.forEach(frame=>{
          if(Number(frame.matchIndex)!==matchIndex)return;
          (frame.players||[]).forEach(row=>{
            if(String(row[3]||'').toLowerCase()!==side||row[0]==null)return;
            const id=String(row[0]),x=Number(row[1]),y=Number(row[2]);if(!Number.isFinite(x)||!Number.isFinite(y))return;
            totals.set(id,(totals.get(id)||0)+1);
            if(Math.abs(x-gx)<=Math.max(55,hx*.24)&&y>=gy0-70&&y<=gy1+70)zones.set(id,(zones.get(id)||0)+1);
          });
        });
        const ranked=[...totals.entries()].map(([id,total])=>({id,total,ratio:(zones.get(id)||0)/Math.max(1,total)}))
          .filter(item=>item.total>=5).sort((a,b)=>b.ratio-a.ratio);
        const best=ranked[0];
        if(best&&best.ratio>=.12){
          const entry=(match.player||[]).find(player=>String(player.id)===best.id);
          keepers.set(matchIndex+':'+side,{id:best.id,nick:entry?.nick||'Goleiro',team:this.mappedTeam(matchIndex,side),ratio:best.ratio});
        }
      }
    }
    for(const shot of (this.analysis?.shots||[])){
      const matchIndex=Number(shot.match)||0;if(!matchIndices.includes(matchIndex)||!shot.to)continue;
      const defendingSide=String(shot.team||'').toLowerCase()==='red'?'blue':'red';
      const keeper=keepers.get(matchIndex+':'+defendingSide);if(!keeper)continue;
      const scored=(this.analysis.goalTimes||[]).some(goal=>Number(goal.match)===matchIndex&&Number(goal.replayTick)>=Number(shot.tick)&&Number(goal.replayTick)-Number(shot.tick)<=150);
      if(scored)continue;
      const frameIndex=this.findFrameByTick(Number(shot.tick)||0);let nearestDistance=Infinity,nearest=null;
      for(let offset=-2;offset<=2;offset++){
        const frame=this.frames[Math.max(0,Math.min(this.frames.length-1,frameIndex+offset))];
        if(!frame||Number(frame.matchIndex)!==matchIndex)continue;
        const row=(frame.players||[]).find(player=>String(player[0])===keeper.id);if(!row)continue;
        const distance=Math.hypot(Number(row[1])-Number(shot.to.x),Number(row[2])-Number(shot.to.y));
        if(distance<nearestDistance){nearestDistance=distance;nearest=row;}
      }
      if(nearest&&nearestDistance<=72){
        saves.set(keeper.id,(saves.get(keeper.id)||0)+1);
        this.estimatedSaveEvents.push({match:matchIndex,tick:Number(shot.tick)||0,player:keeper.nick,playerId:keeper.id,
          team:defendingSide,x:Number(nearest[1]),y:Number(nearest[2]),shotFrom:shot.from||null,shotTo:shot.to||null});
      }
    }
    this.goalkeepersByMatch=keepers;this.savesByPlayer=saves;return {keepers,saves};
  }

  drawHeatmap(canvas,mode,value) {
    if(!canvas)return;
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const visible=this.getVisibleMatchIndices(),visibleSet=new Set(visible);
    const transform=this.drawHeatmapStadium(ctx,w,h,visible[0]??0);
    const binsX=42,binsY=18,density=new Float32Array(binsX*binsY),events=[];
    const toPoint=(x,y,matchIndex,side)=>{
      const switched=Boolean(this.connectedMatches?.swap&&matchIndex===this.connectedMatches.second);
      const p={x:switched?-Number(x):Number(x),y:Number(y)};
      return worldToCanvasPoint(p.x,p.y,transform);
    };
    const include=(matchIndex,side,id,name)=>{
      if(!visibleSet.has(matchIndex))return false;
      if(mode==='player'){
        const selected=this.playerMetrics?.find(player=>String(player.id)===String(value));
        const ids=selected?.replayIds||new Set([String(value)]),names=selected?.replayNames||new Set([this.normalizeRosterName(this.selectedHeatPlayerName)]);
        return ids.has(String(id))||names.has(this.normalizeRosterName(name));
      }
      return this.mappedTeam(matchIndex,side)===String(value);
    };
    if(this.heatmapMode==='movement'){
      const stride=Math.max(1,Math.floor(this.frames.length/2200));
      for(let index=0;index<this.frames.length;index+=stride){
        const frame=this.frames[index],matchIndex=Number(frame.matchIndex)||0;if(!visibleSet.has(matchIndex))continue;
        for(const row of frame.players||[]){
          const side=String(row[3]||'').toLowerCase();if(!include(matchIndex,side,row[0],''))continue;
          const point=toPoint(Number(row[1]),Number(row[2]),matchIndex,side);
          const bx=Math.max(0,Math.min(binsX-1,Math.floor(point.x/w*binsX))),by=Math.max(0,Math.min(binsY-1,Math.floor(point.y/h*binsY)));
          density[by*binsX+bx]++;
        }
      }
      let max=0;for(const amount of density)if(amount>max)max=amount;
      const cellW=w/binsX,cellH=h/binsY,radius=Math.max(cellW,cellH)*1.65;
      for(let by=0;by<binsY;by++)for(let bx=0;bx<binsX;bx++){
        const count=density[by*binsX+bx];if(!count||!max)continue;
        const intensity=Math.pow(count/max,.62),x=(bx+.5)*cellW,y=(by+.5)*cellH;
        const hot=Math.max(0,Math.min(1,(intensity-.24)/.76));
        const core='rgba('+Math.round(255-18*hot)+','+Math.round(205-174*hot)+','+Math.round(44-15*hot)+','+(.22+intensity*.62)+')';
        const gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
        gradient.addColorStop(0,core);
        gradient.addColorStop(.24,'rgba(255,91,31,'+(.16+intensity*.44)+')');
        gradient.addColorStop(.58,'rgba(255,207,48,'+(.10+intensity*.30)+')');
        gradient.addColorStop(1,'rgba(255,218,58,0)');
        ctx.fillStyle=gradient;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      if(!max){ctx.fillStyle='#d3d9e2';ctx.font='13px Arial';ctx.textAlign='center';ctx.fillText('Sem posições registradas',w/2,h/2);}
    }else{
      let allEvents=this.heatmapMode==='shots'?(this.analysis?.shots||[]):this.heatmapMode==='kicks'?(this.analysis?.kicks||[]):
        this.heatmapMode==='passes'?(this.analysis?.passes||[]):(this.analysis?.goalTimes||[]);
      if(this.heatmapMode==='passes'&&!allEvents.length){
        allEvents=[];
        visible.forEach(matchIndex=>{
          const match=this.analysis?.matches?.[matchIndex]||{};
          (match.passes||[]).forEach(pass=>{
            if(!pass||typeof pass!=='object')return;
            const player=String(pass.player||''),nameKey=this.normalizeRosterName(player),from=pass.lastShot,to=pass.shot;
            if(!from||!to||![from.x,from.y,to.x,to.y].every(value=>Number.isFinite(Number(value))))return;
            const side=(match.redTeam||[]).some(name=>this.normalizeRosterName(name)===nameKey)?'red':
              ((match.blueTeam||[]).some(name=>this.normalizeRosterName(name)===nameKey)?'blue':'');
            const playerRecord=(match.player||[]).find(item=>this.normalizeRosterName(item.nick)===nameKey);
            allEvents.push({match:matchIndex,player,playerId:playerRecord?.id,team:side,from:{x:Number(from.x),y:Number(from.y)},to:{x:Number(to.x),y:Number(to.y)}});
          });
        });
      }
      allEvents.forEach(event=>{
        const matchIndex=Number(event.match)||0;if(!visibleSet.has(matchIndex))return;
        if(this.heatmapMode==='goals'){
          const match=this.analysis.matches[matchIndex]||{},goal=(match.goals||[])[Number(event.goal)]||{};
          const scorer=String(event.player||goal.scorer||'').replace(/\s*\(own goal\)$/i,'');
          const normalized=this.normalizeRosterName(scorer);
          const side=(match.redTeam||[]).some(name=>this.normalizeRosterName(name)===normalized)?'red':
            ((match.blueTeam||[]).some(name=>this.normalizeRosterName(name)===normalized)?'blue':'');
          const logicalSide=this.mappedTeam(matchIndex,side);
          const assistName=goal.assist&&typeof goal.assist==='object'?String(goal.assist.player||''):'';
          if(!include(matchIndex,logicalSide,null,scorer)&&!(assistName&&include(matchIndex,logicalSide,null,assistName)))return;
          const frame=this.frames[this.findFrameByTick(Number(event.replayTick)||0)];
          const goalPoint=goal.ballCoord||(frame&&Number(frame.matchIndex)===matchIndex&&frame.ball?{x:frame.ball[0],y:frame.ball[1]}:null);
          let shotPoint=goal.shot||null;
          if(!shotPoint){
            const candidate=(this.analysis.kicks||[]).filter(kick=>Number(kick.match)===matchIndex&&
              this.normalizeRosterName(kick.player)===normalized&&Number(kick.tick)<=Number(event.replayTick||0))
              .sort((a,b)=>Number(b.tick)-Number(a.tick))[0];
            if(candidate)shotPoint={x:candidate.x,y:candidate.y};
          }
          if(!shotPoint||!goalPoint)return;
          const assistPoint=goal.assist&&typeof goal.assist==='object'&&goal.assist.shot?goal.assist.shot:null;
          events.push({kind:'goal',from:toPoint(shotPoint.x,shotPoint.y,matchIndex,side),
            to:toPoint(goalPoint.x,goalPoint.y,matchIndex,side),
            assist:assistPoint?toPoint(assistPoint.x,assistPoint.y,matchIndex,side):null});
        }else{
          const side=String(event.team||'').toLowerCase();if(!include(matchIndex,side,event.playerId,event.player))return;
          const from=event.from||((Number.isFinite(Number(event.x))&&Number.isFinite(Number(event.y)))?{x:event.x,y:event.y}:null);
          if(!from)return;events.push({kind:this.heatmapMode,from:toPoint(from.x,from.y,matchIndex,side),to:event.to?toPoint(event.to.x,event.to.y,matchIndex,side):null});
        }
      });
      events.forEach(event=>{
        ctx.save();
        if(event.kind==='shots'){
          ctx.strokeStyle='#ffbf69';ctx.fillStyle='#ffbf69';ctx.lineWidth=2.3;
          if(event.to){ctx.beginPath();ctx.moveTo(event.from.x,event.from.y);ctx.lineTo(event.to.x,event.to.y);ctx.stroke();}
          ctx.beginPath();ctx.arc(event.from.x,event.from.y,4,0,Math.PI*2);ctx.fill();
          if(event.to){ctx.beginPath();ctx.arc(event.to.x,event.to.y,4,0,Math.PI*2);ctx.fill();}
        }else if(event.kind==='passes'){
          ctx.strokeStyle='#62d6b1';ctx.fillStyle='#62d6b1';ctx.lineWidth=1.7;
          if(event.to){ctx.beginPath();ctx.moveTo(event.from.x,event.from.y);ctx.lineTo(event.to.x,event.to.y);ctx.stroke();
            const angle=Math.atan2(event.to.y-event.from.y,event.to.x-event.from.x),head=7;
            ctx.beginPath();ctx.moveTo(event.to.x,event.to.y);ctx.lineTo(event.to.x-head*Math.cos(angle-.55),event.to.y-head*Math.sin(angle-.55));
            ctx.lineTo(event.to.x-head*Math.cos(angle+.55),event.to.y-head*Math.sin(angle+.55));ctx.closePath();ctx.fill();}
        }else if(event.kind==='kicks'){ctx.fillStyle='#9eb8ff';ctx.beginPath();ctx.arc(event.from.x,event.from.y,3.6,0,Math.PI*2);ctx.fill();}
        else if(event.kind==='goal'){
          ctx.lineCap='round';ctx.lineJoin='round';
          if(event.assist){ctx.strokeStyle='rgba(83,220,195,.9)';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(event.assist.x,event.assist.y);ctx.lineTo(event.from.x,event.from.y);ctx.stroke();
            ctx.fillStyle='#53dcc3';ctx.beginPath();ctx.arc(event.assist.x,event.assist.y,5.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#102a31';ctx.lineWidth=1.5;ctx.stroke();}
          ctx.strokeStyle='#ffd166';ctx.fillStyle='#ffd166';ctx.lineWidth=2.8;ctx.beginPath();ctx.moveTo(event.from.x,event.from.y);ctx.lineTo(event.to.x,event.to.y);ctx.stroke();
          const angle=Math.atan2(event.to.y-event.from.y,event.to.x-event.from.x),head=9;
          ctx.beginPath();ctx.moveTo(event.to.x,event.to.y);ctx.lineTo(event.to.x-head*Math.cos(angle-.55),event.to.y-head*Math.sin(angle-.55));
          ctx.lineTo(event.to.x-head*Math.cos(angle+.55),event.to.y-head*Math.sin(angle+.55));ctx.closePath();ctx.fill();
          ctx.fillStyle='#ffcf55';ctx.strokeStyle='#33230c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(event.from.x,event.from.y,6,0,Math.PI*2);ctx.fill();ctx.stroke();
          ctx.fillStyle='#30220b';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('G',event.from.x,event.from.y);
        }
        ctx.restore();
      });
      if(!events.length){ctx.fillStyle='#d3d9e2';ctx.font='13px Arial';ctx.textAlign='center';ctx.fillText('Nenhum evento registrado para este filtro',w/2,h/2);}
    }
    const arrowTeam=mode==='team'?String(value):(this.playerMetrics?.find(player=>String(player.id)===String(value))?.team||'red');
    this.drawHeatmapArrow(ctx,w,h,arrowTeam);
  }
  renderHeatmaps() {
    const selected=this.playerMetrics?.find(player=>String(player.id)===String(this.selectedHeatPlayerId));
    const title=document.getElementById('replayPlayerHeatmapTitle'),caption=document.getElementById('replayPlayerHeatmapCaption');
    const mapLabel=replayText(this.heatmapMode).toLowerCase();
    if(title)title.textContent=replayText('individualHeatmapTitle')+' · '+mapLabel+(selected?' · '+selected.nick:'');
    if(caption)caption.textContent=selected
      ?replayText('heatmapPlayerCaption').replace('{map}',mapLabel).replace('{player}',selected.nick)
      :replayText('heatmapPlayerSelect');
    document.querySelectorAll('[data-heatmap-mode]').forEach(button=>{const active=button.dataset.heatmapMode===this.heatmapMode;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
    const playerSelect=document.getElementById('replayHeatmapPlayerSelect');if(playerSelect)playerSelect.value=selected?String(selected.id):'';
    this.drawHeatmap(document.getElementById('replayTeamHeatmap'),'team',this.heatmapTeam);
    this.drawHeatmap(document.getElementById('replayPlayerHeatmap'),'player',this.selectedHeatPlayerId);
  }
  captureBoard() {
    if(this.snapshot)return;
    this.snapshot={
      backgroundImage:this.replayBoard.style.backgroundImage,
      backgroundColor:this.replayBoard.style.backgroundColor,
      backgroundSize:this.replayBoard.style.backgroundSize,
      backgroundPosition:this.replayBoard.style.backgroundPosition
    };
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
      p.nameTag=nameTag;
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
    const recordedPalette=player.renderedPalette||player.teamColors||{};
    const palette=this.useDefaultUniform
      ?{colors:[player.team==='red'?'#e53935':player.team==='blue'?'#1e88e5':'#7b8491'],angle:0,textColor:'#ffffff'}
      :recordedPalette;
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
  placeReplayPlayers() {
    if(!this.replayBoard)return;
    const rect=this.replayBoard.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    [...this.replayPlayers,...(this.ballPlayer?[this.ballPlayer]:[])].forEach(player=>{
      if(!player.el)return;
      player.el.style.left=(player.x*rect.width-player.size/2)+'px';
      player.el.style.top=(player.y*rect.height-player.size/2)+'px';
    });
    this.layoutReplayNameTags(rect);
  }
  layoutReplayNameTags(rect=this.replayBoard?.getBoundingClientRect()) {
    if(!rect?.width||!rect?.height)return;
    const players=(this.replayPlayers||[]).filter(player=>player?.el&&!player.el.hidden&&player.nameTag);
    const discs=players.map(player=>({player,left:player.x*rect.width-player.size/2-3,top:player.y*rect.height-player.size/2-3,right:player.x*rect.width+player.size/2+3,bottom:player.y*rect.height+player.size/2+3}));
    const placed=[];
    players.sort((a,b)=>a.y-b.y||a.x-b.x).forEach(player=>{
      const tag=player.nameTag,size=Number(player.size)||28,parentLeft=player.x*rect.width-size/2,parentTop=player.y*rect.height-size/2;
      const width=Math.min(126,Math.max(30,String(player.name||'').length*5.5)),height=12,cx=player.x*rect.width,cy=player.y*rect.height,radius=size/2;
      const candidates=[];
      for(let step=0;step<3;step++){
        const offset=step*17;
        candidates.push({left:cx-width/2,top:cy+radius+4+offset,rank:step});
        candidates.push({left:cx-width/2,top:cy-radius-height-4-offset,rank:3+step});
        candidates.push({left:cx-radius-width-5-offset,top:cy-height/2,rank:6+step});
        candidates.push({left:cx+radius+5+offset,top:cy-height/2,rank:9+step});
      }
      let best=null,bestScore=Infinity;
      candidates.forEach(candidate=>{
        const left=Math.max(1,Math.min(rect.width-width-1,candidate.left)),top=Math.max(1,Math.min(rect.height-height-1,candidate.top));
        const box={left,top,right:left+width,bottom:top+height};
        let score=candidate.rank*2;
        if(candidate.left<1||candidate.left+width>rect.width-1||candidate.top<1||candidate.top+height>rect.height-1)score+=80;
        discs.forEach(disc=>{if(disc.player!==player&&box.left<disc.right&&box.right>disc.left&&box.top<disc.bottom&&box.bottom>disc.top)score+=1200;});
        placed.forEach(other=>{if(box.left<other.right+2&&box.right>other.left-2&&box.top<other.bottom+2&&box.bottom>other.top-2)score+=1400;});
        if(score<bestScore){bestScore=score;best=box;}
      });
      if(!best)return;
      tag.style.left=(best.left-parentLeft)+'px';tag.style.top=(best.top-parentTop)+'px';tag.style.width=width+'px';tag.style.height=height+'px';
      placed.push(best);
    });
  }
  createReplayMarkers() {
    this.replayPlayersLayer.innerHTML='';this.playerByReplayId.clear();this.kickFlashByMatchPlayer=new Map();
    (this.analysis?.kickPresses?.length?this.analysis.kickPresses:(this.analysis?.kicks||[])).forEach(event=>{
      const id=event.playerId!=null?'id:'+String(event.playerId):'name:'+this.normalizeRosterName(event.player);
      const key=String(Number(event.match)||0)+':'+id;
      if(!this.kickFlashByMatchPlayer.has(key))this.kickFlashByMatchPlayer.set(key,[]);
      this.kickFlashByMatchPlayer.get(key).push(event);
    });
    this.kickFlashByMatchPlayer.forEach(events=>events.sort((a,b)=>Number(a.tick||0)-Number(b.tick||0)));
    const entries=selectActiveReplayPlayers(this.analysis.playerEntries||[],this.analysis.matches||[]);
    const playerRadius=Number(this.stadium&&this.stadium.playerPhysics&&this.stadium.playerPhysics.radius);
    const radiusUnits=Number.isFinite(playerRadius)&&playerRadius>0?playerRadius:15;
    this.replayPlayers=entries.map(entry=>{
      const team=entry.team;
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
    this.populateFollowTargets();this.renderTimelineMarkers();
    this.resizeReplayMarkers();this.placeReplayPlayers();this.applyRecordedTeamColors(0);this.applyReplayFocus();
  }
  ensureReplayStadiumTexture(type) {
    if(this.stadiumTextureImages.has(type))return this.stadiumTextureImages.get(type);
    const image=new Image(128,128);
    image.crossOrigin='anonymous';
    this.stadiumTextureImages.set(type,image);
    let settled=false;
    const finish=()=>{
      if(settled)return;
      settled=true;
      clearTimeout(deadline);
    };
    const render=()=>{if(this.analysis&&this.stadium&&this.stadiumCanvas)this.renderStadium();};
    const useLocalFallback=()=>{
      if(settled)return;
      finish();
      image.onerror=null;
      image.onload=render;
      image.src='/assets/stadium-tile.svg';
    };
    const deadline=window.setTimeout(useLocalFallback,4500);
    image.onload=()=>{finish();render();};
    image.onerror=useLocalFallback;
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
    if(!this.viewTransform||this.viewTransform.width!==width||this.viewTransform.height!==height)this.updateCameraTransform(this.frameCursor);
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
    let maxX=0,maxY=0;this.frames.forEach(frame=>{if(frame.ball){maxX=Math.max(maxX,Math.abs(frame.ball[0]||0));maxY=Math.max(maxY,Math.abs(frame.ball[1]||0));}
      (frame.players||[]).forEach(p=>{maxX=Math.max(maxX,Math.abs(p[1]||0));maxY=Math.max(maxY,Math.abs(p[2]||0));});});
    const stadium=this.stadium||(this.analysis.matches||[]).map(m=>m.stadiumSummary||m.stadium).find(Boolean)||{};
    this.scale.halfX=Math.max(1,Number(stadium.width)||maxX*1.08||420);this.scale.halfY=Math.max(1,Number(stadium.height)||maxY*1.08||200);
    this.updateCameraTransform(this.frameCursor);
  }
  getReplayFollowWorld(frameIndex=this.frameCursor) {
    if(!this.followTargetId)return null;
    const frame=this.frames[frameIndex];if(!frame)return null;
    if(this.followTargetId==='ball'&&Array.isArray(frame.ball))return{x:Number(frame.ball[0]),y:Number(frame.ball[1])};
    const row=(frame.players||[]).find(item=>String(item[0])===String(this.followTargetId));
    return row&&Number.isFinite(Number(row[1]))&&Number.isFinite(Number(row[2]))?{x:Number(row[1]),y:Number(row[2])}:null;
  }
  focusReplayPlayer(metric) {
    if(!metric||!this.frames.length)return false;
    const aliases=metric.replayIds instanceof Set?metric.replayIds:new Set([String(metric.id)]);
    let targetIndex=this.frameCursor,targetId='';
    const targetInFrame=frame=>{const row=(frame?.players||[]).find(item=>aliases.has(String(item[0])));return row?String(row[0]):'';};
    targetId=targetInFrame(this.frames[targetIndex]);
    if(!targetId){targetIndex=this.frames.findIndex(frame=>Boolean(targetInFrame(frame)));if(targetIndex>=0)targetId=targetInFrame(this.frames[targetIndex]);}
    if(!targetId){const names=metric.replayNames||new Set([this.normalizeRosterName(metric.nick)]);const player=(this.replayPlayers||[]).find(item=>names.has(this.normalizeRosterName(item.name)));if(player?.replayId)targetId=String(player.replayId);}
    if(!targetId)return false;
    this.pause();if(targetIndex>=0&&targetIndex!==this.frameCursor)this.setFrame(targetIndex,true);
    this.followTargetId=targetId;this.populateFollowTargets();if(this.followSelect)this.followSelect.value=targetId;
    this.applyFrame(this.frameCursor);this.replayBoard?.scrollIntoView({behavior:'smooth',block:'center'});
    const focused=(this.replayPlayers||[]).find(item=>String(item.replayId)===targetId);
    if(focused?.el){focused.el.classList.remove('replay-focus-pulse');void focused.el.offsetWidth;focused.el.classList.add('replay-focus-pulse');window.setTimeout(()=>focused.el?.classList.remove('replay-focus-pulse'),1000);}
    this.setStatus('Câmera focando '+(metric.nick||'jogador')+'.');return true;
  }
  setCameraPanMode(enabled,announce=true){
    this.cameraPanMode=Boolean(enabled);
    if(!this.cameraPanMode)this.cameraDrag=null;
    const button=document.getElementById('replayCameraMoveToggle');
    if(button){button.classList.toggle('active',this.cameraPanMode);button.setAttribute('aria-pressed',String(this.cameraPanMode));}
    this.replayBoard?.classList.toggle('replay-camera-pan-active',this.cameraPanMode);
    if(this.cameraPanMode&&announce)this.setStatus(replayText('cameraPanStatus'));
  }
  setReplayCursorVisibility(visible,persist=true){
    if(visible&&roomSession&&!roomCanDraw())visible=false;
    this.showReplayCursors=Boolean(visible);
    const layer=document.getElementById('replayCursorLayer');
    if(layer)layer.classList.toggle('replay-cursors-hidden',!this.showReplayCursors);
    const button=document.getElementById('replayToggleMouseBtn');
    if(button){
      button.textContent=replayText(this.showReplayCursors?'hideMouse':'showMouse');
      button.setAttribute('aria-pressed',String(this.showReplayCursors));
      button.classList.toggle('active',!this.showReplayCursors);
      button.title=button.textContent;
    }
    if(persist){try{localStorage.setItem('hbr-replay-show-cursors',this.showReplayCursors?'true':'false');}catch(_){}}
  }
  panCamera(dx,dy){
    if(!this.analysis||(!dx&&!dy))return;
    const focus=this.isPlaying?this.getReplayFollowWorld(this.frameCursor):null;
    if(focus){this.cameraOffsetX+=focus.x;this.cameraOffsetY+=focus.y;this.followTargetId='';if(this.followSelect)this.followSelect.value='';}
    const stepX=this.scale.halfX*.075,stepY=this.scale.halfY*.075;
    this.cameraOffsetX=Math.max(-this.scale.halfX*1.5,Math.min(this.scale.halfX*1.5,this.cameraOffsetX+dx*stepX));
    this.cameraOffsetY=Math.max(-this.scale.halfY*1.5,Math.min(this.scale.halfY*1.5,this.cameraOffsetY+dy*stepY));
    this.applyFrame(this.frameCursor);
    if(roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){this._remotePlaybackOwner=roomSession.uid;this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,cameraOffsetX:this.cameraOffsetX,cameraOffsetY:this.cameraOffsetY,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});}
  }
  updateCameraTransform(frameIndex=this.frameCursor) {
    if(!this.replayBoard)return false;
    const rect=this.replayBoard.getBoundingClientRect();if(!rect.width||!rect.height)return false;
    const focus=this.getReplayFollowWorld(frameIndex);
    let centerX=(focus?.x||0)+this.cameraOffsetX,centerY=(focus?.y||0)+this.cameraOffsetY;
    let next=createReplayViewTransform(rect.width,rect.height,this.scale.halfX,this.scale.halfY,12,this.zoom,centerX,centerY);
    if(focus&&Number(next.scale)>0){
      const visibleHalfX=rect.width/(2*next.scale),visibleHalfY=rect.height/(2*next.scale);
      const limitX=Math.max(0,this.scale.halfX-visibleHalfX),limitY=Math.max(0,this.scale.halfY-visibleHalfY);
      centerX=Math.max(-limitX,Math.min(limitX,centerX));
      centerY=Math.max(-limitY,Math.min(limitY,centerY-visibleHalfY*.08));
      next=createReplayViewTransform(rect.width,rect.height,this.scale.halfX,this.scale.halfY,12,this.zoom,centerX,centerY);
    }
    const previous=this.viewTransform;
    const changed=!previous||previous.width!==next.width||previous.height!==next.height||
      Math.abs(previous.originX-next.originX)>.01||Math.abs(previous.originY-next.originY)>.01||
      Math.abs(previous.scale-next.scale)>.0001;
    this.viewTransform=next;
    return changed;
  }
  populateFollowTargets() {
    const select=this.followSelect||document.getElementById('replayFollowTarget');if(!select)return;
    const desired=this.followTargetId||select.value||'';
    select.replaceChildren();
    const add=(value,label)=>{const option=document.createElement('option');option.value=value;option.textContent=label;select.appendChild(option);};
    add('','Livre');add('ball','Seguir bola');
    (this.replayPlayers||[]).forEach(player=>add(player.replayId,'Seguir '+player.name));
    this.followTargetId=Array.from(select.options).some(option=>option.value===desired)?desired:'';
    select.value=this.followTargetId;
  }
  toBoardPosition(x,y) {
    if(!this.viewTransform){
      const rect=this.replayBoard.getBoundingClientRect();
      this.viewTransform=createReplayViewTransform(rect.width,rect.height,this.scale.halfX,this.scale.halfY,12);
    }
    return worldToNormalizedPosition(x,y,this.viewTransform);
  }
  applyFrame(index) {
    const frameIndex=Math.max(0,Math.min(this.frames.length-1,Math.round(Number(index)||0)));
    const frame=this.frames[frameIndex];if(!frame)return;
    const cameraChanged=this.updateCameraTransform(frameIndex);
    if(cameraChanged&&this.stadiumCanvas)this.renderStadium();
    const positions=new Map((frame.players||[]).map(row=>[String(row[0]),row]));
    const frameMatchIndex=Number(frame.matchIndex)||0,frameTick=Number(frame.tick)||0;
    this.replayPlayers.forEach(player=>{
      const position=positions.get(player.replayId);
      if(!position||!Number.isFinite(position[1])||!Number.isFinite(position[2])){player.el.hidden=true;return;}
      player.el.hidden=false;
      const recordedTeam=String(position[3]||'').trim().toLowerCase();
      const mappedTeam=this.mappedTeam(frameMatchIndex,recordedTeam);
      const team=['red','blue'].includes(mappedTeam)?mappedTeam:'spectator';
      if(player.team!==team){player.team=team;player.el.classList.remove('red','blue','spectator');player.el.classList.add(team);}
      const real={x:Number(position[1]),y:Number(position[2])},move=this.annotationController?.restorePosition(player,frameIndex,frameMatchIndex);
      const world=move?.dest||real,normalized=this.toBoardPosition(world.x,world.y);
      player.realWorldPosition=real;player.worldPosition=world;player.x=normalized.x;player.y=normalized.y;
      player.el.classList.toggle('replay-proposed-active',Boolean(move));
      const events=this.kickFlashByMatchPlayer.get(frameMatchIndex+':id:'+player.replayId)||this.kickFlashByMatchPlayer.get(frameMatchIndex+':name:'+this.normalizeRosterName(player.name))||[];
      let recent=null;for(let i=events.length-1;i>=0;i--){const e=events[i],tick=Number(e.tick)||0;if(tick>frameTick)continue;if(frameTick-tick<=18)recent=e;break;}
      if(recent&&player.lastKickBlinkTick!==Number(recent.tick)){player.lastKickBlinkTick=Number(recent.tick);player.el.classList.remove('replay-kick-flash');void player.el.offsetWidth;player.el.classList.add('replay-kick-flash');}
      else if(!recent)player.lastKickBlinkTick=null;
    });
    if(frame.ball&&Number.isFinite(frame.ball[0])&&Number.isFinite(frame.ball[1])){
      this.ballPlayer.el.hidden=false;const real={x:Number(frame.ball[0]),y:Number(frame.ball[1])};
      const move=this.annotationController?.restorePosition(this.ballPlayer,frameIndex,frameMatchIndex),world=move?.dest||real,normalized=this.toBoardPosition(world.x,world.y);
      this.ballPlayer.realWorldPosition=real;this.ballPlayer.worldPosition=world;this.ballPlayer.x=normalized.x;this.ballPlayer.y=normalized.y;this.ballPlayer.el.classList.toggle('replay-proposed-active',Boolean(move));
      const radius=Number(frame.ballRadius);if(Number.isFinite(radius)&&radius>0&&Math.abs(radius-this.ballPlayer.radiusUnits)>.001){this.ballPlayer.radiusUnits=radius;this.ballPlayer.size=Math.max(1,radius*2*this.viewTransform.scale);this.ballPlayer.el.style.setProperty('--size',this.ballPlayer.size+'px');this.drawReplayAvatar(this.ballPlayer);}
      if(frame.ballColor!==null&&frame.ballColor!==undefined){const color=this.haxballDiscColor(frame.ballColor);if(frame.ballColor!==this.ballPlayer.colorValue||color!==this.ballPlayer.color){this.ballPlayer.colorValue=frame.ballColor;this.ballPlayer.color=color;this.drawReplayAvatar(this.ballPlayer);}}
    }else this.ballPlayer.el.hidden=true;
    this.applyRecordedTeamColors(frame.tick||0);this.placeReplayPlayers();this.applyReplayFocus();
    this.annotationController?.render();
    const annotationFrameKey=frameIndex+':'+frameMatchIndex;
    if(this._annotationUiFrameKey!==annotationFrameKey){
      this._annotationUiFrameKey=annotationFrameKey;
      this.annotationController?.renderList();this.annotationController?.renderTimeline();
    }
  }
  applyRecordedTeamColors(tick) {
    const events=this.analysis&&this.analysis.teamColorEvents||[];
    let active=null;
    for(const change of events){if(Number(change.tick||0)>tick)break;active=change.teams||null;}
    this.replayPlayers.forEach(player=>{
      const activePalette=active&&active[player.team];
      const palette=activePalette&&Array.isArray(activePalette.colors)&&activePalette.colors.length?activePalette:player.teamColors;
      const signature=JSON.stringify(palette||{});
      if(player._renderedPaletteSignature!==signature){player.renderedPalette=palette;player._renderedPaletteSignature=signature;this.drawReplayAvatar(player);}
    });
  }
  setFrame(index,fromPlayback=false) {
    if(!this.frames.length)return;
    this.frameCursor=Math.max(0,Math.min(this.frames.length-1,Math.round(index)));
    if(!fromPlayback){
      this.playCursor=this.frameCursor;this.playbackAnnotationKeys=[];
      if(!this._exportingClip){
        const startSeconds=(Number(this.frames[this.frameCursor]?.tick)||0)/60,totalSeconds=(Number(this.frames[this.frames.length-1]?.tick)||0)/60;
        const clipStart=document.getElementById('replayClipStart'),clipEnd=document.getElementById('replayClipEnd');
        if(clipStart)clipStart.value=formatClipTime(startSeconds);
        if(clipEnd)clipEnd.value=formatClipTime(Math.min(totalSeconds,startSeconds+30));
      }
    }
    this.applyFrame(this.frameCursor);
    if(this.replayCapture&&!this._exportingCaptureGif)this.captureReplayCaptureStep();
    const frame=this.frames[this.frameCursor];this.timeline.value=String(this.frameCursor);
    this.timeline.style.setProperty('--replay-progress',(this.frames.length>1?this.frameCursor/(this.frames.length-1)*100:0)+'%');
    document.getElementById('replayCurrentTime').textContent=this.formatTime((frame.tick||0)/60);
    this.updateScoreboard(frame);
    if(this.captureSegmentRecording){
      const recording=this.captureSegmentRecording,currentMatch=Number(frame.matchIndex)||0;
      if(currentMatch===recording.matchIndex)recording.lastFrame=this.frameCursor;
      else this.finishReplaySegmentCapture(recording.lastFrame);
    }
    this.updateReplayLoopUi();
    if(!fromPlayback&&!this.captureSegmentRecording&&!this.replayLoop?.capturing&&!this.activeReplaySegmentId){const loopInput=document.getElementById('replayLoopStartTime');if(loopInput)loopInput.value=this.formatTime((Number(frame.tick)||0)/60);}
    if(this.frameCursor>=this.frames.length-1&&this.isPlaying&&!this.replayLoop?.enabled)this.pause();
    if(!fromPlayback&&roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      this.publishSharedReplayState({playing:this.isPlaying,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
    }
  }
  togglePlayback(){if(this.isPlaying)this.pause();else this.play();}
  play(silent=false) {
    if(!this.frames.length)return;
    if(this.replayLoop?.enabled){if(this.frameCursor<this.replayLoop.startFrame||this.frameCursor>this.replayLoop.endFrame){this.frameCursor=this.replayLoop.startFrame;this.playCursor=this.frameCursor;this.setFrame(this.frameCursor);}}
    else if(this.frameCursor>=this.frames.length-1){this.frameCursor=0;this.playCursor=0;this.setFrame(0);}
    this.annotationController?.capturePlaybackAnnotations();
    this.isPlaying=true;this.playButton.textContent='⏸';this.lastAnimationTime=performance.now();
    if(!silent&&roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      this.publishSharedReplayState({playing:true,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
    }
    if(this.roomSyncTimer)clearInterval(this.roomSyncTimer);
    if(roomSession)this.roomSyncTimer=setInterval(()=>{
      if(this.isPlaying&&roomSession&&this._remotePlaybackOwner===roomSession.uid)
        this.publishSharedReplayState({playing:true,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
    },2000);
    const animate=now=>{
      if(!this.isPlaying)return;
      const delta=Math.max(0,Math.min(100,now-this.lastAnimationTime));this.lastAnimationTime=now;
      this.playCursor+=(delta/1000)*(60/this.positionsEvery)*this.speed;
      if(this.replayLoop?.enabled&&Math.floor(this.playCursor)>this.replayLoop.endFrame){this.playCursor=this.replayLoop.startFrame;this.setFrame(this.replayLoop.startFrame,true);}
      else this.setFrame(this.replayLoop?.enabled?Math.min(Math.floor(this.playCursor),this.replayLoop.endFrame):Math.floor(this.playCursor),true);
      if(this.isPlaying)this.animationId=requestAnimationFrame(animate);
    };
    this.animationId=requestAnimationFrame(animate);
  }
  pause(silent=false){
    const wasPlaying=this.isPlaying;this.isPlaying=false;
    if(this.animationId)cancelAnimationFrame(this.animationId);this.animationId=null;
    if(this.roomSyncTimer)clearInterval(this.roomSyncTimer);this.roomSyncTimer=null;
    if(this.playButton)this.playButton.textContent='▶';
    if(wasPlaying&&!silent&&roomSession&&!this._applyingRemoteReplay&&!this._loadingSharedReplay){
      this._remotePlaybackOwner=roomSession.uid;
      this.publishSharedReplayState({playing:false,speed:this.speed,zoom:this.zoom,connectedMatches:this.connectedMatches,followTarget:this.followTargetId||''});
    }
  }
  syncReplayAnalysisButtons(){
    const sync=(id,enabled)=>{
      const button=document.getElementById(id);if(!button)return;
      const active=Boolean(enabled);
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    };
    sync('replayPassLinesToggle',this.replayPassLines);
    sync('replayShotLaneToggle',this.replayShotLane);
    sync('replayShotDrawToggle',this.annotationMode==='shot');
  }
  sharedReplayState(extra={}) {
    const loop=this.replayLoop||{};
    return {
      frameIndex:this.frameCursor,playing:this.isPlaying,speed:this.speed,zoom:this.zoom,
      cameraOffsetX:this.cameraOffsetX,cameraOffsetY:this.cameraOffsetY,
      connectedMatches:this.connectedMatches,followTarget:this.followTargetId||'',
      passLinesEnabled:Boolean(this.replayPassLines),shotLaneEnabled:Boolean(this.replayShotLane),
      selectedHeatPlayerId:this.selectedHeatPlayerId==null?'':String(this.selectedHeatPlayerId),
      annotationLoop:{
        startFrame:Number.isInteger(loop.startFrame)?loop.startFrame:null,
        endFrame:Number.isInteger(loop.endFrame)?loop.endFrame:null,
        matchIndex:Number.isInteger(loop.matchIndex)?loop.matchIndex:0,
        enabled:Boolean(loop.enabled),capturing:Boolean(loop.capturing)
      },
      ...extra
    };
  }
  publishSharedReplayState(extra={}) {
    if(!roomSession||this._applyingRemoteReplay||this._loadingSharedReplay||!this.analysis)return Promise.resolve(null);
    this._remotePlaybackOwner=roomSession.uid;
    return roomSession.publishReplayState(this.sharedReplayState(extra))
      .catch(error=>{roomSetStatus(error.message,true);return null;});
  }
  applyRemoteReplayState(state){
    if(!state)return;
    if(this._exportingClip){if(state.updatedBy&&state.updatedBy!==roomSession?.uid)this.deferredRoomPlaybackState=state;return;}
    if(state.closed){if(this.analysis){this._applyingRemoteReplay=true;try{this.closeReplay({fromRoom:true});}finally{this._applyingRemoteReplay=false;}}else this.pendingRoomReplayState=state;return;}
    if(!this.analysis||!this.frames.length)return;this._applyingRemoteReplay=true;
    try{
      this._remotePlaybackOwner=state.updatedBy||null;this.speed=Math.max(.1,Math.min(8,Number(state.speed)||1));
      if(typeof state.followTarget==='string'){this.followTargetId=state.followTarget;if(this.followSelect)this.followSelect.value=this.followTargetId;}this.cameraOffsetX=Math.max(-this.scale.halfX*1.5,Math.min(this.scale.halfX*1.5,Number(state.cameraOffsetX)||0));this.cameraOffsetY=Math.max(-this.scale.halfY*1.5,Math.min(this.scale.halfY*1.5,Number(state.cameraOffsetY)||0));
      if(this.speedSelect){const option=Array.from(this.speedSelect.options).find(item=>Number(item.value)===this.speed);if(option)this.speedSelect.value=option.value;}
      if(Object.prototype.hasOwnProperty.call(state,'connectedMatches')){
        const candidate=state.connectedMatches,first=Number(candidate?.first),second=Number(candidate?.second);
        const pair=candidate&&Number.isInteger(first)&&Number.isInteger(second)&&first!==second&&this.analysis.matches?.[first]&&this.analysis.matches?.[second]
          ?{first,second,swap:Boolean(candidate.swap)}:null;
        const changed=JSON.stringify(pair)!==JSON.stringify(this.connectedMatches);this.connectedMatches=pair;
        if(changed){this.renderStats();this.renderEventList();}
      }
      if(Object.prototype.hasOwnProperty.call(state,'passLinesEnabled'))this.replayPassLines=Boolean(state.passLinesEnabled);
      if(Object.prototype.hasOwnProperty.call(state,'shotLaneEnabled'))this.replayShotLane=Boolean(state.shotLaneEnabled);
      if(Object.prototype.hasOwnProperty.call(state,'selectedHeatPlayerId')){
        const selected=String(state.selectedHeatPlayerId||'');this.selectedHeatPlayerId=selected||null;
        const picker=document.getElementById('replayHeatmapPlayerSelect');if(picker&&Array.from(picker.options).some(item=>String(item.value)===selected))picker.value=selected;
      }
      this.syncReplayAnalysisButtons();
      if(state.annotationLoop&&typeof state.annotationLoop==='object'){
        const incoming=state.annotationLoop,previous=this.replayLoop||{};
        const start=Number(incoming.startFrame),end=Number(incoming.endFrame),match=Number(incoming.matchIndex);
        const validStart=Number.isInteger(start)&&start>=0&&start<this.frames.length;
        const validEnd=validStart&&Number.isInteger(end)&&end>start&&end<this.frames.length;
        this.replayLoop={
          startFrame:validStart?start:null,endFrame:validEnd?end:null,
          matchIndex:Number.isInteger(match)&&match>=0?match:0,
          enabled:Boolean(incoming.enabled)&&validEnd,
          capturing:Boolean(incoming.capturing)&&validStart&&!validEnd
        };
        if(this.replayLoop.enabled)this.annotationController?.pinAnnotationsToLoop(this.replayLoop.startFrame,this.replayLoop.endFrame,this.replayLoop.matchIndex,true);
        else if((previous.enabled||previous.capturing)&&!this.replayLoop.capturing)
          this.annotationController?.clearLoopPins(previous.startFrame,previous.endFrame,previous.matchIndex,true);
        this.updateReplayLoopUi();
      }
      if(Number.isFinite(Number(state.zoom)))this.setReplayZoom(Number(state.zoom),true);
      if(this.followTargetId)this.updateCameraTransform(Number(state.frameIndex)||0);
      const elapsed=state.playing?Math.max(0,Date.now()-Number(state.updatedAt||Date.now()))/1000*(60/this.positionsEvery)*this.speed:0;
      let target=Math.max(0,Math.min(this.frames.length-1,(Number(state.frameIndex)||0)+elapsed));
      if(this.replayLoop?.enabled){
        const span=this.replayLoop.endFrame-this.replayLoop.startFrame+1;
        if(target<this.replayLoop.startFrame||target>this.replayLoop.endFrame)target=this.replayLoop.startFrame+(((target-this.replayLoop.startFrame)%span)+span)%span;
      }
      this.playCursor=target;this.setFrame(target,true);this.annotationController?.render();
      if(state.playing){if(!this.isPlaying)this.play();}else this.pause();
    }finally{this._applyingRemoteReplay=false;}
  }
  formatTime(seconds){const s=Math.max(0,Number(seconds)||0);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');}
  parseReplayTimestamp(value){
    const raw=String(value||'').trim(),parts=raw.split(':').map(part=>Number(part));
    if((parts.length!==2&&parts.length!==3)||parts.some(part=>!Number.isInteger(part)||part<0))return null;
    if(parts.slice(1).some(part=>part>=60))return null;
    return parts.length===2?parts[0]*60+parts[1]:parts[0]*3600+parts[1]*60+parts[2];
  }
  findReplayFrameAtSeconds(seconds){
    if(!this.frames.length)return 0;
    const targetTick=Math.max(0,Number(seconds)||0)*60;
    let low=0,high=this.frames.length-1;
    while(low<high){
      const mid=Math.floor((low+high)/2),tick=Number(this.frames[mid]?.tick)||0;
      if(tick<targetTick)low=mid+1;else high=mid;
    }
    if(low>0){
      const before=Math.abs((Number(this.frames[low-1]?.tick)||0)-targetTick);
      const after=Math.abs((Number(this.frames[low]?.tick)||0)-targetTick);
      if(before<=after)return low-1;
    }
    return low;
  }
  updateReplayLoopUi(message=''){
    const loop=this.replayLoop||{},recording=this.captureSegmentRecording;
    const button=document.getElementById('replayLoopCaptureBtn'),status=document.getElementById('replayLoopStatus');
    const input=document.getElementById('replayLoopStartTime'),go=document.getElementById('replayLoopSeekBtn'),clear=document.getElementById('replayLoopClearBtn');
    const clock=document.getElementById('replayLoopClock'),elapsed=document.getElementById('replayLoopElapsed');
    if(!button||!status)return;
    const frame=this.frames[this.frameCursor]||{},currentTick=Math.max(0,Number(frame.tick)||0);
    const timeAtTick=tick=>this.formatTime(Math.max(0,Number(tick)||0)/60);
    if(clock)clock.textContent=timeAtTick(currentTick);
    if(status)status.title=message||status.textContent;
    if(elapsed){
      const durationTicks=recording?Math.max(0,currentTick-Number(recording.startTick||0))
        :loop.enabled?Math.max(0,Number(this.frames[loop.endFrame]?.tick||0)-Number(this.frames[loop.startFrame]?.tick||0)):0;
      elapsed.textContent=timeAtTick(durationTicks);
    }
    button.disabled=!this.frames.length||!recording;
    button.textContent='■ Parar';
    button.title=recording?'Finalizar este trecho e criar uma captura editável abaixo':'Inicie pelo botão Ir';
    if(go)go.disabled=!this.frames.length||Boolean(recording);
    if(input)input.disabled=Boolean(recording);
    if(clear)clear.disabled=Boolean(recording)||(!this.activeReplaySegmentId&&!(this.replayCaptureSegments||[]).length);
    if(recording){
      status.textContent=message||('Gravando desde '+timeAtTick(recording.startTick)+'. O relógio acompanha o HBR2; clique em Parar para salvar o trecho.');
      status.title=status.textContent;return;
    }
    const selected=(this.replayCaptureSegments||[]).find(item=>item.id===this.activeReplaySegmentId);
    if(selected){
      status.textContent=message||('Trecho selecionado: '+timeAtTick(selected.startTick)+' → '+timeAtTick(selected.endTick)+'. Desenhe e edite normalmente neste intervalo.');
      status.title=status.textContent;if(input)input.value=timeAtTick(selected.startTick);
    }else{
      status.textContent=message||'Escolha a minutagem inicial e clique em Ir para começar a captura.';
      if(input)input.disabled=false;
    }
  }
  setupReplayLoopControls(){
    const input=document.getElementById('replayLoopStartTime');
    document.getElementById('replayLoopSeekBtn')?.addEventListener('click',()=>{
      if(!this.frames.length){this.updateReplayLoopUi('Importe um replay primeiro.');return;}
      if(this.captureSegmentRecording)return;
      const seconds=this.parseReplayTimestamp(input?.value);
      if(seconds===null){this.updateReplayLoopUi('Use MM:SS, por exemplo 12:15.');return;}
      const prior=this.replayLoop||{};
      if(prior.enabled&&Number.isInteger(prior.startFrame)&&Number.isInteger(prior.endFrame))
        this.annotationController?.clearLoopPins(prior.startFrame,prior.endFrame,prior.matchIndex,true);
      this.pause(true);
      const startFrame=this.findReplayFrameAtSeconds(seconds);
      this.setFrame(startFrame);
      const frame=this.frames[startFrame]||{};
      const startTick=Math.max(0,Number(frame.tick)||0),matchIndex=Number(frame.matchIndex)||0;
      this.activeReplaySegmentId=null;
      this.captureSegmentRecording={
        id:globalThis.crypto?.randomUUID?.()||('segment-'+Date.now().toString(36)),
        startFrame,lastFrame:startFrame,startTick,matchIndex,fileHash:this.currentReplayHash||'',startedAt:Date.now()
      };
      this.replayLoop={startFrame,endFrame:null,matchIndex,enabled:false,capturing:true};
      this.updateReplayLoopUi('Captura iniciada em '+this.formatTime(startTick/60)+'.');
      this.play();
      this.setStatus('Capturando trecho desde '+this.formatTime(startTick/60)+'. O relógio avança junto com a partida.');
    });
    document.getElementById('replayLoopCaptureBtn')?.addEventListener('click',()=>{
      if(this.captureSegmentRecording)this.finishReplaySegmentCapture();
    });
    document.getElementById('replayLoopClearBtn')?.addEventListener('click',()=>{
      if(this.captureSegmentRecording)return;
      const all=this.replayCaptureSegments||[],selected=this.activeReplaySegmentId;
      const targets=selected?all.filter(item=>item.id===selected):all;
      if(!targets.length){this.updateReplayLoopUi('Nenhum trecho para limpar.');return;}
      const loop=this.replayLoop||{};
      if(loop.enabled&&Number.isInteger(loop.startFrame)&&Number.isInteger(loop.endFrame))
        this.annotationController?.clearLoopPins(loop.startFrame,loop.endFrame,loop.matchIndex,true);
      const removeIds=new Set(targets.map(item=>item.id));
      this.replayCaptureSegments=all.filter(item=>!removeIds.has(item.id));
      this.activeReplaySegmentId=null;
      this.replayLoop={startFrame:null,endFrame:null,matchIndex:0,enabled:false,capturing:false};
      this.renderReplayJumpCards();this.updateReplayLoopUi(selected?'Trecho removido.':'Capturas removidas.');
      this.publishSharedReplayState();
    });
    this.updateReplayLoopUi();
  }
  finishReplaySegmentCapture(endFrameOverride=null){
    const recording=this.captureSegmentRecording;if(!recording)return false;
    this.pause(true);
    const last=Math.max(recording.startFrame,Math.min(this.frames.length-1,
      Number.isInteger(endFrameOverride)?endFrameOverride:Number(recording.lastFrame??this.frameCursor)));
    const endFrame=this.frames[last]||{},endTick=Math.max(recording.startTick,Number(endFrame.tick)||0);
    if((Number(endFrame.matchIndex)||0)!==recording.matchIndex||last<=recording.startFrame||endTick<=recording.startTick){
      this.captureSegmentRecording=null;this.replayLoop={startFrame:null,endFrame:null,matchIndex:0,enabled:false,capturing:false};
      this.updateReplayLoopUi('O trecho ficou curto demais ou atravessou uma partida. Tente novamente.');
      return false;
    }
    const segment={
      id:recording.id,startFrame:recording.startFrame,endFrame:last,matchIndex:recording.matchIndex,
      startTick:recording.startTick,endTick,durationTicks:endTick-recording.startTick,
      fileHash:recording.fileHash,createdAt:Date.now()
    };
    this.replayCaptureSegments=[...(this.replayCaptureSegments||[]),segment].slice(-100);
    this.captureSegmentRecording=null;this.activeReplaySegmentId=segment.id;
    const prior=this.replayLoop||{};
    if(prior.enabled&&Number.isInteger(prior.startFrame)&&Number.isInteger(prior.endFrame))
      this.annotationController?.clearLoopPins(prior.startFrame,prior.endFrame,prior.matchIndex,true);
    this.replayLoop={startFrame:segment.startFrame,endFrame:segment.endFrame,matchIndex:segment.matchIndex,enabled:true,capturing:false};
    this.annotationController?.pinAnnotationsToLoop(segment.startFrame,segment.endFrame,segment.matchIndex,true);
    this.setFrame(segment.startFrame);
    this.renderReplayJumpCards();this.updateReplayLoopUi();
    this.publishSharedReplayState();
    this.setStatus('Trecho '+this.formatTime(segment.startTick/60)+' → '+this.formatTime(segment.endTick/60)+' salvo. Agora você pode desenhar, mover e editar ações nessa captura.');
    return true;
  }
  renderTimelineMarkers() {
    const host=document.getElementById('replayTimelineMarkers'),legend=document.getElementById('replayTimelineLegend');
    if(host)host.replaceChildren();
    const lastTick=Number(this.frames[this.frames.length-1]?.tick)||0;
    const goals=(this.analysis?.goalTimes||[]).map(event=>({
      tick:Number(event.replayTick)||0,player:event.player||'',match:Number(event.match)||0
    })).filter(event=>event.tick>=0&&event.tick<=lastTick).sort((a,b)=>a.tick-b.tick);
    const teamForGoal=event=>{
      const match=this.analysis?.matches?.[event.match]||{},name=this.normalizeRosterName(event.player);
      if(!name)return 'red';
      if((match.redTeam||[]).some(value=>this.normalizeRosterName(value)===name))return 'red';
      if((match.blueTeam||[]).some(value=>this.normalizeRosterName(value)===name))return 'blue';
      return 'red';
    };
    const counts={red:0,blue:0};
    goals.forEach(event=>{event.team=teamForGoal(event);counts[event.team]++;});
    if(legend){
      legend.replaceChildren();
      [['red','Gol RED'],['blue','Gol BLUE']].forEach(([team,label])=>{
        const item=document.createElement('span');item.className='replay-goal-legend-item';
        const dot=document.createElement('i');dot.className='goal-'+team;
        const text=document.createElement('span');text.textContent=label+' ('+counts[team]+')';
        item.append(dot,text);legend.appendChild(item);
      });
      const hint=document.createElement('span');hint.className='replay-goal-legend-help';hint.textContent='Clique nas bolinhas para ir direto ao gol';legend.appendChild(hint);
    }
    if(!host||!lastTick)return;
    goals.forEach(event=>{
      const marker=document.createElement('button');marker.type='button';
      marker.className='replay-timeline-marker goal '+event.team;
      marker.style.left=(event.tick/lastTick*100)+'%';
      marker.title='Gol '+event.team.toUpperCase()+(event.player?' · '+event.player:'')+' · '+this.formatTime(event.tick/60);
      marker.setAttribute('aria-label',marker.title);
      marker.addEventListener('click',()=>{this.pause();this.setFrame(this.findFrameByTick(event.tick));});
      host.appendChild(marker);
    });
  }
  buildReplayAssistEvents() {
    return (this.analysis.goalTimes||[]).flatMap(goalEvent=>{
      const matchIndex=Number(goalEvent.match)||0;
      const match=(this.analysis.matches||[])[matchIndex]||{};
      const goal=(match.goals||[])[Number(goalEvent.goal)]||{};
      const assist=goal.assist;
      if(!assist||typeof assist!=='object'||!assist.player)return [];
      const assisterName=this.normalizeRosterName(assist.player),goalTick=Number(goalEvent.replayTick)||0;
      const priorAssisterKicks=(this.analysis.kicks||[]).filter(kick=>Number(kick.match)===matchIndex&&this.normalizeRosterName(kick.player)===assisterName&&Number(kick.tick)<=goalTick);
      let assistKick=null,source='goal';
      const expected=assist.shot;
      if(expected&&[expected.x,expected.y].every(value=>Number.isFinite(Number(value)))){
        assistKick=priorAssisterKicks.map(kick=>({...kick,distance:Math.hypot(Number(kick.x)-Number(expected.x),Number(kick.y)-Number(expected.y))})).filter(kick=>kick.distance<=2).sort((a,b)=>a.distance-b.distance||Number(b.tick)-Number(a.tick))[0]||null;
        if(assistKick)source='position';
      }
      if(!assistKick){assistKick=priorAssisterKicks.sort((a,b)=>Number(b.tick)-Number(a.tick))[0]||null;if(assistKick)source='last-kick';}
      return [{type:'assist',tick:assistKick?Number(assistKick.tick):goalTick,goalTick,player:assist.player,scorer:String(goal.scorer||goalEvent.player||'').replace(' (own goal)',''),match:matchIndex,data:goalEvent,source}];
    });
  }
  buildReplayEvents() {
    this.eventPage=0;
    const kicks=(this.analysis.kicks||[]).map(event=>({type:'kick',tick:Number(event.tick||0),player:event.player||'',match:Number(event.match)||0,data:event}));
    const shots=(this.analysis.shots||[]).map(event=>({type:'shot_on_goal',tick:Number(event.tick||0),player:event.player||'',match:Number(event.match)||0,data:event}));
    const goals=(this.analysis.goalTimes||[]).map(event=>({type:'goal',tick:Number(event.replayTick||0),player:event.player||'',match:Number(event.match)||0,data:event}));
    const assists=this.buildReplayAssistEvents();
    const defenses=(this.estimatedSaveEvents||[]).map(event=>({type:'defense',tick:Number(event.tick||0),player:event.player||'',match:Number(event.match)||0,data:event}));
    this.events=[...kicks,...shots,...goals,...assists,...defenses].sort((a,b)=>a.tick-b.tick);
  }

  renderEventList() {
    const list=document.getElementById('replayEventList');if(!list)return;list.replaceChildren();
    const pagination=document.getElementById('replayEventPagination');
    const previousButton=document.getElementById('replayEventPreviousPage');
    const nextButton=document.getElementById('replayEventNextPage');
    const pageLabel=document.getElementById('replayEventPageLabel');
    const hidePagination=()=>{if(pagination)pagination.hidden=true;};
    const indices=this.getVisibleMatchIndices(),actual=this.getActualMatchIndices(),periodSelect=document.getElementById('replayEventPeriodFilter');
    if(periodSelect){periodSelect.hidden=!this.connectedMatches;if(!this.connectedMatches)this.activeEventMatchFilter='all';periodSelect.value=this.activeEventMatchFilter;}
    const base=this.events.filter(event=>indices.includes(event.match));
    const typeLabels={all:replayText('allEvents'),kick:replayText('kickFilter'),shot_on_goal:replayText('shotFilter'),goal:replayText('goalFilter'),assist:replayText('assistFilter'),defense:replayText('defenseFilter')};
    document.querySelectorAll('[data-replay-event-filter]').forEach(button=>{const type=button.dataset.replayEventFilter||'all',count=base.filter(event=>type==='all'||event.type===type).length;button.textContent=typeLabels[type]+' ('+count+')';});
    const search=this.normalizeRosterName(this.activeEventSearch);
    const visible=base.filter(event=>{
      if(this.activeEventFilter!=='all'&&event.type!==this.activeEventFilter)return false;
      if(this.activeEventMatchFilter==='first'&&this.connectedMatches&&event.match!==this.connectedMatches.first)return false;
      if(this.activeEventMatchFilter==='second'&&this.connectedMatches&&event.match!==this.connectedMatches.second)return false;
      if(search&&!this.normalizeRosterName(event.player).includes(search))return false;return true;
    });
    if(!visible.length){
      hidePagination();
      const p=document.createElement('p');p.className='replay-footnote';
      p.textContent=base.length?'Nenhum evento corresponde aos filtros.':'Nenhum chute ou gol foi detectado no replay.';
      list.appendChild(p);return;
    }
    const pageSize=Math.max(1,Number(this.eventPageSize)||15);
    const pageCount=Math.max(1,Math.ceil(visible.length/pageSize));
    this.eventPage=Math.max(0,Math.min(pageCount-1,Number(this.eventPage)||0));
    const pageItems=visible.slice(this.eventPage*pageSize,(this.eventPage+1)*pageSize);
    if(pagination)pagination.hidden=visible.length<=pageSize;
    if(previousButton)previousButton.disabled=this.eventPage===0;
    if(nextButton)nextButton.disabled=this.eventPage>=pageCount-1;
    if(pageLabel)pageLabel.textContent='Página '+(this.eventPage+1)+' de '+pageCount+' · '+visible.length+' ações';
    pageItems.forEach(event=>{
      const row=document.createElement('div');row.className='replay-event-row';
      const button=document.createElement('button');button.type='button';button.className='replay-event-button '+event.type;
      const label=typeLabels[event.type]||'EVENTO',player=event.player||(currentLang==='en'?'Unknown player':'Jogador não identificado');
      const period=this.connectedMatches?(event.match===this.connectedMatches.first?replayText('firstPeriod'):replayText('secondPeriod')):'Partida '+(actual.indexOf(event.match)+1);
      button.textContent=label+' · '+player+(event.type==='assist'&&event.scorer?' → '+event.scorer:'')+' · '+period+' · '+this.formatTime(event.tick/60)+' · −10s';button.title=event.type==='assist'?'Abrir a assistência; o timecode usa o toque registrado ou o último chute do assistente.':'Abrir a jogada desde 10 segundos antes do evento';
      button.addEventListener('click',()=>{const preRollTick=Math.max(0,event.tick-600);this.pause();this.setFrame(this.findFrameByTick(preRollTick));requestAnimationFrame(()=>this.replayBoard?.scrollIntoView({behavior:'smooth',block:'center'}));this.setStatus('Reprodução posicionada 10 segundos antes de '+label.toLowerCase()+'.');});
      row.appendChild(button);
      if(event.type==='goal'||event.type==='assist'){const download=document.createElement('button');download.type='button';download.className='replay-event-download';download.textContent='⬇ MP4';download.title=event.type==='assist'?'Baixar o lance da assistência em MP4':'Baixar este gol em MP4';download.addEventListener('click',()=>this.exportReplayHighlight(event.goalTick??event.tick,download));row.appendChild(download);}
      list.appendChild(row);
    });
  }
  findFrameByTick(tick) {
    let low=0,high=this.frames.length-1;
    while(low<high){const mid=(low+high)>>1;if((this.frames[mid].tick||0)<tick)low=mid+1;else high=mid;}
    return low;
  }
  getAggregatePlayerKey(player,matchIndex) {
    const id=player?.id!=null?String(player.id):null,name=this.normalizeRosterName(player?.nick);
    if(!this.connectedMatches)return id?'id:'+id:'name:'+name;
    const firstIndex=this.connectedMatches.first,first=this.analysis?.matches?.[firstIndex]||{},source=this.analysis?.matches?.[matchIndex]||{};
    const sourceSide=(source.redTeam||[]).some(nick=>this.normalizeRosterName(nick)===name)?'red':
      ((source.blueTeam||[]).some(nick=>this.normalizeRosterName(nick)===name)?'blue':'');
    const logicalSide=this.mappedTeam(matchIndex,sourceSide);
    const rosterKey=(side,nick)=>'roster:'+side+':'+this.normalizeRosterName(nick);
    if(name&&logicalSide){
      if(matchIndex===firstIndex)return rosterKey(logicalSide,player.nick);
      const candidates=(first.player||[]).filter(candidate=>{
        const candidateName=this.normalizeRosterName(candidate.nick);
        const side=(first.redTeam||[]).some(nick=>this.normalizeRosterName(nick)===candidateName)?'red':
          ((first.blueTeam||[]).some(nick=>this.normalizeRosterName(nick)===candidateName)?'blue':'');
        return this.mappedTeam(firstIndex,side)===logicalSide&&
          (candidateName===name||(id&&candidate.id!=null&&String(candidate.id)===id));
      });
      if(candidates.length===1)return rosterKey(logicalSide,candidates[0].nick);
      return rosterKey(logicalSide,player.nick);
    }
    return id?'id:'+id:'name:'+name;
  }
  renderStats() {
    const cards=document.getElementById('replayMatchStats'),tableWrap=document.getElementById('replayPlayerStats'),mvpSummary=document.getElementById('replayMvpSummary');
    if(!cards||!tableWrap)return;cards.replaceChildren();tableWrap.replaceChildren();
    this.detectConnectableMatches();this.renderMatchConnectionControls();
    const all=this.analysis?.matches||[],indices=this.getVisibleMatchIndices(),matches=indices.map(index=>({index,match:all[index]||{}}));
    const first=matches[0]?.match||{},second=matches[1]?.match||{},connected=Boolean(this.connectedMatches),swap=Boolean(this.connectedMatches?.swap);
    const totalShots=matches.reduce((sum,item)=>sum+(Number(item.match.shotsRed)||0)+(Number(item.match.shotsBlue)||0),0);
    const totalKicks=matches.reduce((sum,item)=>sum+(Number(item.match.kicksRed)||0)+(Number(item.match.kicksBlue)||0),0);
    const totalPasses=matches.reduce((sum,item)=>sum+(Number(item.match.passesRed)||0)+(Number(item.match.passesBlue)||0),0);
    const redPoss=matches.reduce((sum,item)=>sum+(connected&&swap&&item.index===this.connectedMatches.second?(Number(item.match.possBlue)||0):(Number(item.match.possRed)||0)),0);
    const bluePoss=matches.reduce((sum,item)=>sum+(connected&&swap&&item.index===this.connectedMatches.second?(Number(item.match.possRed)||0):(Number(item.match.possBlue)||0)),0);
    const poss=redPoss+bluePoss,redPct=poss?Math.round(100*redPoss/poss):0,realCount=this.getActualMatchIndices().length;
    let scoreRed=0,scoreBlue=0;
    if(connected){
      const initial=Array.isArray(first.scoreAtStart)?first.scoreAtStart:[0,0];
      scoreRed=Number(initial[0])+(Number(first.scoreRed)||0)+(swap?(Number(second.scoreBlue)||0):(Number(second.scoreRed)||0));
      scoreBlue=Number(initial[1])+(Number(first.scoreBlue)||0)+(swap?(Number(second.scoreRed)||0):(Number(second.scoreBlue)||0));
    }else{
      const last=matches[matches.length-1]?.match||{};
      scoreRed=Number(last.scoreAtStart?.[0]||0)+(Number(last.scoreRed)||0);scoreBlue=Number(last.scoreAtStart?.[1]||0)+(Number(last.scoreBlue)||0);
    }
    [['Partidas',connected?'1 · 2 tempos':String(realCount)],['Placar combinado',scoreRed+' × '+scoreBlue],
     ['Chutes ao gol',String(totalShots)],['Passes',String(totalPasses)],['Posse',redPct+'% × '+(100-redPct)+'%'],['Kicks',String(totalKicks)]]
      .forEach(([label,value])=>{const card=document.createElement('div');card.className='replay-stat-card';const bold=document.createElement('b');bold.textContent=value;const caption=document.createElement('span');caption.textContent=label;card.append(bold,caption);cards.appendChild(card);});
    const {keepers,saves}=this.collectGoalkeeperStats(indices);
    this.buildReplayEvents();this.renderEventList();
    const aggregate=new Map();
    matches.forEach(({index,match})=>(match.player||[]).forEach(player=>{
      const key=this.getAggregatePlayerKey(player,index);if(!key)return;
      const entry=aggregate.get(key)||{id:player.id!=null?player.id:key,nick:player.nick||'Jogador',team:'',goals:0,assists:0,kicks:0,shots:0,passes:0,saves:0,isGoalkeeper:false,replayIds:new Set(),replayNames:new Set()};
      if(player.id!=null)entry.replayIds.add(String(player.id));
      if(player.nick)entry.replayNames.add(this.normalizeRosterName(player.nick));
      entry.goals+=Number(player.goals)||0;entry.assists+=Number(player.assists)||0;entry.kicks+=Number(player.kicks)||0;
      const playerName=this.normalizeRosterName(player.nick);
      entry.shots+=(this.analysis.shots||[]).filter(event=>Number(event.match||0)===index&&
        ((event.playerId!=null&&player.id!=null&&String(event.playerId)===String(player.id))||this.normalizeRosterName(event.player)===playerName)).length;
      entry.passes+=(match.passes||[]).filter(pass=>{
        const passer=typeof pass==='string'?pass:pass?.player;return this.normalizeRosterName(passer)===playerName;
      }).length;
      const side=(match.redTeam||[]).some(name=>this.normalizeRosterName(name)===playerName)?'red':
        ((match.blueTeam||[]).some(name=>this.normalizeRosterName(name)===playerName)?'blue':String(player.team||'').toLowerCase());
      if(side)entry.team=this.mappedTeam(index,side);
      if(keepers.get(index+':red')?.id===String(player.id)||keepers.get(index+':blue')?.id===String(player.id))entry.isGoalkeeper=true;
      aggregate.set(key,entry);
    }));
    this.playerMetrics=Array.from(aggregate.values()).map(player=>{
      const ids=Array.from(player.replayIds);player.saves=ids.reduce((total,id)=>total+(saves.get(String(id))||0),0);return player;
    }).filter(player=>player.kicks>0||player.goals>0||player.assists>0||player.shots>0||player.passes>0||player.saves>0);
    const impact=this.playerMetrics.map(player=>player.goals*2.3+player.assists*1.7+player.shots*.55+player.saves*2+
      Math.log1p(player.passes)*.42+Math.log1p(player.kicks)*.2);
    const mean=impact.length?impact.reduce((sum,value)=>sum+value,0)/impact.length:0;
    const deviation=impact.length?Math.sqrt(impact.reduce((sum,value)=>sum+(value-mean)**2,0)/impact.length):0;
    this.playerMetrics.forEach((player,index)=>{player.jojoScore=Math.round(Math.max(1,Math.min(9.8,6+(deviation>.05?(impact[index]-mean)/deviation*1.15:0)))*10)/10;});
    this.playerMetrics.sort((a,b)=>b.jojoScore-a.jojoScore||b.goals-a.goals||b.assists-a.assists||b.saves-a.saves||b.shots-a.shots);
    const automaticMvp=this.playerMetrics[0]||null;
    const selectedMvp=this.playerMetrics.find(player=>String(player.id)===String(this.manualMvpPlayerId));
    const mvp=selectedMvp||automaticMvp;
    this.currentScoreline={red:scoreRed,blue:scoreBlue};
    if(mvpSummary){
      mvpSummary.replaceChildren();
      const heading=document.createElement('strong');heading.textContent=mvp?'🏆 MVP · '+mvp.nick:'🏆 MVP · —';
      const detail=document.createElement('span');detail.textContent=mvp?(selectedMvp?'MVP escolhido manualmente':'MVP sugerido pela análise de desempenho'):'Nenhuma participação registrada.';
      mvpSummary.append(heading,detail);
      if(selectedMvp){
        const reset=document.createElement('button');reset.type='button';reset.className='replay-mvp-reset';reset.textContent='Usar sugestão automática';
        reset.addEventListener('click',()=>{this.manualMvpPlayerId=null;this.renderStats();});mvpSummary.append(reset);
      }
    }
    const renderTeamTable=(side,label,skin)=>{
      const group=this.playerMetrics.filter(player=>player.team===side);
      const panel=document.createElement('section');panel.className='replay-team-panel '+skin;
      const bar=document.createElement('div');bar.className='replay-team-panel-head';
      const title=document.createElement('strong');title.textContent=label;
      const total=document.createElement('span');total.textContent=(side==='red'?scoreRed:scoreBlue)+' gols · '+group.length+' jogadores';
      bar.append(title,total);panel.appendChild(bar);
      if(!group.length){const empty=document.createElement('p');empty.className='replay-footnote';empty.textContent='Nenhum jogador com participação registrada.';panel.appendChild(empty);tableWrap.appendChild(panel);return;}
      const scroll=document.createElement('div');scroll.className='replay-team-table-scroll';
      const table=document.createElement('table');table.className='replay-table';
      const head=document.createElement('tr');
      ['Jogador','Gols','Assist.','Chutes ao gol','Passes','Kicks','Defesas','JojoScore','MVP'].forEach(labelText=>{const th=document.createElement('th');th.textContent=labelText;head.appendChild(th);});
      const thead=document.createElement('thead');thead.appendChild(head);table.appendChild(thead);
      const tbody=document.createElement('tbody');
      group.forEach(player=>{
        const isMvp=Boolean(mvp&&String(mvp.id)===String(player.id));
        const row=document.createElement('tr');if(isMvp)row.classList.add('mvp-row');
        const nameCell=document.createElement('td'),select=document.createElement('button');
        select.type='button';select.className='replay-player-select'+(String(this.selectedHeatPlayerId)===String(player.id)?' active':'');
        select.textContent=player.nick;
        select.addEventListener('click',()=>{
          this.selectedHeatPlayerId=player.id;this.selectedHeatPlayerName=player.nick;
          const heatmapPlayerSelect=document.getElementById('replayHeatmapPlayerSelect');if(heatmapPlayerSelect)heatmapPlayerSelect.value=String(player.id);
          tableWrap.querySelectorAll('.replay-player-select').forEach(button=>button.classList.toggle('active',button===select));
          this.renderHeatmaps();this.renderPlayerDossier();this.focusReplayPlayer(player);
        });
        nameCell.appendChild(select);
        if(player.isGoalkeeper){const tag=document.createElement('span');tag.className='replay-gk-tag';tag.textContent='GOL';tag.title='Goleiro estimado pelo posicionamento recorrente na área';nameCell.appendChild(tag);}
        row.appendChild(nameCell);
        [player.goals,player.assists,player.shots,player.passes,player.kicks,player.saves,player.jojoScore.toFixed(1)+' / 10'].forEach(value=>{
          const cell=document.createElement('td');cell.textContent=String(value);row.appendChild(cell);
        });
        const actionCell=document.createElement('td'),pick=document.createElement('button');
        pick.type='button';pick.className='replay-mvp-pick'+(isMvp?' active':'');pick.textContent=isMvp?'🏆 MVP':'☆';
        pick.title=isMvp?'MVP atual':'Definir '+player.nick+' como MVP';pick.setAttribute('aria-label',pick.title);
        pick.addEventListener('click',()=>{this.manualMvpPlayerId=player.id;this.renderStats();});
        actionCell.appendChild(pick);row.appendChild(actionCell);tbody.appendChild(row);
      });
      table.appendChild(tbody);scroll.appendChild(table);panel.appendChild(scroll);tableWrap.appendChild(panel);
    };
    renderTeamTable('red','🔴 RED TEAM  ←','replay-team-green');
    renderTeamTable('blue','🔵 BLUE TEAM  →','replay-team-red');
    if(!this.playerMetrics.length){
      const note=document.createElement('p');note.className='replay-footnote';note.textContent='Nenhum jogador registrou participação nesta partida.';
      tableWrap.appendChild(note);this.selectedHeatPlayerId=null;this.selectedHeatPlayerName='';
    }
    if(this.selectedHeatPlayerId==null||!this.playerMetrics.some(player=>String(player.id)===String(this.selectedHeatPlayerId))){
      this.selectedHeatPlayerId=mvp?.id??null;this.selectedHeatPlayerName=mvp?.nick||'';
    }
    const heatmapPlayerSelect=document.getElementById('replayHeatmapPlayerSelect');
    if(heatmapPlayerSelect){
      heatmapPlayerSelect.replaceChildren();
      const placeholder=document.createElement('option');placeholder.value='';
      placeholder.textContent=this.playerMetrics.length?'Selecione um jogador':'Nenhum jogador com dados';
      heatmapPlayerSelect.appendChild(placeholder);
      this.playerMetrics.forEach(player=>{
        const option=document.createElement('option');option.value=String(player.id);option.textContent=player.nick;
        heatmapPlayerSelect.appendChild(option);
      });
      heatmapPlayerSelect.value=this.selectedHeatPlayerId==null?'':String(this.selectedHeatPlayerId);
    }
    this.renderHeatmaps();this.renderPlayerDossier();
  }
  bindTacticalBoardTools() {
    document.getElementById('tacticalAddStepBtn')?.addEventListener('click',()=>this.addTacticalAnimationStep());
    document.getElementById('tacticalPlayStepsBtn')?.addEventListener('click',()=>this.playTacticalAnimation());
    document.getElementById('tacticalClearStepsBtn')?.addEventListener('click',()=>this.clearTacticalAnimationSteps());
    document.getElementById('replayRestoreBoardBtn')?.addEventListener('click',()=>this.restoreTacticalBoardSnapshot());
    const label=document.getElementById('tacticalStepsStatus');
    if(label)label.textContent='Adicione posições para montar uma jogada.';
  }
  installTacticalPlayers(records) {
    playersLayer.replaceChildren();
    players=records.map((record,index)=>{
      const p={uid:record.uid??('hbr-'+index),id:record.id||'',team:record.team||'spectator',
        x:Math.max(0,Math.min(1,Number(record.x)||0.5)),y:Math.max(0,Math.min(1,Number(record.y)||0.5)),
        size:Number(record.size)||29};
      const el=document.createElement('div');el.className='player '+p.team;el.textContent=p.id;
      el.dataset.uid=String(p.uid);el.title=record.title||p.id||'Jogador';
      el.style.setProperty('--size',p.size+'px');playersLayer.appendChild(el);p.el=el;return p;
    });
    placePlayers();
    if(roomSession&&!applyingRemoteRoomState)roomPublishBoard();
  }
  sendFrameToTacticalBoard() {
    if(!this.analysis)return;
    if(!requireRoomDrawAccess())return;
    if(!this.boardFrameTransferSnapshot){
      this.boardFrameTransferSnapshot={
        players:players.map(p=>({uid:p.uid,id:p.id,team:p.team,x:p.x,y:p.y,size:p.size,title:p.el?.title||p.id})),
        drawing:draw.toDataURL('image/png'),teamSize:currentTeamSize,mapType:currentMapType
      };
    }
    const framePlayers=this.replayPlayers.filter(player=>player&&!player.el.hidden).map(player=>({
      uid:'hbr2-'+String(player.replayId),id:player.isBall?'●':(player.name||player.number||'Jogador'),
      team:player.isBall?'ball':(player.team||'spectator'),x:player.x,y:player.y,
      size:player.isBall?12:Math.max(20,Number(player.size)||28),title:player.name||'Bola'
    }));
    if(this.ballPlayer&&!this.ballPlayer.el.hidden)framePlayers.push({
      uid:'hbr2-ball',id:'●',team:'ball',x:this.ballPlayer.x,y:this.ballPlayer.y,size:12,title:'Bola'
    });
    this.installTacticalPlayers(framePlayers);
    document.getElementById('replayRestoreBoardBtn')?.removeAttribute('hidden');
    this.tacticalAnimationSteps=[this.captureTacticalAnimationStep()];this.updateTacticalStepStatus();
    document.querySelector('.tab[data-tab="tactical"]')?.click();
    roomPublishBoard();
    requestAnimationFrame(()=>{if(roomSession){roomPublishDrawing();renderRoomDrawings(latestRoomDrawings,roomSession);}});
    this.setStatus('Frame enviado ao Quadro Tático. As posições e a bola foram copiadas; o replay original continua intacto.');
  }
  restoreTacticalBoardSnapshot() {
    const snapshot=this.boardFrameTransferSnapshot;if(!snapshot)return;
    this.installTacticalPlayers(snapshot.players||[]);
    if(snapshot.drawing){
      const image=new Image();image.onload=()=>{ctx.clearRect(0,0,draw.width,draw.height);ctx.drawImage(image,0,0,draw.width,draw.height);roomPublishDrawing();};
      image.src=snapshot.drawing;
    }
    this.boardFrameTransferSnapshot=null;document.getElementById('replayRestoreBoardBtn')?.setAttribute('hidden','');
    this.tacticalAnimationSteps=[];this.updateTacticalStepStatus();roomPublishBoard();this.setStatus('Quadro anterior restaurado.');
  }
  captureTacticalAnimationStep() {
    return{createdAt:Date.now(),players:players.map(p=>({uid:String(p.uid),x:Number(p.x)||0,y:Number(p.y)||0}))};
  }
  addTacticalAnimationStep() {
    if(!players.length)return;
    this.tacticalAnimationSteps.push(this.captureTacticalAnimationStep());this.updateTacticalStepStatus();roomPublishBoard();
  }
  updateTacticalStepStatus() {
    const label=document.getElementById('tacticalStepsStatus');
    if(label)label.textContent=this.tacticalAnimationSteps.length
      ?this.tacticalAnimationSteps.length+' passo(s) salvos nesta sessão.':'Adicione posições para montar uma jogada.';
  }
  clearTacticalAnimationSteps() {
    if(this.tacticalAnimationHandle)cancelAnimationFrame(this.tacticalAnimationHandle);
    this.tacticalAnimationHandle=null;this.tacticalAnimationSteps=[];this.updateTacticalStepStatus();
  }
  playTacticalAnimation() {
    const steps=this.tacticalAnimationSteps;if(steps.length<2){this.setTacticalStepStatus('Adicione pelo menos dois passos.');return;}
    if(this.tacticalAnimationHandle)cancelAnimationFrame(this.tacticalAnimationHandle);
    const duration=850,segments=steps.length-1,startTime=performance.now(),base=players.map(p=>({uid:String(p.uid),x:p.x,y:p.y}));
    const byUid=rows=>new Map(rows.map(row=>[String(row.uid),row]));
    const animate=now=>{
      const elapsed=now-startTime,segment=Math.min(segments-1,Math.floor(elapsed/duration)),progress=Math.min(1,(elapsed-segment*duration)/duration);
      const from=byUid(steps[segment].players),to=byUid(steps[segment+1].players);
      players.forEach(player=>{
        const a=from.get(String(player.uid))||base.find(item=>item.uid===String(player.uid)),b=to.get(String(player.uid))||a;
        if(!a||!b)return;player.x=a.x+(b.x-a.x)*progress;player.y=a.y+(b.y-a.y)*progress;
      });
      placePlayers();
      if(roomSession&&now-(this._lastTacticalSync||0)>180){this._lastTacticalSync=now;roomPublishBoard();}
      if(elapsed<segments*duration)this.tacticalAnimationHandle=requestAnimationFrame(animate);
      else{this.tacticalAnimationHandle=null;const last=byUid(steps[steps.length-1].players);
        players.forEach(player=>{const p=last.get(String(player.uid));if(p){player.x=p.x;player.y=p.y;}});placePlayers();roomPublishBoard();}
    };
    this.tacticalAnimationHandle=requestAnimationFrame(animate);this.setTacticalStepStatus('Reproduzindo '+steps.length+' passos.');
  }
  setTacticalStepStatus(message) {
    const label=document.getElementById('tacticalStepsStatus');if(label)label.textContent=message;
  }
  async ensureReplayFallbackFieldImage() {
    if(!this.replayFallbackFieldImage){
      const image=new Image();
      image.decoding='async';
      this.replayFallbackFieldImage=image;
      image.src='/assets/stadium-futsal.png';
    }
    const image=this.replayFallbackFieldImage;
    if(image.complete&&image.naturalWidth>0)return image;
    try{
      await Promise.race([
        image.decode(),
        new Promise(resolve=>window.setTimeout(resolve,2500))
      ]);
    }catch(_){}
    return image.complete&&image.naturalWidth>0?image:null;
  }
  renderReplayCanvas(canvas,includeAnnotations=true) {
    const rect=this.replayBoard.getBoundingClientRect(),context=canvas.getContext('2d'),frame=this.frames[this.frameCursor]||{};
    if(!context||!rect.width||!rect.height)throw new Error('O campo do replay não está visível.');
    const sx=canvas.width/rect.width,sy=canvas.height/rect.height;
    context.setTransform(1,0,0,1,0,0);
    context.fillStyle=this.replayBoard.style.backgroundColor||'#273329';
    context.fillRect(0,0,canvas.width,canvas.height);
    context.setTransform(sx,0,0,sy,0,0);
    context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
    if(this.stadiumCanvas){
      // Preserve the exact stadium recorded in HBR2 whenever it is available.
      context.drawImage(this.stadiumCanvas,0,0,rect.width,rect.height);
    }else{
      const field=this.replayFallbackFieldImage;
      if(field?.complete&&field.naturalWidth>0)context.drawImage(field,0,0,rect.width,rect.height);
      else{
        context.fillStyle='#35603d';context.fillRect(0,0,rect.width,rect.height);
        context.strokeStyle='rgba(245,250,245,.92)';context.lineWidth=2;
        context.strokeRect(12,12,rect.width-24,rect.height-24);
        context.beginPath();context.moveTo(rect.width/2,12);context.lineTo(rect.width/2,rect.height-12);
        context.arc(rect.width/2,rect.height/2,rect.height*.15,0,Math.PI*2);context.stroke();
      }
    }
    if(includeAnnotations&&this.annotationCanvas)context.drawImage(this.annotationCanvas,0,0,rect.width,rect.height);
    [...this.replayPlayers,...(this.ballPlayer?[this.ballPlayer]:[])].forEach(player=>{
      if(!player||player.el.hidden||!player.avatarCanvas)return;
      const size=Number(player.size)||28,x=player.x*rect.width-size/2,y=player.y*rect.height-size/2;
      context.save();
      if(player.el.classList.contains('replay-focus-dim'))context.globalAlpha=.15;
      if(!this._exportingCaptureGif&&player.el.classList.contains('replay-proposed-active'))context.shadowColor='#fff',context.shadowBlur=12;
      context.drawImage(player.avatarCanvas,x,y,size,size);context.restore();
      if(!player.isBall&&player.name){
        const tag=player.nameTag,tagLeft=x+(Number.parseFloat(tag?.style.left)||0),tagTop=y+(Number.parseFloat(tag?.style.top)||0);
        const tagWidth=Number.parseFloat(tag?.style.width)||Math.min(126,Math.max(30,player.name.length*5.5)),tagHeight=Number.parseFloat(tag?.style.height)||12;
        context.save();
        context.font='700 9px Arial';context.textAlign='center';context.textBaseline='middle';
        context.lineWidth=2.25;context.strokeStyle='rgba(0,0,0,.94)';context.shadowColor='rgba(0,0,0,.9)';context.shadowBlur=2;
        context.strokeText(player.name,tagLeft+tagWidth/2,tagTop+tagHeight/2);
        context.fillStyle='#fff';context.fillText(player.name,tagLeft+tagWidth/2,tagTop+tagHeight/2);
        context.restore();
      }
      const currentTick=Number(frame.tick)||0;
      if(!player.isBall&&player.lastKickBlinkTick!=null&&currentTick-Number(player.lastKickBlinkTick)<=18&&currentTick>=Number(player.lastKickBlinkTick)){
        context.save();context.strokeStyle='#f4d8ff';context.lineWidth=3;context.shadowColor='#c77aff';context.shadowBlur=9;
        context.beginPath();context.arc(x+size/2,y+size/2,size*.56,0,Math.PI*2);context.stroke();context.restore();
      }
    });
    context.setTransform(1,0,0,1,0,0);
  }
  renderReplayExportFrame(canvas,sourceCanvas,orientation='landscape',showSiteLink=true,sitePosition='bottom-right',zoom=this.replayExportZoom||1.1) {
    const context=canvas.getContext('2d');
    if(!context)throw new Error('Não foi possível preparar o quadro do MP4.');
    const width=canvas.width,height=canvas.height,portrait=orientation==='portrait';
    const exportZoom=Math.max(1,Math.min(1.6,Number(zoom)||1.1));
    context.save();context.setTransform(1,0,0,1,0,0);context.filter='none';
    let drawX=0,drawY=0,drawWidth=width,drawHeight=height;
    if(portrait){
      const portraitZoomFactor=1.18*exportZoom;
      const cropHeight=sourceCanvas.height/portraitZoomFactor;
      const cropWidth=Math.min(sourceCanvas.width,sourceCanvas.height*width/height)/portraitZoomFactor;
      let centerX=sourceCanvas.width/2,centerY=sourceCanvas.height/2;
      const focus=this.getReplayFollowWorld(this.frameCursor);
      const projected=focus?this.annotationController?.screen(focus):null;
      const boardWidth=Number(this.viewTransform?.width)||Number(this.replayBoard?.clientWidth)||sourceCanvas.width;
      const boardHeight=Number(this.viewTransform?.height)||Number(this.replayBoard?.clientHeight)||sourceCanvas.height;
      if(projected&&Number.isFinite(projected.x))centerX=projected.x*sourceCanvas.width/boardWidth;
      if(projected&&Number.isFinite(projected.y))centerY=projected.y*sourceCanvas.height/boardHeight;
      const cropX=Math.max(0,Math.min(sourceCanvas.width-cropWidth,centerX-cropWidth/2));
      const cropY=Math.max(0,Math.min(sourceCanvas.height-cropHeight,centerY-cropHeight/2));
      context.drawImage(sourceCanvas,cropX,cropY,cropWidth,cropHeight,0,0,width,height);
    }else if(exportZoom<=1.00001){
      // At 100%, preserve the complete Replay board in a full 16:9 frame.
      drawX=0;drawY=0;drawWidth=width;drawHeight=height;
      context.drawImage(sourceCanvas,0,0,width,height);
    }else{
      const aspect=width/height;
      const baseWidth=Math.min(sourceCanvas.width,sourceCanvas.height*aspect);
      const baseHeight=Math.min(sourceCanvas.height,sourceCanvas.width/aspect);
      const cropWidth=baseWidth/exportZoom,cropHeight=baseHeight/exportZoom;
      const focus=this.getReplayFollowWorld(this.frameCursor),projected=focus?this.annotationController?.screen(focus):null;
      const boardWidth=Number(this.viewTransform?.width)||Number(this.replayBoard?.clientWidth)||sourceCanvas.width;
      const boardHeight=Number(this.viewTransform?.height)||Number(this.replayBoard?.clientHeight)||sourceCanvas.height;
      const centerX=projected&&Number.isFinite(projected.x)?projected.x*sourceCanvas.width/boardWidth:sourceCanvas.width/2;
      const centerY=projected&&Number.isFinite(projected.y)?projected.y*sourceCanvas.height/boardHeight:sourceCanvas.height/2;
      const cropX=Math.max(0,Math.min(sourceCanvas.width-cropWidth,centerX-cropWidth/2));
      const cropY=Math.max(0,Math.min(sourceCanvas.height-cropHeight,centerY-cropHeight/2));
      context.drawImage(sourceCanvas,cropX,cropY,cropWidth,cropHeight,0,0,width,height);
    }
    if(showSiteLink){
      const margin=portrait?34:22,fontSize=portrait?20:13;
      const placement=['top-left','top-right','bottom-left','bottom-right'].includes(sitePosition)?sitePosition:'bottom-right';
      const left=placement.endsWith('left'),top=placement.startsWith('top');
      const x=left?drawX+margin:drawX+drawWidth-margin;
      const y=top?drawY+margin:drawY+drawHeight-margin;
      context.save();context.textAlign=left?'left':'right';context.textBaseline=top?'top':'bottom';
      context.font='600 '+fontSize+'px Arial';context.fillStyle='rgba(255,255,255,.84)';
      context.fillText('haxballboard.netlify.app',x,y);context.restore();
    }
    context.restore();
  }
  async loadMp4Encoder() {
    const sources=['https://esm.sh/mediabunny@1.66.8?bundle&target=es2022','https://esm.run/mediabunny@1.66.8'];
    let lastError=null;
    for(const url of sources){
      let timeout;
      try{
        return await Promise.race([
          import(/* @vite-ignore */ url),
          new Promise((_,reject)=>{timeout=window.setTimeout(()=>reject(new Error('tempo limite ao carregar o codificador')),4500);})
        ]);
      }catch(error){lastError=error;}
      finally{if(timeout)clearTimeout(timeout);}
    }
    throw new Error('Não consegui carregar o codificador MP4 dentro do limite de 4,5 s por origem. '+(lastError?.message||''));
  }
  openReplayDownloadDialog() {
    const dialog=document.getElementById('replayDownloadHelpDialog');
    const source=this.followSelect||document.getElementById('replayFollowTarget');
    const target=document.getElementById('replayExportFollowTarget');
    if(source&&target){
      const desired=target.value||this.followTargetId||source.value||'';
      target.replaceChildren();
      Array.from(source.options||[]).forEach(option=>{
        const copy=document.createElement('option');copy.value=option.value;
        copy.textContent=option.value===''?'Livre · campo inteiro':option.value==='ball'?'Seguir bola':option.textContent;
        target.appendChild(copy);
      });
      if(!Array.from(target.options).some(option=>option.value==='')){
        const option=document.createElement('option');option.value='';option.textContent='Livre · campo inteiro';target.insertBefore(option,target.firstChild);
      }
      target.value=Array.from(target.options).some(option=>option.value===desired)?desired:'';
    }
    const format=document.getElementById('replayExportFormat');
    document.querySelectorAll('input[name="replayExportFormatChoice"]').forEach(input=>{input.checked=input.value===(format?.value||'landscape');});
    if(dialog&&!dialog.open){
      if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
    }
    this.renderReplayExportPreview();
    return dialog;
  }
  renderReplayExportPreview() {
    const preview=document.getElementById('replayExportPreview');
    if(!preview||!this.analysis||!this.frames?.length||!this.replayBoard)return;
    const orientation=document.querySelector('input[name="replayExportFormatChoice"]:checked')?.value||'landscape';
    const camera=document.getElementById('replayExportFollowTarget');
    const format=orientation==='portrait'?'portrait':'landscape';
    const sitePosition=document.getElementById('replayExportSitePosition')?.value||'bottom-right';
    const showSiteLink=Boolean(document.getElementById('replayExportShowSiteLink')?.checked);
    const includeDrawings=Boolean(document.getElementById('replayExportIncludeDrawings')?.checked);
    const exportZoom=(Number(document.getElementById('replayExportZoom')?.value)||110)/100;
    const originalFollow=this.followTargetId??'',originalSelect=this.followSelect?.value||'';
    const frameIndex=this.frameCursor;
    try{
      this.followTargetId=String(camera?.value||'');
      if(this.followSelect)this.followSelect.value=this.followTargetId;
      this.applyFrame(frameIndex);
      const rect=this.replayBoard.getBoundingClientRect(),scale=Math.min(1.25,900/Math.max(1,rect.width));
      const source=document.createElement('canvas');
      source.width=Math.max(2,Math.round(rect.width*scale));source.height=Math.max(2,Math.round(rect.height*scale));
      this.renderReplayCanvas(source,includeDrawings);
      preview.width=format==='portrait'?1080:1280;preview.height=format==='portrait'?1920:720;
      preview.style.display='block';preview.style.position='relative';preview.style.left='auto';preview.style.top='auto';preview.style.float='none';preview.style.transform='none';
      preview.style.justifySelf='center';preview.style.alignSelf='center';preview.style.margin='0 auto';
      preview.style.width=format==='portrait'?'240px':'100%';
      preview.style.maxWidth=format==='portrait'?'min(240px,100%)':'480px';
      preview.style.height=format==='portrait'?'427px':'auto';
      preview.style.aspectRatio=format==='portrait'?'9 / 16':'16 / 9';
      this.renderReplayExportFrame(preview,source,format,showSiteLink,sitePosition,exportZoom);
    }catch(error){
      const ctx=preview.getContext('2d');if(ctx){ctx.clearRect(0,0,preview.width,preview.height);ctx.fillStyle='#ddd';ctx.font='16px Arial';ctx.fillText('Prévia indisponível: '+(error?.message||'erro'),20,32);}
    }finally{
      this.followTargetId=originalFollow;
      if(this.followSelect)this.followSelect.value=originalSelect;
      this.applyFrame(frameIndex);
    }
  }
  async exportReplayHighlight(goalTick,triggerButton=null) {
    if(!this.analysis||!this.frames.length){this.setStatus('Abra um replay HBR2 antes de baixar o highlight.',true);return;}
    const total=(Number(this.frames[this.frames.length-1]?.tick)||0)/60,start=Math.max(0,(Number(goalTick)||0)/60-10);
    const startInput=document.getElementById('replayClipStart'),endInput=document.getElementById('replayClipEnd');
    if(startInput)startInput.value=formatClipTime(start);
    if(endInput)endInput.value=formatClipTime(Math.min(total,start+30));
    const status=document.getElementById('replayExportClipStatus');
    if(status)status.textContent='Trecho do gol selecionado. Escolha o formato e a câmera antes de baixar.';
    this.openReplayDownloadDialog();
  }
  async downloadLatestHighlight(triggerButton=null) {
    if(!this.analysis||!this.events.length){this.setStatus('Abra um replay HBR2 para baixar um highlight.',true);return;}
    const goals=this.events.filter(event=>event.type==='goal'),shots=this.events.filter(event=>event.type==='shot_on_goal');
    const event=goals[goals.length-1]||shots[shots.length-1]||this.events[this.events.length-1];
    if(event)return this.exportReplayHighlight(event.tick,triggerButton);
    this.setStatus('Nenhum lance exportável foi encontrado.',true);
  }
  async exportReplayClip(options={}) {
    if(this._exportingClip)return;
    if(!this.analysis||!this.frames.length){this.setStatus('Abra um replay HBR2 antes de exportar um lance.',true);return;}
    const startInput=document.getElementById('replayClipStart'),endInput=document.getElementById('replayClipEnd');
    const formatSelect=document.getElementById('replayExportFormat');
    const orientation=options.orientation==='portrait'||options.orientation==='landscape'?options.orientation:(formatSelect?.value||'landscape');
    if(formatSelect)formatSelect.value=orientation;
    const cameraSelect=document.getElementById('replayExportFollowTarget');
    const exportFollowTarget=String(options.followTarget!==undefined?options.followTarget:(cameraSelect?cameraSelect.value:'ball'));
    const showSiteLink=options.showSiteLink!==undefined?Boolean(options.showSiteLink):Boolean(document.getElementById('replayExportShowSiteLink')?.checked);
    const includeDrawings=options.includeDrawings!==undefined?Boolean(options.includeDrawings):Boolean(document.getElementById('replayExportIncludeDrawings')?.checked);
    const sitePosition=options.sitePosition||document.getElementById('replayExportSitePosition')?.value||'bottom-right';
    const exportZoom=Math.max(1,Math.min(1.6,Number(options.zoom)||((Number(document.getElementById('replayExportZoom')?.value)||110)/100)));
    this.replayExportZoom=exportZoom;
    const originalFollowTarget=this.followTargetId??this.followSelect?.value??'',originalFollowSelect=this.followSelect?.value||'';
    const button=options.triggerButton||document.getElementById('replayExportClipBtn'),status=document.getElementById('replayExportClipStatus');
    const start=Number.isFinite(options.startSeconds)?options.startSeconds:parseClipTime(startInput?.value);
    const end=Number.isFinite(options.endSeconds)?options.endSeconds:parseClipTime(endInput?.value);
    if(start==null||end==null){this.setStatus('Use minuto:segundo nos dois campos. Exemplo: 0:23 até 0:55.',true);if(status)status.textContent='Formato inválido. Digite minuto:segundo, por exemplo 0:23.';return;}
    const total=(Number(this.frames[this.frames.length-1]?.tick)||0)/60;
    if(start<0||end>total+.05||end<=start){this.setStatus('Confira início e fim: o fim precisa ser depois do início e dentro do replay.',true);return;}
    const duration=end-start;
    if(duration>30.001){this.setStatus('O highlight pode ter no máximo 30 segundos.',true);if(status)status.textContent='Reduza o trecho para até 30 segundos.';return;}
    if(duration<1){this.setStatus('Escolha um trecho com pelo menos 1 segundo.',true);return;}
    if(startInput)startInput.value=formatClipTime(start);
    if(endInput)endInput.value=formatClipTime(end);
    const suffix=orientation==='portrait'?'vertical':'horizontal';
    const fileName='JOJO-Haxball-highlight-'+formatClipTime(start).replace(':','-')+'-'+suffix+'.mp4';
    const originalFrame=this.frameCursor,originalPlayCursor=this.playCursor,wasPlaying=this.isPlaying,originalPlaybackOwner=this._remotePlaybackOwner;
    const startedAt=performance.now(),buttonLabel=button?.textContent||'⬇ Baixar MP4';
    let output=null;
    this._exportingClip=true;this.deferredRoomPlaybackState=null;
    if(button){button.disabled=true;button.textContent='⏳ Gerando…';button.setAttribute('aria-busy','true');}
    try{
      this.pause(true);
      this.followTargetId=exportFollowTarget;
      if(this.followSelect)this.followSelect.value=exportFollowTarget;
      if(status)status.textContent='Carregando o codificador MP4…';
      this.setStatus('Preparando o vídeo do lance…');
      const media=await this.loadMp4Encoder();
      if(typeof VideoEncoder==='undefined')throw new Error('Este navegador não oferece codificação de vídeo WebCodecs para MP4.');
      const rect=this.replayBoard.getBoundingClientRect(),factor=Math.min(2,1600/Math.max(1,rect.width));
      const sourceWidth=Math.max(2,Math.floor(rect.width*factor/2)*2);
      const sourceHeight=Math.max(2,Math.floor(rect.height*factor/2)*2);
      const frameCanvas=document.createElement('canvas');frameCanvas.width=sourceWidth;frameCanvas.height=sourceHeight;
      const canvas=document.createElement('canvas');
      canvas.width=orientation==='portrait'?1080:1280;
      canvas.height=orientation==='portrait'?1920:720;
      const {Output,Mp4OutputFormat,BufferTarget,CanvasSource,Quality}=media;
      output=new Output({format:new Mp4OutputFormat(),target:new BufferTarget()});
      const source=new CanvasSource(canvas,{codec:'avc',quality:new Quality('high')});
      output.addVideoTrack(source,{frameRate:30});
      output.setMetadataTags({title:'JOJO Haxball · highlight',comment:'Clipe HBR2 '+(orientation==='portrait'?'vertical 9:16':'horizontal 16:9')+'; sem áudio original.'});
      await output.start();
      const fps=30,frameCount=Math.max(1,Math.ceil(duration*fps)),startTick=start*60;
      for(let i=0;i<frameCount;i++){
        const index=this.findFrameByTick(startTick+(i/fps)*60);
        this.setFrame(index,true);
        this.renderReplayCanvas(frameCanvas,includeDrawings);
        this.renderReplayExportFrame(canvas,frameCanvas,orientation,showSiteLink,sitePosition);
        await source.add(i/fps,1/fps);
        if(i%15===0||i===frameCount-1){
          const msg='Gerando MP4… '+Math.round((i+1)/frameCount*100)+'%';
          if(status)status.textContent=msg;
          this.setStatus(msg);
        }
      }
      await output.finalize();
      const buffer=output.target.buffer;
      if(!buffer)throw new Error('O codificador não retornou o arquivo MP4.');
      const blob=new Blob([buffer],{type:'video/mp4'});
      const url=URL.createObjectURL(blob);
      const link=document.createElement('a');
      link.href=url;link.download=fileName;link.type='video/mp4';
      link.style.position='fixed';link.style.left='-10000px';link.setAttribute('aria-hidden','true');
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),120000);
      const msg='Download iniciado · '+duration.toFixed(1)+'s · '+(orientation==='portrait'?'vertical 9:16':'horizontal 16:9')+' · confira Downloads (Ctrl + J).';
      if(status)status.textContent=msg;
      this.setStatus(msg);
    }catch(error){
      if(output&&output.state!=='finalized'&&output.state!=='canceled')try{await output.cancel();}catch(_){}
      const msg='Não foi possível gerar o MP4: '+(error?.message||'erro no codificador.');
      if(status)status.textContent=msg;
      this.setStatus(msg,true);
    }finally{
      const deferred=this.deferredRoomPlaybackState;this.deferredRoomPlaybackState=null;this._exportingClip=false;
      if(!deferred){
        this.followTargetId=originalFollowTarget;
        if(this.followSelect)this.followSelect.value=originalFollowSelect;
      }
      if(deferred)this.applyRemoteReplayState(deferred);
      else if(wasPlaying){
        const elapsed=Math.max(0,performance.now()-startedAt)/1000;
        const resumed=Math.min(this.frames.length-1,originalPlayCursor+elapsed*(60/this.positionsEvery)*this.speed);
        this.playCursor=resumed;this.setFrame(Math.floor(resumed),true);
        if(resumed<this.frames.length-1)this.play(Boolean(roomSession&&originalPlaybackOwner!==roomSession.uid));
      }else{this.playCursor=originalPlayCursor;this.setFrame(originalFrame,true);}
      if(button){button.disabled=false;button.textContent=buttonLabel;button.removeAttribute('aria-busy');}
    }
  }
  captureReplayElapsedMs() {
    const capture=this.replayCapture;if(!capture)return 0;
    const now=capture.paused?capture.pausedAt:Date.now();
    return Math.max(0,now-capture.startedAt-capture.totalPausedMs);
  }
  updateReplayCaptureUi() {
    const gif=document.getElementById('replayCaptureGifBtn'),elapsed=document.getElementById('replayCaptureElapsed'),status=document.getElementById('replayCaptureStatus');
    const start=document.getElementById('replayCaptureStartBtn'),pause=document.getElementById('replayCapturePauseBtn');
    if(start)start.hidden=true;if(pause)pause.hidden=true;
    if(gif){gif.textContent='🎞 Gerar GIF';gif.disabled=!this.analysis;}
    if(elapsed)elapsed.textContent=this.annotationController?.plannedPlay?.stages?.length
      ?this.formatTime((this.annotationController.plannedPlay.totalDurationMs||0)/1000):'00:00';
    if(status)status.textContent=this.replayCaptureGifResult
      ?this.replayCaptureGifResult
      :this.annotationController?.plannedPlay?.stages?.length
        ?'GIF pronto: '+this.annotationController.plannedPlay.stages.length+' etapa(s), gerado sem gravação em tempo real.'
        :'Crie pelo menos uma ação (Mover, Passe ou Chute) antes de gerar o GIF.';
  }
  startReplayCapture() {
    // Kept as a compatibility shim: planned-play GIFs are rendered from the stage model.
    this.updateReplayCaptureUi();
    this.setStatus('A captura em tempo real foi substituída pelo GIF gerado diretamente das etapas.');
  }
  captureReplayCaptureStep() {
    // No frame recording or wall-clock sampling: downloadReplayCaptureGif uses applyAt().
  }
  toggleReplayCapturePause() {
    this.updateReplayCaptureUi();
    this.setStatus('A jogada ensaiada é reproduzida por etapas; não existe gravação ao vivo para pausar.');
  }
  stopReplayCapture() {
    if(this.replayCaptureTimer)clearInterval(this.replayCaptureTimer);
    this.replayCaptureTimer=null;this.replayCapture=null;this.updateReplayCaptureUi();
  }
  async downloadReplayCaptureGif() {
    const controller=this.annotationController;
    if(controller&&!controller.plannedPlay&&this.analysis)controller.playPlannedPlay();
    const plan=controller?.plannedPlay;
    if(!plan?.stages?.length){this.setStatus('Monte as etapas e clique em Reproduzir antes de gerar o GIF.',true);return;}
    if(!this.analysis||!this.currentFile){this.setStatus('Importe um replay HBR2 antes de gerar o GIF.',true);return;}
    const button=document.getElementById('replayCaptureGifBtn'),status=document.getElementById('replayCaptureStatus');
    const label=button?.textContent||'🎞 Gerar GIF';if(button){button.disabled=true;button.textContent='Gerando GIF…';button.setAttribute('aria-busy','true');}
    const stateHandle=plan.handle;if(stateHandle)cancelAnimationFrame(stateHandle);plan.handle=null;
    const original={
      frameIndex:this.frameCursor,playCursor:this.playCursor,wasPlaying:this.isPlaying,
      annotations:cloneReplayAnnotations(this.annotationObjects),
      remote:JSON.parse(JSON.stringify(this.remoteAnnotationsByUid||{})),
      selectedId:controller.selectedId,playbackKeys:[...(this.playbackAnnotationKeys||[])],
      passLines:this.replayPassLines,shotLane:this.replayShotLane,elapsed:Number(plan.elapsed)||0
    };
    let generatedBlob=null,galleryItem=null,galleryError=null,frameCount=0,durationMs=0;
    this._exportingCaptureGif=true;this.pause(true);
    try{
      const boardRect=this.replayBoard.getBoundingClientRect();
      if(!boardRect.width||!boardRect.height)throw new Error('O campo do Replay não está visível para gerar o GIF.');
      if(!this.stadiumCanvas)await this.ensureReplayFallbackFieldImage();
      const scale=Math.min(1280/boardRect.width,960/boardRect.height),outputWidth=1280;
      const outputHeight=Math.max(1,Math.min(960,Math.round(boardRect.height*scale)));
      const schedule=[],fps=15,append=(elapsed,count)=>{for(let i=0;i<count;i++)schedule.push({elapsed});};
      append(0,6);
      const speed=1.6;
      let stageOffset=0;
      for(const stage of plan.stages){
        const frames=Math.max(1,Math.round(stage.duration/speed/1000*fps));
        for(let i=0;i<frames;i++)schedule.push({elapsed:stageOffset+(i/frames)*stage.duration});
        stageOffset+=stage.duration;
      }
      append(plan.totalDurationMs,12);
      const canvases=[],frameDelaysMs=[];
      for(let index=0;index<schedule.length;index++){
        const info=controller.renderPlannedPlayAt(schedule[index].elapsed);
        const stage=plan.stages[Math.max(0,Math.min(plan.stages.length-1,Number(info?.stageIndex)||0))];
        this.annotationObjects=[];
        this.remoteAnnotationsByUid={};this.playbackAnnotationKeys=[];
        this.replayPassLines=false;this.replayShotLane=false;
        controller.render();
        const canvas=document.createElement('canvas');canvas.width=outputWidth;canvas.height=outputHeight;
        this.renderReplayCanvas(canvas,true);canvases.push(canvas);
        // GIF stores delays in centiseconds. 70/70/60ms averages to 66.67ms (15fps).
        frameDelaysMs.push([70,70,60][index%3]);
        if(status)status.textContent='Gerando quadros das etapas… '+Math.round((index+1)/schedule.length*100)+'%';
      }
      frameCount=canvases.length;durationMs=frameDelaysMs.reduce((sum,value)=>sum+value,0);
      generatedBlob=encodeGifFrames(canvases,{frameDelaysMs});
      const timecode=this.formatTime((Number(this.frames[original.frameIndex]?.tick)||0)/60);
      const filename='jojo-haxball-jogada-'+timecode.replace(':','-')+'.gif';
      galleryItem={id:globalThis.crypto?.randomUUID?.()||('gif-'+Date.now()),kind:'gif',name:'Jogada ensaiada '+timecode,
        filename,createdAt:Date.now(),gif:generatedBlob,width:outputWidth,height:outputHeight,
        stepCount:frameCount,durationMs,frameRate:15,stageCount:plan.stages.length,
        sourceReplayName:this.currentFile?.name||'Replay HBR2',annotations:[]};
      try{await saveReplayGalleryItem(galleryItem,this.galleryLimit);this.galleryFilter='gifs';await this.renderGallery();}
      catch(error){galleryError=error;}
      const url=URL.createObjectURL(generatedBlob),link=document.createElement('a');link.href=url;link.download=filename;
      link.style.position='fixed';link.style.left='-10000px';document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),120000);
      const details=frameCount+' quadros · '+(durationMs/1000).toFixed(2)+' s · 15 fps · '+outputWidth+' px';
      this.replayCaptureGifResult=details;
      this.setStatus(galleryError?'GIF gerado e baixado ('+details+'), mas não coube na Galeria: '+galleryError.message:'GIF gerado das '+plan.stages.length+' etapas: '+details+'.');
      if(status)status.textContent=details;
    }catch(error){
      this.setStatus('Não foi possível gerar o GIF: '+(error?.message||'erro inesperado.'),true);
      if(status)status.textContent='Falha ao gerar o GIF: '+(error?.message||'erro');
    }finally{
      this.annotationObjects=original.annotations;this.remoteAnnotationsByUid=original.remote;
      this.playbackAnnotationKeys=original.playbackKeys;controller.selectedId=original.selectedId;
      this.frameCursor=original.frameIndex;this.playCursor=original.playCursor;this.applyFrame(original.frameIndex);
      this.replayPassLines=original.passLines;this.replayShotLane=original.shotLane;
      if(plan?.applyAt){plan.applyAt(plan.completed?plan.totalDurationMs:original.elapsed);this.placeReplayPlayers();}
      controller.render();controller.renderList();this._exportingCaptureGif=false;
      if(original.wasPlaying)this.play(true);
      if(button){button.textContent='🎞 Gerar GIF';button.disabled=!this.analysis;button.removeAttribute('aria-busy');}
      this.updateReplayCaptureUi();
      if(frameCount){
        this.setStatus('GIF pronto: '+frameCount+' quadros, '+(durationMs/1000).toFixed(2)+' s, 15 fps e 1280 px de largura.');
        if(status)status.textContent=frameCount+' quadros · '+(durationMs/1000).toFixed(2)+' s · 15 fps · 1280 px';
      }
    }
    if(generatedBlob)await this.openReplayGif(generatedBlob,galleryItem||{kind:'gif',name:'Jogada ensaiada',filename:'jogada.gif'});
  }
  async captureReplayImage() {
    const rect=this.replayBoard.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(rect.width*dpr));canvas.height=Math.max(1,Math.round(rect.height*dpr));
    this.renderReplayCanvas(canvas);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Não foi possível gerar a imagem do frame.')),'image/png'));
  }
  async saveGalleryCapture() {
    if(!this.analysis||!this.currentFile){this.setStatus('Abra um replay antes de salvar um frame.',true);return;}
    try{
      const defaultName='Frame '+this.formatTime((Number(this.frames[this.frameCursor]?.tick)||0)/60);
      const name=(window.prompt('Nome desta captura:',defaultName)||'').trim();if(!name)return;
      const image=await this.captureReplayImage(),fileBuffer=await this.currentFile.arrayBuffer(),meta=this.annotationController.frameMeta();
      const item={id:globalThis.crypto?.randomUUID?.()||('gallery-'+Date.now()),name:name.slice(0,80),createdAt:Date.now(),image,
        replayFile:new Blob([fileBuffer],{type:'application/octet-stream'}),filename:this.currentFile.name,fileHash:this.currentReplayHash,
        frameIndex:this.frameCursor,matchIndex:meta.matchIndex,tick:meta.tick,timecode:this.formatTime(meta.tick/60),
        zoom:this.zoom,connectedMatches:this.connectedMatches,annotations:cloneReplayAnnotations(this.annotationController.allObjects()),
        useDefaultUniform:this.useDefaultUniform};
      await saveReplayGalleryItem(item,this.galleryLimit);
      this.updateReplayCaptureUi();
      this.setStatus('Frame inicial salvo na Galeria · '+item.timecode+'. Agora você pode iniciar a Captura de jogada.');await this.renderGallery();
    }catch(error){this.setStatus('Não foi possível salvar na Galeria: '+error.message,true);}
  }
  setGalleryExpanded(expanded) {
    this.galleryExpanded=Boolean(expanded);
    const items=document.getElementById('replayGalleryItems'),nav=document.getElementById('replayGalleryInlineNavigation'),button=document.getElementById('replayGalleryExpandBtn');
    if(items)items.hidden=!this.galleryExpanded;if(nav)nav.hidden=!this.galleryExpanded;
    if(button){button.textContent=this.galleryExpanded?'▁ Minimizar galeria':'⛶ Maximizar galeria';button.setAttribute('aria-expanded',String(this.galleryExpanded));}
    if(this.galleryExpanded)this.renderGallery();
  }
  setGalleryFilter(filter='frames') {
    this.galleryFilter=filter==='gifs'?'gifs':'frames';
    const active=this.galleryFilter;
    ['replayGalleryFramesTab','replayGalleryGifsTab','replayGalleryDialogFramesTab','replayGalleryDialogGifsTab'].forEach(id=>{
      const button=document.getElementById(id);if(!button)return;
      const isActive=button.id.toLowerCase().includes('gifs')?active==='gifs':active==='frames';
      button.classList.toggle('active',isActive);button.setAttribute('aria-pressed',String(isActive));
    });
    return this.renderGallery();
  }
  async renderGallery() {
    const inline=document.getElementById('replayGalleryItems'),popup=document.getElementById('replayGalleryDialogItems');
    if(!inline&&!popup)return;
    try{
      this.galleryItems=await listReplayGallery(100);
      const frames=this.galleryItems.filter(item=>item.kind!=='gif');
      const gifs=this.galleryItems.filter(item=>item.kind==='gif');
      this.visibleGalleryItems=this.galleryFilter==='gifs'?gifs:frames;
      (this._galleryObjectUrls||[]).forEach(url=>URL.revokeObjectURL(url));this._galleryObjectUrls=[];
      const renderCards=host=>{
        if(!host)return;host.replaceChildren();
        const items=this.visibleGalleryItems;
        if(!items.length){
          const note=document.createElement('p');note.className='replay-footnote';
          note.textContent=this.galleryFilter==='gifs'
            ?'Nenhum GIF salvo ainda. Grave uma jogada ou envie um arquivo GIF para começar.'
            :'Nenhum frame salvo ainda. Pause no lance e clique em “Salvar frame / foto”.';
          host.appendChild(note);return;
        }
        items.forEach((item,index)=>{
          const isGif=item.kind==='gif',card=document.createElement('article');card.className='replay-gallery-card'+(isGif?' replay-gallery-gif-card':'');
          const media=isGif?item.gif:item.image;
          if(media){
            const image=document.createElement('img');image.alt=item.name||(isGif?'GIF da jogada':'Frame salvo');
            image.loading='lazy';const imageUrl=URL.createObjectURL(media);this._galleryObjectUrls.push(imageUrl);image.src=imageUrl;
            image.addEventListener('click',()=>{
              if(isGif)this.openReplayGif(item.gif,item);
              else window.open(image.src,'_blank','noopener');
            });
            card.appendChild(image);
          }
          const title=document.createElement('strong');title.textContent=item.name||(isGif?'GIF da jogada':'Frame');
          const meta=document.createElement('span');
          meta.textContent=isGif
            ?((item.stepCount?item.stepCount+' etapas · ':'')+(item.filename||'GIF enviado'))
            :((item.timecode||'00:00')+' · '+(item.filename||'Replay'));
          const restore=document.createElement('button');restore.type='button';
          restore.textContent=isGif?'▶ Reproduzir GIF':'Restaurar análise';
          restore.addEventListener('click',async()=>{
            if(isGif)await this.openReplayGif(item.gif,item);
            else await this.restoreGalleryItem(item.id,index);
            document.getElementById('replayGalleryDialog')?.close();
          });
          const remove=document.createElement('button');remove.type='button';remove.textContent='Excluir';
          remove.addEventListener('click',async()=>{await deleteReplayGalleryItem(item.id);await this.renderGallery();});
          card.append(title,meta,restore,remove);host.appendChild(card);
        });
      };
      renderCards(inline);renderCards(popup);
      const count=frames.length+' frames · '+gifs.length+' GIFs · '+this.galleryItems.length+'/'+this.galleryLimit;
      if(inline)inline.hidden=!this.galleryExpanded;
      const nav=document.getElementById('replayGalleryInlineNavigation');if(nav)nav.hidden=!this.galleryExpanded||this.galleryFilter!=='frames';
      const toggle=document.getElementById('replayGalleryExpandBtn');
      if(toggle){toggle.textContent=this.galleryExpanded?'▁ Minimizar galeria':'⛶ Maximizar galeria';toggle.setAttribute('aria-expanded',String(this.galleryExpanded));}
      const label=document.getElementById('replayGalleryCount');if(label)label.textContent=count;
      const dialogCount=document.getElementById('replayGalleryDialogCount');if(dialogCount)dialogCount.textContent=count;
      const dialogNav=document.querySelector('.replay-gallery-dialog-toolbar .replay-gallery-navigation');if(dialogNav)dialogNav.hidden=this.galleryFilter!=='frames';
      ['replayGalleryFramesTab','replayGalleryGifsTab','replayGalleryDialogFramesTab','replayGalleryDialogGifsTab'].forEach(id=>{
        const button=document.getElementById(id);if(!button)return;
        const isActive=button.id.toLowerCase().includes('gifs')?this.galleryFilter==='gifs':this.galleryFilter==='frames';
        button.classList.toggle('active',isActive);button.setAttribute('aria-pressed',String(isActive));
      });
    }catch(error){
      [inline,popup].filter(Boolean).forEach(host=>{host.replaceChildren();const note=document.createElement('p');note.textContent='A Galeria precisa de armazenamento IndexedDB neste navegador: '+error.message;host.appendChild(note);});
    }
  }
  async openReplayGif(blob,item={}) {
    if(!(blob instanceof Blob)||!blob.size){this.setStatus('O arquivo GIF não está disponível.',true);return false;}
    const stage=document.getElementById('replayGifStage'),image=document.getElementById('replayGifImage');
    if(!stage||!image){this.setStatus('O visualizador de GIF não está disponível.',true);return false;}
    const previousGifMode=this.replayGifMode;
    if(previousGifMode)await this.exitReplayGifMode({resumePrevious:false});
    if(this.annotationController?.plannedPlay)this.annotationController.stopPlannedPlay({restore:true,silent:true});
    const board=this.replayBoard,rect=board?.getBoundingClientRect();
    const hadReplay=Boolean(this.analysis&&this.frames?.length);
    const snapshot={
      hadReplay,analysis:this.analysis,frames:this.frames,events:this.events,currentFile:this.currentFile,currentReplayHash:this.currentReplayHash,
      frameCursor:this.frameCursor,playCursor:this.playCursor,wasPlaying:previousGifMode?Boolean(previousGifMode.wasPlaying):Boolean(this.isPlaying),connectedMatches:this.connectedMatches,
      annotationObjects:cloneReplayAnnotations(this.annotationObjects||[]),remoteAnnotationsByUid:this.remoteAnnotationsByUid,
      playbackAnnotationKeys:[...(this.playbackAnnotationKeys||[])],annotationUndoStack:this.annotationUndoStack,
      annotationRedoStack:this.annotationRedoStack,annotationMode:this.annotationMode,annotationEnabled:this.annotationEnabled,
      annotationSelectedId:this.annotationSelectedId,selectedAnnotationId:this.annotationController?.selectedId||null,
      viewTransform:this.viewTransform,scale:this.scale,stadium:this.stadium,stadiumCanvas:this.stadiumCanvas,
      replayPlayers:this.replayPlayers,ballPlayer:this.ballPlayer,zoom:this.zoom,cameraOffsetX:this.cameraOffsetX,cameraOffsetY:this.cameraOffsetY,
      useDefaultUniform:this.useDefaultUniform,boardBackground:board?.style.backgroundColor||'',
      playerVisibility:this.replayPlayersLayer?.style.visibility||'',
      annotationCanvasZ:this.annotationCanvas?.style.zIndex||'',
      controlsHidden:document.getElementById('replayControls')?.hidden??true,
      plannedPlayControlsHidden:{
        play:document.getElementById('replayPlayPlanBtn')?.hidden??true,
        stop:document.getElementById('replayStopPlanBtn')?.hidden??true
      },
      analysisHidden:document.getElementById('replayAnalysis')?.hidden??true,
      panelHidden:document.getElementById('replayStudioAnnotationPanel')?.hidden??true,
      scorebarHidden:document.getElementById('replayScorebar')?.hidden??true,

    };
    this.pause(true);
    const url=URL.createObjectURL(blob);
    this.replayGifMode={...snapshot,url,itemId:item.id||'',itemName:item.name||item.filename||'GIF da jogada',annotations:cloneReplayAnnotations(item.annotations||[]),annotationSaveTimer:null,annotationSavePromise:Promise.resolve()};
    this.annotationObjects=cloneReplayAnnotations(item.annotations||[]);
    this.remoteAnnotationsByUid={};this.playbackAnnotationKeys=[];this.annotationUndoStack=[];this.annotationRedoStack=[];
    this.annotationController&&(this.annotationController.selectedId=null);
    if(!hadReplay){
      const width=Math.max(1,rect?.width||480),height=Math.max(1,rect?.height||270);
      this.analysis={kind:'gif-overlay'};this.frames=[{tick:0,matchIndex:0,players:[],ball:null}];this.events=[];
      this.frameCursor=0;this.playCursor=0;this.currentFile=null;this.currentReplayHash='gif-overlay';
      this.connectedMatches=null;this.replayPlayers=[];this.ballPlayer=null;this.stadium=null;this.stadiumCanvas=null;
      this.scale={halfX:420,halfY:200};this.viewTransform=createReplayViewTransform(width,height,420,200,12);
      this.zoom=1;this.cameraOffsetX=0;this.cameraOffsetY=0;
    }
    image.src=url;stage.hidden=false;
    const stageReturn=document.getElementById('replayGifStageReturnBtn');
    if(stageReturn){stageReturn.textContent=hadReplay?'↩ Voltar para o Replay':'✕ Fechar GIF';stageReturn.hidden=false;}
    ['replayPlayPlanBtn','replayStopPlanBtn'].forEach(id=>{const button=document.getElementById(id);if(button)button.hidden=true;});
    board?.classList.add('replay-gif-view');
    if(this.replayPlayersLayer)this.replayPlayersLayer.style.visibility='hidden';
    if(this.annotationCanvas)this.annotationCanvas.style.zIndex='5';
    const controls=document.getElementById('replayControls');if(controls){controls.hidden=true;controls.classList.add('replay-gif-hidden');}
    const analysis=document.getElementById('replayAnalysis');if(analysis)analysis.hidden=true;
    const scorebar=document.getElementById('replayScorebar');if(scorebar)scorebar.hidden=true;
    const panel=document.getElementById('replayStudioAnnotationPanel');if(panel)panel.hidden=false;
    
    const label=document.getElementById('replayGifPlayingLabel');if(label)label.textContent=(item.name||'GIF da jogada')+' · desenhe por cima ou volte ao Replay';
    this.setAnnotationTool('free');this.setAnnotationEnabled(true);
    this.resizeReplayAnnotations();this.annotationController?.render();this.renderAnnotationList();this.renderAnnotationTimelineMarkers();
    this.setStatus('GIF em reprodução. As anotações ficam sobre o GIF; use “Voltar para o Replay” para retornar ao HBR2 anterior.');
    return true;
  }
  persistReplayGifAnnotations(annotations) {
    const mode=this.replayGifMode;if(!mode?.itemId)return;
    mode.annotations=cloneReplayAnnotations(annotations||[]);
    if(mode.annotationSaveTimer)clearTimeout(mode.annotationSaveTimer);
    const itemId=mode.itemId,snapshot=mode.annotations;
    mode.annotationSaveTimer=setTimeout(()=>{
      if(this.replayGifMode?.itemId!==itemId)return;
      this.replayGifMode.annotationSaveTimer=null;
      this.replayGifMode.annotationSavePromise=this.replayGifMode.annotationSavePromise.catch(()=>{}).then(()=>updateReplayGalleryItem(itemId,{annotations:snapshot}));
      this.replayGifMode.annotationSavePromise.catch(error=>this.setStatus('Não foi possível salvar as anotações do GIF: '+error.message,true));
    },450);
  }
  async exitReplayGifMode({resumePrevious=true}={}) {
    const mode=this.replayGifMode;if(!mode)return;
    const overlayAnnotations=cloneReplayAnnotations(this.annotationObjects||mode.annotations||[]);
    if(mode.annotationSaveTimer)clearTimeout(mode.annotationSaveTimer);
    if(mode.itemId){
      try{
        await mode.annotationSavePromise.catch(()=>{});
        await updateReplayGalleryItem(mode.itemId,{annotations:overlayAnnotations});
      }catch(error){this.setStatus('Não foi possível salvar as anotações do GIF na Galeria: '+error.message,true);}
    }
    this.replayGifMode=null;
    const stage=document.getElementById('replayGifStage'),image=document.getElementById('replayGifImage');
    if(stage)stage.hidden=true;if(image)image.removeAttribute('src');
    const stageReturn=document.getElementById('replayGifStageReturnBtn');if(stageReturn)stageReturn.hidden=true;
    const plannedPlay=document.getElementById('replayPlayPlanBtn'),plannedStop=document.getElementById('replayStopPlanBtn');
    if(plannedPlay)plannedPlay.hidden=Boolean(mode.plannedPlayControlsHidden?.play);
    if(plannedStop)plannedStop.hidden=Boolean(mode.plannedPlayControlsHidden?.stop);
    if(mode.url)URL.revokeObjectURL(mode.url);
    this.replayBoard?.classList.remove('replay-gif-view');
    if(this.replayPlayersLayer)this.replayPlayersLayer.style.visibility=mode.playerVisibility;
    if(this.annotationCanvas)this.annotationCanvas.style.zIndex=mode.annotationCanvasZ;
    this.analysis=mode.analysis;this.frames=mode.frames;this.events=mode.events;this.currentFile=mode.currentFile;this.currentReplayHash=mode.currentReplayHash;
    this.frameCursor=mode.frameCursor;this.playCursor=mode.playCursor;this.connectedMatches=mode.connectedMatches;
    this.annotationObjects=mode.annotationObjects;this.remoteAnnotationsByUid=mode.remoteAnnotationsByUid;
    this.playbackAnnotationKeys=mode.playbackAnnotationKeys;this.annotationUndoStack=mode.annotationUndoStack;this.annotationRedoStack=mode.annotationRedoStack;
    this.annotationMode=mode.annotationMode;this.annotationSelectedId=mode.annotationSelectedId;
    this.viewTransform=mode.viewTransform;this.scale=mode.scale;this.stadium=mode.stadium;this.stadiumCanvas=mode.stadiumCanvas;
    this.replayPlayers=mode.replayPlayers;this.ballPlayer=mode.ballPlayer;this.zoom=mode.zoom;this.cameraOffsetX=mode.cameraOffsetX;this.cameraOffsetY=mode.cameraOffsetY;
    this.useDefaultUniform=mode.useDefaultUniform;
    const controls=document.getElementById('replayControls');if(controls){controls.classList.remove('replay-gif-hidden');controls.hidden=mode.controlsHidden;}
    const analysis=document.getElementById('replayAnalysis');if(analysis)analysis.hidden=mode.analysisHidden;
    const panel=document.getElementById('replayStudioAnnotationPanel');if(panel)panel.hidden=mode.panelHidden;
    const scorebar=document.getElementById('replayScorebar');if(scorebar)scorebar.hidden=mode.scorebarHidden;
    
    if(this.replayBoard)this.replayBoard.style.backgroundColor=mode.boardBackground;
    this.setAnnotationTool(mode.annotationMode||'free');this.setAnnotationEnabled(Boolean(mode.annotationEnabled));
    if(mode.hadReplay){
      this.applyFrame(this.frameCursor);
      this.annotationController&&(this.annotationController.selectedId=mode.selectedAnnotationId);
      this.annotationController?.render();this.renderAnnotationList();this.renderAnnotationTimelineMarkers();
      if(resumePrevious&&mode.wasPlaying)this.play(true);
      this.setStatus('Replay HBR2 restaurado no mesmo frame em que estava antes do GIF.');
    }else{
      this.annotationObjects=[];this.remoteAnnotationsByUid={};this.playbackAnnotationKeys=[];this.annotationController&&(this.annotationController.selectedId=null);
      this.annotationController?.render();this.renderAnnotationList();this.renderAnnotationTimelineMarkers();
      this.setStatus('Visualização do GIF encerrada. Importe um HBR2 para continuar a análise.');
    }
    this.updateReplayCaptureUi();
  }
  async importReplayGif(file) {
    if(!file)return;
    if(file.size>32*1024*1024){this.setStatus('O GIF ultrapassa o limite de 32 MB.',true);return;}
    try{
      const header=new TextDecoder().decode(new Uint8Array(await file.slice(0,6).arrayBuffer()));
      if(header!=='GIF87a'&&header!=='GIF89a')throw new Error('O arquivo enviado não é um GIF válido.');
      const previewUrl=URL.createObjectURL(file),preview=new Image();
      try{
        preview.src=previewUrl;await preview.decode();
        if(!preview.naturalWidth||!preview.naturalHeight||preview.naturalWidth>2048||preview.naturalHeight>2048||preview.naturalWidth*preview.naturalHeight>4_194_304)throw new Error('As dimensões do GIF são grandes demais para a análise.');
      }finally{URL.revokeObjectURL(previewUrl);}
      const item={id:globalThis.crypto?.randomUUID?.()||('gif-'+Date.now()),kind:'gif',
        name:file.name.replace(/\.gif$/i,'').slice(0,80)||'GIF enviado',filename:file.name.slice(0,120),
        createdAt:Date.now(),gif:file,width:preview.naturalWidth,height:preview.naturalHeight,annotations:[]};
      let storageError=null;
      try{await saveReplayGalleryItem(item,this.galleryLimit);}
      catch(error){storageError=error;}
      this.galleryFilter='gifs';await this.renderGallery();
      await this.openReplayGif(file,item);
      this.setStatus(storageError
        ?'GIF aberto para reprodução, mas não foi salvo na Galeria: '+storageError.message
        :'GIF enviado, salvo na Galeria de GIFs e aberto no Replay.',Boolean(storageError));
    }catch(error){this.setStatus('Não foi possível abrir o GIF: '+error.message,true);}
  }
  async restoreGalleryItem(id,index=-1) {
    try{
      if(this.replayGifMode)await this.exitReplayGifMode({resumePrevious:false});
      const item=await getReplayGalleryItem(id);if(!item)throw new Error('Captura não encontrada.');
      if(!this.analysis||this.currentReplayHash!==item.fileHash){
        if(!item.replayFile)throw new Error('O arquivo HBR2 desta captura não está salvo.');
        const file=new File([item.replayFile],item.filename||'gallery-replay.hbr2',{type:'application/octet-stream'});
        const loaded=await this.loadFile(file,{fromGallery:true});if(!loaded)throw new Error('Não foi possível reabrir o replay da captura.');
      }
      this.pause();this.connectedMatches=item.connectedMatches||null;this.annotationObjects=cloneReplayAnnotations(item.annotations||[]);
      this.useDefaultUniform=Boolean(item.useDefaultUniform);this.setReplayZoom(item.zoom||1);
      this.setFrame(Math.max(0,Math.min(this.frames.length-1,Number(item.frameIndex)||0)));
      this.renderStats();this.renderAnnotationList();this.renderAnnotationTimelineMarkers();this.galleryRestoreIndex=index;
      this.setStatus('Análise restaurada · '+(item.name||'Frame')+' · '+item.timecode+'.');
    }catch(error){this.setStatus('Não foi possível restaurar a captura: '+error.message,true);}
  }
  async restoreGalleryStep(direction) {
    if(!this.galleryItems?.length)await this.renderGallery();
    const frames=(this.galleryItems||[]).filter(item=>item.kind!=='gif');
    if(!frames.length)return;
    const next=Math.max(0,Math.min(frames.length-1,(this.galleryRestoreIndex<0?0:this.galleryRestoreIndex)+direction));
    if(frames[next])await this.restoreGalleryItem(frames[next].id,next);
  }
  createRoomChallenge() {
    if(!this.analysis){this.setStatus('Abra um replay HBR2 antes de criar um desafio.',true);return;}
    const session=this.roomSession||roomSession,question=(document.getElementById('replayChallengeQuestion')?.value||'Qual era a melhor decisão neste lance?').trim();
    if(!question){this.setStatus('Escreva a pergunta do desafio.',true);return;}
    const frame=this.frames[this.frameCursor]||{},challenge={id:globalThis.crypto?.randomUUID?.()||('challenge-'+Date.now()),question,frameIndex:this.frameCursor,matchIndex:Number(frame.matchIndex)||0,tick:Number(frame.tick)||0,fileHash:this.currentReplayHash,createdAt:Date.now()};
    if(!session){this.applyRemoteRoomChallenge({...challenge,local:true});this.setStatus('Desafio pessoal criado. Escreva sua resposta abaixo.');return;}
    if(!session.isHost){this.setStatus('Somente o dono da sala pode abrir um desafio para todos.',true);return;}
    session.publishReplayChallenge(challenge).then(()=>this.setStatus('Desafio publicado para a sala.')).catch(error=>this.setStatus('Não foi possível publicar o desafio: '+error.message,true));
  }
  applyRemoteRoomChallenge(challenge) {
    this.currentChallenge=challenge||null;
    const panel=document.getElementById('replayChallengePanel'),question=document.getElementById('replayChallengeQuestionText'),input=document.getElementById('replayChallengeQuestion'),create=document.getElementById('replayChallengeBtn'),submit=document.getElementById('replaySubmitChallengeBtn'),end=document.getElementById('replayEndChallengeBtn'),help=document.getElementById('replayChallengeHelp'),answer=document.getElementById('replayLocalChallengeAnswer'),save=document.getElementById('replayLocalChallengeSaveBtn');
    const openButton=document.getElementById('replayChallengeOpenBtn'),closeButton=document.getElementById('replayChallengeCloseBtn');
    const session=this.roomSession||roomSession,isHost=Boolean(session?.isHost),isLocal=Boolean(challenge?.local);
    if(!challenge){
      if(panel)panel.hidden=true;
      if(openButton){openButton.hidden=Boolean(session&&!isHost);openButton.textContent='🧠 O que você faria?';}
      if(closeButton)closeButton.hidden=true;
      if(help)help.textContent=!session?'Abra um desafio pessoal aqui. Para comparar propostas com outras pessoas, crie ou entre numa sala.':isHost?'Escolha o frame do lance, escreva a pergunta e abra o desafio para a sala.':'Aguardando o dono da sala abrir um desafio.';
      if(input)input.hidden=Boolean(session&&!isHost);
      if(create){create.hidden=Boolean(session&&!isHost);create.textContent=session?'Abrir desafio para a sala':'Criar desafio pessoal';}
      if(question){question.textContent='';question.hidden=true;}
      if(answer)answer.hidden=true;if(save)save.hidden=true;if(submit)submit.hidden=true;if(end)end.hidden=true;
      return;
    }
    if(panel)panel.hidden=false;
    if(openButton)openButton.hidden=true;
    if(closeButton)closeButton.hidden=false;
    const matches=!challenge.fileHash||!this.currentReplayHash||challenge.fileHash===this.currentReplayHash;
    if(help)help.textContent=!matches?'Este desafio pertence a outro arquivo HBR2. Abra o replay compartilhado para comparar as mesmas posições.':isLocal?'Desafio pessoal: pense na decisão e registre sua resposta.':'Desafio compartilhado: faça suas marcações no campo e envie a proposta ao dono da sala.';
    if(question){question.textContent=challenge.question||'';question.hidden=false;}
    if(input)input.hidden=true;if(create)create.hidden=true;
    if(matches&&this.analysis){this.pause();this.setFrame(Math.max(0,Math.min(this.frames.length-1,Number(challenge.frameIndex)||0)));}
    if(answer)answer.hidden=!isLocal;if(save)save.hidden=!isLocal;
    if(submit){
      submit.hidden=!challenge||isHost||isLocal;
      submit.disabled=Boolean(challenge&&!isLocal&&!isHost&&(!session?.canDraw||!matches));
      submit.title=submit.disabled?'É necessário ter permissão de desenho e o mesmo replay para enviar uma proposta.':'Enviar suas marcações deste frame ao dono da sala.';
    }
    if(end){end.hidden=!isLocal&&!isHost;end.textContent=isLocal?'Fechar desafio':'Encerrar desafio';}
  }
  saveLocalChallengeResponse() {
    if(!this.currentChallenge?.local)return;
    const answer=(document.getElementById('replayLocalChallengeAnswer')?.value||'').trim();if(!answer){this.setStatus('Escreva sua resposta antes de registrar.',true);return;}
    const list=document.getElementById('replayChallengeResponses');if(list){list.replaceChildren();const row=document.createElement('div');row.className='replay-challenge-response';row.textContent='Minha resposta: '+answer;list.appendChild(row);}
    this.setStatus('Resposta do desafio pessoal registrada.');
  }
  applyRemoteRoomChallengeResponses(responses) {
    this.challengeResponses=responses&&typeof responses==='object'?responses:{};
    const merged={...(this.remoteAnnotationsByUid||{})};
    Object.keys(merged).filter(key=>key.startsWith('challenge:')).forEach(key=>delete merged[key]);
    Object.values(this.challengeResponses).forEach(response=>{
      if(!response?.uid)return;
      merged['challenge:'+response.uid]=(Array.isArray(response.annotations)?response.annotations:[]).map(item=>({
        ...item,color:response.color||item.color,author:response.name||item.author,ownerUid:response.uid
      }));
    });
    this.remoteAnnotationsByUid=merged;
    this.annotationController?.applyRemote(merged);
    const list=document.getElementById('replayChallengeResponses');if(!list)return;list.replaceChildren();
    Object.values(this.challengeResponses).forEach(response=>{
      const row=document.createElement('div');row.className='replay-challenge-response';
      row.style.setProperty('--cursor-color',response.color||'#b917ff');
      row.textContent=(response.name||'Participante')+' · '+(response.annotations?.length||0)+' marcação(ões)';
      list.appendChild(row);
    });
  }
  submitRoomChallengeResponse() {
    const session=this.roomSession||roomSession;
    if(!session||!this.currentChallenge){this.setStatus('Não há desafio aberto na sala.',true);return;}
    if(!session.canDraw){this.setStatus('O dono da sala precisa liberar sua permissão de desenho antes da resposta.',true);return;}
    const annotations=this.annotationObjects.filter(item=>item.frameIndex===this.currentChallenge.frameIndex&&item.matchIndex===this.currentChallenge.matchIndex);
    if(!annotations.length){this.setStatus('Faça pelo menos uma marcação no campo antes de enviar sua proposta.',true);return;}
    session.publishReplayResponse({challengeId:this.currentChallenge.id,annotations})
      .then(()=>this.setStatus('Sua proposta foi enviada. As marcações dos participantes ficam sobrepostas no mesmo frame para comparação.'))
      .catch(error=>this.setStatus('Não foi possível enviar a resposta: '+error.message,true));
  }
  endRoomChallenge() {
    const session=this.roomSession||roomSession;
    if(this.currentChallenge?.local){this.applyRemoteRoomChallenge(null);const answer=document.getElementById('replayLocalChallengeAnswer');if(answer)answer.value='';const list=document.getElementById('replayChallengeResponses');if(list)list.replaceChildren();this.setStatus('Desafio pessoal encerrado.');return;}
    if(!session?.isHost){this.setStatus('Somente o dono da sala pode encerrar o desafio.',true);return;}
    session.publishReplayChallenge(null).then(()=>this.applyRemoteRoomChallenge(null)).catch(error=>this.setStatus('Não foi possível encerrar o desafio: '+error.message,true));
  }
  bindReplayHelp() {
    const hotkeys=document.getElementById('replayHotkeysDialog'),news=document.getElementById('replayWhatsNewDialog');
    const openHotkeys=()=>{this.syncReplayHotkeyInputs();if(hotkeys&&!hotkeys.open)hotkeys.showModal();};
    ['replayHotkeysHelpBtn','replayHotkeysInlineOpenBtn','replayHotkeysLampBtn'].forEach(id=>document.getElementById(id)?.addEventListener('click',openHotkeys));
    document.getElementById('replayHotkeysSaveBtn')?.addEventListener('click',()=>{
      const next={...REPLAY_HOTKEY_DEFAULTS},seen=new Map();let duplicate='';
      document.querySelectorAll('[data-replay-hotkey]').forEach(input=>{
        const key=input.dataset.replayHotkey,value=String(input.value||'').trim();
        if(!key||!Object.prototype.hasOwnProperty.call(next,key)||!value)return;
        const signature=replayShortcutSignature(value);
        if(signature&&seen.has(signature)){duplicate=value+' ('+seen.get(signature)+' e '+key+')';return;}
        if(signature)seen.set(signature,key);
        next[key]=value.slice(0,20);
      });
      const status=document.getElementById('replayHotkeysSavedStatus');
      if(duplicate){if(status)status.textContent='Atalho duplicado: '+duplicate+'. Escolha teclas diferentes.';return;}
      this.replayHotkeys=next;try{localStorage.setItem(REPLAY_HOTKEY_STORAGE_KEY,JSON.stringify(next));}catch(_){}
      if(status)status.textContent='Atalhos salvos neste navegador.';this.syncReplayHotkeyInputs();
    });
    
    const exportZoom=document.getElementById('replayExportZoom'),exportZoomValue=document.getElementById('replayExportZoomValue'),exportDialog=document.getElementById('replayDownloadHelpDialog');
    const syncExportZoom=()=>{const percent=Number(exportZoom?.value)||110;if(exportZoomValue)exportZoomValue.textContent=percent+'%';if(exportDialog?.open)this.renderReplayExportPreview();};
    exportZoom?.addEventListener('input',syncExportZoom);
    document.getElementById('replayExportZoomInBtn')?.addEventListener('click',()=>{if(exportZoom){exportZoom.value=String(Math.min(160,(Number(exportZoom.value)||110)+5));syncExportZoom();}});
    document.getElementById('replayExportZoomOutBtn')?.addEventListener('click',()=>{if(exportZoom){exportZoom.value=String(Math.max(100,(Number(exportZoom.value)||110)-5));syncExportZoom();}});
    ['replayExportFollowTarget','replayExportSitePosition','replayExportShowSiteLink','replayExportIncludeDrawings'].forEach(id=>document.getElementById(id)?.addEventListener('change',()=>{if(exportDialog?.open)this.renderReplayExportPreview();}));
document.getElementById('replayHotkeysResetBtn')?.addEventListener('click',()=>{this.replayHotkeys={...REPLAY_HOTKEY_DEFAULTS};try{localStorage.removeItem(REPLAY_HOTKEY_STORAGE_KEY);}catch(_){}this.syncReplayHotkeyInputs();const status=document.getElementById('replayHotkeysSavedStatus');if(status)status.textContent='Atalhos padrão restaurados.';});
    document.getElementById('replayWhatsNewOpenBtn')?.addEventListener('click',()=>news?.showModal());
    document.getElementById('replayDownloadHelpBtn')?.addEventListener('click',()=>this.openReplayDownloadDialog());
    document.querySelectorAll('input[name="replayExportFormatChoice"]').forEach(input=>input.addEventListener('change',()=>{
      if(input.checked){const format=document.getElementById('replayExportFormat');if(format)format.value=input.value;}
    }));
    document.getElementById('replayGoToStatsBtn')?.addEventListener('click',()=>{
      if(!this.analysis){this.setStatus('Importe um replay HBR2 antes de abrir as estatísticas.',true);return;}
      const target=document.getElementById('replayPlayersSection')||document.getElementById('replayPlayerStats');
      target?.scrollIntoView({behavior:'smooth',block:'start'});
      target?.classList.add('replay-stats-jump-highlight');
      window.setTimeout(()=>target?.classList.remove('replay-stats-jump-highlight'),1500);
    });
    document.getElementById('replayGoToSheetBtn')?.addEventListener('click',()=>{
      if(!this.analysis){this.setStatus('Importe um replay HBR2 antes de abrir a área da súmula.',true);return;}
      const target=document.getElementById('replayScoreSheetSection');
      target?.scrollIntoView({behavior:'smooth',block:'start'});
      target?.classList.add('replay-stats-jump-highlight');
      window.setTimeout(()=>target?.classList.remove('replay-stats-jump-highlight'),1500);
    });
    document.getElementById('replayChallengeOpenBtn')?.addEventListener('click',event=>{
      const panel=document.getElementById('replayChallengePanel'),closeButton=document.getElementById('replayChallengeCloseBtn');
      if(panel)panel.hidden=false;
      if(closeButton)closeButton.hidden=false;
      event.currentTarget.hidden=true;
      document.getElementById('replayChallengeQuestion')?.focus();
    });
    document.getElementById('replayChallengeCloseBtn')?.addEventListener('click',()=>{
      const panel=document.getElementById('replayChallengePanel'),openButton=document.getElementById('replayChallengeOpenBtn');
      if(panel)panel.hidden=true;
      if(openButton){
        const session=this.roomSession||roomSession;
        openButton.hidden=Boolean(session&&!session.isHost&&!this.currentChallenge);
        openButton.textContent=this.currentChallenge?'🧠 Ver desafio':'🧠 O que você faria?';
      }
    });
    document.getElementById('replayWhatsNewOpenHotkeys')?.addEventListener('click',()=>{news?.close();hotkeys?.showModal();});
    const versionKey='jojo-replay-whats-new-20261224';try{if(localStorage.getItem(versionKey)==='read')news?.remove()}catch(_){}
    if(news){
      const marcaLida1705=()=>{try{localStorage.setItem(versionKey,'read')}catch(_){}};news.addEventListener('close',marcaLida1705);news.querySelectorAll('button').forEach(b=>b.addEventListener('click',marcaLida1705));
      let alreadyRead=false;try{alreadyRead=localStorage.getItem(versionKey)==='read';}catch(_){}
      if(!alreadyRead){
        const joinDialog=document.getElementById('roomJoinModal');
        const showNewsAfterJoin=()=>{
          if(!news.isConnected||news.open)return;
          if(joinDialog?.open){joinDialog.addEventListener('close',showNewsAfterJoin,{once:true});return;}
          news.showModal();
        };
        setTimeout(showNewsAfterJoin,650);
      }
    }
  }
  syncReplayHotkeyInputs(){
    this.replayHotkeys=this.replayHotkeys||readReplayHotkeys();
    document.querySelectorAll('[data-replay-hotkey]').forEach(input=>{const key=input.dataset.replayHotkey;if(key&&this.replayHotkeys[key])input.value=this.replayHotkeys[key];});
  }
  bindScoreSheetTools() {
    const dialog=document.getElementById('replayScoreSheetDialog');
    document.getElementById('replayCreateSheetBtn')?.addEventListener('click',()=>{
      if(!this.analysis){this.setStatus('Importe um replay HBR2 antes de criar a súmula.',true);return;}
      this.prepareScoreSheetDialog();dialog?.showModal();
    });
    document.querySelectorAll('[data-sheet-preset]').forEach(button=>button.addEventListener('click',()=>this.setScoreSheetPreset(button.dataset.sheetPreset)));
    document.querySelectorAll('[data-sheet-section]').forEach(input=>input.addEventListener('change',()=>this.updateScoreSheetPreview()));
    document.querySelectorAll('[data-sheet-emoji]').forEach(button=>button.addEventListener('click',()=>{
      const choices=['👥','⚽','🅰️','🥅','🏆','🪵','🧤','📍','⭐','🔥','🎯','💥','🤝','🛡️','📌'];
      const current=button.textContent.trim(),index=choices.indexOf(current);
      button.textContent=choices[(index+1+choices.length)%choices.length];this.updateScoreSheetPreview();
    }));
    ['replaySheetTitle','replaySheetTeamRed','replaySheetTeamBlue','replaySheetScoreRed','replaySheetScoreBlue','replaySheetPlayerFormat','replaySheetPositions','replaySheetTemplateName'].forEach(id=>{
      document.getElementById(id)?.addEventListener('input',()=>this.updateScoreSheetPreview());
      document.getElementById(id)?.addEventListener('change',()=>this.updateScoreSheetPreview());
    });
    document.getElementById('replaySheetPreviewBtn')?.addEventListener('click',()=>this.updateScoreSheetPreview());
    document.getElementById('replaySheetCopyBtn')?.addEventListener('click',()=>this.copyScoreSheet());
    document.getElementById('replaySheetSaveBtn')?.addEventListener('click',()=>this.saveScoreSheetTemplate());
    this.renderSavedScoreSheetTemplates();
  }
  prepareScoreSheetDialog() {
    const line=this.currentScoreline||{red:0,blue:0};
    const red=document.getElementById('replaySheetScoreRed'),blue=document.getElementById('replaySheetScoreBlue');
    if(red)red.value=String(line.red||0);if(blue)blue.value=String(line.blue||0);
    this.updateScoreSheetPreview();this.renderSavedScoreSheetTemplates();
  }
  setScoreSheetPreset(preset) {
    this.scoreSheetPreset=['quick','complete','funny'].includes(preset)?preset:'quick';
    const presets={
      quick:{lineup:true,goals:true,assists:false,ownGoals:false,mvp:true,bagre:false,cleanSheets:false,positions:false},
      complete:{lineup:true,goals:true,assists:true,ownGoals:true,mvp:true,bagre:true,cleanSheets:true,positions:true},
      funny:{lineup:true,goals:true,assists:true,ownGoals:true,mvp:true,bagre:true,cleanSheets:true,positions:false}
    };
    Object.entries(presets[this.scoreSheetPreset]).forEach(([key,value])=>{
      const input=document.querySelector('[data-sheet-section="'+key+'"]');if(input)input.checked=value;
    });
    document.querySelectorAll('[data-sheet-preset]').forEach(button=>button.classList.toggle('active',button.dataset.sheetPreset===this.scoreSheetPreset));
    this.updateScoreSheetPreview();
  }
  getScoreSheetOptions() {
    const sections={},emojis={};
    document.querySelectorAll('[data-sheet-section]').forEach(input=>sections[input.dataset.sheetSection]=Boolean(input.checked));
    document.querySelectorAll('[data-sheet-emoji]').forEach(button=>emojis[button.dataset.sheetEmoji]=button.textContent.trim());
    return {
      preset:this.scoreSheetPreset||'quick',sections,emojis,
      title:document.getElementById('replaySheetTitle')?.value.trim()||'Súmula da partida',
      red:document.getElementById('replaySheetTeamRed')?.value.trim()||'RED',
      blue:document.getElementById('replaySheetTeamBlue')?.value.trim()||'BLUE',
      scoreRed:Math.max(0,Number(document.getElementById('replaySheetScoreRed')?.value)||0),
      scoreBlue:Math.max(0,Number(document.getElementById('replaySheetScoreBlue')?.value)||0),
      playerFormat:document.getElementById('replaySheetPlayerFormat')?.value||'name',
      positions:document.getElementById('replaySheetPositions')?.value||''
    };
  }
  getScoreSheetText() {
    const options=this.getScoreSheetOptions(),players=this.playerMetrics||[];
    const normalize=name=>this.normalizeRosterName(name),positionMap=new Map();
    options.positions.split(/\r?\n/).forEach(line=>{
      const parts=line.split('|');if(parts.length<2)return;
      const name=normalize(parts.shift()),position=parts.join('|').trim().toUpperCase();
      if(name&&position)positionMap.set(name,position);
    });
    const formatPlayer=player=>{
      const position=positionMap.get(normalize(player.nick))||(player.isGoalkeeper?'GOL':'POS');
      if(options.playerFormat==='name-position')return player.nick+' ['+position+']';
      if(options.playerFormat==='position-name')return position+' '+player.nick;
      return player.nick;
    };
    const roster={red:new Map(),blue:new Map()};
    this.getVisibleMatchIndices().forEach(index=>{
      const match=this.analysis?.matches?.[index]||{};
      ['red','blue'].forEach(side=>{
        const logical=this.mappedTeam(index,side);
        (match[side+'Team']||[]).forEach(name=>{
          const key=normalize(name);if(key&&!roster[logical].has(key)){
            const metric=players.find(player=>normalize(player.nick)===key&&player.team===logical);
            roster[logical].set(key,metric||{nick:String(name),team:logical,isGoalkeeper:false,jojoScore:0,goals:0,assists:0});
          }
        });
      });
    });
    const redPlayers=Array.from(roster.red.values()),bluePlayers=Array.from(roster.blue.values());
    const list=items=>items.length?items.map(formatPlayer).join(', '):'—';
    const section=key=>Boolean(options.sections[key]),emoji=key=>options.emojis[key]||'📌';
    const lines=[];
    if(options.preset==='quick'){
      lines.push('🏆 '+options.title,'────────────────────────────────',
        '🟢 '+options.red+' '+options.scoreRed+' × '+options.scoreBlue+' '+options.blue+' 🔴',
        '────────────────────────────────');
      if(section('lineup'))lines.push('🟢 '+options.red,emoji('lineup')+' '+list(redPlayers),'','🔴 '+options.blue,emoji('lineup')+' '+list(bluePlayers));
    }else if(options.preset==='funny'){
      lines.push('🤪 '+options.title,'','🔥 '+options.red+' '+options.scoreRed+' × '+options.scoreBlue+' '+options.blue+' 🔥','');
      if(section('lineup'))lines.push('🟢 '+options.red,emoji('lineup')+' '+list(redPlayers),'','🔴 '+options.blue,emoji('lineup')+' '+list(bluePlayers),'');
    }else{
      lines.push('📋 '+options.title,'🟢 '+options.red+' '+options.scoreRed+'-'+options.scoreBlue+' '+options.blue+' 🔴','');
      if(section('lineup'))lines.push(emoji('lineup')+' '+options.red+': '+list(redPlayers),emoji('lineup')+' '+options.blue+': '+list(bluePlayers),'');
    }
    const teamEmoji=team=>team==='red'?'🟢':'🔴';
    if(section('goals')){
      const scorers=players.filter(player=>player.goals>0).map(player=>teamEmoji(player.team)+' '+player.nick+' ×'+player.goals);
      lines.push(emoji('goals')+' Gols: '+(scorers.join(' · ')||'—'));
    }
    if(section('assists')){
      const assists=players.filter(player=>player.assists>0).map(player=>teamEmoji(player.team)+' '+player.nick+' ×'+player.assists);
      lines.push(emoji('assists')+' Assistências: '+(assists.join(' · ')||'—'));
    }
    if(section('ownGoals')){
      const ownGoals=[];
      this.getVisibleMatchIndices().forEach(index=>(this.analysis?.matches?.[index]?.goals||[]).forEach(goal=>{
        const scorer=String(goal.scorer||'');if(/\(own goal\)/i.test(scorer))ownGoals.push(scorer.replace(/\s*\(own goal\)/i,''));
      }));
      lines.push(emoji('ownGoals')+' Gols contra: '+(ownGoals.join(', ')||'—'));
    }
    if(section('mvp')){
      const mvp=players[0];lines.push(emoji('mvp')+' MVP: '+(mvp?mvp.nick+' ('+mvp.jojoScore.toFixed(1)+'/10)':'—'));
    }
    if(section('bagre')){
      const bagre=players.length?players[players.length-1]:null;lines.push(emoji('bagre')+' Bagre: '+(bagre?bagre.nick+' ('+bagre.jojoScore.toFixed(1)+'/10)':'—'));
    }
    if(section('cleanSheets')){
      const keepers=players.filter(player=>player.isGoalkeeper&&
        ((player.team==='red'&&options.scoreBlue===0)||(player.team==='blue'&&options.scoreRed===0)));
      lines.push(emoji('cleanSheets')+' Clean sheets: '+(keepers.map(player=>player.nick+' ('+(player.team==='red'?options.red:options.blue)+')').join(', ')||'—'));
    }
    if(section('positions')){
      const assigned=players.filter(player=>positionMap.has(normalize(player.nick)));
      lines.push(emoji('positions')+' Posições: '+(assigned.map(formatPlayer).join(', ')||'Adicione jogadores em “Nome | POS”.'));
    }
    if(options.preset==='funny'){
      const mvp=players[0],bagre=players.length?players[players.length-1]:null;
      lines.push('','🎤 Resenha final: '+(mvp?mvp.nick+' carregou o lobby.':'ninguém dominou hoje.')+
        (bagre?' '+bagre.nick+', hoje o replay não perdoou.':''));
    }
    return lines.join('\n').replace(/\n{3,}/g,'\n\n');
  }
  updateScoreSheetPreview() {
    const preview=document.getElementById('replaySheetPreview');if(preview)preview.textContent=this.getScoreSheetText();
  }
  async copyScoreSheet() {
    const value=this.getScoreSheetText();
    try{await navigator.clipboard.writeText(value);this.setStatus('Súmula copiada.');}
    catch(_){
      const preview=document.getElementById('replaySheetPreview'),range=document.createRange(),selection=window.getSelection();
      if(preview&&selection){range.selectNodeContents(preview);selection.removeAllRanges();selection.addRange(range);document.execCommand('copy');selection.removeAllRanges();this.setStatus('Súmula copiada.');}
      else this.setStatus('Não foi possível copiar automaticamente; selecione a prévia.',true);
    }
  }
  readScoreSheetTemplates() {
    try{const value=JSON.parse(localStorage.getItem('jojo-replay-score-templates')||'[]');return Array.isArray(value)?value.slice(0,3):[];}catch(_){return [];}
  }
  renderSavedScoreSheetTemplates() {
    const wrap=document.getElementById('replaySheetSavedTemplates'),count=document.getElementById('replaySheetTemplateCount');if(!wrap)return;
    const templates=this.readScoreSheetTemplates();if(count)count.textContent=templates.length+'/3';wrap.replaceChildren();
    if(!templates.length){const empty=document.createElement('p');empty.className='replay-footnote';empty.textContent='Nenhum template salvo.';wrap.appendChild(empty);return;}
    templates.forEach((template,index)=>{
      const row=document.createElement('div');row.className='replay-sheet-template-row';
      const load=document.createElement('button');load.type='button';load.className='replay-sheet-template-load';load.textContent=template.name||('Template '+(index+1));
      load.addEventListener('click',()=>this.loadScoreSheetTemplate(index));
      const remove=document.createElement('button');remove.type='button';remove.textContent='✕';remove.title='Excluir template';
      remove.addEventListener('click',()=>{const next=this.readScoreSheetTemplates();next.splice(index,1);localStorage.setItem('jojo-replay-score-templates',JSON.stringify(next));this.renderSavedScoreSheetTemplates();});
      row.append(load,remove);wrap.appendChild(row);
    });
  }
  loadScoreSheetTemplate(index) {
    const template=this.readScoreSheetTemplates()[index];if(!template)return;
    this.scoreSheetPreset=template.preset||'quick';
    Object.entries(template.sections||{}).forEach(([key,value])=>{const input=document.querySelector('[data-sheet-section="'+key+'"]');if(input)input.checked=Boolean(value);});
    Object.entries(template.emojis||{}).forEach(([key,value])=>{const button=document.querySelector('[data-sheet-emoji="'+key+'"]');if(button)button.textContent=value;});
    const fields={replaySheetTitle:template.title,replaySheetTeamRed:template.red,replaySheetTeamBlue:template.blue,
      replaySheetScoreRed:template.scoreRed,replaySheetScoreBlue:template.scoreBlue,replaySheetPlayerFormat:template.playerFormat,
      replaySheetPositions:template.positions,replaySheetTemplateName:template.name};
    Object.entries(fields).forEach(([id,value])=>{const element=document.getElementById(id);if(element&&value!==undefined)element.value=String(value);});
    document.querySelectorAll('[data-sheet-preset]').forEach(button=>button.classList.toggle('active',button.dataset.sheetPreset===this.scoreSheetPreset));
    this.updateScoreSheetPreview();
  }
  saveScoreSheetTemplate() {
    const name=document.getElementById('replaySheetTemplateName')?.value.trim();
    if(!name){this.setStatus('Dê um nome ao template antes de salvar.',true);return;}
    const templates=this.readScoreSheetTemplates(),existing=templates.findIndex(item=>String(item.name||'').toLowerCase()===name.toLowerCase());
    if(existing<0&&templates.length>=3){this.setStatus('Limite de 3 templates salvos. Exclua um para salvar outro.',true);return;}
    const template={...this.getScoreSheetOptions(),name};
    if(existing>=0)templates[existing]=template;else templates.push(template);
    try{localStorage.setItem('jojo-replay-score-templates',JSON.stringify(templates));this.renderSavedScoreSheetTemplates();this.setStatus('Template salvo.');}
    catch(_){this.setStatus('Não foi possível salvar o template neste navegador.',true);}
  }
  closeReplay(options={}) {
    const wasApplyingRemote=this._applyingRemoteReplay;
    this._applyingRemoteReplay=true;
    try{this.pause();}finally{this._applyingRemoteReplay=wasApplyingRemote;}
    if(roomSession&&!options.fromRoom&&!wasApplyingRemote&&!this._loadingSharedReplay){
      this.publishSharedReplayState({playing:false,closed:true});
    }
    if(this.worker)this.worker.terminate();this.worker=null;this.analysis=null;this.frames=[];this.events=[];
    this.currentFile=null;this.pendingRoomReplayState=null;this.sharedReplayKey=null;this.playbackAnnotationKeys=[];this.stopReplayCapture();this.replayLoop={startFrame:null,endFrame:null,matchIndex:0,enabled:false,capturing:false};
    this.restoreBoard();this.clearAnnotations(false);document.getElementById('replayScorebar').hidden=true;const annotationPanel=document.getElementById('replayStudioAnnotationPanel');if(annotationPanel)annotationPanel.hidden=true;document.getElementById('replayControls').hidden=true;document.getElementById('replayTimelineRow').hidden=true;document.getElementById('replayAnalysis').hidden=true;if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);if(roomSession)renderRoomDrawings(latestRoomDrawings,roomSession);
    this.updateReplayLoopUi('Nenhum replay aberto.');this.closeButton.disabled=true;this.finishProgress();this.setStatus('Replay fechado. O quadro tático original foi restaurado.');
  }
  restoreBoard() {
    this.replayPlayersLayer?.replaceChildren();
    if(this.stadiumCanvas){this.stadiumCanvas.remove();this.stadiumCanvas=null;}
    if(this.snapshot){
      this.replayBoard.style.backgroundImage=this.snapshot.backgroundImage||'';
      this.replayBoard.style.backgroundColor=this.snapshot.backgroundColor||'';
      this.replayBoard.style.backgroundSize=this.snapshot.backgroundSize||'';
      this.replayBoard.style.backgroundPosition=this.snapshot.backgroundPosition||'';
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
  toggleDrawMode();
};
document.getElementById("drawOffBtn").onclick = () => {
  erasing = false;
  mode = null;
  draw.style.pointerEvents = "none";
  updateActiveButtons('drawOffBtn');
};
document.getElementById("grabBoardBtn").onclick = () => {
  if(!requireRoomDrawAccess())return;
  shadowsEnabled=false;erasing=false;mode=null;drawing=false;draw.style.pointerEvents="none";updateActiveButtons('grabBoardBtn');
};
document.getElementById("focusBoardBtn").onclick = () => {
  if(!requireRoomDrawAccess())return;
  shadowsEnabled=false;erasing=false;mode='focus';draw.style.pointerEvents="auto";updateActiveButtons('focusBoardBtn');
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
document.getElementById('sizePicker')?.addEventListener('input',event=>{
  const output=document.getElementById('qtStrokeSizeValue');if(output)output.textContent=event.target.value+' px';
});
document.getElementById('eraserSizePicker')?.addEventListener('input',event=>{
  const output=document.getElementById('qtEraserSizeValue');if(output)output.textContent=event.target.value+' px';
});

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
  toggleShadowMode();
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
  let usedFieldFallback = false;
  bgImage.onerror = () => {
    if (usedFieldFallback) return;
    usedFieldFallback = true;
    bgImage.src = '/assets/stadium-futsal-fallback.svg';
  };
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

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
  // Começar no modo Livre, com desenho ativo, como na barra de referência.
  shadowsEnabled=false;erasing=false;mode='free';
  draw.style.pointerEvents='auto';
  populateSelects();
  updateTexts();
  updateActiveButtons('drawOnBtn');
  document.getElementById('freeBtn')?.classList.add('active');

  // Certificar que o canvas está configurado
  if (draw && board) {
    resizeCanvas();
  }

  // Replay Studio: composição real baseada na estrutura do HTML Stitch.
  window.hbr2BoardReplay = new HBR2BoardReplay();
  window.hbr2BoardReplay.init();

  const byId=id=>document.getElementById(id);
  const move=(node,target)=>{if(node&&target)target.appendChild(node);};
  const replayControls=byId('replayControls');
  const toolbarOneMount=byId('replayStudioToolbarOneMount');
  const toolbarTwoScoreMount=byId('replayStudioToolbarTwoScoreMount');
  const toolbarTwoAnalysisMount=byId('replayStudioToolbarTwoAnalysisMount');
  const restMount=byId('replayStudioRestMount');
  const scorebarMount=byId('replayStudioScorebarMount');
  const saveFrameMount=byId('replayStudioSaveFrameMount');
  const stageControlsMount=byId('replayStudioStageControlsMount');
  const plannedActionMount=byId('replayStudioPlannedActionMount');
  const plannedListMount=byId('replayStudioPlannedListMount');
  const plannedPanel=byId('replayPlannedPlayPanel');
  const plannedControlsMount=byId('replayStudioPlannedControls');
  const ballActionsMount=byId('replayStudioBallActionsMount');
  const scoreColorsMount=byId('replayStudioScoreColorsMount');
  const scoreboardRow=byId('replayStudioScoreboardRow');
  const coreToolsMount=byId('replayStudioCoreToolsMount');
  const dockActions=byId('replayStudioDockActionsMount');
  const drawPanel=byId('replayStudioDockDrawPanel');
  const focusPanel=byId('replayStudioDockFocusPanel');
  const capturePanel=byId('replayStudioDockCapturePanel');
  const brushSettingsMount=byId('replayStudioDockBrushSettingsMount');
  const annotationDock=byId('replayAnnotationDock');
  const annotationToolbar=annotationDock?.querySelector('.replay-annotation-toolbar');
  const annotationSettings=annotationToolbar?.querySelector('.replay-tools-settings');
  const toolColors=annotationSettings?.querySelector('.replay-tool-colors');
  const uniformToggle=annotationSettings?.querySelector('.replay-standard-uniform-toggle');
  const brushSizeControls=annotationSettings?[...annotationSettings.querySelectorAll('.replay-size-control')]:[];
  const annotationExtras=annotationDock?.querySelector('.replay-annotation-extras');
  const annotationActions=annotationExtras?.querySelector('.replay-annotation-actions');
  const stageControls=annotationExtras?.querySelector('.replay-stage-controls');
  const editTools=annotationToolbar?.querySelector('.replay-edit-tools');
  const drawingShapes=annotationToolbar?.querySelector('.replay-tools-group[aria-label="Ferramentas de desenho"]');
  const specialTools=annotationToolbar?.querySelector('.replay-special-tools');
  const shotTool=annotationToolbar?.querySelector('[data-replay-tool="shot"]');
  const passToggle=byId('replayPassLinesToggle');
  const shotLaneToggle=byId('replayShotLaneToggle');
  const analysisButtonsMount=byId('replayStudioAnalysisButtonsMount');
  const quickTools=byId('replayStudioQuickTools');
  const ballTool=quickTools?.querySelector('[data-replay-tool="ball"]');
  const passActionTool=byId('replayPassActionTool');
  const kickActionTool=byId('replayKickActionTool');

  // Move the original interactive controls; do not clone or replace their behavior.
  move(byId('replayScorebar'),scorebarMount);
  move(byId('replayDrawToggle'),coreToolsMount);
  move(specialTools,coreToolsMount);
  // The ball, pass and kick tools are mounted together below the Analysis card.
  move(ballTool,ballActionsMount);
  move(passActionTool,ballActionsMount);
  move(kickActionTool,ballActionsMount);
  move(byId('replayClearDrawBtn'),coreToolsMount);
  move(byId('replayHotkeysLampBtn'),coreToolsMount);

  // Keep drawing controls together; IDs, listeners, values and checked state stay intact.
  move(annotationToolbar,drawPanel);
  brushSizeControls.forEach(control=>move(control,brushSettingsMount));
  quickTools?.querySelectorAll('label').forEach(label=>move(label,byId('replayStudioDockQuickColorsMount')));
  quickTools?.remove();

  // The drawing strip ends with Select/Move, Eraser and Undo.
  const selectAnnotationTool=byId('replayAnnotationSelectTool');
  if(selectAnnotationTool&&editTools){
    editTools.insertBefore(selectAnnotationTool,editTools.firstChild);
  }
  // Move the shot trajectory tool into Focus & Analysis, before the 1×1 checkbox.
  const focusShapes=annotationExtras?.querySelector('.replay-focus-shapes');
  const focusShapeButtons=focusShapes?[...focusShapes.querySelectorAll('[data-focus-shape]')]:[];
  const focusShadeLabel=byId('replayFocusShadeToggle')?.closest('label');
  const pauseOnClickLabel=byId('replayPauseOnBoardClickToggle')?.closest('label');
  const objectList=byId('replayAnnotationObjectList');
  const annotationMarkers=byId('replayAnnotationTimelineMarkers');
  const galleryActions=annotationExtras?.querySelector('.replay-gallery-toolbar');
  focusShapeButtons.forEach(button=>move(button,focusPanel));
  move(focusShadeLabel,focusPanel);
  move(pauseOnClickLabel,focusPanel);
  move(passToggle,analysisButtonsMount);
  move(shotTool,analysisButtonsMount);
  move(shotLaneToggle,analysisButtonsMount);
  move(byId('replayDeleteAnnotationBtn'),focusPanel);
  move(byId('replayPlayPlanBtn'),plannedActionMount);
  move(byId('replayStopPlanBtn'),plannedActionMount);
  // Stage controls move beside Save frame / photo below.
  move(annotationActions,focusPanel);
  focusShapes?.remove();

  // Keep the original drawing tools in the tactical panel and the color pickers in the center card.
  move(drawingShapes,drawPanel);
  move(editTools,drawPanel);
  move(byId('replayClearDrawBtn'),coreToolsMount);
  move(toolColors,scoreColorsMount);
  annotationToolbar?.remove();

  // Header action order: mark moment, board, coaching prompt, uniform, shortcuts.
  move(byId('replayMarkMomentBtn'),dockActions);
  move(byId('replayToBoardBtn'),dockActions);
  move(byId('replayChallengeOpenBtn'),dockActions);
  move(uniformToggle,dockActions);
  move(byId('replayHotkeysInlineOpenBtn'),dockActions);
  move(byId('replaySaveFrameBtn'),saveFrameMount);
  move(objectList,plannedListMount);

  
  move(annotationMarkers,focusPanel);
  move(byId('replayChallengePanel'),focusPanel);
  galleryActions?.remove();
  annotationExtras?.remove();
  annotationDock?.remove();
  byId('replayAnnotationMount')?.remove();
  byId('replayStudioAnnotationActionsMount')?.remove();
  const annotationPanel=byId('replayStudioAnnotationPanel');if(annotationPanel)annotationPanel.hidden=false;

  // Capture and GIF now flank the existing score/clock/control card.
  move(byId('replayLoopPanel'),scoreboardRow);
  const rightScoreCard=byId('replayLoopPanel')?.querySelector('.replay-gif-controls');
  // Reuse the original Jogada Ensaiada panel inside the GIF card.
  move(plannedPanel,rightScoreCard);
  move(stageControlsMount,plannedControlsMount);
  move(stageControls,stageControlsMount);
  // The Bola/Passe/Chute controls stay inside their own titled section.
  // Analysis is appended after that section, preserving the existing buttons and IDs.
  move(byId('replayStudioAnalysisBar'),rightScoreCard);
  // Action buttons retain their original listeners; only their visual group changes.

  // Keep the existing panel, three-column capture block and field in one centered Replay column.
  const leftColumn=document.querySelector('.replay-studio-left-column');
  const fieldMount=byId('replayStudioFieldMount');
  move(document.querySelector('#replayStudioPayloadSource .replay-field-panel'),fieldMount);
  if(annotationPanel&&leftColumn&&fieldMount)leftColumn.insertBefore(annotationPanel,fieldMount);
  if(scoreboardRow&&leftColumn&&fieldMount)leftColumn.insertBefore(scoreboardRow,fieldMount);
  move(document.querySelector('#replayStudioPayloadSource .replay-room-sidebar'),byId('replayStudioRoomMount'));
  move(replayControls,byId('replayTimelineMount'));
  move(byId('replayAnalysis'),byId('replayStudioAnalysisMount'));
  const heatmaps=byId('replayStudioHeatmapsMount');
  move(document.querySelector('#replayPlayersSection .replay-heatmap-modebar'),heatmaps);
  move(document.querySelector('#replayAnalysis .replay-player-heatmap-card'),heatmaps);
  move(document.querySelector('#replayAnalysis .replay-team-heatmap-card'),heatmaps);
  move(byId('replayGalleryDialog'),document.body);
  byId('replayStudioPayloadSource')?.remove();
  setupRoomCollaboration();
  setupPixDonation();

  const stickyBlock=document.querySelector('.bloco-replay');
  const updateReplayStickyTop=()=>{
    if(!stickyBlock)return;
    const portrait=window.matchMedia?.('(orientation: portrait)').matches||window.innerHeight>=window.innerWidth;
    const desktopLandscape=!portrait&&window.innerWidth>=1352;
    if(!desktopLandscape){stickyBlock.style.position='static';stickyBlock.style.removeProperty('top');return;}
    stickyBlock.style.position='sticky';
    stickyBlock.style.top=Math.min(0,window.innerHeight-stickyBlock.offsetHeight)+'px';
  };
  const fitReplayStudioViewport=()=>{
    const board=byId('replayBoard');
    if(!board)return;
    // CSS controls full-column width and the original 2.05:1 ratio; remove legacy inline caps.
    board.style.removeProperty('width');
    board.style.removeProperty('height');
    board.style.removeProperty('max-height');
    board.style.removeProperty('max-width');
    board.style.removeProperty('margin');
    const timeline=byId('replayControls');
    if(timeline){
      timeline.style.removeProperty('width');
      timeline.style.removeProperty('max-width');
    }
    const sidebar=byId('replayStudioRoomMount')?.querySelector('.replay-room-sidebar');
    const syncRoomGeometry=()=>{
      if(sidebar){
        const boardRect=board.getBoundingClientRect();
        const sidebarRect=sidebar.getBoundingClientRect();
        const timelineRect=byId('replayTimelineMount')?.getBoundingClientRect();
        sidebar.style.setProperty('--replay-room-chat-top',Math.max(0,Math.round(boardRect.top-sidebarRect.top))+'px');
        sidebar.style.setProperty('--replay-room-chat-height',Math.max(1,Math.round(board.offsetHeight))+'px');
      }
      updateReplayStickyTop();
      window.hbr2BoardReplay?.resizeHandler?.();
    };
    window.syncReplayRoomChatGeometry=()=>requestAnimationFrame(syncRoomGeometry);
    requestAnimationFrame(syncRoomGeometry);
  };
  let replayFitFrame=0;
  const scheduleReplayStudioFit=()=>{
    if(replayFitFrame)return;
    replayFitFrame=requestAnimationFrame(()=>{replayFitFrame=0;fitReplayStudioViewport();});
  };
  window.addEventListener('resize',scheduleReplayStudioFit,{passive:true});
  if(typeof ResizeObserver!=='undefined'){
    const replayFitObserver=new ResizeObserver(scheduleReplayStudioFit);
    const fieldForObserver=byId('replayStudioFieldMount')?.querySelector('.replay-field-panel');
    const boardForObserver=byId('replayBoard');
    if(fieldForObserver)replayFitObserver.observe(fieldForObserver);
    if(boardForObserver)replayFitObserver.observe(boardForObserver);
    if(stickyBlock)replayFitObserver.observe(stickyBlock);
  }
  window.hbr2BoardReplay.syncReplayAnalysisButtons?.();
  updateReplayStickyTop();
  scheduleReplayStudioFit();
  requestAnimationFrame(()=>requestAnimationFrame(scheduleReplayStudioFit));

  // Rastrear visita após carregamento
  setTimeout(() => {
    statsTracker.trackVisit();
  }, 100);
});

// patch1705: rotas ao clicar (jogar/desafio/replays/quadro) + desafio nunca preto
(()=>{const rotaDe=t=>({challenge:'/desafios',replays:'/replays',tactical:'/tactical-board',stream:'/twitch',videos:'/youtube'})[t];
 document.addEventListener('click',e=>{const el=e.target.closest('[data-tab],[data-open-tab],a[href^="#"]');if(!el)return;
  const t=el.dataset?.tab||el.dataset?.openTab||({'#challenge':'challenge','#desafio':'challenge','#desafios':'challenge','#replays':'replays','#replay':'replays','#tactical':'tactical'})[el.getAttribute?.('href')];
  const r=t&&rotaDe(t);if(r&&location.pathname!==r){if(e.isTrusted){location.assign(r);return}window.history.pushState({tab:t},'',r)}},true);
 const vigia=()=>{const app=document.getElementById('challenge-app');const tab=document.getElementById('challenge-tab');
  if(!app||!tab?.classList.contains('active'))return;
  if(app.querySelector('canvas,iframe')||app.textContent.trim().length>400){document.getElementById('desafioFallback1705')?.remove();return}
  if(document.getElementById('desafioFallback1705'))return;
  const d=document.createElement('div');d.id='desafioFallback1705';
  d.innerHTML='<p style="font-size:18px">O desafio não carregou aqui dentro. Abre direto:</p><a href="/desafios" style="display:inline-block;font-size:20px;font-weight:900;padding:16px 22px;border:3px solid #ffe14a;border-radius:14px;background:#7c3aed;color:#fff;text-decoration:none">▶ Jogar o Desafio</a>';
  app.append(d);};
 setTimeout(()=>setInterval(vigia,2500),8000);})();
