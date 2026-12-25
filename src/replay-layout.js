import './replay-layout.css';
const $ = s => document.querySelector(s);
function el(cls, ...kids) { const d = document.createElement('div'); d.className = cls; d.append(...kids.filter(Boolean)); return d; }
function mount() {
  const dock = $('#replayStudioControlDock'), board = $('#replayStudioScoreboardRow');
  if (!dock || !board || dock.dataset.v2) return;
  dock.dataset.v2 = '1';
  const brush = dock.querySelector('.replay-control-dock-brush-section');
  const core = board.querySelector('.replay-studio-score-core');
  dock.append(el('v2-strip', dock.querySelector('.replay-control-dock-drawing'), dock.querySelector('.replay-control-dock-focus')));
  dock.append(el('v2-cards replay-studio-scoreboard-row', $('#replays-tab .replay-capture-card'), $('#replays-tab .replay-gif-controls')));
  const left = el('v2-left', $('#replayStudioSaveFrameMount'), el('v2-sizes', ...brush.querySelectorAll('.replay-size-control')));
  core.prepend(el('v2-score', left, $('#replayStudioScorebarMount'), $('#replayStudioScoreColorsMount')));
  core.append(el('v2-tools', $('#replaySelectionFilters'), $('#replayStudioCoreToolsMount'), $('#replayStudioAnalysisButtonsMount')));
  $('#replayStudioAnalysisBar')?.setAttribute('hidden', '');
  brush.hidden = true;
  const select = $('#replayStageSelect');
  if (!select) return;
  for (const [dir, label, text] of [[-1, 'Etapa anterior', '‹'], [1, 'Próxima etapa', '›']]) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'v2-step'; b.textContent = text; b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => {
      const next = select.selectedIndex + dir;
      if (next < 0 || next >= select.options.length) return;
      select.selectedIndex = next;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const host = select.closest('label') || select;
    dir < 0 ? host.before(b) : host.after(b);
  }
}
if (document.readyState === 'complete') mount(); else window.addEventListener('load', mount);
