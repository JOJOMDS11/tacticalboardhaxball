import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";

test("Bifurcacao page script parses and exposes all five vote choices and A/B playback",async()=>{
  const html=await fs.readFile(new URL("../public/hbr2-bifurcacao.html",import.meta.url),"utf8");
  const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);
  assert.ok(match,"module script must exist");
  new vm.Script(match[1]);
  for(const choice of ['["A","A é melhor"]','["B","B é melhor"]','["both_good","Ambas boas"]','["both_bad","Ambas ruins"]','["equivalent","Equivalentes"]'])assert.ok(html.includes(choice));
  assert.match(html,/data-playback=/);
  assert.match(html,/data-fail-point/);
  assert.match(html,/\/_hbr2\/bif\/api\/history/);
});
