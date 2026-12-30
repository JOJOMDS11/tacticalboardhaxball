import fs from 'node:fs';
const r=p=>fs.readFileSync(p,'utf8');
let n=0;const t=(nome,ok)=>{n++;if(!ok){console.error('FALHOU',nome);process.exit(1)}console.log('OK',nome)};
const modelos=r('public/hbr2-modelos.html'),core=r('thor-human-review/server/core.mjs'),
 latest=r('public/hbr2-desafio/latest.html');
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){
 const s=r(f);
 t(f+' sliders alinhados',s.includes('#passWaitRow{width:min(var(--campo2000'));
 t(f+' ranking fecha grade',s.includes('#bar .jogar #rankBtn{grid-column:1/-1'));
 t(f+' botao painel THOR garante',s.includes('garanteToggle')&&s.includes('thorToggle2010'));
 t(f+' pede cache idle',s.includes('requestIdleCallback')&&s.includes('cache da memória'));
 t(f+' pede chunked timeout honesto',s.includes('timeout honesto')&&s.includes('setTimeout(passo,0)'));
 t(f+' pede sem 40 sync no clique',s.includes('stopImmediatePropagation'));
}
t('modelos guard newBetaLink',modelos.includes('const betaLink = $("newBetaLink"); if (!betaLink) return;'));
t('modelos guard dailyChallengeLink',modelos.includes('if (!link) return; // patch2116'));
t('modelos dedupe nao remove links funcionais',!modelos.includes("a.id==='newBetaLink'||a.id==='dailyChallengeLink'){\n   a.remove()"));
t('modelos dedupe historico dinamico',modelos.includes("'.history-item a[href*=\"/hbr2-desafio/\"]'"));
t('modelos labItems dedupe data-versao',modelos.includes("it.date+'-v'+it.version"));
t('core dedupe data-versao',core.includes("const k = i.date + '-v' + Number(i.version);"));
t('core rota lab/latest',core.includes("route === '/lab/latest'"));
t('core rota lab/html',core.includes("route === '/lab/html'"));
t('latest busca html blobs',latest.includes('/api/thor-review/lab/latest')&&latest.includes('document.write(j.html)'));
t('latest sem redirect arquivo inexistente',!latest.includes("location.replace('/hbr2-desafio/'"));
console.log('test-2116 OK',n,'asserts');
