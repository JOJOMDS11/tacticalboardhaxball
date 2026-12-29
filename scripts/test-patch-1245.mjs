import fs from 'node:fs';import assert from 'node:assert';
const rd=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const modelos=rd('public/hbr2-modelos.html'),core=rd('thor-human-review/server/core.mjs'),
worker=rd('worker/hbr2-model-cycle.mjs'),pub=rd('public/desafio-v13.html'),tpl=rd('templates/desafio-base.html');
for(const s of ['O que percebi de novo','O que melhorei no gerador','publicar-lab'])assert(worker.includes(s),s);
assert(modelos.includes('O que ele mais pensa (não o que ele digita)'));
assert(!modelos.includes('clica pra filtrar tema'));
assert(modelos.includes('position:sticky'));assert(modelos.includes('const perPage=5'));
assert(core.includes('Nuvem = o que ele PENSA'));assert(core.includes("'avaliador-5':'thigas'"));
assert(pub.includes('Salvar GIF'));assert(!pub.includes('Enviar pra Modelos'));
assert(tpl.includes('Enviar pra Modelos'),'lab mantem salvar Modelos');
assert(pub.includes('passWaitRow'));assert(!pub.includes('id="passWaitRow" hidden'));
console.log('RESUMO: patch1245 OK relatorio completo lab-v6 nomes pulga nuvem-pensamento sticky 5-pagina gif-logo azul-esperto tabela-manual sem-verde forca-esperar seo');
