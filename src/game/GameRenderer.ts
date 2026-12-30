import {
  clamp,
  cssArgb,
  cssColor,
  cssWithAlpha,
  drawAndroidArc,
  drawOvalPath,
  drawRoundRectPath,
  Rect,
  rgb,
} from './color';
import { GameEngine } from './GameEngine';
import {
  AppScreen,
  BeamEffect,
  BiomeId,
  BiomeTheme,
  BlackHoleEffect,
  Crate,
  CRATE_STYLES,
  CrateType,
  LightningArc,
  MuzzleBlast,
  Projectile,
  Tank,
  TurnPhase,
} from './GameModels';
import { getWeapon } from './Weapons';

export interface CameraTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  playLeft: number;
  playTop: number;
  playRight: number;
  playBottom: number;
  playW: number;
  playH: number;
}

export class GameRenderer {
  computeCamera(
    engine: GameEngine,
    viewW: number,
    viewH: number,
    safeRect: Rect | null = null
  ): CameraTransform {
    const useSafe =
      viewW >= 100 &&
      viewH >= 100 &&
      safeRect !== null &&
      safeRect.right - safeRect.left >= 100 &&
      safeRect.bottom - safeRect.top >= 100;

    const playLeft = useSafe && safeRect ? clamp(safeRect.left, 0, viewW - 100) : 0;
    const playTop = useSafe && safeRect ? clamp(safeRect.top, 0, viewH - 100) : 0;
    const playRight = useSafe && safeRect ? clamp(safeRect.right, playLeft + 100, viewW) : viewW;
    const playBottom = useSafe && safeRect ? clamp(safeRect.bottom, playTop + 100, viewH) : viewH;

    const playW = Math.max(100, playRight - playLeft);
    const playH = Math.max(100, playBottom - playTop);
    const playCenterX = playLeft + playW * 0.5;
    const playCenterY = playTop + playH * 0.5;

    const tw = engine.terrain.width;
    const th = engine.terrain.height;

    const fitScaleX = playW / tw;
    const fitScaleY = playH / th;
    const baseScale =
      engine.overviewZoom || engine.screen === AppScreen.MENU
        ? Math.min(fitScaleX, fitScaleY)
        : clamp(Math.max(fitScaleX, fitScaleY * 0.92), fitScaleX, 1.35);
    const scale = engine.overviewZoom ? Math.min(fitScaleX, fitScaleY) : Math.max(baseScale, fitScaleY);

    const visibleW = playW / scale;
    const visibleH = playH / scale;

    const minCX = Math.min(tw * 0.5, visibleW * 0.5);
    const maxCX = Math.max(tw * 0.5, tw - visibleW * 0.5);
    const minCY = Math.min(th * 0.5, visibleH * 0.5);
    const maxCY = Math.max(th * 0.5, th - visibleH * 0.5);

    const clampedCX = visibleW >= tw ? tw * 0.5 : clamp(engine.camX, minCX, maxCX);
    const clampedCY = visibleH >= th ? th * 0.5 : clamp(engine.camY, minCY, maxCY);
    if (!engine.userPanning && !engine.overviewZoom) {
      engine.targetCamX = clampedCX;
      engine.targetCamY = clampedCY;
    }

    const shakeX = engine.shakeMag > 0.2 ? (Math.random() - 0.5) * 2 * engine.shakeMag : 0;
    const shakeY = engine.shakeMag > 0.2 ? (Math.random() - 0.5) * 2 * engine.shakeMag : 0;

    const offsetX = playCenterX - clampedCX * scale + shakeX;
    const offsetY = playCenterY - clampedCY * scale + shakeY;
    return { scale, offsetX, offsetY, playLeft, playTop, playRight, playBottom, playW, playH };
  }

