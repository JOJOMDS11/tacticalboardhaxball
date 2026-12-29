import assert from 'node:assert/strict';
import { termosDaMente, filtrarTema } from '../thor-human-review/server/mente-thor.mjs';
import fs from 'node:fs';
const docs=[{fonte:'diario',data:'2026-12-29',texto:'Parede parede cobertura. A parede abre passe.'},
{fonte:'inbox',texto:'Cobertura e parede de novo, sem inventar.'},
{fonte:'cofre',texto:'Dúvida na cobertura do GK.'}];
const termos=termosDaMente(docs);
assert.equal(termos[0].termo,'parede'); assert.equal(termos[0].total,4);
assert.ok(termos.find(t=>t.termo==='cobertura').fontes.cofre===1);
assert.equal(filtrarTema(docs,'parede').length,2);
const core=fs.readFileSync(new URL('../thor-human-review/server/core.mjs',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../public/hbr2-modelos.html',import.meta.url),'utf8');
assert.match(core,/route === '\/admin\/mente-dms'/);
assert.match(core,/me\.role !== 'owner'/);
assert.match(core,/admin-dm-seen/);
assert.doesNotMatch(core,/fofoqueiro[\s\S]{0,500}inbox\/confirm/);
assert.match(html,/Fofoqueiro \(só adm\)/); assert.match(html,/Nuvem de termos/);
assert.match(html,/somente leitura/); assert.doesNotMatch(html,/data-fofoqueiro-responder/);
console.log('RESUMO: mente-dms OK nuvem frequencia/fontes/filtro tema, fofoqueiro adm somente leitura sem marcar lida deles');
