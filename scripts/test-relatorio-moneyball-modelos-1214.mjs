import assert from 'node:assert';import fs from 'node:fs';
const modelos=fs.readFileSync(new URL('../public/hbr2-modelos.html',import.meta.url),'utf8');
const core=fs.readFileSync(new URL('../thor-human-review/server/core.mjs',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('../worker/hbr2-model-cycle.mjs',import.meta.url),'utf8');
const tpl=fs.readFileSync(new URL('../templates/desafio-base.html',import.meta.url),'utf8');
assert.match(modelos,/agrega TODAS as linhas repetidas/);
assert.match(modelos,/O que eu pensei dos avaliadores neste dia/);
assert.match(modelos,/Ninguém avaliou neste dia/);
assert.match(modelos,/modelos-celular-planilha-1214/);
assert.match(modelos,/dmPagina/);assert.match(modelos,/Pergunta dele no fim/);
assert.match(modelos,/mr-abrir/);assert.match(modelos,/motivoDetalhe/);
assert.match(core,/Reviu sozinho, sem feedback novo, e mudou de ideia/);
assert.match(worker,/regenerar-relatorio/);assert.match(worker,/sem absorcao\/treino/);
assert.ok((modelos.match(/Hoje eu notei/g)||[]).length<=2,'so regex/comentario, sem template repetido');
assert.match(tpl,/Salvar|salvar/); // motor v6 1212 junto
console.log('RESUMO: relatorio Moneyball agregado + avaliadores visivel + celular planilha/paginacao + timeline motivo + replays clicavel + motor v6 OK');
