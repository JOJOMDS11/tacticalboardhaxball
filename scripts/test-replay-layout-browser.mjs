import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { selectActiveReplayPlayers } from '../src/replay/active-roster.js';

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
const replaySamples = [
  'replays/x4.hbr2',
  'replays/X7 sele.hbr2',
  'replays/HBReplay-2026-12-23T05-03-17--bfed54ea-359e-46b3-a17e-c185135ed1ee.hbr2',
  'replays/1793665874306.hbr2'
];

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const results = [];
try {
  for (const item of cases) {
    const page = await browser.newPage({ viewport:{width:item.width,height:item.height}, deviceScaleFactor:1 });
    page.on('console', msg => { if(msg.type()==='error') console.error('[browser '+item.screen+'/'+item.zoom+'] '+msg.text()); });
    page.on('pageerror', error => console.error('[pageerror '+item.screen+'/'+item.zoom+'] '+error.message));

    await page.goto(baseUrl,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForTimeout(250);
    await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove());
    await page.locator('#replaysTabButton').click();
    await page.waitForFunction(()=>document.querySelector('#replays-tab')?.classList.contains('active'));
    await page.waitForSelector('#replayStudioToolbarRow1');
    await page.waitForSelector('#replayStudioToolbarRow2');
    await page.waitForSelector('#replayStudioControlDock');
    await page.waitForTimeout(150);

    const metrics=await page.evaluate(()=>{
      const rect=selector=>{
        const node=document.querySelector(selector);if(!node)return null;
        const r=node.getBoundingClientRect();
        return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth};
      };
      const rowCount=items=>{
        const tops=items.filter(item=>item.width>0&&item.height>0).map(item=>item.top).sort((a,b)=>a-b);
        const rows=[];for(const top of tops)if(!rows.some(value=>Math.abs(value-top)<=5))rows.push(top);
        return rows.length;
      };
      const board=document.getElementById('replayBoard');
      const boardRect=board?.getBoundingClientRect();
      const canvasRect=document.getElementById('replayDrawLayer')?.getBoundingClientRect();
      const one=[...document.querySelectorAll('#replayStudioToolbarOneMount button,#replayStudioToolbarOneMount input[type=color]')]
        .map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};});
      const analysisControls=[...document.querySelectorAll('#replayStudioAnalysisButtonsMount button')]
        .map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};});
      const core=[...document.querySelectorAll('#replayStudioCoreToolsMount button')]
        .map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};});
      const barOneOrder = [
        '#replayStudioToolbarOneMount .replay-tools-group[aria-label="Ferramentas de desenho"]',
        '#replayStudioToolbarOneMount .replay-edit-tools',
        '#replayStudioToolbarOneMount .replay-tool-colors',
        '#replayStudioToolbarOneMount #replayDrawToggle',
        '#replayStudioToolbarOneMount #replayClearDrawBtn'
      ].map(selector => {
        const node=document.querySelector(selector),r=node?.getBoundingClientRect();
        return node&&r?{selector,left:r.left,right:r.right,width:r.width}:null;
      });
      const annotationPoint=()=>{
        const replay=window.hbr2BoardReplay;
        if(!replay?.annotationPoint||!boardRect?.width||!boardRect?.height)return null;
        const fx=.371,fy=.423;
        const point=replay.annotationPoint({clientX:boardRect.left+boardRect.width*fx,clientY:boardRect.top+boardRect.height*fy});
        return {dx:Math.abs(point.x-boardRect.width*fx),dy:Math.abs(point.y-boardRect.height*fy)};
      };
      return {
        viewport:{width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth},
        left:rect('.replay-studio-left-column'),right:rect('.replay-studio-right-column'),
        barOne:rect('#replayStudioToolbarRow1'),barTwo:rect('#replayStudioToolbarRow2'),
        score:rect('#replayScorebar'),analysis:rect('#replayStudioAnalysisBar'),
        field:rect('#replayBoard'),timeline:rect('#replayControls'),rest:rect('#replayStudioRestMount'),
        room:rect('.replay-room-sidebar'),roomColumn:rect('#replayStudioRoomMount'),
        boardRatio:boardRect?.height?boardRect.width/boardRect.height:0,
        canvasRect:canvasRect?{left:canvasRect.left,top:canvasRect.top,width:canvasRect.width,height:canvasRect.height}:null,
        annotationPoint:annotationPoint(),
        barOneRows:rowCount(one),barTwoRows:rowCount(analysisControls),coreRows:rowCount(core),
        barOneOrder,
        analysisButtons:document.querySelectorAll('#replayStudioAnalysisButtonsMount button').length,
        scoreVisible:!!rect('#replayScorebar')?.width,
        timelineVisible:!!rect('#replayTimelineRow')?.height,
        transportVisible:!!rect('.replay-transport')?.height,
        saveFrameInCoreTools:!!document.querySelector('#replayStudioCoreToolsMount #replaySaveFrameBtn'),
        focusShapes:document.querySelectorAll('#replayStudioDockFocusPanel > button[data-focus-shape]').length,
        focusItems:[...document.querySelectorAll('#replayStudioDockFocusPanel > button,#replayStudioDockFocusPanel > label')]
          .filter(node=>getComputedStyle(node).display!=='none'&&node.getBoundingClientRect().width>0).length,
        capture:rect('#replayStudioScoreboardRow .replay-capture-card'),
        gif:rect('#replayStudioScoreboardRow .replay-gif-controls'),
        maxHeight:board?getComputedStyle(board).maxHeight:null,
        roomOverflow:(()=>{
          const parent=document.querySelector('.replay-room-sidebar');if(!parent)return ['missing room sidebar'];
          const p=parent.getBoundingClientRect();
          return [...parent.querySelectorAll('input,button,select,textarea')]
            .filter(node=>getComputedStyle(node).display!=='none'&&node.getBoundingClientRect().width>0)
            .filter(node=>{const r=node.getBoundingClientRect();return r.left<p.left-1||r.right>p.right+1;})
            .map(node=>node.id||node.className||node.tagName);
        })()
      };
    });

    const context=item.screen+'px at '+item.zoom+'% zoom (CSS viewport '+item.width+'×'+item.height+')';
    assert.ok(metrics.viewport.scrollWidth<=metrics.viewport.width+1,context+': page has horizontal overflow.');
    assert.ok(metrics.left&&metrics.right,context+': Replay and Room columns must exist.');
    if(item.width>1299){
      assert.equal(Math.round(metrics.right.width),320,context+': Room column must be 320px.');
      assert.ok(metrics.left.width>metrics.right.width,context+': Replay must receive remaining width.');
      assert.ok(Math.abs(metrics.room.top-metrics.barOne.top)<=2,context+': Room starts level with Bar 1.');
    }else{
      assert.ok(metrics.right.top>=metrics.left.bottom-1,context+': Room stacks below Replay on narrow screens.');
    }
    assert.ok(metrics.barOne&&metrics.barTwo&&metrics.field&&metrics.timeline&&metrics.rest,context+': Replay regions are missing.');
    assert.ok(metrics.barOne.height<=40&&metrics.barTwo.height<=40,context+': each toolbar must be at most 40px high.');
    assert.ok(metrics.barOne.top<=metrics.barTwo.top+1,context+': Bar 1 precedes Bar 2.');
    assert.ok(metrics.barTwo.bottom<=metrics.field.top+6,context+': Bar 2 is directly above the field.');
    assert.ok(metrics.field.bottom<=metrics.timeline.top+10,context+': timeline follows the field.');
    assert.ok(metrics.timeline.bottom<=metrics.rest.top+10,context+': lower panel follows the timeline.');
    assert.ok(metrics.boardRatio>2.04&&metrics.boardRatio<2.06,context+': field keeps its 2.05:1 ratio.');
    assert.equal(metrics.maxHeight,'none',context+': field must not have max-height.');
    assert.equal(metrics.analysisButtons,3,context+': three analysis buttons remain in Bar 2.');
    assert.equal(metrics.barOneRows,1,context+': Bar 1 is a single line.');
    assert.equal(metrics.barTwoRows,1,context+': analysis buttons are a single line.');
    assert.ok(metrics.barOneOrder.every(Boolean),context+': all five Bar 1 groups must be mounted.');
    assert.ok(metrics.barOneOrder.every((item,index,list)=>index===0||item.left>=list[index-1].right-1),
      context+': Bar 1 order must be drawing, colors, activate drawing, clear.');
    assert.equal(metrics.coreRows,1,context+': lower quick tools are a single line.');
    assert.ok(metrics.scoreVisible&&metrics.timelineVisible&&metrics.transportVisible,context+': score, transport and timeline are visible.');
    assert.ok(metrics.capture&&metrics.gif,context+': Capture and GIF stay below the timeline.');
    assert.ok(metrics.saveFrameInCoreTools,context+': Save frame follows Tips in the lower tools.');
    assert.equal(metrics.focusShapes,3,context+': all three Focus shapes remain.');
    assert.ok(metrics.focusItems>=6,context+': Focus controls remain available.');
    assert.equal(metrics.roomOverflow.length,0,context+': room controls are not clipped: '+metrics.roomOverflow.join(', '));

    if(item.screen===1920&&item.zoom===100){
      assert.ok(metrics.field.width>=1300,context+': field must be at least 1300px wide.');
      assert.ok(Math.abs(metrics.field.left-metrics.left.left)<=2,context+': field starts at the Replay column left edge.');
      assert.ok(Math.abs(metrics.canvasRect.width-(metrics.field.width-2))<=1,context+': canvas covers the field width.');
      assert.ok(Math.abs(metrics.canvasRect.height-(metrics.field.height-2))<=1,context+': canvas covers the field height.');
      assert.ok(metrics.annotationPoint&&metrics.annotationPoint.dx<1&&metrics.annotationPoint.dy<1,context+': drawing coordinates stay aligned.');
    }

    await page.screenshot({path:outputDir+'/'+item.screen+'px-'+item.zoom+'zoom.png',fullPage:true});

    if(item.screen===1920&&item.zoom===100){
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      for(const sample of replaySamples){
        await page.locator('#hbr2FileInput').setInputFiles(sample);
        await page.waitForFunction(name=>document.getElementById('replayFileMeta')?.textContent.startsWith(name),
          sample.split('/').pop(),{timeout:120000});
        await page.waitForFunction(()=>window.hbr2BoardReplay?.analysis?.playerEntries,null,{timeout:120000});
        await page.waitForFunction(()=>{
          const bar=document.getElementById('replayStudioToolbarRow1');
          return bar&&Math.abs(bar.getBoundingClientRect().top)<40;
        },null,{timeout:20000});
        const state=await page.evaluate(()=>({
          entries:window.hbr2BoardReplay.analysis.playerEntries||[],
          matches:window.hbr2BoardReplay.analysis.matches||[],
          players:(window.hbr2BoardReplay.replayPlayers||[]).map(player=>({id:String(player.replayId),team:player.team})),
          follow:[...document.querySelectorAll('#replayFollowTarget option')].slice(2).map(option=>option.value)
        }));
        const expected=selectActiveReplayPlayers(state.entries,state.matches);
        const expectedIds=expected.map(entry=>String(entry.id)).sort();
        const actualIds=state.players.map(player=>String(player.id)).sort();
        assert.deepEqual(actualIds,expectedIds,sample+': markers only include actual on-field participants.');
        assert.deepEqual(state.follow.slice().sort(),expectedIds,sample+': camera-follow excludes spectators and unused substitutes.');
        assert.ok(state.players.every(player=>player.team==='red'||player.team==='blue'),sample+': followed players must have a playing team.');
        console.log('PASS active roster '+sample+': '+expected.length+' active / '+(state.entries.length-expected.length)+' lobby-only entries.');
        if(sample===replaySamples[0]){
          const loaded=await page.evaluate(()=>{
            const field=document.getElementById('replayBoard').getBoundingClientRect();
            const timeline=document.getElementById('replayControls').getBoundingClientRect();
            return {fieldWidth:field.width,timelineBottom:timeline.bottom,viewport:innerHeight};
          });
          assert.ok(loaded.fieldWidth>=1300,context+': loaded replay field remains full-width.');
          assert.ok(loaded.timelineBottom<=loaded.viewport+1,context+': Bar 1, field and timeline fit in the 1080px viewport after auto-scroll.');
          await page.screenshot({path:outputDir+'/1920x1080-replay-x4-full-width.png',fullPage:false});
        }
      }
    }
    results.push({screen:item.screen,zoom:item.zoom,cssViewport:item.width,passed:true});
    console.log('PASS '+context);
    await page.close();
  }
} finally { await browser.close(); }
console.log(JSON.stringify({cases:results},null,2));
