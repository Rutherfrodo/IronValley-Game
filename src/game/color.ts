export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface RGBA extends RGB {
  a: number; // 0..255
}

export function rgb(r: number, g: number, b: number): RGBA {
  return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a: 255 };
}

export function argb(a: number, r: number, g: number, b: number): RGBA {
  return { r: clampByte(r), g: clampByte(g), b: clampByte(b), a: clampByte(a) };
}

export function clampByte(v: number): number {
  const n = v | 0;
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

export function cssColor(c: RGBA): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${(c.a / 255).toFixed(3)})`;
}

export function cssArgb(a: number, r: number, g: number, b: number): string {
  return `rgba(${clampByte(r)}, ${clampByte(g)}, ${clampByte(b)}, ${(clampByte(a) / 255).toFixed(3)})`;
}

export function cssWithAlpha(c: RGBA, a: number): string {
  return `rgba(${c.r}, ${c.g}, ${c.b}, ${(clampByte(a) / 255).toFixed(3)})`;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function drawRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawOvalPath(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  right: number,
  bottom: number
): void {
  const cx = (left + right) * 0.5;
  const cy = (top + bottom) * 0.5;
  const rx = Math.max(0, (right - left) * 0.5);
  const ry = Math.max(0, (bottom - top) * 0.5);
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
}

/**
 * Matches Android Canvas.drawArc(oval, startAngleDeg, sweepAngleDeg, useCenter)
 * with clockwise positive angles starting at 3 o'clock.
 */
export function drawAndroidArc(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  right: number,
  bottom: number,
  startDeg: number,
  sweepDeg: number,
  useCenter: boolean
): void {
  const cx = (left + right) * 0.5;
  const cy = (top + bottom) * 0.5;
  const rx = Math.max(0.001, (right - left) * 0.5);
  const ry = Math.max(0.001, (bottom - top) * 0.5);
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = ((startDeg + sweepDeg) * Math.PI) / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  ctx.beginPath();
  if (useCenter) ctx.moveTo(0, 0);
  ctx.arc(0, 0, 1, startRad, endRad, sweepDeg < 0);
  if (useCenter) ctx.closePath();
  ctx.restore();
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function makeRect(left = 0, top = 0, right = 0, bottom = 0): Rect {
  return { left, top, right, bottom };
}

export function setRect(r: Rect, left: number, top: number, right: number, bottom: number): void {
  r.left = left;
  r.top = top;
  r.right = right;
  r.bottom = bottom;
}

export function rectWidth(r: Rect): number {
  return r.right - r.left;
}

export function rectHeight(r: Rect): number {
  return r.bottom - r.top;
}

export function rectCenterX(r: Rect): number {
  return (r.left + r.right) * 0.5;
}

export function rectCenterY(r: Rect): number {
  return (r.top + r.bottom) * 0.5;
}

export function rectContains(r: Rect, x: number, y: number): boolean {
  return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
}
