import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const baseUrl=process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173';
fs.mkdirSync('artifacts/challenge',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
async function installChallengeApiMock(page){
  let profile={
    id:'e2e-guest-profile',
    displayName:'Jogador-E2E',
    nicknameSet:true,
    provider:'guest',
    createdAt:Date.now(),
    stats:{matchesPlayed:0,totalWins:0,totalPoints:0,hardMatches:0,fixedChallengesWon:0,infiniteSessions:0,infiniteWins:0,bestScore:0,lastPlayedAt:0},
    bests:{}
  };
  let nextRun=0;
  const respond=(route,data,status=200)=>route.fulfill({
    status,contentType:'application/json',
    headers:{'cache-control':'no-store'},
    body:JSON.stringify(data)
  });
  await page.route('**/api/challenge/**',async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method(),path=url.pathname;
    if(path==='/api/challenge/config'&&method==='GET'){
      return respond(route,{guestEnabled:true,googleEnabled:false,googleClientId:''});
    }
    if(path==='/api/challenge/guest'&&method==='POST'){
      const body=request.postDataJSON()||{};
      profile={...profile,displayName:String(body.nickname||'Jogador-E2E'),nicknameSet:true};
      return respond(route,{profile,token:'e2e-guest-token',reused:false},201);
    }
    if(path==='/api/challenge/me'&&method==='GET'){
      return respond(route,{profile});
    }
    if(path==='/api/challenge/profile'&&method==='POST'){
      const body=request.postDataJSON()||{};
      profile={...profile,displayName:String(body.nickname||profile.displayName),nicknameSet:true};
      return respond(route,{profile});
    }
    if(path==='/api/challenge/history'&&method==='GET'){
      return respond(route,{stats:profile.stats,entries:[]});
    }
    if(path==='/api/challenge/leaderboard'&&method==='GET'){
      const board=url.searchParams.get('board')||'infinite-global';
      return respond(route,{board,week:null,date:null,entries:[],selfRank:null,selfScore:null});
    }
    if(path==='/api/challenge/runs'&&method==='POST'){
      const body=request.postDataJSON()||{};
      return respond(route,{runId:'e2e-run-'+(++nextRun),board:String(body.board||''),startedAt:Date.now()},201);
    }
    if(/^\/api\/challenge\/runs\/[^/]+\/finish$/.test(path)&&method==='POST'){
      const body=request.postDataJSON()||{};
      return respond(route,{accepted:true,duplicate:false,score:Number(body.score)||0,board:'e2e'});
    }
    return respond(route,{error:'Rota da API simulada não mapeada: '+method+' '+path},404);
  });
}
try{
  const page=await browser.newPage({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  await installChallengeApiMock(page);
  const errors=[];
  const consoleErrors=[];
  page.on('pageerror',error=>errors.push(error.stack||error.message));
  page.on('console',message=>{if(message.type()==='error')consoleErrors.push(message.text())});
  await page.goto(baseUrl+'?challengeE2E=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove()).catch(()=>{});
  await page.evaluate(()=>localStorage.clear());
  await page.waitForSelector('#challengeTabButton');
  assert.equal(await page.locator('#challenge-app').count(),1,'Challenge must live inside the main application');
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:15000});
  assert.equal(await page.locator('#challenge-app iframe').count(),1,'the Challenge tab must load the original game engine');
  const game=page.frames().find(frame=>frame.url().includes('/desafio-v13.html'));
  assert.ok(game,'the original Challenge page must be loaded in the tab');
  await game.locator('#c').waitFor({state:'attached'});
  assert.equal(await game.locator('#howToPlayButton').count(),1,'a large How to Play button must be visible');
  assert.equal(await game.locator('#howToPlayDialog').isVisible(),true,'the tutorial must open automatically on first visit');
  assert.match(await game.locator('#howToPlayCard').innerText(),/PASSE[\s\S]*CHUTE[\s\S]*3 vidas/,'the tutorial must explain passing, shooting and lives');
  await game.locator('#howToPlayClose').click();
  assert.equal(await game.locator('#howToPlayDialog').isVisible(),false,'the tutorial must close after acknowledgement');
  assert.equal(await game.getByRole('button',{name:'∞ Modo Infinito'}).count(),1,'V24 home screen must provide a distinct Infinite mode button');
  await game.waitForFunction(()=>/^Visitante · Jogador-/.test(document.getElementById('challengeIdentityName')?.textContent||''),{timeout:10000});
  const hardOption=game.getByRole('button',{name:'Difícil · 90s'});
  const easyOption=game.getByRole('button',{name:'Fácil · sem tempo'});
  await hardOption.click();
  assert.equal(await game.locator('#challengeNameGate').isVisible(),false,'an anonymous visitor must be allowed to choose Hard mode with the generated public alias');
  assert.equal(await hardOption.evaluate(node=>node.classList.contains('on')),true,'anonymous visitor must be able to select Hard mode');
  await game.evaluate(()=>localStorage.removeItem('jojoNickV1'));
  await easyOption.click();
  assert.equal(await game.locator('#challengeNameGate').isVisible(),false,'an anonymous visitor must also be allowed to choose Easy mode');
  assert.equal(await easyOption.evaluate(node=>node.classList.contains('on')),true,'anonymous visitor must be able to select Easy mode');
  await game.evaluate(()=>localStorage.removeItem('jojoNickV1'));
  await game.locator('#iniciar').click();
  assert.equal(await game.locator('#challengeNameGate').isVisible(),false,'anonymous daily challenge start must not require an email or a manually chosen nickname');
  await game.locator('#c').waitFor({state:'visible',timeout:10000});

  await page.waitForFunction(()=>{const frame=document.querySelector('#challenge-app iframe');const height=frame?.contentDocument?.body?.scrollHeight||0;return height>0&&frame.clientHeight>=height&&frame.clientHeight<=height+24;},{timeout:5000});
  try{
    await game.waitForFunction(()=>!!window.__challengeE2E,null,{timeout:10000});
  }catch(error){
    const frameState=await game.evaluate(()=>({url:location.href,readyState:document.readyState,hasCanvas:!!document.getElementById('c'),hasApi:!!window.__challengeE2E})).catch(()=>({url:game.url()}));
    throw new Error('Challenge iframe did not initialize its test API. Frame='+JSON.stringify(frameState)+'; page errors='+errors.join(' | ')+'; console errors='+consoleErrors.join(' | ')+'; wait='+error.message);
  }
  const physics=await game.evaluate(()=>window.__challengeE2E.physics());
  assert.equal(physics.playerAcceleration,0.11,'player acceleration must match BAZINGA.hbs');
  assert.equal(physics.playerKickingAcceleration,0.083,'kicking acceleration must match BAZINGA.hbs');
  assert.equal(physics.playerDamping,0.96,'player damping must match BAZINGA.hbs');
  assert.ok(Math.abs(physics.playerTerminalSpeed-2.64)<1e-9,'terminal movement speed must follow Haxball acceleration-then-damping integration');
  assert.ok(Math.abs(physics.playerKickingTerminalSpeed-1.992)<1e-9,'terminal kicking speed must follow Haxball kicking acceleration and damping');
  assert.equal(physics.ballRadius,6.25,'ball radius must match BAZINGA.hbs');
  assert.equal(physics.ballDamping,0.99,'ball damping must match BAZINGA.hbs');
  assert.equal(physics.playerInverseMass,0.5,'player inverse mass must match the BAZINGA stadium defaults');
  assert.equal(physics.playerBounce,0,'player bounce must match BAZINGA.hbs');
  assert.equal(physics.ballBounce,0.4,'ball bounce must match BAZINGA.hbs');
  assert.equal(physics.kickImpulse,7.5,'kick impulse must include ball inverse mass');
  assert.equal(await game.locator('#challenge-account').evaluate(node=>node.closest('#perfilPop')!==null&&node.closest('#perfilPop')?.querySelector('#challenge-ranking')===null),true,'the V24 account panel must use its own profile modal, separate from the ranking modal');
  const api=()=>game.evaluate(()=>window.__challengeE2E.snapshot());
  const gameHtml=await game.evaluate(async()=>await (await fetch(location.href)).text());
  assert.match(gameHtml,/function sim\(S0,o,def\)/,'the original possession and movement integrator must be active');
  assert.ok(gameHtml.includes('const esperando=!!kickOrder&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;'),'the first-lance shot must wait until the carrier reaches the future movement point');
  assert.match(gameHtml,/o\.k\?\.manualTarget/,'a selected pass destination must override automatic receiver tracking');
  assert.match(gameHtml,/drag===\x27c\x27&&o\.c/,'a selected carry action must support pointer-based destination edits');
  assert.match(gameHtml,/∞ Infinito/,'the original infinite mode must be available');
  assert.match(gameHtml,/const blueHits=s\.d\.map\(\(p,i\)=>\(\{team:'blue',i,d:dist\(p,b\)\}\)\)\.filter\(q=>q\.d<=PLAYER_BALL_CONTACT_DISTANCE\)/,'Blue contact must use the stadium player and ball radii');
  assert.match(gameHtml,/if\(first\?\.team==='blue'&&Math\.hypot\(b\.vx,b\.vy\)<=3\.5\)\{ev\.end='perdeu';ev\.who=first\.i;\}/,'V24 only ends the play on a first Blue contact when the ball speed permits the turnover');

  const canvas=game.locator('#c');
  assert.equal(await canvas.evaluate(node=>node.width),1200,'the original field drawing buffer width must remain unchanged');
  assert.equal(await canvas.evaluate(node=>node.height),540,'the original field drawing buffer height must remain unchanged');
  assert.equal(await game.locator('#top #iniciar').count(),1,'V24 must expose the daily five-challenge start control');
  assert.equal(await game.locator('#pa').count(),1,'the original PASS button must be present');
  assert.equal(await game.locator('#ch').count(),1,'the original SHOT button must be present');
  assert.equal((await game.locator('#go kbd').textContent()).trim(),'J','Play action must advertise the configured default J hotkey');
  await page.locator('#challenge-tab').screenshot({path:'artifacts/challenge/desafio-motor-original.png',animations:'disabled'});

  assert.equal(await game.locator('#editBlue').count(),0,'Blue positioning control must be removed from desktop and mobile layouts');
  const zoomAfterPinch=await game.evaluate(()=>{
    const canvas=document.getElementById('c');canvas.setPointerCapture=()=>{};
    const fire=(type,pointerId,clientX,clientY)=>canvas['on'+type]({pointerType:'touch',pointerId,clientX,clientY,preventDefault(){}});
    fire('pointerdown',101,120,120);fire('pointerdown',102,220,120);fire('pointermove',102,280,120);
    const zoom=window.__challengeE2E.view().zoom;
    fire('pointerup',102,280,120);fire('pointerup',101,120,120);
    return zoom;
  });
  assert.ok(zoomAfterPinch>1.2,'two-finger pinch must zoom the field on mobile');
  await game.evaluate(()=>document.getElementById('resetFieldZoom').click());
  assert.equal((await game.evaluate(()=>window.__challengeE2E.view().zoom)),1,'mobile zoom reset must restore the full field');

  // Use the original motor: the ball stays attached while the carrier runs with it.
  await game.evaluate(()=>{const a=window.__challengeE2E;a.setBluePosition(0,-530,220);a.setBluePosition(1,-530,-220);a.setBluePosition(2,530,220);a.setPossession(0)});
  const carry=await game.evaluate(()=>window.__challengeE2E.simulateCarry(0,100,50));
  assert.equal(carry.possessor,0,'the player must retain possession while running');
  assert.ok(Math.hypot(carry.after.x-carry.before.x,carry.after.y-carry.before.y)>20,
    'the carrier must move across the field');
  assert.ok(Math.hypot(carry.after.bx-carry.before.bx,carry.after.by-carry.before.by)>20,
    'the ball must travel with the carrier instead of staying behind');
  const dribbleAngle=Math.atan2(Math.sin(carry.ballAngle-carry.targetAngle),Math.cos(carry.ballAngle-carry.targetAngle));
  assert.ok(Math.abs(dribbleAngle)<0.45,'the ball must stay in front of the carrier in the chosen movement direction');

  const directedPass=await game.evaluate(()=>window.__challengeE2E.simulateDirectedPass());
  const movingPass=await game.evaluate(()=>window.__challengeE2E.simulateMovingReceiverPass());
  console.log('MOVING_RECEIVER_PASS_DIAGNOSTIC',JSON.stringify(movingPass));
  assert.equal(movingPass.pass,1,'a moving receiver must be able to meet a dynamically aimed pass');
  assert.equal(movingPass.possessor,1,'the moving receiver must keep possession after the ball reaches him');
  assert.ok(movingPass.receiverY>0,'the receiver movement order must continue during the pass flight');
  assert.ok(Math.abs(movingPass.aimY-movingPass.staticAimY)>5,'the future pass point must follow the receiver movement');
  const interceptedPass=await game.evaluate(()=>window.__challengeE2E.simulateBlueInterceptionOfPass());
  assert.equal(interceptedPass.end,'perdeu','Blue must still intercept a pass crossing its position');
  const moveThenShoot=await game.evaluate(()=>window.__challengeE2E.simulateMoveThenShoot());
  assert.ok(moveThenShoot.kick,'a carrier with a movement order must still be able to shoot');
  assert.ok(moveThenShoot.kick.playerX>moveThenShoot.target.x-25,'the shot must be released from the future movement point, not the original position');
  assert.ok(moveThenShoot.kick.playerY>moveThenShoot.target.y-25,'the carrier must reach the future point before shooting');
  assert.ok(Math.hypot(moveThenShoot.kick.playerX-moveThenShoot.target.x,moveThenShoot.kick.playerY-moveThenShoot.target.y)<30,'the shot origin must be at the carrier future point, not its original position');
  const movingKick=await game.evaluate(()=>window.__challengeE2E.simulateCarryAndPassWhileMoving());
  assert.ok(movingKick.kick,'the moving carrier must complete the pass while still moving');
  assert.ok(movingKick.kickX>movingKick.startX+1,'the carrier must keep moving while turning and kicking');
  assert.equal(directedPass.pass,1,'a pass aimed at a selected teammate must be received by that teammate');
  assert.equal(directedPass.possessor,1,'the selected receiver must take possession after the pass');

  // A Blue touch must steal the ball and end the play.
  const turnover=await game.evaluate(()=>window.__challengeE2E.simulateBlueTouch());
  assert.equal(turnover.end,'perdeu','Blue contact must cause an immediate turnover');

  // The original PASS/SHOT button mode remains selectable.
  await game.locator('#pa').click();
  assert.ok(await game.locator('#pa').evaluate(node=>node.classList.contains('on')),'PASS button must activate aiming mode');
  await game.locator('#ch').click();
  assert.ok(await game.locator('#ch').evaluate(node=>node.classList.contains('on')),'SHOT button must activate aiming mode');

  // Return to the V24 home screen, then open Infinite mode from its own menu.
  await game.locator('#voltar').click();
  await game.evaluate(()=>localStorage.removeItem('jojoNickV1'));
  await game.getByRole('button',{name:'∞ Modo Infinito'}).click();
  assert.equal(await game.locator('#challengeNameGate').isVisible(),false,'anonymous visitor must enter Infinite mode without manually creating a named account');
  await game.waitForFunction(()=>/tem solução em \d+ lance\(s\)\./.test(document.getElementById('msg')?.textContent||''),{timeout:15000});
  const generatedMessage=await game.locator('#msg').textContent();
  const plannedSteps=Number(generatedMessage.match(/tem solução em (\d+) lance\(s\)\./)?.[1]||0);
  assert.ok(plannedSteps>0,'Infinite mode must display a scenario with a physics-validated path to goal');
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
  // Mobile devices also use V24; its responsive CSS and pointer controls handle touch.
  const mobilePage=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'});
  const mobileErrors=[];
  mobilePage.on('pageerror',error=>mobileErrors.push(error.stack||error.message));
  await installChallengeApiMock(mobilePage);
  await mobilePage.goto(baseUrl+'?challengeE2E=1',{waitUntil:'domcontentloaded',timeout:30000});
  await mobilePage.locator('#replayWhatsNewDialog').evaluate(node=>node.remove()).catch(()=>{});
  assert.equal(await mobilePage.locator('#mobileExperienceNotice').isVisible(),true,'mobile visitors must see the experience notice on the initial screen');
  assert.match(await mobilePage.locator('#mobileExperienceNotice').textContent(),/Quadro Tático.*Replay.*não funcionar tão bem/i,'the initial notice must explain that Board and Replay are less suitable on phones');
  assert.match(await mobilePage.locator('#mobileExperienceNotice').textContent(),/Desafio foi aperfeiçoado para celular/i,'the initial notice must promote the mobile-optimized Challenge');
  assert.equal(await mobilePage.locator('#challengeTabButton .mobile-tab-note').textContent(),'Aperfeiçoado para celular','the Challenge tab must show its mobile optimization label');
  await mobilePage.locator('#continueMobileExperience').click();
  assert.equal(await mobilePage.locator('#mobileExperienceNotice').isVisible(),false,'the initial mobile notice must be dismissible');
  // Add the E2E flag before V24's first navigation so its inline test API is initialized.
  await mobilePage.route('**/desafio-v13.html**',route=>{const url=new URL(route.request().url());url.searchParams.set('challengeE2E','1');return route.continue({url:url.toString()})});
  await mobilePage.locator('#challengeTabButton').click();
  await mobilePage.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:15000});
  const mobileFrameElement=mobilePage.locator('#challenge-app iframe');
  assert.ok((await mobileFrameElement.getAttribute('src')).includes('/desafio-v13.html'), 'mobile devices must load V24');
  const mobileGame=mobilePage.frames().find(frame=>frame.url().includes('/desafio-v13.html')&&new URL(frame.url()).searchParams.has('challengeE2E'));
  assert.ok(mobileGame,'the V24 Challenge document must be loaded on mobile');
  await mobileGame.locator('#c').waitFor({state:'attached'});
  if(await mobileGame.locator('#howToPlayDialog').isVisible())await mobileGame.locator('#howToPlayClose').evaluate(node=>node.click());
  await mobileGame.waitForFunction(()=>/^Visitante · Jogador-/.test(document.getElementById('challengeIdentityName')?.textContent||''),{timeout:10000});
  await mobileGame.locator('#iniciar').click();
  assert.equal(await mobileGame.locator('#challengeNameGate').isVisible(),false,'mobile anonymous players must also start the daily challenge without a chosen nickname');
  await mobileGame.locator('#c').waitFor({state:'visible',timeout:10000});
  assert.equal(await mobileGame.locator('#c').evaluate(node=>node.width),1200,'mobile must reuse the same 1200px logical field');
  assert.equal(await mobileGame.locator('#c').evaluate(node=>node.height),540,'mobile must reuse the same 540px logical field');
  assert.equal(await mobileGame.locator('#editBlue').count(),0,'Blue positioning must remain absent on mobile');
  assert.match(await mobileGame.title(),/Desafio v24/,'mobile devices must receive V24');
  assert.equal(await mobileGame.locator('#fieldZoomTools').isVisible(),true,'V24 must expose touch zoom controls on phones');
  assert.equal(await mobileGame.locator('#resetFieldZoom').count(),1,'mobile zoom reset control must be present');
  assert.equal(await mobileGame.locator('#c').evaluate(node=>getComputedStyle(node).touchAction),'none','mobile field must accept touch gestures');
  await mobileGame.locator('#contaBtn').click();
  assert.equal(await mobileGame.locator('#challenge-account').count(),1,'the anonymous profile and nickname controls must remain available on mobile');
  assert.equal(await mobileGame.locator('#challenge-account').isVisible(),true,'the profile modal must expose the account panel on mobile');
  assert.equal(await mobileGame.locator('#challengeNicknameForm').count(),1,'the anonymous nickname form must remain mounted on mobile');
  await mobileGame.locator('#perfilPop .topo button').click();
  await mobileGame.locator('#voltar').click();
  assert.equal(await mobileGame.locator('#nomeCasa').isVisible(),true,'the anonymous nickname panel must be visible on the V24 home screen');
  assert.equal(await mobileGame.locator('#challengeNickname').isVisible(),true,'anonymous players must be able to choose their public nickname on mobile');
  assert.deepEqual(mobileErrors,[],'mobile Challenge must not produce browser runtime errors');
  await mobilePage.close();


  const goalkeeperRush=await game.evaluate(()=>window.__challengeE2E.simulateMidfieldDribbleAndShot());
  console.log('GOALKEEPER_RUSH_DIAGNOSTIC',JSON.stringify(goalkeeperRush));
  assert.ok(goalkeeperRush.goalkeeperAdvanced>=80,'the goalkeeper must leave the goal line and challenge a carrier advancing from midfield');
  assert.equal(goalkeeperRush.shotCount,1,'the midfield dribble test must reach the planned shot');
  const endpointDrag=await game.evaluate(()=>window.__challengeE2E.testMovementEndpointDrag());
  assert.equal(endpointDrag.dragStarted,true,'clicking the end of a movement line must start direct line editing');
  assert.ok(Math.hypot(endpointDrag.after.x-endpointDrag.before.x,endpointDrag.after.y-endpointDrag.before.y)>20,
    'dragging from the line endpoint must update the movement destination');

  assert.equal(await game.locator('#repeatSame').evaluate(node=>node.hidden),true,'same-scenario replay must stay exclusive to the HBR2 Beta playtest, not the public Challenge');

  assert.deepEqual(errors,[],'Challenge must not produce browser runtime errors');
  console.log('PASS Challenge desktop/mobile routing: separate mobile HTML, shared engine, field dimensions, anonymous profile, no Blue positioning, pinch zoom, ball carrying, Blue turnover, PASS/SHOT, difficulty, infinite mode');
}finally{
  await browser.close();
}
