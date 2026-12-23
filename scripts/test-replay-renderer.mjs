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
assert.match(app, /event\.key==='1'/, '1 must zoom in while the replay is open');
assert.match(app, /event\.key==='2'/, '2 must zoom out while the replay is open');
assert.match(app, /getMatchOrientation/, 'two periods must be matched by their Red/Blue rosters');
assert.match(app, /connectedMatches\.swap/, 'connected second periods must reverse Red and Blue when sides switch');
assert.match(app, /this\.heatmapMode==='passes'/, 'the map renderer must support pass locations');
assert.match(app, /collectGoalkeeperStats/, 'goalkeepers and possible saves must be estimated from positional data');
assert.match(app, /getAggregatePlayerKey/, 'connected periods must aggregate players with stable IDs or matching nicknames');
assert.match(app, /replayIds:new Set\(\),replayNames:new Set\(\)/, 'player identity aliases must preserve individual heatmaps across the two periods');
assert.match(app, /annotationColor2/, 'replay annotations must support a real second colour');
assert.match(app, /this\.setAnnotationActiveColor\(2\)/, 'the second colour must be independently selectable');
assert.match(app, /event\.clientX-rect\.left\)\/zoom/, 'drawing input must compensate for camera zoom');
assert.match(app, /player\.jojoScore\.toFixed\(1\)\+' \/ 10'/,
  'player performance rating must use a 1–10 scale without an explanatory footnote');
assert.match(app, /this\.manualMvpPlayerId/,
  'replay analysis must allow the user to override the suggested MVP');
assert.match(app, /this\.estimatedSaveEvents\.push/,
  'goalkeeper interventions must be exposed as estimated defense events');
assert.match(app, /goal\.assist\.shot/,
  'goal maps must include the recorded origin of an assist when available');
assert.match(app, /assistName&&include\(matchIndex,logicalSide,null,assistName\)/,
  'an assisting player must see their contribution in the individual goal map');
assert.match(app, /event\.button!==\(shadowMode\?2:0\)/,
  'Shadow must use right-drag and Pegar must use left-drag, matching the selected tool');
assert.match(app, /\[\.\.\.\(this\.replayPlayers\|\|\[\]\),this\.ballPlayer\]/,
  'Replay Shadow must let users drag both players and the ball');
assert.match(app, /this\.moveReplayShadowTarget\(point\)/,
  'the selected replay marker must actually follow the drag pointer');
assert.match(app, /drawReplayShadowAnnotation\(this\.annotationShadowTarget,this\.annotationStart,end,true\)/,
  'the dragged replay marker must show both origin and destination ghosts while moving');
assert.match(app, /drawReplayShadowAnnotation\(this\.annotationShadowTarget,start,end,false\)/,
  'the completed Shadow drag must keep both endpoint shadows and its trail on the annotation layer');
assert.match(app, /drawGhost\(start,\.46\)[\s\S]*drawGhost\(end,\.34\)/,
  'a completed Shadow must leave semitransparent copies at both the starting and ending positions');
assert.match(app, /annotationMode==='grab'/,
  'Pegar must be a distinct left-drag tool instead of reusing Shadow right-drag');
assert.match(app, /manualMarkerPositions\.set\(String\(target\.replayId\)/,
  'Pegar must keep the selected object active at its manually placed position');
assert.match(app, /manualMarkerPositions\.get\(player\.replayId\)/,
  'the current-frame player position must survive redraws and zoom changes');
assert.match(app, /manualMarkerPositions\.get\('ball'\)/,
  'the current-frame ball position must survive redraws and zoom changes');
assert.match(app, /event\.key\.toLowerCase\(\)==='p'/,
  'P must activate or deactivate Pegar');
assert.match(app, /event\.key\.toLowerCase\(\)==='f'/,
  'F must activate or deactivate Foco');
assert.match(app, /setReplayFocus\(target\)/,
  'Foco must select a player or ball and spotlight it');
assert.doesNotMatch(app.slice(app.indexOf('drawReplayShadowAnnotation(player,start,end,preview=false)'), app.indexOf('startAnnotation(event)', app.indexOf('drawReplayShadowAnnotation(player,start,end,preview=false)'))), /Math\.atan2/,
  'Replay Shadow should match the Tactical Board ghost trail, not draw an arrow');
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
assert.match(app, /if \(!container\) return;/,
  'legacy content loaders must tolerate removed video/tutorial containers');
assert.match(app, /searchParams\.append\('parent', window\.location\.hostname\)/,
  'Twitch must allow the current Netlify preview hostname');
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
assert.match(html, /data-heatmap-mode="passes"/, 'the heatmap menu must expose pass locations');
assert.match(html, /data-replay-event-filter="shot_on_goal"/,
  'the event panel must offer a shot-on-goal filter');
assert.match(html, /data-replay-event-filter="defense"/,
  'the event panel must offer the estimated-defense filter');
assert.match(html, /id="replayDefaultUniformToggle"/,
  'the replay toolbar must expose the standard-uniform option');
assert.match(html, /id="replayHotkeysTopBtn"/,
  'the replay toolbar must provide direct access to the full hotkey guide');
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
  'the replay drawing bar must expose the Pegar mode');
assert.match(html, /data-replay-tool="focus"/,
  'the replay drawing bar must expose the Foco mode');
assert.match(html, /Modo Pegar: reposicionar jogador ou bola/,
  'the replay help popout must explain how Pegar works');
assert.match(html, /Modo Foco: destacar um objeto/,
  'the replay help popout must explain how Foco works');
assert.match(html, /id="replayHotkeysInlineOpenBtn"/,
  'the Replay shortcuts summary must open the explanatory popout');
assert.match(html, /replay-hotkey-group replay-help-wide/,
  'the help popout must explain Replay action buttons, not only keyboard shortcuts');
assert.match(html, /jogador OU sobre a bola/,
  'the Shadow help must explicitly explain the right-button drag on players and ball');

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

console.log('Replay geometry and avatar integration tests passed.');
