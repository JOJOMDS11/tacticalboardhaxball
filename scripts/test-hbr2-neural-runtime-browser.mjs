import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const htmlPath=path.resolve('public/desafio-v10.html');
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
try{
  await page.goto(pathToFileURL(htmlPath).href+'?adminTest=1&challengeE2E=1');
  await page.waitForFunction(()=>Boolean(window.__challengeE2E),null,{timeout:10000});
  if(await page.locator('#howToPlayClose').isVisible())await page.locator('#howToPlayClose').click();
  await page.waitForFunction(()=>document.getElementById('howToPlayDialog')?.hidden===true);
  await page.evaluate(()=>window.__challengeE2E.startInfinite());
  await page.waitForFunction(()=>window.__challengeE2E.readyForRollback(),null,{timeout:20000});

  const prepare=async()=>{
    const result=await page.evaluate(()=>window.__challengeE2E.prepareRollbackHistory());
    assert.equal(result?.length,3,'the admin fixture must create exact checkpoints for steps 1, 2 and 3');
    assert.equal(await page.locator('#hbr2ReturnActions').isVisible(),true,'failure dialog must expose the two return buttons');
    return result;
  };
  const expected=await prepare();

  await page.locator('#hbr2ReturnDrawing').click();
  let state=await page.evaluate(()=>window.__challengeE2E.rollbackState());
  assert.equal(state.step,3);
  assert.equal(state.lives,3);
  assert.deepEqual(state.state,expected[2].state,'return with drawing must restore the exact real field state before step 3');
  assert.deepEqual(state.drawing,expected[2].drawing,'return with drawing must preserve the complete step drawing');
  assert.equal(await page.locator('#lose').isVisible(),false);

  const expectedClean=await prepare();
  await page.locator('#hbr2ReturnClean').click();
  state=await page.evaluate(()=>window.__challengeE2E.rollbackState());
  assert.equal(state.step,3);
  assert.deepEqual(state.state,expectedClean[2].state,'clean return must keep the actual field state at the start of step 3');
  assert.equal(state.drawing.k,null,'clean return must clear the kick/pass order');
  assert.ok(state.drawing.mv.every(point=>point===null),'clean return must clear all player movement drawings');
  assert.equal(state.undoCount,0,'clean return must clear the editing history');

  const expectedStep2=await prepare();
  await page.locator('[data-hbr2-step="2"]').click();
  state=await page.evaluate(()=>window.__challengeE2E.rollbackState());
  assert.equal(state.step,2,'the admin step button must restore the requested step');
  assert.deepEqual(state.state,expectedStep2[1].state);

  const expectedHotkey=await prepare();
  await page.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'r',altKey:true,shiftKey:true,bubbles:true,cancelable:true})));
  state=await page.evaluate(()=>window.__challengeE2E.rollbackState());
  assert.equal(state.step,3);
  assert.equal(state.drawing.k,null,'Alt+Shift+R must restore the failed step with drawings cleared');

  const expectedAlt1=await prepare();
  await page.evaluate(()=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'1',altKey:true,bubbles:true,cancelable:true})));
  state=await page.evaluate(()=>window.__challengeE2E.rollbackState());
  assert.equal(state.step,1,'Alt+1 must restore step 1');
  assert.deepEqual(state.state,expectedAlt1[0].state);

  // Exercise the actual body-orientation button on the canvas.
  const physicsBefore=await page.evaluate(()=>window.__challengeE2E.physics());
  const angleBefore=await page.evaluate(()=>window.__challengeE2E.snapshot().bodyAngle);
  await page.locator('#hbr2BodyAim').click();
  const aimPoint=await page.evaluate(()=>{
    const s=window.__challengeE2E.snapshot(),view=window.__challengeE2E.view(),index=s.possessor;
    const player=s.red[index],canvas=document.querySelector('#c'),rect=canvas.getBoundingClientRect();
    const wx=player.x+65,wy=player.y+45;
    return{x:rect.left+(600+view.panX+view.zoom*wx)*rect.width/1200,y:rect.top+(270+view.panY+view.zoom*wy)*rect.height/540,expected:Math.atan2(45,65)};
  });
  await page.mouse.click(aimPoint.x,aimPoint.y);
  const oriented=await page.evaluate(()=>window.__challengeE2E.snapshot());
  assert.ok(Math.abs(Math.atan2(Math.sin(oriented.bodyAngle-aimPoint.expected),Math.cos(oriented.bodyAngle-aimPoint.expected)))<0.08,'canvas body-aim click must update the player orientation');
  await page.locator('#hbr2ContactZone').selectOption('inside');
  const selectedAngle=1.1;
  const shot=await page.evaluate(angle=>window.__challengeE2E.simulateBodyOrientation(angle),selectedAngle);
  assert.ok(shot.record,'technical orientation test must produce a simulated contact');
  assert.equal(shot.record.bodyAngle,selectedAngle,'selected body angle must reach the simulated kick record');
  assert.equal(shot.record.contactZone,'inside','selected contact zone must reach the simulated kick record');
  const physicsAfter=await page.evaluate(()=>window.__challengeE2E.physics());
  assert.deepEqual(physicsAfter,physicsBefore,'body/contact controls must not change Bazinga physics');
  assert.deepEqual(errors,[],'the Neural Beta page must not produce browser errors');
  console.log('HBR2 Neural rollback and body-orientation browser checks passed.');
} finally {
  await browser.close();
}
