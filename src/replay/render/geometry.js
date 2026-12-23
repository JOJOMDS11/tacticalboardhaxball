// Single source of truth for the replay field and every moving object.
// Stadium coordinates are world units centered at (0, 0). The same uniform
// scale/letterboxing is used by the field, players and ball.
export function createReplayViewTransform(width, height, halfX, halfY, padding = 12, zoom = 1, focusX = 0, focusY = 0) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const hx = Math.max(1, Math.abs(Number(halfX) || 420));
  const hy = Math.max(1, Math.abs(Number(halfY) || 200));
  const inset = Math.max(0, Math.min(Number(padding) || 0, Math.min(w, h) / 4));
  const zoomFactor = Math.max(0.5, Math.min(3, Number(zoom) || 1));
  const fitScale = Math.min((w - inset * 2) / (hx * 2), (h - inset * 2) / (hy * 2));
  const scale = Math.max(0.001, fitScale * zoomFactor);
  return Object.freeze({
    width: w,
    height: h,
    halfX: hx,
    halfY: hy,
    scale,
    zoom: zoomFactor,
    originX: w / 2 - (Number.isFinite(Number(focusX)) ? Number(focusX) : 0) * scale,
    originY: h / 2 - (Number.isFinite(Number(focusY)) ? Number(focusY) : 0) * scale
  });
}

export function worldToCanvasPoint(x, y, transform) {
  if (!transform) throw new TypeError('Replay view transform is required');
  const worldX = Number(x);
  const worldY = Number(y);
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    throw new TypeError('Replay coordinates must be finite numbers');
  }
  return {
    x: transform.originX + worldX * transform.scale,
    y: transform.originY + worldY * transform.scale
  };
}

export function worldToNormalizedPosition(x, y, transform) {
  const point = worldToCanvasPoint(x, y, transform);
  return { x: point.x / transform.width, y: point.y / transform.height };
}
