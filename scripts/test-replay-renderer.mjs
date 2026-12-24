import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createReplayViewTransform,
  worldToCanvasPoint,
  worldToNormalizedPosition
} from '../src/replay/render/geometry.js';

// Landscape board: same uniform scale must drive stadium, players and ball.
const wide = createReplayViewTransform(1600, 900, 420, 200, 12);
assert.equal(wide.scale, Math.min(1576 / 840, 876 / 400));
assert.deepEqual(worldToNormalizedPosition(0, 0, wide), { x: 0.5, y: 0.5 });
const rightTouchline = worldToCanvasPoint(420, 0, wide);
const normalizedRight = worldToNormalizedPosition(420, 0, wide);
assert.equal(normalizedRight.x, rightTouchline.x / 1600);
assert.equal(normalizedRight.y, rightTouchline.y / 900);
assert.ok(normalizedRight.x < 1, 'stadium world edge must retain the 12px inset');
const focused = createReplayViewTransform(1600, 900, 420, 200, 12, 1, 100, -40);
assert.ok(Math.abs(focused.originX + 100 * focused.scale - 800) < 0.0001,
  'the selected camera target must stay horizontally centered');
assert.ok(Math.abs(focused.originY - 40 * focused.scale - 450) < 0.0001,
  'the selected camera target must stay vertically centered');
const zoomed = createReplayViewTransform(1600, 900, 420, 200, 12, 1.5);
assert.equal(zoomed.zoom, 1.5);
assert.equal(zoomed.scale, wide.scale * 1.5, 'camera zoom must preserve the same uniform scale');
const bottomRight = worldToNormalizedPosition(420, 200, wide);
assert.ok(bottomRight.y > 0.5, 'positive HaxBall Y must use the same field transform');

// A tall board letterboxes horizontally, rather than stretching player X coordinates.
const tall = createReplayViewTransform(900, 1600, 420, 200, 12);
assert.equal(tall.scale, Math.min(876 / 840, 1576 / 400));
const topRight = worldToNormalizedPosition(420, 200, tall);
assert.ok(topRight.x < 1 && topRight.y < 1, 'field edge must stay inside the letterboxed field');

// Objects outside the playable rectangle are not pinned to an arbitrary 3.5% edge.
// They follow the same world transform and are naturally clipped by the board viewport.
const ballOut = worldToNormalizedPosition(500, 0, wide);
assert.ok(ballOut.x > normalizedRight.x, 'out-of-field ball position must remain beyond the touchline');
assert.ok(ballOut.x > 1, 'out-of-view positions are not silently clamped to a fake point');

const app = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const analyzer = readFileSync(new URL('../src/replay/core/analyze.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../src/replay/replay.worker.js', import.meta.url), 'utf8');
const annotationController = readFileSync(new URL('../src/replay/annotations/controller.js', import.meta.url), 'utf8');
const annotationModel = readFileSync(new URL('../src/replay/annotations/model.js', import.meta.url), 'utf8');
const annotationStorage = readFileSync(new URL('../src/replay/annotations/storage.js', import.meta.url), 'utf8');
const collaboration = readFileSync(new URL('../src/collaboration/rooms.js', import.meta.url), 'utf8');

assert.match(app, /worldToNormalizedPosition\(x,y,this\.viewTransform\)/,
  'moving objects must use the exact same transform as the stadium canvas');
assert.match(app, /bg\.type==='hockey'\?'#555555':'#718C5A'/,
  'default grass and hockey surface colors must match the Replay Analyzer');
assert.match(app, /const stroke=this\.replayColor\(segment\.color\);if\(!stroke\)return;/,
  'transparent stadium segments must stay invisible');
assert.match(app, /this\.replayBoard\.classList\.add\('replay-active'\)/,
  'replay must activate its own visual layer order without changing the tactical board');
assert.match(app, /this\.replayBoard\?\.classList\.remove\('replay-active'\)/,
  'closing replay must restore only the replay board');
assert.match(app, /this\.replayPlayersLayer\.innerHTML=''/,
  'replay markers must be cleared only from the replay players layer');
