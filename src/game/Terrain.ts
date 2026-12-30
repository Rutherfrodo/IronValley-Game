import { RGBA, argb, clamp, clampByte, cssColor, cssWithAlpha, drawAndroidArc } from './color';
import { BiomeTheme } from './GameModels';

export class Terrain {
  readonly width: number;
  readonly height: number;
  readonly theme: BiomeTheme;
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly solid: Uint8Array; // 0=air, 1=earth, 2=ice

  constructor(width: number, height: number, theme: BiomeTheme) {
    this.width = width;
    this.height = height;
    this.theme = theme;
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D context for terrain canvas');
    }
    this.ctx = ctx;
    this.solid = new Uint8Array(width * height);
    this.generate();
  }

  private generate(): void {
    const { width, height, theme, solid } = this;
    const baseLine = height * 0.61;
    const p1 = Math.random() * 6.28;
    const p2 = Math.random() * 6.28;
    const p3 = Math.random() * 6.28;
    const p4 = Math.random() * 6.28;
    const f1 = (1.6 + Math.random() * 1.4) * (width / 1600);
    const f2 = (3.4 + Math.random() * 2.2) * (width / 1600);
    const f3 = (7.2 + Math.random() * 3.0) * (width / 1600);
    const f4 = (15 + Math.random() * 6) * (width / 1600);

    const surfaceY = new Int32Array(width);
    const minY = Math.floor(height * 0.30);
    const maxY = Math.floor(height * 0.84);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const edgeLift = (1 - Math.max(0.05, Math.sin(u * Math.PI))) * height * 0.05;
      const h =
        baseLine +
        Math.sin(u * f1 * Math.PI * 2 + p1) * (height * 0.13) +
        Math.sin(u * f2 * Math.PI * 2 + p2) * (height * 0.07) +
        Math.sin(u * f3 * Math.PI * 2 + p3) * (height * 0.032) +
        Math.sin(u * f4 * Math.PI * 2 + p4) * (height * 0.011) -
        edgeLift;
      surfaceY[x] = clamp(Math.trunc(h), minY, maxY);
    }

    const img = this.ctx.createImageData(width, height);
    const data = img.data;
    const gTopR = theme.grassTop.r;
    const gTopG = theme.grassTop.g;
    const gTopB = theme.grassTop.b;
    const gEdR = theme.grassEdge.r;
    const gEdG = theme.grassEdge.g;
    const gEdB = theme.grassEdge.b;
    const dMR = theme.dirtMain.r;
    const dMG = theme.dirtMain.g;
    const dMB = theme.dirtMain.b;
    const dBR = theme.dirtBand.r;
    const dBG = theme.dirtBand.g;
    const dBB = theme.dirtBand.b;
    const bR = theme.bedrock.r;
    const bG = theme.bedrock.g;
    const bB = theme.bedrock.b;

    for (let x = 0; x < width; x++) {
      const sy = surfaceY[x];
      const grassThickness = 11 + Math.trunc(Math.sin(x * 0.14) * 2.0 + Math.cos(x * 0.37) * 1.4);
      const bottomWave = Math.trunc(Math.sin(x * 0.025) * 6.0 + Math.cos(x * 0.008) * 9.0);
      for (let y = sy; y < height; y++) {
        const depth = y - sy;
        const idx = y * width + x;
        solid[idx] = 1;

        const grain = ((x * 37 + y * 17) ^ (x * 13 - y * 29)) & 15;
        const grainOff = (grain - 7) * 2;
        const hash = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & 255);
        let speckle = 0;
        if (hash === 0 || hash === 1) speckle = 14;
        else if (hash === 2 || hash === 3) speckle = -14;
        else if (hash < 18) speckle = 5;
        else if (hash > 240) speckle = -6;

        let r: number;
        let g: number;
        let b: number;
        if (depth <= 4) {
          r = gTopR + grainOff;
          g = gTopG + grainOff;
          b = gTopB + grainOff;
        } else if (depth <= grassThickness) {
          const t = (depth - 4) / Math.max(1, grassThickness - 4);
          r = (gTopR * (1 - t) + gEdR * t) + grainOff / 2;
          g = (gTopG * (1 - t) + gEdG * t) + grainOff / 2;
          b = (gTopB * (1 - t) + gEdB * t) + grainOff / 2;
        } else if (depth <= grassThickness + 5) {
          const t = (depth - grassThickness) / 5;
          const soilR = dMR * 0.8;
          const soilG = dMG * 0.8;
          const soilB = dMB * 0.8;
          r = (gEdR * (1 - t) + soilR * t) + grainOff / 2;
          g = (gEdG * (1 - t) + soilG * t) + grainOff / 2;
          b = (gEdB * (1 - t) + soilB * t) + grainOff / 2;
        } else if (y > height - 42 + bottomWave) {
          const glow = theme.hasEmbers && (Math.trunc(x / 12) + Math.trunc(y / 10)) % 5 === 0 ? 36 : 0;
          r = bR + grainOff + glow;
          g = bG + grainOff;
          b = bB + grainOff;
        } else {
          const depthFrac = clamp((depth - grassThickness) / (height * 0.62), 0, 1);
          const mottle = (Math.sin(x * 0.031 + y * 0.019) + Math.cos(x * 0.017 - y * 0.027)) * 0.5 + 0.5;
          const mix = clamp(depthFrac * 0.72 + mottle * 0.28, 0, 1);
          const baseR = dMR * (1 - mix) + dBR * mix;
          const baseG = dMG * (1 - mix) + dBG * mix;
          const baseB = dMB * (1 - mix) + dBB * mix;
          const shade = 1 - depthFrac * 0.22;
          r = baseR * shade + grainOff + speckle;
          g = baseG * shade + grainOff + speckle;
          b = baseB * shade + grainOff + speckle;
        }

        const p = idx * 4;
        data[p] = clampByte(r);
        data[p + 1] = clampByte(g);
        data[p + 2] = clampByte(b);
        data[p + 3] = 255;
      }
    }
    this.ctx.putImageData(img, 0, 0);
  }

  isSolid(x: number, y: number): boolean {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    if (ix < 0 || ix >= this.width || iy >= this.height || iy < 0) return false;
    return this.solid[iy * this.width + ix] !== 0;
  }

  isSolidF(x: number, y: number): boolean {
    return this.isSolid(x, y);
  }

  isIce(x: number, y: number): boolean {
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    if (ix < 0 || ix >= this.width || iy < 0 || iy >= this.height) return false;
    return this.solid[iy * this.width + ix] === 2;
  }

  findSurfaceY(x: number, startY = 0): number {
    const ix = clamp(Math.trunc(x), 0, this.width - 1);
    const sy = clamp(Math.trunc(startY), 0, this.height - 1);
    const { solid, width, height } = this;
    for (let y = sy; y < height; y++) {
      if (solid[y * width + ix] !== 0) return y;
    }
    return height;
  }

  getSlopeAngle(x: number, y: number): number {
    const sample = 10;
    const ly = this.findSurfaceY(x - sample, Math.max(0, y - 34));
    const ry = this.findSurfaceY(x + sample, Math.max(0, y - 34));
    return clamp(Math.atan2(ry - ly, sample * 2), -0.62, 0.62);
  }

  getNormal(x: number, y: number): [number, number] {
    let nx = 0;
    let ny = 0;
    const r = 5;
    const ix = Math.trunc(x);
    const iy = Math.trunc(y);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (this.isSolid(ix + dx, iy + dy)) {
          nx -= dx;
          ny -= dy;
        }
      }
    }
    const len = Math.hypot(nx, ny);
    return len > 0.001 ? [nx / len, ny / len] : [0, -1];
  }

  carveCircle(cx: number, cy: number, radius: number, scorchColor: RGBA = argb(135, 16, 8, 6)): void {
    if (radius <= 1) return;
    const r2 = radius * radius;
    const minX = Math.max(0, Math.trunc(cx - radius) - 1);
    const maxX = Math.min(this.width - 1, Math.trunc(cx + radius) + 1);
    const minY = Math.max(0, Math.trunc(cy - radius) - 1);
    const maxY = Math.min(this.height - 1, Math.trunc(cy + radius) + 1);

    const { solid, width, ctx } = this;
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) {
          solid[row + x] = 0;
        }
      }
    }

    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const sw = Math.max(6, radius * 0.24);
    ctx.strokeStyle = cssColor(scorchColor);
    ctx.lineWidth = sw;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + sw * 0.35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  carveVerticalBeam(cx: number, halfWidth: number): void {
    const minX = Math.max(0, Math.trunc(cx - halfWidth));
    const maxX = Math.min(this.width - 1, Math.trunc(cx + halfWidth));
    const { solid, width, height, ctx } = this;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        solid[row + x] = 0;
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = cssColor(argb(165, 95, 18, 52));
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - halfWidth - 4, 0);
    ctx.lineTo(cx - halfWidth - 4, height);
    ctx.moveTo(cx + halfWidth + 4, 0);
    ctx.lineTo(cx + halfWidth + 4, height);
    ctx.stroke();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000000';
    ctx.fillRect(cx - halfWidth, 0, halfWidth * 2, height);
    ctx.restore();
  }

  addDirtCircle(cx: number, cy: number, radius: number): void {
    const r2 = radius * radius;
    const minX = Math.max(0, Math.trunc(cx - radius) - 1);
    const maxX = Math.min(this.width - 1, Math.trunc(cx + radius) + 1);
    const minY = Math.max(0, Math.trunc(cy - radius) - 1);
    const maxY = Math.min(this.height - 1, Math.trunc(cy + radius) + 1);
    const { solid, width, theme, ctx } = this;
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2 && y > 60) {
          solid[row + x] = 1;
        }
      }
    }
    ctx.save();
    ctx.fillStyle = cssColor(theme.dirtMain);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cssWithAlpha(theme.dirtBand, 55);
    ctx.beginPath();
    ctx.arc(cx, cy + radius * 0.2, radius * 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = cssColor(theme.grassTop);
    ctx.lineWidth = 6;
    drawAndroidArc(ctx, cx - radius, cy - radius, cx + radius, cy + radius, 195, 150, false);
    ctx.stroke();
    ctx.restore();
  }

  freezeCircle(cx: number, cy: number, radius: number): void {
    const r2 = radius * radius;
    const minX = Math.max(0, Math.trunc(cx - radius));
    const maxX = Math.min(this.width - 1, Math.trunc(cx + radius));
    const minY = Math.max(0, Math.trunc(cy - radius));
    const maxY = Math.min(this.height - 1, Math.trunc(cy + radius));
    const { solid, width, ctx } = this;
    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * width;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2 && solid[row + x] !== 0) {
          solid[row + x] = 2;
        }
      }
    }
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = cssColor(argb(145, 130, 232, 255));
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  recycle(): void {
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}
