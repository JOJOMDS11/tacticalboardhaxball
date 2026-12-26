import assert from 'node:assert/strict';
import { chromium } from 'playwright';

function normalizeDrawing(drawing) {
  return drawing ? { ...drawing, junto: drawing.junto === true } : drawing;
}

const baseUrl = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  await page.goto(baseUrl + '/hbr2-modelos.html', { waitUntil: 'domcontentloaded', timeout: 30000 });

  const frameElement = page.locator('#rollbackPreviewFrame');
  assert.equal(await frameElement.getAttribute('src'), 'about:blank', 'the admin console must not generate a playtest merely by being opened');
  await page.locator('#rollbackLoadPreview').click();
  assert.equal(await frameElement.getAttribute('src'), '/hbr2-desafio/latest.html?adminTest=1', 'the admin button must load the latest Beta candidate');
  await frameElement.evaluate(frame => {
    frame.src = '/hbr2-desafio/latest.html?adminTest=1&challengeE2E=1';
  });
  await frameElement.scrollIntoViewIfNeeded();

  await page.waitForFunction(() => {
    const frame = document.getElementById('rollbackPreviewFrame');
    return Boolean(frame?.contentWindow?.__challengeE2E?.prepareRollbackHistory);
  }, null, { timeout: 20000 });
  const game = page.frames().find(frame => frame.url().includes('/hbr2-desafio/latest.html'));
  assert.ok(game, 'the admin console must load the HBR2 candidate inside the preview frame');

  const expected = await game.evaluate(() => window.__challengeE2E.prepareRollbackHistory());
  assert.equal(expected.length, 3, 'the deterministic test must create three ordered checkpoints');
  assert.equal(expected[2].step, 3);
  await page.waitForFunction(() => {
    const status = document.getElementById('rollbackStatus')?.textContent || '';
    return status.includes('falha na etapa 3');
  }, null, { timeout: 5000 });
  await page.waitForFunction(() => !document.getElementById('rollbackRestoreFailed')?.disabled, null, { timeout: 5000 });

  // The failure button restores the exact real state and the drawing that was
  // on the board immediately before the failed third action.
  await page.locator('#rollbackRestoreFailed').click();
  await game.waitForFunction(() => { const state = window.__challengeE2E.rollbackState(); return state.lives === 3 && state.failedStep === null; }, null, { timeout: 5000 });
  const restoredWithDrawing = await game.evaluate(() => window.__challengeE2E.rollbackState());
  assert.equal(restoredWithDrawing.step, 3);
  assert.equal(restoredWithDrawing.lives, 3);
  assert.deepEqual(restoredWithDrawing.state, expected[2].state);
  assert.deepEqual(normalizeDrawing(restoredWithDrawing.drawing), normalizeDrawing(expected[2].drawing));
  assert.equal(await game.locator('#lose').isVisible(), false, 'restoring a checkpoint must close the failure overlay');

  // Selecting step 2 after a failure at step 3 restores the real state of step 2.
  const secondHistory = await game.evaluate(() => window.__challengeE2E.prepareRollbackHistory());
  await page.waitForFunction(() => !document.querySelector('[data-rollback-step="2"]')?.disabled, null, { timeout: 5000 });
  await page.locator('[data-rollback-step="2"]').click();
  await game.waitForFunction(() => { const state = window.__challengeE2E.rollbackState(); return state.step === 2 && state.lives === 3 && state.failedStep === null; }, null, { timeout: 5000 });
  const restoredStepTwo = await game.evaluate(() => window.__challengeE2E.rollbackState());
  assert.equal(restoredStepTwo.step, 2);
  assert.deepEqual(restoredStepTwo.state, secondHistory[1].state);
  assert.deepEqual(normalizeDrawing(restoredStepTwo.drawing), normalizeDrawing(secondHistory[1].drawing));

  // Alt+2 provides the same step-specific restore while focus remains in the game.
  const altTwoHistory = await game.evaluate(() => window.__challengeE2E.prepareRollbackHistory());
  await game.evaluate(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', {
      key: '2', altKey: true, bubbles: true, cancelable: true
    }));
  });
  const restoredByAltTwo = await game.evaluate(() => window.__challengeE2E.rollbackState());
  assert.equal(restoredByAltTwo.step, 2);
  assert.deepEqual(restoredByAltTwo.state, altTwoHistory[1].state);
  assert.deepEqual(normalizeDrawing(restoredByAltTwo.drawing), normalizeDrawing(altTwoHistory[1].drawing));

  // The dedicated clean button keeps the real failed-stage coordinates but
  // clears the order, movement markers and undo history.
  const thirdHistory = await game.evaluate(() => window.__challengeE2E.prepareRollbackHistory());
  await page.waitForFunction(() => !document.getElementById('rollbackRestoreClean')?.disabled, null, { timeout: 5000 });
  await page.locator('#rollbackRestoreClean').click();
  await game.waitForFunction(() => { const state = window.__challengeE2E.rollbackState(); return state.step === 3 && state.lives === 3 && state.failedStep === null; }, null, { timeout: 5000 });
  const restoredCleanButton = await game.evaluate(() => window.__challengeE2E.rollbackState());
  assert.equal(restoredCleanButton.step, 3);
  assert.equal(restoredCleanButton.lives, 3);
  assert.deepEqual(restoredCleanButton.state, thirdHistory[2].state);
  assert.deepEqual(restoredCleanButton.drawing.mv, [null, null, null]);
  assert.equal(restoredCleanButton.drawing.k, null);
  assert.equal(restoredCleanButton.drawing.f, null);
  assert.equal(restoredCleanButton.drawing.c, null);
  assert.equal(restoredCleanButton.drawing.to, null);
  assert.deepEqual(restoredCleanButton.plans, [], 'clean restore must clear pending plans');
  assert.equal(restoredCleanButton.undoCount, 0, 'clean restore must clear the undo history');
  assert.deepEqual(restoredCleanButton.real, thirdHistory[2].state, 'clean restore must preserve the real restored field state');

  // Alt+Shift+R performs the same clean return from inside the game frame.
  const fourthHistory = await game.evaluate(() => window.__challengeE2E.prepareRollbackHistory());
  await game.evaluate(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'r', altKey: true, shiftKey: true, bubbles: true, cancelable: true
    }));
  });
  const restoredCleanHotkey = await game.evaluate(() => window.__challengeE2E.rollbackState());
  assert.equal(restoredCleanHotkey.step, 3);
  assert.deepEqual(restoredCleanHotkey.state, fourthHistory[2].state);
  assert.deepEqual(restoredCleanHotkey.drawing.mv, [null, null, null]);
  assert.equal(restoredCleanHotkey.drawing.k, null);
  assert.deepEqual(restoredCleanHotkey.plans, []);
  assert.equal(restoredCleanHotkey.undoCount, 0);
  assert.deepEqual(restoredCleanHotkey.real, fourthHistory[2].state);

  // Alt+R retains the drawing when returning to the failed move.
  const fifthHistory = await game.evaluate(() => window.__challengeE2E.prepareRollbackHistory());
  await game.evaluate(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'r', altKey: true, bubbles: true, cancelable: true
    }));
  });
  const restoredHotkey = await game.evaluate(() => window.__challengeE2E.rollbackState());
  assert.equal(restoredHotkey.step, 3);
  assert.deepEqual(restoredHotkey.state, fifthHistory[2].state);
  assert.deepEqual(normalizeDrawing(restoredHotkey.drawing), normalizeDrawing(fifthHistory[2].drawing));

  // Same-scenario replay is a playtest-only control and must appear on the real HBR2 candidate.
  const repeatScenario = await game.evaluate(() => window.__challengeE2E.forceInfiniteFailure());
  assert.ok(repeatScenario, 'the HBR2 playtest must have a generated scenario to repeat');
  assert.equal(await game.locator('#repeatSame').evaluate(node => node.hidden), false,
    'an HBR2 Infinite death must enable the same-scenario replay option');
  assert.equal(await game.locator('#lose').evaluate(node => node.style.display), 'block',
    'the HBR2 game-over panel must be opened for the same-scenario replay action');
  await game.locator('#repeatSame').evaluate(node => node.click());
  assert.deepEqual(await game.evaluate(() => window.__challengeE2E.scenarioState()), repeatScenario.state,
    'same-scenario replay must restore the exact HBR2 scenario instead of requesting another');
  assert.equal((await game.evaluate(() => window.__challengeE2E.snapshot())).lives, 3,
    'same-scenario replay must restore the three test lives');
  assert.equal(await game.locator('#lose').isVisible(), false, 'same-scenario replay must close the game-over panel');
  assert.match(await game.locator('#msg').textContent(), /Repetindo a mesma jogada HBR2/,
    'same-scenario replay must remain explicitly marked as a playtest');

  assert.deepEqual(errors, [], 'the HBR2 rollback lab must not produce page errors');
  console.log('HBR2 rollback browser checks passed.');
} finally {
  await browser.close();
}
