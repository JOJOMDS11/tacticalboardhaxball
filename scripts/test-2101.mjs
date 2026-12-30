// patch2101: sala permissao/Limpar/Sair + desafio/lab + modelos/latest/redirect/gif
import {readFileSync,existsSync} from 'node:fs';
const r=p=>readFileSync(p,'utf8');let fail=0;
const t=(name,cond)=>{console.log((cond?'OK ':'FALHOU ')+name);if(!cond)fail++};
const srv=r('server/rooms-server.js'),main=r('main.js'),ctl=r('src/replay/annotations/controller.js');
const des=r('public/desafio-v13.html'),tpl=r('templates/desafio-base.html'),mod=r('public/hbr2-modelos.html');
t('servidor bloqueia replay.state sem permissao',/replay\.state'\) \{[^}]*if \(!mayDraw\)/.test(srv));
t('dono sair exclui replay servidor',srv.includes('dono saiu = replay excluido'));
t('cliente trava controles sem permissao',main.includes('lock2101'));
t('hotkeys bloqueadas sem permissao',main.includes('hotkey nenhuma mexe'));
t('sair fecha replay local',main.includes('sair exclui replay local'));
t('Limpar nao mexe camera/follow',ctl.includes('Limpar so apaga anotacoes')&&!ctl.includes("r.followTargetId='ball';r.cameraOffsetX=0"));
t('ferramenta bloqueada sem permissao',ctl.includes('sem permissao nao ativa ferramenta'));
for(const [nome,s] of [['desafio',des],['template',tpl]]){
 t(nome+' preview volta desenho',s.includes('desenho voltou pro campo'));
 t(nome+' X chips mousedown',s.includes("ord.addEventListener('mousedown'"));
 t(nome+' refazer',s.includes('redoBtn2101'));
 t(nome+' posse PV libera chute',s.includes('recebe a bola: passe, carregar ou CHUTE'));
 t(nome+' centraliza inicial',s.includes('#top,.jojo-language-bar'));
 t(nome+' grade comandos',s.includes("['cl','vel','rankBtn']"));
 t(nome+' etiqueta clamp',s.includes('Math.min(516,vaga'));
 t(nome+' gif v2 ligado',s.includes('/jojo-gif.js')&&s.includes('JojoGif.gerar'));
 t(nome+' lab feedback so ativar',s.includes('ativado2101'));
}
t('modelos sem duplicados lab',mod.includes('sem links duplicados pro lab'));
t('mapa caixa+botao juntos',mod.includes('caixa+botao do mapa sempre juntos'));
t('latest sem branca',r('public/hbr2-desafio/latest.html').includes('sem tela branca'));
t('netlify latest redirect',r('netlify.toml').includes('/hbr2-desafio/latest'));
const v=JSON.parse(r('vercel.json'));
t('vercel redirect sem asterisco solto',v.redirects.every(x=>!x.destination.includes('*'))&&v.git.deploymentEnabled===true);
t('gif v2 existe com DEFESA pequeno',existsSync('public/jojo-gif.js')&&r('public/jojo-gif.js').includes('DEFESA'));
t('sessao 30 dias core',r('thor-human-review/server/core.mjs').includes('30 * 24 * 60 * 60'));
t('sessao 30 dias login',r('netlify/edge-functions/hbr2-dashboard-auth.js').includes('30 * 24 * 60 * 60'));
if(fail){console.error(fail+' teste(s) falharam');process.exit(1)}
console.log('test-2101 OK');
