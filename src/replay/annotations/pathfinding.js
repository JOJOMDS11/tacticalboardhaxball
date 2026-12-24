const distance = (a, b) => Math.hypot(Number(a.x) - Number(b.x), Number(a.y) - Number(b.y));

function pointToSegmentDistance(point, a, b) {
  const dx=b.x-a.x,dy=b.y-a.y,lengthSquared=dx*dx+dy*dy;
  if(lengthSquared<1e-9)return distance(point,a);
  const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/lengthSquared));
  return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
}

function orientation(a,b,c) {
  return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
}
function onSegment(a,b,p) {
  return p.x>=Math.min(a.x,b.x)-1e-7&&p.x<=Math.max(a.x,b.x)+1e-7
    &&p.y>=Math.min(a.y,b.y)-1e-7&&p.y<=Math.max(a.y,b.y)+1e-7;
}
function segmentsIntersect(a,b,c,d) {
  const abC=orientation(a,b,c),abD=orientation(a,b,d),cdA=orientation(c,d,a),cdB=orientation(c,d,b);
  if(((abC>0&&abD<0)||(abC<0&&abD>0))&&((cdA>0&&cdB<0)||(cdA<0&&cdB>0)))return true;
  return (Math.abs(abC)<1e-7&&onSegment(a,b,c))||(Math.abs(abD)<1e-7&&onSegment(a,b,d))
    ||(Math.abs(cdA)<1e-7&&onSegment(c,d,a))||(Math.abs(cdB)<1e-7&&onSegment(c,d,b));
}
function segmentToSegmentDistance(a,b,c,d) {
  if(segmentsIntersect(a,b,c,d))return 0;
  return Math.min(pointToSegmentDistance(a,c,d),pointToSegmentDistance(b,c,d),
    pointToSegmentDistance(c,a,b),pointToSegmentDistance(d,a,b));
}

function makeMinHeap() {
  const values=[];
  return {
    get size(){return values.length;},
    push(value){
      let index=values.length;values.push(value);
      while(index>0){const parent=(index-1)>>1;if(values[parent].score<=value.score)break;values[index]=values[parent];index=parent;}
      values[index]=value;
    },
    pop(){
      if(!values.length)return null;
      const first=values[0],last=values.pop();
      if(values.length){let index=0;while(true){let child=index*2+1;if(child>=values.length)break;
        if(child+1<values.length&&values[child+1].score<values[child].score)child++;
        if(values[child].score>=last.score)break;values[index]=values[child];index=child;}
        values[index]=last;}
      return first;
    }
  };
}

function lineBlocked(a,b,obstacles,walls,bounds,endpointAllowance=0) {
  const length=distance(a,b);
  if(bounds&&(a.x<bounds.minX-1e-6||a.x>bounds.maxX+1e-6||a.y<bounds.minY-1e-6||a.y>bounds.maxY+1e-6
    ||b.x<bounds.minX-1e-6||b.x>bounds.maxX+1e-6||b.y<bounds.minY-1e-6||b.y>bounds.maxY+1e-6))return true;
  for(const obstacle of obstacles){
    if(pointToSegmentDistance(obstacle,a,b)<Number(obstacle.radius||0))return true;
  }
  for(const wall of walls){
    // Let a player start or finish next to a wall; the rest of the route must clear it.
    if(endpointAllowance>0&&(pointToSegmentDistance(a,wall.a,wall.b)<=endpointAllowance
      ||pointToSegmentDistance(b,wall.a,wall.b)<=endpointAllowance))continue;
    if(segmentToSegmentDistance(a,b,wall.a,wall.b)<Number(wall.clearance||0))return true;
  }
  return false;
}

