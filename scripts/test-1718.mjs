import fs from 'node:fs';
const toml=fs.readFileSync('netlify.toml','utf8');
const main=fs.readFileSync('main.js','utf8');
const mod=fs.readFileSync('public/hbr2-modelos.html','utf8');
const sol=fs.readFileSync('public/hbr2-thor-desafios.html','utf8');
const ok=(c,m)=>{if(!c){console.error('FALHOU',m);process.exit(1)}};
// redirect: rotas antes do fallback no toml (toml vence _redirects)
ok(toml.indexOf('from = "/replays"')<toml.indexOf('from = "/*"'),'replays antes fallback');
ok(toml.indexOf('from = "/desafios"')<toml.indexOf('from = "/*"'),'desafios antes fallback');
ok(main.includes("history.pushState({tab:tabName},'',rota1645)"),'clicar muda URL');
ok(main.includes('__pop1718'),'voltar navegador');
// caixa digitar/enviar jogada salva: sem variavel apagada
ok(!mod.includes('card.append(quad,ta,el(\'div\',\'mr-row\'),resp);\n  card.querySelector(\'.mr-row\').append(responder);box.append(card)});\n const geral')||mod.includes("ta.className='mr-explicacao'"),'caixa lance existe');
ok(mod.includes("ta.className='mr-explicacao'")&&mod.includes('THOR, critica esse lance'),'caixa+enviar lance');
ok(mod.includes('Mandar essa jogada pro THOR'),'enviar jogada');
// timeline legivel
ok(mod.includes('reviu sozinho e mudou de ideia')&&mod.includes('ninguém avaliou essa ainda'),'timeline legivel');
ok(!mod.includes("'veredito: '+f.veredito"),'sem veredito cru');
// nota null
ok(sol.includes("sol.nota!=null&&Number.isFinite"),'nota null fora modal');
ok(sol.includes("sol.nota!=null?sol.nota:'sem nota'"),'nota null fora painel');
// rever + botoes duvida bonitos
ok(sol.includes('thorOpiniaoRever')&&sol.includes('Rever o lance'),'botao rever');
ok(sol.includes('Fechar (não perde nada)'),'fechar nao perde');
ok(sol.includes('Dúvidas dele — clica'),'botoes duvida bonitos');
console.log('RESUMO: test-1718 OK redirect-toml-antes-fallback caixa-jogada timeline-legivel nota-null rever-lance botoes-duvida');
