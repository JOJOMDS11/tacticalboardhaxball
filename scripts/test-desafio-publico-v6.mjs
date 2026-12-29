import fs from 'node:fs';import assert from 'node:assert';
const t=fs.readFileSync(new URL('../public/desafio-v13.html',import.meta.url),'utf8');
for(const s of ['Salvar / Rever lance','jsSalvar','ghost destino','domina aqui','carrega curvando pelo caminho do mouse','caminhoMouse','via:pts.slice(0,-1)','sel-v6','o.c?.i===i','PLAYER_BALL_CONTACT_DISTANCE+20','mover pos-dominio conta 1','CARREGAR desligado','id="tb"','TABELA'])assert(t.includes(s),s);
assert(!t.includes('alvo&&o.c.i'),'bug null simBase');
assert(!t.includes('stageBudgetHash'),'orcamento sem hash');
assert(t.includes('if(kicked===0){run(p,blueHome[i]'),'azul publico preservado');
assert(!t.includes('TEST_PLAYS'),'sem teste lab no publico');
assert(!/wasd/i.test(t),'sem WASD');
console.log('RESUMO: desafio-publico-v6 OK salvar/rever ghost mouse-curva tabela glow null-fix orcamento azul-preservado');
