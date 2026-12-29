import { diarioAbsorcao } from '../thor-human-review/server/diario-absorcao.mjs';
const d = diarioAbsorcao({ date:'2026-12-29', reviews:5, mediaReviews:'3.8', votes:1, votesMatch:0,
  temas:['drible/tabela na parede','cobertura','posicionamento do GK','função do VL'],
  desafios:[{acoes:[{stars:1,comment:'VL do blue sai da bola e te dá o corpo, sem escapatória: chutar pra baixar, tabelar na parede ou ir pra baixo.'},{stars:3,comment:'passe normal'},{stars:2,comment:'correu reto'},{stars:3,comment:'parede daria controle'},{stars:1,comment:'tabela na parede'}]}],
  cofre:4, cofreVereditos:['ruim','continuacao'], anexos:1, replies:0,
  neural:'Minha rede treinou só no voto de treino novo.', transcendencia:'Transcendi sozinho.', backlogDias:2 });
const txt=d.paragrafos.join('\n\n');
console.log(txt); console.log('--- concordancia',d.concordanciaPct,'paragrafos',d.paragrafos.length);
if (/Reflito sobre essa ação|não vira verdade sozinho|ação #/.test(txt)) throw new Error('molde/lista voltou');
if ((txt.match(/“/g)||[]).length>1) throw new Error('mais de uma citacao');
if (!/concordo \d+%/.test(txt)) throw new Error('sem % concordancia');
console.log('RESUMO: diario absorcao forma7.5 OK');
