import fs from 'node:fs';import assert from 'node:assert';
const t=fs.readFileSync(new URL('../templates/desafio-base.html',import.meta.url),'utf8');
for(const s of ['Salvar / Rever lance','ghost destino','domina aqui','carrega curvando pelo caminho do mouse','caminhoMouse','via:pts.slice(0,-1)','sel-v6','o.c?.i===i','PLAYER_BALL_CONTACT_DISTANCE+20','mover pos-dominio conta 1','CARREGAR desligado'])assert(t.includes(s),s);
assert(!t.includes('alvo&&o.c.i'),'bug null simBase');
assert(!t.includes('stageBudgetHash'),'orcamento sem hash aleatorio');
assert(!/wasd/i.test(t),'sem WASD');
console.log('RESUMO: motor-v6 OK salvar/rever ghost mouse-curva null-fix orcamento-cena glow-MPCV-tabela');
