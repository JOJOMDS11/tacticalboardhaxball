import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const baseUrl=process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173';
fs.mkdirSync('artifacts/challenge',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>{
    if(/getLayoutMap\(\) must be called from a top-level browsing context or allowed by the permission policy/.test(error.message)){
      console.warn('[known browser policy Challenge] '+error.message);
      return;
    }
    errors.push(error.stack||error.message);
  });
  await page.goto(baseUrl+'?challengeE2E=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove()).catch(()=>{});
  await page.evaluate(()=>localStorage.clear());
  await page.waitForSelector('#challengeTabButton');
  const assets=await page.evaluate(async()=>{
    const urls=['/assets/stadium-futsal.png','/assets/stadium-futsal-fallback.svg','/assets/fonts.css','/assets/paypal-logo.png'];
    return Promise.all(urls.map(async url=>{
      try{
        const response=await fetch(url,{cache:'no-store'});
        let naturalWidth=null;
        if(url.endsWith('.png')||url.endsWith('.svg')){
          const image=new Image();image.src=url;
          try{await image.decode();naturalWidth=image.naturalWidth}catch(_){}
        }
        return{url,ok:response.ok,naturalWidth};
      }catch(error){return{url,ok:false,error:error.message}}
    }));
  });
  assert.ok(assets.every(asset=>asset.ok),'all Challenge assets must be served locally: '+JSON.stringify(assets));
  assert.ok(assets.find(asset=>asset.url==='/assets/stadium-futsal.png')?.naturalWidth>0,'local stadium must decode');
  assert.equal(await page.locator('#challenge-app').count(),1,'Challenge must live inside the main application');
  assert.equal(await page.locator('iframe[src*="desafio-haxball"]').count(),0,'Challenge must not use an iframe');
  assert.equal(await page.locator('#challenge-app canvas#c').count(),1,'the Challenge field canvas must exist');
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:10000});
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.__challengeE2E,{timeout:10000});

  const stadium=await page.evaluate(async()=>await (await fetch('/assets/challenge-stadium.json')).json());
  assert.equal(stadium.source,'analyzeReplay > matches[0].stadium','physics must come from the original HBR2 stadium analyzer');
  assert.equal(stadium.stadiumName,'x3 do jojos','Challenge must use x3 do jojos');
  assert.deepEqual(stadium.ballPhysics,{radius:6.25,bCoef:0.4,invMass:1.5,damping:0.99});
  assert.deepEqual(stadium.playerPhysics,{radius:15,invMass:0.5,damping:0.96,acceleration:0.11,kickingAcceleration:0.083,kickStrength:5});
  const physicsConfig=await page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.physicsConfig());
  assert.equal(physicsConfig.stadium,'x3 do jojos');
  assert.equal(physicsConfig.field.halfWidth,550);
  assert.equal(physicsConfig.field.halfHeight,240);
  assert.equal(physicsConfig.field.goalHalfHeight,80);
  assert.deepEqual(physicsConfig.defenders,['keeper','press','mark'],'defense roles must be stable and deterministic');

  const canvas=page.locator('#challenge-app canvas#c');
  assert.equal(await canvas.evaluate(node=>node.width),1200,'drawing buffer width must remain unchanged');
  assert.equal(await canvas.evaluate(node=>node.height),585,'drawing buffer height must remain unchanged');
  const stage=page.locator('#challenge-app .challenge-field-stage');
  const stageRect=await stage.boundingBox();
  assert.ok(stageRect.width>900,'desktop field must remain large');
  assert.ok(Math.abs(stageRect.width/stageRect.height-2.05)<0.03,'field aspect ratio must stay consistent with Replay');
  assert.equal(await page.locator('#challenge-app #challengeOrders').count(),1,'action tags need their own mount');
  assert.equal(await page.locator('#challenge-app #pop').evaluate(node=>getComputedStyle(node).position),'relative','action bar must stay in normal layout, not over the field');
  await page.locator('#challenge-tab').screenshot({path:'artifacts/challenge/desafio-parte1-inicial.png',animations:'disabled'});

  const api=()=>page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.snapshot());
  const preview=()=>page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.preview());
  const clientPoint=world=>page.locator('#challenge-app').evaluate((node,p)=>node.__challengeE2E.clientPoint(p),world);
  const dragWorld=async(from,to)=>{
    const a=await clientPoint(from),b=await clientPoint(to);
    await page.mouse.move(a.x,a.y);
    await page.mouse.down();
    await page.mouse.move(b.x,b.y,{steps:12});
    await page.mouse.up();
  };
  const clickWorld=async(point)=>{
    const p=await clientPoint(point);
    await page.mouse.click(p.x,p.y);
  };

  // Deterministic possession setup, followed by real Playwright drags and clicks.
  const setup=await page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.prepareSequence());
  const gkDestination={x:-30,y:30};
  const vlDestination={x:150,y:40};
  await dragWorld(setup.players[0],gkDestination);
  await dragWorld(setup.players[1],vlDestination);
  let state=await api();
  assert.ok(state.orders.some(order=>order.type==='move'&&order.player==='GK'),'dragging GK must record a movement order');
  assert.ok(state.orders.some(order=>order.type==='move'&&order.player==='VL'),'dragging VL must record a movement order');
  await clickWorld(gkDestination);
  state=await api();
  assert.equal(state.selectedName,'GK','clicking a red player must select that player');

  // GK aims a pass at the VL's marked future position.
  await page.locator('#challenge-app #bp').click();
  await clickWorld(vlDestination);
  state=await api();
  const pass=state.orders.find(order=>order.type==='pass');
  assert.ok(pass,'the pass click must create a pass order');
  assert.equal(pass.player,'GK','the action must belong to the player shown in the bar');
  assert.equal(pass.receiver,'VL','the marked VL must be identified as the receiver');
  assert.equal(pass.receiverReady,true,'the same-physics timing solver must find the reception: '+JSON.stringify({pass,state,preview:await preview()}));
  assert.ok(pass.wait>=0,'pass timing must be calculated by the shared game integrator');

  // Select VL after the pass is planned. The action bar must say "vai receber".
  await clickWorld(vlDestination);
  assert.equal((await page.locator('#challenge-app #pn').textContent()).trim(),'VL vai receber:');
  assert.equal((await page.locator('#challenge-app #who').textContent()).trim(),'');

  // This was the reported bug: a second pass must give the exact rule notice.
  await page.locator('#challenge-app #bp').click();
  assert.equal((await page.locator('#challenge-app #msg').textContent()).trim(),
    'Só 1 passe por lance. VL pode chutar de primeira agora ou passar no próximo.',
    'second pass must explain the 1-pass limit and offer first-time shot');

  // Chute is allowed: it is stored as first touch and its aim is visibly dashed.
  await page.locator('#challenge-app #bc').click();
  await clickWorld({x:500,y:0});
  state=await api();
  const shot=state.orders.find(order=>order.type==='shot');
  assert.ok(shot,'VL must be able to queue a shot after receiving the pass');
  assert.equal(shot.player,'VL');
  assert.equal(shot.firstTouch,true,'first-time shot must wait for reception, then fire');
  assert.ok(shot.target[0]>0,'shot target must accept a full-angle point on the other side of the field');
  const forecast=await preview();
  assert.ok(forecast.lines.some(line=>line.type==='PASSE'&&line.kicked),'forecast must use the real HaxBall pass kick');
  assert.ok(forecast.lines.some(line=>line.type==='CHUTE'&&line.kicked),'forecast must execute the first-time shot after reception');
  await page.locator('#challenge-tab').screenshot({path:'artifacts/challenge/desafio-parte1-passe-e-primeira.png',animations:'disabled'});
  await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/desafio-parte1-acoes.png',animations:'disabled'});

  // Full HaxBall kick impulse: fixed kickStrength, preserving player momentum.
  const physics=await page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.physicsChecks());
  assert.ok(physics.wall.y<240&&physics.wall.vy<0,'ball must bounce from upper wall');
  assert.ok(physics.bottomWall.y>-240&&physics.bottomWall.vy>0,'ball must bounce from lower wall');
  assert.ok(physics.leftWall.x>-550&&physics.leftWall.vx>0,'ball must bounce from left wall');
  assert.ok(physics.rightWall.x<550&&physics.rightWall.vx<0,'ball must bounce from right wall');
  assert.ok(physics.post.vx<0&&physics.postLower.vx<0,'ball must bounce from both goal posts');
  for(const key of ['goalTop','goalBottom','leftGoalTop','leftGoalBottom']){
    assert.equal(physics[key].end,'gol',key+' must count a goal');
    assert.equal(physics[key].winner,'Você venceu',key+' must finish with Você venceu');
  }
  for(const key of ['nearPostTop','nearPostBottom']){
    assert.notEqual(physics[key].end,'gol',key+' must not pass through a post');
    assert.ok(key==='nearPostTop'?physics[key].vy<0:physics[key].vy>0,key+' must deflect from the post');
  }
  assert.ok(Math.abs(physics.momentumKick.vx-7.249)<.002,'fixed kick must add 5 plus kicking acceleration to existing x momentum');
  assert.ok(Math.abs(physics.momentumKick.vy-.917)<.002,'kick must preserve the existing y momentum plus kicking acceleration');
  assert.equal(physics.keeperReaction.seconds,0.2,'keeper reaction delay must be 0.2 seconds');
  assert.equal(physics.keeperReaction.after12.reactionFrames,12,'keeper must still be reacting after 12 frames');
  assert.equal(physics.keeperReaction.after12.y,0,'keeper must not move before its reaction delay expires');
  assert.equal(physics.keeperReaction.after13.reactionFrames,13,'keeper reaction must finish on frame 13');
  assert.ok(physics.keeperReaction.after13.y>0,'keeper must accelerate toward the ball crossing point after reacting');

  // The Challenge warns before switching to another in-app tab; dismissing keeps the session.
  let warningMessage='';
  page.once('dialog',async dialog=>{warningMessage=dialog.message();await dialog.dismiss()});
  await page.locator('.tab[data-tab="replays"]').click();
  assert.match(warningMessage,/progresso no Desafio será perdido/i,'tab exit must warn that progress will be lost');
  assert.equal(await page.locator('#challenge-tab').evaluate(node=>node.classList.contains('active')),true,'dismissing the warning must keep Challenge open');
  // Accepting the same warning leaves the Challenge and resets its pending orders.
  page.once('dialog',async dialog=>{warningMessage=dialog.message();await dialog.accept()});
  await page.locator('.tab[data-tab="replays"]').click();
  await page.waitForFunction(()=>document.querySelector('#replays-tab')?.classList.contains('active'),{timeout:5000});
  await page.waitForTimeout(50);
  await page.locator('#challengeTabButton').click();
  const afterReturn=await api();
  assert.equal(afterReturn.hasOrders,false,'confirmed exit must discard the Challenge progress when reopened');
  const syntheticUnload=await page.evaluate(()=>{
    const event=new Event('beforeunload',{cancelable:true});
    return !window.dispatchEvent(event);
  });
  assert.equal(syntheticUnload,true,'the active Challenge must warn before a full page exit even after a new session starts');

  assert.deepEqual(errors,[],'Challenge must not produce browser runtime errors');
  console.log('PASS Challenge v10 controls: move/select, fixed 360° pass/shot, destination-gated kick, VL receives, first-touch, exact second-pass warning, deterministic defense, stadium physics, exit warning');
  await page.close();
}finally{
  await browser.close();
}
