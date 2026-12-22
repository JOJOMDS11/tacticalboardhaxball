import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8')).rules;
const room = rules.rooms.$room;
const client = readFileSync(new URL('../src/collaboration/firebase-rooms.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../main.js', import.meta.url), 'utf8');

assert.equal(rules['.read'], false, 'root reads must be denied');
assert.equal(rules['.write'], false, 'root writes must be denied');
assert.match(room.meta['.write'], /auth\.uid/);
assert.match(room.meta['.write'], /expiresAt/);
assert.match(room.members['.read'], /members/);
assert.match(room.members.$uid['.write'], /auth\.uid == \$uid/, 'a member may only create/update their own member record');
assert.match(room.presence.$uid['.write'], /auth\.uid == \$uid/, 'presence is owner-write only');
assert.match(room.drawings.$uid['.write'], /auth\.uid == \$uid/, 'each participant owns their drawing layer');
assert.match(room.chat.$message['.write'], /!data\.exists\(\)/, 'chat is append-only from clients');
assert.match(room.chat.$message['.validate'], /length <= 500/, 'chat message length is bounded');
assert.ok(room.chat.$message['.write'].includes("newData.child('name').val() == root.child('rooms').child($room).child('members').child(auth.uid).child('name').val()"), 'chat sender name must match the member profile');
assert.match(room.chat['.validate'], /<= 200/, 'chat entries per room must be bounded');
assert.equal(room.replay.state.closed['.validate'], 'newData.isBoolean()', 'remote replay close must be validated as a boolean');
assert.match(room.state['.write'], /members/, 'board state requires room membership');
assert.match(room.state.config['.validate'], /hasChildren/, 'board config must have a bounded schema');
assert.match(room.state.config.updatedBy['.validate'], /auth\.uid/, 'config updates must be attributed to the signed-in member');
assert.match(room.state.settings.updatedBy['.validate'], /auth\.uid/, 'settings updates must be attributed to the signed-in member');
assert.match(room.state.players.$player.x['.validate'], /<= 1/, 'player x coordinates must be normalized');
assert.match(room.state.players.$player.y['.validate'], /<= 1/, 'player y coordinates must be normalized');
assert.match(room.state.players['.validate'], /<= 24/, 'the board state must be capped at 24 players');
assert.equal(room.state['$other']['.validate'], false, 'unknown board state branches must be rejected');
assert.match(room.state.players.$player.team['.validate'], /spectator/, 'player teams must be restricted to supported values');
assert.equal(room.state.players.$player['$other']['.validate'], false, 'unexpected player fields must be rejected');
assert.match(room.replay.file['.validate'], /1800000/, 'shared replay size is bounded');
assert.match(client, /signInAnonymously/, 'client must authenticate before database access');
assert.match(client, /onDisconnect/, 'presence must be removed on disconnect');
assert.match(client, /runTransaction/, 'player updates must be transaction-based');
assert.match(client, /async publishSettings/, 'settings updates must not republish stale player positions');
assert.match(app, /roomSession\.publishSettings/, 'appearance controls must use the settings-only publisher');
assert.match(client, /limitToLast\(60\)/, 'chat listener must be bounded');
const leaveCode = client.slice(client.indexOf('async leave()'), client.indexOf('async function joinInternal'));
assert.ok(leaveCode.indexOf("presence/' + this.uid") < leaveCode.indexOf("members/' + this.uid"),
  'presence must be removed before deleting the member record');
assert.match(app, /roomSession\.publishPlayer/, 'player positions must be published');
assert.match(app, /roomSession\.publishDrawing/, 'participant drawings must be published');
assert.match(app, /roomSession\.publishReplayState/, 'replay playback must be synchronized');

console.log('Room security and integration checks passed.');
