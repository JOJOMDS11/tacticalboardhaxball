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
  { screen: 900, zoom: 100, width: 900, height: 800 },
  { screen: 900, zoom: 100, width: 900, height: 1200 }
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
  const invitePage=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
  await invitePage.goto(baseUrl+'?room=E2E234',{waitUntil:'domcontentloaded',timeout:30000});
  await invitePage.waitForFunction(()=>document.getElementById('roomJoinModal')?.open===true,{timeout:15000});
  const inviteModal=await invitePage.evaluate(()=>{
    const nick=document.getElementById('roomJoinNick'),code=document.getElementById('roomJoinCode');
    return {open:document.getElementById('roomJoinModal')?.open,code:code?.value,maxLength:nick?.maxLength,focused:document.activeElement===nick};
  });
  assert.equal(inviteModal.open,true,'an invite URL must open the styled room-join modal automatically');
  assert.equal(inviteModal.code,'E2E234','the invite code must be copied into the modal');
  assert.equal(inviteModal.maxLength,24,'the nickname field must be limited to 24 characters');
  assert.equal(inviteModal.focused,true,'the nickname field must receive focus when the modal opens');
  await invitePage.locator('#roomJoinNick').fill('   ');
  await invitePage.locator('#roomJoinNick').press('Enter');
  await invitePage.waitForFunction(()=>Boolean(document.getElementById('roomJoinError')?.textContent.trim()));
  assert.equal(await invitePage.locator('#roomJoinModal').evaluate(node=>node.open),true,'an empty nickname must keep the modal open');
  assert.ok((await invitePage.locator('#roomJoinError').textContent()).includes('Digite seu nick'),'nickname validation must appear inside the modal');
  await invitePage.keyboard.press('Escape');
  await invitePage.waitForFunction(()=>document.getElementById('roomJoinModal')?.open===false);
  await invitePage.close();
  console.log('PASS room invite nickname modal');

  for (const item of cases) {
    const page = await browser.newPage({ viewport:{width:item.width,height:item.height}, deviceScaleFactor:1 });
    page.on('console', msg => { if(msg.type()==='error') console.error('[browser '+item.screen+'/'+item.zoom+'] '+msg.text()); });
    page.on('pageerror', error => console.error('[pageerror '+item.screen+'/'+item.zoom+'] '+error.message));

    await page.goto(baseUrl,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForTimeout(250);
    await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove());
    await page.locator('#replaysTabButton').click();
    await page.waitForFunction(()=>document.querySelector('#replays-tab')?.classList.contains('active'));
    await page.waitForSelector('#replayStudioToolbarRow1',{state:'attached'});
    await page.waitForSelector('#replayStudioToolbarRow2',{state:'attached'});
    await page.waitForSelector('#replayStudioControlDock');
    await page.waitForTimeout(150);

    const metrics=await page.evaluate(()=>{
      const rect=selector=>{
        const node=document.querySelector(selector);if(!node)return null;
        const r=node.getBoundingClientRect();
        return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,scrollWidth:node.scrollWidth,clientWidth:node.clientWidth,clientHeight:node.clientHeight};
      };
      const rowCount=items=>{
        const tops=items.filter(item=>item.width>0&&item.height>0).map(item=>item.top).sort((a,b)=>a-b);
        const rows=[];for(const top of tops)if(!rows.some(value=>Math.abs(value-top)<=5))rows.push(top);
        return rows.length;
      };
      const board=document.getElementById('replayBoard');
      const boardRect=board?.getBoundingClientRect();
      const canvasRect=document.getElementById('replayDrawLayer')?.getBoundingClientRect();
      const drawing=[...document.querySelectorAll('#replayStudioDockDrawPanel>.replay-tools-group button,#replayStudioDockDrawPanel>.replay-edit-tools button')]
        .map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};});
      const focus=[...document.querySelectorAll('#replayStudioDockFocusPanel>button[data-focus-shape],#replayStudioDockFocusPanel>label,#replayStudioDockFocusPanel>#replayDeleteAnnotationBtn')]
        .filter(node=>getComputedStyle(node).display!=='none')
        .map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};});
      const core=[...document.querySelectorAll('#replayStudioCoreToolsMount button')]
        .map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};});
      const scoreTeam=selector=>{
        const node=document.querySelector(selector);
        if(!node)return null;
        return {background:getComputedStyle(node).backgroundColor,dot:node.querySelector('.replay-score-dot')?getComputedStyle(node.querySelector('.replay-score-dot')).display:'missing'};
      };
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
        container:rect('.container-replay'),area:rect('.area-replay'),sticky:rect('.bloco-replay'),stickySpacer:rect('.replay-sticky-spacer'),
        panel:rect('#replayStudioAnnotationPanel'),scoreboard:rect('#replayStudioScoreboardRow'),
        scoreCore:rect('#replayStudioScoreboardRow .replay-studio-score-core'),
        barOne:rect('#replayStudioToolbarRow1'),barTwo:rect('#replayStudioToolbarRow2'),
        board:rect('#replayBoard'),fieldPanel:rect('.replay-field-panel'),
        analysis:rect('#replayStudioAnalysisBar'),
        analysisInGif:document.querySelector('#replayStudioAnalysisBar')?.parentElement===document.querySelector('#replayStudioScoreboardRow .replay-gif-controls'),
        analysisTitleVisible:getComputedStyle(document.querySelector('#replayStudioAnalysisBar>strong')).display!=='none',
        analysisButtonRows:rowCount([...document.querySelectorAll('#replayStudioAnalysisButtonsMount button')].map(node=>{const r=node.getBoundingClientRect();return {top:r.top,width:r.width,height:r.height};})),
        saveColorsSameRow:Math.abs(document.querySelector('#replayStudioSaveFrameMount').getBoundingClientRect().top-document.querySelector('#replayStudioScoreColorsMount').getBoundingClientRect().top)<=2,
        timeline:rect('#replayControls'),
        rest:rect('#replayStudioRestMount'),room:rect('.replay-room-sidebar'),
        boardRatio:boardRect?.height?boardRect.width/boardRect.height:0,
        canvasRect:canvasRect?{left:canvasRect.left,top:canvasRect.top,width:canvasRect.width,height:canvasRect.height}:null,
        annotationPoint:annotationPoint(),
        drawingRows:rowCount(drawing),focusRows:rowCount(focus),coreRows:rowCount(core),
        toolbarRowsHidden:['#replayStudioToolbarRow1','#replayStudioToolbarRow2'].every(selector=>getComputedStyle(document.querySelector(selector)).display==='none'),
        analysisButtons:document.querySelectorAll('#replayStudioAnalysisButtonsMount button').length,
        scoreVisible:!!rect('#replayScorebar')?.width,
        timelineVisible:!!rect('#replayTimelineRow')?.height,
        transportVisible:!!rect('.replay-transport')?.height,
        saveFrameInSaveMount:!!document.querySelector('#replayStudioSaveFrameMount #replaySaveFrameBtn'),
        colorsInScoreMount:!!document.querySelector('#replayStudioScoreColorsMount .replay-tool-colors'),
        activateInCore:!!document.querySelector('#replayStudioCoreToolsMount #replayDrawToggle'),
        clearInCore:!!document.querySelector('#replayStudioCoreToolsMount #replayClearDrawBtn'),
        focusShapes:document.querySelectorAll('#replayStudioDockFocusPanel>button[data-focus-shape]').length,
        focusItems:focus.length,
        capture:rect('#replayStudioScoreboardRow .replay-capture-card'),
        gif:rect('#replayStudioScoreboardRow .replay-gif-controls'),
        redBadge:scoreTeam('#replayStudioScorebarMount .replay-score-team.red'),
        blueBadge:scoreTeam('#replayStudioScorebarMount .replay-score-team.blue'),
        maxWidth:board?getComputedStyle(board).maxWidth:null,
        maxHeight:board?getComputedStyle(board).maxHeight:null,
        stickyPosition:getComputedStyle(document.querySelector('.bloco-replay')).position,
        analysisOutsideArea:!document.querySelector('#replayAnalysis')?.closest('.area-replay'),
        visibleButtonSizes:[...document.querySelectorAll('.bloco-replay button:not(.replay-timeline-marker)')].filter(node=>getComputedStyle(node).display!=='none'&&node.getBoundingClientRect().width>0).map(node=>({height:node.getBoundingClientRect().height,fontSize:getComputedStyle(node).fontSize})),
        brushSliderWidths:[...document.querySelectorAll('#replayStudioDockBrushSettingsMount input[type=range]')].map(node=>node.getBoundingClientRect().width),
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
    if(item.width>=1352){
      assert.equal(Math.round(metrics.right.width),340,context+': Room column must be 340px.');
      assert.ok(metrics.left.width>0&&metrics.left.width<=1400+1,context+': Replay field column must fit the existing 1400px desktop maximum.');
      assert.ok(metrics.left.width>metrics.right.width,context+': Replay remains wider than the room column.');
      assert.ok(Math.abs(metrics.room.top-metrics.panel.top)<=2,context+': room starts level with the tactical panel.');
    }else{
      assert.ok(metrics.right.top>=metrics.left.bottom-1,context+': Room stacks below Replay on narrow screens.');
    }
    assert.ok(metrics.panel&&metrics.scoreboard&&metrics.board&&metrics.analysis&&metrics.timeline,context+': Replay regions are missing.');
    assert.equal(metrics.toolbarRowsHidden,true,context+': detached top bars must remain hidden.');
    assert.ok(metrics.panel.top<=metrics.scoreboard.top+1,context+': tactical panel precedes the three-column block.');
    assert.ok(metrics.analysisInGif&&metrics.analysisTitleVisible,context+': the titled Analysis strip must sit inside the right GIF card.');
    assert.ok(metrics.analysis.top>=metrics.gif.top-1&&metrics.analysis.bottom<=metrics.gif.bottom+1,context+': Analysis remains below GIF controls inside the right card.');
    assert.ok(metrics.analysis.bottom<=metrics.board.top+8,context+': the GIF/Analysis card precedes the field.');
    assert.ok(metrics.board.bottom<=metrics.timeline.top+10,context+': transport and timeline follow the field.');
    assert.ok(metrics.panel.width<=metrics.left.width+1&&metrics.scoreboard.width<=metrics.left.width+1,context+': tactical controls and capture block fit the Replay column.');
    assert.ok(Math.abs(metrics.panel.width-metrics.board.width)<=2,context+': tactical panel matches the field width.');
    assert.ok(Math.abs(metrics.scoreboard.width-metrics.board.width)<=2,context+': capture block matches the field width.');
    assert.ok(metrics.board.width<=metrics.left.width+1&&metrics.board.width<=1400+1,context+': field must fit its responsive Replay column and 1400px desktop maximum.');
    assert.ok(metrics.boardRatio>2.04&&metrics.boardRatio<2.06,context+': field keeps its 2.05:1 ratio.');
    assert.equal(metrics.maxWidth,'none',context+': field itself must not have an independent max-width.');
    assert.equal(metrics.maxHeight,'none',context+': field must not have max-height.');
    assert.equal(metrics.stickyPosition,item.width>=1352?'sticky':'static',context+': sticky is active only on desktop landscape.');
    assert.equal(metrics.analysisOutsideArea,true,context+': MVP and gallery stay outside the sticky area.');
    assert.ok(Math.abs(metrics.stickySpacer.height-300)<1||item.width<1352||item.height>=item.width,context+': sticky spacer is 300px on desktop landscape.');
    assert.ok(metrics.visibleButtonSizes.every(button=>Math.abs(button.height-30)<0.5&&button.fontSize==='12px'),context+': visible Replay buttons are 30px high with 12px text.');
    assert.equal(metrics.brushSliderWidths.length,2,context+': both Traço and Borracha sliders remain present.');
    assert.ok(metrics.brushSliderWidths.every(width=>width>0),context+': both brush sliders use the available width.');
    assert.equal(metrics.analysisButtons,3,context+': all three original Analysis buttons remain available.');
    assert.ok(metrics.analysisButtonRows===1||item.width<=560,context+': Analysis buttons remain on one row when space permits.');
    assert.ok(metrics.saveColorsSameRow,context+': Save frame and both colors remain on the same center-card row.');
    assert.equal(metrics.drawingRows,1,context+': Drawing tools remain on one row.');
    assert.equal(metrics.focusShapes,3,context+': all three Focus shapes remain.');
    assert.ok(metrics.focusItems>=6,context+': Focus controls remain available.');
    assert.ok(metrics.capture&&metrics.gif,context+': Capture and GIF remain visible in the scoreboard block.');
    assert.ok(metrics.capture.bottom<=metrics.board.top+1&&metrics.gif.bottom<=metrics.board.top+1,context+': Capture and GIF precede the field, not the timeline.');
    if(item.width>980&&item.width>=item.height){
      assert.ok(Math.abs(metrics.capture.top-metrics.scoreCore.top)<=2&&Math.abs(metrics.gif.top-metrics.scoreCore.top)<=2,
        context+': Capture, score and GIF cards align in three columns.');
      assert.ok(Math.abs(metrics.capture.height-metrics.scoreCore.height)<=2&&Math.abs(metrics.gif.height-metrics.scoreCore.height)<=2,
        context+': Capture and GIF cards stretch to the center block height.');
    }else if(item.width<=560){
      assert.ok(metrics.capture.bottom<=metrics.scoreCore.top+8&&metrics.scoreCore.bottom<=metrics.gif.top+8,
        context+': Capture, score and GIF cards stack without overlap on very narrow screens.');
    }else{
      assert.ok(Math.abs(metrics.capture.top-metrics.gif.top)<=2,
        context+': Capture and GIF cards share the first responsive row.');
      assert.ok(metrics.capture.bottom<=metrics.scoreCore.top+8&&metrics.gif.bottom<=metrics.scoreCore.top+8,
        context+': the center score card wraps below Capture and GIF on portrait/narrow screens.');
    }
    assert.ok(metrics.scoreVisible&&metrics.timelineVisible&&metrics.transportVisible,context+': score, transport and timeline are visible.');
    assert.ok(metrics.saveFrameInSaveMount&&metrics.colorsInScoreMount,context+': Save frame and colors occupy the top of the center card.');
    assert.ok(metrics.activateInCore&&metrics.clearInCore,context+': activate and clear controls remain in the center quick-tool row.');
    assert.ok(metrics.redBadge&&metrics.blueBadge,context+': RED and BLUE badges remain visible.');
    assert.ok(metrics.redBadge.dot==='none'&&metrics.blueBadge.dot==='none',context+': RED and BLUE badges have no colored dot.');
    assert.ok(metrics.roomOverflow.length===0,context+': room controls are not clipped: '+metrics.roomOverflow.join(', '));

    if(item.screen===1920&&item.zoom===100){

      assert.ok(metrics.board.width<=1400+1&&Math.abs(metrics.board.width-metrics.left.width)<=2,
        context+': field fills the existing responsive Replay column without changing its 1400px maximum.');
      assert.ok(Math.abs((metrics.board.left+metrics.board.width/2)-(metrics.left.left+metrics.left.width/2))<=2,
        context+': field stays centered in the Replay column.');
      assert.ok(Math.abs(metrics.canvasRect.width-metrics.board.clientWidth)<=1,context+': drawing canvas exactly covers the field content width.');
      assert.ok(Math.abs(metrics.canvasRect.height-metrics.board.clientHeight)<=1,context+': drawing canvas exactly covers the field content height.');
      assert.ok(metrics.annotationPoint&&metrics.annotationPoint.dx<1&&metrics.annotationPoint.dy<1,
        context+': drawing coordinates stay aligned after field scaling.');
    }

    await page.screenshot({path:outputDir+'/'+item.screen+'px-'+item.zoom+'zoom.png',fullPage:true});

    if(item.screen===1920&&item.zoom===100){
      for(const sample of replaySamples){
        await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
        await page.locator('#hbr2FileInput').setInputFiles(sample);
        await page.waitForFunction(name=>document.getElementById('replayFileMeta')?.textContent.startsWith(name),
          sample.split('/').pop(),{timeout:120000});
        await page.waitForFunction(()=>window.hbr2BoardReplay?.analysis?.playerEntries,null,{timeout:120000});
        await page.waitForFunction(()=>{
          const panel=document.getElementById('replayStudioAnnotationPanel');
          const bar=document.getElementById('replayStudioAnalysisBar');
          return bar&&Math.abs(bar.getBoundingClientRect().top)<40;
        },null,{timeout:20000});
        const state=await page.evaluate(()=>({
          entries:window.hbr2BoardReplay.analysis.playerEntries||[],
          matches:window.hbr2BoardReplay.analysis.matches||[],
          players:(window.hbr2BoardReplay.replayPlayers||[]).map(player=>({id:String(player.replayId),team:player.team})),
          follow:[...document.querySelectorAll('#replayFollowTarget option')].slice(2).map(option=>option.value),
          fieldWidth:document.getElementById('replayBoard').getBoundingClientRect().width,
          fieldRatio:document.getElementById('replayBoard').getBoundingClientRect().width/document.getElementById('replayBoard').getBoundingClientRect().height
        }));
        const expected=selectActiveReplayPlayers(state.entries,state.matches);
        const expectedIds=expected.map(entry=>String(entry.id)).sort();
        const actualIds=state.players.map(player=>String(player.id)).sort();
        assert.deepEqual(actualIds,expectedIds,sample+': markers only include actual on-field participants.');
        assert.deepEqual(state.follow.slice().sort(),expectedIds,sample+': camera-follow excludes spectators and unused substitutes.');
        assert.ok(state.players.every(player=>player.team==='red'||player.team==='blue'),sample+': followed players must have a playing team.');
        assert.ok(state.fieldWidth<=1400+1,sample+': loaded field remains inside its 1400px desktop maximum.');
        assert.ok(state.fieldRatio>2.04&&state.fieldRatio<2.06,sample+': loaded field preserves its aspect ratio.');
        if(sample===replaySamples[0]){
          await page.locator('#replayPassLinesToggle').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.replayPassLines===true);
          await page.locator('#replayShotLaneToggle').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.replayShotLane===true);
          await page.locator('#replayShotDrawToggle').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationMode==='shot'&&window.hbr2BoardReplay?.annotationEnabled===true);
          const boardLocator=page.locator('#replayBoard');
          await boardLocator.scrollIntoViewIfNeeded();
          await page.waitForTimeout(100);
          const field=await boardLocator.boundingBox();
          assert.ok(field&&field.width>0&&field.height>0,sample+': replay field must be available for shot-lane drawing.');
          assert.ok(field.y>=0&&field.y+field.height<=await page.evaluate(()=>window.innerHeight)+2,
            sample+': replay field must be inside the viewport before testing mouse drawing: '+JSON.stringify(field));
          const start={x:field.x+field.width*.38,y:field.y+field.height*.58};
          const end={x:field.x+field.width*.53,y:field.y+field.height*.45};
          await page.mouse.move(start.x,start.y);
          await page.mouse.down();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationDrawing===true,{timeout:5000});
          await page.mouse.move(end.x,end.y,{steps:8});
          await page.mouse.up();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationObjects?.some(item=>item.type==='shot'),{timeout:10000});
          const analysisState=await page.evaluate(()=>({
            pass:window.hbr2BoardReplay.replayPassLines,
            lane:window.hbr2BoardReplay.replayShotLane,
            shot:window.hbr2BoardReplay.annotationObjects.some(item=>item.type==='shot')
          }));
          assert.deepEqual(analysisState,{pass:true,lane:true,shot:true},sample+': all three Analysis controls must keep their original behavior and draw shot trajectories on the field.');
          console.log('PASS Analysis buttons retain their behavior and shot drawing works on the field.');

          const attached=await page.evaluate(()=>{
            const replay=window.hbr2BoardReplay,player=replay.replayPlayers.find(item=>!item.el.hidden&&item.team==='red');
            const rect=player.el.getBoundingClientRect();return{id:String(player.replayId),x:rect.left+rect.width/2,y:rect.top+rect.height/2};
          });
          const attachedLine=await page.evaluate(({start,end})=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController;
            controller.setTool('line');
            const event=(x,y)=>({button:0,clientX:x,clientY:y,pointerId:1,preventDefault(){}});
            controller.start(event(start.x,start.y));
            const drawingStarted=replay.annotationDrawing;
            controller.move(event(end.x,end.y));controller.end(event(end.x,end.y));
            const annotation=replay.annotationObjects.find(item=>item.attachedPlayerId);
            return {drawingStarted,mode:replay.annotationMode,annotation:annotation?{id:annotation.id,attachedPlayerId:annotation.attachedPlayerId,type:annotation.type}:null};
          },{start:{x:attached.x,y:attached.y},end:{x:attached.x+Math.min(130,field.width*.18),y:attached.y+Math.min(55,field.height*.12)}});
          assert.equal(attachedLine.drawingStarted,true,'drawing must begin when the line starts on a player');
          assert.equal(attachedLine.mode,'line');
          assert.equal(attachedLine.annotation?.attachedPlayerId,attached.id,'the new line must stay attached to the player it starts on');
          await page.waitForFunction(id=>window.hbr2BoardReplay?.annotationObjects?.some(item=>item.attachedPlayerId===id),attached.id,{timeout:10000});
          const routeEdit=await page.evaluate(({id,lineId})=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController;
            const owner=replay.replayPlayers.find(item=>String(item.replayId)===id);
            const line=replay.annotationObjects.find(item=>item.id===lineId);
            const start=controller.targetWorld(owner),halfX=Number(replay.scale.halfX)||420,halfY=Number(replay.scale.halfY)||200;
            const direction=start.x>0?-1:1;
            const end={x:Math.max(-halfX+75,Math.min(halfX-75,start.x+direction*145)),
              y:Math.max(-halfY+65,Math.min(halfY-65,start.y+85))};
            const middle={x:(start.x+end.x)/2,y:(start.y+end.y)/2};
            const originalPlayers=replay.replayPlayers;
            const blocker={replayId:'e2e-auto-detour-blocker',name:'Obstacle de teste',team:owner.team==='red'?'blue':'red',
              radiusUnits:18,worldPosition:middle,x:owner.x,y:owner.y,el:{hidden:false}};
            replay.replayPlayers=[...originalPlayers,blocker];
            const route=controller.buildAutoRoute({type:'line',attachedPlayerId:id,p1:start,p2:end});
            replay.replayPlayers=originalPlayers;
            if(!route||route.length<3)return{count:route?.length||0,started:false,moved:false};
            line.p2=end;line.routePoints=route;controller.selectedId=line.id;replay.annotationMode='select';controller.render();
            const handle=controller.screen(route[1]),board=replay.replayBoard.getBoundingClientRect();
            const event=(x,y)=>({button:0,clientX:board.left+x,clientY:board.top+y,pointerId:21,preventDefault(){}});
            const before={...line.routePoints[1]},startEvent=event(handle.x,handle.y);
            controller.start(startEvent);const started=controller.draft?.type==='route-point-edit';
            controller.move(event(handle.x+24,handle.y+18));controller.end(event(handle.x+24,handle.y+18));
            const after=line.routePoints[1];
            return{count:route.length,started,moved:Math.hypot(after.x-before.x,after.y-before.y)>5,routePoints:line.routePoints.length};
          },{id:attached.id,lineId:attachedLine.annotation.id});
          assert.ok(routeEdit.count>=3,'an attached line must automatically route around a player-sized obstacle');
          assert.equal(routeEdit.started,true,'Select/Move must grab the blue automatic detour handle');
          assert.equal(routeEdit.moved,true,'the user must be able to drag a detour point to correct the automatic route');
          const originalPosition=await page.evaluate(id=>{const p=window.hbr2BoardReplay.replayPlayers.find(item=>String(item.replayId)===id);return{x:p.x,y:p.y};},attached.id);
          await page.locator('#replayPlayPlanBtn').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationController?.plannedPlay?.completed===true,{timeout:15000});
          const played=await page.evaluate(id=>{
            const replay=window.hbr2BoardReplay,p=replay.replayPlayers.find(item=>String(item.replayId)===id);
            const samples=replay.replayCapture?.steps||[];
            const positions=samples.map(step=>step.positions?.find(item=>item.id===id)).filter(Boolean);
            return {position:{x:p.x,y:p.y},uniquePositions:new Set(positions.map(item=>item.x.toFixed(4)+','+item.y.toFixed(4))).size,captureCount:samples.length};
          },attached.id);
          assert.ok(Math.hypot(played.position.x-originalPosition.x,played.position.y-originalPosition.y)>.01,'planned play must move the attached player inside Replay');
          assert.ok(played.uniquePositions>=3&&played.captureCount>=3,'GIF capture must retain changing player positions during the planned play');
          await page.locator('#replayStopPlanBtn').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationController?.plannedPlay===null);
          const restored=await page.evaluate(id=>{const p=window.hbr2BoardReplay.replayPlayers.find(item=>String(item.replayId)===id);return{x:p.x,y:p.y};},attached.id);
          assert.ok(Math.abs(restored.x-originalPosition.x)<.002&&Math.abs(restored.y-originalPosition.y)<.002,'Stop must restore the original Replay positions');
          const moveReset=await page.evaluate(id=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController,player=replay.replayPlayers.find(item=>String(item.replayId)===id);
            const event=(button,x,y)=>({button,clientX:x,clientY:y,pointerId:2,preventDefault(){}});
            const rect=player.el.getBoundingClientRect(),start={x:rect.left+rect.width/2,y:rect.top+rect.height/2},end={x:start.x+65,y:start.y+24};
            const before={x:player.x,y:player.y};controller.setTool('grab');controller.start(event(0,start.x,start.y));controller.move(event(0,end.x,end.y));controller.end(event(0,end.x,end.y));
            const moved={x:player.x,y:player.y};
            const moveAnnotation=replay.annotationObjects.find(item=>item.type==='move'&&String(item.playerId)===id);
            const originalPlayers=replay.replayPlayers,origin=moveAnnotation?.origin,dest=moveAnnotation?.dest;
            let routeCount=0;
            if(origin&&dest){
              const middle={x:(origin.x+dest.x)/2,y:(origin.y+dest.y)/2};
              const blocker={replayId:'e2e-mover-route-blocker',team:player.team==='red'?'blue':'red',radiusUnits:18,
                worldPosition:middle,x:player.x,y:player.y,el:{hidden:false}};
              replay.replayPlayers=[...originalPlayers,blocker];
              const route=controller.buildAutoRoute(moveAnnotation);replay.replayPlayers=originalPlayers;
              if(route&&route.length>2){moveAnnotation.routePoints=route;routeCount=route.length;}
            }
            const afterRect=player.el.getBoundingClientRect();
            controller.start(event(2,afterRect.left+afterRect.width/2,afterRect.top+afterRect.height/2));
            return {before,moved,restored:{x:player.x,y:player.y},routeCount};
          },attached.id);
          assert.ok(Math.hypot(moveReset.moved.x-moveReset.before.x,moveReset.moved.y-moveReset.before.y)>.01,'Mover must reposition the player');
          assert.ok(Math.abs(moveReset.restored.x-moveReset.before.x)<.002&&Math.abs(moveReset.restored.y-moveReset.before.y)<.002,'Mover right-click must restore the original player position');
          assert.ok(moveReset.routeCount>=3,'Mover trajectories must receive an editable detour when another player blocks the route');

          const shadowResult=await page.evaluate(id=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController,player=replay.replayPlayers.find(item=>String(item.replayId)===id);
            const event=(button,x,y)=>({button,clientX:x,clientY:y,pointerId:3,preventDefault(){}});
            const rect=player.el.getBoundingClientRect(),start={x:rect.left+rect.width/2,y:rect.top+rect.height/2},end={x:start.x+220,y:start.y+70};
            controller.setTool('shadow');controller.start(event(0,start.x,start.y));controller.move(event(0,end.x,end.y));controller.end(event(0,end.x,end.y));
            const shadow=replay.annotationObjects.find(item=>item.type==='shadow');if(!shadow)return {created:false};
            const midpoint={x:(shadow.origin.x+shadow.dest.x)/2,y:(shadow.origin.y+shadow.dest.y)/2};
            const board=replay.replayBoard.getBoundingClientRect(),screen=controller.screen(midpoint);
            const click={x:board.left+screen.x,y:board.top+screen.y};
            const before={origin:{...shadow.origin},dest:{...shadow.dest}};
            controller.start(event(0,click.x,click.y));const editable=replay.annotationDrawing;
            controller.move(event(0,click.x+22,click.y+12));controller.end(event(0,click.x+22,click.y+12));
            const after=replay.annotationObjects.find(item=>item.id===shadow.id);
            const moved=Boolean(after&&(Math.abs(after.origin.x-before.origin.x)+Math.abs(after.origin.y-before.origin.y)+Math.abs(after.dest.x-before.dest.x)+Math.abs(after.dest.y-before.dest.y))>.1);
            const newMid={x:(after.origin.x+after.dest.x)/2,y:(after.origin.y+after.dest.y)/2},newScreen=controller.screen(newMid);
            controller.start(event(2,board.left+newScreen.x,board.top+newScreen.y));
            return {created:true,editable,moved,deleted:!replay.annotationObjects.some(item=>item.id===shadow.id)};
          },attached.id);
          assert.equal(shadowResult.created,true,'Shadow tool must create its own line');
          assert.equal(shadowResult.editable,true,'Shadow tool itself must be able to grab its own line');
          assert.equal(shadowResult.moved,true,'Shadow line must move when adjusted');
          assert.equal(shadowResult.deleted,true,'Shadow right-click must delete the markup');

          assert.equal(await page.locator('[data-replay-tool="ghost"]').count(),0,'the Fog tool must no longer be displayed');
          assert.equal(await page.locator('#replayStudioCoreToolsMount [data-replay-tool="ball"]').isVisible(),true,'the dedicated Bola tool must be visible in the core row');
          assert.equal(await page.locator('#replayStageAddBtn').isVisible(),true,'the stage controls must survive the dock reparenting');

          const stageSetup=await page.evaluate(attachedId=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController;
            replay.stopReplayCapture();
            const red=replay.replayPlayers.find(player=>String(player.replayId)===attachedId&&!player.el.hidden);
            const blue=replay.replayPlayers.find(player=>player.team==='blue'&&!player.el.hidden&&String(player.replayId)!==attachedId);
            const ball=replay.ballPlayer&&!replay.ballPlayer.el?.hidden?replay.ballPlayer:null;
            const targets=[red,blue,ball].filter(Boolean);
            replay.replayActiveStage=2;replay.replayStageDurationMs=1000;
            const created=[];
            targets.forEach((target,index)=>{
              const start=controller.targetWorld(target),halfX=Number(replay.scale.halfX)||420,halfY=Number(replay.scale.halfY)||200;
              const direction=target.team==='blue'?-1:1;
              const end={x:Math.max(-halfX+35,Math.min(halfX-35,start.x+direction*(80+index*12))),
                y:Math.max(-halfY+35,Math.min(halfY-35,start.y+(index%2?55:-55)))};
              const action=controller.make('line',{attachedPlayerId:String(target.replayId),playerName:target.name||'Bola',
                p1:start,p2:end,color:target.isBall?'#ffffff':target.team==='red'?'#ff7777':'#78b7ff'});
              controller.add(action);created.push(String(target.replayId));
            });
            controller.syncStageUi();
            controller.playPlannedPlay();
            const stages=controller.plannedPlay.stages;
            const actorA=String(red.replayId);
            const previous=stages[0].paths.find(path=>String(path.target.replayId)===actorA);
            const next=stages[1]?.paths.find(path=>String(path.target.replayId)===actorA);
            const chainDistance=previous&&next?Math.hypot(
              previous.points.at(-1).x-next.points[0].x,previous.points.at(-1).y-next.points[0].y):Infinity;
            return{actorIds:created,ballIncluded:Boolean(ball),stageCount:stages.length,stageTwoPathCount:stages[1]?.paths.length||0,chainDistance};
          },attached.id);
          assert.equal(stageSetup.stageCount>=2,true,'the planned play must be divided into ordered stages');
          assert.ok(stageSetup.stageTwoPathCount>=2,'two or more participants must be allowed to move in the same stage');
          if(stageSetup.ballIncluded)assert.ok(stageSetup.stageTwoPathCount>=3,'the ball must be able to move simultaneously with two players');
          assert.ok(stageSetup.chainDistance<.01,'a player in the next stage must continue from their previous endpoint');
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationController?.plannedPlay?.completed===true,{timeout:15000});
          const simultaneous=await page.evaluate(actorIds=>{
            const steps=window.hbr2BoardReplay.replayCapture?.steps||[];
            const baseline=steps.filter(step=>step.capturedAt<=3000).slice(-1)[0];
            const inSecondStage=steps.filter(step=>step.capturedAt>=3150&&step.capturedAt<3900);
            if(!baseline)return{ok:false,reason:'missing baseline'};
            return{ok:inSecondStage.some(step=>actorIds.every(id=>{
              const before=baseline.positions?.find(position=>position.id===id),after=step.positions?.find(position=>position.id===id);
              return before&&after&&Math.hypot(after.x-before.x,after.y-before.y)>.00005;
            })),samples:inSecondStage.length};
          },stageSetup.actorIds);
          assert.equal(simultaneous.ok,true,'the GIF capture must contain frames where all actors in one stage are moving together');
          assert.ok(simultaneous.samples>=2,'simultaneous movement must be sampled repeatedly for a smooth GIF');
          await page.locator('#replayStopPlanBtn').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.annotationController?.plannedPlay===null);
          await page.evaluate(()=>window.hbr2BoardReplay.stopReplayCapture());

          const ballToolResult=await page.evaluate(()=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController,ball=replay.ballPlayer;
            if(!ball||ball.el?.hidden)return{hasBall:false};
            const rect=ball.el.getBoundingClientRect(),center={x:rect.left+rect.width/2,y:rect.top+rect.height/2};
            const event=(button,x,y)=>({button,clientX:x,clientY:y,pointerId:44,preventDefault(){}});
            const before={x:ball.x,y:ball.y};
            const moverTarget=controller.targetAt(center,'players');
            const moverRejected=!moverTarget?.isBall;
            controller.setTool('ball');controller.start(event(0,center.x,center.y));
            const ballStarted=replay.annotationDrawing;
            controller.move(event(0,center.x+52,center.y+22));controller.end(event(0,center.x+52,center.y+22));
            const move= replay.annotationObjects.filter(item=>item.type==='move'&&item.isBall&&String(item.playerId)===String(ball.replayId)).slice(-1)[0];
            const moved=Math.hypot(ball.x-before.x,ball.y-before.y)>.001;
            controller.setTool('ball');
            const movedRect=ball.el.getBoundingClientRect();
            controller.start(event(2,movedRect.left+movedRect.width/2,movedRect.top+movedRect.height/2));
            const restored=Math.abs(ball.x-before.x)<.002&&Math.abs(ball.y-before.y)<.002;
            return{hasBall:true,moverRejected,ballStarted,moved,storedAsBall:Boolean(move?.isBall),restored};
          });
          if(ballToolResult.hasBall){
            assert.equal(ballToolResult.moverRejected,true,'Mover must not select or reposition the ball');
            assert.equal(ballToolResult.ballStarted,true,'Bola must start a drag on the ball');
            assert.equal(ballToolResult.moved,true,'Bola must reposition the ball');
            assert.equal(ballToolResult.storedAsBall,true,'the saved movement must target the ball only');
            assert.equal(ballToolResult.restored,true,'Bola right-click must restore its prior position without using Mover');
          }

          await page.evaluate(()=>{
            const replay=window.hbr2BoardReplay,seconds=(Number(replay.frames[0]?.tick)||0)/60;
            replay.stopReplayCapture();
            document.getElementById('replayLoopStartTime').value=replay.formatTime(seconds);
          });
          await page.locator('#replayLoopSeekBtn').click();
          await page.waitForFunction(()=>{
            const replay=window.hbr2BoardReplay,recording=replay?.captureSegmentRecording;
            return recording&&replay.isPlaying&&replay.frameCursor>recording.startFrame+3;
          },{timeout:15000});
          await page.locator('#replayLoopCaptureBtn').click();
          await page.waitForFunction(()=>window.hbr2BoardReplay?.replayCaptureSegments?.length===1,{timeout:10000});
          const savedSegment=await page.evaluate(()=>{
            const replay=window.hbr2BoardReplay,segment=replay.replayCaptureSegments[0];
            return{start:segment.startFrame,end:segment.endFrame,selected:replay.activeReplaySegmentId===segment.id,
              loopEnabled:replay.replayLoop.enabled,list:document.getElementById('replayCaptureSegmentList')?.innerText||''};
          });
          assert.ok(savedSegment.end>savedSegment.start,'Parar must save a segment with a start and an end frame');
          assert.equal(savedSegment.selected,true,'the new segment must become the active editable capture');
          assert.equal(savedSegment.loopEnabled,true,'the captured segment must remain selected as the drawing interval');
          assert.match(savedSegment.list,/→/,'the captured time range must appear below the Capture controls');
          await page.locator('#replayCaptureSegmentList .replay-jump-bookmark').click();
          const pinnedAction=await page.evaluate(()=>{
            const replay=window.hbr2BoardReplay,controller=replay.annotationController,player=replay.replayPlayers.find(item=>!item.el.hidden);
            const origin=controller.targetWorld(player),end={x:origin.x+35,y:origin.y+25};
            const action=controller.make('line',{attachedPlayerId:String(player.replayId),p1:origin,p2:end});
            controller.add(action);
            const segment=replay.replayCaptureSegments.find(item=>item.id===replay.activeReplaySegmentId);
            return{start:action.loopStartFrame,end:action.loopEndFrame,expectedStart:segment.startFrame,expectedEnd:segment.endFrame};
          });
          assert.equal(pinnedAction.start,pinnedAction.expectedStart,'new drawings must stay attached to the selected capture start');
          assert.equal(pinnedAction.end,pinnedAction.expectedEnd,'new drawings must stay visible through the selected capture end');

          const replayFrameBeforeGif=await page.evaluate(()=>window.hbr2BoardReplay.frameCursor);
          await page.evaluate(async()=>{
            const encoded='R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=';
            const bytes=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
            await window.hbr2BoardReplay.openReplayGif(new Blob([bytes],{type:'image/gif'}),{name:'GIF de teste'});
          });
          assert.equal(await page.locator('#replayGifStageReturnBtn').isVisible(),true,'GIF mode must expose its return button above the image');
          assert.equal(await page.locator('#replayPlayPlanBtn').isVisible(),false,'planned-play controls must not cover the GIF viewer or its return action');
          assert.equal(await page.locator('#replayStopPlanBtn').isVisible(),false,'the Stop control must also disappear while the GIF viewer is open');
          await page.locator('#replayGifStageReturnBtn').click();
          await page.waitForFunction(()=>!window.hbr2BoardReplay?.replayGifMode);
          assert.equal(await page.evaluate(()=>window.hbr2BoardReplay.frameCursor),replayFrameBeforeGif,'returning from GIF must restore the same HBR2 frame');
          assert.equal(await page.locator('#replayPlayPlanBtn').isVisible(),true,'returning from GIF must restore the Jogada button in the analysis row');

          await page.evaluate(()=>window.hbr2BoardReplay.stopReplayCapture());
          console.log('PASS attached line, planned-play movement, GIF capture, Stop restore, Mover reset and Shadow edit/delete.');
        }
        console.log('PASS active roster '+sample+': '+expected.length+' active / '+(state.entries.length-expected.length)+' lobby-only entries.');
        if(sample===replaySamples[0]){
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
