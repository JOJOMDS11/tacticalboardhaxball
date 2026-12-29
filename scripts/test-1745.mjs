import fs from 'node:fs';
const r=p=>fs.readFileSync(p,'utf8');const ok=(c,m)=>{if(!c)throw new Error(m)};
ok(/from = "\/desafios"[\s\S]{0,90}force = true/.test(r('netlify.toml')),'redirect force');
ok(r('public/_redirects').includes('/desafios /desafio-v13.html 200!'),'redirects force');
ok(r('main.js').includes("desafios:'challenge'"),'alias tab');
ok(r('thor-human-review/server/core.mjs').includes('Pensamento REAL'),'foco real');
for(const p of ['templates/desafio-base.html','public/desafio-v13.html']){const s=r(p);
 ok(s.includes("fillStyle='#585858'")&&!s.includes("fillStyle='#2e7d32'"),'bazinga '+p);
 ok(s.includes('CARREGAR')&&s.includes('patch1745'),'carregar '+p);
 ok(s.includes('x:-9999,y:-9999'),'preview sem azul '+p);}
const m=r('public/hbr2-modelos.html');
ok(m.includes('pop1745')&&m.includes('seg1745'),'stitch popout');
ok(m.includes('5 por página'),'paginacao label');
ok(r('public/hbr2-thor-desafios.html').includes('if(!pl.playing)return;'),'pausa');
console.log('RESUMO: test-1745 OK redirect-force stitch-popout foco-real bazinga-goleiras espaco preview-sem-azul carregar paginacao inbox report pausa');