assert.match(app, /undoAnnotations\(\)/,
  'replay drawing must support undo');
assert.match(app, /event\.tick-600/,
  'event playback must begin ten seconds before the selected kick, shot or goal');
assert.match(app, /shot_on_goal/,
  'the event list must distinguish shots at goal from ordinary kicks');
assert.match(app, /haxballDiscColor\(frame\.ballColor\)/,
  'the ball must use the recorded HBR2 disc colour');
assert.match(app, /frame\.ballRadius/,
  'the ball must use the recorded HBR2 physical radius');
assert.match(app, /replayShortcutMatches\(event,keys\.zoomIn\)/, 'the configurable zoom-in shortcut must work while the replay is open');
assert.match(app, /replayShortcutMatches\(event,keys\.zoomOut\)/, 'the configurable zoom-out shortcut must work while the replay is open');
assert.match(app, /getMatchOrientation/, 'two periods must be matched by their Red/Blue rosters');
assert.match(app, /connectedMatches\.swap/, 'connected second periods must reverse Red and Blue when sides switch');
assert.match(app, /this\.heatmapMode==='passes'/, 'the map renderer must support pass locations');
assert.match(app, /collectGoalkeeperStats/, 'goalkeepers and possible saves must be estimated from positional data');
assert.match(app, /getAggregatePlayerKey/, 'connected periods must aggregate players with stable IDs or matching nicknames');
assert.match(app, /replayIds:new Set\(\),replayNames:new Set\(\)/, 'player identity aliases must preserve individual heatmaps across the two periods');
assert.match(app, /annotationColor2/, 'replay annotations must support a real second colour');
assert.match(app, /this\.setAnnotationActiveColor\(2\)/, 'the second colour must be independently selectable');
assert.match(app, /worldToNormalizedPosition\(x,y,this\.viewTransform\)/,
  'replay players and proposed positions must use the HaxBall world transform');
assert.match(app, /player\.realWorldPosition=real;player\.worldPosition=world/,
  'the original HBR2 position and the proposed position must remain distinct');
assert.match(app, /this\.annotationController\?\.restorePosition\(player,frameIndex,frameMatchIndex\)/,
  'manual proposals must be restored by both match and frame');
assert.match(annotationController, /frameMeta\(\)/,
  'annotation records must retain their exact replay frame, match and timecode');
assert.match(annotationController, /this\.world\(event\)/,
  'drawing input must be converted from screen coordinates into HaxBall world coordinates');
assert.match(annotationController, /focusShape/,
  'focus annotations must support independent area shapes');
assert.match(annotationController, /r\.annotationMode==='shadow'/,
  'Shadow must remain a separate right-button drag tool');
assert.match(annotationController, /r\.annotationMode==='grab'/,
  'Pegar must remain a separate left-button drag tool');
assert.match(annotationController, /this\.moveTarget\(world\)/,
  'the active marker must follow the pointer in world coordinates');
assert.match(annotationController, /object\.playerName/,
  'Shadow and Pegar annotations must preserve the moved player name');
assert.match(annotationController, /getFrameReplayAnnotations/,
  'only annotations for the selected frame may be rendered');
assert.match(annotationModel, /pointToSegmentDistance/,
  'pass lanes must check opponents between the passer and teammate');
assert.match(annotationModel, /buildReplayPassLanes/,
  'the annotation model must expose free and blocked pass lanes');
assert.match(annotationStorage, /indexedDB\.open/,
  'the gallery must persist data in IndexedDB');
assert.match(annotationStorage, /replay-files/,
  'the original HBR2 must be stored separately from gallery captures');
assert.match(annotationStorage, /fileHash/,
  'multiple saved frames from one replay must reuse a single stored HBR2 file');
assert.match(app, /async saveGalleryCapture\(\)/,
  'Replay must expose a complete frame capture action');
