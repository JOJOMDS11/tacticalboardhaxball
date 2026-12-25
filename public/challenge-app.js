const root=document.getElementById('challenge-app');
if(!root)throw new Error('Challenge app root was not found');

async function initChallengeApp(){
  if(root.dataset.challengeReady==='true'||root.dataset.challengeReady==='loading')return;
  root.dataset.challengeReady='loading';
  const stadiumResponse=await fetch('/assets/challenge-stadium.json',{signal:AbortSignal.timeout(5000),cache:'force-cache'});
  if(!stadiumResponse.ok)throw new Error('Não foi possível carregar a física do estádio x3 do jojos.');
  const stadiumAsset=await stadiumResponse.json();
  if(stadiumAsset.stadiumName!=='x3 do jojos'||stadiumAsset.source!=='analyzeReplay > matches[0].stadium'){
    throw new Error('O asset do Desafio não corresponde ao estádio x3 do jojos.');
  }
  const FIELD=stadiumAsset.challengeField,PHYS=stadiumAsset.playerPhysics,BALL=stadiumAsset.ballPhysics;
  const GEOM=stadiumAsset.fieldGeometry;
  const RED_NAMES=['GK','VL','PV'];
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
      const W=FIELD.ball.halfWidth,H=FIELD.ball.halfHeight,G=FIELD.ball.goalHalfHeight,T=1400;
      const GOAL_LINE=Math.max(...GEOM.goals.map(goal=>Math.abs(goal.x)));
      const PLAYER_LIMIT_X=FIELD.players.halfWidth,PLAYER_LIMIT_Y=FIELD.players.halfHeight;
      const ballSegment=(predicate)=>GEOM.ballWallSegments.find(predicate)?.bCoef??1;
      const WALL_BCOEF={
        top:ballSegment(w=>w.a[1]===H&&w.b[1]===H),
        bottom:ballSegment(w=>w.a[1]===-H&&w.b[1]===-H),
        left:ballSegment(w=>w.a[0]===-W&&w.b[0]===-W&&Math.max(w.a[1],w.b[1])>0),
        right:ballSegment(w=>w.a[0]===W&&w.b[0]===W&&Math.max(w.a[1],w.b[1])>0)
      };
      const MAX_SETTLE_FRAMES=620,STOP_SPEED=.09,GOAL_POSTS=GEOM.goalPosts;
      function rng(s){return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
      function make(i,seed,jit){
        const r=rng(seed),f=r()<.5?-1:1,{F,dt}=RP[i],A=F[F.length-1],B=F[F.length-2];
        const d=(n,radius,invMass,physics)=>{const j=jit?(r()-.5)*40:0,k=jit?(r()-.5)*40:0;return{
          x:A[n][0]+j,y:A[n][1]*f+k,vx:(A[n][0]-B[n][0])/dt,vy:(A[n][1]-B[n][1])/dt*f,
          r:radius,invMass,bCoef:physics.bCoef??0,damping:physics.damping??.96,cd:0,jx:j,jy:k
        }};
        const s={
          a:[1,2,3].map(n=>d(n,PHYS.radius,PHYS.invMass,PHYS)),
          d:[4,5,6].map(n=>d(n,PHYS.radius,PHYS.invMass,PHYS)),
          b:d(0,BALL.radius,BALL.invMass,BALL),
          seed,n:0,end:null,f,F,possessor:null,ballOffset:{x:0,y:0},turning:null,ballShot:false,used:[],blueKicked:[false,false,false]
        };
        const keeper=s.d.reduce((best,q)=>q.x>best.x?q:best);keeper.gk=1;
        return s;
      }
      function plan(s){
        const pressIndex=s.d.findIndex(q=>!q.gk);
        const markerIndex=s.d.findIndex((q,i)=>!q.gk&&i!==pressIndex);
        return s.d.map((q,i)=>({role:q.gk?'keeper':i===pressIndex?'press':i===markerIndex?'mark':'press',i}));
      }
      function run(q,tx,ty){
        const dx=tx-q.x-q.vx*18,dy=ty-q.y-q.vy*18,l=Math.hypot(dx,dy);
        if(l>2){q.vx+=dx/l*PHYS.acceleration;q.vy+=dy/l*PHYS.acceleration}
      }
      function hit(a,b,restitution){
        const dx=b.x-a.x,dy=b.y-a.y,l=Math.hypot(dx,dy),overlap=a.r+b.r-l;
        const invA=Math.max(0,Number(a.invMass)||0),invB=Math.max(0,Number(b.invMass)||0),sum=invA+invB;
        if(overlap<=0||!l||sum<=0)return false;
        const nx=dx/l,ny=dy/l,moveA=overlap*invA/sum,moveB=overlap*invB/sum;
        a.x-=nx*moveA;a.y-=ny*moveA;b.x+=nx*moveB;b.y+=ny*moveB;
        const relative=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
        const e=Number.isFinite(restitution)?Math.max(0,restitution):(a.bCoef??0)*(b.bCoef??0);
        if(relative<0){
          const impulse=-(1+e)*relative/sum;
          a.vx-=nx*impulse*invA;a.vy-=ny*impulse*invA;
          b.vx+=nx*impulse*invB;b.vy+=ny*impulse*invB;
        }
        return true;
      }
      function normalizeAngle(angle){while(angle>Math.PI)angle-=Math.PI*2;while(angle<-Math.PI)angle+=Math.PI*2;return angle}
      function kick(q,b,angle){
        b.vx+=Math.cos(angle)*PHYS.kickStrength+q.vx*PHYS.kickingAcceleration;
        b.vy+=Math.sin(angle)*PHYS.kickStrength+q.vy*PHYS.kickingAcceleration;
        q.cd=22;
        return{angle,power:1,vx:b.vx,vy:b.vy};
      }
      function carryBall(s,owner){
        const b=s.b,offset=s.ballOffset||{x:BALL.radius+PHYS.radius,y:0};
        b.x=owner.x+offset.x;b.y=owner.y+offset.y;
        b.vx=owner.vx;b.vy=owner.vy;
      }
      function limitPlayer(q){
        const maxX=PLAYER_LIMIT_X,maxY=PLAYER_LIMIT_Y;
        if(q.x>maxX){q.x=maxX;q.vx=-Math.abs(q.vx)*.1}else if(q.x<-maxX){q.x=-maxX;q.vx=Math.abs(q.vx)*.1}
        if(q.y>maxY){q.y=maxY;q.vy=-Math.abs(q.vy)*.1}else if(q.y<-maxY){q.y=-maxY;q.vy=Math.abs(q.vy)*.1}
      }
      function bounceBallWall(b,axis,sign,limit,bCoef){
        const velocity=axis==='x'?b.vx:b.vy,normalVelocity=velocity*sign;
        if(normalVelocity<=0)return;
        if(axis==='x')b.x=sign*limit;else b.y=sign*limit;
        const reflected=-normalVelocity*BALL.bCoef*bCoef;
        if(axis==='x')b.vx=sign*reflected;else b.vy=sign*reflected;
      }
      function solveBallField(s){
        const b=s.b;
        if(b.y>H-b.r)bounceBallWall(b,'y',1,H-b.r,WALL_BCOEF.top);
        else if(b.y<-H+b.r)bounceBallWall(b,'y',-1,H-b.r,WALL_BCOEF.bottom);
        for(const postData of GOAL_POSTS){
          const post={x:postData.x,y:postData.y,vx:0,vy:0,r:postData.radius,invMass:postData.invMass,bCoef:postData.bCoef};
          hit(post,b,BALL.bCoef*postData.bCoef);
        }
        const side=b.x>=0?1:-1;
        if(Math.abs(b.x)>=W-b.r&&Math.abs(b.y)>=G){
          const coef=side>0?WALL_BCOEF.right:WALL_BCOEF.left;
          bounceBallWall(b,'x',side,W-b.r,coef);
        }
        if(Math.abs(b.x)>=GOAL_LINE&&Math.abs(b.y)<G){
          s.end='gol';s.winner='Você venceu';s.red=1;
        }
        // The goal pocket is bounded by the real x=±590 back wall if the ball grazes the post.
        if(!s.end&&Math.abs(b.x)>590-BALL.radius&&Math.abs(b.y)<G){
          b.x=Math.sign(b.x)*(590-BALL.radius);
          b.vx=-Math.sign(b.x)*Math.abs(b.vx)*BALL.bCoef*.1;
        }
      }
      function tick(s,mv,aim,pl,t,hist,observer){
        const b=s.b;
        hist.push([b.x,b.y]);
        let nearestRed=0;
        s.a.forEach((q,i)=>{if(Math.hypot(q.x-b.x,q.y-b.y)<Math.hypot(s.a[nearestRed].x-b.x,s.a[nearestRed].y-b.y))nearestRed=i});
        const freeRed=s.a.filter((_,i)=>i!==nearestRed).sort((a,b)=>Math.hypot(GOAL_LINE-a.x,a.y)-Math.hypot(GOAL_LINE-b.x,b.y))[0]||s.a[nearestRed];
        s.a.forEach((q,i)=>{
          const action=aim[i]&&!s.used[i]?aim[i]:null;
          const target=mv[i];
          if(s.possessor===i){
            if(s.turning?.index!==i&&target)run(q,target[0],target[1]);
          }else if(action&&!action[7]){
            const destination=target&&Math.hypot(q.x-target[0],q.y-target[1])>=12?target:[b.x,b.y];
            run(q,destination[0],destination[1]);
          }else if(target)run(q,target[0],target[1]);
        });
        s.d.forEach((q,i)=>{
          const role=pl[i]?.role||'press';
          if(role==='keeper'){
            const keeperLine=GOAL_LINE-45;
            const shot=s.possessor==null&&s.ballShot&&b.vx>.8&&b.x<GOAL_LINE;
            if(!shot)q.shotReaction=0;
            else q.shotReaction=(q.shotReaction||0)+1;
            if(shot&&(q.shotReaction||0)<=12)return;
            const timeToLine=b.vx>.12?(GOAL_LINE-b.x)/b.vx:Infinity;
            const targetY=timeToLine>0&&timeToLine<240?b.y+b.vy*timeToLine:b.y*.55;
            const wantedY=Math.max(-G+PHYS.radius,Math.min(G-PHYS.radius,targetY));
            const dy=wantedY-q.y;
            if(Math.abs(dy)>3)q.vy+=Math.sign(dy)*PHYS.acceleration;
            else q.vy*=.7;
            q.vx+=Math.max(-.05,Math.min(.05,(keeperLine-q.x)*.01));
            return;
          }
          const free=s.possessor==null,lead=Math.min(30,Math.hypot(q.x-b.x,q.y-b.y)/3);
          let tx=b.x+b.vx*lead,ty=b.y+b.vy*lead;
          if(role==='press'&&!free){tx=b.x+18;ty=b.y*.92}
          if(role==='mark'&&(!free||b.vx*b.vx+b.vy*b.vy<2)){
            tx=b.x+(freeRed.x-b.x)*.65+10;
            ty=b.y+(freeRed.y-b.y)*.65;
          }
          run(q,tx,ty);
        });
        const allPlayers=[...s.a,...s.d];
        for(const q of allPlayers){
          q.x+=q.vx;q.y+=q.vy;q.vx*=PHYS.damping;q.vy*=PHYS.damping;
          if(q.cd)q.cd--;
          limitPlayer(q);
        }
        if(s.possessor==null){
          b.x+=b.vx;b.y+=b.vy;b.vx*=BALL.damping;b.vy*=BALL.damping;
        }else{
          const owner=s.a[s.possessor];
          if(owner)carryBall(s,owner);else{s.possessor=null;s.turning=null;}
        }
        if(s.possessor==null){
          let nearest=-1,nearestDistance=Infinity;
          s.a.forEach((q,i)=>{
            const distance=Math.hypot(q.x-b.x,q.y-b.y);
            if(!q.cd&&distance<=q.r+b.r+.75&&distance<nearestDistance){nearest=i;nearestDistance=distance}
          });
          if(nearest>=0){
            const owner=s.a[nearest],dx=b.x-owner.x,dy=b.y-owner.y,length=Math.hypot(dx,dy)||1;
            s.possessor=nearest;s.turning=null;s.ballShot=false;
            s.ballOffset={x:dx/length*(owner.r+b.r+1),y:dy/length*(owner.r+b.r+1)};
            s.last='r';s.red=1;carryBall(s,owner);
          }
        }
        if(s.possessor!=null){
          const index=s.possessor,owner=s.a[index],action=aim[index];
          if(action&&!s.used[index]&&owner){
            const destination=mv[index],firstTouch=Boolean(action[7]&&aim.some((candidate,otherIndex)=>otherIndex!==index&&candidate&&candidate[3]==='pass'));
            const atDestination=Boolean(s.turning?.index===index)||!destination||Math.hypot(owner.x-destination[0],owner.y-destination[1])<12;
            if(firstTouch||atDestination){
              const desired=Math.atan2(action[1]-b.y,action[0]-b.x);
              const baseAngle=Math.atan2(b.y-owner.y,b.x-owner.x);
              if(!s.turning||s.turning.index!==index)s.turning={index,angle:baseAngle,wait:Math.max(0,Number(action[6])||0)};
              const turn=s.turning,delta=normalizeAngle(desired-turn.angle);
              const nextAngle=turn.angle+Math.max(-.09,Math.min(.09,delta));
              const offset=owner.r+b.r+1,oldX=owner.x,oldY=owner.y;
              owner.x=b.x-Math.cos(nextAngle)*offset;owner.y=b.y-Math.sin(nextAngle)*offset;
              owner.vx=owner.x-oldX;owner.vy=owner.y-oldY;turn.angle=nextAngle;
              s.ballOffset={x:Math.cos(nextAngle)*offset,y:Math.sin(nextAngle)*offset};
              if(Math.abs(normalizeAngle(desired-nextAngle))<=.09){
                if(turn.wait>0)turn.wait--;
                else{
                  const result=kick(owner,b,desired);
                  s.used[index]=1;s.possessor=null;s.turning=null;s.ballShot=action[3]==='shot';s.ballOffset={x:0,y:0};s.last='r';s.red=1;
                  observer?.onKick?.(index,{x:b.x,y:b.y,...result});
                }
              }
            }else s.turning=null;
          }else if(s.turning)s.turning=null;
        }else s.turning=null;
        if(s.possessor==null){
          s.d.forEach((q,i)=>{
            const distance=Math.hypot(q.x-b.x,q.y-b.y);
            if(distance<=q.r+b.r+.75&&!q.cd&&!s.end&&!s.blueKicked?.[i]){
              const angle=Math.atan2(-b.y,-W-b.x);
              kick(q,b,angle);s.blueKicked[i]=true;s.last='b';s.red=0;s.turning=null;s.ballShot=false;
            }
            hit(q,b);
          });
        }
        s.a.forEach((q,i)=>{if(s.possessor!==i)hit(q,b)});
        for(let i=0;i<6;i++)for(let k=i+1;k<6;k++)hit(allPlayers[i],allPlayers[k]);
        if(s.possessor!=null)carryBall(s,s.a[s.possessor]);
        solveBallField(s);
        for(let i=0;i<3;i++){
          const q=s.a[i],distance=Math.hypot(q.x-b.x,q.y-b.y);
          if(distance<=q.r+b.r+1&&observer?.onContact){
            const baseAngle=Math.atan2(b.y-q.y,b.x-q.x);
            observer.onContact(i,{x:b.x,y:b.y,playerX:q.x,playerY:q.y,baseAngle,step:hist.length-1});
          }
        }
      }
      const $=id=>root.querySelector('#'+id),c=$('c'),x=c.getContext('2d');
      const base=+new Date().toLocaleDateString('sv').replace(/-/g,'');
      let sel=null,cur=0,extra=0,hard=0,tool='mover',s,mv,kk,plans,hist,frame=0,busy,drag,shapes,anim,speed=1,predictionCache=null,reachStatus=null,undoStack=[],lastAimDebug=null;
      const FIELD_PADDING=12;
      const fieldScale=Math.min((c.width-FIELD_PADDING*2)/(W*2),(c.height-FIELD_PADDING*2)/(H*2));
      const fieldOriginX=c.width/2,fieldOriginY=c.height/2;
      const X=v=>fieldOriginX+v*fieldScale,Y=v=>fieldOriginY+v*fieldScale;
      const say=t=>$('msg').textContent=t,all=()=>[s.b,...s.a,...s.d],snap=()=>all().map(q=>[q.x,q.y]);
  
      function load(skipAnim){
        cancelAnimationFrame(anim);
        s=make(cur,base*10+cur+extra*131,extra>0);
        mv=[];kk=[];plans=[];shapes=[];drag=null;sel=null;tool='mover';predictionCache=null;reachStatus=null;undoStack=[];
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
  
      function isSettled(state,moves=[],aim=[]){
        if(state.turning)return false;
        if(state.possessor!=null){
          const index=state.possessor,owner=state.a[index],action=aim?.[index],destination=moves?.[index];
          if(action&&!action[7]&&destination&&Math.hypot(owner.x-destination[0],owner.y-destination[1])>=12)return false;
          return Boolean(owner&&Math.hypot(owner.vx,owner.vy)<STOP_SPEED);
        }
        return Math.hypot(state.b.vx,state.b.vy)<STOP_SPEED;
      }
      function sim1(O){
        s.used=[];s.blueKicked=[false,false,false];s.turning=null;const defenders=plan(s),localHistory=[];s.last=null;s.red=0;
        // Prediction and the real move both advance the same tick() integrator.
        for(let t=0;t<T&&!s.end;t++){
          tick(s,O.mv,O.kk,defenders,t,localHistory);
          hist.push(snap());
          if(t>24&&isSettled(s,O.mv,O.kk))break;
        }
        s.n++;
        const d=team=>Math.min(...team.map(q=>Math.hypot(q.x-s.b.x,q.y-s.b.y)));
        if(!s.end&&(s.last==='b'||!s.red&&d(s.d)<d(s.a)))s.end='posse';
      }
  
      $('go').onclick=()=>{
        if(busy||s.end||!lives())return;
        frame=hist.length-1;reachStatus=null;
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
        play(from,s.end=='gol'?'Você venceu':s.end=='posse'?'Perdeu a posse! -1 vida.':s.end=='contra'?'Gol contra! -1 vida.':s.end?'Não saiu o gol. -1 vida.':'Veja onde o azul parou e monte o próximo lance.');
      };
  
      function line(a,b,col,head,width=4){
        x.strokeStyle=x.fillStyle=col;x.lineWidth=width;x.beginPath();x.moveTo(X(a[0]),Y(a[1]));x.lineTo(X(b[0]),Y(b[1]));x.stroke();
        if(!head)return;
        const g=Math.atan2(b[1]-a[1],b[0]-a[0]);
        x.beginPath();x.moveTo(X(b[0]),Y(b[1]));
        for(const d of[-.45,.45])x.lineTo(X(b[0]-16*Math.cos(g+d)),Y(b[1]-16*Math.sin(g+d)));
        x.fill();
      }
      function momentumArrow(q,color){
        const speedNow=Math.hypot(q.vx,q.vy);if(speedNow<.15)return;
        x.save();x.globalAlpha=.38;x.setLineDash([6,6]);
        line([q.x,q.y],[q.x+q.vx*40,q.y+q.vy*40],color,true,1.35);
        x.restore();
      }
      function drawTrajectory(entry){
        const pts=entry.points;if(!pts||pts.length<2)return;
        const reference=Math.max(.05,...pts.map(p=>p.speed));
        for(let i=1;i<pts.length;i++){
          const strength=Math.max(0,Math.min(1,pts[i].speed/reference));
          const pale=Math.round(165*(1-strength));
          x.save();x.globalAlpha=.16+.84*strength;
          line([pts[i-1].x,pts[i-1].y],[pts[i].x,pts[i].y],`rgb(255,${Math.min(238,65+pale)},${Math.min(238,65+pale)})`,false,1.05+3.35*strength);
          x.restore();
        }
        const end=pts[pts.length-1],prev=pts[pts.length-2],tip=entry.type==='PASSE'?'#5865F2':'#FF9B45';
        x.save();x.globalAlpha=.98;line([prev.x,prev.y],[end.x,end.y],tip,true,2.7);
        x.font='800 12px "Chivo Mono",monospace';x.textAlign='center';x.textBaseline='bottom';
        x.fillStyle=tip;x.shadowColor='rgba(0,0,0,.9)';x.shadowBlur=5;
        x.fillText(entry.type,X(end.x),Y(end.y)-12);x.restore();
      }
      function drawPlayerGhost(point,index){
        x.save();x.globalAlpha=.48;
        circ(point.x,point.y,PHYS.radius,'rgba(229,57,53,.34)','#ffc0bc');
        x.fillStyle='#fff';x.font='900 10px "Chivo Mono",monospace';x.textAlign='center';x.textBaseline='middle';
        x.shadowColor='#100d14';x.shadowBlur=4;x.fillText(RED_NAMES[index],X(point.x),Y(point.y));x.restore();
      }
      function drawBallGhost(point){
        x.save();x.globalAlpha=.52;
        circ(point.x,point.y,7,'rgba(255,184,103,.22)','#ffd29b');
        x.setLineDash([3,3]);x.beginPath();x.arc(X(point.x),Y(point.y),12,0,Math.PI*2);x.strokeStyle='#ffd29b';x.lineWidth=1.6;x.stroke();
        x.fillStyle='#ffe1ba';x.font='bold 9px "Chivo Mono",monospace';x.textAlign='left';x.textBaseline='bottom';
        x.fillText('BOLA',X(point.x)+14,Y(point.y)-7);x.restore();
      }
      function drawBallPath(points){
        if(!Array.isArray(points)||points.length<2)return;
        x.save();x.strokeStyle='#ff9b45';x.lineWidth=3;x.globalAlpha=.9;x.setLineDash([8,6]);x.beginPath();
        x.moveTo(X(points[0].x),Y(points[0].y));points.forEach(point=>x.lineTo(X(point.x),Y(point.y)));x.stroke();x.setLineDash([]);
        const end=points[points.length-1];circ(end.x,end.y,5,'#ff9b45','#fff0d8');x.restore();
      }
      function drawReachMark(index){
        const point=predictionCache?.contacts[index];
        if(point){
          x.save();x.globalAlpha=.96;x.beginPath();x.arc(X(point.x),Y(point.y),23,0,Math.PI*2);
          x.strokeStyle='#55e39b';x.lineWidth=3;x.stroke();
          x.font='bold 11px "Chivo Mono",monospace';x.textAlign='center';x.fillStyle='#7cf0ad';x.shadowColor='#111';x.shadowBlur=5;
          x.fillText('ALCANÇA',X(point.x),Y(point.y)-29);x.restore();
        }else{
          const p=predictionCache?.redEnd?.[index]||{x:s.a[index].x,y:s.a[index].y};
          x.save();x.globalAlpha=.98;x.font='bold 11px "Chivo Mono",monospace';x.textAlign='center';x.fillStyle='#ff7a7a';x.shadowColor='#111';x.shadowBlur=5;
          x.fillText('NÃO CHEGA',X(p.x),Y(p.y)-23);x.restore();
        }
      }
  
      function circ(a,b,r,f,l='#111114'){
        x.beginPath();x.arc(X(a),Y(b),Math.max(0,r)*fieldScale,0,7);
        if(f){x.fillStyle=f;x.fill()}
        x.lineWidth=2;x.strokeStyle=l;x.stroke();
      }
  
      function court(){
        // The Replay stadium is the CSS background of the field stage. Keep the canvas transparent.
        x.clearRect(0,0,c.width,c.height);
      }
  
      function ball(){
        if(hard&&plans.length&&predictionCache?.ballEnd)return[predictionCache.ballEnd.x,predictionCache.ballEnd.y];
        let p=[s.b.x,s.b.y];for(const O of plans)O.kk.forEach(k=>{if(k)p=[k[0],k[1]]});return p
      }
      function ordersForPreview(){return hard?[...plans,{mv,kk}]:[{mv,kk}]}
      function hasOrders(){return ordersForPreview().some(O=>[0,1,2].some(i=>Boolean(O.mv?.[i]||O.kk?.[i])))}
      function predict(){
        const state={...s,a:s.a.map(q=>({...q})),d:s.d.map(q=>({...q})),b:{...s.b},ballOffset:{...s.ballOffset},turning:s.turning?{...s.turning}:null,used:[],blueKicked:[false,false,false]};
        const result={contacts:[null,null,null],ballPath:[],redTrace:[],lines:[],ordered:[false,false,false]};
        ordersForPreview().forEach((O,orderIndex)=>{
          if(state.end)return;
          const moves=O.mv||[],aim=O.kk||[];
          [0,1,2].forEach(i=>{if(moves[i]||aim[i])result.ordered[i]=true});
          state.used=[];state.blueKicked=[false,false,false];state.last=null;state.red=0;
          const defenders=plan(state),localHistory=[];
          const entries=aim.map((action,index)=>action?{index,type:action[3]==='shot'?'CHUTE':'PASSE',points:[],kicked:false,order:orderIndex,power:1}:null);
          for(let t=0;t<T&&!state.end;t++){
            tick(state,moves,aim,defenders,t,localHistory,{
              onContact:(i,point)=>{
                if(!result.contacts[i])result.contacts[i]={...point,step:result.ballPath.length};
              },
              onKick:(i,point)=>{
                const entry=entries[i];
                if(entry){
                  entry.kicked=true;entry.angle=point.angle;entry.power=1;
                  entry.points.push({x:point.x,y:point.y,speed:Math.hypot(point.vx,point.vy)});
                }
              }
            });
            const sample={x:state.b.x,y:state.b.y,speed:Math.hypot(state.b.vx,state.b.vy)};
            result.ballPath.push(sample);
            entries.forEach(entry=>{if(entry?.kicked)entry.points.push(sample)});
            result.redTrace.push(state.a.map(q=>({x:q.x,y:q.y})));
            if(t>24&&isSettled(state,moves,aim))break;
          }
          entries.forEach(entry=>{if(entry?.kicked&&entry.points.length>1)result.lines.push(entry)});
          state.n++;
          if(!state.end){
            const distance=team=>Math.min(...team.map(q=>Math.hypot(q.x-state.b.x,q.y-state.b.y)));
            if(state.last==='b'||!state.red&&distance(state.d)<distance(state.a))state.end='posse';
          }
        });
        result.redEnd=state.a.map(q=>({x:q.x,y:q.y}));
        result.ballEnd={x:state.b.x,y:state.b.y};
        result.ballEndSpeed=Math.hypot(state.b.vx,state.b.vy);
        result.playerEnd=[...state.a,...state.d].map(q=>({x:q.x,y:q.y}));
        result.end=state.end;
        return result;
      }
      function reach(i){if(!predictionCache&&hasOrders())predictionCache=predict();return Boolean(predictionCache?.contacts[i])}
      const cloneOrderList=value=>(value||[]).map(item=>Array.isArray(item)?[...item]:item==null?null:item);
      function pushUndo(){undoStack.push({mv:cloneOrderList(mv),kk:cloneOrderList(kk),plans:(plans||[]).map(order=>({mv:cloneOrderList(order.mv),kk:cloneOrderList(order.kk)})),sel,tool});if(undoStack.length>40)undoStack.shift();}
      function copyState(source){
        return{...source,a:source.a.map(q=>({...q})),d:source.d.map(q=>({...q})),b:{...source.b},
          ballOffset:{...(source.ballOffset||{x:0,y:0})},turning:source.turning?{...source.turning}:null,
          used:[],blueKicked:[...(source.blueKicked||[false,false,false])],last:null,red:0,end:null};
      }
      function passReceiverIndex(kicker,target){
        return[0,1,2].filter(i=>i!==kicker).sort((a,b)=>{
          const pa=mv[a]||[s.a[a].x,s.a[a].y],pb=mv[b]||[s.a[b].x,s.a[b].y];
          return Math.hypot(pa[0]-target[0],pa[1]-target[1])-Math.hypot(pb[0]-target[0],pb[1]-target[1]);
        })[0]??null;
      }
      function passWaitFrames(kicker,moves,action){
        const receiver=passReceiverIndex(kicker,[action[0],action[1]]);
        if(receiver==null)return{wait:T+1,receiver:null};
        for(let wait=0;wait<=132;wait+=6){
          const state=copyState(s),trialAim=[];
          trialAim[kicker]=[...action.slice(0,6),wait,false,receiver];
          const trace=[],defenders=plan(state),plannedMoves=cloneOrderList(moves);
          for(let t=0;t<T&&!state.end;t++){
            tick(state,plannedMoves,trialAim,defenders,t,trace);
            if(state.used[kicker]&&state.possessor===receiver)return{wait,receiver};
            if(state.last==='b'||state.end)break;
          }
        }
        return{wait:T+1,receiver};
      }
      function refreshPassTimings(){
        kk.forEach((action,i)=>{
          if(action&&action[3]==='pass'){
            const timing=passWaitFrames(i,mv,action);
            action[6]=timing.wait;action[8]=timing.receiver;action[9]=timing.wait<=T;
          }
        });
      }
      function hasPassOrder(){return kk.some(action=>action&&action[3]==='pass')}
      function hasShotOrder(){return kk.some(action=>action&&action[3]==='shot')}
      function hasIncomingPass(index){return kk.some(action=>action&&action[3]==='pass'&&action[9]===true&&action[8]===index)}
      function canQueueAction(index){
        return index!=null&&(s.possessor===index||reach(index)||hasIncomingPass(index)||Boolean(kk[index]));
      }
      function explainSecondPass(){
        const currentPass=kk.find(action=>action&&action[3]==='pass');
        const name=RED_NAMES[currentPass?.[8]??sel]||'esse jogador';
        say('Só 1 passe por lance. '+name+' pode chutar de primeira agora ou passar no próximo.');
      }
      function chooseAction(kind){
        if(kind==='pass'&&hasPassOrder()){
          explainSecondPass();
          return false;
        }
        if(sel==null||!canQueueAction(sel)){
          say('Selecione GK, VL ou PV com a bola ou que vá recebê-la.');
          return false;
        }
        pushUndo();
        tool=kind==='pass'?'passe':'chute';
        press();render();
        say(kind==='pass'?'Clique no campo para definir o destino do passe.':'Clique no campo para definir o destino do chute.');
        return true;
      }
      function renderOrders(){
        const mount=$('challengeOrders');if(!mount)return;
        mount.replaceChildren();
        let moveNo=0,passNo=0,shotNo=0;
        const add=(label,remove)=>{
          const item=document.createElement('button');item.type='button';item.className='challenge-order-chip';
          item.textContent=label+' ✖';item.setAttribute('aria-label','Apagar somente '+label);item.title='Apagar somente esta ordem';
          item.onclick=()=>{pushUndo();remove();predictionCache=null;refreshPassTimings();render();say('Ordem removida. Ctrl+Z para desfazer.')};
          mount.appendChild(item);
        };
        mv.forEach((point,i)=>{if(point)add('#'+(++moveNo)+' MOVIMENTO - MOVER '+RED_NAMES[i],()=>{mv[i]=null})});
        kk.forEach((action,i)=>{
          if(!action)return;
          if(action[3]==='pass')add('#'+(++passNo)+' PASSE - '+RED_NAMES[i],()=>{kk[i]=null});
          else add('#'+(++shotNo)+' CHUTE - '+RED_NAMES[i],()=>{kk[i]=null});
        });
        mount.hidden=mount.childElementCount===0;
      }
      function undoLastOrder(){const previous=undoStack.pop();if(!previous){say('Não há ordem anterior para desfazer.');return false;}mv=previous.mv;kk=previous.kk;plans=previous.plans;sel=previous.sel;tool='mover';drag=null;reachStatus=null;predictionCache=null;press();render();say('Última ordem desfeita.');return true;}
      function findIntercept(index,dropPoint){
        const initial=predictionCache||predict(),path=initial?.ballPath||[];if(!path.length)return null;
        let nearestIndex=-1,nearestDistance=Infinity;
        path.forEach((point,step)=>{const distance=Math.hypot(point.x-dropPoint[0],point.y-dropPoint[1]);if(distance<nearestDistance){nearestDistance=distance;nearestIndex=step;}});
        if(nearestDistance>82)return null;
        const candidates=[nearestIndex];for(const delta of [6,-6,12,-12,18,-18,24,-24,32,-32,42,-42]){const step=nearestIndex+delta;if(step>=0&&step<path.length)candidates.push(step);}
        const unique=[...new Set(candidates)].sort((a,b)=>Math.abs(a-nearestIndex)-Math.abs(b-nearestIndex));
        const original=mv[index]?[...mv[index]]:null;
        for(const step of unique){const point=path[step];mv[index]=[point.x,point.y];const forecast=predict();if(forecast.contacts[index]){predictionCache=forecast;return{point:[point.x,point.y],forecast,contact:forecast.contacts[index],step};}}
        if(original)mv[index]=original;else delete mv[index];predictionCache=initial;return null;
      }

  
      function pop(show){
        const panel=$('pop');panel.hidden=!show;panel.style.display=show?'flex':'none';if(!show)return;
        const receiving=hasIncomingPass(sel),hasBall=s.possessor===sel;
        $('who').textContent='';
        $('pn').textContent=receiving?RED_NAMES[sel]+' vai receber:':hasBall?RED_NAMES[sel]+' com a bola:':RED_NAMES[sel]+' sem a bola:';
        const enabled=canQueueAction(sel);
        $('bp').disabled=!enabled;$('bc').disabled=!enabled;
        $('bp').setAttribute('aria-pressed',tool==='passe');$('bc').setAttribute('aria-pressed',tool==='chute');
      }
      function ghosts(){const g=s.a.map(q=>[q.x,q.y]);for(const O of plans)g.forEach((_,i)=>{if(O.mv[i])g[i]=O.mv[i]});return g}
      function updateGuide(){
        const guide=$('challengeGuide');if(!guide)return;
        if(busy){guide.textContent='Acompanhe o lance';return}
        if(reachStatus&&!reachStatus.ok){guide.textContent='NÃO CHEGA: a bola passa antes';return}
        const aimed=ordersForPreview().some(O=>[0,1,2].some(i=>Boolean(O.kk?.[i])));
        if(aimed)guide.textContent='Clique em Jogar lance';
        else if(tool==='passe'||tool==='chute')guide.textContent='Clique no campo para mirar o '+(tool==='passe'?'passe':'chute')+' em 360°';
        else if(sel!==null&&reach(sel))guide.textContent='Escolha Passe ou Chute';
        else if(hasOrders())guide.textContent='Clique em Jogar lance';
        else guide.textContent='Arraste um vermelho';
      }

      function render(){
        court();
        const f=hist[Math.floor(frame)],live=!busy&&!s.end&&frame>=hist.length-1;
        predictionCache=live&&hasOrders()?predict():null;
        if(live){
          [s.b,...s.a].forEach(q=>momentumArrow(q,q===s.b?'#ffb867':'#ff9d8a'));
          s.a.forEach((q,i)=>{if(mv[i])line([q.x,q.y],mv[i],'#f7f4fa',true,2.7)});
          (predictionCache?.lines||[]).forEach(drawTrajectory);
          if(predictionCache?.ballPath?.length>1&&ordersForPreview().some(O=>(O.kk||[]).some(Boolean)))drawBallPath(predictionCache.ballPath);
          kk.forEach((action,i)=>{
            if(!action)return;
            const contact=predictionCache?.contacts?.[i],origin=contact?{x:contact.x,y:contact.y}:{x:s.b.x,y:s.b.y};
            x.save();if(action[7])x.setLineDash([7,6]);
            line([origin.x,origin.y],[action[0],action[1]],action[3]==='pass'?'#9da4ff':'#ffd09f',true,3.1);
            x.restore();
          });
        }
        f.forEach((p,e)=>{
          if(!e)return;
          circ(p[0],p[1],PHYS.radius,e<4?'#e53935':'#1e88e5');
          if(e<4){
            x.fillStyle='#fff';x.font='900 11px "Chivo Mono",Arial,sans-serif';x.textAlign='center';x.textBaseline='middle';
            x.fillText(RED_NAMES[e-1],X(p[0]),Y(p[1])+1);
          }
          const redIndex=e-1;
          if(e<4&&(redIndex===sel||redIndex===s.possessor)){
            x.save();x.globalAlpha=.95;x.beginPath();x.arc(X(p[0]),Y(p[1]),(PHYS.radius+7)*fieldScale,0,Math.PI*2);
            x.strokeStyle=redIndex===s.possessor?'#ffdf80':'#d9a2ff';x.lineWidth=3;x.stroke();x.restore();
          }
        });
        circ(f[0][0],f[0][1],BALL.radius,'#B917FF','#FFFFFF');
        if(live&&predictionCache){
          predictionCache.ordered.forEach((ordered,i)=>{if(ordered)drawPlayerGhost(predictionCache.redEnd[i],i)});
          drawBallGhost(predictionCache.ballEnd);
        }
        updateGuide();
        pop(live&&sel!=null&&!drag);
        renderOrders();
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
      function updateAimFromPointer(pointer){
        if(drag?.actor==null||!drag?.aim||!kk[drag.actor])return;
        const aim=kk[drag.actor],origin=drag.ballStart;
        const angle=Math.atan2(pointer[1]-origin.y,pointer[0]-origin.x);
        lastAimDebug={pointer:[...pointer],origin:{...origin},angle};
        aim[0]=pointer[0];aim[1]=pointer[1];aim[2]=1;
        aim[3]=drag.kind==='chute'?'shot':'pass';aim[4]=drag.baseAngle;aim[5]=angle;
        aim[7]=Boolean(drag.firstTouch);
        drag.cursor=pointer;
      };
      c.onpointerdown=e=>{
        if(busy)return;const p=pt(e);reachStatus=null;
        if(tool==='borracha'){shapes=shapes.filter(k=>!k.p.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<30));return render()}
        if(s.end||frame<hist.length-1)return;
        if(tool==='mover'){
          const i=ghosts().findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<38);
          if(i<0)return say('Clique em GK, VL ou PV para selecionar.');
          sel=i;drag={i,from:p,moved:false};
        }else if(tool==='passe'||tool==='chute'){
          if(tool==='passe'&&hasPassOrder()){explainSecondPass();tool='mover';press();render();return}
          if(sel==null||!canQueueAction(sel))return say('Selecione GK, VL ou PV com a bola ou que vá recebê-la.');
          const actor=sel,kind=tool==='chute'?'shot':'pass';
          if(kind==='shot')kk.forEach((action,i)=>{if(i!==actor&&action&&action[3]==='shot')kk[i]=null});
          const contact=predictionCache?.contacts?.[actor];
          const origin=contact?{x:contact.x,y:contact.y}:{x:s.b.x,y:s.b.y};
          const baseAngle=Math.atan2(origin.y-s.a[actor].y,origin.x-s.a[actor].x);
          const firstTouch=kind==='shot'&&hasIncomingPass(actor);
          drag={aim:true,actor,kind:tool,baseAngle,ballStart:origin,cursor:p,firstTouch};
          kk[actor]=[p[0],p[1],1,kind,baseAngle,Math.atan2(p[1]-origin.y,p[0]-origin.x),0,firstTouch,null];
          updateAimFromPointer(p);
        }else{
          drag={k:{t:tool,p:[p,p]}};shapes.push(drag.k);
        }
        c.setPointerCapture(e.pointerId);render();
      };
      c.onpointermove=e=>{
        if(!drag)return;const p=pt(e);
        if(drag.k){tool==='livre'?drag.k.p.push(p):drag.k.p[1]=p}
        else if(drag.aim)updateAimFromPointer(p);
        else if(drag.i!=null&&Math.hypot(p[0]-drag.from[0],p[1]-drag.from[1])>12){
          if(!drag.moved){pushUndo();drag.moved=true}
          mv[drag.i]=[Math.max(-W+PHYS.radius,Math.min(W-PHYS.radius,p[0])),Math.max(-H+PHYS.radius,Math.min(H-PHYS.radius,p[1]))];sel=drag.i;predictionCache=null;
        }
        render();
      };
      c.onpointerup=c.onpointercancel=()=>{
        const d=drag;drag=null;if(!d)return;
        if(d.aim){
          const actor=d.actor,action=kk[actor];
          if(d.kind==='passe'&&action){
            const timing=passWaitFrames(actor,mv,action);
            action[6]=timing.wait;action[8]=timing.receiver;action[9]=timing.wait<=T;
          }
          tool='mover';press();
          if(d.kind==='passe'&&action?.[6]>T){
            say('Nenhum companheiro chega ao destino marcado. Ajuste a corrida do recebedor.');
          }else if(d.firstTouch){
            say('Chute de primeira: será executado assim que '+RED_NAMES[actor]+' receber a bola.');
          }else{
            say('Destino marcado. '+RED_NAMES[actor]+' só executa a ação depois de chegar ao ponto.');
          }
        }else if(d.i!=null&&!d.moved){
          sel=d.i;tool='mover';reachStatus=null;say(RED_NAMES[d.i]+' selecionado.');
        }else if(d.i!=null&&d.moved){
          sel=d.i;tool='mover';predictionCache=null;refreshPassTimings();
          const canReach=reach(d.i);reachStatus={i:d.i,ok:canReach};
          say(canReach?RED_NAMES[d.i]+' alcança a bola. Escolha Passe ou Chute.':'NÃO CHEGA: a bola passa antes.');
        }
        render();
      };

      const howButton=$('howToPlayButton'),howModal=$('howToPlayModal'),howClose=$('howToPlayClose');
      const closeHowTo=()=>{howModal.hidden=true;howModal.setAttribute('aria-hidden','true');howButton.focus()};
      howButton.onclick=()=>{howModal.hidden=false;howModal.setAttribute('aria-hidden','false');howClose.focus()};
      howClose.onclick=closeHowTo;
      howModal.addEventListener('click',event=>{if(event.target===howModal||event.target.classList.contains('challenge-modal-backdrop'))closeHowTo()});
      const challengeTab=root.closest('#challenge-tab'),challengeIsOpen=()=>Boolean(challengeTab&&!challengeTab.hidden&&challengeTab.classList.contains('active'));
      const leaveWarning='Seu progresso no Desafio será perdido. Deseja sair mesmo assim?';
      window.addEventListener('beforeunload',event=>{
        if(challengeIsOpen()){event.preventDefault();event.returnValue='';}
      });
      document.addEventListener('click',event=>{
        const tab=event.target?.closest?.('.tab[data-tab]');
        if(!tab||tab.dataset.tab==='challenge'||!challengeIsOpen())return;
        if(!window.confirm(leaveWarning)){event.preventDefault();event.stopImmediatePropagation();return}
        window.setTimeout(()=>{if(!challengeIsOpen())load(true)},0);
      },true);
      document.addEventListener('keydown',event=>{
        if(!challengeIsOpen())return;
        const target=event.target;if(target&&(/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)||target.isContentEditable))return;
        if(event.key==='Escape'){
          event.preventDefault();event.stopPropagation();
          if(!howModal.hidden){closeHowTo();return}
          if(drag){drag=null;undoLastOrder();return}
          if(tool!=='mover'){tool='mover';press();render();say('Ação cancelada.')}
          return;
        }
        if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'){event.preventDefault();undoLastOrder();return}
        if(event.ctrlKey||event.metaKey||event.altKey)return;
        if(/^[123]$/.test(event.key)){
          const index=Number(event.key)-1;
          if(index<s.a.length){sel=index;tool='mover';reachStatus=null;press();render();say(RED_NAMES[index]+' selecionado.');event.preventDefault()}
          return;
        }
        const key=event.key.toLowerCase();
        if(key==='p'||key==='c'){event.preventDefault();chooseAction(key==='p'?'pass':'shot');return}
        if(event.key==='Enter'){event.preventDefault();$('go').click();return}
        if(key==='r'){event.preventDefault();$('rs').click()}
      });
      $('bp').onclick=()=>chooseAction('pass');
      $('bc').onclick=()=>chooseAction('shot');
      function btn(box,label,fn,k,v){
        const parent=$(box);if(!parent)return;const b=document.createElement('button');b.type='button';b.textContent=label;
        b.className='px-2.5 py-1 rounded-md bg-surface-container border border-outline-variant text-on-surface hover:border-primary font-label text-label-sm cursor-pointer transition';
        if(k)b.dataset[k]=v;b.onclick=fn;parent.append(b);
      }
      P.forEach((_,i)=>btn('tabs','Desafio '+(i+1),()=>{cur=i;extra=0;load()},'c',i));
      $('pp').onclick=()=>play(0,'Fim do replay.');
      $('tl').oninput=e=>{cancelAnimationFrame(anim);busy=0;frame=+e.target.value;render()};
      $('sp').onclick=()=>{speed=speed==1?2:speed==2?.5:1;$('sp').textContent='Velocidade '+speed+'×'};
      $('easy').onclick=()=>{hard=0;load()};
      $('hard').onclick=()=>{hard=1;load()};
      $('rs').onclick=()=>{if(s.n&&!s.end)die();load()};
      $('new').onclick=()=>{extra++;load()};
      $('clr').onclick=()=>{pushUndo();mv=[];kk=[];plans=[];sel=null;reachStatus=null;tool='mover';press();render()};
      load(true);
      if(new URLSearchParams(location.search).get('challengeE2E')==='1'){
        root.__challengeE2E={
          snapshot:()=>({
            scenario:cur,mode:hard?'hard':'easy',moves:s.n,lives:lives(),end:s.end,busy:Boolean(busy),
            ball:{x:s.b.x,y:s.b.y,vx:s.b.vx,vy:s.b.vy},players:s.a.map(q=>({x:q.x,y:q.y,vx:q.vx,vy:q.vy})),
            intent:sel!=null&&kk[sel]?kk[sel][3]||null:null,powerPercent:sel!=null&&kk[sel]?Math.round((kk[sel][2]||0)*100):null,aimDragDebug:lastAimDebug?{...lastAimDebug}:null,
            aimBaseAngle:sel!=null&&kk[sel]?kk[sel][4]??null:null,aimAngle:sel!=null&&kk[sel]?kk[sel][5]??null:null,
            selectedName:sel==null?null:RED_NAMES[sel],passUsed:hasPassOrder(),shotUsed:hasShotOrder(),
            orders:mv.map((point,i)=>point?{type:'move',player:RED_NAMES[i],target:[...point]}:null).concat(kk.map((action,i)=>action?{type:action[3],player:RED_NAMES[i],target:[action[0],action[1]],wait:action[6]||0,firstTouch:Boolean(action[7]),receiver:action[8]==null?null:RED_NAMES[action[8]],receiverReady:action[9]===true}:null)).filter(Boolean),
            possessor:s.possessor,stadium:stadiumAsset.stadiumName,
            tool,selectedPlayer:sel,reachStatus:reachStatus?{...reachStatus}:null,undoDepth:undoStack.length,live:Boolean(!busy&&!s.end&&frame>=hist.length-1),frame,historyLength:hist.length,hasOrders:hasOrders(),cachedContacts:predictionCache?.contacts?.map(Boolean)||null,dragActive:Boolean(drag),popupHidden:$('pop')?.hidden,popupDisplay:getComputedStyle($('pop')).display,
            actionBarRect:(()=>{const r=$('pop').getBoundingClientRect(),f=c.getBoundingClientRect();return{top:r.top,bottom:r.bottom,fieldTop:f.top,hidden:$('pop').hidden}})(),
            statusLabel:(()=>{const style=getComputedStyle($('statModo').previousElementSibling);return{display:style.display,width:style.width,height:style.height,background:style.backgroundColor,flex:style.flex}})(),
            guide:$('challengeGuide')?.textContent||''
          }),
          preview:()=>{
            const p=predictionCache||(hasOrders()?predict():null);
            return p?{
              ballEnd:p.ballEnd,redEnd:p.redEnd,playerEnd:p.playerEnd,contacts:p.contacts,ordered:p.ordered,end:p.end,
              lines:p.lines.map(entry=>({type:entry.type,kicked:entry.kicked,power:entry.power,angle:entry.angle,points:entry.points.map(point=>({...point}))})),
              ballSamples:p.ballPath.length,ballEndSpeed:p.ballEndSpeed,ballPath:p.ballPath.map(point=>({...point})).slice(0,1200)
            }:null
          },
          clientPoint:point=>{
            const rect=c.getBoundingClientRect();
            return{x:rect.left+(X(point.x)/c.width)*rect.width,y:rect.top+(Y(point.y)/c.height)*rect.height};
          },
          physicsConfig:()=>({
            stadium:stadiumAsset.stadiumName,ball:{...BALL},player:{...PHYS},
            field:{...FIELD.ball},playerLimits:{...FIELD.players},
            wallBCoef:{...WALL_BCOEF},goalPosts:GOAL_POSTS.map(post=>({...post})),
            defenders:plan(s).map(item=>item.role)
          }),
          prepareSequence:()=>{
            cancelAnimationFrame(anim);
            s=make(0,base*10,false);
            s.b={...s.b,x:0,y:0,vx:0,vy:0};
            s.a[0]={...s.a[0],x:-22,y:0,vx:0,vy:0,cd:0};
            s.a[1]={...s.a[1],x:90,y:0,vx:0,vy:0,cd:0};
            s.a[2]={...s.a[2],x:180,y:-90,vx:0,vy:0,cd:0};
            s.d[0]={...s.d[0],x:505,y:0,vx:0,vy:0,cd:0,gk:1};
            s.d[1]={...s.d[1],x:-500,y:200,vx:0,vy:0,cd:0};
            s.d[2]={...s.d[2],x:-500,y:-200,vx:0,vy:0,cd:0};
            s.possessor=0;s.ballOffset={x:PHYS.radius+BALL.radius+1,y:0};carryBall(s,s.a[0]);s.turning=null;s.ballShot=false;s.used=[];s.blueKicked=[false,false,false];s.end=null;
            mv=[];kk=[];plans=[];sel=0;tool='mover';reachStatus=null;predictionCache=null;undoStack=[];busy=0;
            hist[hist.length-1]=snap();frame=hist.length-1;render();
            return{ball:{x:s.b.x,y:s.b.y},players:s.a.map(q=>({x:q.x,y:q.y})),selectedPlayer:sel};
          },
          setSelectedPlayer:index=>{if(index<0||index>2)return false;sel=index;tool='mover';press();render();return true},
          prepareApproach:angle=>{
            const q=s.a[0],b=s.b,distance=PHYS.radius+BALL.radius+.15;
            q.x=b.x-Math.cos(angle)*distance;q.y=b.y-Math.sin(angle)*distance;q.vx=0;q.vy=0;
            mv=[];kk=[];plans=[];sel=null;tool='mover';reachStatus=null;predictionCache=null;
            hist[hist.length-1]=snap();frame=hist.length-1;render();
            return{angle,start:{x:q.x,y:q.y},ball:{x:b.x,y:b.y},target:{x:b.x+Math.cos(angle)*60,y:b.y+Math.sin(angle)*60}};
          },
          physicsChecks:()=>{
            const clone=()=>({
              ...s,a:s.a.map(q=>({...q,x:-1000,y:-900,vx:0,vy:0,cd:100})),
              d:s.d.map((q,i)=>({...q,x:1000+i*100,y:900,vx:0,vy:0,cd:100})),
              b:{x:0,y:0,vx:0,vy:0,r:BALL.radius,invMass:BALL.invMass,bCoef:BALL.bCoef,damping:BALL.damping,cd:0},
              ballOffset:{x:0,y:0},possessor:null,used:[],blueKicked:[false,false,false],end:null
            });
            const runBall=(spec,frames=2)=>{
              const test=clone();test.b={...test.b,...spec};const defenders=[{mode:0,off:0,lag:0},{mode:0,off:0,lag:0},{mode:0,off:0,lag:0}],path=[];
              for(let i=0;i<frames&&!test.end;i++)tick(test,[],[],defenders,i,path);
              return{x:test.b.x,y:test.b.y,vx:test.b.vx,vy:test.b.vy,end:test.end,winner:test.winner};
            };
            const wall=runBall({x:0,y:H-BALL.radius-2,vx:0,vy:8},1);
            const bottomWall=runBall({x:0,y:-H+BALL.radius+2,vx:0,vy:-8},1);
            const leftWall=runBall({x:-W+BALL.radius+2,y:120,vx:-8,vy:0},1);
            const rightWall=runBall({x:W-BALL.radius-2,y:120,vx:8,vy:0},1);
            const post=runBall({x:W-10,y:G,vx:5,vy:0},1);
            const postLower=runBall({x:W-10,y:-G,vx:5,vy:0},1);
            const goalTop=runBall({x:GOAL_LINE-10,y:60,vx:6,vy:0},3);
            const goalBottom=runBall({x:GOAL_LINE-10,y:-60,vx:6,vy:0},3);
            const leftGoalTop=runBall({x:-GOAL_LINE+10,y:60,vx:-6,vy:0},3);
            const leftGoalBottom=runBall({x:-GOAL_LINE+10,y:-60,vx:-6,vy:0},3);
            const nearPostTop=runBall({x:W-10,y:G-10,vx:6,vy:0},3);
            const nearPostBottom=runBall({x:W-10,y:-G+10,vx:6,vy:0},3);
            const momentumBall={x:0,y:0,vx:2,vy:1,r:BALL.radius,invMass:BALL.invMass,bCoef:BALL.bCoef,damping:BALL.damping};
            const momentumKicker={x:0,y:0,vx:3,vy:-1,cd:0};
            const momentumKick=kick(momentumKicker,momentumBall,0);
            const keeperSim=copyState(s);
            keeperSim.a=keeperSim.a.map((q,i)=>({...q,x:-500+i*20,y:-190,vx:0,vy:0,cd:100}));
            keeperSim.d=keeperSim.d.map((q,i)=>({...q,x:i===0?GOAL_LINE-45:1000+i*60,y:i===0?0:900,vx:0,vy:0,cd:100,gk:i===0?1:0}));
            keeperSim.b={...keeperSim.b,x:300,y:50,vx:5,vy:0};
            keeperSim.possessor=null;keeperSim.turning=null;keeperSim.ballShot=true;keeperSim.end=null;
            const keeperHistory=[],keeperDefenders=plan(keeperSim);
            for(let frame=0;frame<12;frame++)tick(keeperSim,[],[],keeperDefenders,frame,keeperHistory);
            const keeperAfter12={x:keeperSim.d[0].x,y:keeperSim.d[0].y,reactionFrames:keeperSim.d[0].shotReaction||0};
            tick(keeperSim,[],[],keeperDefenders,12,keeperHistory);
            const keeperAfter13={x:keeperSim.d[0].x,y:keeperSim.d[0].y,reactionFrames:keeperSim.d[0].shotReaction||0};
            return{wall,bottomWall,leftWall,rightWall,post,postLower,goalTop,goalBottom,leftGoalTop,leftGoalBottom,nearPostTop,nearPostBottom,
              momentumKick:{vx:momentumBall.vx,vy:momentumBall.vy,...momentumKick},
              keeperReaction:{after12:keeperAfter12,after13:keeperAfter13,seconds:12/60},
              defenders:plan(s).map(item=>item.role)};
          }
        };
      }
    
}

const challengeTabButton=document.getElementById('challengeTabButton');
if(challengeTabButton)challengeTabButton.addEventListener('click',()=>{
  if(root.dataset.challengeReady==='true'||root.dataset.challengeReady==='loading')return;
  // All Challenge styling is local CSS; no network stylesheet is required.
  initChallengeApp().catch(error=>{
    console.error('[Challenge] failed to initialize:',error);
    root.dataset.challengeReady='error';
    const status=root.querySelector('#msg');
    if(status)status.textContent='Erro ao carregar a física do estádio: '+(error?.message||'tente recarregar a aba.');
  });
});
