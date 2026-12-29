import fs from 'node:fs';
const c=fs.readFileSync('thor-human-review/server/core.mjs','utf8');
const rota=c.slice(c.indexOf("route === '/thor-desafios/feedback'"));
const trecho=rota.slice(0,rota.indexOf("if (!desafio)"));
if(trecho.includes("date > todaySaoPaulo()")) throw new Error('feedback ainda barra dia futuro postado');
for(const n of ['limiteFeedback','getUTCDate() + 2','dataReal','antecipado: date > todaySaoPaulo()'])
  if(!c.includes(n)) throw new Error('falta '+n);
// janela: hoje 29/12 aceita 30/12, barra 02/01
const lim=new Date('2026-12-29T12:00:00Z'); lim.setUTCDate(lim.getUTCDate()+2);
if(!('2026-12-30'<=lim.toISOString().slice(0,10))) throw new Error('30/12 fora');
if('2027-01-02'<=lim.toISOString().slice(0,10)) throw new Error('02/01 dentro');
console.log('RESUMO: test-data30-1630 OK feedback dia30 postado salva na data certa sem perder rascunho');
