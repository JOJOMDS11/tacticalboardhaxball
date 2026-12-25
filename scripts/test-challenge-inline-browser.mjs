import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const baseUrl=process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173';
fs.mkdirSync('artifacts/challenge',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.stack||error.message));
  await page.goto(baseUrl+'?challengeE2E=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove()).catch(()=>{});
  await page.evaluate(()=>localStorage.clear());
  await page.waitForSelector('#challengeTabButton');
  assert.equal(await page.locator('#challenge-app').count(),1,'Challenge must live inside the main application');
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:15000});
  assert.equal(await page.locator('#challenge-app iframe').count(),1,'the Challenge tab must load the original game engine');
  const game=page.frames().find(frame=>frame.url().includes('/desafio-v10.html'));
  assert.ok(game,'the original Challenge page must be loaded in the tab');
  await game.waitForSelector('#c');
  await page.waitForFunction(()=>{const frame=document.querySelector('#challenge-app iframe');const height=frame?.contentDocument?.body?.scrollHeight||0;return height>0&&frame.clientHeight>=height&&frame.clientHeight<=height+24;},{timeout:5000});
  await game.waitForFunction(()=>window.__challengeE2E,{timeout:10000});
  const physics=await game.evaluate(()=>window.__challengeE2E.physics());
  assert.equal(physics.playerAcceleration,0.11,'player acceleration must match BAZINGA.hbs');
  assert.equal(physics.playerKickingAcceleration,0.083,'kicking acceleration must match BAZINGA.hbs');
  assert.equal(physics.playerDamping,0.96,'player damping must match BAZINGA.hbs');
  assert.ok(Math.abs(physics.playerTerminalSpeed-2.64)<1e-9,'terminal movement speed must follow Haxball acceleration-then-damping integration');
  assert.ok(Math.abs(physics.playerKickingTerminalSpeed-1.992)<1e-9,'terminal kicking speed must follow Haxball kicking acceleration and damping');
  assert.equal(physics.ballRadius,6.25,'ball radius must match BAZINGA.hbs');
  assert.equal(physics.ballDamping,0.99,'ball damping must match BAZINGA.hbs');
  assert.equal(physics.kickImpulse,7.5,'kick impulse must include ball inverse mass');
  assert.equal(await game.locator('#challenge-account').evaluate(node=>node.closest('.modal')===null),true,'the account and Google sign-in panel must remain outside the ranking modal');
  const api=()=>game.evaluate(()=>window.__challengeE2E.snapshot());
  const gameHtml=await game.evaluate(async()=>await (await fetch(location.href)).text());
  assert.match(gameHtml,/function sim\(S0,o,def\)/,'the original possession and movement integrator must be active');
  assert.match(gameHtml,/∞ Infinito/,'the original infinite mode must be available');
  assert.match(gameHtml,/s\.d\.forEach\(p=>\{if\(dist\(p,b\)<PLAYER_BALL_CONTACT_DISTANCE&&!ev\.end\)\{ev\.end='perdeu'/,'Blue contact must use the stadium player and ball radii');

  const canvas=game.locator('#c');
  assert.equal(await canvas.evaluate(node=>node.width),1200,'the original field drawing buffer width must remain unchanged');
  assert.equal(await canvas.evaluate(node=>node.height),540,'the original field drawing buffer height must remain unchanged');
  assert.equal(await game.locator('#top button').count(),6,'five scenarios plus Infinite must be visible');
  assert.equal((await game.locator('#top button').last().textContent()).trim(),'∞ Infinito');
  assert.equal(await game.locator('#pa').count(),1,'the original PASS button must be present');
  assert.equal(await game.locator('#ch').count(),1,'the original SHOT button must be present');
  await page.locator('#challenge-tab').screenshot({path:'artifacts/challenge/desafio-motor-original.png',animations:'disabled'});

  // Blue players can be repositioned directly on the map.
  const beforeBlue=await api();
  await game.locator('#editBlue').click();
  assert.equal((await api()).blueEditing,true,'Blue positioning mode must activate');
  const rect=await canvas.boundingBox();
  const toScreen=p=>({x:rect.x+(p.x+600)/1200*rect.width,y:rect.y+(p.y+270)/540*rect.height});
  const from=toScreen(beforeBlue.blue[0]),to=toScreen({x:350,y:80});
  await page.mouse.move(from.x,from.y);
  await page.mouse.down();
  await page.mouse.move(to.x,to.y,{steps:10});
  await page.mouse.up();
  const afterBlue=await api();
  assert.ok(Math.abs(afterBlue.blue[0].x-350)<8&&Math.abs(afterBlue.blue[0].y-80)<8,
    'dragging a Blue marker must update its map position: '+JSON.stringify(afterBlue.blue[0]));
  await game.locator('#editBlue').click();
  assert.equal((await api()).blueEditing,false,'Blue positioning mode must deactivate');

  // Use the original motor: the ball stays attached while the carrier runs with it.
  await game.evaluate(()=>{const a=window.__challengeE2E;a.setBluePosition(0,-530,220);a.setBluePosition(1,-530,-220);a.setBluePosition(2,530,220);a.setPossession(0)});
  const carry=await game.evaluate(()=>window.__challengeE2E.simulateCarry(0,100,50));
  assert.equal(carry.possessor,0,'the player must retain possession while running');
  assert.ok(Math.hypot(carry.after.x-carry.before.x,carry.after.y-carry.before.y)>20,
    'the carrier must move across the field');
  assert.ok(Math.hypot(carry.after.bx-carry.before.bx,carry.after.by-carry.before.by)>20,
    'the ball must travel with the carrier instead of staying behind');

  // A Blue touch must steal the ball and end the play.
  const turnover=await game.evaluate(()=>window.__challengeE2E.simulateBlueTouch());
  assert.equal(turnover.end,'perdeu','Blue contact must cause an immediate turnover');

  // The original PASS/SHOT button mode remains selectable.
  await game.locator('#pa').click();
  assert.ok(await game.locator('#pa').evaluate(node=>node.classList.contains('on')),'PASS button must activate aiming mode');
  await game.locator('#ch').click();
  assert.ok(await game.locator('#ch').evaluate(node=>node.classList.contains('on')),'SHOT button must activate aiming mode');
  await game.locator('#md').click();
  assert.match((await game.locator('#md').textContent()).trim(),/Difícil/,'difficulty mode must toggle using the original control');

  // Infinite mode generates a fresh playable scenario.
  await game.locator('#top button').last().click();
  await game.waitForFunction(()=>document.getElementById('msg')?.textContent!=='Criando uma jogada...',{timeout:8000});
  assert.equal((await api()).infinite,true,'Infinite mode must switch to the endless scenario generator');

  // Leaving the Challenge still asks for confirmation; dismissing keeps it open.
  let warningMessage='';
  page.once('dialog',async dialog=>{warningMessage=dialog.message();await dialog.dismiss()});
  await page.locator('.tab[data-tab="replays"]').click();
  assert.match(warningMessage,/progresso no Desafio será perdido/i,'tab exit must warn that progress will be lost');
  assert.equal(await page.locator('#challenge-tab').evaluate(node=>node.classList.contains('active')),true,'dismissing the warning must keep Challenge open');
  page.once('dialog',async dialog=>{warningMessage=dialog.message();await dialog.accept()});
  await page.locator('.tab[data-tab="replays"]').click();
  await page.waitForFunction(()=>document.querySelector('#replays-tab')?.classList.contains('active'),{timeout:5000});
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-tab')?.classList.contains('active'));
  const syntheticUnload=await page.evaluate(()=>{
    const event=new Event('beforeunload',{cancelable:true});
    return !window.dispatchEvent(event);
  });
  assert.equal(syntheticUnload,true,'the active Challenge must warn before a full page exit');
  assert.deepEqual(errors,[],'Challenge must not produce browser runtime errors');
  console.log('PASS Challenge original engine: ball carrying, Blue turnover, editable Blue positions, PASS/SHOT buttons, difficulty, infinite mode, exit warning');
}finally{
  await browser.close();
}