function nearestOpenCell(startIndex,columns,rows,pointAt,isBlocked,maxRadius=10) {
  const startX=startIndex%columns,startY=Math.floor(startIndex/columns);
  if(!isBlocked(startIndex))return startIndex;
  for(let radius=1;radius<=maxRadius;radius++){
    let best=-1,bestDistance=Infinity;
    for(let y=Math.max(0,startY-radius);y<=Math.min(rows-1,startY+radius);y++){
      for(let x=Math.max(0,startX-radius);x<=Math.min(columns-1,startX+radius);x++){
        if(Math.max(Math.abs(x-startX),Math.abs(y-startY))!==radius)continue;
        const index=y*columns+x;if(isBlocked(index))continue;
        const candidate=distance(pointAt(index),pointAt(startIndex));
        if(candidate<bestDistance){best=index;bestDistance=candidate;}
      }
    }
    if(best>=0)return best;
  }
  return -1;
}

function routeSegment(start,end,obstacles,walls,bounds,gridStep,clearance) {
  const endpointAllowance=clearance*1.25;
  const activeWalls=walls.filter(wall=>
    pointToSegmentDistance(start,wall.a,wall.b)>endpointAllowance
    &&pointToSegmentDistance(end,wall.a,wall.b)>endpointAllowance
  );
  if(!lineBlocked(start,end,obstacles,activeWalls,bounds,0))return null;

  const minX=bounds.minX,maxX=bounds.maxX,minY=bounds.minY,maxY=bounds.maxY;
  const columns=Math.max(2,Math.floor((maxX-minX)/gridStep)+1);
  const rows=Math.max(2,Math.floor((maxY-minY)/gridStep)+1);
  const pointAt=index=>({x:minX+(index%columns)*gridStep,y:minY+Math.floor(index/columns)*gridStep});
  const clampCell=(x,y)=>Math.max(0,Math.min(rows-1,y))*columns+Math.max(0,Math.min(columns-1,x));
  const indexAt=point=>clampCell(Math.round((point.x-minX)/gridStep),Math.round((point.y-minY)/gridStep));
  const blockedCache=new Int8Array(columns*rows);
  const isBlocked=index=>{
    if(blockedCache[index])return blockedCache[index]===1;
    const point=pointAt(index);
    const blocked=point.x<minX||point.x>maxX||point.y<minY||point.y>maxY
      ||obstacles.some(item=>distance(point,item)<Number(item.radius||0))
      ||activeWalls.some(wall=>pointToSegmentDistance(point,wall.a,wall.b)<Number(wall.clearance||0));
    blockedCache[index]=blocked?1:2;return blocked;
  };
  let startIndex=nearestOpenCell(indexAt(start),columns,rows,pointAt,isBlocked);
  let goalIndex=nearestOpenCell(indexAt(end),columns,rows,pointAt,isBlocked);
  if(startIndex<0||goalIndex<0)return null;
  if(startIndex===goalIndex)return null;

  const total=columns*rows,gScore=new Float64Array(total);gScore.fill(Infinity);
  const parent=new Int32Array(total);parent.fill(-1);
  const closed=new Uint8Array(total),open=makeMinHeap();
  const goalPoint=pointAt(goalIndex),heuristic=index=>distance(pointAt(index),goalPoint);
  gScore[startIndex]=0;open.push({index:startIndex,score:heuristic(startIndex)});
  const neighbors=[[-1,0,1],[1,0,1],[0,-1,1],[0,1,1],[-1,-1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[1,1,Math.SQRT2]];
  let found=false,visited=0;
  while(open.size&&visited<12000){
    const current=open.pop();if(!current||closed[current.index])continue;
    if(current.index===goalIndex){found=true;break;}
    closed[current.index]=1;visited++;
    const x=current.index%columns,y=Math.floor(current.index/columns),from=pointAt(current.index);
    for(const [dx,dy,cost] of neighbors){
      const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=columns||ny>=rows)continue;
      const next=ny*columns+nx;if(closed[next]||(next!==goalIndex&&isBlocked(next)))continue;
      const to=pointAt(next);
      if(lineBlocked(from,to,obstacles,activeWalls,bounds,0))continue;
      const tentative=gScore[current.index]+gridStep*cost;
      if(tentative>=gScore[next])continue;
      parent[next]=current.index;gScore[next]=tentative;
      open.push({index:next,score:tentative+heuristic(next)});
    }
  }
  if(!found)return null;
  const raw=[];for(let index=goalIndex;index!==-1;index=parent[index]){raw.push(pointAt(index));if(index===startIndex)break;}
  raw.reverse();
  if(raw.length<2)return null;

  // String-pull the grid route into a small number of readable, editable bends.
  const smooth=[start];let cursor=0;
  while(cursor<raw.length-1){
    let next=raw.length-1;
    while(next>cursor+1&&lineBlocked(smooth[smooth.length-1],raw[next],obstacles,activeWalls,bounds,endpointAllowance))next--;
    smooth.push(raw[next]);cursor=next;
  }
  if(lineBlocked(smooth[smooth.length-1],end,obstacles,activeWalls,bounds,endpointAllowance))return null;
  if(distance(smooth[smooth.length-1],end)>1)smooth.push(end);
  return smooth.length>2?smooth:null;
}

