import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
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
    pageErrors.push(label + ': ' + error.message);
    console.error('[pageerror ' + label + '] ' + error.message);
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
    const participants = document.querySelector('.room-participants-panel').getBoundingClientRect();
    const chat = document.querySelector('#roomChatPanel').getBoundingClientRect();
    const support = document.querySelector('.replay-donation-panel').getBoundingClientRect();
    return {
      inviteTop: invite.top,
      participantsTop: participants.top,
      chatTop: chat.top,
      chatBottom: chat.bottom,
      supportTop: support.top,
      chatHeight: chat.height,
      composer: document.querySelector('#roomMessageInput').getBoundingClientRect().height
    };
  });
  assert.ok(landscapeOrder.inviteTop <= landscapeOrder.participantsTop, 'the room code and actions must be first');
  assert.ok(landscapeOrder.participantsTop < landscapeOrder.chatTop, 'participants must precede the chat');
  assert.ok(landscapeOrder.chatHeight >= 180, 'chat must take the remaining room height instead of a short fixed box');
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
  assert.ok(permissionStyles.participantListScrollHeight<=permissionStyles.participantListClientHeight+1,'the participant list must not clip the expanded permission panel');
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

  // Marked moments and goals use the existing Replay, not separate mock cards.
  const fixture = await readFile(new URL('../test/fixtures/recording-01.hbr2', import.meta.url));
  await host.locator('#hbr2FileInput').setInputFiles({
    name: 'recording-01.hbr2',
    mimeType: 'application/octet-stream',
    buffer: fixture
  });
  await host.waitForFunction(() =>
    Boolean(window.hbr2BoardReplay?.analysis && window.hbr2BoardReplay.frames.length > 10),
    null,
    { timeout: 60000 }
  );

  const bookmarkTargetFrame = await host.evaluate(() => {
    const replay = window.hbr2BoardReplay;
    const target = Math.min(8, replay.frames.length - 1);
    replay.setFrame(target);
    const controller = replay.annotationController;
    controller.add(controller.make('bookmark', {
      label: 'Lance E2E salvo',
      p1: { x: 0, y: 0 },
      color: '#ffd166'
    }));
    replay.renderReplayJumpCards();
    replay.setFrame(0);
    return target;
  });
  await host.locator('#replayBookmarkJumpList button').filter({ hasText: 'Lance E2E salvo' }).click();
  await host.waitForFunction(target => window.hbr2BoardReplay?.frameCursor === target, bookmarkTargetFrame);
  assert.equal(await host.locator('#replayBookmarkJumpList').evaluate(node => node.scrollHeight <= 110 || getComputedStyle(node).maxHeight === '110px'),
    true, 'marked moments list must be capped at 110px');

  const goalTargetFrame = await host.evaluate(() => {
    const replay = window.hbr2BoardReplay;
    const match = replay.analysis.matches[0];
    const scorer = 'E2E Red Scorer';
    match.redTeam = [...(match.redTeam || []), scorer];
    match.goals = [...(match.goals || []), { scorer }];
    const goalTick = Number(replay.frames[Math.min(10, replay.frames.length - 1)]?.tick) || 20;
    replay.analysis.goalTimes = [{ match: 0, goal: match.goals.length - 1, replayTick: goalTick, player: scorer }];
    replay.renderReplayJumpCards();
    replay.setFrame(0);
    return replay.findFrameByTick(goalTick);
  });
  const goalButton = host.locator('#replayGoalJumpList button').first();
  await goalButton.waitFor({ state: 'visible' });
  assert.match(await goalButton.textContent(), /Gol RED · \d{2}:\d{2} · E2E Red Scorer/);
  await goalButton.click();
  await host.waitForFunction(target => window.hbr2BoardReplay?.frameCursor === target, goalTargetFrame);

  // The owner can publish a shared challenge; the viewer sees it but does not create one.
  assert.equal(await host.locator('#replayChallengeOpenBtn').isVisible(), true,
    'the room owner must have the shared challenge action');
  assert.equal(await guest.locator('#replayChallengeOpenBtn').evaluate(node => node.hidden), true,
    'the view-only guest must not get the owner-only challenge creation action');
  await host.locator('#replayChallengeOpenBtn').click();
  await host.locator('#replayChallengeQuestion').fill('Qual era a melhor decisão?');
  await host.locator('#replayChallengeBtn').click();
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
    replayCards: { bookmarkTargetFrame, goalTargetFrame },
    portrait: portraitGeometry,
    floatingChat,
    pageErrors
  }, null, 2));
} finally {
  await browser.close();
}
