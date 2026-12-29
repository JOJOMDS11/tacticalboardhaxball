import {readFileSync} from 'node:fs';
const base=readFileSync(new URL('../templates/desafio-base.html',import.meta.url),'utf8');
const pub=readFileSync(new URL('../public/desafio-v13.html',import.meta.url),'utf8');
const vercel=JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
const checks=[
 ['painel abrir/fechar',base.includes('thorToggle2010')&&base.includes('painelThorFechado')],
 ['core cria jogada',base.includes('pedeCriar1940')&&base.includes('THOR, cria essa jogada')],
 ['core desenha sempre visivel',base.includes('desenhaThor2010')&&base.includes('pede.after(desenha)')],
 ['avaliacao so quando ativar',base.includes('avaliaToggle2010')&&base.includes('fluxo.hidden=true')],
 ['feed maior dificuldade',base.includes('feedDificuldade2000')],
 ['publico igual patch',pub.includes('patch2010css')],
 ['redirect vercel preserva caminho',vercel.redirects[0].source==='/:path*'&&
  vercel.redirects[0].destination==='https://haxballboard.netlify.app/:path*'],
 ['deploy vercel ligado',vercel.git.deploymentEnabled===true],
 ['base 2000 mantida',base.includes('patch2000css')&&base.includes('thor-absorcao')===false],
];
const fail=checks.filter(([,ok])=>!ok);
if(fail.length){console.error('FALHOU',fail.map(x=>x[0]));process.exit(1)}
console.log('RESUMO: test-2010 OK painel-compacto-abrir-fechar core-cria-desenha avaliacao-ativavel redirect-vercel');
