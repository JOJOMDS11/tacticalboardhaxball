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
assert.match(room.state['.write'], /members/, 'board state requires room membership');
assert.match(room.replay.file['.validate'], /1800000/, 'shared replay size is bounded');
assert.match(client, /signInAnonymously/, 'client must authenticate before database access');
assert.match(client, /onDisconnect/, 'presence must be removed on disconnect');
assert.match(client, /runTransaction/, 'player updates must be transaction-based');
assert.match(client, /limitToLast\(60\)/, 'chat listener must be bounded');
assert.match(app, /roomSession\.publishPlayer/, 'player positions must be published');
assert.match(app, /roomSession\.publishDrawing/, 'participant drawings must be published');
assert.match(app, /roomSession\.publishReplayState/, 'replay playback must be synchronized');

console.log('Room security and integration checks passed.');
