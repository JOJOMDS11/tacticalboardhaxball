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
    // Chromium may reject the optional keyboard layout API in a headless page;
    // the same browser permission-policy warning is already excluded by the room browser test.
    if(/getLayoutMap\(\) must be called from a top-level browsing context or allowed by the permission policy/.test(error.message)){
      console.warn('[known browser policy Challenge] '+error.message);
      return;
    }
    errors.push(error.stack||error.message);
  });
  await page.goto(baseUrl+'?challengeE2E=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove());
  await page.evaluate(()=>localStorage.clear());
  await page.waitForSelector('#challengeTabButton');
  const selfHostedAssets=await page.evaluate(async()=>{
    const urls=['/assets/stadium-futsal.png','/assets/flags/br.svg','/assets/flags/us.svg',
      '/assets/flags/tr.svg','/assets/flags/es.svg','/assets/paypal-logo.png','/assets/fonts.css'];
    return await Promise.all(urls.map(async url=>{
      try{
        const response=await fetch(url,{signal:AbortSignal.timeout(4000),cache:'no-store'});
        const contentType=response.headers.get('content-type')||'';
        let naturalWidth=null;
        if(url.endsWith('.png')||url.endsWith('.svg')){
          const image=new Image();image.src=url;
          try{await image.decode();naturalWidth=image.naturalWidth;}catch(_){}
        }
        return{url,ok:response.ok,contentType,naturalWidth};
      }catch(error){return{url,ok:false,error:error.message};}
    }));
  });
  assert.ok(selfHostedAssets.every(asset=>asset.ok),'all requested UI assets must be served from the local site: '+JSON.stringify(selfHostedAssets));
  assert.ok(selfHostedAssets.find(asset=>asset.url==='/assets/stadium-futsal.png')?.naturalWidth>0,'the downloaded field image must decode locally');
  assert.ok(selfHostedAssets.find(asset=>asset.url==='/assets/paypal-logo.png')?.naturalWidth>0,'the downloaded PayPal logo must decode locally');
  assert.equal(await page.locator('#challenge-app').count(),1,'Challenge root must exist in the main page');
  assert.equal(await page.locator('iframe[src*="desafio-haxball"]').count(),0,'Challenge must not be embedded in an iframe');
  assert.equal(await page.locator('script[src*="cdn.tailwindcss.com"]').count(),0,'Challenge must not depend on a third-party Tailwind runtime');
  assert.equal(await page.locator('#challenge-app canvas#c').count(),1,'the interactive field canvas must be in the page');
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:10000});
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.__challengeE2E,{timeout:10000});
  const stadium=await page.evaluate(async()=>await (await fetch('/assets/challenge-stadium.json')).json());
  assert.equal(stadium.source,'analyzeReplay > matches[0].stadium','physics must originate in the original HBR2 analyzer output');
  assert.equal(stadium.stadiumName,'x3 do jojos','Challenge must use the requested original stadium');
  assert.deepEqual(stadium.ballPhysics,{radius:6.25,bCoef:0.4,invMass:1.5,damping:0.99});
  assert.deepEqual(stadium.playerPhysics,{radius:15,invMass:0.5,damping:0.96,acceleration:0.11,kickingAcceleration:0.083,kickStrength:5});
  const physicsConfig=await page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.physicsConfig());
  assert.equal(physicsConfig.stadium,'x3 do jojos');
  assert.equal(physicsConfig.field.halfWidth,550);
  assert.equal(physicsConfig.field.halfHeight,240);
  assert.equal(physicsConfig.field.goalHalfHeight,80);
  assert.equal(physicsConfig.playerLimits.halfWidth,620);
  assert.equal(physicsConfig.playerLimits.halfHeight,270);
  await page.waitForFunction(()=>document.querySelectorAll('#challenge-app #tabs [data-c]').length===5,{timeout:10000});
  assert.equal((await page.locator('#challenge-app #challengeGuide').textContent()).trim(),'Arraste um vermelho','the step guide must begin by asking for a red player');
  const howButton=page.locator('#challenge-app #howToPlayButton');
  const howModal=page.locator('#challenge-app #howToPlayModal');
  await howButton.click();
  assert.equal(await howModal.isVisible(),true,'How to Play modal must open');
  assert.match(await howModal.textContent(),/Objetivo: fazer gol em até três lances/i);
  assert.match(await howModal.textContent(),/mire onde o companheiro VAI estar/i);
  await page.locator('#challenge-app #howToPlayClose').click();
  assert.equal(await howModal.isVisible(),false,'X must close the How to Play modal');
  await howButton.click();
  await page.keyboard.press('Escape');
  assert.equal(await howModal.isVisible(),false,'Escape must close the How to Play modal');
  assert.equal(await page.locator('#challenge-app #headerLives').count(),1,'Challenge lives counter must be mounted inside the component');
  const canvas=page.locator('#challenge-app canvas#c');
  assert.equal(await canvas.evaluate(node=>node.width),1200,'challenge field must retain a 1200px drawing buffer');
  assert.equal(await canvas.evaluate(node=>node.height),585,'challenge field must use Replay landscape proportions');
  const canvasStyle=await canvas.evaluate(node=>({position:getComputedStyle(node).position,display:getComputedStyle(node).display}));
  assert.equal(canvasStyle.position,'static','the Challenge canvas must override the global absolute canvas rule');
  assert.equal(canvasStyle.display,'block','the Challenge canvas must remain visible');
  const stage=page.locator('#challenge-app .challenge-field-stage');
  const actionBar=page.locator('#challenge-app #pop');
  const stageInfo=await stage.evaluate(node=>({width:node.getBoundingClientRect().width,height:node.getBoundingClientRect().height,background:getComputedStyle(node).backgroundImage}));
  assert.ok(stageInfo.width>900,'Challenge field should be large on desktop');
  assert.ok(Math.abs(stageInfo.width/stageInfo.height-2.05)<0.03,'Challenge field must match the Replay 2.05:1 ratio');
  assert.match(stageInfo.background,/\/assets\/stadium-futsal\.png/,'Challenge must use the downloaded local stadium image');
  assert.match(stageInfo.background,/data:image\/svg\+xml/,'Challenge must retain a local visual fallback if the shared stadium asset is unavailable');
  const statusGrid=await page.locator('#challenge-app #statModo').evaluate(node=>({display:getComputedStyle(node.parentElement.parentElement).display,cellDisplay:getComputedStyle(node.parentElement).display,cellDirection:getComputedStyle(node.parentElement).flexDirection}));
  assert.deepEqual(statusGrid,{display:'grid',cellDisplay:'flex',cellDirection:'column'},'Challenge status values must remain readable without Tailwind');
  const statusLabel=await page.locator('#challenge-app #statModo').evaluate(node=>{
    const style=getComputedStyle(node.previousElementSibling);
    return{display:style.display,width:style.width,height:style.height,background:style.backgroundColor};
  });
  assert.equal(statusLabel.display,'block','Modo atual must be a readable label, not a tiny status dot');
  assert.notEqual(statusLabel.width,'11px','Modo atual must not collapse to a dot');
  assert.notEqual(statusLabel.height,'11px','Modo atual must not collapse to a dot');
  const shellWidth=await page.locator('#challenge-tab .challenge-app-shell').evaluate(node=>node.getBoundingClientRect().width);
  assert.ok(shellWidth>1500,'Challenge shell must use the full Replay workspace width');
  assert.equal(await page.locator('#challenge-app .challenge-sidebar').count(),1,'How to Play, Status and Support cards must be in the right column');
  assert.equal(await page.locator('#challenge-app .challenge-support-card .challenge-pix-button').count(),1,'PIX support button must be present');
  assert.match(await page.locator('#challenge-app .challenge-support-card .challenge-paypal-button').getAttribute('href'),/paypal\.com\/donate/,'PayPal support must have a working destination');
  const activeStyle=await page.locator('#challenge-app #easy').evaluate(node=>getComputedStyle(node).backgroundColor);
  assert.equal(activeStyle,'rgb(141, 18, 201)','active mode must use the local purple theme');
  const pixels=await canvas.evaluate(node=>{
    const data=node.getContext('2d').getImageData(0,0,node.width,node.height).data;
    let count=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)count++;
    return count;
  });
  assert.ok(pixels>1000,'Challenge canvas must draw the initial players and ball');

  // Keep a user-visible browser screenshot of the finished Challenge layout.
  await page.locator('#challenge-tab').screenshot({path:'artifacts/challenge/desafio-inspiracao.png',animations:'disabled'});

  const snapshot=()=>page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.snapshot());
  const preview=()=>page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.preview());
  const waitIdle=()=>page.waitForFunction(()=>document.getElementById('challenge-app')?.__challengeE2E?.snapshot().busy===false,{timeout:20000});
  const clientPoint=world=>page.locator('#challenge-app').evaluate((node,p)=>node.__challengeE2E.clientPoint(p),world);
  const dragWorld=async(from,to)=>{
    const a=await clientPoint(from),b=await clientPoint(to);
    await page.mouse.move(a.x,a.y);
    await page.mouse.down();
    await page.mouse.move(b.x,b.y,{steps:10});
    await page.mouse.up();
  };
  const selectCarrier=async()=>{
    const state=await snapshot();
    const target=state.ball;
    const candidates=state.players.map((point,index)=>({
      index,point,dist:Math.hypot(point.x-target.x,point.y-target.y)
    })).sort((a,b)=>a.dist-b.dist);
    const tried=[];
    for(const candidate of candidates){
      await dragWorld(candidate.point,target);
      const forecast=await preview();
      if(forecast?.contacts?.[candidate.index]){
        const popup=await page.locator('#challenge-app #pop').evaluate(node=>{
          const r=node.getBoundingClientRect(),f=document.querySelector('#challenge-app .challenge-field-stage').getBoundingClientRect();
          return{visible:getComputedStyle(node).display!=='none'&&!node.hidden,position:getComputedStyle(node).position,
            top:r.top,bottom:r.bottom,fieldTop:f.top,fieldBottom:f.bottom};
        });
        assert.equal(popup.visible,true,'the fixed action bar must open when the red player reaches the ball: '+JSON.stringify({state:await snapshot(),forecast}));
        assert.equal(popup.position,'relative','the action bar must not overlay the field');
        assert.ok(popup.bottom<=popup.fieldTop+1,'Passe and Chute must be in the fixed bar above the field: '+JSON.stringify(popup));
        return target;
      }
      tried.push({player:candidate.index+1,contact:false});
      await page.locator('#challenge-app #clr').click();
    }
    throw new Error('No red player reached the ball in the simulated order: '+JSON.stringify({scenario:state.scenario,ball:target,players:state.players,tried,forecast:await preview()}));
  };
  let passProof=null,shotProof=null;
  for(let scenario=0;scenario<5;scenario++){
    if(scenario>0)await page.locator('#challenge-app #tabs [data-c="'+scenario+'"]').click();
    await waitIdle();
    assert.equal((await snapshot()).scenario,scenario,'each of the five scenarios must load');
    if((await snapshot()).mode==='hard'){
      await page.locator('#challenge-app #easy').click();
      await waitIdle();
    }
    assert.equal((await snapshot()).mode,'easy','each scenario must be checked in Easy mode');
    assert.equal((await snapshot()).lives,3,'each easy challenge must begin with three lives');
    assert.equal(await page.locator('#challenge-app #easy').getAttribute('aria-pressed'),'true','Easy mode button must show its active state');
    assert.equal(await page.locator('#challenge-app canvas#c').count(),1,'each challenge must retain its field canvas');
    const visiblePixels=await page.locator('#challenge-app canvas#c').evaluate(canvas=>{
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let count=0;for(let i=3;i<data.length;i+=4)if(data[i])count++;return count;
    });
    assert.ok(visiblePixels>1000,'each scenario must draw its players and ball');

    if(scenario===0){
      const ball=await selectCarrier();
      assert.equal((await snapshot()).guide,'Escolha Passe ou Chute','a reachable player must advance the guide to the pass/shot step');
      const selectedBeforeHotkey=(await snapshot()).selectedPlayer;
      await page.keyboard.press('1');
      assert.equal((await snapshot()).selectedPlayer,0,'1 must select the first player while Challenge is open');
      await page.keyboard.press(String(selectedBeforeHotkey+1));
      assert.equal((await snapshot()).selectedPlayer,selectedBeforeHotkey,'the selected carrier can be restored after keyboard validation');
      const firstPreview=await preview();
      assert.equal(firstPreview.redEnd.length,3,'prediction must expose only the three red players');
      assert.equal(firstPreview.contacts.filter(Boolean).length>0,true,'physics preview must detect an actual red-player/ball meeting');
      assert.ok(firstPreview.ballSamples>0,'a movement-only order must already forecast the ball position');
      assert.ok(firstPreview.ballSamples<=1400,'the shared forecast must run until settle or the documented simulation cap');
      assert.ok(firstPreview.playerEnd?.length===6,'the forecast must return final ghost positions for every player');
      assert.deepEqual(firstPreview.lines,[],'a movement-only order must not invent a pass or shot');
      assert.equal(firstPreview.blueEnd,undefined,'the preview must not expose future blue-player positions');
      await page.locator('#challenge-app #bp').click();
      assert.match((await snapshot()).guide,/arraste para mirar o passe/i);
      await dragWorld(ball,{x:Math.min(430,495),y:22});
      assert.equal((await snapshot()).intent,'pass','dragging a pass target must store a pass order');
      const strongPassPower=(await snapshot()).powerPercent;
      assert.ok(strongPassPower>=90,'a long drag must produce near-maximum pass strength: '+strongPassPower);
      await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/passe-forca-forte.png',animations:'disabled'});
      assert.equal((await snapshot()).guide,'Clique em Jogar lance','after aiming, the guide must prompt to play the move');
       const aimedBar=await page.locator('#challenge-app #pop').evaluate(node=>({
         visible:!node.hidden&&getComputedStyle(node).display!=='none',
         position:getComputedStyle(node).position,
         bottom:node.getBoundingClientRect().bottom,
         fieldTop:document.querySelector('#challenge-app .challenge-field-stage').getBoundingClientRect().top
       }));
       assert.equal(aimedBar.visible,true,'the fixed Passe/Chute bar must remain visible after aiming');
       assert.equal(aimedBar.position,'relative','the fixed action bar must stay outside the field');
       assert.ok(aimedBar.bottom<=aimedBar.fieldTop+1,'the action bar must remain above the field after aiming');
      const passPreview=await preview();
      assert.ok(passPreview.lines.some(line=>line.type==='PASSE'&&line.kicked&&line.points.length>1),'a pass preview must follow the real kicked-ball physics');
      assert.ok(passPreview.lines[0].points[0].speed>0,'trajectory must carry measured physics speed');
      assert.ok(passPreview.ballSamples>=150,'the shot/pass prediction must keep tracing the ball until it slows down');
      assert.ok(passPreview.ballEndSpeed<0.1,'the predicted ball path must end at rest: '+passPreview.ballEndSpeed);
      if(scenario===0)passProof=await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/passe.png',animations:'disabled'});

      // Replace the pass order with a shot order and verify its orange-tip trajectory.
      await page.locator('#challenge-app #bc').click();
      const nextBall=(await snapshot()).ball;
      await dragWorld(nextBall,{x:510,y:0});
      assert.equal((await snapshot()).intent,'shot','dragging a shot target must store a shot order');
      const shotPreview=await preview();
      assert.ok(shotPreview.lines.some(line=>line.type==='CHUTE'&&line.kicked&&line.points.length>1),'a shot preview must follow the real kicked-ball physics');
      shotProof=await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/chute.png',animations:'disabled'});
      await page.keyboard.press('Control+z');
      assert.equal((await snapshot()).intent,'pass','Ctrl+Z must undo the latest shot and restore the pass order');

      // A short drag must remain a genuinely weak pass, not the fixed old 4.2 kick.
      await page.locator('#challenge-app #clr').click();
      await selectCarrier();
      await page.locator('#challenge-app #bp').click();
      const weakStart=(await snapshot()).ball;
      await dragWorld(weakStart,{x:weakStart.x+4,y:weakStart.y+1});
      const weakState=await snapshot(),weakPower=weakState.powerPercent;
      assert.ok(weakPower>0&&weakPower<15,'a short drag must produce a weak pass: '+JSON.stringify({weakPower,weakStart,ballAfter:weakState.ball,aimBaseAngle:weakState.aimBaseAngle,aimAngle:weakState.aimAngle,aimDragDebug:weakState.aimDragDebug}));
      const weakPoint=await clientPoint(weakStart);
      await page.mouse.move(weakPoint.x,weakPoint.y);
      await page.mouse.wheel(0,-1);
      const wheelPower=(await snapshot()).powerPercent;
      assert.equal(wheelPower,Math.min(100,weakPower+2),'one mouse-wheel increment must fine-adjust kick strength by 2%');
      await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/passe-forca-fraca.png',animations:'disabled'});

      // Approach the same ball from three distinct sides; the contact direction must rotate with the run-up.
      await page.locator('#challenge-app #clr').click();
      const coneAngles=[{name:'esquerda',angle:0},{name:'por-tras',angle:Math.PI/2},{name:'direita',angle:Math.PI}];
      const measured=[];
      for(const item of coneAngles){
        const setup=await page.locator('#challenge-app').evaluate((node,angle)=>node.__challengeE2E.prepareApproach(angle),item.angle);
        await dragWorld(setup.start,setup.target);
        const coneState=await snapshot(),conePreview=await preview(),contact=conePreview?.contacts?.[0];
        assert.ok(contact,'the browser drag must register a real player/ball contact from '+item.name+': '+JSON.stringify({setup,coneState,conePreview}));
        const delta=Math.atan2(Math.sin(contact.baseAngle-item.angle),Math.cos(contact.baseAngle-item.angle));
        assert.ok(Math.abs(delta)<0.35,'the contact direction should follow the '+item.name+' run-up: '+JSON.stringify({requested:item.angle,actual:contact.baseAngle}));
        assert.equal(coneState.selectedPlayer,0,'the dragged player must become the selected carrier');
        assert.equal(await page.locator('#challenge-app #pop').isVisible(),true,'the possession action bar must appear after contact');
        measured.push(contact.baseAngle);
        await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/cone-'+item.name+'.png',animations:'disabled'});
      }
      const angularDifferences=[Math.abs(Math.atan2(Math.sin(measured[0]-measured[1]),Math.cos(measured[0]-measured[1]))),
        Math.abs(Math.atan2(Math.sin(measured[1]-measured[2]),Math.cos(measured[1]-measured[2])))];
      assert.ok(angularDifferences.every(value=>value>1.0),'left/back/right approaches must visibly change the cone direction: '+JSON.stringify({measured,angularDifferences}));

      // A pointer drag outside the 30° cone must clamp the arrow to its edge.
      await page.locator('#challenge-app #clr').click();
      const clampBall=await selectCarrier();
      const clampState=await snapshot(),clampIndex=clampState.selectedPlayer;
      const clampContact=(await preview()).contacts[clampIndex];
      assert.ok(clampContact,'the clamp test must begin from a confirmed ball contact');
      await page.locator('#challenge-app #bc').click();
      const outsideAngle=clampContact.baseAngle+Math.PI/2;
      await dragWorld(clampBall,{x:clampBall.x+Math.cos(outsideAngle)*180,y:clampBall.y+Math.sin(outsideAngle)*180});
      const clamped=await snapshot();
      const clampedDelta=Math.atan2(Math.sin(clamped.aimAngle-clamped.aimBaseAngle),Math.cos(clamped.aimAngle-clamped.aimBaseAngle));
      assert.ok(Math.abs(clampedDelta-Math.PI/6)<0.04,'the aim arrow must stop at the 30° cone edge: '+JSON.stringify(clamped));
      await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/cone-limite-30-graus.png',animations:'disabled'});

      await page.locator('#challenge-app #tabs [data-c="0"]').click();
      await waitIdle();
      const contactAfterReset=await selectCarrier();
      await page.locator('#challenge-app #bp').click();
      await dragWorld(contactAfterReset,{x:Math.min(430,495),y:22});
      assert.equal((await snapshot()).intent,'pass','the test state must be restored to a pass order');
    }

    await page.locator('#challenge-app #hard').click();
    await waitIdle();
    assert.equal((await snapshot()).mode,'hard','Hard mode must initialize for every scenario');
    assert.equal(await page.locator('#challenge-app #hard').getAttribute('aria-pressed'),'true','Hard mode button must show its active state');
    if(scenario===0){
      const hardBall=await selectCarrier();
      await page.locator('#challenge-app #bc').click();
      await dragWorld(hardBall,{x:510,y:-18});
      const hardShot=await preview();
      assert.ok(hardShot.lines.some(line=>line.type==='CHUTE'&&line.kicked),'Hard mode must forecast a real shot trajectory');
      await page.locator('#challenge-app #go').click();
      assert.match(await page.locator('#challenge-app #go').textContent(),/Salvar lance 2/);
      await page.locator('#challenge-app #go').click();
      assert.match(await page.locator('#challenge-app #go').textContent(),/Simular os 3 lances/);
      await page.locator('#challenge-app #go').click();
      await waitIdle();
    }
    if(scenario<4){
      await page.locator('#challenge-app #easy').click();
      await waitIdle();
    }
  }
  // Build one readable proof image with the real pass and shot setups side by side.
  assert.ok(passProof&&shotProof,'the browser test must capture both configured actions');
  const proof=await browser.newPage({viewport:{width:2800,height:900},deviceScaleFactor:1});
  await proof.setContent(`<!doctype html><html><head><style>
    *{box-sizing:border-box}body{margin:0;padding:18px;background:#100f15;color:#f5eaff;font:700 18px Arial,sans-serif}
    main{display:grid;grid-template-columns:1fr 1fr;gap:18px}figure{margin:0;padding:12px;border:1px solid #554064;border-radius:12px;background:#1b1821}
    figcaption{margin:0 0 10px;color:#e8c8ff;letter-spacing:.04em}img{display:block;width:100%;height:auto;border-radius:7px}
  </style></head><body><main>
    <figure><figcaption>PASSE · trajetória real da bola</figcaption><img src="data:image/png;base64,${passProof.toString('base64')}"></figure>
    <figure><figcaption>CHUTE · trajetória real da bola</figcaption><img src="data:image/png;base64,${shotProof.toString('base64')}"></figure>
  </main></body></html>`);
  await proof.screenshot({path:'artifacts/challenge/passe-e-chute-montados.png',fullPage:true});
  await proof.close();


  const physics=await page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.physicsChecks());
  assert.ok(physics.wall.y<240 && physics.wall.vy<0,'ball must bounce from the upper field wall');
  assert.ok(physics.bottomWall.y>-240 && physics.bottomWall.vy>0,'ball must bounce from the lower field wall');
  assert.ok(physics.leftWall.x>-550 && physics.leftWall.vx>0,'ball must bounce from the left side wall');
  assert.ok(physics.rightWall.x<550 && physics.rightWall.vx<0,'ball must bounce from the right side wall');
  assert.ok(physics.post.vx<0,'ball must bounce away from the upper goal post');
  assert.ok(physics.postLower.vx<0,'ball must bounce away from the lower goal post');
  for(const key of ['goalTop','goalBottom','leftGoalTop','leftGoalBottom']){
    assert.equal(physics[key].end,'gol',key+' must count a goal in every corner');
    assert.equal(physics[key].winner,'Você venceu',key+' must immediately end with Você venceu');
  }
  for(const key of ['nearPostTop','nearPostBottom']){
    assert.notEqual(physics[key].end,'gol',key+' must not pass through the goal post');
    assert.ok(key==='nearPostTop'?physics[key].vy<0:physics[key].vy>0,key+' must deflect away from the near post');
  }
  assert.ok(physics.goalTop.x>557.5&&physics.goalBottom.x>557.5,'both upper and lower goal samples must cross the goal line');
  assert.ok(physics.wallBCoef.top===1&&physics.wallBCoef.bottom===1,'the top and bottom walls must use the stadium bounce coefficient');
  assert.ok(physics.wallBCoef.left===1.15&&physics.wallBCoef.right===1.15,'the vertical walls must use the stadium bounce coefficient');
  assert.ok(Math.abs(physics.momentumKick.vx-4.999)<.002,'kick impulse must add to the velocity the ball already has, plus kicking acceleration');
  assert.ok(Math.abs(physics.momentumKick.vy-.917)<.002,'kick impulse must preserve the ball previous vertical momentum');
  await page.locator('#challenge-app .challenge-primary-card').screenshot({path:'artifacts/challenge/desafio-fisica-testada.png',animations:'disabled'});

  await page.locator('#challenge-app #new').click();
  await waitIdle();
  assert.match(await page.locator('#challenge-app #headerLives').textContent(),/Treino|Modo Treino/,'Gerar outro must start a no-lives training scenario');
  assert.ok(Number(await page.locator('#challenge-app #tl').getAttribute('max'))>0,'replay timeline must have frames');
  await page.locator('#challenge-app #pp').click();
  await page.waitForFunction(()=>document.querySelector('#challenge-app #msg')?.textContent==='Fim do replay.',{timeout:20000});
  await page.locator('#challenge-app #tl').evaluate(node=>{node.value='0';node.dispatchEvent(new Event('input',{bubbles:true}));});
  const selectionBeforeClosedTab=(await snapshot()).selectedPlayer;
  await page.locator('#replaysTabButton').click();
  await page.keyboard.press('1');
  assert.equal((await snapshot()).selectedPlayer,selectionBeforeClosedTab,'Challenge shortcuts must not run when another tab is active');
  await page.locator('#challengeTabButton').click();
  assert.deepEqual(errors,[],'Challenge must run all scenarios and actions without browser runtime errors');
  console.log('PASS Challenge: full-width Replay stadium, local styling, 5 scenarios × Easy/Hard, drag/pass/shot, wall/post/goal physics, training and replay timeline');
  await page.close();
}finally{await browser.close();}
