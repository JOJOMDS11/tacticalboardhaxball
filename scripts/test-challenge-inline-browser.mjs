import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const baseUrl=process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173';
fs.mkdirSync('artifacts/challenge',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:1600,height:1100},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(baseUrl+'?challengeE2E=1',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove());
  await page.evaluate(()=>localStorage.clear());
  await page.waitForSelector('#challengeTabButton');
  assert.equal(await page.locator('#challenge-app').count(),1,'Challenge root must exist in the main page');
  assert.equal(await page.locator('iframe[src*="desafio-haxball"]').count(),0,'Challenge must not be embedded in an iframe');
  assert.equal(await page.locator('script[src*="cdn.tailwindcss.com"]').count(),0,'Challenge must not depend on a third-party Tailwind runtime');
  assert.equal(await page.locator('#challenge-app canvas#c').count(),1,'the interactive field canvas must be in the page');
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:10000});
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.__challengeE2E,{timeout:10000});
  await page.waitForFunction(()=>document.querySelectorAll('#challenge-app #tabs [data-c]').length===5,{timeout:10000});
  assert.equal(await page.locator('#challenge-app #headerLives').count(),1,'Challenge lives counter must be mounted inside the component');
  const canvas=page.locator('#challenge-app canvas#c');
  assert.equal(await canvas.evaluate(node=>node.width),1200,'challenge field must retain a 1200px drawing buffer');
  assert.equal(await canvas.evaluate(node=>node.height),585,'challenge field must use Replay landscape proportions');
  const canvasStyle=await canvas.evaluate(node=>({position:getComputedStyle(node).position,display:getComputedStyle(node).display}));
  assert.equal(canvasStyle.position,'static','the Challenge canvas must override the global absolute canvas rule');
  assert.equal(canvasStyle.display,'block','the Challenge canvas must remain visible');
  const stage=page.locator('#challenge-app .challenge-field-stage');
  const stageInfo=await stage.evaluate(node=>({width:node.getBoundingClientRect().width,height:node.getBoundingClientRect().height,background:getComputedStyle(node).backgroundImage}));
  assert.ok(stageInfo.width>900,'Challenge field should be large on desktop');
  assert.ok(Math.abs(stageInfo.width/stageInfo.height-2.05)<0.03,'Challenge field must match the Replay 2.05:1 ratio');
  assert.match(stageInfo.background,/UiOK7Gr\.png/,'Challenge must use the same stadium background image as Replay');
  assert.match(stageInfo.background,/data:image\/svg\+xml/,'Challenge must retain a local visual fallback if the shared stadium asset is unavailable');
  const statusGrid=await page.locator('#challenge-app .challenge-info-card>div.grid').evaluate(node=>({display:getComputedStyle(node).display,childDisplay:getComputedStyle(node.firstElementChild).display,childDirection:getComputedStyle(node.firstElementChild).flexDirection}));
  assert.deepEqual(statusGrid,{display:'grid',childDisplay:'flex',childDirection:'column'},'Challenge status values must remain readable without Tailwind');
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
    const carrier=state.players.reduce((best,item,index)=>{
      const dist=Math.hypot(item.x-state.ball.x,item.y-state.ball.y);
      return !best||dist<best.dist?{index,dist,point:item}:best;
    },null);
    await dragWorld(carrier.point,state.ball);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('#challenge-app #pop')).display!=='none',{timeout:5000});
    return state.ball;
  };
  for(let scenario=0;scenario<5;scenario++){
    if(scenario>0)await page.locator('#challenge-app #tabs [data-c="'+scenario+'"]').click();
    await waitIdle();
    assert.equal((await snapshot()).scenario,scenario,'each of the five scenarios must load');
    assert.equal((await snapshot()).lives,3,'each easy challenge must begin with three lives');
    await page.locator('#challenge-app #hard').click();
    await waitIdle();
    assert.equal((await snapshot()).mode,'hard','Hard mode must initialize for every scenario');
    assert.equal(await page.locator('#challenge-app #hard').getAttribute('aria-pressed'),'true','Hard mode button must show its active state');
    await page.locator('#challenge-app #easy').click();
    await waitIdle();
    assert.equal((await snapshot()).mode,'easy','Easy mode must initialize for every scenario');
    assert.equal(await page.locator('#challenge-app #easy').getAttribute('aria-pressed'),'true','Easy mode button must show its active state');

    const ball=await selectCarrier();
    await page.locator('#challenge-app #bp').click();
    await dragWorld(ball,{x:Math.min(430,550-55),y:22});
    assert.equal((await snapshot()).intent,'pass','dragging a pass target must store a pass order');

    // Re-use the selected carrier and exercise the separate shot target action.
    await page.locator('#challenge-app #bc').click();
    const nextBall=(await snapshot()).ball;
    await dragWorld(nextBall,{x:510,y:0});
    assert.equal((await snapshot()).intent,'shot','dragging a shot target must store a shot order');
  }

  // Hard mode keeps the three-step planning workflow; don't consume an attempt.
  await page.locator('#challenge-app #hard').click();
  await waitIdle();
  assert.match(await page.locator('#challenge-app #go').textContent(),/Salvar lance 1/);
  await page.locator('#challenge-app #go').click();
  assert.match(await page.locator('#challenge-app #go').textContent(),/Salvar lance 2/);
  await page.locator('#challenge-app #go').click();
  assert.match(await page.locator('#challenge-app #go').textContent(),/Simular os 3 lances/);

  const physics=await page.locator('#challenge-app').evaluate(node=>node.__challengeE2E.physicsChecks());
  assert.ok(physics.wall.y<240 && physics.wall.vy<0,'ball must bounce from the field boundary');
  assert.ok(physics.post.vx<0,'ball must bounce away from the goal post');
  assert.equal(physics.goal.end,'gol','ball crossing the open goal must score');

  await page.locator('#challenge-app #new').click();
  await waitIdle();
  assert.match(await page.locator('#challenge-app #headerLives').textContent(),/Treino|Modo Treino/,'Gerar outro must start a no-lives training scenario');
  assert.ok(Number(await page.locator('#challenge-app #tl').getAttribute('max'))>0,'replay timeline must have frames');
  await page.locator('#challenge-app #pp').click();
  await page.waitForFunction(()=>document.querySelector('#challenge-app #msg')?.textContent==='Fim do replay.',{timeout:20000});
  await page.locator('#challenge-app #tl').evaluate(node=>{node.value='0';node.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.deepEqual(errors,[],'Challenge must run all scenarios and actions without browser runtime errors');
  console.log('PASS Challenge: full-width Replay stadium, local styling, 5 scenarios × Easy/Hard, drag/pass/shot, wall/post/goal physics, training and replay timeline');
  await page.close();
}finally{await browser.close();}
