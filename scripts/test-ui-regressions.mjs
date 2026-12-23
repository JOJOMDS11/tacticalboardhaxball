import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const main=readFileSync(new URL('../main.js',import.meta.url),'utf8');
const annotations=readFileSync(new URL('../src/replay/annotations/controller.js',import.meta.url),'utf8');

assert.match(html,/\.tactical-support-bar\{[^}]*flex-direction:column[^}]*justify-content:center/,'donations and Discord must share a centered layout');
assert.match(html,/id="replayQuickDrawColor"/,'quick color 1 must be available beside the replay field');
assert.match(html,/id="replayQuickDrawColor2"/,'quick color 2 must be available beside the replay field');
assert.match(html,/id="replayPauseOnBoardClickToggle"/,'pause-on-click must be a user option');
assert.match(main,/this\.pauseOnBoardClick=false/,'pause-on-click must default to off');
assert.match(main,/if\(this\.isPlaying&&this\.pauseOnBoardClick\)this\.pause\(\)/,'field clicks must respect the pause option');
assert.match(annotations,/if\(r\.pauseOnBoardClick\)r\.pause\(\);\s*this\.snapshotUndo\(\);\s*r\.annotationShadowTarget=target/,'Shadow/Pegar must create an undo snapshot before editing');
assert.match(annotations,/deleteAtPointer\(\)/,'the annotation controller must delete the item under the cursor');
assert.match(main,/this\.annotationController\?\.deleteAtPointer\(\)/,'Delete must use the under-cursor deletion path');
assert.match(html,/id="replayHeatmapModeSelect"/,'heatmaps must be selected through one mode selector');
assert.match(html,/id="replayHeatmapPlayerSelect"/,'individual heatmaps must expose a player selector');
assert.doesNotMatch(html,/data-heatmap-mode="(?:movement|goals|shots|kicks|passes)"/,'five map modes must not be rendered as simultaneous buttons');
assert.match(html,/id="replayExportPreview"/,'the download popout must show the rendered video preview');
assert.match(main,/renderReplayExportPreview\(\)/,'the preview must refresh from the UI');
const renderer=main.slice(main.indexOf('renderReplayExportFrame(canvas,sourceCanvas'),main.indexOf('async loadMp4Encoder()'));
assert.match(renderer,/cropWidth/,'vertical export must crop the source field to a 9:16 viewport');
assert.match(renderer,/sitePosition/,'the URL must support corner positioning');
assert.doesNotMatch(renderer,/jojoBrandImage|strokeText/,'MP4 must not include a JOJO watermark or outlined site URL');
const moveRenderer=annotations.slice(annotations.indexOf("if(object.type==='move'||object.type==='shadow')"),annotations.indexOf("if(object.type==='focus')"));
assert.doesNotMatch(moveRenderer,/fillText\(object\.playerName|strokeText\(object\.playerName/,'Pegar and Shadow must not duplicate the live player name');
console.log('UI regression checks passed.');
