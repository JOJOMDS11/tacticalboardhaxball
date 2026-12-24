import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const outputDir = 'artifacts/room-layout';
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const hostContext = await browser.newContext({ viewport: { width: 1680, height: 1050 } });
const guestContext = await browser.newContext({ viewport: { width: 1680, height: 1050 } });
const host = await hostContext.newPage();
const guest = await guestContext.newPage();
const pageErrors = [];
for (const [label, page] of [['host', host], ['guest', guest]]) {
  page.on('pageerror', error => {
    // Chromium can reject the optional keyboard layout API in a headless page;
    // this browser permission-policy warning is unrelated to the room UI.
    if (/getLayoutMap\(\) must be called from a top-level browsing context or allowed by the permission policy/.test(error.message)) {
      console.warn('[known browser policy ' + label + '] ' + error.message);
      return;
    }
    pageErrors.push(label + ': ' + error.stack);
    console.error('[pageerror ' + label + '] ' + error.stack);
  });
}

async function openReplay(page, name) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  // The page opens the What's New dialog 650ms after initialization. Let it
  // open while still attached, then close/remove it before interacting.
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const dialog = document.querySelector('#replayWhatsNewDialog');
    if (dialog?.open) dialog.close();
    dialog?.remove();
  });
  await page.locator('#replaysTabButton').click();
  await page.waitForFunction(() => document.querySelector('#replays-tab')?.classList.contains('active'));
  await page.waitForSelector('#replayStudioControlDock');
  await page.waitForSelector('#replayStudioRoomMount .replay-room-sidebar');
  await page.waitForTimeout(150);
  await page.locator('#roomNameInput').fill(name);
}

async function roomSnapshot(page) {
  return page.evaluate(() => ({
    count: document.querySelector('#roomParticipantCount')?.textContent,
    names: [...document.querySelectorAll('#roomParticipants li .room-member-select strong')].map(node => node.textContent),
    connected: document.querySelector('#collaborationDock')?.classList.contains('is-connected') || false
  }));
}

async function sendMessage(page, message) {
  await page.locator('#roomMessageInput').fill(message);
  await page.locator('#sendRoomMessageButton').click();
}

