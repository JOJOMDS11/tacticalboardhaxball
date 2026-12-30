import {
  buildReplayPassLanes, cloneReplayAnnotations, findReplayBallCarrier, getFrameReplayAnnotations,
  getLatestReplayMove, getVisibleReplayAnnotations, normalizeReplayAnnotation, traceReplayShot
} from './model.js';
import { worldToCanvasPoint } from '../render/geometry.js';
import { buildReplayAutoDetourPath } from './pathfinding.js';

export class ReplayAnnotationController {
  constructor(replay) {
    this.r = replay;
    this.draft = null;
    this.selectedId = null;
    this.lastPointerWorld = null;
    this.passLaneSnapshot = null;
    this.plannedPlay = null;
    this.selectionFilters = new Set();
    if (!Number.isInteger(this.r.replayActiveStage)) this.r.replayActiveStage = 1;
    if (!Number.isFinite(Number(this.r.replayStageDurationMs))) this.r.replayStageDurationMs = 2000;
  }
  bind() {
    const r=this.r,canvas=r.annotationCanvas;
    document.getElementById('replayDrawToggle')?.addEventListener('click',()=>this.setEnabled(!r.annotationEnabled));
    document.querySelectorAll('[data-replay-tool]').forEach(button=>button.addEventListener('click',()=>{
      const mode=button.dataset.replayTool;
      if(button.id==='replayShotDrawToggle'&&r.annotationMode==='shot')this.setTool('free');
      else if(['ball','pass','kick'].includes(mode)&&r.annotationMode===mode)this.setTool('select');
      else this.setTool(mode);
    }));
    document.querySelectorAll('[data-replay-filter]').forEach(button=>button.addEventListener('click',()=>{
      const filter=String(button.dataset.replayFilter||'').toLowerCase();
      if(!['ball','red','blue'].includes(filter))return;
      if(this.selectionFilters.has(filter))this.selectionFilters.delete(filter);
      else this.selectionFilters.add(filter);
      this.syncSelectionFilters();
    }));
    this.syncSelectionFilters();
    document.getElementById('replayEraseBtn')?.addEventListener('click',()=>this.setTool('eraser'));
    document.getElementById('replayEraserSize')?.addEventListener('input',event=>{r.annotationEraserSize=Math.max(8,Number(event.target.value)||22);const out=document.getElementById('replayEraserSizeValue');if(out)out.textContent=r.annotationEraserSize+' px';});
    document.getElementById('replayUndoDrawBtn')?.addEventListener('click',()=>this.undo());
    document.getElementById('replayClearDrawBtn')?.addEventListener('click',()=>this.clear(true));
    document.getElementById('replayDeleteAnnotationBtn')?.addEventListener('click',()=>this.deleteSelected());
    document.getElementById('replayAnnotationSelectTool')?.addEventListener('click',()=>this.setTool('select'));
    document.querySelectorAll('[data-focus-shape]').forEach(button=>button.addEventListener('click',()=>{
      r.annotationFocusShape=button.dataset.focusShape||'circle';
      document.querySelectorAll('[data-focus-shape]').forEach(item=>item.classList.toggle('active',item===button));
      this.setTool('focus');
    }));
    document.getElementById('replayFocusShadeToggle')?.addEventListener('change',event=>{r.focusShadeEnabled=Boolean(event.target.checked);this.render();});
    document.getElementById('replayPassLinesToggle')?.addEventListener('click',()=>{r.replayPassLines=!r.replayPassLines;r.syncReplayAnalysisButtons?.();this.render();r.publishSharedReplayState?.();});
    document.getElementById('replayAutoDetourToggle')?.addEventListener('click',()=>{
      r.replayAutoDetours=!r.replayAutoDetours;this.syncAutoDetourUi();
      r.setStatus(r.replayAutoDetours?'Desvio automático ativado: linhas e setas vão contornar jogadores e paredes.':'Desvio automático desativado: novas trajetórias ficarão retas.');
    });
    this.syncAutoDetourUi();
    document.getElementById('replayPauseOnBoardClickToggle')?.addEventListener('change',event=>{r.pauseOnBoardClick=Boolean(event.target.checked);});
    document.getElementById('replayPlayPlanBtn')?.addEventListener('click',()=>this.playPlannedPlay());
    document.getElementById('replayStopPlanBtn')?.addEventListener('click',()=>this.stopPlannedPlay());
    document.getElementById('replayStageAddBtn')?.addEventListener('click',()=>{
      const maxStage=Math.max(1,...this.allObjects().map(item=>Number(item.stepIndex)||1),Number(r.replayActiveStage)||1);
      if(maxStage>=30){r.setStatus('Limite de 30 etapas atingido.',true);return;}
      this.stopPlannedPlay({restore:true,silent:true});
      r.replayActiveStage=maxStage+1;
      this.syncStageUi();this.renderList();r.applyFrame(r.frameCursor);
      r.setStatus('Etapa '+r.replayActiveStage+' criada. Desenhe ou mova os participantes desta etapa.');
    });
    document.getElementById('replayStageSelect')?.addEventListener('change',event=>{
      this.stopPlannedPlay({restore:true,silent:true});
      r.replayActiveStage=Math.max(1,Math.min(30,Number(event.target.value)||1));
      this.syncStageUi();this.renderList();r.applyFrame(r.frameCursor);
    });
    document.getElementById('replayStageDuration')?.addEventListener('change',event=>{
      r.replayStageDurationMs=Math.max(500,Math.min(10000,Number(event.target.value)||2000));
      const active=Math.max(1,Number(r.replayActiveStage)||1);
      this.allObjects().filter(item=>Number(item.stepIndex||1)===active&&String(item.ownerUid||'local')===String(r.roomSession?.uid||'local'))
        .forEach(item=>{item.stageDurationMs=r.replayStageDurationMs;});
      this.renderList();this.publish();
      r.setStatus('Etapa '+active+' atualizada: '+(r.replayStageDurationMs/1000).toFixed(1)+' s. A duração vale para todas as ações desta etapa.');
    });
    document.getElementById('replayStageEditBtn')?.addEventListener('click',()=>{
      const active=Math.max(1,Number(r.replayActiveStage)||1);
      this.setTool('select');
      document.getElementById('replayAnnotationObjectList')?.scrollIntoView({behavior:'smooth',block:'nearest'});
      this.syncStageUi();this.renderList();
      r.setStatus('Editando Etapa '+active+'. Selecione uma ação da lista ou arraste-a no campo para ajustar.');
    });
    this.syncStageUi();
    if(canvas){
      canvas.style.pointerEvents='none';
      const surface=r.replayBoard||canvas;
      surface.addEventListener('contextmenu',event=>{event.preventDefault();event.stopPropagation();},true);
      surface.addEventListener('pointerdown',event=>{
        // UI buttons inside the field (especially "Voltar para o Replay") must
        // receive normal clicks instead of being swallowed as drawing gestures.
        if(event.target?.closest?.('button,input,select,textarea,a,label,[role="button"],[data-replay-ui-control]'))return;
        if(event.button===2)event.preventDefault();
        this.lastPointerWorld=this.world(event);this.start(event);
      },true);
      surface.addEventListener('pointermove',event=>{this.lastPointerWorld=this.world(event);this.move(event);},true);
      surface.addEventListener('pointerup',event=>this.end(event),true);
      surface.addEventListener('pointercancel',event=>this.end(event),true);
    }
  }
  setEnabled(value) {
    const r=this.r;r.annotationEnabled=Boolean(value);
    const button=document.getElementById('replayDrawToggle');
    if(button){button.textContent=r.annotationEnabled?(r.replayText?.('disableDraw')||'✎ Desativar desenho'):(r.replayText?.('enableDraw')||'✎ Ativar desenho');button.classList.toggle('active',r.annotationEnabled);}
    if(r.annotationCanvas){
      r.annotationCanvas.style.pointerEvents='none';
      if(r.replayBoard)r.replayBoard.style.cursor=r.annotationEnabled?(r.annotationMode==='shadow'||r.annotationMode==='grab'||r.annotationMode==='ball'||r.annotationMode==='ghost'?'grab':'crosshair'):'default';
    }
    r.replayBoard?.classList.toggle('replay-shadow-mode',r.annotationEnabled&&r.annotationMode==='shadow');
    r.replayBoard?.classList.toggle('replay-grab-mode',r.annotationEnabled&&r.annotationMode==='grab');
    r.replayBoard?.classList.toggle('replay-focus-mode',r.annotationEnabled&&r.annotationMode==='focus');
    r.replayBoard?.classList.toggle('replay-ghost-mode',r.annotationEnabled&&r.annotationMode==='ghost');
    r.replayBoard?.classList.toggle('replay-ball-mode',r.annotationEnabled&&r.annotationMode==='ball');
    if(!r.annotationEnabled&&r.annotationDrawing)this.end(null);
  }
  syncSelectionFilters() {
    document.querySelectorAll('[data-replay-filter]').forEach(button=>{
      const active=this.selectionFilters.has(String(button.dataset.replayFilter||'').toLowerCase());
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
  }
  setTool(mode) {
    const r=this.r;
    // patch2101: sem permissao nao ativa ferramenta nenhuma
    if(r.roomSession&&typeof r.canDrawReplay==='function'&&!r.canDrawReplay())return;
    r.annotationMode=mode||'free';
    document.querySelectorAll('[data-replay-tool]').forEach(button=>{
      const active=button.dataset.replayTool===r.annotationMode;
      button.classList.toggle('active',active);
      if(button.id==='replayShotDrawToggle')button.setAttribute('aria-pressed',String(active));
    });
    r.syncReplayAnalysisButtons?.();
    document.getElementById('replayEraseBtn')?.classList.toggle('active',r.annotationMode==='eraser');
    this.setEnabled(true);
  }
  frameMeta() {
    const r=this.r,frame=r.frames[r.frameCursor]||{};
    return{frameIndex:r.frameCursor,matchIndex:Number(frame.matchIndex)||0,tick:Number(frame.tick)||0};
  }
  make(type,values={}) {
    const r=this.r,meta=this.frameMeta();
    return normalizeReplayAnnotation({
      id:globalThis.crypto?.randomUUID?.()||('ann-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9)),
      type,frameIndex:meta.frameIndex,matchIndex:meta.matchIndex,tick:meta.tick,
      author:r.roomSession?.name||'Local',ownerUid:r.roomSession?.uid||'local',
      color:r.annotationColor,width:r.annotationSize,visible:true,locked:false,createdAt:Date.now(),
      stepIndex:Math.max(1,Math.min(30,Number(r.replayActiveStage)||1)),
      stageDurationMs:Math.max(500,Math.min(10000,Number(r.replayStageDurationMs)||2000)),
      ...(r.replayLoop?.enabled&&r.replayLoop.matchIndex===meta.matchIndex&&meta.frameIndex>=r.replayLoop.startFrame&&meta.frameIndex<=r.replayLoop.endFrame?{loopStartFrame:r.replayLoop.startFrame,loopEndFrame:r.replayLoop.endFrame}:{}),...values
    });
  }
  localObjects(){return this.r.annotationObjects||[];}
  allObjects(){
    const remote=Object.values(this.r.remoteAnnotationsByUid||{}).flatMap(value=>Array.isArray(value)?value:[]);
    return [...this.localObjects(),...remote].map(normalizeReplayAnnotation).filter(Boolean);
  }
  currentObjects(){
    const meta=this.frameMeta();
    return this.allObjects().filter(item=>Number(item.matchIndex)===meta.matchIndex&&(Number(item.frameIndex)===meta.frameIndex||(Number.isInteger(Number(item.loopStartFrame))&&meta.frameIndex>=Number(item.loopStartFrame)&&meta.frameIndex<=Number(item.loopEndFrame))));
  }
  annotationKey(object){return String(object?.ownerUid||'')+'\u001f'+String(object?.id||'');}
  capturePlaybackAnnotations(){
    const r=this.r,keys=new Set(r.playbackAnnotationKeys||[]);
    this.currentObjects().forEach(object=>keys.add(this.annotationKey(object)));
    r.playbackAnnotationKeys=Array.from(keys);
  }
  visibleObjects(){
    const meta=this.frameMeta();
    return getVisibleReplayAnnotations(this.allObjects(),meta.frameIndex,meta.matchIndex,this.r.playbackAnnotationKeys);
  }
  point(event) {
    const rect=this.r.replayBoard.getBoundingClientRect();
    return{x:event.clientX-rect.left,y:event.clientY-rect.top};
  }
  world(event) {
    const p=this.point(event),t=this.r.viewTransform;
    return t?{x:(p.x-t.originX)/t.scale,y:(p.y-t.originY)/t.scale}:{x:0,y:0};
  }
  screen(point) {
    return this.r.viewTransform?worldToCanvasPoint(Number(point?.x)||0,Number(point?.y)||0,this.r.viewTransform):{x:0,y:0};
  }
  targetWorld(target,original=false) {
    const r=this.r,frame=r.frames[r.frameCursor]||{};
    if(original){
      if(target?.isBall&&Array.isArray(frame.ball))return{x:Number(frame.ball[0])||0,y:Number(frame.ball[1])||0};
      const row=(frame.players||[]).find(item=>String(item[0])===String(target?.replayId));
      if(row)return{x:Number(row[1])||0,y:Number(row[2])||0};
    }
    if(target?.worldPosition)return{x:Number(target.worldPosition.x)||0,y:Number(target.worldPosition.y)||0};
    return r.viewTransform?{
      x:(Number(target?.x)*r.viewTransform.width-r.viewTransform.originX)/r.viewTransform.scale,
      y:(Number(target?.y)*r.viewTransform.height-r.viewTransform.originY)/r.viewTransform.scale
    }:{x:0,y:0};
  }
  syncAutoDetourUi() {
    const button=document.getElementById('replayAutoDetourToggle'),enabled=Boolean(this.r.replayAutoDetours);
    if(!button)return;
    button.classList.toggle('active',enabled);button.setAttribute('aria-pressed',String(enabled));
    button.textContent=enabled?'↪ Auto desvio: ON':'↪ Auto desvio: OFF';
  }
  buildAutoRoute(draft) {
    const attachedId=draft?.attachedPlayerId??(draft?.type==='move'?draft.playerId:null);
    const r=this.r;if(!r.replayAutoDetours||attachedId==null)return null;
    const targets=[...(r.replayPlayers||[]),...(r.ballPlayer?[r.ballPlayer]:[])];
    const owner=targets.find(player=>String(player.replayId)===String(attachedId));
    if(!owner)return null;
    const radius=Math.max(8,Number(owner.radiusUnits)||(owner.isBall?10:15));
    const obstacles=targets.filter(player=>player&&player!==owner&&!player.el?.hidden).map(player=>{
      const point=this.targetWorld(player);
      return{x:point.x,y:point.y,radius:radius+(Number(player.radiusUnits)||(player.isBall?10:15))+7};
    });
    const frame=r.frames[r.frameCursor]||{},stadium=r.getMatchStadium?.(Number(frame.matchIndex)||0)||r.stadium;
    const vertexes=Array.isArray(stadium?.vertexes)?stadium.vertexes:[];
    const walls=(Array.isArray(stadium?.segments)?stadium.segments:[]).filter(segment=>
      Array.isArray(segment?.cGroup)&&segment.cGroup.includes('wall')
    ).map(segment=>{
      const a=vertexes[Number(segment.v0)],b=vertexes[Number(segment.v1)];
      if(!a||!b)return null;
      return{a:{x:Number(a.x),y:Number(a.y)},b:{x:Number(b.x),y:Number(b.y)},clearance:radius+5};
    }).filter(wall=>[wall.a.x,wall.a.y,wall.b.x,wall.b.y].every(Number.isFinite));
    const points=draft.type==='move'?[draft.origin,draft.dest]:(draft.type==='stroke'?(draft.points||[]):[draft.p1,draft.p2]);
    return buildReplayAutoDetourPath(points,{
      halfX:Number(r.scale?.halfX)||420,halfY:Number(r.scale?.halfY)||200,
      obstacles,walls,clearance:radius+5,gridStep:18,padding:radius+5
    });
  }
  findAnnotationHandle(world,pad=14) {
    if(!world)return null;
    const pointer=this.screen(world);
    const objects=this.visibleObjects().slice().sort((a,b)=>
      Number(b.id===this.selectedId)-Number(a.id===this.selectedId));
    for(const object of objects){
      if(object.locked)continue;
      let handles=[];
      if(object.type==='move'||object.type==='shadow'){
        handles=[{key:'origin',point:object.origin},{key:'dest',point:object.dest}];
      }else if(Array.isArray(object.routePoints)&&object.routePoints.length>1){
        handles=[{key:'routePoints',index:0,point:object.routePoints[0]},{key:'routePoints',index:object.routePoints.length-1,point:object.routePoints[object.routePoints.length-1]}];
      }else if(Array.isArray(object.points)&&object.points.length){
        handles=[{key:'points',index:0,point:object.points[0]}];
        if(object.points.length>1)handles.push({key:'points',index:object.points.length-1,point:object.points[object.points.length-1]});
      }else{
        handles=[{key:'p1',point:object.p1},{key:'p2',point:object.p2}];
      }
      for(const handle of handles){
        if(!handle.point)continue;
        const screen=this.screen(handle.point),distance=Math.hypot(pointer.x-screen.x,pointer.y-screen.y);
        if(distance<=pad)return{object,...handle};
      }
    }
    return null;
  }
  drawAnnotationHandles(ctx,object) {
    if(!object||this.r.annotationMode!=='select'||this.selectedId!==object.id)return;
    let handles=[];
    if(object.type==='move'||object.type==='shadow')handles=[object.origin,object.dest];
    else if(Array.isArray(object.routePoints)&&object.routePoints.length>1)handles=[object.routePoints[0],object.routePoints[object.routePoints.length-1]];
    else if(Array.isArray(object.points)&&object.points.length)handles=[object.points[0],object.points[object.points.length-1]];
    else handles=[object.p1,object.p2];
    ctx.save();ctx.lineWidth=2;ctx.fillStyle='#102432';ctx.strokeStyle='#65dcff';
    handles.filter(Boolean).forEach(value=>{
      const point=this.screen(value);ctx.beginPath();ctx.arc(point.x,point.y,6,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.arc(point.x,point.y,1.6,0,Math.PI*2);ctx.fillStyle='#e1fbff';ctx.fill();
    });
    ctx.restore();
  }
  findRoutePoint(world,pad=16) {
    if(!world)return null;
    const pointer=this.screen(world);let closest=null,minimum=pad;
    for(const object of this.visibleObjects()){
      if(object.locked||!Array.isArray(object.routePoints)||object.routePoints.length<3)continue;
      const points=this.pathPoints(object);
      for(let index=1;index<points.length-1;index++){
        const screen=this.screen(points[index]),distance=Math.hypot(pointer.x-screen.x,pointer.y-screen.y);
        if(distance<=minimum){closest={object,index};minimum=distance;}
      }
    }
    return closest;
  }
  targetAt(point,kind='any') {
    const r=this.r;if(r.replayGifMode)return null;
    const width=r.replayBoard?.clientWidth||0,height=r.replayBoard?.clientHeight||0;
    let nearest=null,distance=Infinity;
    [...(r.replayPlayers||[]),...(r.ballPlayer?[r.ballPlayer]:[])].forEach(player=>{
      if(!player?.el||player.el.hidden)return;
      if(kind==='ball'&&!player.isBall)return;
      if(kind==='players'&&player.isBall)return;
      if(this.selectionFilters.size){
        const filter=player.isBall?'ball':String(player.team||'').toLowerCase();
        if(!this.selectionFilters.has(filter))return;
      }
      const d=Math.hypot(Number(player.x)*width-point.x,Number(player.y)*height-point.y);
      if(d<distance){distance=d;nearest=player;}
    });
    const radius=nearest?.isBall?Math.max(14,(Number(nearest.size)||10)*.9):Math.max(22,(Number(nearest?.size)||28)*.9);
    return nearest&&distance<=radius?nearest:null;
  }
  moveTarget(world) {
    const r=this.r,target=r.annotationShadowTarget;if(!target||!r.viewTransform)return null;
    const p={x:Math.max(-r.scale.halfX*1.35,Math.min(r.scale.halfX*1.35,Number(world.x)||0)),
      y:Math.max(-r.scale.halfY*1.35,Math.min(r.scale.halfY*1.35,Number(world.y)||0))};
    const normalized=r.toBoardPosition(p.x,p.y);
    target.x=normalized.x;target.y=normalized.y;target.worldPosition=p;
    target.el?.classList.add('replay-proposed-active');r.placeReplayPlayers();return p;
  }
  snapshotUndo() {
    const r=this.r;r.annotationUndoStack.push(cloneReplayAnnotations(r.annotationObjects));
    if(r.annotationUndoStack.length>60)r.annotationUndoStack.shift();r.annotationRedoStack=[];
  }
  undo() {
    const r=this.r;if(!r.annotationUndoStack.length)return;
    r.annotationRedoStack.push(cloneReplayAnnotations(r.annotationObjects));
    r.annotationObjects=cloneReplayAnnotations(r.annotationUndoStack.pop());
    this.selectedId=null;r.annotationSelectedId=null;r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();this.publish();
  }
  pinAnnotationsToLoop(startFrame,endFrame,matchIndex,publish=true) {
    const r=this.r;let changed=false;
    r.annotationObjects=(r.annotationObjects||[]).map(item=>{
      if(Number(item.matchIndex)!==Number(matchIndex)||Number(item.frameIndex)<Number(startFrame)||Number(item.frameIndex)>Number(endFrame))return item;
      if(Number(item.loopStartFrame)===Number(startFrame)&&Number(item.loopEndFrame)===Number(endFrame))return item;
      changed=true;return{...item,loopStartFrame:Number(startFrame),loopEndFrame:Number(endFrame)};
    });
    if(changed){r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();if(publish)this.publish();}
    return changed;
  }
  clearLoopPins(startFrame,endFrame,matchIndex,publish=true) {
    const r=this.r;let changed=false;
    r.annotationObjects=(r.annotationObjects||[]).map(item=>{
      const matches=Number(item.matchIndex)===Number(matchIndex)&&Number(item.loopStartFrame)===Number(startFrame)&&Number(item.loopEndFrame)===Number(endFrame);
      if(!matches)return item;
      const copy={...item};delete copy.loopStartFrame;delete copy.loopEndFrame;changed=true;return copy;
    });
    if(changed){r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();if(publish)this.publish();}
    return changed;
  }
  publish() {
    const r=this.r;
    r.renderReplayJumpCards?.();
    if(r.replayGifMode){
      r.replayGifMode.annotations=cloneReplayAnnotations(r.annotationObjects);
      r.persistReplayGifAnnotations?.(r.replayGifMode.annotations);
      return;
    }
    if(!r._exportingCaptureGif)r.captureReplayCaptureStep?.();
    if(r.roomSession&&!r.applyingRemoteRoomState&&r.roomCanDraw?.()&&typeof r.roomSession.publishReplayAnnotations==='function'){
      r.roomSession.publishReplayAnnotations(r.annotationObjects).catch(error=>r.roomSetStatus?.('Falha ao sincronizar as anotações: '+error.message,true));
    }
  }
  applyRemote(data) {
    const r=this.r;r.remoteAnnotationsByUid=data&&typeof data==='object'?data:{};
    if(r.roomSession?.uid)delete r.remoteAnnotationsByUid[r.roomSession.uid];
    r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();
  }
  add(object,publish=true) {
    const r=this.r,safe=normalizeReplayAnnotation(object);if(!safe)return;
    r.annotationObjects.push(safe);if(r.annotationObjects.length>500)r.annotationObjects.shift();
    this.selectedId=safe.id;r.annotationSelectedId=safe.id;
    r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();if(publish)this.publish();
  }
  renderPath(ctx,points) {
    if(!Array.isArray(points)||points.length<2)return;
    const first=this.screen(points[0]);ctx.beginPath();ctx.moveTo(first.x,first.y);
    points.slice(1).forEach(value=>{const p=this.screen(value);ctx.lineTo(p.x,p.y);});ctx.stroke();
  }
  pathPoints(object) {
    if(!object)return [];
    const points=Array.isArray(object.routePoints)&&object.routePoints.length>=2
      ?object.routePoints:(object.type==='stroke'?(object.points||[]):(['move','shadow','pass','kick'].includes(object.type)?[object.origin,object.dest]:[object.p1,object.p2]));
    const result=points.filter(point=>point&&Number.isFinite(Number(point.x))&&Number.isFinite(Number(point.y))).map(point=>({x:Number(point.x),y:Number(point.y)}));
    // A Mover annotation already places the player at its destination on the
    // static frame. Keep its saved origin; only line/arrow paths follow a live carrier.
    const attachedId=object.attachedPlayerId;
    if(result.length&&attachedId!=null){
      const target=[...(this.r.replayPlayers||[]),...(this.r.ballPlayer?[this.r.ballPlayer]:[])].find(player=>String(player.replayId)===String(attachedId));
      if(target&&!target.el?.hidden)result[0]=this.targetWorld(target);
    }
    return result;
  }
  annotationNumberAnchor(object) {
    if(!object)return null;
    if(['move','shadow','ghost'].includes(object.type))return object.dest||object.origin||null;
    if(object.type==='bookmark')return object.p1||null;
    if(object.type==='stroke'){const points=this.pathPoints(object);return points.length?points[Math.floor((points.length-1)/2)]:null;}
    const path=this.pathPoints(object),a=path[0]||object.origin,b=path[1]||object.dest||a;
    if(!a)return null;if(!b)return a;
    return{x:(Number(a.x)+Number(b.x))/2,y:(Number(a.y)+Number(b.y))/2};
  }
  drawNumberBadge(ctx,number,object) {
    const anchor=this.annotationNumberAnchor(object);if(!anchor)return;
    const point=this.screen(anchor),radius=10;
    ctx.save();ctx.globalAlpha=1;ctx.fillStyle='rgba(15,15,20,.96)';ctx.strokeStyle=object.color||'#b917ff';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(point.x+11,point.y-11,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(number),point.x+11,point.y-11);ctx.restore();
  }
  drawObject(ctx,object) {
    if(!object||object.visible===false)return;
    const r=this.r,color=object.color||'#b917ff',width=Math.max(1,Number(object.width)||3);
    ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';
    if(object.type==='ghost'){ctx.restore();return;}
    if(object.type==='move'||object.type==='shadow'){
      const target=[...(r.replayPlayers||[]),...(r.ballPlayer?[r.ballPlayer]:[])].find(player=>String(player.replayId)===String(object.playerId));
      if(!object.origin||!object.dest){ctx.restore();return;}
      const a=this.screen(object.origin),b=this.screen(object.dest),size=Math.max(target?.isBall?8:18,Number(target?.size)||28);
      const route=this.pathPoints(object).map(value=>this.screen(value));
      ctx.setLineDash([6,5]);ctx.beginPath();if(route.length){ctx.moveTo(route[0].x,route[0].y);route.slice(1).forEach(value=>ctx.lineTo(value.x,value.y));}else{ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);}ctx.stroke();ctx.setLineDash([]);
      if(object.type==='shadow'){
        if(target?.avatarCanvas){ctx.save();ctx.globalAlpha=.4;ctx.filter='grayscale(1) brightness(.4)';ctx.drawImage(target.avatarCanvas,a.x-size*.68,a.y-size*.68,size*1.36,size*1.36);ctx.restore();}
        else{ctx.globalAlpha=.4;ctx.beginPath();ctx.arc(a.x,a.y,size/2,0,Math.PI*2);ctx.fill();}
        ctx.globalAlpha=.35;ctx.beginPath();ctx.arc(a.x,a.y,size*.72,0,Math.PI*2);ctx.stroke();
        ctx.globalAlpha=.28;
        if(target?.avatarCanvas)ctx.drawImage(target.avatarCanvas,b.x-size*.68,b.y-size*.68,size*1.36,size*1.36);
        else{ctx.beginPath();ctx.arc(b.x,b.y,size/2,0,Math.PI*2);ctx.fill();}
        ctx.globalAlpha=1;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();ctx.arc(b.x,b.y,size*.72,0,Math.PI*2);ctx.stroke();
      }else{
        if(target?.avatarCanvas){
          ctx.save();ctx.globalAlpha=.38;ctx.filter='grayscale(1) brightness(.32)';
          ctx.drawImage(target.avatarCanvas,a.x-size*.68,a.y-size*.68,size*1.36,size*1.36);ctx.restore();
          ctx.save();ctx.globalAlpha=.94;ctx.drawImage(target.avatarCanvas,b.x-size*.68,b.y-size*.68,size*1.36,size*1.36);ctx.restore();
        }else{
          ctx.save();ctx.globalAlpha=.35;ctx.beginPath();ctx.arc(a.x,a.y,size/2,0,Math.PI*2);ctx.fill();ctx.restore();
          ctx.save();ctx.globalAlpha=.96;ctx.beginPath();ctx.arc(b.x,b.y,size/2,0,Math.PI*2);ctx.fill();ctx.restore();
        }
        ctx.save();ctx.globalAlpha=.5;ctx.strokeStyle='rgba(20,20,28,.95)';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(a.x,a.y,size*.72,0,Math.PI*2);ctx.stroke();
        ctx.globalAlpha=1;ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(b.x,b.y,size*.76,0,Math.PI*2);ctx.stroke();
        ctx.restore();
      }
      ctx.restore();return;
    }
    if(object.type==='focus'){
      let a=object.p1,b=object.p2;
      if(object.playerId){
        const target=[...(r.replayPlayers||[]),...(r.ballPlayer?[r.ballPlayer]:[])].find(player=>String(player.replayId)===String(object.playerId));
        if(target&&!target.el.hidden){const p=this.targetWorld(target),radius=target.isBall?18:27;a={x:p.x-radius,y:p.y-radius};b={x:p.x+radius,y:p.y+radius};}
      }
      if(!a||!b){ctx.restore();return;}
      const p1=this.screen(a),p2=this.screen(b),left=Math.min(p1.x,p2.x),top=Math.min(p1.y,p2.y),w=Math.max(8,Math.abs(p2.x-p1.x)),h=Math.max(8,Math.abs(p2.y-p1.y));
      ctx.fillStyle='rgba(255,224,138,.10)';ctx.strokeStyle=color;ctx.lineWidth=2.5;
      if(object.focusShape==='square'){ctx.fillRect(left,top,w,h);ctx.strokeRect(left,top,w,h);}
      else if(object.focusShape==='triangle'){ctx.beginPath();ctx.moveTo(left+w/2,top);ctx.lineTo(left+w,top+h);ctx.lineTo(left,top+h);ctx.closePath();ctx.fill();ctx.stroke();}
      else{ctx.beginPath();ctx.ellipse(left+w/2,top+h/2,w/2,h/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();}
      ctx.restore();return;
    }
    if(object.type==='bookmark'){
      const p=this.screen(object.p1||{x:0,y:0});ctx.fillStyle='#ffcf55';ctx.beginPath();ctx.arc(p.x,p.y,9,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#21170a';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('!',p.x,p.y);
      ctx.fillStyle='#fff';ctx.font='bold 12px Arial';ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.85)';
      ctx.strokeText(object.label||'Lance',p.x+13,p.y+4);ctx.fillText(object.label||'Lance',p.x+13,p.y+4);ctx.restore();return;
    }
    if(object.type==='stroke'){this.renderPath(ctx,this.pathPoints(object));ctx.restore();return;}
    const path=this.pathPoints(object),a=path[0]||{x:0,y:0},b=path[1]||a,p1=this.screen(a),p2=this.screen(b);
    if(object.type==='pass'||object.type==='kick'){
      const pass=object.type==='pass',color=pass?'#55e2b0':'#ffd166';
      ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=4;ctx.setLineDash(pass?[]:[7,4]);
      ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.stroke();ctx.setLineDash([]);
      const angle=Math.atan2(p2.y-p1.y,p2.x-p1.x),head=14;
      ctx.beginPath();ctx.moveTo(p2.x,p2.y);ctx.lineTo(p2.x-head*Math.cos(angle-.52),p2.y-head*Math.sin(angle-.52));
      ctx.lineTo(p2.x-head*Math.cos(angle+.52),p2.y-head*Math.sin(angle+.52));ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.arc(p2.x,p2.y,8,0,Math.PI*2);ctx.fillStyle='rgba(10,15,20,.92)';ctx.fill();
      ctx.lineWidth=2.5;ctx.strokeStyle=color;ctx.stroke();
      ctx.fillStyle=color;ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='bottom';
      ctx.fillText(pass?'DESTINO DO PASSE':'ALVO DO CHUTE',p2.x,p2.y-12);
      ctx.restore();return;
    }
    const left=Math.min(p1.x,p2.x),top=Math.min(p1.y,p2.y),w=p2.x-p1.x,h=p2.y-p1.y;
    if(object.type==='line'||object.type==='arrow'||object.type==='shot'){
      if(object.type==='shot'){ctx.strokeStyle='#ffbd59';ctx.fillStyle='#ffbd59';ctx.setLineDash([7,4]);}
      const path=this.pathPoints(object),screenPath=path.map(value=>this.screen(value));
      if(screenPath.length){ctx.beginPath();ctx.moveTo(screenPath[0].x,screenPath[0].y);
        screenPath.slice(1).forEach(value=>ctx.lineTo(value.x,value.y));ctx.stroke();}
      ctx.setLineDash([]);
      if((object.type==='arrow'||object.type==='shot')&&screenPath.length>1){
        const end=screenPath[screenPath.length-1],prior=screenPath[screenPath.length-2];
        const angle=Math.atan2(end.y-prior.y,end.x-prior.x),head=13;ctx.beginPath();ctx.moveTo(end.x,end.y);
        ctx.lineTo(end.x-head*Math.cos(angle-.55),end.y-head*Math.sin(angle-.55));
        ctx.lineTo(end.x-head*Math.cos(angle+.55),end.y-head*Math.sin(angle+.55));ctx.closePath();ctx.fill();}
    }else if(object.type==='square')ctx.strokeRect(left,top,w,h);
    else if(object.type==='triangle'){ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.lineTo((p1.x+p2.x)/2,p1.y);ctx.closePath();ctx.stroke();}
    else if(object.type==='circle'){ctx.beginPath();ctx.ellipse(left+Math.abs(w)/2,top+Math.abs(h)/2,Math.max(2,Math.abs(w)/2),Math.max(2,Math.abs(h)/2),0,0,Math.PI*2);ctx.stroke();}
    ctx.restore();
  }
  buildCurrentPassLanes() {
    const r=this.r,ball=r.ballPlayer||(r.replayPlayers||[]).find(player=>player.isBall);
    if(!ball||ball.el?.hidden)return[];
    const frame=r.frames[r.frameCursor]||{},ballWorld=this.targetWorld(ball);
    const list=(r.replayPlayers||[]).filter(player=>player&&!player.el?.hidden).map(player=>{
      const p=this.targetWorld(player,true);return{id:String(player.replayId),name:player.name,team:player.team,x:p.x,y:p.y,radius:Number(player.radiusUnits)||15};
    });
    const ballRadius=Number(ball.radiusUnits)||10;
    const carrier=findReplayBallCarrier(list,ballWorld,{
      kicks:r.analysis?.kicks,matchIndex:Number(frame.matchIndex)||0,tick:Number(frame.tick)||0,
      maxKickAge:120,ballRadius,contactPadding:8
    });
    if(!carrier)return[];
    const sourcePlayer=r.replayPlayers.find(player=>String(player.replayId)===carrier.player.id);
    const contactDistance=ballRadius+(Number(sourcePlayer?.radiusUnits)||15)+8;
    if(carrier.distance>contactDistance)return[];
    return buildReplayPassLanes(list,carrier.player.id);
  }
  drawPassLaneSet(ctx,lanes,alpha=1) {
    lanes.forEach(lane=>{
      const a=this.screen(lane.from),b=this.screen(lane.to);ctx.save();ctx.globalAlpha=alpha;
      ctx.strokeStyle=lane.blocked?'#ff626e':'#54e0a5';ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=2.3;
      ctx.setLineDash(lane.blocked?[7,5]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
      const angle=Math.atan2(b.y-a.y,b.x-a.x),head=9;ctx.beginPath();ctx.moveTo(b.x,b.y);
      ctx.lineTo(b.x-head*Math.cos(angle-.5),b.y-head*Math.sin(angle-.5));ctx.lineTo(b.x-head*Math.cos(angle+.5),b.y-head*Math.sin(angle+.5));ctx.closePath();ctx.fill();
      const label=lane.blocked?'BLOQUEADO':'LIVRE';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.85)';
      ctx.strokeText(label,(a.x+b.x)/2,(a.y+b.y)/2-5);ctx.fillStyle=lane.blocked?'#ff9098':'#83f4bf';ctx.fillText(label,(a.x+b.x)/2,(a.y+b.y)/2-5);ctx.restore();
    });
  }
  drawPassLanes(ctx) {
    const r=this.r;if(!r.replayPassLines)return;
    // Keep the previous lane only as a faint guide while a drag is in progress.
    // After release, the display is rebuilt from the current HBR2 frame.
    if(r.annotationDrawing&&this.passLaneSnapshot?.length)this.drawPassLaneSet(ctx,this.passLaneSnapshot,.18);
    this.drawPassLaneSet(ctx,this.buildCurrentPassLanes(),1);
  }
  drawShotLane(ctx){
    const r=this.r;if(!r.replayShotLane)return;
    const ball=r.ballPlayer||(r.replayPlayers||[]).find(player=>player.isBall);if(!ball||ball.el?.hidden)return;
    const frame=r.frames[r.frameCursor]||{},ballWorld=this.targetWorld(ball);
    const active=(r.replayPlayers||[]).filter(player=>player&&!player.el?.hidden&&['red','blue'].includes(player.team));
    const playerCandidates=active.map(player=>{const p=this.targetWorld(player);return{id:String(player.replayId),name:player.name,team:player.team,x:p.x,y:p.y,radius:Number(player.radiusUnits)||15};});
    const ballRadius=Number(ball.radiusUnits)||10;
    const possession=findReplayBallCarrier(playerCandidates,ballWorld,{
      kicks:r.analysis?.kicks,matchIndex:Number(frame.matchIndex)||0,tick:Number(frame.tick)||0,
      maxKickAge:120,ballRadius,contactPadding:8
    });
    if(!possession)return;
    const owner=active.find(player=>String(player.replayId)===possession.player.id);
    if(!owner)return;
    const contactDistance=ballRadius+(Number(owner.radiusUnits)||15)+8;
    if(possession.source!=='kick'&&possession.distance>contactDistance)return;
    const carrier={player:owner,point:{x:Number(possession.player.x),y:Number(possession.player.y)},distance:possession.distance};
    let dx=ballWorld.x-carrier.point.x,dy=ballWorld.y-carrier.point.y;
    if(Math.hypot(dx,dy)<.5){dx=carrier.player.team==='red'?1:-1;dy=0;}
    const halfX=Number(r.scale?.halfX)||0,halfY=Number(r.scale?.halfY)||0;
    const goalWidths=(r.stadium?.goals||[]).map(goal=>Math.abs(Number(goal.p1?.[1])-Number(goal.p0?.[1]))/2).filter(value=>Number.isFinite(value)&&value>0);
    const goalHalfWidth=goalWidths.length?Math.max(...goalWidths):Math.max(24,Math.min(75,halfY*.28));
    const ray=traceReplayShot(carrier.point,{x:dx,y:dy},halfX,halfY,goalHalfWidth);if(!ray)return;
    const opponents=active.filter(player=>player.team!==carrier.player.team),metrics=(r.playerMetrics||[]).filter(metric=>metric.isGoalkeeper);
    const keepers=opponents.filter(player=>metrics.some(metric=>{
      const ids=metric.replayIds instanceof Set?metric.replayIds:new Set([String(metric.id)]),names=metric.replayNames instanceof Set?metric.replayNames:new Set();
      return ids.has(String(player.replayId))||names.has(r.normalizeRosterName(player.name));
    }));
    const goalCandidates=keepers.length?keepers:opponents.filter(player=>{const p=this.targetWorld(player),ownGoalX=carrier.player.team==='red'?halfX:-halfX;return Math.abs(p.x-ownGoalX)<halfX*.3;});
    let blocker=null,closest=Infinity;
    if(ray.goal)goalCandidates.forEach(player=>{const p=this.targetWorld(player),distance=this.segmentWorldDistance(p,carrier.point,ray.end);
      if(distance<(Number(player.radiusUnits)||15)+12&&distance<closest){closest=distance;blocker=player;}});
    const a=this.screen(carrier.point),b=this.screen(ray.end);ctx.save();ctx.strokeStyle=blocker?'#ff6678':ray.goal?'#ffc45f':'#9ba7b8';
    ctx.fillStyle=ctx.strokeStyle;ctx.lineWidth=3;ctx.setLineDash(blocker?[8,5]:ray.goal?[]:[5,5]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
    const angle=Math.atan2(b.y-a.y,b.x-a.x),head=12;ctx.beginPath();ctx.moveTo(b.x,b.y);
    ctx.lineTo(b.x-head*Math.cos(angle-.55),b.y-head*Math.sin(angle-.55));ctx.lineTo(b.x-head*Math.cos(angle+.55),b.y-head*Math.sin(angle+.55));ctx.closePath();ctx.fill();
    const label=blocker?'GOLEIRO NO CAMINHO':ray.goal?'VAI NO GOL':'NÃO VAI NO GOL · PAREDE';
    const midX=(a.x+b.x)/2,midY=(a.y+b.y)/2-9;ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.9)';
    ctx.strokeText(label,midX,midY);ctx.fillStyle=blocker?'#ff9ba8':ray.goal?'#ffe0a0':'#d1d8e2';ctx.fillText(label,midX,midY);
    if(blocker){const p=this.screen(this.targetWorld(blocker));ctx.beginPath();ctx.arc(p.x,p.y,11,0,Math.PI*2);ctx.strokeStyle='#ff6678';ctx.lineWidth=2.5;ctx.stroke();}
    ctx.restore();
  }
  segmentWorldDistance(point,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,lengthSquared=dx*dx+dy*dy;if(!lengthSquared)return Math.hypot(point.x-a.x,point.y-a.y);
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/lengthSquared));
    return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
  }
  render() {
    const r=this.r,canvas=r.annotationCanvas,ctx=r.annotationContext;if(!canvas||!ctx)return;
    const rect=r.replayBoard.getBoundingClientRect(),dpr=r.annotationDpr||1;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.restore();
    ctx.save();ctx.setTransform(dpr,0,0,dpr,0,0);
    const stageNow=this.plannedPlay&&!this.plannedPlay.completed?this.plannedPlay.activeStage:Math.max(1,Number(r.replayActiveStage)||1);
    const staged=['move','pass','kick','line','arrow','stroke','shadow'];
    const objects=this.visibleObjects().filter(item=>!staged.includes(item.type)||Math.max(1,Number(item.stepIndex)||1)===stageNow);
    if(r.focusShadeEnabled&&objects.some(item=>item.type==='focus'&&!item.playerId)){
      ctx.save();ctx.fillStyle='rgba(0,0,0,.42)';ctx.beginPath();ctx.rect(0,0,rect.width,rect.height);
      objects.filter(item=>item.type==='focus'&&!item.playerId).forEach(item=>{
        const p1=this.screen(item.p1),p2=this.screen(item.p2),left=Math.min(p1.x,p2.x),top=Math.min(p1.y,p2.y),w=Math.max(8,Math.abs(p2.x-p1.x)),h=Math.max(8,Math.abs(p2.y-p1.y));
        if(item.focusShape==='square')ctx.rect(left,top,w,h);
        else if(item.focusShape==='triangle'){ctx.moveTo(left+w/2,top);ctx.lineTo(left+w,top+h);ctx.lineTo(left,top+h);ctx.closePath();}
        else{ctx.moveTo(left+w,top+h/2);ctx.ellipse(left+w/2,top+h/2,w/2,h/2,0,0,Math.PI*2);}
      });
      ctx.fill('evenodd');ctx.restore();
    }
    objects.forEach((object,index)=>{this.drawObject(ctx,object);this.drawNumberBadge(ctx,index+1,object);this.drawRouteHandles(ctx,object);this.drawAnnotationHandles(ctx,object);});
    if(this.draft&&this.draft.type!=='edit')this.drawObject(ctx,this.draft);
    this.drawPassLanes(ctx);this.drawShotLane(ctx);ctx.restore();
  }
  drawRouteHandles(ctx,object) {
    if(!object||!Array.isArray(object.routePoints)||object.routePoints.length<3)return;
    if(this.r.annotationMode!=='select'&&this.selectedId!==object.id)return;
    ctx.save();ctx.lineWidth=2;ctx.fillStyle='#101e2c';ctx.strokeStyle='#59d9ff';
    object.routePoints.slice(1,-1).forEach(value=>{
      const point=this.screen(value);ctx.beginPath();ctx.arc(point.x,point.y,5.5,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.arc(point.x,point.y,1.4,0,Math.PI*2);ctx.fillStyle='#d9f8ff';ctx.fill();
    });
    ctx.restore();
  }
  syncStageUi() {
    const r=this.r,select=document.getElementById('replayStageSelect'),duration=document.getElementById('replayStageDuration');
    const maxStage=Math.max(1,...this.allObjects().map(item=>Number(item.stepIndex)||1),Number(r.replayActiveStage)||1);
    if(select){
      const active=Math.max(1,Math.min(30,Number(r.replayActiveStage)||1));
      select.replaceChildren();
      for(let stage=1;stage<=maxStage;stage++){
        const option=document.createElement('option');option.value=String(stage);option.textContent='Etapa '+stage;select.appendChild(option);
      }
      select.value=String(active);
    }
    if(duration)duration.value=String(Math.max(500,Math.min(10000,Number(r.replayStageDurationMs)||2000)));
    const edit=document.getElementById('replayStageEditBtn');
    if(edit){edit.textContent='✎ Editar etapa '+Math.max(1,Number(r.replayActiveStage)||1);edit.setAttribute('aria-pressed',String(r.annotationMode==='select'));}
    const add=document.getElementById('replayStageAddBtn');if(add)add.disabled=maxStage>=30;
  }
  renderList() {
    const list=document.getElementById('replayAnnotationObjectList');if(!list)return;
    list.replaceChildren();this.syncStageUi();
    const objects=this.visibleObjects(),maxStage=Math.max(1,...objects.map(item=>Number(item.stepIndex)||1),Number(this.r.replayActiveStage)||1);
    if(!objects.length){const empty=document.createElement('span');empty.className='replay-annotation-empty';empty.textContent='Nenhuma ação ainda. Use Mover, Passe ou Chute e organize por etapa.';list.appendChild(empty);return;}
    const labels={move:'Mover',shadow:'Mover',pass:'Passe',kick:'Chute',line:'Linha',arrow:'Seta',stroke:'Desenho',shot:'Linha de chute'};
    for(let stageIndex=1;stageIndex<=maxStage;stageIndex++){
      const stageItems=objects.filter(item=>Math.max(1,Number(item.stepIndex)||1)===stageIndex);if(!stageItems.length)continue;
      const row=document.createElement('section');row.className='replay-annotation-stage-row';
      const heading=document.createElement('strong');heading.textContent='Etapa '+stageIndex;row.appendChild(heading);
      const entries=document.createElement('div');entries.className='replay-annotation-stage-items';
      stageItems.forEach(object=>{
        const item=document.createElement('div');item.className='replay-annotation-object'+(object.id===this.selectedId?' selected':'');
        const select=document.createElement('button');select.type='button';select.textContent=(labels[object.type]||'Ação')+' · '+(object.playerName||object.label||'Bola');
        select.addEventListener('click',()=>{this.selectedId=object.id;this.r.annotationSelectedId=object.id;this.r.replayActiveStage=stageIndex;this.setTool('select');this.renderList();this.render();});
        const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.title='Excluir ação';remove.setAttribute('aria-label','Excluir '+(labels[object.type]||'ação')+' da Etapa '+stageIndex);
        remove.addEventListener('click',()=>{this.snapshotUndo();this.r.annotationObjects=this.r.annotationObjects.filter(value=>value.id!==object.id);this.selectedId=null;this.r.annotationSelectedId=null;this.r.applyFrame(this.r.frameCursor);this.renderList();this.renderTimeline();this.publish();});
        item.append(select,remove);entries.appendChild(item);
      });
      row.appendChild(entries);list.appendChild(row);
    }
  }
  renderTimeline() {
    const host=document.getElementById('replayAnnotationTimelineMarkers');if(!host)return;host.replaceChildren();
    const byFrame=new Map();this.allObjects().forEach(object=>{if(!byFrame.has(object.frameIndex))byFrame.set(object.frameIndex,[]);byFrame.get(object.frameIndex).push(object);});
    Array.from(byFrame.entries()).sort((a,b)=>a[0]-b[0]).forEach(([index,items])=>{
      const button=document.createElement('button');button.type='button';button.className='replay-frame-marker';
      button.textContent=this.r.formatTime((Number(this.r.frames[index]?.tick)||items[0]?.tick||0)/60)+' · '+items.length;
      button.addEventListener('click',()=>{this.r.pause();this.r.setFrame(index);});host.appendChild(button);
    });
  }
  distanceToScreenSegment(point,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,lengthSquared=dx*dx+dy*dy;
    if(!lengthSquared)return Math.hypot(point.x-a.x,point.y-a.y);
    const t=Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/lengthSquared));
    return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
  }
  findAnnotation(world,padOverride=18,source=this.currentObjects()) {
    if(!world)return null;
    const point=this.screen(world),pad=Math.max(6,Number(padOverride)||18);
    for(const object of source.slice().reverse()){
      if(object.locked)continue;
      if(object.type==='ghost'){
        const marker=this.screen(object.dest||{x:0,y:0});
        if(Math.hypot(point.x-marker.x,point.y-marker.y)<=pad+18)return object;
        continue;
      }
      if(object.type==='move'||object.type==='shadow'){
        if(!object.origin||!object.dest)continue;
        const path=object.type==='move'?this.pathPoints(object):[object.origin,object.dest];
        const screenPath=path.map(value=>this.screen(value));
        const hit=screenPath.some((value,index)=>index>0
          &&this.distanceToScreenSegment(point,screenPath[index-1],value)<=pad+4);
        const end=screenPath[screenPath.length-1];
        if(hit||(end&&Math.hypot(point.x-end.x,point.y-end.y)<=pad+8))return object;
        continue;
      }
      if(object.type==='bookmark'){
        const marker=this.screen(object.p1||{x:0,y:0});
        if(Math.hypot(point.x-marker.x,point.y-marker.y)<=pad+9)return object;
        continue;
      }
      if(object.type==='stroke'){
        const points=this.pathPoints(object).map(value=>this.screen(value));
        if(points.some((value,index)=>index>0&&this.distanceToScreenSegment(point,points[index-1],value)<=pad+Math.max(1,Number(object.width)||3)))return object;
        if(points.length===1&&Math.hypot(point.x-points[0].x,point.y-points[0].y)<=pad)return object;
        continue;
      }
      const path=this.pathPoints(object),a=path[0],b=path[path.length-1];
      if(!a||!b)continue;
      if(['line','arrow','shot'].includes(object.type)){
        if(path.some((value,index)=>index>0&&this.distanceToScreenSegment(point,this.screen(path[index-1]),this.screen(value))<=pad+Math.max(3,Number(object.width)||3)))return object;
        continue;
      }
      const first=this.screen(a),last=this.screen(b);
      const left=Math.min(first.x,last.x)-pad,right=Math.max(first.x,last.x)+pad;
      const top=Math.min(first.y,last.y)-pad,bottom=Math.max(first.y,last.y)+pad;
      if(point.x>=left&&point.x<=right&&point.y>=top&&point.y<=bottom)return object;
    }
    return null;
  }
  deleteAtPointer() {
    const r=this.r,world=this.lastPointerWorld;
    if(!world)return false;
    const visibleKeys=new Set(this.visibleObjects().map(item=>this.annotationKey(item)));
    const local=r.annotationObjects.filter(item=>visibleKeys.has(this.annotationKey(item))&&!item.locked);
    const selected=this.findAnnotation(world,Math.max(12,(Number(r.annotationEraserSize)||22)/2),local);
    if(!selected)return false;
    this.snapshotUndo();
    r.annotationObjects=r.annotationObjects.filter(item=>!(item.id===selected.id&&String(item.ownerUid||'')===String(selected.ownerUid||'')));
    this.selectedId=null;r.annotationSelectedId=null;
    r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();this.publish();
    return true;
  }
  focusAnnotationAt(world) {
    const r=this.r;
    const focusable=new Set(['line','arrow','shot','stroke','move','shadow']);
    const selected=this.findAnnotation(world,18,this.currentObjects().filter(item=>focusable.has(item.type)||item.type==='pass'||item.type==='kick'));
    if(!selected)return false;
    const points=selected.type==='stroke'?this.pathPoints(selected):this.pathPoints(selected).length?this.pathPoints(selected):[selected.origin,selected.dest];
    const valid=points.filter(point=>point&&Number.isFinite(Number(point.x))&&Number.isFinite(Number(point.y)));
    if(!valid.length)return false;
    const scale=Math.max(.0001,Number(r.viewTransform?.scale)||1),padding=24/scale;
    const xs=valid.map(point=>Number(point.x)),ys=valid.map(point=>Number(point.y));
    const p1={x:Math.min(...xs)-padding,y:Math.min(...ys)-padding};
    const p2={x:Math.max(...xs)+padding,y:Math.max(...ys)+padding};
    if(r.pauseOnBoardClick)r.pause();
    this.snapshotUndo();
    this.add(this.make('focus',{focusShape:r.annotationFocusShape||'circle',p1,p2,color:'#ffe08a'}));
    r.setStatus('Foco aplicado à linha.');
    return true;
  }
  plannedPositionFor(target,beforeStage=1) {
    if(!target)return{x:0,y:0};
    const id=String(target.replayId),base=this.targetWorld(target),meta=this.frameMeta();
    const previous=this.allObjects().filter(item=>Number(item.matchIndex)===meta.matchIndex&&Number(item.frameIndex)===meta.frameIndex&&String(item.playerId)===id&&['move','shadow'].includes(item.type)&&Number(item.stepIndex||1)<beforeStage)
      .sort((a,b)=>(Number(a.stepIndex)||1)-(Number(b.stepIndex)||1)||Number(a.createdAt||0)-Number(b.createdAt||0));
    return previous.length?{...(previous[previous.length-1].dest||base)}:base;
  }
  plannedBallPosition(beforeStage=1) {
    const r=this.r,ball=r.ballPlayer||(r.replayPlayers||[]).find(player=>player.isBall);if(!ball)return{x:0,y:0};
    const meta=this.frameMeta(),ballId=String(ball.replayId);let point=this.targetWorld(ball,true);
    const previous=this.allObjects().filter(item=>Number(item.matchIndex)===meta.matchIndex&&Number(item.frameIndex)===meta.frameIndex&&Number(item.stepIndex||1)<beforeStage&&String(item.playerId)===ballId&&['move','pass','kick'].includes(item.type))
      .sort((a,b)=>(Number(a.stepIndex)||1)-(Number(b.stepIndex)||1)||Number(a.createdAt||0)-Number(b.createdAt||0));
    let hasPreviousBallAction=false;
    previous.forEach(item=>{if(item.dest)point={...item.dest};hasPreviousBallAction=true;});
    const players=(r.replayPlayers||[]).filter(player=>player&&!player.el?.hidden);
    const roster=players.map(player=>{const p=this.targetWorld(player);return{id:String(player.replayId),name:player.name,team:player.team,x:p.x,y:p.y,radius:Number(player.radiusUnits)||15};});
    const frame=r.frames[r.frameCursor]||{},carrier=findReplayBallCarrier(roster,point,{kicks:r.analysis?.kicks,matchIndex:Number(frame.matchIndex)||0,tick:Number(frame.tick)||0,maxKickAge:120,ballRadius:Number(ball.radiusUnits)||10,contactPadding:8});
    if(carrier&&!hasPreviousBallAction){const player=players.find(value=>String(value.replayId)===String(carrier.player.id));if(player&&(Number(carrier.distance)||0)<=(Number(ball.radiusUnits)||10)+(Number(player.radiusUnits)||15)+8){const origin=this.targetWorld(player,true),end=this.plannedPositionFor(player,beforeStage);point={x:end.x+(point.x-origin.x),y:end.y+(point.y-origin.y)};}}
    return point;
  }
  start(event) {
    const r=this.r;if(!r.annotationEnabled||!r.analysis)return;
    if(event.button===2&&r.annotationMode==='shadow'){event.preventDefault();if(typeof r.canDrawReplay==='function'&&!r.canDrawReplay())return;this.lastPointerWorld=this.world(event);this.deleteAtPointer();return;}
    if(event.button===2&&(r.annotationMode==='grab'||r.annotationMode==='ball')){event.preventDefault();if(typeof r.canDrawReplay==='function'&&!r.canDrawReplay())return;const target=this.targetAt(this.point(event),r.annotationMode==='ball'?'ball':'any');if(target)this.resetTargetPosition(target);return;}
    const usesColor2=event.button===2&&['free','line','arrow','square','triangle','circle','shot'].includes(r.annotationMode);
    const usesFocusRightClick=event.button===2&&r.annotationMode==='focus';
    if(event.button!==0&&!usesColor2&&!usesFocusRightClick)return;
    if(typeof r.canDrawReplay==='function'&&!r.canDrawReplay())return;
    event.preventDefault();let world=this.world(event);const screen=this.point(event);
    if(r.annotationMode==='pass'||r.annotationMode==='kick'){
      const ball=r.ballPlayer||(r.replayPlayers||[]).find(player=>player.isBall);
      if(!ball||ball.el?.hidden){r.setStatus('Bola indisponível neste frame.',true);return;}
      const destinationPlayer=this.targetAt(screen,'players');
      const destination=destinationPlayer?this.plannedPositionFor(destinationPlayer,Number(r.replayActiveStage)||1):world;
      const origin=this.plannedBallPosition(Number(r.replayActiveStage)||1);
      const action=this.make(r.annotationMode,{playerId:String(ball.replayId),playerName:'Bola',team:'ball',isBall:true,origin:{...origin},dest:{...destination},color:r.annotationMode==='pass'?'#55e2b0':'#ffd166'});
      this.snapshotUndo();this.add(action);
      r.setStatus(r.annotationMode==='pass'?'Passe adicionado à Etapa '+action.stepIndex+'. A bola parte de sua posição prevista e segue até o destino.':'Chute adicionado à Etapa '+action.stepIndex+'. A bola parte de sua posição prevista e viaja até o alvo.');
      return;
    }
    if(r.annotationMode==='focus'){
      if(event.button===0){
        const target=this.targetAt(screen);
        if(target){
          if(r.pauseOnBoardClick)r.pause();
          this.snapshotUndo();
          const center=this.targetWorld(target),radius=target.isBall?17:25;
          this.add(this.make('focus',{focusShape:'circle',p1:{x:center.x-radius,y:center.y-radius},p2:{x:center.x+radius,y:center.y+radius},playerId:String(target.replayId),playerName:target.name||'Bola',color:'#ffe08a'}));
          return;
        }
        if(this.focusAnnotationAt(world))return;
        r.setStatus('Foco: clique com o botão esquerdo em um jogador, na bola ou em uma linha existente.',true);
        return;
      }
      if(event.button===2){
        if(r.pauseOnBoardClick)r.pause();
        this.snapshotUndo();
        this.draft=this.make('focus',{focusShape:r.annotationFocusShape,p1:{...world},p2:{...world},color:'#ffe08a'});
        r.annotationDrawing=true;r.annotationStart=world;r.annotationLast=world;
        try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}return;
      }
      return;
    }
    if(r.annotationMode==='select'){
      const routeHandle=this.findRoutePoint(world);
      if(routeHandle){
        const object=routeHandle.object,owner=String(object.ownerUid||'local'),self=String(r.roomSession?.uid||'local');
        if(owner!==self){r.setStatus('Você pode visualizar essa rota, mas só o autor pode ajustá-la.',true);return;}
        this.snapshotUndo();this.selectedId=object.id;r.annotationSelectedId=object.id;r.annotationDrawing=true;
        this.draft={type:'route-point-edit',objectId:object.id,index:routeHandle.index};
        try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}
        this.render();this.renderList();return;
      }
      const endpointHandle=this.findAnnotationHandle(world);
      if(endpointHandle){
        const object=endpointHandle.object,owner=String(object.ownerUid||'local'),self=String(r.roomSession?.uid||'local');
        if(owner!==self){r.setStatus('Você pode visualizar essa ação, mas só o autor pode editá-la.',true);return;}
        this.snapshotUndo();this.selectedId=object.id;r.annotationSelectedId=object.id;r.annotationDrawing=true;
        this.draft={type:'endpoint-edit',objectId:object.id,key:endpointHandle.key,index:endpointHandle.index};
        try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}
        this.render();this.renderList();return;
      }
      const found=this.findAnnotation(world),selected=found?.type==='shadow'?null:found;this.selectedId=selected?.id||null;r.annotationSelectedId=this.selectedId;
      if(selected&&!selected.locked){
        const owner=String(selected.ownerUid||'local'),self=String(r.roomSession?.uid||'local');
        if(owner!==self){r.setStatus('Você pode visualizar essa anotação, mas só o autor pode movê-la.',true);this.renderList();return;}
        this.snapshotUndo();r.annotationDrawing=true;r.annotationStart=world;
        this.draft={type:'edit',objectId:selected.id,origin:world,before:JSON.parse(JSON.stringify(selected))};
        try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}
      }
      this.renderList();return;
    }
    if(r.annotationMode==='eraser'){
      const selected=this.findAnnotation(world,r.annotationEraserSize);
      if(selected){this.snapshotUndo();r.annotationObjects=r.annotationObjects.filter(item=>item.id!==selected.id);r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();this.publish();}
      return;
    }
    if(r.annotationMode==='shadow'||r.annotationMode==='grab'||r.annotationMode==='ball'||r.annotationMode==='ghost'){
      const mode=r.annotationMode;
      const target=this.targetAt(screen,mode==='ball'?'ball':'any');
      if(mode==='shadow'){
        const selected=this.findAnnotation(world,18,this.currentObjects().filter(item=>item.type==='shadow'));
        if(selected&&!selected.locked){
          const owner=String(selected.ownerUid||'local'),self=String(r.roomSession?.uid||'local');
          if(owner!==self){r.setStatus('Somente o autor pode ajustar este Shadow.',true);return;}
          this.snapshotUndo();r.annotationDrawing=true;r.annotationStart=world;this.selectedId=selected.id;r.annotationSelectedId=selected.id;
          this.draft={type:'edit',objectId:selected.id,origin:world,before:JSON.parse(JSON.stringify(selected))};
          try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}this.renderList();return;
        }
      }
      if(!target){r.setStatus(mode==='ball'?'Bola: clique e arraste somente a bola.':mode==='grab'?'Mover: clique e arraste somente um jogador.':'Shadow: clique e arraste um jogador ou a bola.',true);return;}
      if(r.pauseOnBoardClick)r.pause();
      this.snapshotUndo();r.annotationShadowTarget=target;
      if(r.replayPassLines)this.passLaneSnapshot=this.buildCurrentPassLanes();
      const meta=this.frameMeta();
      const prior=(mode==='grab'||mode==='ball')?this.currentObjects().filter(item=>item.type==='move'&&item.appliedPosition!==false&&item.matchIndex===meta.matchIndex&&String(item.playerId)===String(target.replayId)).slice(-1)[0]
        :mode==='ghost'?this.currentObjects().filter(item=>item.type==='ghost'&&item.matchIndex===meta.matchIndex&&String(item.playerId)===String(target.replayId)).slice(-1)[0]:null;
      const origin=prior?.dest||this.targetWorld(target,true);
      const type=(mode==='grab'||mode==='ball')?'move':mode==='ghost'?'ghost':'shadow';
      this.draft=this.make(type,{playerId:String(target.replayId),playerName:target.name||'Bola',team:target.team,isBall:Boolean(target.isBall),
        appliedPosition:mode!=='shadow',origin:{...origin},dest:{...this.targetWorld(target)},color:target.isBall?'#f4f4f4':(target.team==='red'?'#ff7777':'#78b7ff')});
      r.annotationDrawing=true;r.annotationStart=origin;r.annotationLast=world;
      try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}
      return;
    }
    const type=r.annotationMode==='free'?'stroke':r.annotationMode;
    const attachable=['stroke','line','arrow'].includes(type),attachedTarget=attachable?this.targetAt(screen):null;
    if(attachedTarget)world=this.targetWorld(attachedTarget);
    this.snapshotUndo();
    const strokeColor=event.button===2?(r.annotationColor2||'#ffb454'):(r.annotationColor1||'#b917ff');
    this.draft=this.make(type,{points:[{...world}],p1:{...world},p2:{...world},width:r.annotationSize,color:strokeColor,
      ...(attachedTarget?{attachedPlayerId:String(attachedTarget.replayId),playerName:attachedTarget.name||'Bola'}:{}),...(type==='shot'?{label:'CHUTE'}:{})});
    r.annotationDrawing=true;r.annotationStart=world;r.annotationLast=world;
    try{r.replayBoard.setPointerCapture(event.pointerId);}catch(_){}
  }
  move(event) {
    const r=this.r;if(!r.annotationDrawing||!this.draft)return;
    const world=this.world(event),draft=this.draft;
    if(draft.type==='move'||draft.type==='shadow'||draft.type==='ghost'){const p=this.moveTarget(world);if(p)draft.dest=p;this.render();return;}
    if(draft.type==='pass'||draft.type==='kick'){
      draft.dest={...world};draft.p2={...world};r.annotationLast=world;this.render();return;
    }
    if(draft.type==='endpoint-edit'){
      const object=r.annotationObjects.find(item=>item.id===draft.objectId);if(!object)return;
      if(['points','routePoints'].includes(draft.key)&&Array.isArray(object[draft.key])&&object[draft.key][draft.index])object[draft.key][draft.index]={x:Number(world.x),y:Number(world.y)};
      else if(['p1','p2','origin','dest'].includes(draft.key))object[draft.key]={x:Number(world.x),y:Number(world.y)};
      this.render();return;
    }
    if(draft.type==='route-point-edit'){
      const object=r.annotationObjects.find(item=>item.id===draft.objectId);
      if(!object||!Array.isArray(object.routePoints)||!object.routePoints[draft.index])return;
      object.routePoints[draft.index]={x:Number(world.x),y:Number(world.y)};this.render();return;
    }
    if(draft.type==='edit'){
      const object=r.annotationObjects.find(item=>item.id===draft.objectId);if(!object)return;
      const dx=world.x-draft.origin.x,dy=world.y-draft.origin.y,before=draft.before;
      if(Array.isArray(before.points))object.points=before.points.map(p=>({x:p.x+dx,y:p.y+dy}));
      if(Array.isArray(before.routePoints))object.routePoints=before.routePoints.map(p=>({x:p.x+dx,y:p.y+dy}));
      for(const key of ['p1','p2','origin','dest'])if(before[key])object[key]={x:before[key].x+dx,y:before[key].y+dy};
      this.render();return;
    }
    if(draft.type==='stroke'){if(draft.points.length<800)draft.points.push({...world});}
    else draft.p2={...world};
    r.annotationLast=world;this.render();
  }
  end(event) {
    const r=this.r;if(!r.annotationDrawing||!this.draft)return;
    const draft=this.draft,world=event?this.world(event):r.annotationLast;
    if(world)this.lastPointerWorld={...world};
    if(draft.type==='pass'||draft.type==='kick'){
      if(world)draft.dest={...world};
      if(draft.dest&&Math.hypot(draft.dest.x-draft.origin.x,draft.dest.y-draft.origin.y)>=3){
        this.draft=null;this.add(draft);
        r.setStatus(draft.type==='pass'?'Passe criado. A bola percorrerá esta rota durante a jogada e no GIF.':'Chute criado. A bola seguirá até este alvo durante a jogada e no GIF.');
      }else r.applyFrame(r.frameCursor);
    }else if(draft.type==='move'||draft.type==='shadow'||draft.type==='ghost'){
      if(world)draft.dest={...world};
      if(draft.dest&&Math.hypot(draft.dest.x-draft.origin.x,draft.dest.y-draft.origin.y)>=3){
        if(draft.type==='ghost')r.annotationObjects=r.annotationObjects.filter(item=>!(item.type==='ghost'&&item.frameIndex===draft.frameIndex&&item.matchIndex===draft.matchIndex&&String(item.playerId)===String(draft.playerId)));
        if(draft.type==='move'){
          const route=this.buildAutoRoute(draft);
          if(route&&route.length>2){draft.routePoints=route;r.setStatus('Mover criou '+(route.length-2)+' ponto(s) de desvio. Use Selecionar/mover para ajustar.');}
        }
        this.draft=null;
        this.add(draft);if(draft.type!=='move')r.setStatus((draft.type==='ghost'?'Posição alterada sem rastro':draft.type==='shadow'?'Shadow':'Trajeto')+' para '+draft.playerName+'.');
      }else r.applyFrame(r.frameCursor);
    }else if(draft.type==='endpoint-edit'){
      r.annotationDrawing=false;r.annotationStart=null;r.annotationLast=null;this.draft=null;r.annotationDraft=null;
      this.render();this.renderList();this.renderTimeline();this.publish();
      r.setStatus('Ponto da ação ajustado. A jogada e o GIF usarão a nova trajetória.');return;
    }else if(draft.type==='route-point-edit'){
      r.annotationDrawing=false;r.annotationStart=null;r.annotationLast=null;this.draft=null;r.annotationDraft=null;
      this.render();this.renderList();this.renderTimeline();this.publish();
      r.setStatus('Ponto do desvio ajustado. A jogada e o GIF usarão esta rota.');return;
    }else if(draft.type==='edit'){
      r.annotationDrawing=false;r.annotationStart=null;r.annotationLast=null;this.draft=null;r.annotationDraft=null;
      this.render();this.renderList();this.publish();return;
    }else{
      if(world)draft.p2={...world};
      if(draft.type==='focus'&&Math.hypot((draft.p2?.x||0)-draft.p1.x,(draft.p2?.y||0)-draft.p1.y)<10){
        const radius=20;draft.p1={x:draft.p1.x-radius,y:draft.p1.y-radius};draft.p2={x:draft.p1.x+radius*2,y:draft.p1.y+radius*2};
      }
      if(['line','arrow','stroke'].includes(draft.type)&&draft.attachedPlayerId){
        const route=this.buildAutoRoute(draft);
        if(route&&route.length>2){
          draft.routePoints=route;
          r.setStatus('Desvio automático criado ('+(route.length-2)+' ponto(s)). Use Selecionar/mover e arraste os nós azuis para ajustar.');
        }
      }
      this.draft=null;
      this.add(draft);
    }
    r.annotationDrawing=false;r.annotationStart=null;r.annotationLast=null;r.annotationShadowTarget=null;
    this.draft=null;r.annotationDraft=null;this.passLaneSnapshot=null;this.render();this.renderList();this.renderTimeline();this.publish();
  }
  clear(publish=true) {
    const r=this.r,wasEnabled=Boolean(r.annotationEnabled);
    if(publish)this.snapshotUndo();else{r.annotationUndoStack=[];r.annotationRedoStack=[];}
    const meta=this.frameMeta();
    const retained=new Set(r.playbackAnnotationKeys||[]);
    r.annotationObjects=publish?r.annotationObjects.filter(item=>
      (item.frameIndex!==meta.frameIndex||item.matchIndex!==meta.matchIndex)&&!retained.has(this.annotationKey(item))
    ):[];
    r.playbackAnnotationKeys=[];
    if(!publish)r.remoteAnnotationsByUid={};
    // Reset transient state so stale routes or an active analysis tool cannot stick.
    this.draft=null;this.passLaneSnapshot=null;this.selectedId=null;
    r.annotationDrawing=false;r.annotationStart=null;r.annotationLast=null;r.annotationShadowTarget=null;
    r.annotationDraft=null;r.annotationSelectedId=null;
    // patch2101: Limpar so apaga anotacoes. Nao mexe em camera/follow/
    // ferramenta/posse: host clicava Limpar e perdia o jogo da tela.
    r.replayPassLines=false;r.replayShotLane=false;
    r.syncReplayAnalysisButtons?.();
    r.applyFrame(r.frameCursor);
    this.render();this.renderList();this.renderTimeline();if(publish)this.publish();
    r.setStatus('Anotações limpas. Ferramentas reiniciadas e câmera seguindo a bola.');
  }
  resetMoves() {
    const r=this.r,meta=this.frameMeta();this.snapshotUndo();
    r.annotationObjects=r.annotationObjects.filter(item=>!((item.type==='move'||item.type==='shadow'||item.type==='ghost')&&item.frameIndex===meta.frameIndex&&item.matchIndex===meta.matchIndex));
    r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();this.publish();
  }
  resetTargetPosition(target) {
    if(!target)return;const r=this.r,id=String(target.replayId),meta=this.frameMeta();this.snapshotUndo();
    r.annotationObjects=r.annotationObjects.filter(item=>!(String(item.playerId)===id&&Number(item.matchIndex)===meta.matchIndex&&Number(item.frameIndex)===meta.frameIndex&&(item.type==='move'||item.type==='ghost')));
    target.el?.classList.remove('replay-proposed-active');r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();this.publish();
    r.setStatus('Posição original restaurada: '+(target.name||'Bola')+'.');
  }
  setPlannedPlayUi(playing) {
    const play=document.getElementById('replayPlayPlanBtn'),stop=document.getElementById('replayStopPlanBtn');
    if(play)play.hidden=Boolean(playing);if(stop)stop.hidden=!playing;
  }
  playPlannedPlay() {
    const r=this.r;this.stopPlannedPlay({restore:true,silent:true});
    const players=[...(r.replayPlayers||[]),...(r.ballPlayer?[r.ballPlayer]:[])];
    const objects=this.visibleObjects().filter(item=>['move','line','arrow','stroke','pass','kick'].includes(item.type)&&(item.attachedPlayerId||(['move','pass','kick'].includes(item.type)&&item.playerId!=null)))
      .slice().sort((a,b)=>(Number(a.stepIndex)||1)-(Number(b.stepIndex)||1)||Number(a.createdAt||0)-Number(b.createdAt||0));
    const ball=players.find(player=>player.isBall),frame=r.frames[r.frameCursor]||{};
    const roster=players.filter(player=>!player.isBall&&!player.el?.hidden).map(player=>{const p=this.targetWorld(player);return{id:String(player.replayId),name:player.name,team:player.team,x:p.x,y:p.y,radius:Number(player.radiusUnits)||15};});
    const ballPoint=ball?this.targetWorld(ball,true):{x:0,y:0};
    const carrier=findReplayBallCarrier(roster,ballPoint,{kicks:r.analysis?.kicks,matchIndex:Number(frame.matchIndex)||0,tick:Number(frame.tick)||0,maxKickAge:120,ballRadius:Number(ball?.radiusUnits)||10,contactPadding:8});
    let carrierId=carrier?.player?.id==null?null:String(carrier.player.id);
    if(ball){
      const nearest=roster.map(player=>({...player,distance:Math.hypot(player.x-ballPoint.x,player.y-ballPoint.y)})).sort((a,b)=>a.distance-b.distance)[0];
      // Physical contact takes precedence over stale kick history: when a player
      // is actually touching the ball, that player is the carrier for this move.
      const contactDistance=(Number(ball.radiusUnits)||10)+(Number(nearest?.radius)||15)+8;
      if(nearest&&nearest.distance<=contactDistance)carrierId=String(nearest.id);
    }
    const stageMap=new Map(),plannedEnds=new Map(),targetsById=new Map(players.map(player=>[String(player.replayId),player]));
    const originals=players.filter(player=>player&&!player.el?.hidden).map(player=>({id:String(player.replayId),x:player.x,y:player.y,worldPosition:this.targetWorld(player,true)}));
    for(const object of objects){
      const targetId=String(object.attachedPlayerId??object.playerId),target=targetsById.get(targetId);if(!target||target.el?.hidden)continue;
      const rawPoints=this.pathPoints(object);if(rawPoints.length<2)continue;
      const stageIndex=Math.max(1,Math.min(30,Number(object.stepIndex)||1)),duration=Math.max(500,Math.min(10000,Number(object.stageDurationMs)||Number(r.replayStageDurationMs)||2000));
      if(!stageMap.has(stageIndex))stageMap.set(stageIndex,{index:stageIndex,duration,paths:new Map(),objects:[]});
      const stage=stageMap.get(stageIndex);stage.duration=Math.max(stage.duration,duration);stage.objects.push(object);
      const points=rawPoints.map(value=>({x:Number(value.x),y:Number(value.y)}));let path=stage.paths.get(targetId);
      if(!path){points[0]={...(plannedEnds.get(targetId)||this.targetWorld(target,true))};path={target,points};stage.paths.set(targetId,path);}
      else{points[0]={...path.points[path.points.length-1]};path.points.push(...points.slice(1));}
      plannedEnds.set(targetId,path.points[path.points.length-1]);
      if(object.type==='move'&&carrierId===targetId&&ball){
        const ballId=String(ball.replayId),ballStart=plannedEnds.get(ballId)||this.targetWorld(ball,true);
        const offset={x:ballStart.x-path.points[0].x,y:ballStart.y-path.points[0].y};
        const ballPoints=path.points.map(point=>({x:point.x+offset.x,y:point.y+offset.y}));
        let ballPath=stage.paths.get(ballId);
        if(!ballPath){ballPath={target:ball,points:[{...ballStart},...ballPoints.slice(1)]};stage.paths.set(ballId,ballPath);}else ballPath.points.push(...ballPoints.slice(1));
        plannedEnds.set(ballId,ballPath.points[ballPath.points.length-1]);
      }
    }
    const stages=Array.from(stageMap.values()).sort((a,b)=>a.index-b.index).map(stage=>({...stage,paths:Array.from(stage.paths.values())})).filter(stage=>stage.paths.length);
    if(!stages.length){r.setStatus('Crie ações nas etapas usando Mover, Bola, Passe ou Chute.');return;}
    const pointAt=(points,progress)=>{
      const lengths=[];let total=0;for(let i=1;i<points.length;i++){const length=Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y);lengths.push(length);total+=length;}
      if(total<1e-6)return points[points.length-1];let remaining=total*Math.max(0,Math.min(1,progress));
      for(let i=0;i<lengths.length;i++){if(remaining<=lengths[i]||i===lengths.length-1){const t=lengths[i]?remaining/lengths[i]:1;return{x:points[i].x+(points[i+1].x-points[i].x)*t,y:points[i].y+(points[i+1].y-points[i].y)*t};}remaining-=lengths[i];}
      return points[points.length-1];
    };
    const setPosition=(target,point)=>{const p=r.toBoardPosition(point.x,point.y);target.x=p.x;target.y=p.y;target.worldPosition={...point};target.el?.classList.add('replay-proposed-active');};
    const total=stages.reduce((sum,stage)=>sum+stage.duration,0),state={stages,originals,startTime:0,handle:null,completed:false,activeStage:1,totalDurationMs:total,applyAt:null};
    state.applyAt=elapsedMs=>{
      const elapsed=Math.max(0,Math.min(total,Number(elapsedMs)||0)),positions=new Map();originals.forEach(saved=>positions.set(saved.id,{...saved.worldPosition}));
      let remaining=elapsed,activeIndex=0;
      while(activeIndex<stages.length&&remaining>=stages[activeIndex].duration){stages[activeIndex].paths.forEach(path=>positions.set(String(path.target.replayId),{...path.points[path.points.length-1]}));remaining-=stages[activeIndex].duration;activeIndex++;}
      if(activeIndex<stages.length){const stage=stages[activeIndex],progress=Math.max(0,Math.min(1,remaining/stage.duration)),eased=progress*progress*(3-2*progress);stage.paths.forEach(path=>positions.set(String(path.target.replayId),pointAt(path.points,eased)));}
      positions.forEach((point,id)=>{const target=targetsById.get(id);if(target)setPosition(target,point);});
      state.activeStage=Math.min(activeIndex+1,stages.length);state.completed=elapsed>=total;state.elapsed=elapsed;return{activeStage:state.activeStage,stageIndex:Math.min(activeIndex,stages.length-1),elapsed,total,completed:state.completed};
    };
    this.plannedPlay=state;this.setPlannedPlayUi(true);r.updateReplayCaptureUi?.();
    const animate=now=>{if(this.plannedPlay!==state)return;if(!state.startTime)state.startTime=now;const elapsed=Math.max(0,now-state.startTime);this.renderPlannedPlayAt(elapsed);
      if(elapsed<total)state.handle=requestAnimationFrame(animate);else{this.renderPlannedPlayAt(total);state.handle=null;state.completed=true;this.setPlannedPlayUi(true);r.updateReplayCaptureUi?.();r.setStatus('Jogada concluída: '+stages.length+' etapa(s). A bola acompanha o portador e viaja nos passes e chutes.');}};
    this.plannedPlay.handle=requestAnimationFrame(animate);
    r.setStatus('Reproduzindo '+stages.length+' etapa(s), em sequência. Duração padrão de cada etapa: 2 s.');
  }
  renderPlannedPlayAt(elapsedMs) {
    const state=this.plannedPlay;if(!state?.applyAt)return null;
    const result=state.applyAt(elapsedMs);this.r.placeReplayPlayers();this.render();return result;
  }
  stopPlannedPlay({restore=true,silent=false}={}) {
    const state=this.plannedPlay;if(!state)return;if(state.handle)cancelAnimationFrame(state.handle);this.plannedPlay=null;
    if(restore){const targets=[...(this.r.replayPlayers||[]),...(this.r.ballPlayer?[this.r.ballPlayer]:[])];
      state.originals.forEach(saved=>{const target=targets.find(player=>String(player.replayId)===saved.id);if(!target)return;target.x=saved.x;target.y=saved.y;target.worldPosition=saved.worldPosition?{...saved.worldPosition}:null;target.el?.classList.remove('replay-proposed-active');});
      this.r.applyFrame?.(this.r.frameCursor);if(!silent)this.r.setStatus('Jogada parada. Posições originais restauradas.');}
    this.setPlannedPlayUi(false);
  }
  deleteSelected() {
    const r=this.r,id=this.selectedId||r.annotationSelectedId;if(!id)return;
    this.snapshotUndo();r.annotationObjects=r.annotationObjects.filter(item=>item.id!==id);
    this.selectedId=null;r.annotationSelectedId=null;r.applyFrame(r.frameCursor);this.renderList();this.renderTimeline();this.publish();
  }
  applyFocus() {
    const r=this.r,focused=new Set(this.visibleObjects().filter(item=>item.type==='focus'&&item.playerId).map(item=>String(item.playerId)));
    [...(r.replayPlayers||[]),...(r.ballPlayer?[r.ballPlayer]:[])].forEach(player=>{
      if(!player?.el)return;const active=focused.has(String(player.replayId));
      player.el.classList.toggle('replay-focus-active',active);player.el.classList.toggle('replay-focus-dim',Boolean(focused.size&&!active));
    });
  }
  restorePosition(player,frameIndex,matchIndex) {
    const stage=Math.max(1,Number(this.r.replayActiveStage)||1);
    const done=this.allObjects().filter(item=>Math.max(1,Number(item.stepIndex)||1)<=stage).sort((a,b)=>(Number(a.stepIndex)||1)-(Number(b.stepIndex)||1));
    return getLatestReplayMove(done,player.replayId,frameIndex,matchIndex);
  }
}
