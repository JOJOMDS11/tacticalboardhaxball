import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const outputDir = 'artifacts/replay-layout';
await mkdir(outputDir, { recursive: true });

const cases = [
  { screen: 1680, zoom: 100, width: 1680, height: 1050 },
  { screen: 1366, zoom: 80, width: 1708, height: 1125 },
  { screen: 1366, zoom: 100, width: 1366, height: 900 },
  { screen: 1920, zoom: 80, width: 2400, height: 1350 },
  { screen: 1920, zoom: 100, width: 1920, height: 1080 },
  { screen: 1024, zoom: 100, width: 1024, height: 900 },
  { screen: 900, zoom: 100, width: 900, height: 800 }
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
      const captureControlNodes = [
        document.querySelector('#replayLoopStartTime')?.closest('label'),
        document.querySelector('#replayLoopSeekBtn'),
        document.querySelector('#replayLoopCaptureBtn'),
        document.querySelector('#replayLoopClearBtn')
      ].filter(node => node && getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0);
      const gifControlNodes = [
        document.querySelector('#replayCaptureStartBtn'),
        document.querySelector('#replayCaptureGifBtn'),
        document.querySelector('#replayGifUploadBtn'),
        document.querySelector('#replayGifGalleryBtn'),
        document.querySelector('#replayCapturePauseBtn')
      ].filter(node => node && getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0);
      const controlRects = nodes => nodes.map(node => {
        const r=node.getBoundingClientRect();
        return {id:node.id || node.tagName,left:r.left,top:r.top,right:r.right,bottom:r.bottom};
      });
      const hasOverlaps = items => {
        const overlaps=[];
        for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
          const a=items[i],b=items[j];
          if(a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom-1&&a.bottom>b.top+1)overlaps.push(a.id+' / '+b.id);
        }
        return overlaps;
      };
      const captureControlRects=controlRects(captureControlNodes);
      const gifControlRects=controlRects(gifControlNodes);
      const captureControlRows=rowBands(captureControlRects);
      const gifControlRows=rowBands(gifControlRects);
      const captureControlOverlaps=hasOverlaps(captureControlRects);
      const gifControlOverlaps=hasOverlaps(gifControlRects);
      const layoutColumns=getComputedStyle(document.querySelector('.replay-studio-layout')).gridTemplateColumns.split(' ');
      const boardNode=document.querySelector('#replayBoard');
      const boardRect=boardNode?.getBoundingClientRect();
      const canvasRect=document.querySelector('#replayDrawLayer')?.getBoundingClientRect();
      const boardStyle=boardNode?getComputedStyle(boardNode):null;
      const boardInnerWidth=boardRect&&boardStyle?boardRect.width-parseFloat(boardStyle.borderLeftWidth)-parseFloat(boardStyle.borderRightWidth):0;
      const boardInnerHeight=boardRect&&boardStyle?boardRect.height-parseFloat(boardStyle.borderTopWidth)-parseFloat(boardStyle.borderBottomWidth):0;
      const boardRatio=boardRect?.height?boardRect.width/boardRect.height:0;
      const annotationPointCheck=(()=>{
        const replay=window.hbr2BoardReplay;
        if(!replay?.annotationPoint||!boardRect?.width||!boardRect?.height)return null;
        const fx=.371,fy=.423;
        const point=replay.annotationPoint({clientX:boardRect.left+boardRect.width*fx,clientY:boardRect.top+boardRect.height*fy});
        return {dx:Math.abs(point.x-boardRect.width*fx),dy:Math.abs(point.y-boardRect.height*fy)};
      })();

      const coreControlRects=controlRects([...document.querySelectorAll('#replayStudioCoreToolsMount button')]
        .filter(node=>getComputedStyle(node).display!=='none'&&node.getBoundingClientRect().width>0));
      const coreControlRows=rowBands(coreControlRects);
      const coreControlOverlaps=hasOverlaps(coreControlRects);
      const scoreboardGridColumns=getComputedStyle(document.querySelector('#replayStudioScoreboardRow')).gridTemplateColumns.split(' ').length;
      const captureAlignSelf=getComputedStyle(document.querySelector('#replayStudioScoreboardRow .replay-capture-card')).alignSelf;
      const gifAlignSelf=getComputedStyle(document.querySelector('#replayStudioScoreboardRow .replay-gif-controls')).alignSelf;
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
        coreTools: rect('#replayStudioCoreToolsMount'),
        gifCard: rect('#replayStudioScoreboardRow .replay-gif-controls'),
        saveFrameMount: rect('#replayStudioSaveFrameMount'),
        saveFrameButton: rect('#replayStudioSaveFrameMount #replaySaveFrameBtn'),
        saveFrameInCenter: !!document.querySelector('#replayStudioSaveFrameMount #replaySaveFrameBtn'),
        saveFrameVisible: isVisible('#replaySaveFrameBtn'),
        scoreColorsMount: rect('#replayStudioScoreColorsMount'),
        color1: rect('#replayStudioScoreColorsMount #replayDrawColor'),
        color2: rect('#replayStudioScoreColorsMount #replayDrawColor2'),
        colorsAboveScore: !!document.querySelector('#replayStudioScoreColorsMount #replayDrawColor') && !!document.querySelector('#replayStudioScoreColorsMount #replayDrawColor2'),
        captureControlRects,
        gifControlRects,
        captureControlRows,
        gifControlRows,
        coreControlRects,
        coreControlRows,
        coreControlOverlaps,
        scoreboardGridColumns,
        layoutColumns,
        boardRatio,
        boardRect:boardRect?{left:boardRect.left,right:boardRect.right,top:boardRect.top,bottom:boardRect.bottom,width:boardRect.width,height:boardRect.height}:null,
        canvasRect:canvasRect?{left:canvasRect.left,right:canvasRect.right,top:canvasRect.top,bottom:canvasRect.bottom,width:canvasRect.width,height:canvasRect.height}:null,
        annotationPointCheck,
        captureAlignSelf,
        gifAlignSelf,
        captureControlOverlaps,
        gifControlOverlaps,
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
        drawingColorInsideCore: !!document.querySelector('#replayStudioScoreColorsMount #replayDrawColor'),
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
      captureControlRows: metrics.captureControlRows,
      captureControlRects: metrics.captureControlRects,
      gifControlRows: metrics.gifControlRows,
      gifControlRects: metrics.gifControlRects,
      coreControlRows: metrics.coreControlRows,
      coreControlRects: metrics.coreControlRects,
      coreControlOverlaps: metrics.coreControlOverlaps,
      scoreboardGridColumns: metrics.scoreboardGridColumns,
      layoutColumns:metrics.layoutColumns,
      boardRatio:metrics.boardRatio,
      annotationPointCheck:metrics.annotationPointCheck,
      focusItems: metrics.focusItems,
      focusControlOverlaps: metrics.focusControlOverlaps,
      focusShapeButtons: metrics.focusShapeButtons,
      brushRows: metrics.brushRows,
      topActions: metrics.topActions,
      topActionRows: metrics.topActionRows,
      cards: metrics.captureCards,
      scoreboard: {capture:metrics.captureCard,center:metrics.scoreCore,gif:metrics.gifCard,saveFrame:metrics.saveFrameButton,colors:metrics.scoreColorsMount,color1:metrics.color1,color2:metrics.color2},
      overflow: {
        drawing: metrics.drawingButtonOverflow,
        focus: metrics.focusButtonOverflow,
        capture: metrics.captureButtonOverflow,
        gif: metrics.gifButtonOverflow,
        captureControls: metrics.captureControlOverlaps,
        gifControls: metrics.gifControlOverlaps,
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
    if(item.width>1299){
      assert.equal(metrics.layoutColumns.length,2,context + ': desktop must show Replay and room columns');
      assert.ok(Math.abs(metrics.right.width-320)<=1,context + ': room must stay 320px wide');
      assert.ok(metrics.left.width>metrics.right.width,context + ': Replay must receive the remaining width');
    }else{
      assert.equal(metrics.layoutColumns.length,1,context + ': below 1300px the room must stack under Replay');
      assert.ok(metrics.right.top>=metrics.left.bottom-1,context + ': room must be below Replay');
    }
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
    assert.equal(metrics.coreControlRows,2,context + ': center controls must occupy exactly two rows');
    assert.equal(metrics.coreControlOverlaps.length,0,context + ': center controls overlap: '+metrics.coreControlOverlaps.join(', '));
    assert.equal(metrics.captureAlignSelf,'center',context + ': Capture card must align-self:center');
    assert.equal(metrics.gifAlignSelf,'center',context + ': GIF card must align-self:center');
    assert.equal(metrics.scoreboardGridColumns,item.width>760?3:1,context + ': score strip must retain three columns except on small screens');
    assert.ok(metrics.scoreboardRow && metrics.captureCard && metrics.scoreCore && metrics.gifCard, context + ': the scoreboard row is incomplete');
    assert.ok(metrics.saveFrameInCenter && metrics.saveFrameVisible, context + ': Save frame/photo must be visible in the center column');
    assert.ok(metrics.colorsAboveScore, context + ': Cor 1/Cor 2 must sit in the center above RED/BLUE');
    assert.ok(metrics.color1.width >= 26 && metrics.color1.width <= 30 && metrics.color1.height >= 26 && metrics.color1.height <= 30,
      context + ': Cor 1 must be a 28px square');
    assert.ok(metrics.color2.width >= 26 && metrics.color2.width <= 30 && metrics.color2.height >= 26 && metrics.color2.height <= 30,
      context + ': Cor 2 must be a 28px square');
    assert.ok(metrics.saveFrameButton.bottom <= metrics.scoreColorsMount.top + 1, context + ': save frame must be first in the center order');
    assert.ok(metrics.scoreColorsMount.bottom <= metrics.score.top + 1, context + ': colors must appear above the score/time');
    assert.ok(metrics.score.bottom <= metrics.coreTools.top + 1, context + ': center order must be score/time before drawing and analysis buttons');
    assert.ok(metrics.captureControlOverlaps.length===0, context + ': capture controls overlap: '+metrics.captureControlOverlaps.join(', '));
    assert.ok(metrics.gifControlOverlaps.length===0, context + ': GIF controls overlap: '+metrics.gifControlOverlaps.join(', '));
    assert.ok(metrics.captureCard.right <= metrics.scoreCore.left + 1, context + ': capture card overlaps the center scoreboard');
    assert.ok(metrics.scoreCore.right <= metrics.gifCard.left + 1, context + ': center scoreboard overlaps the GIF card');
    assert.equal(metrics.captureControlRows,1,context + ': Capture controls must stay on one line');
    assert.equal(metrics.gifControlRows,1,context + ': GIF controls must stay on one line');
    assert.ok(metrics.boardRatio>2.04&&metrics.boardRatio<2.06,context + ': Replay field must preserve its 2.05:1 aspect ratio');
    if(metrics.canvasRect&&metrics.boardRect){
      const boardBorder=metrics.boardRect.width-metrics.canvasRect.width;
      assert.ok(Math.abs(boardBorder-2)<=1,context + ': drawing canvas must align with the field content box inside its 1px border');
      assert.ok(Math.abs(metrics.canvasRect.height-(metrics.boardRect.height-2))<=1,context + ': drawing canvas height must match the field content box inside its 1px border');
    }
    if(metrics.annotationPointCheck){
      assert.ok(metrics.annotationPointCheck.dx<1&&metrics.annotationPointCheck.dy<1,context + ': pointer coordinates must follow the live field rectangle');
    }
    assert.equal(metrics.drawingButtonOverflow.length,0,context + ': drawing controls leave their strip: ' + metrics.drawingButtonOverflow.join(', '));
    assert.equal(metrics.focusButtonOverflow.length,0,context + ': focus controls leave their strip: ' + metrics.focusButtonOverflow.join(', '));
    assert.equal(metrics.captureButtonOverflow.length,0,context + ': capture controls leave their card: ' + metrics.captureButtonOverflow.join(', '));
    assert.equal(metrics.gifButtonOverflow.length,0,context + ': GIF controls leave their card: ' + metrics.gifButtonOverflow.join(', '));

    assert.equal(metrics.roomChildOverflow.length,0,context + ': room controls are cut off: ' + metrics.roomChildOverflow.join(', '));
    assert.equal(metrics.dockActionOverflow.length,0,context + ': header actions are clipped by the panel: ' + metrics.dockActionOverflow.join(', '));
    assert.ok(metrics.dockActions.length >= 4, context + ': Replay panel quick actions are missing');
    if (item.width > 1180) {
      assert.ok(metrics.actionRows <= 1, context + ': panel quick actions wrap into multiple rows');
      assert.ok(metrics.topActionRows <= 1, context + ': top navigation buttons wrap into multiple rows');
    }
    assert.ok(metrics.drawingRows <= 1, context + ': drawing tools should fit in one organized row at desktop zoom');
    assert.ok(metrics.focusRows <= 1, context + ': focus and analysis tools should fit in one organized row at desktop zoom');
    assert.equal(metrics.focusShapeButtons,3,context + ': all three focus shapes must be visible as independent controls');
    assert.equal(metrics.focusItems.length,9,context + ': all nine focus controls must be visible');
    assert.equal(metrics.focusControlOverlaps.length,0,context + ': focus controls overlap: ' + metrics.focusControlOverlaps.join(', '));

    // Import a real HBR2 fixture and prove the full desktop Replay stack fits without page scrolling.
    if (item.width >= 1300) {
      const fixture = await readFile(new URL('../test/fixtures/recording-01.hbr2', import.meta.url));
      await page.locator('#hbr2FileInput').setInputFiles({
        name: 'recording-01.hbr2',
        mimeType: 'application/octet-stream',
        buffer: fixture
      });
      await page.waitForFunction(() =>
        Boolean(window.hbr2BoardReplay?.analysis && window.hbr2BoardReplay.frames.length > 10),
        null,
        { timeout: 60000 }
      );
      await page.evaluate(() => {
        window.hbr2BoardReplay.pause();
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(120);
      const fit = await page.evaluate(() => {
        const rect = selector => {
          const node = document.querySelector(selector);
          if (!node) return null;
          const r = node.getBoundingClientRect();
          return { top:r.top, bottom:r.bottom, width:r.width, height:r.height };
        };
        const focus = [...document.querySelectorAll(
          '#replayStudioDockFocusPanel > button, #replayStudioDockFocusPanel > label'
        )].filter(node => getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().width > 0);
        const focusWithinViewport = focus.every(node => {
          const r = node.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight + 1;
        });
        return {
          viewportHeight: innerHeight,
          documentWidth: document.documentElement.scrollWidth,
          fieldPanel: rect('.replay-field-panel'),
          score: rect('#replayStudioScorebarMount'),
          board: rect('#replayBoard'),
          transport: rect('.replay-transport'),
          timeline: rect('#replayTimelineRow'),
          focusCount: focus.length,
          focusWithinViewport,
          scoreVisible: getComputedStyle(document.querySelector('#replayScorebar')).display !== 'none'
            && document.querySelector('#replayScorebar').getBoundingClientRect().height > 0,
          saveFrameVisible: document.querySelector('#replaySaveFrameBtn').getBoundingClientRect().height > 0
        };
      });
      const fitBottom = Math.max(
        fit.fieldPanel?.bottom || 0,
        fit.score?.bottom || 0,
        fit.board?.bottom || 0,
        fit.transport?.bottom || 0,
        fit.timeline?.bottom || 0
      );
      assert.ok(fit.board && fit.timeline && fit.transport, context + ': imported Replay must expose field and timeline');
      assert.ok(fit.board.height <= fit.viewportHeight - 230 + 1,
        context + ': the field must respect max-height: calc(100vh - 230px)');
      assert.ok(fitBottom <= fit.viewportHeight + 1,
        context + ': score, field, controls and timeline must fit in one landscape viewport; bottom=' + fitBottom);
      assert.equal(fit.focusCount, 9, context + ': all nine Focus & Analysis controls must remain visible after HBR2 import');
      assert.equal(fit.focusWithinViewport, true, context + ': Focus & Analysis controls must remain inside the visible viewport');
      assert.equal(fit.scoreVisible, true, context + ': imported HBR2 score must be visible');
      assert.equal(fit.saveFrameVisible, true, context + ': Save frame/photo must remain visible');
      assert.ok(fit.documentWidth <= item.width + 1, context + ': imported Replay must not introduce horizontal overflow');
      console.log('PASS one-screen HBR2 ' + context + ' -> ' + JSON.stringify(fit));
    }

    assert.ok(metrics.brushRows <= 1, context + ': brush settings should remain in one row');
    results.push({ screen:item.screen, zoom:item.zoom, cssViewport:item.width, screenshot:filename, passed:true });
    console.log('PASS ' + context + ' -> ' + filename);
    await page.context().close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ cases: results }, null, 2));
