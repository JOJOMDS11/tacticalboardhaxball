import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl=process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(baseUrl,{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#replayWhatsNewDialog').evaluate(node=>node.remove());
  await page.waitForSelector('#challengeTabButton');
  assert.equal(await page.locator('#challenge-app').count(),1,'Challenge root must exist in the main page');
  assert.equal(await page.locator('iframe[src*="desafio-haxball"]').count(),0,'Challenge must not be embedded in an iframe');
  assert.equal(await page.locator('script[data-challenge-tailwind]').count(),0,'Challenge Tailwind must not load before opening its tab');
  assert.equal(await page.locator('#challenge-app canvas#c').count(),1,'the interactive field canvas must be in the page');
  await page.locator('#challengeTabButton').click();
  await page.waitForFunction(()=>document.getElementById('challenge-app')?.dataset.challengeReady==='true',{timeout:20000});
  await page.waitForFunction(()=>document.querySelectorAll('#challenge-app #tabs [data-c]').length===5,{timeout:10000});
  assert.equal(await page.locator('#challenge-app #headerLives').count(),1,'Challenge lives counter must be mounted inside the component');
  assert.equal(await page.locator('#challenge-app #c').evaluate(node=>node.width),1200,'challenge field must retain its 1200px drawing buffer');
  const pixels=await page.locator('#challenge-app #c').evaluate(node=>{
    const data=node.getContext('2d').getImageData(0,0,node.width,node.height).data;
    let count=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)count++;
    return count;
  });
  assert.ok(pixels>1000,'Challenge canvas must draw the initial scenario');
  await page.locator('#challenge-app #hard').click();
  assert.equal(await page.locator('#challenge-app #hard').getAttribute('aria-pressed'),'true','Hard mode button must remain interactive');
  await page.locator('#challenge-app #easy').click();
  assert.equal(await page.locator('#challenge-app #easy').getAttribute('aria-pressed'),'true','Easy mode button must remain interactive');
  await page.locator('#challenge-app #tabs [data-c="1"]').click();
  assert.match(await page.locator('#challenge-app #badgeDesafio').textContent(),/Desafio 2/,'the five scenarios must remain selectable inside the tab');
  assert.deepEqual(errors,[],'Challenge must initialize without browser runtime errors');
  console.log('PASS inline Challenge mount, lazy styles, canvas, mode switches and five scenario navigation');
  await page.close();
}finally{await browser.close();}