/**
 * Build a collision-aware path through the same world coordinates used by Replay.
 * Obstacles are circles (already expanded by the moving player's radius); walls are
 * stadium segments. Returns null when the original path is already clear or no safe
 * detour can be found, so manual paths are never silently discarded.
 */
export function buildReplayAutoDetourPath(points,options={}) {
  if(!Array.isArray(points)||points.length<2)return null;
  const path=points.filter(point=>Number.isFinite(Number(point?.x))&&Number.isFinite(Number(point?.y)))
    .map(point=>({x:Number(point.x),y:Number(point.y)}));
  if(path.length<2)return null;
  const halfX=Math.abs(Number(options.halfX)||420),halfY=Math.abs(Number(options.halfY)||200);
  const clearance=Math.max(4,Number(options.clearance)||18);
  const padding=Math.max(4,Number(options.padding)||8);
  const bounds={minX:-halfX+padding,maxX:halfX-padding,minY:-halfY+padding,maxY:halfY-padding};
  if(path.some(point=>point.x<bounds.minX||point.x>bounds.maxX||point.y<bounds.minY||point.y>bounds.maxY))return null;
  const allObstacles=(Array.isArray(options.obstacles)?options.obstacles:[]).filter(item=>
    Number.isFinite(Number(item?.x))&&Number.isFinite(Number(item?.y))&&Number(item?.radius)>0
  ).map(item=>({x:Number(item.x),y:Number(item.y),radius:Number(item.radius)}));
  const allWalls=(Array.isArray(options.walls)?options.walls:[]).filter(item=>
    Number.isFinite(Number(item?.a?.x))&&Number.isFinite(Number(item?.a?.y))
    &&Number.isFinite(Number(item?.b?.x))&&Number.isFinite(Number(item?.b?.y))
  ).map(item=>({a:{x:Number(item.a.x),y:Number(item.a.y)},b:{x:Number(item.b.x),y:Number(item.b.y)},clearance:Math.max(1,Number(item.clearance)||clearance)}));
  if(!allObstacles.length&&!allWalls.length)return null;
  const gridStep=Math.max(10,Math.min(24,Number(options.gridStep)||18));
  const result=[path[0]];let changed=false;
  for(let index=1;index<path.length;index++){
    const start=result[result.length-1],end=path[index];
    const segmentObstacles=allObstacles.filter(item=>
      distance(item,start)>item.radius*0.8&&distance(item,end)>item.radius*0.8
    );
    const detour=routeSegment(start,end,segmentObstacles,allWalls,bounds,gridStep,clearance);
    if(detour){result.push(...detour.slice(1));changed=true;}
    else result.push(end);
  }
  return changed?result:null;
}
