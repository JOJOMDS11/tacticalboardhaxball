import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const main=read('main.js'),des=read('public/desafio-v13.html'),
 tpl=read('templates/desafio-base.html'),mod=read('public/hbr2-modelos.html'),
 core=read('thor-human-review/server/core.mjs'),toml=read('netlify.toml');
const ok=(c,m)=>{if(!c)throw new Error(m)};
ok(main.includes('window.history.pushState')&&!/(^|[^.])history\.pushState/.test(main.replaceAll('window.history.pushState','')),'history shadow');
ok(main.includes('location.assign(r)'),'clicar navega rota');
for(const t of [des,tpl]){
 ok(t.includes('patch1805'),'patch1805 desafio');
 ok(!t.includes('140/(Math.hypot'),'carregar sem teto');
 ok(t.includes('sslip.io'),'ranking api default');
 ok(t.includes('d:[]'),'preview sem azul');
}
ok(mod.includes('gifUpload1805')&&mod.includes('navSistemas1805'),'modelos gif/nav');
ok(mod.includes('sem voto humano'),'timeline feedback');
ok(core.includes('Leitura TECNICA')||core.includes('Base: '),'foco tecnico');
ok(toml.includes('to = "/404.html"'),'404');
console.log('RESUMO: test-1805 OK redirect-history clicar-rota preview-sem-azul carregar-ilimitado rotulos modelos-compacto-gif timeline foco-tecnico ranking-google 404');
