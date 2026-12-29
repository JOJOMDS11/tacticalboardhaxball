import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const must=(s,t)=>{if(!s.includes(t))throw new Error('faltou: '+t)};
const main=read('main.js'),des=read('public/desafio-v13.html'),tpl=read('templates/desafio-base.html'),
 mod=read('public/hbr2-modelos.html'),sol=read('public/hbr2-thor-desafios.html'),core=read('thor-human-review/server/core.mjs');
must(main,'desafioFallback1705');must(main,'marcaLida1705');must(main,"'/desafios'");
for(const s of [des,tpl]){must(s,'sSemAzul');must(s,'infDifBox1705');must(s,"#43a047");must(s,'z-index:99999')}
must(mod,'labTopo1705');must(mod,'metricaExplica1705');must(mod,'agregam1705');must(mod,'pergunta1705');must(mod,'dm-linha');
if(mod.includes("if(ev.length)ch.after(barras('📈 Evidência"))throw new Error('evidencia repetida voltou');
must(sol,'patch1705 solucao');must(core,'caixinhas:');must(core,'Pensando no foco');
for(const [nome,s] of [['desafio',des],['modelos',mod],['solucao',sol]])
 for(const m of s.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
const {execFileSync}=await import('node:child_process');execFileSync(process.execPath,['--check','main.js']);execFileSync(process.execPath,['--check','thor-human-review/server/core.mjs']);
console.log('RESUMO: test-1705 OK rotas novidades1x infinito-dificuldade preview-sem-azul campo-verde-goleiras modal-frente v15-cabecalho data-solucao evidencia-fora foco-real metrica-explicada bordas-dms feedback-caixinhas jogada-pergunta');
