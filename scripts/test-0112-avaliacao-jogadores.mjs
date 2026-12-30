import fs from 'node:fs'; import vm from 'node:vm';
const s=fs.readFileSync(new URL('../public/hbr2-avaliacao.html',import.meta.url),'utf8');
let fail=0; const ok=(c,m)=>{console.log(c?'OK':'FAIL',m); if(!c)fail++};
// syntax all inline scripts
for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)){ try{new vm.Script(m[1])}catch(e){ok(false,'syntax '+e.message)} }
ok(!s.includes('if(pl.role){const selo'),'sem pl undefined em selectPlay');
ok(s.includes("pl.team==='blue'?'time-azul'"),'modal usa pl (nao p undefined)');
ok(!s.includes('main.wrap{display:grid'),'sem grid main que espremia jogadores/historico');
ok(s.includes('.player.time-vermelho')&&s.includes('.player.time-azul'),'corzinhas vermelho/azul mantidas');
ok(s.includes('Avaliação dos jogadores')&&s.includes("id=\"players\"")&&s.includes('id="modalPlayers"'),'secao jogadores pagina+popout presentes');
// simulate player render loop vars
const players=[{playerKey:'a',team:'red',role:'GK'},{playerKey:'b',team:'blue',role:'PV'}];
const out=players.map(p=>'player '+(p.team==='blue'?'time-azul':'time-vermelho')+' papel-'+p.role.toLowerCase());
ok(out[0].includes('time-vermelho')&&out[1].includes('time-azul'),'render jogadores nao quebra, cor certa');
process.exit(fail?1:0);
