import fs from 'node:fs';import assert from 'node:assert';
const core=fs.readFileSync('thor-human-review/server/core.mjs','utf8');
const mod=fs.readFileSync('public/hbr2-modelos.html','utf8');
const des=fs.readFileSync('public/desafio-v13.html','utf8');
assert(core.includes('saiu_pra_cena_real_cofre'));assert(core.includes('caixinhasThorLance'));assert(core.includes('/jogadas-salvas/caixinhas'));assert(core.includes('atualTexto'));
assert(mod.includes('pintaCaixinhas'));assert(!mod.includes('gostei do passe'));assert(mod.includes("['GK','VL','PV']"));assert(!mod.includes("'B2'"));
assert(des.includes('haxballboard.netlify.app'));assert(des.includes("['GK','VL','PV']"));
console.log('RESUMO: 1545 OK cofre-cena-real caixinhas-thor gif modelos');
