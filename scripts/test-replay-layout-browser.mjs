import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const outputDir = 'artifacts/replay-layout';
await mkdir(outputDir, { recursive: true });

const cases = [
  { screen: 1366, zoom: 80, width: 1708, height: 1125 },
  { screen: 1366, zoom: 100, width: 1366, height: 900 },
  { screen: 1920, zoom: 80, width: 2400, height: 1350 },
  { screen: 1920, zoom: 100, width: 1920, height: 1080 }
];

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const results = [];

try {
  for (const item of cases) {
    const page = await browser.newPage({
      viewport: { width: item.width, height: item.height },
      deviceScaleFactor: 1
    });

    page.on('console', msg => {
      if (msg.type() === 'error') console.error('[browser ' + item.screen + '/' + item.zoom + '] ' + msg.text());
    });
    page.on('pageerror', error => console.error('[pageerror ' + item.screen + '/' + item.zoom + '] ' + error.message));

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const whatsNewDialog = page.locator('#replayWhatsNewDialog');
    await page.waitForTimeout(500);
    await whatsNewDialog.evaluate(node => node.remove());
    await page.locator('#replaysTabButton').click();
    await page.waitForFunction(() => document.querySelector('#replays-tab')?.classList.contains('active'));
    await page.waitForSelector('#replayStudioControlDock');
    await page.waitForTimeout(350);

    const metrics = await page.evaluate(() => {
      const rect = selector => {
        const node = document.querySelector(selector);
        if (!node) return null;
        const r = node.getBoundingClientRect();
        const css = getComputedStyle(node);
        return {
          left: r.left, top: r.top, right: r.right, bottom: r.bottom,
          width: r.width, height: r.height, display: css.display,
          scrollWidth: node.scrollWidth, clientWidth: node.clientWidth
        };
      };
      const isVisible = selector => {
        const node = document.querySelector(selector);
        return !!node && getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0;
      };
      const buttonsOverflowing = (selector, parentSelector) => {
        const parent = document.querySelector(parentSelector);
        if (!parent) return [];
        const p = parent.getBoundingClientRect();
        return [...document.querySelectorAll(selector)].filter(button => {
          const r = button.getBoundingClientRect();
          if (getComputedStyle(button).display === 'none' || r.width <= 0 || r.height <= 0) return false;
          return r.left < p.left - 1 || r.right > p.right + 1 || r.top < p.top - 1 || r.bottom > p.bottom + 1;
        }).map(button => button.id || button.textContent.trim());
      };
      const cards = [...document.querySelectorAll('#replayStudioScoreboardRow .replay-capture-card, #replayStudioScoreboardRow .replay-gif-controls')]
        .map(node => { const r = node.getBoundingClientRect(); return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}; });
      const cardOverlap = cards.length === 2 &&
        cards[0].left < cards[1].right && cards[0].right > cards[1].left &&
        cards[0].top < cards[1].bottom && cards[0].bottom > cards[1].top;
      const actions = [...document.querySelectorAll('#replayStudioDockActionsMount button, #replayStudioDockActionsMount .replay-standard-uniform-toggle')]
        .filter(node => getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0)
        .map(node => { const r = node.getBoundingClientRect(); return {id:node.id || 'uniform-toggle',top:r.top,bottom:r.bottom}; });
      const rowBands = items => {
        const bands = [];
        for (const item of [...items].sort((a,b) => a.top-b.top)) {
          const band = bands.find(value => Math.abs(value-item.top) <= 9);
          if (band === undefined) bands.push(item.top);
        }
        return bands.length;
      };
      const actionRows = rowBands(actions);
      const drawingRows = rowBands([...document.querySelectorAll('#replayStudioDockDrawPanel .replay-tools-main button')]
        .filter(node => getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0)
        .map(node => ({top:node.getBoundingClientRect().top})));
      const focusItems = [...document.querySelectorAll('#replayStudioDockFocusPanel > button, #replayStudioDockFocusPanel > label')]
        .filter(node => getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0)
        .map(node => { const r=node.getBoundingClientRect(); return {id:node.id||node.getAttribute('data-focus-shape')||node.textContent.trim(),left:r.left,top:r.top,right:r.right,bottom:r.bottom}; });
      const focusRows = rowBands(focusItems);
      const focusControlOverlaps = [];
      for (let i=0;i<focusItems.length;i++) for (let j=i+1;j<focusItems.length;j++) {
        const a=focusItems[i],b=focusItems[j];
        if (a.left < b.right-1 && a.right > b.left+1 && a.top < b.bottom-1 && a.bottom > b.top+1) {
          focusControlOverlaps.push(a.id+' / '+b.id);
        }
      }
      const focusShapeButtons = document.querySelectorAll('#replayStudioDockFocusPanel > button[data-focus-shape]').length;
      const brushRows = rowBands([...document.querySelectorAll('#replayStudioDockBrushSettingsMount .replay-tool-colors label, #replayStudioDockBrushSettingsMount .replay-size-control')]
        .filter(node => getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0)
        .map(node => ({top:node.getBoundingClientRect().top})));
      const topActions = [...document.querySelectorAll('#replays-tab .replay-actions button')]
        .filter(node => getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0)
        .map(node => { const r = node.getBoundingClientRect(); return {id:node.id,top:r.top}; });
      const topActionRows = rowBands(topActions);
      return {
        viewport: {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth},
        shell: rect('.replay-studio-shell'),
        layout: rect('.replay-studio-layout'),
        left: rect('.replay-studio-left-column'),
        right: rect('.replay-studio-right-column'),
        dock: rect('#replayStudioControlDock'),
        drawing: rect('#replayStudioDockDrawPanel'),
        focus: rect('#replayStudioDockFocusPanel'),
        brush: rect('#replayStudioDockBrushSettingsMount'),
        capture: rect('#replayStudioScoreboardRow'),
        scoreboardRow: rect('#replayStudioScoreboardRow'),
        captureCard: rect('#replayStudioScoreboardRow .replay-capture-card'),
        scoreCore: rect('#replayStudioScoreboardRow .replay-studio-score-core'),
        gifCard: rect('#replayStudioScoreboardRow .replay-gif-controls'),
        saveFrameMount: rect('#replayStudioSaveFrameMount'),
        saveFrameInCenter: !!document.querySelector('#replayStudioSaveFrameMount #replaySaveFrameBtn'),
        captureCards: cards,
        cardOverlap,
        score: rect('#replayScorebar'),
        board: rect('#replayBoard'),
        transport: rect('.replay-transport'),
        timeline: rect('#replayTimelineRow'),
        legend: rect('#replayTimelineLegend'),
        room: rect('.replay-room-sidebar .collaboration-dock'),
        idleScoreVisible: isVisible('#replayScorebar'),
        idleTimelineVisible: isVisible('#replayTimelineRow'),
        idleTransportVisible: isVisible('#replayControls'),
        drawingColorInsideCore: !!document.querySelector('#replayStudioDockBrushSettingsMount #replayDrawColor'),
        duplicateImportHidden: !isVisible('#replayImportBtn'),
        topImportVisible: isVisible('#replayImportTopBtn'),
        drawingButtonOverflow: buttonsOverflowing('#replayStudioDockDrawPanel button','#replayStudioDockDrawPanel'),
        focusButtonOverflow: buttonsOverflowing('#replayStudioDockFocusPanel button','#replayStudioDockFocusPanel'),
        captureButtonOverflow: buttonsOverflowing('#replayStudioScoreboardRow .replay-capture-card button','#replayStudioScoreboardRow .replay-capture-card'),
        gifButtonOverflow: buttonsOverflowing('#replayStudioScoreboardRow .replay-gif-controls button','#replayStudioScoreboardRow .replay-gif-controls'),
        roomChildOverflow: (() => {
          const parent=document.querySelector('.replay-room-sidebar .collaboration-dock');
          if(!parent)return ['missing collaboration dock'];
          const p=parent.getBoundingClientRect();
          return [...parent.querySelectorAll('input,button,select,textarea,.room-message-bubble,.room-member-select')]
            .filter(node=>getComputedStyle(node).display!=='none'&&node.getBoundingClientRect().width>0)
            .filter(node=>{const r=node.getBoundingClientRect();return r.left<p.left-1||r.right>p.right+1||r.left< -1||r.right>innerWidth+1;})
            .map(node=>node.id||node.className||node.tagName);
        })(),
        dockActionOverflow: buttonsOverflowing('#replayStudioDockActionsMount button','#replayStudioDockActionsMount'),
        actionRows: actionRows,
        drawingRows,
        focusRows,
        focusItems,
        focusControlOverlaps,
        focusShapeButtons,
        brushRows,
        dockActions: actions,
        topActions: topActions,
        topActionRows: topActionRows
      };
    });

    console.log('LAYOUT METRICS ' + JSON.stringify({
      viewport: metrics.viewport,
      topImport: metrics.topImportVisible,
      sidebarImportHidden: metrics.duplicateImportHidden,
      actionRows: metrics.actionRows,
      drawingRows: metrics.drawingRows,
      focusRows: metrics.focusRows,
      focusItems: metrics.focusItems,
      focusControlOverlaps: metrics.focusControlOverlaps,
      focusShapeButtons: metrics.focusShapeButtons,
      brushRows: metrics.brushRows,
      topActions: metrics.topActions,
      topActionRows: metrics.topActionRows,
      cards: metrics.captureCards,
      scoreboard: {capture:metrics.captureCard,center:metrics.scoreCore,gif:metrics.gifCard,saveFrame:metrics.saveFrameMount},
      overflow: {
        drawing: metrics.drawingButtonOverflow,
        focus: metrics.focusButtonOverflow,
        capture: metrics.captureButtonOverflow,
        gif: metrics.gifButtonOverflow,
        room: metrics.roomChildOverflow,
        dockActions: metrics.dockActionOverflow
      },
      shell: metrics.shell,
      columns: {left:metrics.left,right:metrics.right},
      dock: metrics.dock,
      score: metrics.score,
      board: metrics.board,
      transport: metrics.transport,
      timeline: metrics.timeline
    }));
    const filename = item.screen + 'px-' + item.zoom + 'zoom.png';
    await page.screenshot({ path: outputDir + '/' + filename, fullPage: true });
    await page.close();

    const context = item.screen + 'px screen at ' + item.zoom + '% zoom (CSS viewport ' + item.width + 'px)';
    assert.ok(metrics.viewport.scrollWidth <= metrics.viewport.width + 1, context + ': document has horizontal overflow');
    assert.ok(metrics.left && metrics.right, context + ': both Replay columns must exist');
    assert.ok(metrics.left.right <= metrics.right.left + 1 || metrics.left.bottom <= metrics.right.top + 1,
      context + ': Replay columns overlap');
    for (const entry of Object.entries({
      dock: metrics.dock, drawing: metrics.drawing, focus: metrics.focus,
      capture: metrics.capture, board: metrics.board, transport: metrics.transport,
      timeline: metrics.timeline, room: metrics.room
    })) {
      const name = entry[0], node = entry[1];
      assert.ok(node, context + ': missing ' + name + ' region');
      assert.ok(node.left >= -1 && node.right <= metrics.viewport.width + 1, context + ': ' + name + ' extends outside viewport');
      assert.ok(node.scrollWidth <= node.clientWidth + 2, context + ': ' + name + ' contains horizontal overflow');
    }
    assert.ok(metrics.idleScoreVisible, context + ': the 0–0 score must show before import');
    assert.ok(metrics.idleTimelineVisible, context + ': the timeline must show before import');
    assert.ok(metrics.idleTransportVisible, context + ': transport controls must show before import');
    assert.ok(metrics.drawingColorInsideCore, context + ': Cor 1/Cor 2 must sit in the score/tools card');
    assert.ok(metrics.duplicateImportHidden && metrics.topImportVisible, context + ': exactly one visible import button is expected');
    assert.ok(!metrics.cardOverlap, context + ': capture and GIF cards overlap');
    assert.ok(metrics.scoreboardRow && metrics.captureCard && metrics.scoreCore && metrics.gifCard, context + ': the three-column scoreboard row is incomplete');
    assert.ok(metrics.captureCard.right <= metrics.scoreCore.left + 1, context + ': capture card overlaps the center scoreboard');
    assert.ok(metrics.scoreCore.right <= metrics.gifCard.left + 1, context + ': center scoreboard overlaps the GIF card');
    assert.ok(metrics.saveFrameInCenter, context + ': Save frame/photo must be mounted above the score in the center column');
    assert.equal(metrics.drawingButtonOverflow.length,0,context + ': drawing controls leave their strip: ' + metrics.drawingButtonOverflow.join(', '));
    assert.equal(metrics.focusButtonOverflow.length,0,context + ': focus controls leave their strip: ' + metrics.focusButtonOverflow.join(', '));
    assert.equal(metrics.captureButtonOverflow.length,0,context + ': capture controls leave their card: ' + metrics.captureButtonOverflow.join(', '));
    assert.equal(metrics.gifButtonOverflow.length,0,context + ': GIF controls leave their card: ' + metrics.gifButtonOverflow.join(', '));
    assert.equal(metrics.roomChildOverflow.length,0,context + ': room controls are cut off: ' + metrics.roomChildOverflow.join(', '));
    assert.equal(metrics.dockActionOverflow.length,0,context + ': header actions are clipped by the panel: ' + metrics.dockActionOverflow.join(', '));
    assert.ok(metrics.dockActions.length >= 4, context + ': Replay panel quick actions are missing');
    assert.ok(metrics.actionRows <= 1, context + ': panel quick actions wrap into multiple rows');
    assert.ok(metrics.topActionRows <= 1, context + ': top navigation buttons wrap into multiple rows');
    assert.ok(metrics.drawingRows <= 1, context + ': drawing tools should fit in one organized row at desktop zoom');
    assert.ok(metrics.focusRows <= 1, context + ': focus and analysis tools should fit in one organized row at desktop zoom');
    assert.equal(metrics.focusShapeButtons,3,context + ': all three focus shapes must be visible as independent controls');
    assert.equal(metrics.focusItems.length,9,context + ': all nine focus controls must be visible');
    assert.equal(metrics.focusControlOverlaps.length,0,context + ': focus controls overlap: ' + metrics.focusControlOverlaps.join(', '));
    assert.ok(metrics.brushRows <= 1, context + ': brush settings should remain in one row');
    results.push({ screen:item.screen, zoom:item.zoom, cssViewport:item.width, screenshot:filename, passed:true });
    console.log('PASS ' + context + ' -> ' + filename);
    await page.context().close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ cases: results }, null, 2));
