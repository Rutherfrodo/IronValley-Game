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
  ExplosionEffect,
  LightningArc,
  MuzzleBlast,
  Particle,
  Projectile,
  Tank,
  TurnPhase,
  WeaponId,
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
    for (const p of engine.projectiles) this.drawProjectile(ctx, p, engine.globalTime);
    // Live targeting reticle for locked Homing Missiles
    for (const p of engine.projectiles) {
      if (p.weapon === WeaponId.HOMING_MISSILE && p.targetTankId !== undefined) {
        const tgt = engine.tanks.find((tk) => tk.id === p.targetTankId && tk.alive);
        if (tgt) this.drawTargetLockReticle(ctx, tgt, engine.globalTime);
      }
    }
    for (const l of engine.lightnings) this.drawLightning(ctx, l);

    for (const sw of engine.shockwaves) {
      const frac = clamp(sw.life / sw.maxLife, 0, 1);
      ctx.strokeStyle = cssWithAlpha(sw.color, frac * 230);
      ctx.lineWidth = sw.strokeWidth * clamp(frac, 0.25, 1);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(0.5, sw.radius), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const ex of engine.explosions) this.drawExplosion(ctx, ex);
    for (const mb of engine.muzzleBlasts) this.drawMuzzleBlast(ctx, mb);
    for (const pt of engine.particles) this.drawParticle(ctx, pt);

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

    // Subtle full-screen flash for high-impact detonations
    if (engine.flashAlpha > 0.01) {
      ctx.fillStyle = cssWithAlpha(engine.flashColor, engine.flashAlpha * 255);
      ctx.fillRect(cam.playLeft, cam.playTop, cam.playW, cam.playH);
    }

    if (isInset) {
      ctx.strokeStyle = cssWithAlpha(theme.accentGlow, 125);
      ctx.lineWidth = 2;
      ctx.strokeRect(cam.playLeft, cam.playTop, cam.playW, cam.playH);
    }
    return cam;
  }

  private drawParticle(ctx: CanvasRenderingContext2D, pt: Particle): void {
    const frac = clamp(pt.life / pt.maxLife, 0, 1);
    const a = pt.fadeOut ? frac * pt.color.a : pt.color.a;
    const shape = pt.shape ?? (pt.isSmoke ? 'smoke' : 'circle');

    if (shape === 'smoke' || pt.isSmoke) {
      const grow = 0.82 + (1 - frac) * 1.45;
      ctx.fillStyle = cssWithAlpha(pt.color, a * 0.78);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * grow), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (shape === 'bubble') {
      const r = Math.max(0.8, pt.size * (0.7 + 0.55 * (1 - frac)));
      ctx.fillStyle = cssWithAlpha(pt.color, a * 0.35);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cssWithAlpha(pt.color, a * 0.92);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = cssArgb(a * 0.8, 255, 255, 255);
      ctx.beginPath();
      ctx.arc(pt.x - r * 0.3, pt.y - r * 0.3, Math.max(0.6, r * 0.25), 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (shape === 'shard') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation ?? 0);
      const sz = Math.max(1, pt.size * (0.55 + 0.45 * frac));
      ctx.fillStyle = cssWithAlpha(pt.color, a);
      ctx.beginPath();
      ctx.moveTo(0, -sz * 1.35);
      ctx.lineTo(sz * 0.58, 0);
      ctx.lineTo(0, sz * 1.35);
      ctx.lineTo(-sz * 0.58, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = cssArgb(a * 0.8, 255, 255, 255);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (shape === 'star') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation ?? 0);
      const sz = Math.max(1, pt.size * (0.55 + 0.6 * frac));
      ctx.fillStyle = cssWithAlpha(pt.color, a);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 === 0 ? sz * 1.3 : sz * 0.45;
        const ang = (i * Math.PI) / 4;
        if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cssArgb(a * 0.9, 255, 255, 255);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.6, sz * 0.28), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (shape === 'debris') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rotation ?? 0);
      const sz = Math.max(1, pt.size * (0.65 + 0.35 * frac));
      ctx.fillStyle = cssWithAlpha(pt.color, a);
      ctx.fillRect(-sz * 0.7, -sz * 0.5, sz * 1.4, sz);
      ctx.fillStyle = cssArgb(a * 0.3, 0, 0, 0);
      ctx.fillRect(-sz * 0.7, 0, sz * 1.4, sz * 0.5);
      ctx.restore();
      return;
    }

    if (shape === 'ring') {
      ctx.strokeStyle = cssWithAlpha(pt.color, a);
      ctx.lineWidth = Math.max(1, 2.2 * frac);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(1, pt.size * (1.6 - frac * 0.6)), 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    if (pt.isGlow || shape === 'spark') {
      ctx.lineCap = 'round';
      ctx.lineWidth = pt.size * (0.7 + 0.5 * frac);
      ctx.strokeStyle = cssWithAlpha(pt.color, a);
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.028, pt.y - pt.vy * 0.028);
      ctx.stroke();

      ctx.fillStyle = cssWithAlpha(pt.color, a * 0.34);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * 2.1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = cssWithAlpha(pt.color, a);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, Math.max(0.5, pt.size * (0.4 + 0.6 * frac)), 0, Math.PI * 2);
    ctx.fill();
  }

  private drawTargetLockReticle(ctx: CanvasRenderingContext2D, t: Tank, time: number): void {
    const pulse = 1 + Math.sin(time * 18) * 0.12;
    const r = 28 * pulse;
    ctx.save();
    ctx.translate(t.x, t.y - 12);
    ctx.rotate(time * 2.8);
    ctx.strokeStyle = cssArgb(215, 255, 62, 62);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 8), Math.sin(a) * (r - 8));
      ctx.lineTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawExplosion(ctx: CanvasRenderingContext2D, ex: ExplosionEffect): void {
    const frac = clamp(ex.life / ex.maxLife, 0, 1); // 1 -> 0
    const prog = 1 - frac; // 0 -> 1
    const easeOut = 1 - (1 - prog) * (1 - prog);
    const R = ex.radius;
    const x = ex.x;
    const y = ex.y;

    ctx.save();
    ctx.translate(x, y);

    switch (ex.weapon) {
      case WeaponId.MINI_NUKE: {
        // Iconic animated mushroom cloud + Wilson vapor rings
        const stalkH = R * (0.25 + easeOut * 1.18);
        const stalkW = R * (0.18 + easeOut * 0.14);
        const capR = R * (0.28 + easeOut * 0.62);
        const capY = -stalkH;

        // Ground fireball bloom
        const baseGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, R * (0.6 + easeOut * 0.65));
        baseGrad.addColorStop(0, cssArgb(frac * 245, 255, 255, 230));
        baseGrad.addColorStop(0.45, cssArgb(frac * 195, 255, 148, 38));
        baseGrad.addColorStop(1, cssArgb(0, 255, 70, 20));
        ctx.fillStyle = baseGrad;
        ctx.beginPath();
        ctx.arc(0, 0, R * (0.6 + easeOut * 0.65), 0, Math.PI * 2);
        ctx.fill();

        // Stalk column
        ctx.fillStyle = cssArgb(frac * 215, 215, 128, 62);
        ctx.beginPath();
        ctx.moveTo(-stalkW * 1.35, 6);
        ctx.quadraticCurveTo(-stalkW * 0.55, capY * 0.5, -stalkW * 0.72, capY + capR * 0.2);
        ctx.lineTo(stalkW * 0.72, capY + capR * 0.2);
        ctx.quadraticCurveTo(stalkW * 0.55, capY * 0.5, stalkW * 1.35, 6);
        ctx.closePath();
        ctx.fill();

        // Bright stalk core
        ctx.fillStyle = cssArgb(frac * 225, 255, 224, 125);
        ctx.fillRect(-stalkW * 0.34, capY + capR * 0.15, stalkW * 0.68, Math.max(4, stalkH - capR * 0.1));

        // Mushroom cap (multi-lobe billowing dome)
        const capGrad = ctx.createRadialGradient(0, capY - capR * 0.1, capR * 0.1, 0, capY, capR);
        capGrad.addColorStop(0, cssArgb(frac * 250, 255, 248, 195));
        capGrad.addColorStop(0.55, cssArgb(frac * 230, 255, 132, 42));
        capGrad.addColorStop(1, cssArgb(frac * 140, 108, 42, 32));
        ctx.fillStyle = capGrad;
        drawOvalPath(ctx, -capR * 1.28, capY - capR * 0.58, capR * 1.28, capY + capR * 0.38);
        ctx.fill();

        // Glowing underside ring
        ctx.strokeStyle = cssArgb(frac * 215, 255, 242, 165);
        ctx.lineWidth = Math.max(1.5, 6 * frac);
        drawOvalPath(ctx, -capR * 1.05, capY + capR * 0.05, capR * 1.05, capY + capR * 0.38);
        ctx.stroke();

        // Wilson condensation rings around the stem
        for (const hFrac of [0.35, 0.62]) {
          const rw = R * (0.48 + easeOut * 0.52) * (hFrac === 0.35 ? 1.1 : 0.85);
          ctx.strokeStyle = cssArgb(frac * 175, 255, 250, 238);
          ctx.lineWidth = Math.max(1, 4.5 * frac);
          drawOvalPath(ctx, -rw, -stalkH * hFrac - rw * 0.16, rw, -stalkH * hFrac + rw * 0.16);
          ctx.stroke();
        }
        break;
      }

      case WeaponId.THERMOBARIC: {
        // Superheated translucent vapor dome + horizontal blast streaks
        const domeR = R * (0.28 + easeOut * 0.92);
        const grad = ctx.createRadialGradient(0, 0, domeR * 0.08, 0, 0, domeR);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 250, 225));
        grad.addColorStop(0.5, cssArgb(frac * 200, 255, 138, 36));
        grad.addColorStop(0.84, cssArgb(frac * 150, 245, 58, 28));
        grad.addColorStop(1, cssArgb(0, 245, 58, 28));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, domeR, Math.PI, 0, false);
        ctx.arc(0, 0, domeR * 0.92, 0, Math.PI, false);
        ctx.closePath();
        ctx.fill();

        // White-hot compression shell
        ctx.strokeStyle = cssArgb(frac * 230, 255, 238, 175);
        ctx.lineWidth = Math.max(1.5, 7 * frac);
        ctx.beginPath();
        ctx.arc(0, 0, domeR, 0, Math.PI * 2);
        ctx.stroke();

        // Horizontal air-blast wind streaks
        ctx.strokeStyle = cssArgb(frac * 215, 255, 212, 118);
        ctx.lineWidth = Math.max(1, 3.2 * frac);
        for (const dir of [-1, 1]) {
          for (let i = -2; i <= 2; i++) {
            const sy = i * 10 - 6;
            const len = R * (0.45 + easeOut * 0.72);
            ctx.beginPath();
            ctx.moveTo(dir * domeR * 0.25, sy);
            ctx.lineTo(dir * len, sy - i * 3);
            ctx.stroke();
          }
        }
        break;
      }

      case WeaponId.SEISMIC_QUAKE: {
        // Ground-hugging jagged seismic crack rays + twin earth ellipses
        const crackR = R * (0.25 + easeOut * 0.9);
        ctx.strokeStyle = cssArgb(frac * 240, 232, 192, 112);
        ctx.lineWidth = Math.max(1.5, 5.5 * frac);
        drawOvalPath(ctx, -crackR, -crackR * 0.22, crackR, crackR * 0.22);
        ctx.stroke();
        drawOvalPath(ctx, -crackR * 0.62, -crackR * 0.14, crackR * 0.62, crackR * 0.14);
        ctx.stroke();

        // Jagged ground fracture bolts
        ctx.strokeStyle = cssArgb(frac * 235, 255, 215, 115);
        ctx.lineWidth = Math.max(1.2, 3.2 * frac);
        for (let i = 0; i < 8; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const a = (side === -1 ? Math.PI : 0) + (((i % 4) - 1.5) * 0.26);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          for (let s = 1; s <= 4; s++) {
            const d = crackR * (s / 4);
            const jx = Math.sin(ex.seed + i * 7 + s * 3) * 8;
            const jy = Math.cos(ex.seed + i * 5 + s * 4) * 7 - Math.abs(Math.sin(a)) * 6;
            ctx.lineTo(Math.cos(a) * d + jx, Math.sin(a) * d * 0.35 + jy);
          }
          ctx.stroke();
        }
        break;
      }

      case WeaponId.BLACK_HOLE: {
        // Singularity implosion / supernova violet-white ring
        const r = R * (ex.isSub ? 0.2 + easeOut * 0.7 : 0.95 - easeOut * 0.3 + easeOut * 0.45);
        const grad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 255, 255));
        grad.addColorStop(0.28, cssArgb(frac * 240, 198, 92, 255));
        grad.addColorStop(0.65, cssArgb(frac * 145, 72, 18, 128));
        grad.addColorStop(1, cssArgb(0, 12, 4, 24));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Swirling tilted accretion ring
        ctx.save();
        ctx.rotate(prog * 4.5 + ex.seed);
        ctx.strokeStyle = cssArgb(frac * 240, 232, 182, 255);
        ctx.lineWidth = Math.max(1.5, 4.5 * frac);
        drawOvalPath(ctx, -r * 0.9, -r * 0.28, r * 0.9, r * 0.28);
        ctx.stroke();
        ctx.rotate(Math.PI * 0.5);
        ctx.strokeStyle = cssArgb(frac * 195, 165, 92, 255);
        drawOvalPath(ctx, -r * 0.75, -r * 0.22, r * 0.75, r * 0.22);
        ctx.stroke();
        ctx.restore();
        break;
      }

      case WeaponId.CRYO_FREEZE: {
        // Growing crystalline 6-pointed snowflake / frostnova!
        const r = R * (0.22 + easeOut * 0.85);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 235, 240, 252, 255));
        grad.addColorStop(0.55, cssArgb(frac * 165, 118, 228, 255));
        grad.addColorStop(1, cssArgb(0, 62, 185, 255));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(prog * 0.45);
        ctx.strokeStyle = cssArgb(frac * 250, 225, 248, 255);
        ctx.lineWidth = Math.max(1.5, 4 * frac);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
          ctx.stroke();
          // Ice chevron branches
          const bx = Math.cos(a) * r * 0.58;
          const by = Math.sin(a) * r * 0.58;
          for (const d of [-0.65, 0.65]) {
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(a + d) * r * 0.28, by + Math.sin(a + d) * r * 0.28);
            ctx.stroke();
          }
        }
        break;
      }

      case WeaponId.ACID_GLOB: {
        // Toxic lime splash crown + dissolving vapor halo
        const r = R * (0.28 + easeOut * 0.78);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 235, 222, 255, 128));
        grad.addColorStop(0.6, cssArgb(frac * 195, 118, 248, 42));
        grad.addColorStop(1, cssArgb(0, 42, 168, 24));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Organic splash crown blobs
        ctx.fillStyle = cssArgb(frac * 225, 148, 255, 58);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + ex.seed;
          const dist = r * (0.45 + 0.35 * Math.sin(ex.seed + i * 2.1));
          const br = (5 + (i % 3) * 3) * frac + 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist - prog * 12, br, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case WeaponId.ORBITAL_LASER: {
        // Traveling horizontal energy rings + ground vaporization dome
        const r = R * (0.3 + easeOut * 0.85);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 255, 255));
        grad.addColorStop(0.42, cssArgb(frac * 220, 255, 72, 152));
        grad.addColorStop(1, cssArgb(0, 255, 42, 128));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        for (let i = 0; i < 3; i++) {
          const ringY = -i * 55 - prog * 160;
          const rw = R * (0.4 + (i * 0.25 + prog) * 0.4);
          ctx.strokeStyle = cssArgb(frac * 230, 255, 210, 240);
          ctx.lineWidth = Math.max(1.2, 4.5 * frac);
          drawOvalPath(ctx, -rw, ringY - rw * 0.2, rw, ringY + rw * 0.2);
          ctx.stroke();
        }
        break;
      }

      case WeaponId.TESLA_LIGHTNING: {
        // Ionized electric sphere + crackling mini-arcs
        const r = R * (0.25 + easeOut * 0.78);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 240, 252, 255));
        grad.addColorStop(0.5, cssArgb(frac * 195, 72, 218, 255));
        grad.addColorStop(1, cssArgb(0, 42, 125, 255));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = cssArgb(frac * 255, 210, 248, 255);
        ctx.lineWidth = Math.max(1.2, 2.8 * frac);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + prog * 3.5 + ex.seed;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          const mx = Math.cos(a + 0.25) * r * 0.5;
          const my = Math.sin(a + 0.25) * r * 0.5;
          ctx.lineTo(mx, my);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          ctx.stroke();
        }
        break;
      }

      case WeaponId.PLASMA_ORB: {
        // Futuristic cyan-violet torus + rotating plasma arcs
        const r = R * (0.22 + easeOut * 0.85);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 255, 255));
        grad.addColorStop(0.45, cssArgb(frac * 220, 92, 248, 255));
        grad.addColorStop(0.8, cssArgb(frac * 175, 138, 82, 255));
        grad.addColorStop(1, cssArgb(0, 138, 82, 255));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(prog * 5);
        ctx.strokeStyle = cssArgb(frac * 245, 215, 252, 255);
        ctx.lineWidth = Math.max(1.5, 4 * frac);
        for (let i = 0; i < 3; i++) {
          const sa = (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.72, sa, sa + 1.15);
          ctx.stroke();
        }
        break;
      }

      case WeaponId.CHAOS_FIREWORK: {
        // Kaleidoscopic chrysanthemum petals
        const r = R * (0.2 + easeOut * 0.92);
        const palette = [
          rgb(255, 82, 195),
          rgb(82, 255, 224),
          rgb(255, 232, 82),
          rgb(168, 108, 255),
          rgb(255, 145, 62),
        ];
        ctx.lineCap = 'round';
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + prog * 0.4;
          const col = palette[i % palette.length];
          ctx.strokeStyle = cssWithAlpha(col, frac * 245);
          ctx.lineWidth = Math.max(1.4, 4.2 * frac);
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * 0.28, Math.sin(a) * r * 0.28);
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + prog * prog * 18);
          ctx.stroke();
          ctx.fillStyle = cssArgb(frac * 255, 255, 255, 255);
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r, Math.sin(a) * r + prog * prog * 18, Math.max(1.2, 3.8 * frac), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case WeaponId.CHAOS_GRENADE: {
        // Prismatic glitch rings + spinning star burst
        const r = R * (0.22 + easeOut * 0.9);
        const cols = [ex.colorA, ex.colorB, rgb(255, 255, 255)];
        for (let i = 0; i < 3; i++) {
          const rr = r * (0.45 + i * 0.28);
          ctx.strokeStyle = cssWithAlpha(cols[i], frac * 240);
          ctx.lineWidth = Math.max(1.5, (6 - i * 1.5) * frac);
          ctx.save();
          ctx.rotate(prog * (i % 2 === 0 ? 5 : -6) + i);
          drawOvalPath(ctx, -rr, -rr * 0.65, rr, rr * 0.65);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = cssArgb(frac * 235, 255, 255, 255);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case WeaponId.RUSSIAN_DOLL: {
        // Nested concentric matryoshka shells opening outward!
        const r = R * (0.2 + easeOut * 0.85);
        for (let i = 0; i < 3; i++) {
          const rr = r * (0.35 + i * 0.3);
          ctx.strokeStyle = cssWithAlpha(i % 2 === 0 ? ex.colorA : ex.colorB, frac * 240);
          ctx.lineWidth = Math.max(1.5, (6.5 - i * 1.5) * frac);
          ctx.beginPath();
          ctx.arc(0, 0, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = cssWithAlpha(ex.colorA, frac * 170);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case WeaponId.SHRAPNEL_RAIN: {
        // Sharp metallic radial spike burst
        const r = R * (0.3 + easeOut * 0.95);
        ctx.strokeStyle = cssArgb(frac * 250, 245, 250, 255);
        ctx.lineWidth = Math.max(1.2, 3.2 * frac);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + ex.seed;
          const len = i % 2 === 0 ? r : r * 0.62;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * len * 0.2, Math.sin(a) * len * 0.2);
          ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          ctx.stroke();
        }
        ctx.fillStyle = cssArgb(frac * 240, 255, 200, 110);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case WeaponId.VOLCANO_MAKER: {
        // Erupting molten magma geyser cone!
        const h = R * (0.35 + easeOut * 1.25);
        const w = R * (0.28 + easeOut * 0.42);
        const grad = ctx.createLinearGradient(0, 8, 0, -h);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 242, 120));
        grad.addColorStop(0.55, cssArgb(frac * 235, 255, 96, 22));
        grad.addColorStop(1, cssArgb(0, 165, 28, 12));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-w * 0.42, 8);
        ctx.quadraticCurveTo(-w * 0.28, -h * 0.6, -w, -h);
        ctx.lineTo(w, -h);
        ctx.quadraticCurveTo(w * 0.28, -h * 0.6, w * 0.42, 8);
        ctx.closePath();
        ctx.fill();

        const capGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.65);
        capGrad.addColorStop(0, cssArgb(frac * 245, 255, 232, 110));
        capGrad.addColorStop(1, cssArgb(0, 255, 62, 18));
        ctx.fillStyle = capGrad;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.65, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case WeaponId.GROUND_DRILLER: {
        // Vertical subterranean dirt & golden blast geyser
        const h = R * (0.3 + easeOut * 1.35);
        const w = R * (0.25 + easeOut * 0.28);
        const grad = ctx.createLinearGradient(0, 10, 0, -h);
        grad.addColorStop(0, cssArgb(frac * 245, 255, 212, 82));
        grad.addColorStop(0.55, cssArgb(frac * 210, 168, 118, 56));
        grad.addColorStop(1, cssArgb(0, 92, 62, 34));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(-w * 0.5, 10);
        ctx.lineTo(-w, -h);
        ctx.lineTo(w, -h);
        ctx.lineTo(w * 0.5, 10);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case WeaponId.TELEPORTER: {
        // Swirling quantum portal ellipses
        const rw = R * (0.25 + easeOut * 0.65);
        const rh = R * (0.45 + easeOut * 0.72);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rh);
        grad.addColorStop(0, cssArgb(frac * 245, 225, 255, 255));
        grad.addColorStop(0.5, cssWithAlpha(ex.colorA, frac * 175));
        grad.addColorStop(1, cssWithAlpha(ex.colorB, 0));
        ctx.fillStyle = grad;
        drawOvalPath(ctx, -rw, -rh, rw, rh);
        ctx.fill();
        ctx.strokeStyle = cssWithAlpha(ex.colorA, frac * 245);
        ctx.lineWidth = Math.max(1.5, 4.5 * frac);
        drawOvalPath(ctx, -rw * 0.85, -rh * 0.85, rw * 0.85, rh * 0.85);
        ctx.stroke();
        break;
      }

      case WeaponId.ARC_BOOMERANG: {
        // Slicing cyan crescent waves radiating outward
        const r = R * (0.22 + easeOut * 0.88);
        ctx.strokeStyle = cssWithAlpha(ex.colorA, frac * 245);
        ctx.lineWidth = Math.max(2, 6 * frac);
        ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const sa = ex.seed + prog * 4 + (i * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.65 + i * 0.16), sa, sa + 1.35);
          ctx.stroke();
        }
        break;
      }

      case WeaponId.HOMING_MISSILE: {
        // Military red-gold blast with crisp X crosshair flare
        const r = R * (0.25 + easeOut * 0.82);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 248, 210));
        grad.addColorStop(0.5, cssArgb(frac * 225, 255, 78, 52));
        grad.addColorStop(1, cssArgb(0, 220, 32, 22));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = cssArgb(frac * 245, 255, 226, 128);
        ctx.lineWidth = Math.max(1.5, 4 * frac);
        for (const a of [0.785, 2.356]) {
          ctx.beginPath();
          ctx.moveTo(-Math.cos(a) * r * 1.15, -Math.sin(a) * r * 1.15);
          ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
          ctx.stroke();
        }
        break;
      }

      case WeaponId.DIRT_BUILDER: {
        // Lush earthy mound ring + green growth wave
        const r = R * (0.3 + easeOut * 0.72);
        ctx.strokeStyle = cssWithAlpha(ex.colorA, frac * 240);
        ctx.lineWidth = Math.max(2, 6 * frac);
        ctx.beginPath();
        ctx.arc(0, 0, r, Math.PI, 0, false);
        ctx.stroke();
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.8);
        grad.addColorStop(0, cssWithAlpha(ex.colorA, frac * 165));
        grad.addColorStop(1, cssWithAlpha(ex.colorB, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case WeaponId.BOUNCY_BALL:
      case WeaponId.FROG_HOPPER: {
        // Neon elastic bounce ripple dome
        const r = R * (0.28 + easeOut * 0.82);
        ctx.strokeStyle = cssWithAlpha(ex.colorA, frac * 245);
        ctx.lineWidth = Math.max(2, 5.5 * frac);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = cssWithAlpha(ex.colorB, frac * 210);
        ctx.lineWidth = Math.max(1.2, 3.5 * frac);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case WeaponId.IRON_ROLLER: {
        // Metallic white-gold radial spark dome
        const r = R * (0.25 + easeOut * 0.85);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 252, 232));
        grad.addColorStop(0.5, cssArgb(frac * 195, 198, 206, 218));
        grad.addColorStop(1, cssArgb(0, 92, 104, 122));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case WeaponId.LIGHT_MORTAR: {
        // Crisp tactical blue-white conical blast
        const r = R * (0.26 + easeOut * 0.78);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 248, 252, 255));
        grad.addColorStop(0.5, cssWithAlpha(ex.colorA, frac * 210));
        grad.addColorStop(1, cssWithAlpha(ex.colorB, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      default: {
        // STANDARD, HEAVY_SHELL, CLUSTER_BOMB, TRIPLE_BURST, CARPET_STRIKE, METEOR_SHOWER, NAPALM
        const r = R * (0.24 + easeOut * 0.86);
        const grad = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        grad.addColorStop(0, cssArgb(frac * 255, 255, 252, 224));
        grad.addColorStop(0.38, cssWithAlpha(ex.colorA, frac * 235));
        grad.addColorStop(0.75, cssWithAlpha(ex.colorB, frac * 175));
        grad.addColorStop(1, cssWithAlpha(ex.colorB, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Outer scalloped fireball lobes for meaty classic look
        const lobes = ex.weapon === WeaponId.HEAVY_SHELL ? 7 : 5;
        ctx.fillStyle = cssWithAlpha(ex.colorA, frac * 165);
        for (let i = 0; i < lobes; i++) {
          const a = (i / lobes) * Math.PI * 2 + ex.seed;
          const dist = r * 0.42;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist - prog * 10, r * 0.34, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
    }

    ctx.restore();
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

  private drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile, time: number): void {
    const def = getWeapon(p.weapon);
    if (p.trail.length >= 2) {
      ctx.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const a = p.trail[i - 1];
        const b = p.trail[i];
        const frac = i / p.trail.length;
        ctx.strokeStyle =
          p.weapon === WeaponId.CHAOS_FIREWORK || p.weapon === WeaponId.CHAOS_GRENADE
            ? `hsla(${(i * 28 + time * 260) % 360}, 95%, 65%, ${frac * 0.72})`
            : cssWithAlpha(def.colorPrimary, frac * 175);
        ctx.lineWidth = p.radius * 1.4 * frac;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    const r = p.radius;
    const ang = Math.atan2(p.vy, p.vx);
    const spin = p.spinAngle ?? time * 9;

    // Soft outer glow halo
    ctx.fillStyle = cssWithAlpha(def.colorPrimary, 100);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 2.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y);

    switch (p.weapon) {
      case WeaponId.SHRAPNEL_RAIN: {
        ctx.rotate(ang);
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        ctx.moveTo(r * 2.8, 0);
        ctx.lineTo(-r * 1.4, -r * 0.55);
        ctx.lineTo(-r * 2.2, 0);
        ctx.lineTo(-r * 1.4, r * 0.55);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case WeaponId.ARC_BOOMERANG: {
        ctx.rotate(spin);
        ctx.strokeStyle = cssColor(def.colorPrimary);
        ctx.lineWidth = r * 0.85;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 1.35, -r * 1.25);
        ctx.quadraticCurveTo(r * 1.65, 0, -r * 1.35, r * 1.25);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = r * 0.3;
        ctx.stroke();
        break;
      }
      case WeaponId.HOMING_MISSILE: {
        ctx.rotate(ang);
        // Flame tail
        ctx.fillStyle = 'rgb(255, 198, 62)';
        ctx.beginPath();
        ctx.moveTo(-r * 1.2, -r * 0.45);
        ctx.lineTo(-r * 2.8 - Math.sin(time * 40) * 3, 0);
        ctx.lineTo(-r * 1.2, r * 0.45);
        ctx.closePath();
        ctx.fill();
        // Missile body + fins
        ctx.fillStyle = '#e5e7eb';
        drawRoundRectPath(ctx, -r * 1.2, -r * 0.58, r * 2.3, r * 1.16, r * 0.4);
        ctx.fill();
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        ctx.moveTo(r * 2.0, 0);
        ctx.lineTo(r * 0.6, -r * 0.62);
        ctx.lineTo(r * 0.6, r * 0.62);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case WeaponId.MINI_NUKE:
      case WeaponId.HEAVY_SHELL:
      case WeaponId.CARPET_STRIKE: {
        ctx.rotate(ang);
        ctx.fillStyle = p.weapon === WeaponId.MINI_NUKE ? 'rgb(42, 42, 52)' : cssColor(def.colorSecondary);
        drawOvalPath(ctx, -r * 1.35, -r * 0.9, r * 1.35, r * 0.9);
        ctx.fill();
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.fillRect(-r * 0.35, -r * 0.85, r * 0.55, r * 1.7);
        // Fins
        ctx.fillStyle = cssColor(def.colorSecondary);
        ctx.beginPath();
        ctx.moveTo(-r * 0.9, -r * 0.5);
        ctx.lineTo(-r * 1.85, -r * 1.25);
        ctx.lineTo(-r * 1.5, 0);
        ctx.lineTo(-r * 1.85, r * 1.25);
        ctx.lineTo(-r * 0.9, r * 0.5);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case WeaponId.BLACK_HOLE: {
        const pulse = 1 + Math.sin(time * 24) * 0.14;
        ctx.rotate(spin);
        ctx.strokeStyle = cssColor(def.colorPrimary);
        ctx.lineWidth = 2.4;
        drawOvalPath(ctx, -r * 1.75 * pulse, -r * 0.65, r * 1.75 * pulse, r * 0.65);
        ctx.stroke();
        ctx.fillStyle = '#090212';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        break;
      }
      case WeaponId.GROUND_DRILLER: {
        ctx.rotate(ang);
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        ctx.moveTo(r * 1.9, 0);
        ctx.lineTo(-r * 1.1, -r * 0.95);
        ctx.lineTo(-r * 1.1, r * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = cssColor(def.colorSecondary);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-r * 0.4, -r * 0.65);
        ctx.lineTo(-r * 0.4, r * 0.65);
        ctx.moveTo(r * 0.45, -r * 0.42);
        ctx.lineTo(r * 0.45, r * 0.42);
        ctx.stroke();
        break;
      }
      case WeaponId.IRON_ROLLER: {
        ctx.rotate(spin);
        ctx.fillStyle = cssColor(def.colorSecondary);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = cssColor(def.colorPrimary);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.85, 0);
        ctx.lineTo(r * 0.85, 0);
        ctx.moveTo(0, -r * 0.85);
        ctx.lineTo(0, r * 0.85);
        ctx.stroke();
        break;
      }
      case WeaponId.CRYO_FREEZE: {
        ctx.rotate(spin);
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          const rr = i % 2 === 0 ? r * 1.45 : r * 0.72;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        break;
      }
      case WeaponId.ACID_GLOB: {
        const wob = 1 + Math.sin(time * 22) * 0.14;
        ctx.rotate(ang);
        ctx.fillStyle = cssColor(def.colorPrimary);
        drawOvalPath(ctx, -r * 1.25 * wob, -r * 0.9, r * 1.35, r * 0.9);
        ctx.fill();
        ctx.fillStyle = cssArgb(215, 232, 255, 195);
        ctx.beginPath();
        ctx.arc(r * 0.2, -r * 0.28, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case WeaponId.PLASMA_ORB:
      case WeaponId.TESLA_LIGHTNING: {
        const pulse = 1 + Math.sin(time * 32) * 0.18;
        ctx.fillStyle = cssColor(def.colorSecondary);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.28 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case WeaponId.METEOR_SHOWER:
      case WeaponId.VOLCANO_MAKER: {
        ctx.rotate(spin * 0.7);
        ctx.fillStyle = 'rgb(74, 38, 28)';
        ctx.beginPath();
        ctx.moveTo(r * 1.2, 0);
        ctx.lineTo(r * 0.4, -r * 1.15);
        ctx.lineTo(-r * 1.05, -r * 0.75);
        ctx.lineTo(-r * 1.15, r * 0.6);
        ctx.lineTo(-r * 0.1, r * 1.15);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = cssColor(def.colorPrimary);
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }
      case WeaponId.TELEPORTER: {
        ctx.rotate(spin);
        ctx.strokeStyle = cssColor(def.colorPrimary);
        ctx.lineWidth = 2.2;
        ctx.strokeRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
        ctx.fillStyle = cssColor(def.colorSecondary);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case WeaponId.BOUNCY_BALL:
      case WeaponId.FROG_HOPPER: {
        ctx.fillStyle = cssColor(def.colorSecondary);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.28, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default: {
        ctx.fillStyle = cssColor(def.colorPrimary);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.25, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }

    ctx.restore();
  }

  private drawBeam(ctx: CanvasRenderingContext2D, b: BeamEffect): void {
    const frac = clamp(b.life / b.maxLife, 0, 1);
    const h = b.bottomY - b.topY;
    ctx.fillStyle = cssWithAlpha(b.color, frac * 120);
    ctx.fillRect(b.x - b.width * 0.95 * frac, b.topY, b.width * 1.9 * frac, h);
    ctx.fillStyle = cssWithAlpha(b.color, frac * 240);
    ctx.fillRect(b.x - b.width * 0.46 * frac, b.topY, b.width * 0.92 * frac, h);
    ctx.fillStyle = cssArgb(frac * 255, 255, 255, 255);
    ctx.fillRect(b.x - b.width * 0.17 * frac, b.topY, b.width * 0.34 * frac, h);

    // Subtle pulsing energy bands descending the beam shaft
    ctx.strokeStyle = cssArgb(frac * 210, 255, 240, 255);
    ctx.lineWidth = Math.max(1.2, 3 * frac);
    for (let y = b.topY + ((1 - frac) * 180) % 90; y < b.bottomY; y += 90) {
      const w = b.width * (0.72 + frac * 0.35);
      drawOvalPath(ctx, b.x - w, y - 6, b.x + w, y + 6);
      ctx.stroke();
    }
  }

  private drawBlackHole(ctx: CanvasRenderingContext2D, bh: BlackHoleEffect, time: number): void {
    const pulse = 1 + Math.sin(time * 18) * 0.08;
    const r = 96 * pulse;
    const grad = ctx.createRadialGradient(bh.x, bh.y, 0, bh.x, bh.y, r);
    grad.addColorStop(0.26, cssArgb(245, 10, 2, 22));
    grad.addColorStop(0.54, cssArgb(200, 168, 72, 255));
    grad.addColorStop(1, cssArgb(0, 168, 72, 255));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(bh.x, bh.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating dual accretion ellipses
    ctx.save();
    ctx.translate(bh.x, bh.y);
    ctx.rotate(time * 2.8);
    ctx.strokeStyle = cssArgb(215, 232, 168, 255);
    ctx.lineWidth = 3.2;
    drawOvalPath(ctx, -56 * pulse, -17 * pulse, 56 * pulse, 17 * pulse);
    ctx.stroke();
    ctx.rotate(Math.PI * 0.38);
    ctx.strokeStyle = cssArgb(165, 138, 72, 255);
    ctx.lineWidth = 2.4;
    drawOvalPath(ctx, -46 * pulse, -12 * pulse, 46 * pulse, 12 * pulse);
    ctx.stroke();
    ctx.restore();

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
    ctx.strokeStyle = cssWithAlpha(l.color, a * 0.52);
    ctx.lineWidth = 13;
    ctx.stroke();
    ctx.strokeStyle = cssArgb(a, 240, 252, 255);
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  private drawFirePools(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const fp of engine.firePools) {
      const frac = clamp(fp.life / fp.maxLife, 0, 1);
      const flick = Math.sin(engine.globalTime * 22 + fp.x * 0.25) * 2.5;
      ctx.fillStyle = cssArgb(frac * 215, 255, 98, 22);
      ctx.beginPath();
      ctx.arc(fp.x, fp.y, 9.5 + frac * 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = cssArgb(frac * 240, 255, 228, 82);
      ctx.beginPath();
      ctx.arc(fp.x, fp.y - 3 - Math.abs(flick), 5 * frac + 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
