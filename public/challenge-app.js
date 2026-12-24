const root=document.getElementById('challenge-app');
if(!root)throw new Error('Challenge app root was not found');

function initChallengeApp(){
  if(root.dataset.challengeReady==='true')return;
  root.dataset.challengeReady='true';
      const $=id=>root.querySelector('#'+id),c=$('c'),x=c.getContext('2d');
      const base=+new Date().toLocaleDateString('sv').replace(/-/g,'');
      let sel=null,cur=0,extra=0,hard=0,tool='mover',s,mv,kk,plans,hist,frame=0,busy,drag,shapes,anim,speed=1;
      const X=v=>600+v,Y=v=>270+v,say=t=>$('msg').textContent=t,all=()=>[s.b,...s.a,...s.d],snap=()=>all().map(q=>[q.x,q.y]);
  
      function load(skipAnim){
        cancelAnimationFrame(anim);
        s=make(cur,base*10+cur+extra*131,extra>0);
        mv=[];kk=[];plans=[];shapes=[];drag=null;sel=null;tool='mover';
        const end=snap(),n=s.F.length-1;
        hist=[];
        for(let t=0;t<n*5;t++){
          const i=t/5|0,u=t/5-i;
          hist.push(all().map((q,e)=>{const a=s.F[i][e],b=s.F[i+1][e];return[a[0]+(b[0]-a[0])*u+q.jx,(a[1]+(b[1]-a[1])*u)*s.f+q.jy]}))
        }
        hist.push(end);
        press();
        if(skipAnim){
          busy=0;frame=hist.length-1;$('tl').max=hist.length-1;$('tl').value=frame;render();say('Sua vez.');
        }else{
          play(0,'Sua vez.');
        }
      }
  
      function play(from,after){
        cancelAnimationFrame(anim);busy=1;frame=from;say('Replay...');
        (function step(){
          frame=Math.min(hist.length-1,frame+speed);
          const i=Math.floor(frame);$('tl').max=hist.length-1;$('tl').value=i;render();
          if(frame<hist.length-1)return anim=requestAnimationFrame(step);
          busy=0;render();say(after);
        })();
      }
  
      const mem={},key=()=>'gol3:'+base+':'+cur+':'+hard,max=()=>hard?1:3;
      function lost(){if(mem[key()]==null){try{mem[key()]=+localStorage.getItem(key())||0}catch(e){mem[key()]=0}}return mem[key()]}
      function die(){if(extra)return;mem[key()]=lost()+1;try{localStorage.setItem(key(),mem[key()])}catch(e){}}
      const lives=()=>extra?max():Math.max(0,max()-lost());
  
      function stylePressed(el,pressed){
        el.setAttribute('aria-pressed',pressed);
        if(pressed){
          el.classList.add('bg-primary','text-on-primary','border-primary-soft');
          el.classList.remove('bg-surface-container','text-on-surface','border-outline-variant');
        }else{
          el.classList.remove('bg-primary','text-on-primary','border-primary-soft');
          el.classList.add('bg-surface-container','text-on-surface','border-outline-variant');
        }
      }
  
      function press(){
        const lvText=extra?'Treino':('Vidas: '+('❤️'.repeat(lives())||'0'));
        $('lv').textContent=lvText;
        $('headerLives').textContent=extra?'Modo Treino':(lives()+' Vida'+(lives()===1?'':'s'));
        stylePressed($('easy'),!hard);
        stylePressed($('hard'),!!hard);
        root.querySelectorAll('[data-t]').forEach(b=>stylePressed(b,b.dataset.t==tool));
        root.querySelectorAll('[data-c]').forEach(b=>stylePressed(b,b.dataset.c==cur));
        const n=hard?plans.length+1:s.n+1;
        $('go').textContent=s.end?'Fim':hard?(n<3?'Salvar lance '+n:'Simular os 3 lances'):'Jogar lance '+n;
        $('go').disabled=!!s.end||!lives();
        if(!lives())$('go').textContent='Sem vidas hoje';
        $('badgeDesafio').textContent='Desafio '+(cur+1);
        $('statModo').textContent=hard?'Difícil':'Fácil';
        $('statLance').textContent=Math.min(3,n)+' / 3';
      }
  
      function sim1(O){
        s.used=[];const pl=plan(s),h=[];s.last=null;s.red=0;
        for(let t=0;t<T&&!s.end;t++){tick(s,O.mv,O.kk,pl,t,h);hist.push(snap())}
        s.n++;
        const d=a=>Math.min(...a.map(q=>Math.hypot(q.x-s.b.x,q.y-s.b.y)));
        if(!s.end&&(s.last=='b'||!s.red&&d(s.d)<d(s.a)))s.end='posse';
      }
  
      $('go').onclick=()=>{
        if(busy||s.end||!lives())return;
        frame=hist.length-1;
        if(hard){
          plans.push({mv,kk});mv=[];kk=[];sel=null;tool='mover';
          if(plans.length<3){press();render();return say('Lance salvo. Os fantasmas mostram onde teu time vai estar.')}
        }
        const from=hist.length-1;
        if(hard){for(const O of plans)if(!s.end)sim1(O)}else sim1({mv,kk});
        mv=[];kk=[];sel=null;tool='mover';
        if(!s.end&&s.n>=3)s.end='fim';
        if(s.end&&s.end!='gol')die();
        press();
        play(from,s.end=='gol'?'GOL em '+s.n+' lance(s)!':s.end=='posse'?'Perdeu a posse! -1 vida.':s.end=='contra'?'Gol contra! -1 vida.':s.end?'Não saiu o gol. -1 vida.':'Veja onde o azul parou e monte o próximo lance.');
      };
  
      function line(a,b,col,head){
        x.strokeStyle=x.fillStyle=col;x.lineWidth=4;x.beginPath();x.moveTo(X(a[0]),Y(a[1]));x.lineTo(X(b[0]),Y(b[1]));x.stroke();
        if(!head)return;
        const g=Math.atan2(b[1]-a[1],b[0]-a[0]);
        x.beginPath();x.moveTo(X(b[0]),Y(b[1]));
        for(const d of[-.45,.45])x.lineTo(X(b[0]-16*Math.cos(g+d)),Y(b[1]-16*Math.sin(g+d)));
        x.fill();
      }
  
      function circ(a,b,r,f,l='#111114'){
        x.beginPath();x.arc(X(a),Y(b),r,0,7);
        if(f){x.fillStyle=f;x.fill()}
        x.lineWidth=3;x.strokeStyle=l;x.stroke();
      }
  
      function court(){
        x.fillStyle='#26262C';x.fillRect(0,0,1200,540);
        x.fillStyle='#3A3D42';x.fillRect(50,30,1100,480);
        for(let sx=50;sx<1150;sx+=110){x.fillStyle='#2F3236';x.fillRect(sx,30,55,480)}
        x.strokeStyle='#9CA3AF';x.lineWidth=3;x.strokeRect(50,30,1100,480);
        line([0,-H],[0,H],'#9CA3AF');circ(0,0,80,0,'#9CA3AF');
        for(const g of[-1,1]){
          x.beginPath();x.moveTo(X(g*W),Y(-200));x.quadraticCurveTo(X(g*390),Y(-190),X(g*390),Y(-60));
          x.lineTo(X(g*390),Y(60));x.quadraticCurveTo(X(g*390),Y(190),X(g*W),Y(200));x.strokeStyle='#9CA3AF';x.stroke();
          x.strokeRect(X(g*W)-(g<0?35:0),Y(-G),35,G*2);
          for(const y of[-G,G])circ(g*W,y,8,g<0?'#D32F2F':'#1565C0');
        }
        x.fillStyle='#E9B3FF';x.font='bold 16px "Hubot Sans", Arial, sans-serif';x.textAlign='center';
        x.fillText('VOCÊ ATACA ➜',X(400),Y(-H)-9);
      }
  
      function ball(){let p=[s.b.x,s.b.y];for(const O of plans)O.kk.forEach(k=>{if(k)p=[k[0],k[1]]});return p}
      function reach(i){
        const a=ghosts()[i],b=mv[i]||a,path=[ball()];
        if(!plans.length){let{x:u,y:v,vx,vy}=s.b;for(let t=0;t<60;t++){u+=vx;v+=vy;vx*=.99;vy*=.99;path.push([u,v])}}
        const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
        return path.some(q=>{const t=l?Math.max(0,Math.min(1,((q[0]-a[0])*dx+(q[1]-a[1])*dy)/l)):0;return Math.hypot(a[0]+dx*t-q[0],a[1]+dy*t-q[1])<40});
      }
  
      function pop(show){
        $('pop').style.display=show?'flex':'none';
        if(!show)return;
        const w=$('who');w.textContent='';
        [0,1,2].filter(i=>i!=sel&&mv[i]&&reach(i)).concat(sel).sort().forEach(i=>{
          const b=document.createElement('button');b.type='button';b.textContent=i+1;
          b.className='px-2 py-0.5 rounded font-mono text-mono-sm cursor-pointer '+(i==sel?'bg-primary text-on-primary':'bg-surface-container text-on-surface border border-outline-variant');
          b.onclick=()=>{sel=i;kk=[];tool='mover';render()};
          w.append(b,' ');
        });
        $('pn').textContent='Jogador '+(sel+1)+':';
        $('bp').setAttribute('aria-pressed',tool=='passe');
        $('bc').setAttribute('aria-pressed',tool=='chute');
      }
  
      function ghosts(){const g=s.a.map(q=>[q.x,q.y]);for(const O of plans)g.forEach((_,i)=>{if(O.mv[i])g[i]=O.mv[i]});return g}
  
      function render(){
        court();
        const f=hist[Math.floor(frame)],g=ghosts(),live=!busy&&!s.end&&frame>=hist.length-1;
        if(live){
          if(s.n==0&&!plans.length)[s.b,...s.a].forEach(q=>{if(Math.hypot(q.vx,q.vy)>.15)line([q.x,q.y],[q.x+q.vx*40,q.y+q.vy*40],q==s.b?'#FFB867':'#FF9D8A',1)});
          if(plans.length){x.globalAlpha=.4;g.forEach(p=>circ(p[0],p[1],15,'#D32F2F'));x.globalAlpha=1}
          if(sel!=null){const q=ball();circ(q[0],q[1],17,0,'#FFB867')}
          s.a.forEach((q,i)=>{if(mv[i])line(g[i],mv[i],'#F4F4F5',1);if(kk[i]){const target=kk[i],shot=target[2]>5;line(ball(),target,shot?'#FFB867':'#5865F2',1);circ(target[0],target[1],13,'rgba(255,184,103,.18)',shot?'#FFB867':'#5865F2');x.fillStyle=shot?'#FFE1BA':'#C4C6FF';x.font='bold 10px "Chivo Mono",Arial,sans-serif';x.textAlign='center';x.fillText('PONTO FUTURO',X(target[0]),Y(target[1])-17)}});
        }
        f.forEach((p,e)=>{
          if(!e)return;
          circ(p[0],p[1],15,e<4?'#D32F2F':'#1565C0');
          x.fillStyle='#FFFFFF';x.font='bold 15px "Chivo Mono", Arial, sans-serif';x.textAlign='center';
          x.fillText(e<4?e:'',X(p[0]),Y(p[1])+5);
        });
        circ(f[0][0],f[0][1],8,'#B917FF','#FFFFFF');
        pop(live&&sel!=null&&!drag);
        for(const k of shapes){
          const a=k.p[0],b=k.p[k.p.length-1];
          if(k.t=='circulo')circ(a[0],a[1],Math.hypot(b[0]-a[0],b[1]-a[1]),0,'#B917FF');
          else if(k.t=='livre')k.p.slice(1).forEach((q,i)=>line(k.p[i],q,'#B917FF'));
          else line(a,b,'#B917FF',k.t=='seta');
        }
      }
  
      const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)/r.width*1200-600,(e.clientY-r.top)/r.height*540-270]};
      c.onpointerdown=e=>{
        if(busy)return;const p=pt(e);
        if(tool=='borracha'){shapes=shapes.filter(k=>!k.p.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<30));return render()}
        if(['mover','passe','chute'].includes(tool)){
          if(s.end||frame<hist.length-1)return;
          if(tool!='mover'){drag={aim:1};kk=[];kk[sel]=[...p,tool=='chute'?6.5:4.2]}
          else{const i=ghosts().findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<38);if(i<0)return say('Comece o arrasto em cima de um jogador vermelho.');drag={i,from:p}}
        }else{drag={k:{t:tool,p:[p,p]}};shapes.push(drag.k)}
        c.setPointerCapture(e.pointerId);
      };
      c.onpointermove=e=>{
        if(!drag)return;const p=pt(e);
        if(drag.k){tool=='livre'?drag.k.p.push(p):drag.k.p[1]=p}
        else if(drag.aim)kk[sel]=[...p,kk[sel][2]];
        else if(Math.hypot(p[0]-drag.from[0],p[1]-drag.from[1])>12)mv[drag.i]=p;
        render();
      };
      c.onpointerup=c.onpointercancel=()=>{
        const d=drag;drag=null;if(!d)return;
        if(d.aim){tool='mover';say('Pronto. Pode mover os outros ou jogar o lance.')}
        else if(!d.k){
          if(reach(d.i)){sel=d.i;kk=[];say('Jogador '+(d.i+1)+' chega na bola: escolha Passe ou Chute.')}
          else{if(sel==d.i){sel=null;kk=[]}say('Essa seta não chega na bola, ele só corre.')}
        }
        render();
      };
  
      for(const[id,t]of[['bp','passe'],['bc','chute']])$(id).onclick=()=>{tool=t;render();say('Arraste no campo para mirar o '+t+'.')};
      function btn(box,label,fn,k,v){
        const b=document.createElement('button');b.type='button';b.textContent=label;
        b.className='px-2.5 py-1 rounded-md bg-surface-container border border-outline-variant text-on-surface hover:border-primary font-label text-label-sm cursor-pointer transition';
        if(k)b.dataset[k]=v;
        b.onclick=fn;$(box).append(b);
      }
      for(const[t,l]of[['livre','✎ Livre'],['linha','╱ Linha'],['seta','➚ Seta'],['circulo','○ Círculo'],['borracha','Borracha']])btn('draw',l,()=>{tool=tool==t?'mover':t;press();render()},'t',t);
      btn('draw','↶ Desfazer',()=>{shapes.pop();render()});
      btn('draw','Limpar desenho',()=>{shapes=[];render()});
      P.forEach((_,i)=>btn('tabs','Desafio '+(i+1),()=>{cur=i;extra=0;load()},'c',i));
      $('pp').onclick=()=>play(0,'Fim do replay.');
      $('tl').oninput=e=>{cancelAnimationFrame(anim);busy=0;frame=+e.target.value;render()};
      $('sp').onclick=()=>{speed=speed==1?2:speed==2?.5:1;$('sp').textContent='Velocidade '+speed+'×'};
      $('easy').onclick=()=>{hard=0;load()};
      $('hard').onclick=()=>{hard=1;load()};
      $('rs').onclick=()=>{if(s.n&&!s.end)die();load()};
      $('new').onclick=()=>{extra++;load()};
      $('clr').onclick=()=>{mv=[];kk=[];plans=[];sel=null;tool='mover';press();render()};
      load(true);
    
}

const challengeTabButton=document.getElementById('challengeTabButton');
if(challengeTabButton)challengeTabButton.addEventListener('click',()=>{
  if(root.dataset.challengeReady==='true'||root.dataset.challengeLoading==='true')return;
  root.dataset.challengeLoading='true';
  const loader=document.createElement('script');
  loader.src='https://cdn.tailwindcss.com?plugins=forms,container-queries';
  loader.dataset.challengeTailwind='true';
  const finish=()=>{
    root.dataset.challengeLoading='';
    requestAnimationFrame(()=>initChallengeApp());
  };
  loader.onload=finish;
  loader.onerror=finish;
  document.head.appendChild(loader);
});
