import fs from 'node:fs';
const r=p=>fs.readFileSync(p,'utf8');let n=0;
const t=(nome,ok)=>{n++;if(!ok){console.error('FALHOU',nome);process.exit(1)}console.log('OK',nome)};
for(const f of ['templates/desafio-base.html','public/desafio-v13.html']){const s=r(f);
 t(f+' modal ranking box-sizing',s.includes('.modal .box{box-sizing:border-box;width:min(500px,calc(100vw - 24px))'));
 t(f+' setinha esconde inferior',s.includes('body.painelThorFechado #treinos1835'));
 t(f+' treinos dentro lateral',s.includes("sec.parentNode!==lado)lado.append(sec)"));
 t(f+' botoes acao junto caixa',s.includes('thorAcoes2136')&&s.includes('caixa.after(acoes)'));}
const m=r('public/hbr2-modelos.html');
t('mapa ate 2 temas',m.includes('opcaoSel.length>=2')&&m.includes('Máximo 2 temas'));
t('mapa desmarca',m.includes('opcaoSel.filter(x=>x!==op)'));
t('mapa caixa+botao juntos',m.includes('mapaCaixaEnviar2136'));
t('mapa envia 2 temas',m.includes("opcaoEscolhida:opcaoSel.join(' + ')"));
const l=r('public/hbr2-desafio/latest.html');
t('latest versions->html',l.includes('/lab/versions')&&l.includes('/lab/html?date='));
t('latest mesma origem sem blob',!l.includes('createObjectURL')&&l.includes('document.write(html)')); // PATCH-FINAL: Blob quebrava API/campo
const c=r('thor-human-review/server/core.mjs');
t('core latest varre blobs',c.includes("store.list('lab/html/')"));
console.log('test-2136 OK',n,'asserts');
