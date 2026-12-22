import assert from 'node:assert/strict';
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

console.log('Replay geometry transform tests passed.');
