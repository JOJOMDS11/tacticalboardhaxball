const root=document.getElementById('challenge-app');
if(!root)throw new Error('Challenge app root was not found');

function initChallengeApp(){
  if(root.dataset.challengeReady==='true')return;
  root.dataset.challengeReady='true';
  
      // SIMULAÇÃO FÍSICA HAXBALL — GOL EM 3 LANCES
      const RP=[{"F":[[[-244,211],[-268,187],[-299,-26],[-54,106],[8,91],[-189,213],[-109,-2]],[[-235,198],[-265,182],[-298,-30],[-52,110],[15,97],[-194,212],[-109,1]],[[-227,185],[-261,176],[-295,-33],[-50,112],[23,102],[-199,212],[-109,3]],[[-218,173],[-256,169],[-290,-36],[-47,112],[31,106],[-204,209],[-108,5]],[[-211,161],[-250,162],[-284,-39],[-43,110],[40,107],[-207,205],[-107,7]],[[-203,150],[-243,154],[-277,-42],[-38,107],[49,106],[-208,200],[-104,8]],[[-196,140],[-236,146],[-269,-47],[-32,103],[58,104],[-207,194],[-102,12]],[[-189,130],[-228,138],[-261,-51],[-25,100],[69,103],[-205,189],[-102,17]],[[-183,121],[-220,129],[-252,-57],[-17,97],[79,100],[-205,185],[-104,22]],[[-177,112],[-212,120],[-243,-63],[-7,95],[89,97],[-207,182],[-107,29]],[[-171,103],[-203,111],[-238,-70],[3,93],[100,94],[-212,180],[-110,37]],[[-166,95],[-194,103],[-236,-75],[14,91],[112,91],[-218,178],[-114,44]],[[-161,87],[-184,95],[-236,-78],[26,90],[124,89],[-226,176],[-119,53]],[[-131,81],[-174,91],[-238,-78],[37,89],[136,88],[-234,175],[-125,61]],[[-115,119],[-164,89],[-241,-77],[49,88],[148,85],[-243,172],[-131,68]],[[-99,169],[-158,91],[-245,-74],[60,85],[159,81],[-252,169],[-134,73]],[[-84,217],[-154,98],[-251,-69],[70,82],[171,77],[-261,164],[-135,75]],[[-70,223],[-150,105],[-257,-64],[79,82],[182,72],[-270,159],[-137,77]],[[-56,206],[-144,112],[-264,-58],[87,84],[194,68],[-276,153],[-139,78]],[[-43,189],[-137,117],[-267,-51],[93,84],[205,66],[-279,149],[-139,80]],[[-31,174],[-128,122],[-268,-46],[98,82],[216,66],[-278,145],[-136,81]],[[-19,159],[-119,125],[-266,-42],[102,78],[228,67],[-276,142],[-132,80]],[[-8,145],[-109,128],[-263,-40],[105,72],[240,67],[-271,140],[-127,78]],[[3,132],[-98,131],[-258,-39],[107,65],[252,67],[-264,138],[-120,75]],[[13,119],[-86,133],[-252,-40],[107,57],[265,68],[-256,136],[-113,72]]],"dt":5},{"F":[[[241,89],[-23,-12],[66,72],[192,65],[-16,34],[257,68],[118,33]],[[245,96],[-25,-16],[73,73],[197,68],[-19,33],[260,64],[119,32]],[[250,103],[-29,-18],[81,74],[200,73],[-19,32],[264,59],[122,31]],[[254,109],[-34,-17],[89,76],[204,80],[-18,32],[270,55],[126,31]],[[259,115],[-39,-15],[96,80],[209,87],[-17,35],[277,52],[131,34]],[[263,120],[-46,-12],[103,85],[214,94],[-15,40],[284,52],[137,37]],[[266,126],[-52,-7],[110,92],[221,102],[-12,45],[292,54],[144,42]],[[270,131],[-58,-1],[118,98],[228,110],[-8,52],[300,57],[151,48]],[[274,135],[-63,5],[126,106],[235,119],[-3,59],[309,61],[158,55]],[[277,140],[-65,10],[135,113],[243,128],[4,66],[318,66],[165,62]],[[280,144],[-63,14],[145,118],[250,138],[11,74],[326,72],[171,71]],[[283,149],[-60,17],[155,120],[255,148],[19,80],[335,79],[179,78]],[[286,152],[-54,20],[164,120],[260,159],[28,85],[345,86],[187,85]],[[288,156],[-47,22],[174,118],[267,168],[38,89],[353,94],[197,90]],[[291,160],[-39,23],[183,115],[272,175],[49,92],[360,103],[205,93]],[[293,163],[-31,23],[188,110],[277,181],[60,95],[364,109],[213,92]],[[296,166],[-23,20],[193,105],[279,185],[71,95],[365,115],[221,90]],[[298,169],[-16,15],[197,98],[279,187],[82,94],[363,120],[227,85]],[[300,172],[-11,9],[201,90],[280,188],[92,91],[361,124],[231,80]],[[302,175],[-7,2],[204,81],[283,190],[103,88],[358,128],[234,76]],[[304,178],[-3,-4],[207,72],[287,193],[115,86],[355,132],[237,73]],[[305,180],[0,-9],[210,63],[292,198],[127,84],[354,134],[239,70]],[[307,183],[2,-13],[214,57],[299,202],[139,82],[352,137],[241,68]],[[309,184],[4,-16],[217,53],[305,206],[152,81],[351,139],[245,65]],[[311,186],[5,-19],[221,53],[308,209],[164,80],[350,140],[250,61]]],"dt":5},{"F":[[[-450,-25],[-190,-96],[-318,-72],[-469,-16],[-87,-154],[-313,-153],[-215,36]],[[-452,-22],[-185,-88],[-307,-71],[-471,-12],[-80,-146],[-315,-144],[-219,45]],[[-451,-19],[-180,-80],[-296,-70],[-470,-10],[-73,-138],[-317,-135],[-221,52]],[[-449,-17],[-173,-71],[-285,-69],[-468,-9],[-68,-128],[-317,-125],[-220,57]],[[-445,-16],[-166,-63],[-273,-68],[-465,-8],[-64,-117],[-316,-114],[-218,59]],[[-441,-16],[-158,-54],[-262,-67],[-461,-9],[-61,-106],[-315,-104],[-214,59]],[[-435,-16],[-150,-45],[-251,-65],[-456,-11],[-58,-95],[-312,-93],[-209,57]],[[-400,-21],[-142,-36],[-239,-64],[-450,-15],[-54,-84],[-311,-83],[-203,54]],[[-360,-28],[-133,-28],[-227,-62],[-444,-20],[-49,-73],[-313,-74],[-197,49]],[[-322,-34],[-123,-21],[-215,-60],[-437,-26],[-43,-62],[-315,-69],[-190,44]],[[-286,-40],[-113,-15],[-203,-57],[-429,-32],[-36,-52],[-317,-68],[-182,38]],[[-252,-46],[-103,-8],[-191,-55],[-421,-39],[-29,-42],[-316,-68],[-174,31]],[[-219,-51],[-92,-2],[-179,-53],[-413,-47],[-20,-35],[-314,-70],[-166,24]],[[-188,-57],[-81,2],[-166,-51],[-405,-55],[-11,-31],[-310,-72],[-156,18]],[[-168,-65],[-70,4],[-151,-50],[-396,-63],[-2,-30],[-305,-76],[-147,12]],[[-150,-73],[-60,3],[-136,-51],[-387,-72],[7,-30],[-299,-80],[-137,5]],[[-132,-81],[-49,1],[-122,-54],[-378,-80],[16,-32],[-292,-85],[-128,-3]],[[-116,-88],[-39,-2],[-110,-58],[-369,-89],[25,-36],[-285,-91],[-118,-11]],[[-100,-96],[-28,-7],[-97,-63],[-359,-98],[35,-41],[-277,-98],[-109,-19]],[[-85,-102],[-18,-12],[-85,-68],[-349,-105],[44,-46],[-269,-106],[-99,-28]],[[-71,-109],[-8,-18],[-74,-75],[-338,-111],[54,-53],[-260,-113],[-89,-36]],[[-58,-115],[3,-23],[-63,-82],[-327,-116],[64,-58],[-251,-121],[-79,-44]],[[-45,-121],[15,-26],[-52,-90],[-315,-119],[75,-62],[-242,-128],[-68,-50]],[[-33,-126],[26,-29],[-41,-98],[-303,-123],[86,-66],[-232,-135],[-57,-55]],[[-21,-131],[39,-32],[-30,-105],[-290,-125],[98,-69],[-222,-141],[-45,-59]]],"dt":5},{"F":[[[-135,133],[-278,82],[-1,58],[-155,127],[-242,11],[-158,163],[204,80]],[[-126,128],[-271,76],[6,55],[-147,125],[-232,10],[-149,161],[211,74]],[[-118,124],[-263,70],[13,51],[-139,122],[-221,9],[-139,158],[219,69]],[[-109,120],[-254,62],[21,45],[-130,118],[-210,9],[-128,156],[229,65]],[[-100,116],[-245,55],[29,39],[-121,116],[-198,9],[-117,154],[238,61]],[[-90,112],[-237,46],[38,32],[-111,113],[-186,8],[-106,152],[248,57]],[[-80,108],[-227,39],[46,25],[-101,111],[-173,8],[-95,148],[257,53]],[[-70,105],[-217,32],[55,17],[-91,110],[-161,8],[-84,143],[264,51]],[[-60,101],[-207,27],[64,9],[-80,109],[-148,8],[-73,139],[269,50]],[[-49,98],[-195,22],[73,1],[-68,107],[-135,8],[-62,136],[276,49]],[[-39,94],[-184,19],[82,-8],[-57,105],[-122,8],[-49,134],[283,46]],[[-29,90],[-171,16],[92,-17],[-46,103],[-109,6],[-37,132],[288,42]],[[-19,86],[-159,13],[101,-26],[-34,100],[-96,4],[-26,129],[291,36]],[[-9,81],[-146,11],[111,-35],[-23,97],[-84,2],[-14,125],[295,31]],[[1,77],[-134,8],[120,-44],[-13,92],[-71,0],[-3,121],[300,27]],[[11,72],[-122,4],[130,-53],[-7,86],[-58,-2],[8,115],[307,24]],[[20,68],[-111,-1],[139,-63],[0,80],[-46,-5],[19,108],[316,21]],[[29,64],[-100,-7],[149,-72],[7,73],[-34,-9],[29,101],[325,19]],[[37,61],[-89,-14],[158,-82],[15,65],[-22,-12],[40,94],[334,17]],[[45,57],[-78,-20],[168,-91],[22,57],[-9,-15],[50,86],[341,16]],[[67,48],[-67,-26],[178,-100],[29,48],[4,-17],[59,78],[348,14]],[[111,13],[-55,-30],[188,-108],[34,40],[17,-19],[69,71],[352,11]],[[152,-21],[-43,-34],[200,-114],[36,35],[29,-21],[79,65],[358,7]],[[191,-53],[-31,-35],[211,-119],[37,32],[42,-24],[91,60],[365,4]],[[229,-83],[-19,-34],[223,-123],[35,32],[54,-29],[102,56],[372,1]]],"dt":5},{"F":[[[487,229],[81,101],[491,207],[472,86],[522,80],[521,211],[240,123]],[[484,230],[76,106],[492,210],[466,90],[516,82],[522,210],[231,126]],[[480,231],[69,112],[492,212],[459,93],[508,83],[522,208],[222,127]],[[477,232],[62,119],[490,214],[450,96],[499,84],[520,205],[216,126]],[[473,232],[55,126],[486,214],[441,100],[490,85],[516,203],[209,122]],[[470,233],[47,134],[481,213],[432,105],[482,85],[511,200],[201,118]],[[464,234],[41,143],[475,211],[423,110],[479,86],[505,196],[193,115]],[[448,220],[36,153],[469,207],[414,116],[479,86],[497,193],[187,112]],[[432,208],[32,164],[463,203],[403,120],[481,87],[490,190],[185,111]],[[418,195],[30,174],[458,199],[392,123],[485,87],[484,185],[184,112]],[[404,184],[30,183],[453,195],[381,127],[491,88],[479,181],[181,114]],[[390,173],[31,188],[449,191],[370,132],[494,91],[475,176],[176,115]],[[378,163],[32,190],[445,187],[362,135],[498,93],[471,171],[172,115]],[[366,153],[33,189],[443,182],[356,135],[503,94],[467,163],[170,113]],[[358,151],[33,185],[441,175],[349,131],[509,92],[464,155],[166,110]],[[351,149],[34,180],[440,168],[341,127],[515,89],[460,145],[162,105]],[[344,147],[34,173],[440,161],[333,126],[521,85],[455,136],[156,100]],[[337,145],[34,165],[439,154],[325,127],[527,80],[450,126],[149,95]],[[332,144],[35,158],[438,147],[316,130],[529,77],[444,118],[144,93]],[[327,144],[35,155],[436,141],[308,133],[528,74],[437,111],[142,93]],[[323,144],[35,154],[434,136],[303,138],[526,72],[431,106],[142,94]],[[321,144],[35,156],[430,131],[300,144],[522,73],[426,102],[144,96]],[[319,144],[35,159],[425,128],[297,149],[519,75],[421,99],[147,98]],[[317,145],[35,159],[419,125],[294,153],[519,77],[416,95],[151,97]],[[316,145],[35,157],[414,122],[291,153],[520,76],[412,92],[152,95]]],"dt":5}];
      const P=[
        [[[-86,133],[-252,-40],[107,57]],[[265,68],[-256,136],[-113,72]],[13,119]],
        [[[5,-19],[221,53],[308,209]],[[164,80],[350,140],[250,61]],[311,186]],
        [[[190,-129],[-251,84],[-116,-176]],[[-19,25],[-135,118],[237,-139]],[216,-216]],
        [[[-19,-34],[223,-123],[35,32]],[[54,-29],[102,56],[372,1]],[229,-83]],
        [[[35,157],[414,122],[291,153]],[[520,76],[412,92],[152,95]],[316,145]]
      ];
      const W=550,H=240,G=80,T=100;
      function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
      function make(i,seed,jit){const r=rng(seed),f=r()<.5?-1:1,{F,dt}=RP[i],A=F[F.length-1],B=F[F.length-2];
      const d=(n,R,m)=>{const j=jit?(r()-.5)*40:0,k=jit?(r()-.5)*40:0;return{x:A[n][0]+j,y:A[n][1]*f+k,vx:(A[n][0]-B[n][0])/dt,vy:(A[n][1]-B[n][1])/dt*f,r:R,m,cd:0,jx:j,jy:k}};
      const s={a:[1,2,3].map(n=>d(n,15,.5)),d:[4,5,6].map(n=>d(n,15,.5)),b:d(0,6.25,1),seed,n:0,end:null,f,F};
      const k=s.d.reduce((m,q)=>q.x>m.x?q:m);k.gk=1;return s}
      function plan(s){const r=rng(s.seed+s.n*997);return s.d.map((_,i)=>({mode:Math.floor(r()*3),off:(r()-.5)*70,lag:8+Math.floor(r()*14),i}))}
      function run(q,tx,ty){const dx=tx-q.x,dy=ty-q.y,l=Math.hypot(dx,dy),v=Math.hypot(q.vx,q.vy);
      if(l<6&&v<1)return;const ax=dx-q.vx*20,ay=dy-q.vy*20,n=Math.hypot(ax,ay)||1;q.vx+=ax/n*.1;q.vy+=ay/n*.1}
      function hit(a,b,e){const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy),o=a.r+b.r-l;if(o<=0||!l)return;
      const nx=dx/l,ny=dy/l,k=a.m/(a.m+b.m);a.x-=nx*o*k;a.y-=ny*o*k;b.x+=nx*o*(1-k);b.y+=ny*o*(1-k);
      const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(v>0){const J=v*(1+e)/(a.m+b.m);a.vx-=nx*J*a.m;a.vy-=ny*J*a.m;b.vx+=nx*J*b.m;b.vy+=ny*J*b.m}}
      function kick(q,b,tx,ty,pow){const dx=tx-b.x,dy=ty-b.y,l=Math.hypot(dx,dy)||1;b.vx=dx/l*pow;b.vy=dy/l*pow;q.cd=30}
      function tick(s,mv,aim,pl,t,hist){const b=s.b;hist.push([b.x,b.y]);
      let near=0;s.a.forEach((q,i)=>{if(Math.hypot(q.x-b.x,q.y-b.y)<Math.hypot(s.a[near].x-b.x,s.a[near].y-b.y))near=i});
      s.a.forEach((q,i)=>{const m=aim[i]&&!s.used[i]?[b.x,b.y]:mv[i];if(m)run(q,...m)});
      s.d.forEach((q,i)=>{const c=pl[i],h=hist[Math.max(0,t-c.lag)];let tx,ty;
      if(q.gk){tx=505;ty=Math.max(-G,Math.min(G,h[1]*.7+c.off*.5))}
      else if(c.mode==0){tx=h[0];ty=h[1]}
      else if(c.mode==1){tx=(h[0]+W)/2;ty=h[1]/2+c.off}
      else{const o=s.a.filter((_,k)=>k!=near)[i%2];tx=o.x+35;ty=o.y+c.off*.4}
      run(q,tx,ty)});
      const all=[...s.a,...s.d];
      for(const q of [...all,b]){q.x+=q.vx;q.y+=q.vy;const k=q==b?.99:.96;q.vx*=k;q.vy*=k;if(q.cd)q.cd--}
      for(const q of all){const near2=Math.hypot(q.x-b.x,q.y-b.y)<q.r+b.r+4;
      if(near2){s.last=s.d.includes(q)?'b':'r';if(s.last=='r')s.red=1}
      if(near2&&!q.cd){if(s.d.includes(q))kick(q,b,-W,q.y*2,4.5);else{const i=s.a.indexOf(q),k=aim[i];if(k&&!s.used[i]){kick(q,b,k[0],k[1],k[2]);s.used[i]=1}}}
      hit(q,b,.25)}
      for(let i=0;i<6;i++)for(let k=i+1;k<6;k++)hit(all[i],all[k],.25);
      if(Math.abs(b.y)>H-b.r){b.y=Math.sign(b.y)*(H-b.r);b.vy*=-.5}
      if(Math.abs(b.x)>W-b.r&&Math.abs(b.y)>G){b.x=Math.sign(b.x)*(W-b.r);b.vx*=-.5}
      for(const y of[-G,G])for(const x of[-W,W]){const post={x,y,vx:0,vy:0,r:8,m:0};hit(post,b,.5)}
      if(b.x>W+b.r)s.end='gol';if(b.x<-W-b.r)s.end='contra'}
  
      const $=id=>root.querySelector('#'+id),c=$('c'),x=c.getContext('2d');
      const base=+new Date().toLocaleDateString('sv').replace(/-/g,'');
      let sel=null,cur=0,extra=0,hard=0,tool='mover',s,mv,kk,plans,hist,frame=0,busy,drag,shapes,anim,speed=1;
      const FIELD_PADDING=12;
      const fieldScale=Math.min((c.width-FIELD_PADDING*2)/(W*2),(c.height-FIELD_PADDING*2)/(H*2));
      const fieldOriginX=c.width/2,fieldOriginY=c.height/2;
      const X=v=>fieldOriginX+v*fieldScale,Y=v=>fieldOriginY+v*fieldScale;

      const say=t=>$('msg').textContent=t,all=()=>[s.b,...s.a,...s.d],snap=()=>all().map(q=>[q.x,q.y]);
      function updateGuide(){
        const guide=$('challengeGuide');if(!guide)return;
        const hasAim=Array.isArray(kk)&&kk.some(Boolean);
        guide.textContent=hasAim?'Clique em Jogar lance':sel!=null?'Escolha Passe ou Chute':'Arraste um vermelho';
      }
      const copyPlayer=q=>({...q});
      function projectPreview(source,order){
        const a=source.a.map(copyPlayer),b=copyPlayer(source.b);
        const moves=order?.mv||[],aims=order?.kk||[],used=[];
        const playerPaths=a.map(q=>[{x:q.x,y:q.y}]);
        const ballPath=[{x:b.x,y:b.y,speed:Math.hypot(b.vx,b.vy),vx:b.vx,vy:b.vy}];
        const reached=Array(a.length).fill(null);
        let kickPath=null,kickType=null,end=null;
        for(let t=0;t<T&&!end;t++){
          a.forEach((q,i)=>{
            const target=aims[i]&&!used[i]?[b.x,b.y]:moves[i];
            if(target)run(q,...target);
          });
          for(const q of [...a,b]){
            q.x+=q.vx;q.y+=q.vy;
            const damping=q===b?.99:.96;
            q.vx*=damping;q.vy*=damping;
            if(q.cd)q.cd--;
          }
          a.forEach((q,i)=>{
            const near=Math.hypot(q.x-b.x,q.y-b.y)<q.r+b.r+4;
            if(near&&!reached[i])reached[i]={frame:t,player:{x:q.x,y:q.y},ball:{x:b.x,y:b.y}};
            if(near&&!q.cd&&aims[i]&&!used[i]){
              kick(q,b,aims[i][0],aims[i][1],aims[i][2]);used[i]=1;
              kickType=aims[i][2]>5?'shot':'pass';
              kickPath=[{x:b.x,y:b.y,speed:Math.hypot(b.vx,b.vy),vx:b.vx,vy:b.vy}];
            }
            hit(q,b,.25);
          });
          for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)hit(a[i],a[j],.25);
          if(Math.abs(b.y)>H-b.r){b.y=Math.sign(b.y)*(H-b.r);b.vy*=-.5}
          if(Math.abs(b.x)>W-b.r&&Math.abs(b.y)>G){b.x=Math.sign(b.x)*(W-b.r);b.vx*=-.5}
          for(const y of[-G,G])for(const px of[-W,W]){
            const post={x:px,y,vx:0,vy:0,r:8,m:0};hit(post,b,.5);
          }
          const ballSample={x:b.x,y:b.y,speed:Math.hypot(b.vx,b.vy),vx:b.vx,vy:b.vy};
          ballPath.push(ballSample);
          if(kickPath)kickPath.push(ballSample);
          a.forEach((q,i)=>playerPaths[i].push({x:q.x,y:q.y}));
          if(b.x>W+b.r)end='gol';
          if(b.x<-W-b.r)end='contra';
        }
        return{a,b,playerPaths,ballPath,kickPath,kickType,reached,end};
      }
      function buildPreview(){
        let state={a:s.a.map(copyPlayer),b:copyPlayer(s.b)};
        const actions=plans.slice();
        const currentHasOrder=(mv&&mv.some(Boolean))||(kk&&kk.some(Boolean));
        if(actions.length===0||currentHasOrder)actions.push({mv,kk});
        const steps=[];
        actions.forEach((order,index)=>{
          const prediction=projectPreview(state,order||{});
          steps.push({index:index+1,order:order||{},prediction});
          state={a:prediction.a.map(copyPlayer),b:copyPlayer(prediction.b)};
        });
        return{steps,final:state};
      }

  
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
        updateGuide();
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
        x.lineWidth=2;x.strokeStyle=l;x.stroke();
      }
  
      function court(){
        // The Replay stadium is the CSS background of the field stage. Keep the canvas transparent.
        x.clearRect(0,0,c.width,c.height);
      }
  
      function ball(){const b=buildPreview().final.b;return[b.x,b.y]}
      function reach(i){
        const preview=buildPreview(),last=preview.steps[preview.steps.length-1];
        return Boolean(last&&last.prediction.reached[i]);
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
  
      function ghosts(){return buildPreview().final.a.map(q=>[q.x,q.y])}
      function drawPolyline(points,color,width,dash=[]){
        if(!points||points.length<2)return;
        x.save();x.beginPath();x.setLineDash(dash);x.lineCap='round';x.lineJoin='round';
        x.lineWidth=width;x.strokeStyle=color;x.moveTo(X(points[0].x),Y(points[0].y));
        for(let i=1;i<points.length;i++)x.lineTo(X(points[i].x),Y(points[i].y));
        x.stroke();x.restore();
      }
      function drawArrowHead(from,to,color,size=10){
        const angle=Math.atan2(to.y-from.y,to.x-from.x),cx=X(to.x),cy=Y(to.y);
        x.save();x.fillStyle=color;x.beginPath();x.moveTo(cx,cy);
        x.lineTo(cx-size*Math.cos(angle-.48),cy-size*Math.sin(angle-.48));
        x.lineTo(cx-size*Math.cos(angle+.48),cy-size*Math.sin(angle+.48));
        x.closePath();x.fill();x.restore();
      }
      function drawMomentumArrow(q){
        const speed=Math.hypot(q.vx,q.vy);if(speed<.16)return;
        const end={x:q.x+q.vx*13,y:q.y+q.vy*13};
        if(Math.hypot(end.x-q.x,end.y-q.y)<3)return;
        x.save();x.globalAlpha=Math.max(.2,Math.min(.58,speed/7));
        x.strokeStyle='#d4d8e0';x.fillStyle='#d4d8e0';x.lineWidth=1.45;x.setLineDash([6,6]);x.lineCap='round';
        x.beginPath();x.moveTo(X(q.x),Y(q.y));x.lineTo(X(end.x),Y(end.y));x.stroke();x.setLineDash([]);
        drawArrowHead({x:q.x,y:q.y},end,'#d4d8e0',6);x.restore();
      }
      function drawBallTrail(path,kind){
        if(!path||path.length<2)return;
        const firstSpeed=Math.max(.02,path[0].speed||0),tipColor=kind==='pass'?'#5865f2':kind==='shot'?'#ffb867':'#c9d0da';
        for(let i=1;i<path.length;i++){
          const a=path[i-1],b=path[i],speed=(a.speed+b.speed)/2;
          const ratio=Math.max(0,Math.min(1,speed/firstSpeed)),fade=1-ratio;
          const red=229+(247-229)*fade,green=57+(211-57)*fade,blue=53+(211-53)*fade;
          x.save();x.strokeStyle='rgb('+Math.round(red)+','+Math.round(green)+','+Math.round(blue)+')';
          x.globalAlpha=.12+.88*ratio;x.lineWidth=.75+4.1*ratio;x.lineCap='round';
          x.beginPath();x.moveTo(X(a.x),Y(a.y));x.lineTo(X(b.x),Y(b.y));x.stroke();x.restore();
        }
        const from=path[path.length-2],to=path[path.length-1];
        drawArrowHead(from,to,tipColor,kind?11:7);
        if(kind){
          x.save();x.font='bold 12px "Chivo Mono",monospace';x.textAlign='center';
          x.lineWidth=3;x.strokeStyle='rgba(18,16,22,.9)';x.fillStyle=tipColor;
          const label=kind==='pass'?'PASSE':'CHUTE';
          x.strokeText(label,X(to.x),Y(to.y)-15);x.fillText(label,X(to.x),Y(to.y)-15);x.restore();
        }
      }
      function drawFuturePlayer(point,index,step){
        x.save();x.globalAlpha=.34;
        circ(point.x,point.y,15,'#e53935','#ffe2e2');
        x.globalAlpha=.96;x.fillStyle='#fff';x.font='bold 13px "Chivo Mono",monospace';x.textAlign='center';
        x.fillText(String(index+1),X(point.x),Y(point.y)+4);
        x.globalAlpha=.9;x.font='bold 8px "Chivo Mono",monospace';
        x.fillStyle='#ffe2e2';x.fillText('L'+step,X(point.x),Y(point.y)-20);x.restore();
      }
      function drawReachMarker(info){
        if(!info)return;
        x.save();x.globalAlpha=.95;x.strokeStyle='#b7f3d1';x.lineWidth=2.5;
        x.beginPath();x.arc(X(info.ball.x),Y(info.ball.y),21,0,Math.PI*2);x.stroke();
        x.fillStyle='#b7f3d1';x.font='bold 11px "Chivo Mono",monospace';x.textAlign='center';
        x.lineWidth=3;x.strokeStyle='rgba(15,20,18,.88)';
        x.strokeText('ALCANÇA',X(info.ball.x),Y(info.ball.y)-27);x.fillText('ALCANÇA',X(info.ball.x),Y(info.ball.y)-27);x.restore();
      }
      function drawMissMarker(point){
        x.save();x.font='bold 10px "Chivo Mono",monospace';x.textAlign='center';
        x.fillStyle='#ffd4d4';x.strokeStyle='rgba(30,12,15,.9)';x.lineWidth=3;
        x.strokeText('NÃO CHEGA',X(point.x),Y(point.y)-23);x.fillText('NÃO CHEGA',X(point.x),Y(point.y)-23);x.restore();
      }
      function drawPreview(preview){
        const ordered=Array(3).fill(false);
        preview.steps.forEach(step=>{
          const order=step.order||{},prediction=step.prediction;
          for(let i=0;i<3;i++){
            const hasOrder=Boolean(order.mv?.[i]||order.kk?.[i]);
            if(!hasOrder)continue;
            ordered[i]=true;
            const path=prediction.playerPaths[i]||[];
            drawPolyline(path,'rgba(255,255,255,.94)',2.8);
            if(path.length>1)drawArrowHead(path[path.length-2],path[path.length-1],'#fff',8);
            const final=prediction.a[i];
            drawFuturePlayer(final,i,step.index);
            if(prediction.reached[i])drawReachMarker(prediction.reached[i]);
            else drawMissMarker(final);
          }
          if(prediction.kickPath)drawBallTrail(prediction.kickPath,prediction.kickType);
          else if(step===preview.steps[preview.steps.length-1])drawBallTrail(prediction.ballPath,null);
        });
        const b=preview.final.b;
        x.save();x.globalAlpha=.4;
        circ(b.x,b.y,9,'#f3f4f6','#fff');
        x.globalAlpha=.9;x.fillStyle='#fff';x.font='bold 9px "Chivo Mono",monospace';x.textAlign='center';
        x.fillText('BOLA',X(b.x),Y(b.y)-13);x.restore();
        preview.final.a.forEach((q,i)=>{if(!ordered[i])drawMomentumArrow(q)});
        if(!preview.steps.some(step=>step.order?.kk?.some(Boolean)))drawMomentumArrow(b);
      }
      function render(){
        court();
        const f=hist[Math.floor(frame)],live=!busy&&!s.end&&frame>=hist.length-1;
        const preview=live?buildPreview():null;
        if(live){
          drawPreview(preview);
          if(sel!=null){const q=ball();circ(q[0],q[1],17,0,'#FFB867')}
        }
        f.forEach((p,e)=>{
          if(!e)return;
          circ(p[0],p[1],15,e<4?'#e53935':'#1e88e5');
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
  
      const pt=e=>{
        const r=c.getBoundingClientRect();
        const px=(e.clientX-r.left)/r.width*c.width,py=(e.clientY-r.top)/r.height*c.height;
        return[(px-fieldOriginX)/fieldScale,(py-fieldOriginY)/fieldScale];
      };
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
        if(d.aim){tool='mover';say('Mira definida.')}
        else if(!d.k){
          if(reach(d.i)){sel=d.i;kk=[];say('Jogador '+(d.i+1)+' alcança a bola.')}
          else{if(sel==d.i){sel=null;kk=[]}say('NÃO CHEGA: ajuste a corrida ou escolha outro vermelho.')}
        }
        updateGuide();render();
      };
  
      for(const[id,t]of[['bp','passe'],['bc','chute']])$(id).onclick=()=>{tool=t;render();say('Arraste no campo para mirar o '+t+'.');updateGuide()};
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
      $('clr').onclick=()=>{mv=[];kk=[];plans=[];sel=null;tool='mover';press();updateGuide();render()};
      $('challengeHelpOpenBtn').onclick=()=>{const dialog=$('challengeHelpModal');if(dialog?.showModal)dialog.showModal();else dialog?.setAttribute('open','')};
      $('challengeHelpCloseBtn').onclick=()=>{const dialog=$('challengeHelpModal');if(dialog?.close)dialog.close();else dialog?.removeAttribute('open')};
      $('challengeHelpModal').addEventListener('click',event=>{if(event.target===$('challengeHelpModal'))$('challengeHelpModal').close()});
      load(true);
      if(new URLSearchParams(location.search).get('challengeE2E')==='1'){
        root.__challengeE2E={
          snapshot:()=>({
            scenario:cur,mode:hard?'hard':'easy',moves:s.n,lives:lives(),end:s.end,busy:Boolean(busy),
            ball:{x:s.b.x,y:s.b.y},
            players:s.a.map(q=>({x:q.x,y:q.y})),
            intent:sel!=null&&kk[sel]?(kk[sel][2]>5?'shot':'pass'):null
          }),
          clientPoint:point=>{
            const rect=c.getBoundingClientRect();
            return{x:rect.left+(X(point.x)/c.width)*rect.width,y:rect.top+(Y(point.y)/c.height)*rect.height};
          },
          previewSummary:()=>{
            const preview=buildPreview();
            return{
              steps:preview.steps.map(step=>({
                index:step.index,
                kickType:step.prediction.kickType,
                hasKickPath:Boolean(step.prediction.kickPath),
                reached:step.prediction.reached.map(Boolean),
                ghostPlayers:step.prediction.a.map(q=>({x:q.x,y:q.y})),
                ballEnd:{x:step.prediction.b.x,y:step.prediction.b.y},
                kickPathLength:step.prediction.kickPath?.length||0
              })),
              finalBall:{x:preview.final.b.x,y:preview.final.b.y}
            };
          },
          stageVisualDemo:()=>{
            hard=1;extra=0;sel=null;tool='mover';shapes=[];
            const bx=s.b.x,by=s.b.y;
            Object.assign(s.a[0],{x:bx-12,y:by,vx:0,vy:0,cd:0});
            Object.assign(s.a[1],{x:bx+250,y:by+100,vx:0,vy:0,cd:0});
            const passMv=[],passAim=[];
            passMv[0]=[bx,by];passMv[1]=[bx+250,by+100];passAim[0]=[bx+100,by,4.2];
            const first=projectPreview({a:s.a,b:s.b},{mv:passMv,kk:passAim});
            const shotMv=[],shotAim=[];
            shotMv[1]=[first.b.x,first.b.y];shotAim[1]=[first.b.x+180,first.b.y,6.5];
            plans=[{mv:passMv,kk:passAim},{mv:shotMv,kk:shotAim}];
            mv=[];kk=[];press();render();
            return buildPreview().steps.map(step=>({
              kickType:step.prediction.kickType,
              hasKickPath:Boolean(step.prediction.kickPath),
              kickPathLength:step.prediction.kickPath?.length||0,
              reached:step.prediction.reached.map(Boolean)
            }));
          },
          physicsChecks:()=>{
            const saved={a:s.a.map(q=>({...q})),d:s.d.map(q=>({...q})),b:{...s.b},end:s.end,n:s.n};
            const isolatePlayers=()=>{
              s.a.forEach((q,i)=>Object.assign(q,{x:-1500-i*100,y:-900,vx:0,vy:0,cd:100}));
              s.d.forEach((q,i)=>Object.assign(q,{x:1500+i*100,y:900,vx:0,vy:0,cd:100}));
              s.end=null;
            };
            const runBall=(ballState)=>{
              s.b={x:ballState.x,y:ballState.y,vx:ballState.vx,vy:ballState.vy,r:6.25,m:1,cd:0};
              tick(s,[],[],plan(s),0,[[0,0]]);
              return{x:s.b.x,y:s.b.y,vx:s.b.vx,vy:s.b.vy,end:s.end};
            };
            isolatePlayers();
            const wall=runBall({x:0,y:H-2,vx:0,vy:8});
            isolatePlayers();
            const post=runBall({x:W-8,y:G,vx:5,vy:0});
            isolatePlayers();
            const goal=runBall({x:W+1,y:0,vx:6,vy:0});
            s.a.forEach((q,i)=>Object.assign(q,saved.a[i]));
            s.d.forEach((q,i)=>Object.assign(q,saved.d[i]));
            s.b=saved.b;s.end=saved.end;s.n=saved.n;
            render();
            return{wall,post,goal};
          }
        };
      }
    
}

const challengeTabButton=document.getElementById('challengeTabButton');
if(challengeTabButton)challengeTabButton.addEventListener('click',()=>{
  if(root.dataset.challengeReady==='true')return;
  // All Challenge styling is local CSS; no network stylesheet is required.
  initChallengeApp();
});