try {
  // Two independent browser contexts represent two real room members.
  await Promise.all([openReplay(host, 'Host E2E'), openReplay(guest, 'Guest E2E')]);
  await host.locator('#createRoomButton').waitFor({ state: 'visible' });
  await host.locator('#createRoomButton').click();
  await host.waitForFunction(() => {
    const panel = document.querySelector('#activeRoomPanel');
    const status = document.querySelector('#roomStatus');
    return panel && !panel.hidden || Boolean(status?.classList.contains('error'));
  }, null, { timeout: 15000 });
  const createStatus = await host.locator('#roomStatus').textContent();
  if (await host.locator('#activeRoomPanel').evaluate(node => node.hidden)) {
    throw new Error('Could not create the test room: ' + createStatus);
  }
  await host.waitForFunction(() => document.querySelector('#roomCodeText')?.textContent?.trim().length === 12);
  const roomCode = (await host.locator('#roomCodeText').textContent()).trim();
  assert.equal(roomCode.length, 12, 'the host must receive a 12-character room code');

  await guest.locator('#roomCodeInput').fill(roomCode);
  await guest.locator('#joinRoomButton').click();
  await guest.locator('#roomJoinModal').waitFor({ state: 'visible' });
  assert.equal(await guest.locator('#roomJoinCode').inputValue(), roomCode,
    'the room code must be prefilled in the custom join modal');
  assert.equal(await guest.locator('#roomJoinNick').inputValue(), 'Guest E2E',
    'the nick already entered for the guest must be prefilled');
  await guest.locator('#roomJoinNick').press('Enter');
  await Promise.all([
    host.waitForFunction(() => document.querySelector('#roomParticipantCount')?.textContent === '2/10'),
    guest.waitForFunction(() => document.querySelector('#roomParticipantCount')?.textContent === '2/10')
  ]);

  // Landscape structure: invitation controls, compact participants, chat, then support.
  const hostState = await roomSnapshot(host);
  const guestState = await roomSnapshot(guest);
  assert.equal(hostState.connected, true);
  assert.equal(guestState.connected, true);
  assert.ok(hostState.names.includes('Host E2E') && hostState.names.includes('Guest E2E'));
  assert.equal(await host.locator('#createRoomButton').isVisible(), false,
    'Create must disappear after entering a room');
  assert.equal(await host.locator('#joinRoomButton').isVisible(), false,
    'Join must disappear after entering a room');
  assert.equal(await host.locator('#copyRoomInviteButton').isVisible(), true);
  assert.equal(await host.locator('#leaveRoomButton').isVisible(), true);
  assert.equal(await host.locator('#roomInviteLink').evaluate(node => getComputedStyle(node).display), 'none',
    'the long invite URL must not expand the compact room header');

  const landscapeOrder = await host.evaluate(() => {
    const invite = document.querySelector('.room-invite-row').getBoundingClientRect();
    const info = document.querySelector('.room-info-panel').getBoundingClientRect();
    const participants = document.querySelector('.room-participants-panel').getBoundingClientRect();
    const chat = document.querySelector('#roomChatPanel').getBoundingClientRect();
    const field = document.querySelector('#replayBoard').getBoundingClientRect();
    const timeline = document.querySelector('#replayTimelineMount').getBoundingClientRect();
    const support = document.querySelector('.replay-donation-panel').getBoundingClientRect();
    return {
      inviteTop: invite.top,
      participantsTop: participants.top,
      infoBottom: info.bottom,
      chatTop: chat.top,
      chatBottom: chat.bottom,
      fieldTop: field.top,
      fieldBottom: field.bottom,
      timelineBottom: timeline.bottom,
      supportTop: support.top,
      chatHeight: chat.height,
      composer: document.querySelector('#roomMessageInput').getBoundingClientRect().height
    };
  });
  assert.ok(landscapeOrder.inviteTop <= landscapeOrder.participantsTop, 'room code and actions must precede participants');
  assert.ok(landscapeOrder.participantsTop < landscapeOrder.chatTop, 'participants must remain above the chat');
  assert.ok(Math.abs(landscapeOrder.infoBottom-landscapeOrder.chatTop)<=2, 'the info strip must finish at the aligned chat start');
  assert.ok(Math.abs(landscapeOrder.chatTop-landscapeOrder.fieldTop)<=2, 'chat top must align with the field top');
  assert.ok(Math.abs(landscapeOrder.chatBottom-landscapeOrder.fieldBottom)<=2, 'chat composer edge must align with the field base without extending to the timeline');
  assert.ok(landscapeOrder.chatHeight >= 180, 'chat must use the full field height');
  assert.ok(landscapeOrder.composer >= 28, 'the message composer must remain visible');
  assert.ok(landscapeOrder.chatBottom <= landscapeOrder.supportTop + 1, 'Apoie must remain after the chat');

  await sendMessage(host, 'Mensagem compacta de teste');
  await guest.waitForFunction(() =>
    [...document.querySelectorAll('#roomMessages .room-message')].some(node => node.textContent.includes('Mensagem compacta de teste'))
  );
  const compactMessage = await guest.locator('#roomMessages .room-message').last().evaluate(node => {
    const name = node.querySelector('.room-message-author');
    const text = node.querySelector('.room-message-bubble');
    return {
      nameDisplay: getComputedStyle(name).display,
      textDisplay: getComputedStyle(text).display,
      sameLine: (() => { const a=name.getBoundingClientRect(),b=text.getBoundingClientRect(); return a.top < b.bottom && b.top < a.bottom; })(),
      atBottom: Math.abs(node.parentElement.scrollHeight - node.parentElement.clientHeight - node.parentElement.scrollTop) <= 2
    };
  });
  assert.equal(compactMessage.nameDisplay, 'block');
  assert.equal(compactMessage.textDisplay, 'block');
  assert.equal(compactMessage.sameLine, true, 'chat author and text must share a compact line');
  assert.equal(compactMessage.atBottom, true, 'chat must automatically scroll to the last message');

  // Host-only participant controls render directly below the selected guest row.
  const guestRow = host.locator('#roomParticipants li').nth(1);
  await guestRow.locator('.room-member-select').click();
  await guestRow.locator('#roomMemberPermissionPanel').waitFor({ state: 'visible' });
  const permissionStyles = await guestRow.locator('#roomMemberPermissionPanel').evaluate(panel => {
    const row = panel.closest('.room-member-row');
    const actions = panel.querySelector('.room-permission-actions');
    const style = selector => {
      const node = panel.querySelector(selector);
      const css = getComputedStyle(node);
      return { height: node.getBoundingClientRect().height, background: css.backgroundColor, radius: css.borderRadius };
    };
    const select=row.querySelector('.room-member-select').getBoundingClientRect();
    const panelRect=panel.getBoundingClientRect(),rowRect=row.getBoundingClientRect();
    const actionButtons=[...panel.querySelectorAll('.room-permission-actions button')].map(node=>node.getBoundingClientRect());
    return {
      isInsideSelectedRow: panel.parentElement === row,
      permissionTop: panelRect.top,
      participantBottom: select.bottom,
      permissionWidth: panelRect.width,
      rowWidth: rowRect.width,
      buttonsStayInside: actionButtons.every(rect=>rect.left>=panelRect.left-1&&rect.right<=panelRect.right+1),
      buttonsStayVisible: actionButtons.every(rect=>rect.top>=panelRect.top-1&&rect.bottom<=document.querySelector('#roomParticipants').getBoundingClientRect().bottom+1),
      participantListScrollHeight:document.querySelector('#roomParticipants').scrollHeight,
      participantListClientHeight:document.querySelector('#roomParticipants').clientHeight,
      participantListOverflow:getComputedStyle(document.querySelector('#roomParticipants')).overflowY,
      actionGap: getComputedStyle(actions).gap,
      allow: style('.room-permission-toggle'),
      clear: style('.room-clear-member-drawings'),
      kick: style('.room-kick-member')
    };
  });
  assert.equal(permissionStyles.isInsideSelectedRow, true, 'permissions must open directly below the clicked participant');
  assert.ok(permissionStyles.permissionTop>=permissionStyles.participantBottom-1,'permission panel must be physically below the clicked participant row');
  assert.ok(permissionStyles.permissionWidth>=permissionStyles.rowWidth-2,'permission panel must use the full selected participant row width');
  assert.equal(permissionStyles.buttonsStayInside,true,'all permission buttons must remain fully visible inside the selected row');
  assert.equal(permissionStyles.buttonsStayVisible,true,'all permission actions must remain visible inside the participant list scroll area');
  assert.equal(permissionStyles.participantListOverflow,'auto','many participants must scroll inside their own list instead of pushing the chat');
  assert.equal(permissionStyles.actionGap, '6px');
  assert.equal(permissionStyles.allow.height, 30);
  assert.equal(permissionStyles.clear.height, 30);
  assert.equal(permissionStyles.kick.height, 30);
  const rgb = value => value.match(/\d+/g).slice(0,3).map(Number);
  const [allowR,allowG,allowB]=rgb(permissionStyles.allow.background);
  const [clearR,clearG,clearB]=rgb(permissionStyles.clear.background);
  const [kickR,kickG,kickB]=rgb(permissionStyles.kick.background);
  assert.ok(allowR>allowG*1.5&&allowB>allowG*1.5,'Allow must be purple');
  assert.ok(Math.max(clearR,clearG,clearB)-Math.min(clearR,clearG,clearB)<24,'Clear must be neutral');
  assert.ok(kickR>kickG*1.5&&kickR>kickB*1.3,'Kick must be red');

  const roomButtons = await host.evaluate(() => ['#copyRoomInviteButton', '#leaveRoomButton'].map(selector => ({
    selector,
    height: document.querySelector(selector).getBoundingClientRect().height,
    radius: getComputedStyle(document.querySelector(selector)).borderRadius
  })));
  assert.ok(roomButtons.every(button => button.height === 30), 'Copy and Leave must match the 30px tactical button size');

  // This room page has not loaded a replay yet. Load the same deterministic HBR2
  // fixture used by the Replay browser test before exercising capture segments.
  await host.locator('#hbr2FileInput').setInputFiles('replays/x4.hbr2');
  await host.waitForFunction(() => {
    const replay=window.hbr2BoardReplay;
    return Boolean(replay?.analysis && replay.frames?.length>0) &&
      document.getElementById('replayFileMeta')?.textContent.startsWith('x4.hbr2');
  }, null, { timeout: 120000 });

  // Captures must become selectable replay segments, not the old marked-moments list.
  await host.evaluate(() => {
    const replay=window.hbr2BoardReplay;
    const seconds=(Number(replay.frames[0]?.tick)||0)/60;
    document.getElementById('replayLoopStartTime').value=replay.formatTime(seconds);
  });
  const captureUiState = await host.evaluate(() => {
    const replay=window.hbr2BoardReplay;
    const go=document.getElementById('replayLoopSeekBtn');
    return {
      frameCount:replay?.frames?.length,
      captureRecording:Boolean(replay?.captureSegmentRecording),
      loop:replay?.replayLoop,
      goDisabled:go?.disabled,
      statusExists:Boolean(document.getElementById('replayLoopStatus')),
      stopExists:Boolean(document.getElementById('replayLoopCaptureBtn')),
      captureCardExists:Boolean(document.querySelector('.replay-capture-card'))
    };
  });
  console.log('Replay capture UI after HBR2 load:', JSON.stringify(captureUiState));
  assert.ok(captureUiState.frameCount>0,'the Replay must have frames before starting a captured segment');
  assert.equal(captureUiState.captureRecording,false,'no stale capture recording may block the Go button');
  await host.locator('#replayLoopSeekBtn').click();
  await host.waitForFunction(() => {
    const replay=window.hbr2BoardReplay,recording=replay?.captureSegmentRecording;
    return Boolean(recording&&replay.isPlaying&&replay.frameCursor>recording.startFrame+3);
  }, null, { timeout: 15000 });
  await host.locator('#replayLoopCaptureBtn').click();
  await host.waitForFunction(() => window.hbr2BoardReplay?.replayCaptureSegments?.length===1, null, { timeout: 10000 });
  const capturedSegment=await host.evaluate(() => {
    const replay=window.hbr2BoardReplay,segment=replay.replayCaptureSegments[0];
    const list=document.getElementById('replayCaptureSegmentList');
    return {
      start:segment.startFrame,end:segment.endFrame,
      selected:replay.activeReplaySegmentId===segment.id,
      loopEnabled:replay.replayLoop.enabled,
      text:list?.innerText||'',
      maxHeight:list?getComputedStyle(list).maxHeight:'',
      overflowY:list?getComputedStyle(list).overflowY:''
    };
  });
  assert.ok(capturedSegment.end>capturedSegment.start,'Ir/Parar must save a real HBR2 time segment');
  assert.equal(capturedSegment.selected,true,'the newly captured segment must become selected for editing');
  assert.equal(capturedSegment.loopEnabled,true,'the new segment must be the active drawing interval');
  assert.match(capturedSegment.text,/→/,'the captured start and end times must appear in the new list');
  assert.equal(capturedSegment.maxHeight,'60px','the captured-segment list must keep the compact card height');
  assert.equal(capturedSegment.overflowY,'auto','the captured-segment list must scroll when it contains many items');
  await host.locator('#replayCaptureSegmentList .replay-jump-bookmark').click();
  await host.waitForFunction(start => window.hbr2BoardReplay?.frameCursor===start, capturedSegment.start);
  assert.equal(await host.locator('#replayBookmarkJumpList').count(),0,'the obsolete marked-moments list must not return');
  assert.equal(await host.locator('#replayGoalJumpList').count(),0,'the GIF card must not render a Gols do replay block');

  // The three analysis actions are unique real buttons in one strip directly above the field.
  assert.equal(await host.locator('#replayStudioAnalysisButtonsMount button').count(),3);
  assert.equal(await host.locator('#replayStudioDockFocusPanel #replayPassLinesToggle').count(),0);
  assert.equal(await host.locator('#replayStudioDockFocusPanel #replayShotLaneToggle').count(),0);
  assert.equal(await host.locator('#replayStudioAnalysisBar').isVisible(),true);
  assert.equal(await host.locator('#replayHeatmapModeButtons').evaluate(node=>node.closest('.replay-heatmap-modebar').parentElement.id),'replayStudioHeatmapsMount',
    'the existing map filter bar must sit above both heatmaps');

  // Add deterministic test-only players because the tiny fixture intentionally has no player stat table.
  await host.evaluate(()=>{
    const replay=window.hbr2BoardReplay,select=document.getElementById('replayHeatmapPlayerSelect');
    const layer=document.getElementById('replayPlayers');
    const id='e2e-analysis-red-source',name='E2E Red Source',syntheticEls=[];
    window.__analysisTestRestore={
      replayPlayers:replay.replayPlayers,ballPlayer:replay.ballPlayer,playerMetrics:replay.playerMetrics,
      analysisKicks:replay.analysis?.kicks,
      selectedHeatPlayerId:replay.selectedHeatPlayerId,selectedHeatPlayerName:replay.selectedHeatPlayerName,
      optionCount:select.options.length,syntheticEls,
      framePlayers:replay.frames.map(frame=>({frame,players:frame.players}))
    };
    const player=(replayId,playerName,team,worldPosition)=>{
      const el=document.createElement('div');
      el.className='player replay-marker '+team;el.hidden=false;
      el.style.setProperty('--size','28px');layer.appendChild(el);syntheticEls.push(el);
      return {replayId,name:playerName,team,worldPosition,x:.5,y:.5,radiusUnits:15,size:28,isBall:false,el};
    };
    if(replay.analysis)replay.analysis.kicks=[];
    const source=player('e2e-red-source',name,'red',{x:-110,y:0});
    const teammate=player('e2e-red-target','E2E Red Target','red',{x:-10,y:72});
    const opponent=player('e2e-blue-blocker','E2E Blue Blocker','blue',{x:-65,y:34});
    replay.replayPlayers=[...(replay.replayPlayers||[]),source,teammate,opponent];
    const ballEl=document.createElement('div');
    ballEl.className='player ball';ballEl.hidden=false;ballEl.style.setProperty('--size','10px');
    layer.appendChild(ballEl);syntheticEls.push(ballEl);
    replay.ballPlayer={replayId:'e2e-ball',name:'Bola',team:'spectator',worldPosition:{x:-105,y:0},
      x:.5,y:.5,radiusUnits:10,size:10,isBall:true,el:ballEl};
    // applyFrame() is invoked after the toggles; make the synthetic test players
    // exist in every HBR2 frame so the normal renderer keeps them visible.
    replay.frames.forEach(frame=>{
      frame.players=[...(frame.players||[]),
        ['e2e-red-source',-110,0,'Red'],
        ['e2e-red-target',-10,72,'Red'],
        ['e2e-blue-blocker',-65,34,'Blue']
      ];
    });
    replay.playerMetrics=[{
      id,nick:name,team:'red',replayIds:new Set([source.replayId]),
      replayNames:new Set([replay.normalizeRosterName(name)]),
      goals:0,assists:0,kicks:1,shots:1,passes:1,saves:0,jojoScore:6,
      replayNamesSet:new Set([replay.normalizeRosterName(name)])
    }];
    replay.selectedHeatPlayerId=id;replay.selectedHeatPlayerName=name;
    const option=document.createElement('option');option.value=id;option.textContent=name;select.appendChild(option);
    select.value=id;
  });
  await host.waitForFunction(()=>window.hbr2BoardReplay?.selectedHeatPlayerId==='e2e-analysis-red-source');

  // Linha de passe: toggles its existing overlay on the replay canvas.
  await host.evaluate(()=>{
    const replay=window.hbr2BoardReplay,controller=replay.annotationController,canvas=replay.annotationCanvas;
    window.__passLaneRenderCount=0;
    const original=controller.drawPassLanes.bind(controller);
    controller.drawPassLanes=ctx=>{window.__passLaneRenderCount++;return original(ctx);};
    window.__countAnalysisPixels=()=>{
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let count=0;for(let index=3;index<data.length;index+=4)if(data[index]>0)count++;
      return count;
    };
  });
  await host.locator('#replayPassLinesToggle').click();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.replayPassLines===true);
  assert.equal(await host.locator('#replayPassLinesToggle').getAttribute('aria-pressed'),'true');
  assert.ok(await host.evaluate(()=>window.__passLaneRenderCount>0),'Linha de passe must call the field overlay renderer');
  assert.ok(await host.evaluate(()=>window.__countAnalysisPixels()>0),'Linha de passe must visibly draw its passing lane on the field');
  await host.locator('#replayPassLinesToggle').click();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.replayPassLines===false);

  // Linha de chute: selects the original shot-drawing tool; a drag creates a shot annotation on the field.
  await host.locator('#replayShotDrawToggle').click();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.annotationMode==='shot'&&window.hbr2BoardReplay.annotationEnabled);
  assert.equal(await host.locator('#replayShotDrawToggle').getAttribute('aria-pressed'),'true');
  const shotBoard=await host.locator('#replayBoard').boundingBox();
  assert.ok(shotBoard&&shotBoard.width>300&&shotBoard.height>150,'the replay field must be large enough for a shot annotation');
  await host.mouse.move(shotBoard.x+shotBoard.width*.34,shotBoard.y+shotBoard.height*.45);
  await host.mouse.down();
  await host.mouse.move(shotBoard.x+shotBoard.width*.67,shotBoard.y+shotBoard.height*.57,{steps:6});
  await host.mouse.up();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.annotationObjects?.some(item=>item.type==='shot'));
  assert.ok(await host.evaluate(()=>window.hbr2BoardReplay.annotationObjects.some(item=>item.type==='shot')),
    'Linha de chute must create a shot drawing on the replay field');
  await host.locator('#replayShotDrawToggle').click();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.annotationMode==='free');
  assert.equal(await host.locator('#replayShotDrawToggle').getAttribute('aria-pressed'),'false');

  // Use a real RED player from the active HBR2 frame for the 1×1 visibility check.
  await host.evaluate(()=>{
    const replay=window.hbr2BoardReplay,select=document.getElementById('replayHeatmapPlayerSelect');
    const frame=replay.frames[replay.frameCursor]||{};
    const visibleRedIds=new Set((frame.players||[])
      .filter(row=>String(row[3]||'').toLowerCase()==='red')
      .map(row=>String(row[0])));
    const source=replay.replayPlayers.find(player=>visibleRedIds.has(String(player.replayId))&&player.team==='red')
      ||replay.replayPlayers.find(player=>player.team==='red'&&!player.el?.hidden);
    if(!source)throw new Error('The HBR2 test fixture needs a visible RED player for Chute 1×1.');
    const id=String(source.replayId),name=String(source.name||'RED player');
    replay.playerMetrics=[{
      id,nick:name,team:'red',replayIds:new Set([id]),
      replayNames:new Set([replay.normalizeRosterName(name)]),
      goals:0,assists:0,kicks:1,shots:1,passes:1,saves:0,jojoScore:6
    }];
    replay.selectedHeatPlayerId=id;replay.selectedHeatPlayerName=name;
    let option=Array.from(select.options).find(item=>String(item.value)===id);
    if(!option){option=document.createElement('option');option.value=id;option.textContent=name;select.appendChild(option);}
    select.value=id;replay.applyFrame(replay.frameCursor);
    window.__analysisTestRestore?.syntheticEls?.forEach(element=>{element.hidden=true;});
    const owner=replay.replayPlayers.find(player=>String(player.replayId)===id);
    if(!owner||!replay.ballPlayer)throw new Error('The Chute 1×1 fixture needs a visible ball and selected RED player.');
    const ownerWorld=replay.annotationController.targetWorld(owner);
    replay.ballPlayer.worldPosition={x:ownerWorld.x,y:ownerWorld.y};
    replay.renderHeatmaps();
  });

  // Chute 1×1: turns its existing live overlay renderer on and off.
  await host.evaluate(()=>{
    const replay=window.hbr2BoardReplay,controller=replay.annotationController,canvas=replay.annotationCanvas;
    // Remove the manual shot mark so the pixels below can only come from Chute 1×1.
    replay.annotationObjects=[];controller.render();
    window.__shotLaneRenderCount=0;
    const original=controller.drawShotLane.bind(controller);
    controller.drawShotLane=ctx=>{
      window.__shotLaneRenderCount++;
      const metric=replay.playerMetrics?.find(item=>String(item.id)===String(replay.selectedHeatPlayerId));
      const aliases=metric?.replayIds||new Set([String(metric?.id)]);
      const names=metric?.replayNames||new Set();
      const shooter=replay.replayPlayers.find(player=>aliases.has(String(player.replayId))||names.has(replay.normalizeRosterName(player.name)));
      const ball=replay.ballPlayer||(replay.replayPlayers||[]).find(player=>player.isBall);
      original(ctx);
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let pixels=0;for(let index=3;index<data.length;index+=4)if(data[index]>0)pixels++;
      window.__shotLaneDebug={
        enabled:replay.replayShotLane,selected:replay.selectedHeatPlayerId,metric:Boolean(metric),
        shooter:shooter?{id:shooter.replayId,team:shooter.team,hidden:Boolean(shooter.el?.hidden)}:null,
        ball:ball?{id:ball.replayId,hidden:Boolean(ball.el?.hidden),world:ball.worldPosition}:null,
        viewTransform:replay.viewTransform,canvas:{width:canvas.width,height:canvas.height},pixels
      };
    };
  });
  await host.evaluate(()=>{
    const replay=window.hbr2BoardReplay,metric=replay.playerMetrics?.[0];
    const aliases=metric?.replayIds||new Set([String(metric?.id)]);
    const names=metric?.replayNames||new Set();
    const shooter=replay.replayPlayers.find(player=>aliases.has(String(player.replayId))||names.has(replay.normalizeRosterName(player.name)));
    if(shooter?.el)shooter.el.hidden=false;
    if(replay.ballPlayer?.el)replay.ballPlayer.el.hidden=false;
  });
  await host.locator('#replayShotLaneToggle').click();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.replayShotLane===true);
  assert.equal(await host.locator('#replayShotLaneToggle').getAttribute('aria-pressed'),'true');
  assert.ok(await host.evaluate(()=>window.__shotLaneRenderCount>0),'Chute 1×1 must call its field overlay renderer');
  const shotLanePixels=await host.evaluate(()=>({pixels:window.__countAnalysisPixels(),debug:window.__shotLaneDebug}));
  assert.ok(shotLanePixels.pixels>0,'Chute 1×1 must visibly draw its path on the field: '+JSON.stringify(shotLanePixels));
  await host.locator('#replayShotLaneToggle').click();
  await host.waitForFunction(()=>window.hbr2BoardReplay?.replayShotLane===false);

  await host.evaluate(()=>{
    const replay=window.hbr2BoardReplay,restore=window.__analysisTestRestore,select=document.getElementById('replayHeatmapPlayerSelect');
    if(restore){
      replay.replayPlayers=restore.replayPlayers;replay.ballPlayer=restore.ballPlayer;replay.playerMetrics=restore.playerMetrics;
      replay.selectedHeatPlayerId=restore.selectedHeatPlayerId;replay.selectedHeatPlayerName=restore.selectedHeatPlayerName;
      if(replay.analysis&&restore.analysisKicks!==undefined)replay.analysis.kicks=restore.analysisKicks;
      restore.framePlayers?.forEach(({frame,players})=>{if(players===undefined)delete frame.players;else frame.players=players;});
      restore.syntheticEls?.forEach(element=>element.remove());
      while(select.options.length>restore.optionCount)select.remove(select.options.length-1);
      select.value=replay.selectedHeatPlayerId==null?'':String(replay.selectedHeatPlayerId);
    }
    replay.annotationObjects=[];replay.annotationController.render();
    replay.renderHeatmaps();
  });

  // Every original heatmap selector still changes the shared map mode.
  for (const mode of ['movement','goals','shots','kicks','passes']) {
    await host.locator('#replayStudioHeatmapsMount [data-heatmap-mode="'+mode+'"]').click();
    await host.waitForFunction(value=>window.hbr2BoardReplay?.heatmapMode===value,mode);
    assert.equal(await host.locator('#replayStudioHeatmapsMount [data-heatmap-mode="'+mode+'"]').getAttribute('aria-pressed'),'true');
  }

  // Match a browser window with chrome/bookmarks bars: viewport height is the available content area.
  for (const viewport of [
    {width:1920,height:960,label:'1920x1080-with-bookmarks'},
    {width:1366,height:648,label:'1366x768'}
  ]) {
    await host.setViewportSize({width:viewport.width,height:viewport.height});
    await host.waitForTimeout(180);
    await host.evaluate(()=>{
      const field=document.querySelector('#replayStudioFieldMount .replay-field-panel');
      if(field)window.scrollTo(0,window.scrollY+field.getBoundingClientRect().top-6);
    });
    await host.waitForTimeout(180);
    const geometry=await host.evaluate(()=>{
      const rect=selector=>document.querySelector(selector)?.getBoundingClientRect();
      const board=rect('#replayBoard'),bar=rect('#replayStudioAnalysisBar'),timeline=rect('#replayTimelineMount');
      const gif=rect('#replayStudioScoreboardRow .replay-gif-controls'),scoreboard=rect('#replayStudioScoreboardRow');
      const chat=rect('#roomChatPanel'),composer=rect('#roomMessageInput'),info=rect('.room-info-panel');
      const support=rect('.replay-donation-panel'),panel=rect('#replayStudioFieldMount .replay-field-panel');
      const box=value=>value?({top:value.top,bottom:value.bottom,left:value.left,right:value.right,width:value.width,height:value.height}):null;
      return {
        viewport:{width:innerWidth,height:innerHeight},pageWidth:document.documentElement.scrollWidth,
        board:box(board),bar:box(bar),gif:box(gif),scoreboard:box(scoreboard),
        analysisInGif:document.querySelector('#replayStudioAnalysisBar')?.parentElement===document.querySelector('#replayStudioScoreboardRow .replay-gif-controls'),
        timeline:box(timeline),chat:box(chat),composer:box(composer),info:box(info),support:box(support),panel:box(panel),
        maxHeight:board?getComputedStyle(document.querySelector('#replayBoard')).maxHeight:null
      };
    });
    assert.ok(geometry.pageWidth<=viewport.width+1,viewport.label+': the replay page must not scroll horizontally');
    assert.ok(geometry.board&&geometry.bar&&geometry.timeline&&geometry.chat&&geometry.composer,viewport.label+': field, analysis bar, timeline and chat must all exist');
    assert.equal(geometry.maxHeight,'none',viewport.label+': full-width field must not have a max-height.');
    assert.ok(Math.abs(geometry.board.width-geometry.panel.width)<=2,viewport.label+': field must occupy the full Replay column width.');
    assert.ok(Math.abs(geometry.board.width/geometry.board.height-2.05)<.08,viewport.label+': field must keep its original aspect ratio');
    assert.ok(geometry.analysisInGif&&geometry.bar&&geometry.gif&&geometry.bar.top>=geometry.gif.top-1&&geometry.bar.bottom<=geometry.gif.bottom+1,
      viewport.label+': Analysis must remain inside the GIF card below its controls.');
    assert.ok(geometry.scoreboard&&geometry.scoreboard.bottom<=geometry.board.top+8,
      viewport.label+': the three-column scoreboard must remain above the field.');
    assert.ok(geometry.board.bottom<=viewport.height+5&&geometry.board.bottom<=geometry.timeline.top+8,
      viewport.label+': full-width field must remain visible above the controls and timeline');
    assert.ok(geometry.timeline.bottom<=viewport.height+5,viewport.label+': timeline must be visible in the same viewport: '+JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.chat.top-geometry.board.top)<=2,viewport.label+': chat top must align with field top');
    assert.ok(Math.abs(geometry.chat.bottom-geometry.board.bottom)<=2,viewport.label+': chat input edge must align with field base');
    assert.ok(geometry.composer.bottom<=geometry.chat.bottom+1,viewport.label+': message composer must remain visible');
    assert.ok(geometry.info.bottom<=geometry.chat.top+2,viewport.label+': room code and participant list must remain above chat');
    assert.ok(geometry.support.top>=geometry.chat.bottom-1,viewport.label+': Apoie must remain below chat');
    await host.screenshot({path:outputDir+'/'+viewport.label+'.png',fullPage:false});
  }

  // Restore the standard landscape test viewport after the compact desktop-size checks.
  await host.setViewportSize({width:1680,height:1050});
  await host.evaluate(()=>window.scrollTo(0,0));
  await host.waitForTimeout(120);

  // The owner can publish a shared challenge; the viewer sees it but does not create one.
  assert.equal(await host.locator('#replayChallengeOpenBtn').isVisible(), true,
    'the room owner must have the shared challenge action');
  assert.equal(await guest.locator('#replayChallengeOpenBtn').evaluate(node => node.hidden), true,
    'the view-only guest must not get the owner-only challenge creation action');
  await host.locator('#replayChallengeOpenBtn').click();
  await host.locator('#replayChallengeQuestion').fill('Qual era a melhor decisão?');
  await host.locator('#replayChallengeBtn').evaluate(node=>node.click());
  await guest.waitForFunction(() => {
    const question = document.querySelector('#replayChallengeQuestionText');
    return question && !question.hidden && question.textContent.includes('Qual era a melhor decisão?');
  }, null, { timeout: 15000 });
  assert.equal(await guest.locator('#replaySubmitChallengeBtn').isDisabled(), true,
    'a view-only guest can see the shared question but cannot submit drawing without permission');

  await host.screenshot({ path: outputDir + '/landscape-two-people.png', fullPage: true });

  // Portrait: same single chat node starts closed; one message increments the unread badge.
  await Promise.all([
    host.setViewportSize({ width: 390, height: 844 }),
    guest.setViewportSize({ width: 390, height: 844 })
  ]);
  await Promise.all([
    host.waitForFunction(() => matchMedia('(orientation: portrait)').matches),
    guest.waitForFunction(() => matchMedia('(orientation: portrait)').matches)
  ]);
  const portraitGeometry = await guest.evaluate(() => {
    const left = document.querySelector('.replay-studio-left-column').getBoundingClientRect();
    const room = document.querySelector('.replay-room-sidebar').getBoundingClientRect();
    return {
      viewportWidth: innerWidth,
      pageWidth: document.documentElement.scrollWidth,
      fieldWidth: document.querySelector('#replayStudioFieldMount').getBoundingClientRect().width,
      leftBottom: left.bottom,
      roomTop: room.top,
      chatDisplay: getComputedStyle(document.querySelector('#roomChatPanel')).display,
      toggleDisplay: getComputedStyle(document.querySelector('#roomChatToggleBtn')).display,
      sameChatCount: document.querySelectorAll('#roomMessages').length
    };
  });
  assert.ok(portraitGeometry.pageWidth <= portraitGeometry.viewportWidth + 1, 'portrait page must not scroll horizontally');
  assert.ok(portraitGeometry.fieldWidth >= portraitGeometry.viewportWidth - 2, 'Replay field column must use the full portrait width');
  assert.ok(portraitGeometry.roomTop >= portraitGeometry.leftBottom, 'the room must move below the Replay field');
  assert.equal(portraitGeometry.chatDisplay, 'none', 'portrait chat must start closed');
  assert.notEqual(portraitGeometry.toggleDisplay, 'none', 'portrait must show the chat toggle');
  assert.equal(portraitGeometry.sameChatCount, 1, 'portrait must reuse the existing chat node');

  // Keep the guest chat closed; open the host chat only long enough to send.
  await host.locator('#roomChatToggleBtn').click();
  await host.waitForFunction(() => getComputedStyle(document.querySelector('#roomChatPanel')).display !== 'none');
  await sendMessage(host, 'Mensagem não lida em retrato');
  await host.locator('#roomChatToggleBtn').click();
  await host.waitForFunction(() => getComputedStyle(document.querySelector('#roomChatPanel')).display === 'none');
  await guest.waitForFunction(() => {
    const badge = document.querySelector('#roomChatUnreadBadge');
    return badge && !badge.hidden && badge.textContent.trim() === '1';
  }, null, { timeout: 10000 });
  await guest.locator('#roomChatToggleBtn').click();
  await guest.waitForFunction(() => getComputedStyle(document.querySelector('#roomChatPanel')).display !== 'none');

  const floatingChat = await guest.evaluate(() => {
    const chat = document.querySelector('#roomChatPanel');
    const rect = chat.getBoundingClientRect();
    const input = document.querySelector('#roomMessageInput').getBoundingClientRect();
    const controls = document.querySelector('#replayControls');
    return {
      width: rect.width,
      height: rect.height,
      rightMargin: innerWidth - rect.right,
      composerHeight: input.height,
      composerVisible: input.width > 0 && input.height > 0 && input.top >= rect.top && input.bottom <= rect.bottom,
      unreadHidden: document.querySelector('#roomChatUnreadBadge').hidden,
      sameChatCount: document.querySelectorAll('#roomMessages').length,
      chatZ: Number(getComputedStyle(chat).zIndex),
      controlsZ: Number(getComputedStyle(controls).zIndex),
      pageWidth: document.documentElement.scrollWidth
    };
  });
  assert.equal(floatingChat.width, 320);
  assert.equal(floatingChat.height, 420);
  assert.ok(floatingChat.rightMargin >= 11 && floatingChat.rightMargin <= 13);
  assert.ok(floatingChat.composerHeight >= 28 && floatingChat.composerVisible, 'composer must remain visible inside floating chat');
  assert.equal(floatingChat.unreadHidden, true, 'opening chat must clear unread count');
  assert.equal(floatingChat.sameChatCount, 1, 'opening chat must not duplicate IDs or elements');
  assert.ok(floatingChat.controlsZ > floatingChat.chatZ, 'player controls must stay above the floating chat');
  assert.ok(floatingChat.pageWidth <= 391, 'floating chat must not introduce horizontal page scroll');

  await guest.screenshot({ path: outputDir + '/portrait-chat-open.png', fullPage: true });
  await guest.locator('#roomChatToggleBtn').click();
  await guest.waitForFunction(() => getComputedStyle(document.querySelector('#roomChatPanel')).display === 'none');
  assert.equal(await guest.locator('#roomChatToggleLabel').textContent(), 'Abrir chat');

  assert.deepEqual(pageErrors, [], 'two-person room browser test must not produce uncaught page errors');
  console.log(JSON.stringify({
    ok: true,
    roomCode,
    landscape: { participants: hostState.names, chatHeight: landscapeOrder.chatHeight, message: compactMessage },
    permissions: permissionStyles,
    replayCards: { bookmarkTargetFrame },
    desktopViewports: ['1920x1080-with-bookmarks','1366x768'],
    portrait: portraitGeometry,
    floatingChat,
    pageErrors
  }, null, 2));
} finally {
  await browser.close();
}
