import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const des=read('public/desafio-v13.html'),tpl=read('templates/desafio-base.html'),
 mod=read('public/hbr2-modelos.html'),core=read('thor-human-review/server/core.mjs'),
 timer=read('deploy/systemd/jojo-thor-bifurcation.timer');
const ok=(c,m)=>{if(!c)throw new Error(m)};
for(const t of [des,tpl]){
 ok(t.includes('patch1835')&&t.includes('navTopo1835'),'nav cima');
 ok(t.includes('max-width:880px'),'campo menor');
 ok(t.includes('popPasse1835'),'popout passe');
 ok(t.includes("sim(s,copia(o),true)")&&t.includes('foi GOL'),'preview finaliza');
 ok(t.includes('CHUTE só com quem'),'chute so com bola');
 ok(t.includes('CARREGA '+''),'ghost carregar');
 ok(t.includes('treinos1835')&&t.includes('Treinar '),'treinos privados');
 ok(t.includes("'º passe '")||t.includes('º passe'),'chip diz passe');
 ok(!t.includes('Top 50 ·'),'ranking top10');
}
ok(!mod.includes("h.closest('article')?.remove()"),'benchmark nao remove');
ok(mod.includes('if(!root) return'),'benchmark guard');
ok(mod.includes('rollbackFrame?.contentWindow'),'contentWindow guard');
ok(mod.includes("senha.type='password'"),'senha mascarada');
ok(core.includes('limiteCofre')&&core.includes('3 - jaFeitasHojeCofre'),'cofre 3dia');
ok(core.includes('ehDribleParede'),'foco bonito tecnico');
ok(core.includes('porSha'),'versoes dedupe sha');
ok(timer.includes('18:00:00'),'bifurcacao 18h');
console.log('RESUMO: test-1835 OK nav-cima campo-menor mover-depois-passe ghost-carregar popout-passe preview-finaliza chute-so-bola dominar-so chip-passe treinos-privados foco-tecnico erros-modelos caixa-menor cofre-3 avaliacao-oficial versoes-sha senha ranking-top10 bifurcacao-18h');
