import './studio.css';
const $ = s => document.querySelector(s);
const make = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls || ''; if (text) e.textContent = text; return e; };
const KEY = 'jojo-studio-layout';
const WORDS = {
  pt: ['Assistir','Marcar','Jogada','Análise','Exportar','Mais','Personalizar','Modo transmissão','Limpar seleção','Sair','Barra em cima','Barra lateral','Fixar botões'],
  en: ['Watch','Mark','Set play','Analysis','Export','More','Customize','Broadcast mode','Clear selection','Exit','Top bar','Side bar','Pin buttons'],
  es: ['Ver','Marcar','Jugada','Análisis','Exportar','Más','Personalizar','Modo transmisión','Limpiar selección','Salir','Barra arriba','Barra lateral','Fijar botones'],
  tr: ['İzle','İşaretle','Oyun','Analiz','Dışa aktar','Diğer','Özelleştir','Yayın modu','Seçimi temizle','Çık','Üst çubuk','Yan çubuk','Düğme sabitle']
};
const labels = [];
const word = (e, i) => { labels.push([e, i]); return e; };
const translate = () => { const w = WORDS[document.documentElement.lang.slice(0, 2)] || WORDS.pt; const h = HINTS[document.documentElement.lang.slice(0, 2)] || HINTS.pt; labels.forEach(([e, i]) => e.textContent = i < 0 ? h[-i - 1] : w[i]); };
const HINTS = {
  pt: ['Marque o lance que está assistindo','Formas de foco, desafio e envio ao quadro','Monte a jogada em etapas e gere o GIF','Capture e repita trechos do replay','Outras opções do painel','Marque o que fica na tela. Vale só para você'],
  en: ['Mark the moment you are watching','Focus shapes, challenge and send to board','Build the play in steps and make the GIF','Capture and loop parts of the replay','Other panel options','Check what stays on screen. Only for you'],
  es: ['Marca la jugada que estás viendo','Formas de foco, desafío y envío a la pizarra','Arma la jugada por etapas y genera el GIF','Captura y repite tramos del replay','Otras opciones del panel','Marca lo que queda en pantalla. Solo para ti'],
  tr: ['İzlediğin anı işaretle','Odak şekilleri, meydan okuma ve tahtaya gönderme','Oyunu adım adım kur ve GIF oluştur','Tekrarın bölümlerini yakala ve döndür','Diğer panel seçenekleri','Ekranda kalacakları seç. Yalnızca sana özel']
};
const BLOCKS = [['#replaySelectionFilters', 'Bola / Red / Blue'], ['.v2-sizes', 'Traço / Borracha'], ['#replayStudioScoreColorsMount', 'Cor 1 / Cor 2']];
function load() { try { return { side: false, pins: [], hidden: [], ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { side: false, pins: [], hidden: [] }; } }
function mount() {
  const dock = $('#replayStudioControlDock');
  if (!dock || $('.st-bar')) return;
  const state = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const button = (i, fn) => { const b = word(make('button'), i); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const bar = make('div', 'st-bar'), head = make('div', 'st-head'), body = make('div', 'st-body');
  const tools = make('div', 'st-tools'), core = make('div', 'st-core'), panels = make('div', 'st-panels');
  const tabs = [], panes = [];
  let open = -1;
  const show = n => { open = n === open ? -1 : n; panes.forEach((p, i) => { p.hidden = i !== open; tabs[i].setAttribute('aria-pressed', String(i === open)); }); };
  const panel = (label, hint) => { const n = panes.length, p = make('div', 'st-panel'); p.hidden = true; p.append(word(make('small'), -hint - 1)); panes.push(p); tabs.push(button(label, () => show(n))); bar.append(tabs[n]); panels.append(p); return p; };
  const watch = panel(0, 0), analysis = panel(3, 1), play = panel(2, 2), exporting = panel(4, 3), more = panel(5, 4), custom = panel(6, 5);
  const sideButton = button(11, () => side(true)), topButton = button(10, () => side(false));
  bar.append(topButton, sideButton);
  const move = (to, ...sel) => sel.forEach(s => { const e = $(s); if (e) to.append(e); });
  const filters = $('#replaySelectionFilters');
  const clear = () => filters?.querySelectorAll('[aria-pressed="true"]').forEach(b => b.click());
  head.append($('.v2-score') || $('#replayStudioScorebarMount'));
  if (filters) core.append(filters, button(8, clear));
  move(core, '#replayStudioCoreToolsMount', '#replayStudioDockDrawPanel', '#replayStudioBallActionsMount');
  ['#replayHotkeysLampBtn', '#replayHotkeysInlineOpenBtn'].forEach(sel => { const e = $(sel); if (e) { e.classList.add('st-hot'); bar.append(e); } });
  move(watch, '#replayMarkMomentBtn');
  move(analysis, '#replayStudioDockFocusPanel', '#replayChallengeOpenBtn', '#replayToBoardBtn');
  move(play, '#replayPlannedPlayPanel', '.replay-gif-controls');
  move(exporting, '.replay-capture-card');
  [...dock.children].forEach(c => more.append(c));
  tools.append(core);
  body.append(tools);
  const stage = $('#replayBoardMount') || $('#replayBoard');
  stage.before(body);
  const lines = make('div', 'st-lines');
  move(lines, '#replayStudioAnalysisButtonsMount');
  body.append(head, lines, stage);
  dock.append(bar, panels);
  [...($('.replay-gif-controls')?.children || [])].filter(c => !c.querySelector('button,input') && !c.matches('[class*=head]')).forEach(c => c.classList.add('st-off'));
  const BUTTONS = 'button[id],button[data-replay-tool]';
  const inCore = [...core.querySelectorAll(BUTTONS), ...head.querySelectorAll('#replaySaveFrameBtn'), ...lines.querySelectorAll(BUTTONS)];
  const extra = [...panels.querySelectorAll(BUTTONS)];
  const id = b => b.id || 'tool:' + b.dataset.replayTool;
  const homes = new Map();
  const apply = () => {
    homes.forEach((mark, b) => mark.replaceWith(b));
    homes.clear();
    extra.filter(b => state.pins.includes(id(b))).forEach(b => { const mark = document.createTextNode(''); b.before(mark); homes.set(b, mark); core.append(b); });
    inCore.forEach(b => b.classList.toggle('st-off', state.hidden.includes(id(b))));
    BLOCKS.forEach(([sel]) => $(sel)?.classList.toggle('st-off', state.hidden.includes(sel)));
    save();
  };
  const side = v => { state.side = v; body.classList.toggle('st-side', v); body.style.marginLeft = ''; sideButton.setAttribute('aria-pressed', String(v)); topButton.setAttribute('aria-pressed', String(!v)); if (v && body.getBoundingClientRect().left >= 160) body.style.marginLeft = '-158px'; save(); };
  const list = make('div', 'st-list');
  const check = (text, key, store, on) => {
    const row = make('label'), box = make('input'); box.type = 'checkbox'; box.checked = state[store].includes(key) === on;
    box.addEventListener('change', () => { state[store] = box.checked === on ? [...state[store], key] : state[store].filter(k => k !== key); apply(); });
    row.append(box, text);
    return row;
  };
  const name = b => b.textContent.trim() || b.title || id(b);
  custom.append(list);
  tabs[5].addEventListener('click', () => list.replaceChildren(
    ...BLOCKS.map(([sel, text]) => check(text, sel, 'hidden', false)),
    ...inCore.map(b => check(name(b), id(b), 'hidden', false)),
    ...extra.map(b => check(name(b), id(b), 'pins', true))));
  document.addEventListener('contextmenu', e => {
    if (!e.target.closest?.('#replayBoard') || !filters?.querySelector('[aria-pressed="true"]')) return;
    e.preventDefault(); clear();
  }, true);
  new MutationObserver(translate).observe(document.documentElement, { attributeFilter: ['lang'] });
  const lamp = () => { const e = $('#replayHotkeysLampBtn'); if (e && e.parentElement !== bar) { e.classList.add('st-hot'); bar.append(e); } };
  new MutationObserver(lamp).observe(core, { childList: true, subtree: true });
  lamp();
  translate(); side(state.side); apply();
}
if (document.readyState === 'complete') mount(); else window.addEventListener('load', mount);