assert.match(app, /async restoreGalleryItem\(id/,
  'a gallery capture must restore the replay and editable annotation state');
assert.match(app, /sendFrameToTacticalBoard\(\)/,
  'Replay must be able to transfer its current positions to the Tactical Board');
assert.match(app, /playTacticalAnimation\(\)/,
  'the Tactical Board must support step-based play animation');
assert.match(app, /createRoomChallenge\(\)/,
  'the room owner must be able to create a what-would-you-do challenge');
assert.match(app, /renderPlayerDossier\(\)/,
  'the selected player must have a detailed event dossier');
assert.match(app, /const assists=\(this\.analysis\.goalTimes\|\|\[\]\)\.flatMap/,
  'the player dossier must list every recorded assist');
assert.match(app, /goal\.assist/,'assist rows must be derived from HBR2 goal metadata');
assert.match(app, /distance<=2/,'assist timecodes must resolve to the recorded assister kick when coordinates exist');
assert.match(app, /assistTimeSource='last-kick'/,'assist timecodes must fall back to the assister last kick when coordinates are absent');
assert.match(app, /assistSource==='goal'/,'assist rows must identify when only the goal timecode is available');
assert.match(app, /setReplayCursorVisibility/,'Replay must support hiding and restoring room cursors');
assert.match(app, /cameraSelect\?cameraSelect\.value:'ball'/,'MP4 export must fall back to following the ball');
assert.match(app, /async exportReplayClip\(options=\{\}\)/,
  'Replay must export MP4 clips using explicit minute:second ranges');
assert.match(app, /async exportReplayClip\(options=\{\}\)[\s\S]*?let output=null;[\s\S]*?output=new Output/,
  'the MP4 Output must be declared inside exportReplayClip before it is used');
assert.doesNotMatch(app, /showSaveFilePicker|createWritable/,
  'MP4 export must use the normal browser download instead of writing directly to a selected folder');
assert.match(app, /link\.download=fileName;link\.type='video\/mp4'/,
  'MP4 export must create a correctly typed download visible in Ctrl+J');
assert.match(app, /renderReplayExportFrame\(canvas,frameCanvas,orientation,showSiteLink,sitePosition\)/,
  'MP4 export must render the selected horizontal or vertical layout with the optional site link');
assert.match(app, /jojoLogoUrl/,'the Replay and browser tab must use the actual JOJOS logo asset');
const exportRenderer=app.slice(app.indexOf('renderReplayExportFrame(canvas,sourceCanvas'),app.indexOf('async loadMp4Encoder()'));
assert.match(exportRenderer, /cropWidth/, 'vertical MP4 must crop the field to fill a 9:16 frame');
assert.doesNotMatch(exportRenderer, /jojoBrandImage|strokeText/, 'MP4 must not add a JOJO watermark or an outlined site URL');
assert.match(app, /if\(showSiteLink\)/,'the site URL must be optional in the MP4');
assert.match(app, /localStorage\.setItem\(storageKey,JSON\.stringify\(pending\)\)/,
  'pending PIX payments must survive a page refresh until their status is confirmed');
assert.match(app, /if\(current\.approved\|\|current\.status==='approved'\)/,
  'the thank-you dialog must only be shown for an approved Mercado Pago payment');
assert.match(collaboration, /getPixDonationStatus\(paymentId\)/,
  'the frontend must query the private payment-status endpoint without exposing credentials');
assert.doesNotMatch(app.slice(app.indexOf('  renderReplayExportFrame('),app.indexOf('  async loadMp4Encoder()')), /replayScoreRed|replayScoreBlue|RED\s+.*BLUE/,
  'the MP4 frame must not show the match scoreboard');
assert.match(app, /this\.followTargetId=exportFollowTarget/,
  'MP4 export must apply the selected free, ball or player camera target');
assert.match(app, /this\.followTargetId=originalFollowTarget/,
  'MP4 export must restore the viewer camera after completing');
assert.match(app, /getPixDonationStatus\(id\)/,
  'PIX status must be checked by the backend after QR creation');
assert.match(app, /if\(current\.approved\|\|current\.status==='approved'\)/,
  'the PIX thank-you must only appear after Mercado Pago reports approved');
assert.match(app, /canvas\.width=orientation==='portrait'\?1080:1280/);
assert.match(app, /canvas\.height=orientation==='portrait'\?1920:720/);
assert.doesNotMatch(app, /context\.fillStyle='rgba\(12,15,20,\.9\)'/,
  'MP4 player names must not have opaque black nameplates');
assert.match(app, /context\.strokeText\(player\.name/,
  'MP4 player names must remain readable using an outline instead of a black bar');
assert.match(app, /if\(panel\)panel\.hidden=false;/,
  'a live room challenge must become visible when it is received');
assert.match(app, /if\(!session\.canDraw\)/,
  'a replay challenge response must require drawing permission');
assert.match(app, /loadMp4Encoder\(\)/,
  'MP4 exporter must try bundled ESM CDN mirrors');
assert.match(app, /exportReplayHighlight\(event\.goalTick\?\?event\.tick,download\)/,
  'goal and assist entries must download the related scoring highlight');
assert.match(app, /saveLocalChallengeResponse\(\)/,
  'what-would-you-do must support a local challenge without a room');
assert.match(app, /O HBR2 só contabiliza passes quando registra uma recepção da mesma equipe/,
  'the dossier must explain that only confirmed same-team receptions count as passes');
assert.doesNotMatch(app, /toques sem passe identificado|possibleMisses/,
  'the dossier must not infer failed passes from unrelated kicks');
assert.match(app, /event\.tick-600/,
  'event playback must begin ten seconds before the selected kick, shot or goal');
assert.match(app, /\.tab\[data-tab="replays"\]\.active/,
  'replay shortcuts must test the actual replay tab instead of a nonexistent element ID');
assert.match(app, /stopImmediatePropagation\(\)/,
  'the Space shortcut must prevent the browser from scrolling the page');
assert.match(app, /createRadialGradient\(x,y,0,x,y,radius\)/,
  'the activity heatmap must render soft radial football-style heat spots');
assert.match(app, /255,218,58,0/,
  'the football heatmap must fade from yellow/orange/red hot spots');
assert.match(app, /const arrowTeam=mode==='team'\?String\(value\):/,
  'team and player heatmaps must use the selected team direction');
assert.match(app, /p=\{x:switched\?-Number\(x\):Number\(x\),y:Number\(y\)\}/,
  'both team and player heatmaps must retain Red-left and Blue-right orientation across halftime');
assert.match(app, /this\.useDefaultUniform/,
  'the replay must support switching to a plain team uniform');
assert.doesNotMatch(app, /loadPublicVideos|loadPublicTutorials|publicVideosList|publicTutorialsList/,
  'removed video/tutorial publishing loaders must not return');
assert.match(app, /searchParams\.append\('parent', window\.location\.hostname\)/,
  'Twitch must allow the current Netlify preview hostname');
assert.match(app, /placeReplayPlayers\(\)\s*\{/,
  'the HBR2 replay renderer must position player and ball markers after every frame update');
assert.match(app, /player\.el\.style\.left=\(player\.x\*rect\.width-player\.size\/2\)\+'px'/,
  'replay player markers must be positioned from normalized HaxBall coordinates');

const replayClassStart = app.indexOf('class HBR2BoardReplay');
const replayClassEnd = app.indexOf('// Inicializar sistema de abas', replayClassStart);
const replayClass = app.slice(replayClassStart, replayClassEnd);
assert.doesNotMatch(replayClass, /\bboard\.(?:style|classList|insertBefore)/,
  'replay renderer must not mutate the Tactical Board element');
const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
assert.equal(vercel.redirects[0].source, '/:path*', 'Vercel redirect must preserve arbitrary paths');
assert.equal(vercel.redirects[0].destination, 'https://haxballboard.netlify.app/:path*', 'Vercel redirect must send paths to the Netlify production site');
assert.equal(vercel.redirects[0].has[0].value, 'tacticalboardhaxball\\.vercel\\.app', 'Vercel redirect must only apply to the intended Vercel hostname');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.match(html, /<iframe class="stream-embed"\s+src="about:blank"/,
  'the Twitch iframe must not load with a stale hard-coded preview parent before its dynamic URL is configured');
assert.doesNotMatch(html, /parent=deploy-preview-4--haxballboard\.netlify\.app/,
  'the Twitch embed must not retain the obsolete deploy-preview-4 parent hostname');
assert.match(html, /id="replayUndoDrawBtn"/,
  'replay drawing toolbar must expose the undo button');
assert.match(html, /Ctrl \+ Z/,
  'the replay shortcut guide must explain undo to users');
assert.match(html, /Ctrl \+ D/,
  'the replay shortcut guide must explain the drawing toggle');
assert.match(html, /Ctrl \+ L/,
  'the replay shortcut guide must explain clearing annotations');
assert.match(html, /\.board-wrap\.replay-active #replayDrawLayer \{ z-index: 1 !important; \}/,
  'replay annotations must remain above the replay stadium and below players');
assert.match(html, /\.board-wrap\.replay-active #replayPlayers \{ z-index: 3 !important; \}/,
  'replay avatars and ball must render above the replay drawing canvas');
assert.match(html, /id="replayConnectMatchesBtn"/, 'the replay must offer linking periods within the same HBR2 file');
assert.match(html, /replay-language-selector/, 'the replay workspace must expose the language picker');
assert.match(html, /id="replayDrawColor2"/, 'replay annotations must expose a second drawing colour');
assert.match(html, /id="replayDrawColor2Label"/, 'the second drawing colour must be selectable');
assert.match(html, /id="replayZoomInBtn"/, 'replay zoom controls must be visible');
assert.match(html, /id="replayBoard"/,
  'the replay must have a board element separate from the tactical board');
assert.match(html, /\.replay-heatmap-canvas \{ position:relative;/,
  'heatmap canvases must remain inside their statistics cards');
assert.match(html, /id="replayHeatmapModeButtons"[\s\S]*?data-heatmap-mode="passes"/, 'the heatmap mode buttons must expose pass locations');
assert.match(html,/id="replayHeatmapPlayerSelect"/,'individual heatmaps must keep a player dropdown');
assert.match(html, /data-replay-event-filter="shot_on_goal"/,
  'the event panel must offer a shot-on-goal filter');
assert.match(html, /data-replay-event-filter="defense"/,
  'the event panel must offer the estimated-defense filter');
assert.match(html, /id="replayDefaultUniformToggle"/,
  'the replay toolbar must expose the standard-uniform option');
assert.match(html, /id="replayImportTopBtn"/, 'Replay import must be available in the upper action bar');
assert.match(html, /id="replayImportBtn"/, 'Replay import must remain available in the shared-room panel');
assert.match(html, /id="replayGoToStatsBtn"/, 'Replay must offer a shortcut to the player statistics');
assert.match(html, /id="replayExportFormat"/, 'MP4 export must let users select horizontal or vertical format');
assert.match(html, /id="replayChallengeOpenBtn"/, 'Replay must expose the challenge launcher');
assert.match(html, /id="replayTimelineLegend"/, 'Replay timeline must explain RED and BLUE goals only');
assert.match(app, /const goals=\(this\.analysis\?\.goalTimes\|\|\[\]\)/,
  'Replay timeline markers must be generated from goals only');
const timelineStart=app.indexOf('  renderTimelineMarkers() {');
const timelineEnd=app.indexOf('  buildReplayEvents() {',timelineStart);
assert.ok(timelineStart>=0&&timelineEnd>timelineStart,'goal-only timeline renderer must exist');
assert.doesNotMatch(app.slice(timelineStart,timelineEnd), /kickPresses|type:'kick'|X pressionado|×/,
  'the Replay timeline must not emit X-pressed markers');
assert.match(html, /class="config-group tactical-topbar"/, 'the main Quadro Tático must use the new top control bar');
assert.match(html, /id="teamSizeSelect"/, 'the Tactical Board must retain team-size selection');
assert.match(html, /id="mapTypeSelect"/, 'the Tactical Board must retain map selection');
assert.match(html, /id="downloadBtn"/, 'the Tactical Board must keep Download PNG in the top bar');
assert.match(html, /id="tipsBtn"/, 'the Tactical Board must keep Dicas in the top bar');
assert.match(html, /tactical-language-selector/, 'the Tactical Board must keep language selection in the top bar');
assert.match(html, /class="tactical-support-bar"/, 'PIX, PayPal, QR generation and Discord must be grouped in the lower support band');
assert.match(html, /id="site-favicon"/, 'the JOJOS logo must be installed in the browser tab');
assert.match(html, /id="drawOnBtn"/, 'the Tactical Board must have one visible drawing toggle');
assert.match(html, /class="qt-mode-draw active" aria-pressed="true">Desenho ativo/, 'the visible drawing toggle must show its active state');
assert.match(html, /id="drawOffBtn"[^>]*hidden/, 'the old separate Desativar desenho button must be hidden');
const tacticalTopbarStart=html.indexOf('class="config-group tactical-topbar"');
const tacticalToolbarStart=html.indexOf('class="toolbar tactical-toolbar-v2"',tacticalTopbarStart);
assert.ok(tacticalTopbarStart>=0&&tacticalToolbarStart>tacticalTopbarStart,'the Tactical Board top bar must precede the drawing toolbar');
const tacticalTopbar=html.slice(tacticalTopbarStart,tacticalToolbarStart);
const supportBarStart=html.indexOf('class="tactical-support-bar"');
const supportBarEnd=html.indexOf('class="toolbar tactical-toolbar-v2"',supportBarStart);
assert.ok(supportBarStart>tacticalTopbarStart&&supportBarStart<tacticalToolbarStart&&supportBarEnd>supportBarStart,'the compact project-support strip must sit below the topbar and above drawing tools');
assert.match(html.slice(supportBarStart,supportBarEnd),/openPixDonationBtn/,'the dynamic PIX QR generator must remain in the Ajude o projeto strip');
assert.doesNotMatch(html, /X pressionado|sinais × indicam o botão X/,
  'the Replay timeline must not show X-pressed markers or a legend entry');
assert.match(html, /id="replayExportFollowTarget"/, 'MP4 popout must allow the user to select a follow target');
assert.match(html, /name="replayExportFormatChoice"/, 'MP4 popout must offer horizontal and vertical choices');
assert.match(html, /id="replayExportShowSiteLink"/, 'MP4 popout must allow hiding the site address');
assert.match(html, /id="pixDonationThanksDialog"/, 'the PIX flow must include a separate thank-you message after payment approval');
assert.match(html, /🅿️[\s\S]*?💜/, 'the payment thank-you must use the requested PIX sign and purple heart');
assert.match(html, /class="openPixDonationBtn qt-qr-action"/, 'the support band must expose the dynamic PIX QR generator');
assert.match(html, /class="config-group tactical-topbar"/, 'the main Tactical Board controls must be reorganized into the new top toolbar');
assert.match(html, /id="grabBoardBtn"/, 'the Tactical Board toolbar must retain Pegar');
assert.match(html, /id="focusBoardBtn"/, 'the Tactical Board toolbar must retain Foco');
assert.match(html, /id="redShadowColorPicker"/, 'the Tactical Board toolbar must retain Shadow Red color');
assert.match(html, /id="blueShadowColorPicker"/, 'the Tactical Board toolbar must retain Shadow Blue color');
assert.match(html, /id="site-favicon"/, 'the JOJOS logo must be installed as the browser tab icon');
assert.doesNotMatch(html, /id="replayClipExport"/, 'MP4 controls must no longer clutter the Replay timeline');
assert.match(html, /#replayScorebar/, 'the scoreboard must be docked in the Replay controls area');
assert.match(html, /id="replayAnnotationMount"/, 'annotation tools must be mounted above the replay board');
assert.match(html, /id="replayEventPagination"/, 'replay events must provide pagination controls');
assert.match(html, /id="replayHotkeysInlineOpenBtn"/,
  'the replay annotation dock must keep the shortcut/help popout');
assert.match(html, /id="replayDownloadHelpBtn"/,
  'the top action bar must show Baixar seu lance');
assert.doesNotMatch(html, /id="replayHotkeysTopBtn"/,
  'the top action bar must not duplicate the replay shortcut guide');
assert.match(html, /replay-player-heatmap-card[\s\S]*?id="replayPlayerHeatmap"/,
  'the individual heatmap must live directly under the player tables');
assert.match(html, /data-replay-i18n="teamRed">◀ RED TEAM/,
  'the HaxBall Red team must be labelled on the left');
assert.match(html, /data-replay-i18n="teamBlue">BLUE TEAM ▶/,
  'the HaxBall Blue team must be labelled on the right');
assert.match(html, /<h3><span data-replay-i18n="teamHeatmapTitle">Mapa de calor do time<\/span>[\s\S]*?data-heatmap-team="red"/,
  'changing the replay language must preserve the Red/Blue heatmap selector buttons');
assert.match(html, /data-replay-tool="shadow"/,
  'the replay drawing bar must expose the Shadow mode');
assert.match(html, /data-replay-tool="grab"/,
  'the replay drawing bar must expose the Mover mode');
assert.match(html, /data-replay-tool="focus"/,
  'the replay drawing bar must expose the Foco mode');
assert.match(html, /Modo Mover: arraste jogador\/bola; botão direito restaura a posição original/,
  'the replay help popout must explain left-drag and right-click reset for Mover');
assert.match(html, /Adicione vários focos no mesmo frame/,
  'the replay help popout must explain multiple editable focus areas');
assert.match(html, /id="replayHotkeysInlineOpenBtn"/,
  'the Replay shortcuts summary must open the explanatory popout');
assert.match(html, /replay-hotkey-group replay-help-wide/,
  'the help popout must explain Replay action buttons, not only keyboard shortcuts');
assert.match(html, /Arraste jogador ou bola para marcar origem e destino.*botão direito apaga a marcação sob o cursor/,
  'the Shadow help must explain left-drag, own-line adjustment and right-click deletion');

assert.ok(app.includes('https://raw.githubusercontent.com/haxball-stadium-editor/haxball-stadium-editor.github.io/v2.11/'),
  'grass and hockey must load the same tile assets used by the Replay Analyzer');
assert.ok(app.includes("'+type+'tile.png"), 'the tile type must select grass or hockey texture');
assert.match(app, /image\.crossOrigin='anonymous'/,
  'external stadium tiles must set anonymous CORS before loading');
assert.match(app, /drawReplayAvatar\(player\)/,
  'player markers must render their recorded HaxBall jersey/avatar');
assert.match(app, /avatarOverride/,
  'custom avatar strings from the recording must reach the marker renderer');
assert.match(analyzer, /teamColors:\s*colors\s*\?/,
  'player-specific default team colors must survive replay analysis');
assert.match(worker, /passes: shotCollector\.passes/, 'pass positions must be returned from replay analysis');
assert.match(analyzer, /avatarOverride:\s*p\.Jd/,
  'player avatar overrides must survive replay analysis');

assert.match(app, /kickPresses/, 'Replay must visualize X presses even without ball contact');
assert.match(app, /replayFollowTarget/, 'Replay must offer a selectable camera-follow target');
assert.match(app, /const cameraChanged=this\.updateCameraTransform\(frameIndex\);\s*if\(cameraChanged&&this\.stadiumCanvas\)this\.renderStadium\(\);/,
  'the field must be repainted with the same moving camera transform as the ball and players');
assert.match(app, /if\(!this\.viewTransform\|\|this\.viewTransform\.width!==width\|\|this\.viewTransform\.height!==height\)this\.updateCameraTransform\(this\.frameCursor\);/,
  'rendering the stadium must preserve the selected follow-camera transform instead of resetting to free view');
assert.match(app, /this\.eventPageSize=15/, 'Replay events must be paginated 15 items per page');
assert.match(app, /visible\.slice\(this\.eventPage\*pageSize,\(this\.eventPage\+1\)\*pageSize\)/,
  'only the selected page of replay events may be displayed');
assert.match(app, /layoutReplayNameTags/, 'Replay name labels must avoid overlapping player discs and labels');
console.log('Replay geometry and avatar integration tests passed.');