  renderWorld(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    viewW: number,
    viewH: number,
    safeRect: Rect | null = null
  ): CameraTransform {
    const theme = engine.activeBiome;
    const cam = this.computeCamera(engine, viewW, viewH, safeRect);
    const isInset =
      engine.screen === AppScreen.PLAYING &&
      (cam.playLeft > 0.5 ||
        cam.playTop > 0.5 ||
        cam.playRight < viewW - 0.5 ||
        cam.playBottom < viewH - 0.5);

    // Full-screen sky backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, viewH);
    bgGrad.addColorStop(0, cssColor(theme.skyTop));
    bgGrad.addColorStop(0.55, cssColor(theme.skyMid));
    bgGrad.addColorStop(1, cssColor(theme.skyBottom));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    if (isInset) {
      ctx.fillStyle = cssArgb(145, 6, 8, 18);
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Scene clipped to play area
    ctx.save();
    ctx.beginPath();
    ctx.rect(cam.playLeft, cam.playTop, cam.playW, cam.playH);
    ctx.clip();

    if (isInset) {
      const playGrad = ctx.createLinearGradient(0, cam.playTop, 0, cam.playBottom);
      playGrad.addColorStop(0, cssColor(theme.skyTop));
      playGrad.addColorStop(0.58, cssColor(theme.skyMid));
      playGrad.addColorStop(1, cssColor(theme.skyBottom));
      ctx.fillStyle = playGrad;
      ctx.fillRect(cam.playLeft, cam.playTop, cam.playW, cam.playH);
    }

    ctx.save();
    ctx.translate(cam.playLeft, cam.playTop);
    this.drawSkyDetails(ctx, engine, theme, cam.playW, cam.playH);
    this.drawParallaxHills(ctx, engine, theme, cam.playW, cam.playH);
    ctx.restore();

    ctx.translate(cam.offsetX, cam.offsetY);
    ctx.scale(cam.scale, cam.scale);

    ctx.drawImage(engine.terrain.canvas, 0, 0);
    this.drawWorldBorderGlow(ctx, engine, theme);

    if (
      engine.screen === AppScreen.PLAYING &&
      engine.phase === TurnPhase.AIMING &&
      !engine.activeCampaignLevel?.noAimPreview
    ) {
      const active = engine.activeTank();
      if (active && !active.isBot) this.drawAimPreview(ctx, engine, active);
    }

    this.drawFirePools(ctx, engine);

    for (const c of engine.crates) {
      if (c.alive) this.drawCrate(ctx, c, engine.globalTime);
    }

    const activeId = engine.activeTank()?.id ?? -1;
    for (const t of engine.tanks) {
      if (t.alive) {
        this.drawTank(ctx, t, t.id === activeId && engine.screen === AppScreen.PLAYING, engine.globalTime);
      }
    }

    for (const b of engine.beams) this.drawBeam(ctx, b);
    for (const bh of engine.blackHoles) this.drawBlackHole(ctx, bh, engine.globalTime);
    for (const p of engine.projectiles) this.drawProjectile(ctx, p);
    for (const l of engine.lightnings) this.drawLightning(ctx, l);

    for (const sw of engine.shockwaves) {
      const frac = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.strokeStyle = cssWithAlpha(sw.color, frac * 230);
      ctx.lineWidth = sw.strokeWidth * clamp(frac, 0.25, 1);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(0.5, sw.radius), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const mb of engine.muzzleBlasts) this.drawMuzzleBlast(ctx, mb);

    for (const pt of engine.particles) {
      const frac = clamp(pt.life / pt.maxLife, 0, 1);
      const a = pt.fadeOut ? frac * pt.color.a : pt.color.a;
      if (pt.isSmoke) {
        const grow = 0.85 + (1 - frac) * 1.35;
        ctx.fillStyle = cssWithAlpha(pt.color, a * 0.78);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * grow), 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (pt.isGlow) {
          ctx.lineCap = 'round';
          ctx.lineWidth = pt.size * (0.7 + 0.5 * frac);
          ctx.strokeStyle = cssWithAlpha(pt.color, a);
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          ctx.lineTo(pt.x - pt.vx * 0.022, pt.y - pt.vy * 0.022);
          ctx.stroke();

          ctx.fillStyle = cssWithAlpha(pt.color, a / 3);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * 2.2), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = cssWithAlpha(pt.color, a);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * (0.4 + 0.6 * frac)), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'center';
    for (const ft of engine.floatingTexts) {
      const frac = clamp(ft.life / ft.maxLife, 0, 1);
      const a = frac * 255;
      ctx.font = `700 ${20 * ft.scale}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = cssArgb(a * 0.85, 0, 0, 0);
      ctx.fillText(ft.text, ft.x + 1.5, ft.y + 1.5);
      ctx.fillStyle = cssWithAlpha(ft.color, a);
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();

    if (isInset) {
      ctx.strokeStyle = cssWithAlpha(theme.accentGlow, 125);
      ctx.lineWidth = 2;
      ctx.strokeRect(cam.playLeft, cam.playTop, cam.playW, cam.playH);
    }
    return cam;
  }

  private drawMuzzleBlast(ctx: CanvasRenderingContext2D, mb: MuzzleBlast): void {
    const frac = clamp(mb.life / mb.maxLife, 0, 1);
    const prog = 1 - frac;
    const sc = mb.scale;

    const haloR = (42 + prog * 28) * sc;
    const grad = ctx.createRadialGradient(mb.x, mb.y, 0, mb.x, mb.y, haloR);
    grad.addColorStop(0, cssWithAlpha(mb.colorCore, frac * 190));
    grad.addColorStop(0.42, cssWithAlpha(mb.colorOuter, frac * 95));
    grad.addColorStop(1, cssWithAlpha(mb.colorOuter, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mb.x, mb.y, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(mb.x, mb.y);
    ctx.rotate(-mb.angleRad);

    // Outer fiery cone
    const len = (36 + prog * 34) * sc;
    const wid = (18 + prog * 10) * sc * (0.55 + 0.45 * frac);
    ctx.beginPath();
    ctx.moveTo(-2, -wid * 0.25);
    ctx.lineTo(len * 0.28, -wid * 0.95);
    ctx.lineTo(len * 0.48, -wid * 0.42);
    ctx.lineTo(len, 0);
    ctx.lineTo(len * 0.48, wid * 0.42);
    ctx.lineTo(len * 0.28, wid * 0.95);
    ctx.lineTo(-2, wid * 0.25);
    ctx.closePath();
    ctx.fillStyle = cssWithAlpha(mb.colorOuter, frac * 235);
    ctx.fill();

    // Inner golden flame
    const iLen = len * 0.68;
    const iWid = wid * 0.56;
    ctx.beginPath();
    ctx.moveTo(-1, -iWid * 0.22);
    ctx.lineTo(iLen * 0.34, -iWid * 0.85);
    ctx.lineTo(iLen, 0);
    ctx.lineTo(iLen * 0.34, iWid * 0.85);
    ctx.lineTo(-1, iWid * 0.22);
    ctx.closePath();
    ctx.fillStyle = cssWithAlpha(mb.colorCore, frac * 250);
    ctx.fill();

    if (frac > 0.35) {
      const coreAlpha = ((frac - 0.35) / 0.65) * 255;
      ctx.fillStyle = cssArgb(coreAlpha, 255, 255, 255);
      drawOvalPath(ctx, -4, -8 * sc * frac, 18 * sc * frac, 8 * sc * frac);
      ctx.fill();
    }

    const ringX = (8 + prog * 26) * sc;
    const ringRX = (3.5 + prog * 4) * sc;
    const ringRY = (10 + prog * 22) * sc;
    ctx.strokeStyle = cssArgb(frac * 200, 255, 248, 220);
    ctx.lineWidth = 2.8 * frac + 0.8;
    drawOvalPath(ctx, ringX - ringRX, -ringRY, ringX + ringRX, ringRY);
    ctx.stroke();

    ctx.restore();
  }

  private drawSkyDetails(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    theme: BiomeTheme,
    w: number,
    h: number
  ): void {
    if (theme.hasStars) {
      for (const s of engine.stars) {
        const tw = 0.5 + 0.5 * Math.sin(engine.globalTime * 2.2 + s.phase);
        ctx.fillStyle = cssArgb(75 + tw * 170, 240, 244, 255);
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (theme.hasAurora) {
      ctx.lineWidth = 24;
      for (let band = 0; band <= 1; band++) {
        ctx.beginPath();
        const baseY = h * (0.16 + band * 0.09);
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w + 40; x += 40) {
          const y = baseY + Math.sin(x * 0.008 + engine.globalTime * (0.5 + band * 0.25)) * 22;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          band === 0 ? cssArgb(42, 70, 255, 195) : cssArgb(34, 120, 175, 255);
        ctx.stroke();
      }
    }

    const cx = w * 0.78;
    const cy = h * 0.22;
    const r = Math.min(w, h) * 0.085;
    const celColor =
      theme.id === BiomeId.DESERT_CANYON
        ? rgb(255, 224, 130)
        : theme.id === BiomeId.VOLCANO
          ? rgb(255, 108, 48)
          : rgb(235, 240, 255);
    const celGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 3.1);
    celGrad.addColorStop(0, cssWithAlpha(celColor, 120));
    celGrad.addColorStop(1, cssWithAlpha(celColor, 0));
    ctx.fillStyle = celGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cssColor(celColor);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
    ctx.fill();

    if (theme.id === BiomeId.NIGHT_VALLEY) {
      ctx.fillStyle = cssColor(theme.skyMid);
      ctx.beginPath();
      ctx.arc(cx - r * 0.28, cy - r * 0.16, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const c of engine.clouds) {
      const cw = c.w * w;
      const ch = cw * 0.22;
      const x = c.x * w;
      const y = c.y * h;
      ctx.fillStyle = cssArgb(theme.id === BiomeId.DESERT_CANYON ? 48 : 26, 255, 255, 255);
      drawRoundRectPath(ctx, x, y, cw, ch, ch * 0.5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + cw * 0.35, y + ch * 0.1, ch * 0.52, 0, Math.PI * 2);
      ctx.arc(x + cw * 0.62, y + ch * 0.16, ch * 0.44, 0, Math.PI * 2);
      ctx.fill();
    }

    if (theme.hasSnow || theme.hasEmbers) {
      const windPush = engine.screen === AppScreen.PLAYING ? engine.wind * 0.9 : 0;
      for (let i = 0; i < 24; i++) {
        const rawX =
          (i * 173 + engine.globalTime * ((theme.hasSnow ? 22 : 18) * (1 + (i % 3)) + windPush)) % w;
        const px = rawX < 0 ? rawX + w : rawX;
        const dir = theme.hasSnow ? 1 : -1;
        const rawY = (i * 97 + dir * engine.globalTime * (28 + (i % 4) * 10)) % h;
        const py = rawY < 0 ? rawY + h : rawY;
        ctx.fillStyle = theme.hasSnow ? cssArgb(135, 235, 248, 255) : cssArgb(150, 255, 130, 42);
        ctx.beginPath();
        ctx.arc(px, py, theme.hasSnow ? 2.2 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawParallaxHills(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    theme: BiomeTheme,
    w: number,
    h: number
  ): void {
    for (let layer = 0; layer <= 1; layer++) {
      const parallax = layer === 0 ? 0.08 : 0.18;
      const baseY = h * (layer === 0 ? 0.68 : 0.77);
      const amp = h * (layer === 0 ? 0.10 : 0.08);
      const freq = layer === 0 ? 0.0042 : 0.0068;
      const shift = engine.camX * parallax;
      ctx.beginPath();
      ctx.moveTo(0, h + 160);
      for (let x = 0; x <= w + 32; x += 32) {
        const y =
          baseY -
          Math.abs(Math.sin((x + shift) * freq + layer * 1.9)) * amp -
          Math.sin((x + shift) * freq * 2.1) * (amp * 0.25);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h + 160);
      ctx.closePath();
      ctx.fillStyle = cssColor(layer === 0 ? theme.hillFar : theme.hillNear);
      ctx.fill();
    }
  }

  private drawWorldBorderGlow(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    theme: BiomeTheme
  ): void {
    ctx.strokeStyle = cssWithAlpha(theme.accentGlow, 80);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, engine.terrain.height);
    ctx.moveTo(engine.terrain.width, 0);
    ctx.lineTo(engine.terrain.width, engine.terrain.height);
    ctx.stroke();
  }

  private drawAimPreview(ctx: CanvasRenderingContext2D, engine: GameEngine, t: Tank): void {
    const def = getWeapon(t.selectedWeapon);
    const rad = (t.angleDeg * Math.PI) / 180;
    const startX = t.x + Math.cos(rad) * 28;
    const startY = t.y - 16 - Math.sin(rad) * 28;
    const spd = 840 * def.speedScale * (t.power / 100);
    let vx = Math.cos(rad) * spd;
    let vy = -Math.sin(rad) * spd;
    let x = startX;
    let y = startY;
    const dt = 0.046;

    for (let i = 1; i <= 18; i++) {
      vx += engine.wind * def.windFactor * dt;
      vy += engine.gravity * def.gravityFactor * dt;
      x += vx * dt;
      y += vy * dt;
      const alpha = (1 - i / 19) * 230;
      const dotR = Math.max(2.2, 4.8 - i * 0.16);
      ctx.fillStyle = cssWithAlpha(def.colorPrimary, alpha / 3);
      ctx.beginPath();
      ctx.arc(x, y, dotR * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cssArgb(alpha, 255, 245, 185);
      ctx.beginPath();
      ctx.arc(x, y, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawTank(
    ctx: CanvasRenderingContext2D,
    t: Tank,
    isActive: boolean,
    time: number
  ): void {
    ctx.save();
    ctx.translate(t.x, t.y);

    ctx.fillStyle = cssArgb(115, 0, 0, 0);
    drawOvalPath(ctx, -24, -3, 24, 6);
    ctx.fill();

    if (isActive) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 5.5);
      ctx.strokeStyle = cssArgb(115 + pulse * 110, 255, 232, 95);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -12, 30 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();

      const arrowY = -62 + Math.sin(time * 6) * 5;
      ctx.fillStyle = 'rgb(255, 232, 95)';
      ctx.beginPath();
      ctx.moveTo(0, arrowY + 12);
      ctx.lineTo(-9, arrowY);
      ctx.lineTo(9, arrowY);
      ctx.closePath();
      ctx.fill();
    }

    const rad = (t.angleDeg * Math.PI) / 180;
    const barrelLen = 28 - t.recoil;
    const bx = Math.cos(rad) * barrelLen;
    const by = -16 - Math.sin(rad) * barrelLen;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgb(30, 34, 42)';
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.strokeStyle = cssColor(t.colorTrim);
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.fillStyle = 'rgb(215, 224, 238)';
    ctx.beginPath();
    ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(t.tiltAngle * 0.65);

    ctx.fillStyle = cssColor(t.colorDark);
    drawAndroidArc(ctx, -13, -25, 13, -5, 180, 180, true);
    ctx.fill();

    ctx.fillStyle = cssColor(t.colorLight);
    drawAndroidArc(ctx, -11, -23, 11, -7, 185, 130, true);
    ctx.fill();

    ctx.fillStyle = cssColor(t.colorTrim);
    drawOvalPath(ctx, -5, -22, 5, -17);
    ctx.fill();

    ctx.fillStyle = cssColor(t.colorDark);
    drawRoundRectPath(ctx, -20, -14, 40, 10, 5);
    ctx.fill();
    ctx.fillStyle = cssColor(t.colorLight);
    drawRoundRectPath(ctx, -19, -13, 38, 5, 4);
    ctx.fill();

    ctx.fillStyle = 'rgb(24, 28, 34)';
    drawRoundRectPath(ctx, -22, -6, 44, 9, 4.5);
    ctx.fill();
    ctx.strokeStyle = 'rgb(112, 126, 146)';
    ctx.lineWidth = 1.6;
    drawRoundRectPath(ctx, -22, -6, 44, 9, 4.5);
    ctx.stroke();

    for (const wx of [-15, -5, 5, 15]) {
      ctx.fillStyle = 'rgb(152, 168, 188)';
      ctx.beginPath();
      ctx.arc(wx, -1.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgb(42, 48, 58)';
      ctx.beginPath();
      ctx.arc(wx + Math.cos(t.wheelPhase) * 1.1, -1.5 + Math.sin(t.wheelPhase) * 1.1, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (t.frozenTurns > 0) {
      ctx.strokeStyle = cssArgb(190, 140, 238, 255);
      ctx.lineWidth = 2.4;
      drawRoundRectPath(ctx, -23, -25, 46, 29, 8);
      ctx.stroke();
    }

    ctx.restore();

    // HP bar + name
    const hpFrac = clamp(t.hp / t.maxHp, 0, 1);
    const bw = 48;
    const bh = 6.5;
    const barY = t.y - 40;
    ctx.fillStyle = cssArgb(180, 12, 16, 24);
    drawRoundRectPath(ctx, t.x - bw * 0.5 - 1.2, barY - 1.2, bw + 2.4, bh + 2.4, 3.5);
    ctx.fill();
    ctx.fillStyle =
      hpFrac > 0.55
        ? 'rgb(78, 235, 118)'
        : hpFrac > 0.25
          ? 'rgb(255, 204, 62)'
          : 'rgb(255, 76, 76)';
    drawRoundRectPath(ctx, t.x - bw * 0.5, barY, bw * hpFrac, bh, 3);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = cssArgb(215, 0, 0, 0);
    ctx.fillText(t.name, t.x + 1, barY - 4);
    ctx.fillStyle = cssColor(t.colorTrim);
    ctx.fillText(t.name, t.x, barY - 5);
  }

  private drawCrate(ctx: CanvasRenderingContext2D, c: Crate, time: number): void {
    const style = CRATE_STYLES[c.type];
    ctx.save();
    ctx.translate(c.x, c.y);
    const sway = c.parachuteOpen ? Math.sin(c.swayPhase) * 10 : 0;
    ctx.rotate((sway * Math.PI) / 180);

    const pulse = 0.55 + 0.45 * Math.sin(time * 4 + c.id);
    ctx.fillStyle = cssWithAlpha(style.colorGlow, 45 + pulse * 55);
    ctx.beginPath();
    ctx.arc(0, 0, 18 + pulse * 4, 0, Math.PI * 2);
    ctx.fill();

    if (c.parachuteOpen) {
      ctx.strokeStyle = cssArgb(210, 230, 235, 240);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, -9);
      ctx.lineTo(-18, -34);
      ctx.moveTo(9, -9);
      ctx.lineTo(18, -34);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, -36);
      ctx.stroke();

      ctx.fillStyle = 'rgb(245, 245, 248)';
      drawAndroidArc(ctx, -22, -54, 22, -18, 180, 180, true);
      ctx.fill();
      ctx.fillStyle = cssColor(style.colorMain);
      drawAndroidArc(ctx, -22, -54, 22, -18, 218, 36, true);
      ctx.fill();
      drawAndroidArc(ctx, -22, -54, 22, -18, 286, 36, true);
      ctx.fill();
    }

    ctx.fillStyle = 'rgb(34, 30, 28)';
    drawRoundRectPath(ctx, -11, -11, 22, 22, 3);
    ctx.fill();
    ctx.fillStyle = cssColor(style.colorMain);
    drawRoundRectPath(ctx, -9, -9, 18, 18, 2);
    ctx.fill();

    if (c.type === CrateType.REPAIR) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -6, 4, 12);
      ctx.fillRect(-6, -2, 12, 4);
    } else if (c.type === CrateType.ELITE) {
      ctx.fillStyle = 'rgb(255, 240, 120)';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgb(52, 34, 14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -7);
      ctx.lineTo(7, 7);
      ctx.moveTo(7, -7);
      ctx.lineTo(-7, 7);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile): void {
    const def = getWeapon(p.weapon);
    if (p.trail.length >= 2) {
      ctx.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const a = p.trail[i - 1];
        const b = p.trail[i];
        const frac = i / p.trail.length;
        ctx.strokeStyle = cssWithAlpha(def.colorPrimary, frac * 175);
        ctx.lineWidth = p.radius * 1.4 * frac;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = cssWithAlpha(def.colorPrimary, 110);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = cssColor(def.colorPrimary);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x - p.radius * 0.25, p.y - p.radius * 0.25, p.radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBeam(ctx: CanvasRenderingContext2D, b: BeamEffect): void {
    const frac = clamp(b.life / b.maxLife, 0, 1);
    const h = b.bottomY - b.topY;
    ctx.fillStyle = cssWithAlpha(b.color, frac * 120);
    ctx.fillRect(b.x - b.width * 0.9 * frac, b.topY, b.width * 1.8 * frac, h);
    ctx.fillStyle = cssWithAlpha(b.color, frac * 240);
    ctx.fillRect(b.x - b.width * 0.45 * frac, b.topY, b.width * 0.9 * frac, h);
    ctx.fillStyle = cssArgb(frac * 255, 255, 255, 255);
    ctx.fillRect(b.x - b.width * 0.16 * frac, b.topY, b.width * 0.32 * frac, h);
  }

  private drawBlackHole(ctx: CanvasRenderingContext2D, bh: BlackHoleEffect, time: number): void {
    const pulse = 1 + Math.sin(time * 18) * 0.08;
    const r = 92 * pulse;
    const grad = ctx.createRadialGradient(bh.x, bh.y, 0, bh.x, bh.y, r);
    grad.addColorStop(0.28, cssArgb(240, 12, 4, 24));
    grad.addColorStop(0.56, cssArgb(190, 168, 72, 255));
    grad.addColorStop(1, cssArgb(0, 168, 72, 255));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgb(225, 160, 255)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, 28 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  private drawLightning(ctx: CanvasRenderingContext2D, l: LightningArc): void {
    const a = clamp(l.life / l.maxLife, 0, 1) * 255;
    if (l.points.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(l.points[0].x, l.points[0].y);
    for (let i = 1; i < l.points.length; i++) {
      ctx.lineTo(l.points[i].x, l.points[i].y);
    }
    ctx.strokeStyle = cssWithAlpha(l.color, a / 2);
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = cssArgb(a, 240, 252, 255);
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  private drawFirePools(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const fp of engine.firePools) {
      const frac = clamp(fp.life / fp.maxLife, 0, 1);
      ctx.fillStyle = cssArgb(frac * 210, 255, 108, 28);
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, 9 + frac * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cssArgb(frac * 235, 255, 228, 80);
      ctx.beginPath();
      ctx.arc(fp.x, fp.y - 3, 5 * frac + 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
