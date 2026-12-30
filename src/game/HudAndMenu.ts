import {
  clamp,
  cssArgb,
  cssColor,
  cssWithAlpha,
  drawRoundRectPath,
  makeRect,
  Rect,
  rectCenterX,
  rectCenterY,
  rectContains,
  rectHeight,
  rectWidth,
  rgb,
  setRect,
} from './color';
import {
  ACT_NAMES,
  CAMPAIGN_LEVELS,
  countCompletedLevels,
  countTotalStars,
  getCampaignLevel,
} from './Campaign';
import { GameEngine } from './GameEngine';
import { CameraTransform } from './GameRenderer';
import {
  AppScreen,
  ArsenalMode,
  BIOME_THEMES,
  DIFFICULTIES,
  GameMode,
  getArsenalLabel,
  getDifficultySpec,
  getMapSizeSpec,
  getWindModeSpec,
  MAP_SIZES,
  Tank,
  TurnPhase,
  WeaponId,
  WIND_MODES,
} from './GameModels';
import { ALL_WEAPONS, drawWeaponIcon, getWeapon } from './Weapons';

export class HudAndMenu {
  private readonly engine: GameEngine;

  viewW = 1280;
  viewH = 720;
  u = 1.6;
  topBarH = 74;
  bottomSafeH = 118;

  readonly playAreaRect: Rect = makeRect();

  // Vertical sliders (KĄT left, SIŁA right)
  private readonly leftRailRect: Rect = makeRect();
  private readonly rightRailRect: Rect = makeRect();
  private readonly rectAnglePlus: Rect = makeRect();
  private readonly rectAngleTrack: Rect = makeRect();
  private readonly rectAngleMinus: Rect = makeRect();
  private readonly rectPowerPlus: Rect = makeRect();
  private readonly rectPowerTrack: Rect = makeRect();
  private readonly rectPowerMinus: Rect = makeRect();

  // Bottom action dock
  private readonly rectMoveL: Rect = makeRect();
  private readonly rectMoveR: Rect = makeRect();
  private readonly rectWeaponBtn: Rect = makeRect();
  private readonly rectFireBtn: Rect = makeRect();

  // Top utility bar
  private readonly rectBtnAimPan: Rect = makeRect();
  private readonly rectBtnZoom: Rect = makeRect();
  private readonly rectBtnSpeed: Rect = makeRect();
  private readonly rectBtnMusic: Rect = makeRect();
  private readonly rectBtnMute: Rect = makeRect();
  private readonly rectBtnMenu: Rect = makeRect();

  // Weapon drawer
  private readonly drawerRect: Rect = makeRect();
  private readonly drawerCloseRect: Rect = makeRect();
  private weaponCardRects: Array<{ id: WeaponId; rect: Rect }> = [];
  private drawerScrollY = 0;
  private maxDrawerScroll = 0;
  private pressedWeaponId: WeaponId | null = null;

  // Menu / Campaign / Victory
  private menuTab: 'FREE_PLAY' | 'CAMPAIGN' = 'FREE_PLAY';
  private selectedAct = 1;
  private selectedLevelId = 1;
  private menuButtons: Array<{ id: string; rect: Rect }> = [];
  private actTabRects: Array<{ act: number; rect: Rect }> = [];
  private levelCardRects: Array<{ id: number; rect: Rect }> = [];
  private readonly rectTabFree: Rect = makeRect();
  private readonly rectTabCampaign: Rect = makeRect();
  private readonly rectStartBattle: Rect = makeRect();
  private readonly rectStartCampaign: Rect = makeRect();
  private readonly rectRematch: Rect = makeRect();
  private readonly rectBackMenu: Rect = makeRect();
  private readonly rectNextLevel: Rect = makeRect();
  private readonly rectVictoryCampaign: Rect = makeRect();

  // Control state
  holdingMoveDir = 0;
  private holdingAngleDir = 0;
  private holdingPowerDir = 0;
  private stepHoldDelay = 0;
  private stepRepeatTimer = 0;
  private panMode = false;

  private activeControlPointer: number | null = null;
  private activePointers = new Map<number, { x: number; y: number }>();
  private draggingAngle = false;
  private draggingPower = false;
  private weaponBtnPressed = false;

  // Touch/mouse slingshot aim
  private touchAiming = false;
  private aimEngaged = false;
  private aimStartX = 0;
  private aimStartY = 0;
  private aimFingerX = 0;
  private aimFingerY = 0;

  // Weapon drawer scrolling
  private draggingDrawer = false;
  private drawerStartY = 0;
  private lastDrawerTouchY = 0;
  private drawerTouchMoved = false;

  // Map panning
  private panningMap = false;
  private lastPanX = 0;
  private lastPanY = 0;

  constructor(engine: GameEngine) {
    this.engine = engine;
    const unlocked = clamp(this.engine.campaignProgress.unlockedLevel, 1, 50);
    this.selectedLevelId = unlocked;
    this.selectedAct = getCampaignLevel(unlocked).act;
  }

  onResize(w: number, h: number): void {
    this.viewW = w;
    this.viewH = h;
    this.u = clamp(Math.min(h / 390, w / 790), 0.75, 4.2);
    this.topBarH = 46 * this.u;
    this.bottomSafeH = 74 * this.u;
    this.layoutHud();
  }

  resetControls(): void {
    this.holdingMoveDir = 0;
    this.holdingAngleDir = 0;
    this.holdingPowerDir = 0;
    this.draggingAngle = false;
    this.draggingPower = false;
    this.weaponBtnPressed = false;
    this.touchAiming = false;
    this.aimEngaged = false;
    this.panningMap = false;
    this.draggingDrawer = false;
    this.pressedWeaponId = null;
    this.activeControlPointer = null;
  }

  update(dt: number): void {
    const t = this.engine.activeTank();
    const canAct =
      this.engine.screen === AppScreen.PLAYING &&
      !this.engine.weaponDrawerOpen &&
      this.engine.phase === TurnPhase.AIMING &&
      t !== null &&
      !t.isBot;
    if (!canAct || !t) {
      this.holdingAngleDir = 0;
      this.holdingPowerDir = 0;
      this.holdingMoveDir = 0;
      return;
    }
    if (this.holdingAngleDir !== 0 || this.holdingPowerDir !== 0) {
      if (this.stepHoldDelay > 0) {
        this.stepHoldDelay -= dt;
      } else {
        this.stepRepeatTimer -= dt;
        if (this.stepRepeatTimer <= 0) {
          this.stepRepeatTimer = 0.052;
          if (this.holdingAngleDir !== 0) {
            t.angleDeg = clamp(t.angleDeg + this.holdingAngleDir, 0, 180);
          }
          if (this.holdingPowerDir !== 0) {
            t.power = clamp(t.power + this.holdingPowerDir, 10, 100);
          }
        }
      }
    }
  }

  private layoutHud(): void {
    const u = this.u;
    const margin = 8 * u;
    const railW = 76 * u;
    const railTop = this.topBarH + 6 * u;
    const railBot = this.viewH - margin;

    setRect(this.leftRailRect, margin, railTop, margin + railW, railBot);
    this.layoutVerticalRail(this.leftRailRect, this.rectAnglePlus, this.rectAngleTrack, this.rectAngleMinus);

    setRect(this.rightRailRect, this.viewW - margin - railW, railTop, this.viewW - margin, railBot);
    this.layoutVerticalRail(this.rightRailRect, this.rectPowerPlus, this.rectPowerTrack, this.rectPowerMinus);

    const innerL = this.leftRailRect.right + 10 * u;
    const innerR = this.rightRailRect.left - 10 * u;
    const innerW = Math.max(240 * u, innerR - innerL);
    const dockH = 58 * u;
    const dockTop = this.viewH - dockH - margin;
    const gap = 10 * u;
    const moveGap = 6 * u;

    const moveW = Math.min(84 * u, innerW * 0.145);
    const fireW = Math.min(152 * u, innerW * 0.245);
    const weaponW = Math.max(120 * u, innerW - (moveW * 2 + moveGap) - fireW - gap * 2);

    const totalDockW = moveW * 2 + moveGap + gap + weaponW + gap + fireW;
    let curX = (innerL + innerR - totalDockW) * 0.5;

    setRect(this.rectMoveL, curX, dockTop, curX + moveW, dockTop + dockH);
    curX += moveW + moveGap;
    setRect(this.rectMoveR, curX, dockTop, curX + moveW, dockTop + dockH);
    curX += moveW + gap;
    setRect(this.rectWeaponBtn, curX, dockTop, curX + weaponW, dockTop + dockH);
    curX += weaponW + gap;
    setRect(this.rectFireBtn, curX, dockTop, curX + fireW, dockTop + dockH);

    // Top bar icon buttons
    const iconH = 34 * u;
    const iconW = 40 * u;
    const ty = (this.topBarH - iconH) * 0.5;
    const topGap = 5 * u;
    let rx = this.viewW - margin;
    setRect(this.rectBtnMenu, rx - iconW, ty, rx, ty + iconH);
    rx -= iconW + topGap;
    setRect(this.rectBtnMute, rx - iconW, ty, rx, ty + iconH);
    rx -= iconW + topGap;
    setRect(this.rectBtnMusic, rx - iconW, ty, rx, ty + iconH);
    rx -= iconW + topGap;
    setRect(this.rectBtnSpeed, rx - iconW * 0.9, ty, rx, ty + iconH);
    rx -= iconW * 0.9 + topGap;
    setRect(this.rectBtnZoom, rx - iconW * 1.1, ty, rx, ty + iconH);
    rx -= iconW * 1.1 + topGap;
    setRect(this.rectBtnAimPan, rx - iconW * 1.05, ty, rx, ty + iconH);

    const uiGap = 6 * u;
    const statusBarBottom = this.topBarH + 35 * u;
    const pLeft = this.leftRailRect.right + uiGap;
    const pTop = statusBarBottom + uiGap;
    const pRight = Math.max(pLeft + 100, this.rightRailRect.left - uiGap);
    const pBottom = Math.max(pTop + 100, dockTop - uiGap);
    setRect(this.playAreaRect, pLeft, pTop, pRight, pBottom);
  }

  private layoutVerticalRail(rail: Rect, plus: Rect, track: Rect, minus: Rect): void {
    const u = this.u;
    const pad = 7 * u;
    const headerH = 44 * u;
    const btnH = 54 * u;
    const btnGap = 8 * u;

    setRect(plus, rail.left + pad, rail.top + headerH, rail.right - pad, rail.top + headerH + btnH);
    setRect(minus, rail.left + pad, rail.bottom - pad - btnH, rail.right - pad, rail.bottom - pad);

    const trackW = 32 * u;
    const tTop = plus.bottom + btnGap;
    const tBot = minus.top - btnGap;
    const cx = rectCenterX(rail);
    setRect(track, cx - trackW * 0.5, tTop, cx + trackW * 0.5, Math.max(tTop + 20 * u, tBot));
  }

  draw(ctx: CanvasRenderingContext2D, cam: CameraTransform): void {
    switch (this.engine.screen) {
      case AppScreen.MENU:
        this.drawMenu(ctx);
        break;
      case AppScreen.PLAYING:
        if (this.touchAiming && this.aimEngaged && !this.engine.weaponDrawerOpen) {
          this.drawTouchAimOverlay(ctx, cam);
        }
        this.drawTopBar(ctx);
        this.drawTopStatusAndMoveBar(ctx);
        this.drawVerticalControls(ctx);
        this.drawBottomDock(ctx);
        this.drawBanner(ctx);
        if (this.engine.weaponDrawerOpen) this.drawWeaponDrawer(ctx);
        break;
      case AppScreen.VICTORY:
        this.drawTopBar(ctx);
        this.drawVictory(ctx);
        break;
    }
  }

  private setFont(ctx: CanvasRenderingContext2D, size: number, align: CanvasTextAlign = 'center'): void {
    ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = align;
  }

  private drawTouchAimOverlay(ctx: CanvasRenderingContext2D, cam: CameraTransform): void {
    const t = this.engine.activeTank();
    if (!t) return;
    const u = this.u;
    const pivotSX = t.x * cam.scale + cam.offsetX;
    const pivotSY = (t.y - 16) * cam.scale + cam.offsetY;

    const powFrac = clamp((t.power - 10) / 90, 0, 1);
    const lineColor =
      powFrac < 0.4 ? rgb(92, 232, 255) : powFrac < 0.72 ? rgb(255, 224, 88) : rgb(255, 98, 48);

    ctx.lineCap = 'round';
    ctx.strokeStyle = cssWithAlpha(lineColor, 95);
    ctx.lineWidth = 9 * u;
    ctx.beginPath();
    ctx.moveTo(pivotSX, pivotSY);
    ctx.lineTo(this.aimFingerX, this.aimFingerY);
    ctx.stroke();

    ctx.strokeStyle = cssWithAlpha(lineColor, 235);
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(pivotSX, pivotSY);
    ctx.lineTo(this.aimFingerX, this.aimFingerY);
    ctx.stroke();

    const minD = 20 * u;
    const maxD = Math.min(this.viewW, this.viewH) * 0.42;
    const dx = this.aimFingerX - pivotSX;
    const dy = this.aimFingerY - pivotSY;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    ctx.fillStyle = cssArgb(180, 255, 255, 255);
    for (const pct of [0.25, 0.5, 0.75, 1.0]) {
      const d = minD + (maxD - minD) * pct;
      const mx = pivotSX + ux * d;
      const my = pivotSY + uy * d;
      ctx.beginPath();
      ctx.arc(mx, my, pct === 1 ? 4.2 * u : 2.6 * u, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = cssColor(lineColor);
    ctx.lineWidth = 2.6 * u;
    const r = 18 * u;
    ctx.beginPath();
    ctx.arc(this.aimFingerX, this.aimFingerY, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(this.aimFingerX, this.aimFingerY, r * 0.35, 0, Math.PI * 2);
    ctx.stroke();

    const pillW = 128 * u;
    const pillH = 30 * u;
    const px = clamp(this.aimFingerX, pillW * 0.5 + 10 * u, this.viewW - pillW * 0.5 - 10 * u);
    const py = Math.max(this.aimFingerY - 46 * u, this.playAreaRect.top + 18 * u);
    drawRoundRectPath(ctx, px - pillW * 0.5, py - pillH * 0.5, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = cssArgb(230, 14, 16, 30);
    ctx.fill();
    ctx.strokeStyle = cssColor(lineColor);
    ctx.lineWidth = 2 * u;
    ctx.stroke();

    this.setFont(ctx, 14.5 * u, 'center');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.round(t.angleDeg)}°  •  ${Math.round(t.power)}%`, px, py + 5 * u);
  }

  private drawMenu(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    this.menuButtons = [];
    this.actTabRects = [];
    this.levelCardRects = [];
    ctx.fillStyle = cssArgb(142, 10, 8, 22);
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const cardW = Math.min(this.viewW * 0.94, 740 * u);
    const cardH = Math.min(this.viewH * 0.92, 376 * u);
    const left = (this.viewW - cardW) * 0.5;
    const top = (this.viewH - cardH) * 0.5;

    const grad = ctx.createLinearGradient(left, top, left, top + cardH);
    grad.addColorStop(0, cssArgb(242, 26, 20, 48));
    grad.addColorStop(1, cssArgb(246, 14, 16, 30));
    drawRoundRectPath(ctx, left, top, cardW, cardH, 18 * u);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = cssArgb(165, 175, 115, 255);
    ctx.lineWidth = 2.2 * u;
    ctx.stroke();

    this.setFont(ctx, 29 * u, 'center');
    ctx.fillStyle = 'rgb(255, 220, 92)';
    ctx.fillText('IRON VOLLEY', this.viewW * 0.5, top + 32 * u);

    // Mode switch tabs: Free Play | Campaign (50)
    const tabGap = 10 * u;
    const tabsW = Math.min(cardW - 40 * u, 420 * u);
    const singleTabW = (tabsW - tabGap) * 0.5;
    const tabH = 28 * u;
    const tabTop = top + 41 * u;
    const tabsLeft = this.viewW * 0.5 - tabsW * 0.5;

    setRect(this.rectTabFree, tabsLeft, tabTop, tabsLeft + singleTabW, tabTop + tabH);
    setRect(
      this.rectTabCampaign,
      tabsLeft + singleTabW + tabGap,
      tabTop,
      tabsLeft + tabsW,
      tabTop + tabH
    );

    const drawModeTab = (r: Rect, label: string, active: boolean): void => {
      drawRoundRectPath(ctx, r.left, r.top, rectWidth(r), rectHeight(r), 9 * u);
      ctx.fillStyle = active ? cssArgb(240, 88, 60, 162) : cssArgb(180, 34, 28, 58);
      ctx.fill();
      ctx.strokeStyle = active ? 'rgb(255, 222, 94)' : cssArgb(120, 130, 165, 210);
      ctx.lineWidth = (active ? 2.0 : 1.2) * u;
      ctx.stroke();
      this.setFont(ctx, 12.2 * u, 'center');
      ctx.fillStyle = active ? '#ffffff' : 'rgb(198, 190, 232)';
      ctx.fillText(label, rectCenterX(r), rectCenterY(r) + 4.3 * u);
    };

    const doneCount = countCompletedLevels(this.engine.campaignProgress);
    drawModeTab(this.rectTabFree, 'TRYB SWOBODNY', this.menuTab === 'FREE_PLAY');
    drawModeTab(
      this.rectTabCampaign,
      doneCount > 0 ? `KAMPANIA (${doneCount}/50)` : 'KAMPANIA (50)',
      this.menuTab === 'CAMPAIGN'
    );

    if (this.menuTab === 'CAMPAIGN') {
      this.drawCampaignPanel(ctx, left, top, cardW, cardH);
      return;
    }

    this.setFont(ctx, 12.2 * u, 'center');
    ctx.fillStyle = 'rgb(198, 175, 245)';
    ctx.fillText('30 broni • zniszczalny teren • zrzuty ze spadochronem', this.viewW * 0.5, top + 85 * u);

    const colGap = 16 * u;
    const padX = 20 * u;
    const colW = (cardW - colGap - padX * 2) * 0.5;
    const c1X = left + padX;
    const c2X = c1X + colW + colGap;
    const rowStart = top + 95 * u;
    const rowH = Math.min(44 * u, (cardH - 166 * u) / 4 - 5 * u);
    const rowStep = rowH + 6 * u;
    const cfg = this.engine.config;

    this.drawOptionRow(ctx, c1X, rowStart, colW, rowH, 'Gracze (ekran):', `${cfg.humanPlayers}`, 'H_DEC', 'H_INC');
    this.drawOptionRow(ctx, c1X, rowStart + rowStep, colW, rowH, 'Boty (AI):', `${cfg.botPlayers}`, 'B_DEC', 'B_INC');
    this.drawOptionRow(ctx, c1X, rowStart + rowStep * 2, colW, rowH, 'Poziom AI:', getDifficultySpec(cfg.difficulty).label, 'D_DEC', 'D_INC');
    this.drawOptionRow(ctx, c1X, rowStart + rowStep * 3, colW, rowH, 'Zrzuty paczek:', `co ${cfg.dropInterval} rundy`, 'DR_DEC', 'DR_INC');

    this.drawOptionRow(ctx, c2X, rowStart, colW, rowH, 'Rozmiar mapy:', getMapSizeSpec(cfg.mapSize).label, 'M_DEC', 'M_INC');
    const biomeName = cfg.biomeIndex === 4 ? 'Losowy' : BIOME_THEMES[cfg.biomeIndex].label;
    this.drawOptionRow(ctx, c2X, rowStart + rowStep, colW, rowH, 'Biom / Niebo:', biomeName, 'BI_DEC', 'BI_INC');
    this.drawOptionRow(ctx, c2X, rowStart + rowStep * 2, colW, rowH, 'Wiatr:', getWindModeSpec(cfg.windMode).label, 'W_DEC', 'W_INC');
    this.drawOptionRow(ctx, c2X, rowStart + rowStep * 3, colW, rowH, 'Arsenał:', getArsenalLabel(cfg.arsenalMode), 'AR_DEC', 'AR_INC');

    const totalTanks = clamp(cfg.humanPlayers + cfg.botPlayers, 2, 6);
    this.setFont(ctx, 12 * u, 'center');
    ctx.fillStyle = 'rgb(160, 220, 255)';
    ctx.fillText(`Łącznie na mapie: ${totalTanks} czołgów (min. 2, maks. 6)`, this.viewW * 0.5, top + cardH - 59 * u);

    const bw = cardW * 0.46;
    const bh = 42 * u;
    setRect(
      this.rectStartBattle,
      this.viewW * 0.5 - bw * 0.5,
      top + cardH - bh - 11 * u,
      this.viewW * 0.5 + bw * 0.5,
      top + cardH - 11 * u
    );
    this.drawPrimaryButton(ctx, this.rectStartBattle, 'ROZPOCZNIJ BITWĘ!', true);
  }

  private drawCampaignPanel(
    ctx: CanvasRenderingContext2D,
    left: number,
    top: number,
    cardW: number,
    cardH: number
  ): void {
    const u = this.u;
    const padX = 18 * u;
    const innerW = cardW - padX * 2;
    const prog = this.engine.campaignProgress;
    const unlocked = prog.unlockedLevel;
    const totalStars = countTotalStars(prog);
    const done = countCompletedLevels(prog);

    // Subtitle with active act + overall progress
    this.setFont(ctx, 11.8 * u, 'center');
    ctx.fillStyle = 'rgb(206, 224, 255)';
    ctx.fillText(
      `${ACT_NAMES[this.selectedAct - 1]}   •   Ukończono: ${done}/50   •   ★ ${totalStars}/150`,
      this.viewW * 0.5,
      top + 85 * u
    );

    // 5 Act tabs
    const actLabels = ['AKT I', 'AKT II', 'AKT III', 'AKT IV', 'AKT V'];
    const actGap = 6 * u;
    const actW = (innerW - actGap * 4) / 5;
    const actH = 25 * u;
    const actTop = top + 93 * u;
    for (let a = 1; a <= 5; a++) {
      const ax = left + padX + (a - 1) * (actW + actGap);
      const r: Rect = { left: ax, top: actTop, right: ax + actW, bottom: actTop + actH };
      this.actTabRects.push({ act: a, rect: r });

      const active = a === this.selectedAct;
      const startLv = (a - 1) * 10 + 1;
      const actUnlocked = unlocked >= startLv;
      let actDone = 0;
      for (let id = startLv; id < startLv + 10; id++) {
        if (prog.completed[id]) actDone++;
      }

      drawRoundRectPath(ctx, r.left, r.top, rectWidth(r), rectHeight(r), 7 * u);
      ctx.fillStyle = active
        ? cssArgb(240, 82, 58, 152)
        : actUnlocked
          ? cssArgb(190, 38, 32, 66)
          : cssArgb(120, 24, 24, 38);
      ctx.fill();
      ctx.strokeStyle = active
        ? 'rgb(255, 220, 92)'
        : actUnlocked
          ? cssArgb(115, 130, 175, 220)
          : cssArgb(65, 90, 95, 115);
      ctx.lineWidth = (active ? 1.9 : 1.1) * u;
      ctx.stroke();

      this.setFont(ctx, 10.8 * u, 'center');
      ctx.fillStyle = active ? '#ffffff' : actUnlocked ? 'rgb(200, 210, 238)' : 'rgb(122, 128, 145)';
      ctx.fillText(`${actLabels[a - 1]} (${actDone}/10)`, rectCenterX(r), rectCenterY(r) + 3.8 * u);
    }

    // 5x2 Level grid for the selected act
    const bh = 40 * u;
    const btnBottom = top + cardH - 10 * u;
    const btnTop = btnBottom - bh;
    const briefH = 52 * u;
    const briefTop = btnTop - 8 * u - briefH;
    const gridTop = actTop + actH + 8 * u;
    const gridH = Math.max(92 * u, briefTop - 8 * u - gridTop);
    const cols = 5;
    const rows = 2;
    const gGapX = 8 * u;
    const gGapY = 7 * u;
    const cellW = (innerW - gGapX * (cols - 1)) / cols;
    const cellH = (gridH - gGapY * (rows - 1)) / rows;

    const actLevels = CAMPAIGN_LEVELS.filter((lv) => lv.act === this.selectedAct);
    for (let i = 0; i < actLevels.length; i++) {
      const lv = actLevels[i];
      const rIdx = Math.floor(i / cols);
      const cIdx = i % cols;
      const cx = left + padX + cIdx * (cellW + gGapX);
      const cy = gridTop + rIdx * (cellH + gGapY);
      const cellRect: Rect = { left: cx, top: cy, right: cx + cellW, bottom: cy + cellH };
      this.levelCardRects.push({ id: lv.id, rect: cellRect });

      const isUnlocked = lv.id <= unlocked;
      const isSelected = lv.id === this.selectedLevelId;
      const rec = prog.completed[lv.id];
      const isBoss = Boolean(lv.bossName);

      drawRoundRectPath(ctx, cx, cy, cellW, cellH, 9 * u);
      if (isSelected) {
        ctx.fillStyle = isBoss ? cssArgb(245, 98, 42, 46) : cssArgb(245, 68, 52, 128);
      } else if (!isUnlocked) {
        ctx.fillStyle = cssArgb(135, 22, 22, 34);
      } else if (isBoss) {
        ctx.fillStyle = cssArgb(220, 74, 30, 38);
      } else if (rec) {
        ctx.fillStyle = cssArgb(215, 36, 56, 72);
      } else {
        ctx.fillStyle = cssArgb(205, 36, 34, 62);
      }
      ctx.fill();

      ctx.strokeStyle = isSelected
        ? 'rgb(255, 226, 94)'
        : isBoss && isUnlocked
          ? 'rgb(255, 130, 78)'
          : rec
            ? 'rgb(106, 224, 152)'
            : isUnlocked
              ? cssArgb(135, 148, 185, 230)
              : cssArgb(70, 95, 100, 120);
      ctx.lineWidth = (isSelected ? 2.3 : 1.3) * u;
      ctx.stroke();

      // Level number
      this.setFont(ctx, 13.5 * u, 'left');
      ctx.fillStyle = isUnlocked ? (isBoss ? 'rgb(255, 198, 92)' : '#ffffff') : 'rgb(112, 118, 135)';
      ctx.fillText(`#${lv.id}`, cx + 7 * u, cy + 17 * u);

      // Stars or lock/boss indicator
      if (!isUnlocked) {
        this.setFont(ctx, 12 * u, 'right');
        ctx.fillStyle = 'rgb(122, 128, 145)';
        ctx.fillText('🔒', cx + cellW - 7 * u, cy + 17 * u);
      } else if (rec) {
        const starStr = '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars);
        this.setFont(ctx, 10.8 * u, 'right');
        ctx.fillStyle = 'rgb(255, 220, 82)';
        ctx.fillText(starStr, cx + cellW - 6 * u, cy + 16 * u);
      } else if (isBoss) {
        this.setFont(ctx, 9.2 * u, 'right');
        ctx.fillStyle = 'rgb(255, 142, 82)';
        ctx.fillText('BOSS', cx + cellW - 6 * u, cy + 15.5 * u);
      }

      // Mission short title
      const maxTitleChars = 15;
      const shortTitle =
        lv.title.length > maxTitleChars ? `${lv.title.slice(0, maxTitleChars - 1)}…` : lv.title;
      this.setFont(ctx, 10.2 * u, 'left');
      ctx.fillStyle = isUnlocked ? 'rgb(218, 228, 250)' : 'rgb(104, 110, 128)';
      ctx.fillText(shortTitle, cx + 7 * u, cy + cellH - 18 * u);

      // Bottom subtle status/modifier count
      this.setFont(ctx, 9.2 * u, 'left');
      ctx.fillStyle = isBoss && isUnlocked ? 'rgb(255, 178, 125)' : 'rgb(150, 198, 232)';
      const subLabel = isBoss
        ? `Boss ${lv.bossHp ?? lv.botHp} HP`
        : `${lv.botCount} ${lv.botCount === 1 ? 'bot' : 'boty'} • ${lv.botHp} HP`;
      ctx.fillText(subLabel, cx + 7 * u, cy + cellH - 6 * u);
    }

    // Selected mission briefing bar
    const selLvl = getCampaignLevel(this.selectedLevelId);
    const selUnlocked = selLvl.id <= unlocked;
    const selRec = prog.completed[selLvl.id];

    drawRoundRectPath(ctx, left + padX, briefTop, innerW, briefH, 10 * u);
    ctx.fillStyle = cssArgb(215, 22, 24, 46);
    ctx.fill();
    ctx.strokeStyle = selLvl.bossName ? 'rgb(255, 140, 78)' : cssArgb(145, 140, 185, 255);
    ctx.lineWidth = 1.4 * u;
    ctx.stroke();

    const enemyDesc = selLvl.bossName
      ? `BOSS: ${selLvl.bossName} (${selLvl.bossHp ?? selLvl.botHp} HP)${selLvl.botCount > 0 ? ` + ${selLvl.botCount} esk.` : ''}`
      : `${selLvl.botCount} ${selLvl.botCount === 1 ? 'przeciwnik' : 'przeciwników'} (${selLvl.botHp} HP)`;
    const hpNote = selLvl.playerHp !== 100 ? ` • Ty: ${selLvl.playerHp} HP` : '';

    this.setFont(ctx, 12.2 * u, 'left');
    ctx.fillStyle = 'rgb(255, 226, 102)';
    ctx.fillText(`Misja ${selLvl.id}: ${selLvl.title}`, left + padX + 12 * u, briefTop + 19 * u);

    this.setFont(ctx, 10.6 * u, 'right');
    ctx.fillStyle = selLvl.bossName ? 'rgb(255, 168, 108)' : 'rgb(200, 220, 248)';
    ctx.fillText(`${enemyDesc}${hpNote}`, left + padX + innerW - 12 * u, briefTop + 19 * u);

    // Modifiers line (clipped so it never overflows)
    const modText =
      selLvl.modifiers.length > 0 ? selLvl.modifiers.join('  •  ') : 'Standardowe zasady bitwy';
    ctx.save();
    ctx.beginPath();
    ctx.rect(left + padX + 10 * u, briefTop + 25 * u, innerW - 20 * u, briefH - 28 * u);
    ctx.clip();
    this.setFont(ctx, 10.4 * u, 'left');
    ctx.fillStyle = 'rgb(162, 220, 255)';
    ctx.fillText(modText, left + padX + 12 * u, briefTop + 40 * u);
    ctx.restore();

    if (selRec) {
      this.setFont(ctx, 10.2 * u, 'right');
      ctx.fillStyle = 'rgb(138, 238, 170)';
      ctx.fillText(
        `Rekord: ${selRec.bestScore} pkt (${selRec.bestRounds} rund)`,
        left + padX + innerW - 12 * u,
        briefTop + 40 * u
      );
    }

    // Start Campaign button
    const bw = cardW * 0.46;
    setRect(
      this.rectStartCampaign,
      this.viewW * 0.5 - bw * 0.5,
      btnTop,
      this.viewW * 0.5 + bw * 0.5,
      btnBottom
    );
    this.drawPrimaryButton(
      ctx,
      this.rectStartCampaign,
      selUnlocked ? `ZAGRAJ MISJĘ #${selLvl.id}` : 'ZABLOKOWANA',
      selUnlocked
    );
  }

  private drawPrimaryButton(ctx: CanvasRenderingContext2D, r: Rect, label: string, enabled: boolean): void {
    const u = this.u;
    const bh = rectHeight(r);
    const btnGrad = ctx.createLinearGradient(r.left, r.top, r.left, r.bottom);
    if (enabled) {
      btnGrad.addColorStop(0, 'rgb(255, 168, 42)');
      btnGrad.addColorStop(1, 'rgb(225, 72, 28)');
    } else {
      btnGrad.addColorStop(0, 'rgb(74, 76, 92)');
      btnGrad.addColorStop(1, 'rgb(48, 50, 64)');
    }
    drawRoundRectPath(ctx, r.left, r.top, rectWidth(r), bh, bh * 0.35);
    ctx.fillStyle = btnGrad;
    ctx.fill();
    ctx.strokeStyle = enabled ? 'rgb(255, 240, 165)' : 'rgb(112, 118, 136)';
    ctx.lineWidth = (enabled ? 2.2 : 1.4) * u;
    ctx.stroke();

    this.setFont(ctx, 17 * u, 'center');
    ctx.fillStyle = enabled ? '#ffffff' : 'rgb(185, 190, 206)';
    ctx.fillText(label, rectCenterX(r), rectCenterY(r) + 6 * u);
  }

  private drawOptionRow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    decId: string,
    incId: string
  ): void {
    const u = this.u;
    drawRoundRectPath(ctx, x, y, w, h, 10 * u);
    ctx.fillStyle = cssArgb(155, 42, 34, 72);
    ctx.fill();

    const btnSz = h * 0.80;
    const pad = (h - btnSz) * 0.5;
    const decRect: Rect = {
      left: x + w - btnSz * 2.15 - pad * 2.4,
      top: y + pad,
      right: x + w - btnSz * 1.15 - pad * 2.4,
      bottom: y + pad + btnSz,
    };
    const incRect: Rect = {
      left: x + w - btnSz - pad,
      top: y + pad,
      right: x + w - pad,
      bottom: y + pad + btnSz,
    };

    ctx.fillStyle = cssArgb(230, 74, 62, 118);
    drawRoundRectPath(ctx, decRect.left, decRect.top, rectWidth(decRect), rectHeight(decRect), 8 * u);
    ctx.fill();
    drawRoundRectPath(ctx, incRect.left, incRect.top, rectWidth(incRect), rectHeight(incRect), 8 * u);
    ctx.fill();

    this.setFont(ctx, btnSz * 0.52, 'center');
    ctx.fillStyle = '#ffffff';
    ctx.fillText('◀', rectCenterX(decRect), rectCenterY(decRect) + btnSz * 0.18);
    ctx.fillText('▶', rectCenterX(incRect), rectCenterY(incRect) + btnSz * 0.18);

    this.setFont(ctx, 12.2 * u, 'left');
    ctx.fillStyle = 'rgb(200, 210, 232)';
    ctx.fillText(label, x + 10 * u, y + h * 0.40);
    this.setFont(ctx, 14 * u, 'left');
    ctx.fillStyle = 'rgb(255, 224, 108)';
    ctx.fillText(value, x + 10 * u, y + h * 0.82);

    this.menuButtons.push({ id: decId, rect: decRect });
    this.menuButtons.push({ id: incId, rect: incRect });
  }

  private drawTopBar(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    const grad = ctx.createLinearGradient(0, 0, 0, this.topBarH + 10 * u);
    grad.addColorStop(0, cssArgb(205, 8, 10, 22));
    grad.addColorStop(1, cssArgb(0, 8, 10, 22));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.topBarH + 10 * u);

    const maxBadgesArea = this.rectBtnAimPan.left - 12 * u;
    const count = Math.max(1, this.engine.tanks.length);
    const badgeGap = 5 * u;
    const badgeW = Math.min(102 * u, (maxBadgesArea - 8 * u - (count - 1) * badgeGap) / count);
    const activeId = this.engine.activeTank()?.id ?? -1;

    let bx = 8 * u;
    const by = 5 * u;
    const bh = this.topBarH - 10 * u;
    for (const t of this.engine.tanks) {
      drawRoundRectPath(ctx, bx, by, badgeW, bh, 8 * u);
      ctx.fillStyle = !t.alive
        ? cssArgb(120, 28, 28, 34)
        : t.id === activeId
          ? cssArgb(235, 56, 46, 94)
          : cssArgb(175, 20, 22, 36);
      ctx.fill();
      if (t.id === activeId && t.alive) {
        ctx.strokeStyle = 'rgb(255, 225, 88)';
        ctx.lineWidth = 2 * u;
        ctx.stroke();
      }
      this.setFont(ctx, 11.2 * u, 'left');
      ctx.fillStyle = t.alive ? cssColor(t.colorTrim) : '#9ca3af';
      ctx.fillText(t.name.slice(0, 9), bx + 5 * u, by + bh * 0.39);

      const hpStr = t.alive ? `${t.hp} HP` : 'KO';
      this.setFont(ctx, 10.5 * u, 'left');
      ctx.fillStyle = t.alive ? '#ffffff' : 'rgb(255, 92, 92)';
      ctx.fillText(hpStr, bx + 5 * u, by + bh * 0.72);

      if (t.alive) {
        const frac = clamp(t.hp / t.maxHp, 0, 1);
        const barY = by + bh - 5.5 * u;
        ctx.fillStyle = cssArgb(150, 0, 0, 0);
        ctx.fillRect(bx + 5 * u, barY, badgeW - 10 * u, 3.2 * u);
        ctx.fillStyle = cssColor(t.colorLight);
        ctx.fillRect(bx + 5 * u, barY, (badgeW - 10 * u) * frac, 3.2 * u);
      }
      bx += badgeW + badgeGap;
    }

    this.drawTopIconBtn(ctx, this.rectBtnAimPan, this.panMode ? '✋' : '🎯', !this.panMode);
    this.drawTopIconBtn(ctx, this.rectBtnZoom, this.engine.overviewZoom ? '1:1' : 'MAP', this.engine.overviewZoom);
    this.drawTopIconBtn(ctx, this.rectBtnSpeed, `${Math.trunc(this.engine.botSpeedMultiplier)}x`, this.engine.botSpeedMultiplier > 1);
    this.drawTopIconBtn(ctx, this.rectBtnMusic, this.engine.sound.musicMuted ? '♪×' : '♫', !this.engine.sound.musicMuted && !this.engine.sound.muted);
    this.drawTopIconBtn(ctx, this.rectBtnMute, this.engine.sound.muted ? 'OFF' : 'SFX', !this.engine.sound.muted);
    this.drawTopIconBtn(ctx, this.rectBtnMenu, '≡', false);
  }

  private drawTopIconBtn(ctx: CanvasRenderingContext2D, r: Rect, label: string, active: boolean): void {
    const u = this.u;
    drawRoundRectPath(ctx, r.left, r.top, rectWidth(r), rectHeight(r), 9 * u);
    ctx.fillStyle = active ? cssArgb(235, 88, 62, 168) : cssArgb(200, 28, 32, 50);
    ctx.fill();
    ctx.strokeStyle = active ? 'rgb(215, 175, 255)' : cssArgb(135, 145, 165, 200);
    ctx.lineWidth = 1.6 * u;
    ctx.stroke();

    this.setFont(ctx, label.length <= 2 ? 14.5 * u : 11.8 * u, 'center');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, rectCenterX(r), rectCenterY(r) + 4.5 * u);
  }

  private drawTopStatusAndMoveBar(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    const t = this.engine.activeTank();
    const barW = Math.min(this.rightRailRect.left - this.leftRailRect.right - 20 * u, 440 * u);
    const barH = 30 * u;
    const bx = this.viewW * 0.5 - barW * 0.5;
    const by = this.topBarH + 5 * u;

    drawRoundRectPath(ctx, bx, by, barW, barH, barH * 0.5);
    ctx.fillStyle = cssArgb(195, 14, 18, 32);
    ctx.fill();
    ctx.strokeStyle = cssArgb(145, 155, 180, 225);
    ctx.lineWidth = 1.5 * u;
    ctx.stroke();

    // Left half: mission/round + wind label + directional wind meter
    const lvl = this.engine.mode === GameMode.CAMPAIGN ? this.engine.activeCampaignLevel : null;
    const roundTag = lvl
      ? lvl.turnLimit != null
        ? `M${lvl.id} R${this.engine.roundNumber}/${lvl.turnLimit}`
        : `M${lvl.id} R${this.engine.roundNumber}`
      : `R${this.engine.roundNumber}`;
    const wInt = Math.round(this.engine.wind);
    const wStr =
      wInt === 0
        ? `${roundTag} • WIATR 0`
        : wInt > 0
          ? `${roundTag} • WIATR ${wInt} ▶`
          : `${roundTag} • WIATR ◀ ${Math.abs(wInt)}`;
    this.setFont(ctx, (lvl ? 10.6 : 11.8) * u, 'center');
    ctx.fillStyle = Math.abs(wInt) > 50 ? 'rgb(255, 185, 85)' : 'rgb(190, 232, 255)';
    ctx.fillText(wStr, bx + barW * 0.25, by + barH * 0.56);

    // Subtle wind vector bar showing direction & strength relative to max wind (110)
    const wMidX = bx + barW * 0.25;
    const wHalfW = barW * 0.17;
    const wBarY = by + barH - 6.5 * u;
    const wBarH = 3 * u;
    ctx.fillStyle = cssArgb(165, 6, 8, 16);
    ctx.fillRect(wMidX - wHalfW, wBarY, wHalfW * 2, wBarH);
    const wFrac = clamp(wInt / 110, -1, 1);
    if (Math.abs(wFrac) > 0.01) {
      const segW = wHalfW * Math.abs(wFrac);
      ctx.fillStyle = Math.abs(wInt) > 50 ? 'rgb(255, 165, 62)' : 'rgb(96, 220, 255)';
      ctx.fillRect(wFrac > 0 ? wMidX : wMidX - segW, wBarY, segW, wBarH);
    }
    ctx.fillStyle = cssArgb(210, 255, 255, 255);
    ctx.fillRect(wMidX - 0.7 * u, wBarY - 1 * u, 1.4 * u, wBarH + 2 * u);

    // Vertical divider
    ctx.strokeStyle = cssArgb(95, 180, 195, 225);
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.moveTo(bx + barW * 0.50, by + 6 * u);
    ctx.lineTo(bx + barW * 0.50, by + barH - 6 * u);
    ctx.stroke();

    // Right half: move fuel bar
    const fuelPct = t && t.maxMoveFuel > 0 ? clamp(t.moveFuel / t.maxMoveFuel, 0, 1) : 0;
    const stepsLeft = t ? Math.trunc(t.moveFuel / 24) : 0;
    const labelX = bx + barW * 0.53;
    this.setFont(ctx, 11.8 * u, 'left');
    ctx.fillStyle = t && t.frozenTurns > 0 ? 'rgb(125, 235, 255)' : 'rgb(195, 240, 205)';
    ctx.fillText(`RUCH: ${stepsLeft}`, labelX, by + barH * 0.65);

    const meterL = bx + barW * 0.72;
    const meterR = bx + barW - 10 * u;
    const meterTop = by + 8 * u;
    const meterH = barH - 16 * u;
    drawRoundRectPath(ctx, meterL, meterTop, meterR - meterL, meterH, 6 * u);
    ctx.fillStyle = cssArgb(190, 6, 8, 16);
    ctx.fill();

    if (fuelPct > 0.01) {
      drawRoundRectPath(ctx, meterL, meterTop, (meterR - meterL) * fuelPct, meterH, 6 * u);
      ctx.fillStyle = t && t.frozenTurns > 0 ? 'rgb(112, 232, 255)' : 'rgb(84, 232, 122)';
      ctx.fill();
    }
    drawRoundRectPath(ctx, meterL, meterTop, meterR - meterL, meterH, 6 * u);
    ctx.strokeStyle = cssArgb(110, 175, 200, 225);
    ctx.lineWidth = 1 * u;
    ctx.stroke();
  }

  private drawVerticalControls(ctx: CanvasRenderingContext2D): void {
    const t = this.engine.activeTank();
    const canAct = this.engine.phase === TurnPhase.AIMING && t !== null && !t.isBot;
    const ang = t ? t.angleDeg : 45;
    const pow = t ? t.power : 55;

    this.drawVerticalRailPanel(
      ctx,
      this.leftRailRect,
      this.rectAnglePlus,
      this.rectAngleTrack,
      this.rectAngleMinus,
      'KĄT',
      `${Math.round(ang)}°`,
      ang / 180,
      rgb(92, 205, 255),
      rgb(36, 128, 225),
      canAct
    );

    this.drawVerticalRailPanel(
      ctx,
      this.rightRailRect,
      this.rectPowerPlus,
      this.rectPowerTrack,
      this.rectPowerMinus,
      'SIŁA',
      `${Math.round(pow)}%`,
      (pow - 10) / 90,
      rgb(255, 212, 82),
      rgb(235, 78, 32),
      canAct
    );
  }

  private drawVerticalRailPanel(
    ctx: CanvasRenderingContext2D,
    panel: Rect,
    plus: Rect,
    track: Rect,
    minus: Rect,
    title: string,
    valueStr: string,
    fracRaw: number,
    colTop: { r: number; g: number; b: number; a: number },
    colBot: { r: number; g: number; b: number; a: number },
    enabled: boolean
  ): void {
    const u = this.u;
    const frac = clamp(fracRaw, 0, 1);
    drawRoundRectPath(ctx, panel.left, panel.top, rectWidth(panel), rectHeight(panel), 16 * u);
    ctx.fillStyle = cssArgb(185, 16, 20, 36);
    ctx.fill();
    ctx.strokeStyle = enabled ? cssWithAlpha(colTop, 150) : cssArgb(75, 120, 130, 150);
    ctx.lineWidth = 1.8 * u;
    ctx.stroke();

    this.setFont(ctx, 11.5 * u, 'center');
    ctx.fillStyle = enabled ? 'rgb(190, 205, 232)' : '#9ca3af';
    ctx.fillText(title, rectCenterX(panel), panel.top + 15 * u);

    this.setFont(ctx, 18.5 * u, 'center');
    ctx.fillStyle = enabled ? cssColor(colTop) : '#9ca3af';
    ctx.fillText(valueStr, rectCenterX(panel), panel.top + 36 * u);

    this.drawActionBtn(ctx, plus, '+', enabled, cssColor(rgb(58, 66, 98)), 26 * u);
    this.drawActionBtn(ctx, minus, '−', enabled, cssColor(rgb(58, 66, 98)), 26 * u);

    const tw = rectWidth(track);
    const th = rectHeight(track);
    const rad = tw * 0.45;
    drawRoundRectPath(ctx, track.left, track.top, tw, th, rad);
    ctx.fillStyle = cssArgb(225, 10, 12, 22);
    ctx.fill();

    const fillH = (th - 6 * u) * frac;
    const fillTop = track.bottom - 3 * u - fillH;
    if (frac > 0.01) {
      const grad = ctx.createLinearGradient(track.left, track.top, track.left, track.bottom);
      grad.addColorStop(0, cssColor(colTop));
      grad.addColorStop(1, cssColor(colBot));
      drawRoundRectPath(ctx, track.left + 3 * u, fillTop, tw - 6 * u, fillH, rad * 0.85);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    ctx.strokeStyle = cssArgb(95, 255, 255, 255);
    ctx.lineWidth = 1.2 * u;
    for (const tick of [0.25, 0.5, 0.75]) {
      const ty = track.bottom - th * tick;
      ctx.beginPath();
      ctx.moveTo(track.left + 3 * u, ty);
      ctx.lineTo(track.right - 3 * u, ty);
      ctx.stroke();
    }

    drawRoundRectPath(ctx, track.left, track.top, tw, th, rad);
    ctx.strokeStyle = cssArgb(145, 170, 185, 220);
    ctx.lineWidth = 1.6 * u;
    ctx.stroke();

    const knobY = clamp(track.bottom - th * frac, track.top + 8 * u, track.bottom - 8 * u);
    ctx.fillStyle = enabled ? '#ffffff' : '#d1d5db';
    ctx.beginPath();
    ctx.arc(rectCenterX(track), knobY, tw * 0.58, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = enabled ? cssColor(colTop) : '#6b7280';
    ctx.lineWidth = 3 * u;
    ctx.stroke();
  }

  private drawBottomDock(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    const t = this.engine.activeTank();
    const canAct = this.engine.phase === TurnPhase.AIMING && t !== null && !t.isBot;
    const fuelPct = t && t.maxMoveFuel > 0 ? clamp(t.moveFuel / t.maxMoveFuel, 0, 1) : 0;

    this.drawActionBtn(ctx, this.rectMoveL, '◀', canAct && fuelPct > 0.01, 'rgb(62, 78, 118)', 26 * u);
    this.drawActionBtn(ctx, this.rectMoveR, '▶', canAct && fuelPct > 0.01, 'rgb(62, 78, 118)', 26 * u);

    const selWid = t ? t.selectedWeapon : WeaponId.STANDARD;
    const selDef = getWeapon(selWid);
    const selCount = t ? (t.ammo.get(selWid) ?? -1) : -1;

    drawRoundRectPath(
      ctx,
      this.rectWeaponBtn.left,
      this.rectWeaponBtn.top,
      rectWidth(this.rectWeaponBtn),
      rectHeight(this.rectWeaponBtn),
      14 * u
    );
    ctx.fillStyle = this.weaponBtnPressed ? cssArgb(245, 58, 48, 92) : cssArgb(232, 24, 28, 46);
    ctx.fill();
    ctx.strokeStyle = this.weaponBtnPressed ? 'rgb(255, 232, 115)' : cssColor(selDef.colorPrimary);
    ctx.lineWidth = 2.4 * u;
    ctx.stroke();

    const iconCX = this.rectWeaponBtn.left + 29 * u;
    drawWeaponIcon(ctx, selWid, iconCX, rectCenterY(this.rectWeaponBtn), 18 * u);

    const tx = this.rectWeaponBtn.left + 56 * u;
    this.setFont(ctx, 10.5 * u, 'left');
    ctx.fillStyle = 'rgb(185, 200, 228)';
    ctx.fillText('AMUNICJA  ▲', tx, this.rectWeaponBtn.top + 16 * u);

    this.setFont(ctx, 14.5 * u, 'left');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(selDef.name, tx, this.rectWeaponBtn.top + 35 * u);

    this.setFont(ctx, 11.8 * u, 'left');
    ctx.fillStyle = cssColor(selDef.colorPrimary);
    const cntStr = selCount === -1 ? '∞ bez limitu' : `Pozostało: x${selCount}`;
    ctx.fillText(cntStr, tx, this.rectWeaponBtn.top + 50 * u);

    // Fire button
    const pulse = canAct ? 0.5 + 0.5 * Math.sin(this.engine.globalTime * 6) : 0;
    const fGrad = ctx.createLinearGradient(
      this.rectFireBtn.left,
      this.rectFireBtn.top,
      this.rectFireBtn.left,
      this.rectFireBtn.bottom
    );
    fGrad.addColorStop(0, canAct ? `rgb(255, ${Math.trunc(140 + pulse * 42)}, 32)` : 'rgb(74, 74, 84)');
    fGrad.addColorStop(1, canAct ? 'rgb(212, 46, 26)' : 'rgb(48, 48, 56)');
    drawRoundRectPath(
      ctx,
      this.rectFireBtn.left,
      this.rectFireBtn.top,
      rectWidth(this.rectFireBtn),
      rectHeight(this.rectFireBtn),
      15 * u
    );
    ctx.fillStyle = fGrad;
    ctx.fill();
    ctx.strokeStyle = canAct ? 'rgb(255, 240, 150)' : '#9ca3af';
    ctx.lineWidth = (canAct ? 2.6 : 1.5) * u;
    ctx.stroke();

    this.setFont(ctx, 20 * u, 'center');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      t && t.isBot ? 'BOT...' : 'OGIEŃ!',
      rectCenterX(this.rectFireBtn),
      rectCenterY(this.rectFireBtn) + 7 * u
    );
  }

  private drawActionBtn(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    label: string,
    enabled: boolean,
    bg: string,
    fontSize: number
  ): void {
    const u = this.u;
    drawRoundRectPath(ctx, r.left, r.top, rectWidth(r), rectHeight(r), 12 * u);
    ctx.fillStyle = enabled ? bg : cssArgb(120, 42, 46, 58);
    ctx.fill();
    ctx.strokeStyle = enabled ? 'rgb(185, 205, 240)' : cssArgb(75, 120, 120, 130);
    ctx.lineWidth = 1.8 * u;
    ctx.stroke();

    this.setFont(ctx, fontSize, 'center');
    ctx.fillStyle = enabled ? '#ffffff' : '#9ca3af';
    ctx.fillText(label, rectCenterX(r), rectCenterY(r) + fontSize * 0.34);
  }

  private drawBanner(ctx: CanvasRenderingContext2D): void {
    if (this.engine.bannerTimer <= 0 || !this.engine.bannerText) return;
    const u = this.u;
    const a = Math.min(1, this.engine.bannerTimer * 1.4) * 238;
    const bw = Math.min(this.viewW * 0.56, 360 * u);
    const bh = 34 * u;
    const top = this.playAreaRect.top + 8 * u;
    drawRoundRectPath(ctx, this.viewW * 0.5 - bw * 0.5, top, bw, bh, bh * 0.5);
    ctx.fillStyle = cssArgb(a * 0.88, 20, 14, 42);
    ctx.fill();
    ctx.strokeStyle = cssArgb(a, 255, 215, 92);
    ctx.lineWidth = 1.8 * u;
    ctx.stroke();

    this.setFont(ctx, 14.5 * u, 'center');
    ctx.fillStyle = cssArgb(a, 255, 238, 145);
    ctx.fillText(this.engine.bannerText, this.viewW * 0.5, top + bh * 0.66);
  }

  private drawWeaponDrawer(ctx: CanvasRenderingContext2D): void {
    const t = this.engine.activeTank();
    if (!t) return;
    const u = this.u;
    ctx.fillStyle = cssArgb(185, 4, 4, 14);
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const dw = Math.min(this.viewW * 0.92, 700 * u);
    const dh = Math.min(this.viewH * 0.88, 340 * u);
    const dl = (this.viewW - dw) * 0.5;
    const dt = (this.viewH - dh) * 0.5;
    setRect(this.drawerRect, dl, dt, dl + dw, dt + dh);

    drawRoundRectPath(ctx, dl, dt, dw, dh, 16 * u);
    ctx.fillStyle = cssArgb(248, 22, 20, 40);
    ctx.fill();
    ctx.strokeStyle = 'rgb(175, 118, 255)';
    ctx.lineWidth = 2.2 * u;
    ctx.stroke();

    const hdrH = 44 * u;
    let ownedCount = 0;
    for (const key of t.ammo.keys()) {
      if (t.hasAmmo(key)) ownedCount++;
    }
    this.setFont(ctx, 15.5 * u, 'left');
    ctx.fillStyle = 'rgb(255, 226, 105)';
    ctx.fillText(`ARSENAŁ: ${ownedCount} / 30 broni (kliknij, aby wybrać)`, dl + 16 * u, dt + 28 * u);

    setRect(this.drawerCloseRect, dl + dw - 92 * u, dt + 7 * u, dl + dw - 10 * u, dt + hdrH - 6 * u);
    this.drawActionBtn(ctx, this.drawerCloseRect, 'ZAMKNIJ', true, 'rgb(172, 48, 56)', 12.5 * u);

    this.weaponCardRects = [];
    const listTop = dt + hdrH + 4 * u;
    const listBottom = dt + dh - 10 * u;
    const cols = 2;
    const gap = 8 * u;
    const padSide = 14 * u;
    const cw = (dw - padSide * 2 - gap * (cols - 1)) / cols;
    const ch = 58 * u;

    const sorted = [...ALL_WEAPONS].sort((a, b) => {
      const rank = (id: WeaponId): number => {
        if (id === t.selectedWeapon) return 3;
        if (t.hasAmmo(id) && t.ammo.get(id) === -1) return 2;
        if (t.hasAmmo(id)) return 1;
        return 0;
      };
      return rank(b.id) - rank(a.id);
    });

    const totalRows = Math.ceil(sorted.length / cols);
    const contentH = totalRows * (ch + gap);
    this.maxDrawerScroll = Math.max(0, contentH - (listBottom - listTop));
    this.drawerScrollY = clamp(this.drawerScrollY, 0, this.maxDrawerScroll);

    ctx.save();
    ctx.beginPath();
    ctx.rect(dl + 6 * u, listTop, dw - 12 * u, listBottom - listTop);
    ctx.clip();

    for (let i = 0; i < sorted.length; i++) {
      const def = sorted[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = dl + padSide + c * (cw + gap);
      const cy = listTop + r * (ch + gap) - this.drawerScrollY;
      if (cy + ch < listTop || cy > listBottom) continue;

      const qty = t.ammo.get(def.id) ?? 0;
      const avail = qty === -1 || qty > 0;
      const selected = def.id === t.selectedWeapon;
      const pressed = def.id === this.pressedWeaponId;

      drawRoundRectPath(ctx, cx, cy, cw, ch, 11 * u);
      ctx.fillStyle = pressed
        ? cssArgb(250, 96, 68, 168)
        : selected
          ? cssArgb(245, 72, 50, 128)
          : avail
            ? cssArgb(235, 36, 40, 66)
            : cssArgb(140, 20, 22, 30);
      ctx.fill();

      if (selected || avail) {
        ctx.strokeStyle = selected || pressed ? 'rgb(255, 228, 95)' : cssColor(def.colorPrimary);
        ctx.lineWidth = (selected || pressed ? 2.2 : 1.2) * u;
        ctx.stroke();
      }

      drawWeaponIcon(ctx, def.id, cx + 27 * u, cy + ch * 0.5, 17 * u);
      if (!avail) {
        ctx.fillStyle = cssArgb(150, 16, 18, 28);
        ctx.beginPath();
        ctx.arc(cx + 27 * u, cy + ch * 0.5, 19 * u, 0, Math.PI * 2);
        ctx.fill();
      }

      this.setFont(ctx, 14 * u, 'left');
      ctx.fillStyle = avail ? '#ffffff' : 'rgb(122, 128, 142)';
      ctx.fillText(def.name, cx + 52 * u, cy + 23 * u);

      this.setFont(ctx, 10.6 * u, 'left');
      ctx.fillStyle = avail ? 'rgb(188, 202, 230)' : 'rgb(95, 100, 114)';
      ctx.fillText(def.shortDesc.slice(0, 40), cx + 52 * u, cy + 42 * u);

      const badge = qty === -1 ? '∞' : qty > 0 ? `x${qty}` : 'BRAK';
      this.setFont(ctx, (avail ? 13.5 : 10.5) * u, 'right');
      ctx.fillStyle =
        qty === -1
          ? 'rgb(115, 232, 255)'
          : qty > 0
            ? 'rgb(255, 218, 88)'
            : 'rgb(120, 120, 132)';
      ctx.fillText(badge, cx + cw - 10 * u, cy + 24 * u);

      const hitTop = Math.max(cy, listTop);
      const hitBot = Math.min(cy + ch, listBottom);
      if (hitBot > hitTop) {
        this.weaponCardRects.push({
          id: def.id,
          rect: { left: cx, top: hitTop, right: cx + cw, bottom: hitBot },
        });
      }
    }
    ctx.restore();
  }

  private drawVictory(ctx: CanvasRenderingContext2D): void {
    const u = this.u;
    ctx.fillStyle = cssArgb(175, 6, 6, 18);
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const cw = Math.min(this.viewW * 0.88, 650 * u);
    const ch = Math.min(this.viewH * 0.86, 350 * u);
    const cl = (this.viewW - cw) * 0.5;
    const ct = (this.viewH - ch) * 0.5;

    const isCampaign = this.engine.mode === GameMode.CAMPAIGN && this.engine.campaignResult !== null;
    const res = this.engine.campaignResult;

    drawRoundRectPath(ctx, cl, ct, cw, ch, 18 * u);
    ctx.fillStyle = cssArgb(244, 24, 18, 44);
    ctx.fill();
    ctx.strokeStyle =
      isCampaign && res && !res.won ? 'rgb(255, 102, 92)' : 'rgb(255, 218, 82)';
    ctx.lineWidth = 2.4 * u;
    ctx.stroke();

    if (isCampaign && res) {
      if (res.won) {
        this.setFont(ctx, 22 * u, 'center');
        ctx.fillStyle = 'rgb(255, 224, 88)';
        ctx.fillText(`MISJA ${res.levelId} UKOŃCZONA!`, this.viewW * 0.5, ct + 34 * u);
        this.setFont(ctx, 20 * u, 'center');
        ctx.fillStyle = 'rgb(255, 212, 68)';
        ctx.fillText(
          '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars),
          this.viewW * 0.5,
          ct + 58 * u
        );
      } else {
        this.setFont(ctx, 22 * u, 'center');
        ctx.fillStyle = 'rgb(255, 118, 102)';
        ctx.fillText(`PORAŻKA — MISJA ${res.levelId}`, this.viewW * 0.5, ct + 34 * u);
        this.setFont(ctx, 13 * u, 'center');
        ctx.fillStyle = 'rgb(240, 198, 198)';
        ctx.fillText(res.reason ?? 'Spróbuj ponownie!', this.viewW * 0.5, ct + 56 * u);
      }
    } else {
      const winText = this.engine.winner
        ? `ZWYCIĘSTWO: ${this.engine.winner.name}!`
        : 'REMIS — WSZYSCY ZNISZCZENI!';
      this.setFont(ctx, 23 * u, 'center');
      ctx.fillStyle = this.engine.winner ? cssColor(this.engine.winner.colorTrim) : 'rgb(255, 220, 92)';
      ctx.fillText(winText, this.viewW * 0.5, ct + 38 * u);
    }

    const ordered = [...this.engine.tanks].sort(
      (a, b) => (b.alive ? 10000 : 0) + b.score - ((a.alive ? 10000 : 0) + a.score)
    );
    const bh = 42 * u;
    const btnY = ct + ch - bh - 14 * u;
    const hdrY = isCampaign ? ct + 82 * u : ct + 66 * u;
    const maxTableH = btnY - hdrY - 14 * u;
    const rh = Math.min(30 * u, maxTableH / Math.max(1, ordered.length));

    this.setFont(ctx, 12.5 * u, 'left');
    ctx.fillStyle = 'rgb(190, 198, 225)';
    ctx.fillText('Czołg', cl + 22 * u, hdrY);
    ctx.fillText('Obrażenia', cl + cw * 0.42, hdrY);
    ctx.fillText('Frag / Paczki', cl + cw * 0.62, hdrY);
    ctx.fillText('Wynik', cl + cw * 0.85, hdrY);

    let ry = hdrY;
    for (const tk of ordered) {
      ry += rh;
      drawRoundRectPath(ctx, cl + 16 * u, ry - rh * 0.66, cw - 32 * u, rh * 0.84, 7 * u);
      ctx.fillStyle = tk.alive ? cssArgb(120, 72, 58, 128) : cssArgb(80, 32, 32, 42);
      ctx.fill();
      this.setFont(ctx, 12.2 * u, 'left');
      ctx.fillStyle = cssColor(tk.colorTrim);
      ctx.fillText(tk.name + (tk.alive ? ' ★' : ''), cl + 22 * u, ry);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${tk.damageDealt}`, cl + cw * 0.42, ry);
      ctx.fillText(`${tk.kills} / ${tk.cratesCollected}`, cl + cw * 0.62, ry);
      ctx.fillStyle = 'rgb(255, 224, 98)';
      ctx.fillText(`${tk.score}`, cl + cw * 0.85, ry);
    }

    if (isCampaign && res) {
      const hasNext = res.won && res.levelId < 50;
      if (hasNext) {
        const gap = 12 * u;
        const bw = (cw - 48 * u - gap * 2) / 3;
        const x1 = cl + 24 * u;
        setRect(this.rectNextLevel, x1, btnY, x1 + bw, btnY + bh);
        setRect(this.rectRematch, x1 + bw + gap, btnY, x1 + bw * 2 + gap, btnY + bh);
        setRect(
          this.rectVictoryCampaign,
          x1 + (bw + gap) * 2,
          btnY,
          x1 + bw * 3 + gap * 2,
          btnY + bh
        );
        this.drawActionBtn(ctx, this.rectNextLevel, 'NASTĘPNY', true, 'rgb(232, 118, 32)', 15 * u);
        this.drawActionBtn(ctx, this.rectRematch, 'POWTÓRZ', true, 'rgb(58, 108, 152)', 15 * u);
        this.drawActionBtn(ctx, this.rectVictoryCampaign, 'KAMPANIA', true, 'rgb(68, 72, 112)', 15 * u);
      } else {
        const bw = cw * 0.36;
        setRect(this.rectNextLevel, -100, -100, -100, -100);
        setRect(this.rectRematch, this.viewW * 0.5 - bw - 10 * u, btnY, this.viewW * 0.5 - 10 * u, btnY + bh);
        setRect(this.rectVictoryCampaign, this.viewW * 0.5 + 10 * u, btnY, this.viewW * 0.5 + bw + 10 * u, btnY + bh);
        this.drawActionBtn(ctx, this.rectRematch, 'POWTÓRZ', true, 'rgb(232, 118, 32)', 16 * u);
        this.drawActionBtn(ctx, this.rectVictoryCampaign, 'KAMPANIA', true, 'rgb(68, 72, 112)', 16 * u);
      }
    } else {
      const bw = cw * 0.36;
      setRect(this.rectRematch, this.viewW * 0.5 - bw - 10 * u, btnY, this.viewW * 0.5 - 10 * u, btnY + bh);
      setRect(this.rectBackMenu, this.viewW * 0.5 + 10 * u, btnY, this.viewW * 0.5 + bw + 10 * u, btnY + bh);
      this.drawActionBtn(ctx, this.rectRematch, 'REWANŻ', true, 'rgb(232, 118, 32)', 16 * u);
      this.drawActionBtn(ctx, this.rectBackMenu, 'MENU', true, 'rgb(68, 72, 112)', 16 * u);
    }
  }

  private hitWithPad(r: Rect, x: number, y: number, pad: number): boolean {
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  }

  onWheel(deltaY: number): void {
    if (this.engine.screen === AppScreen.PLAYING && this.engine.weaponDrawerOpen) {
      this.drawerScrollY = clamp(this.drawerScrollY + deltaY * 0.75, 0, this.maxDrawerScroll);
    }
  }

  onPointerDown(pointerId: number, x: number, y: number, cam: CameraTransform): void {
    this.engine.sound.unlock();
    this.activePointers.set(pointerId, { x, y });

    if (this.engine.screen === AppScreen.MENU) {
      if (rectContains(this.rectTabFree, x, y)) {
        if (this.menuTab !== 'FREE_PLAY') {
          this.menuTab = 'FREE_PLAY';
          this.engine.sound.playClick();
        }
        return;
      }
      if (rectContains(this.rectTabCampaign, x, y)) {
        if (this.menuTab !== 'CAMPAIGN') {
          this.menuTab = 'CAMPAIGN';
          const unlocked = clamp(this.engine.campaignProgress.unlockedLevel, 1, 50);
          this.selectedLevelId = clamp(this.selectedLevelId, 1, 50);
          if (this.selectedLevelId === 1 && unlocked > 1 && this.engine.campaignProgress.completed[1]) {
            this.selectedLevelId = unlocked;
          }
          this.selectedAct = getCampaignLevel(this.selectedLevelId).act;
          this.engine.sound.playClick();
        }
        return;
      }

      if (this.menuTab === 'CAMPAIGN') {
        for (const tab of this.actTabRects) {
          if (rectContains(tab.rect, x, y)) {
            this.selectedAct = tab.act;
            const startId = (tab.act - 1) * 10 + 1;
            const unlocked = this.engine.campaignProgress.unlockedLevel;
            if (unlocked >= startId && unlocked < startId + 10) {
              this.selectedLevelId = unlocked;
            } else {
              this.selectedLevelId = startId;
            }
            this.engine.sound.playClick();
            return;
          }
        }
        for (const card of this.levelCardRects) {
          if (rectContains(card.rect, x, y)) {
            const isUnlocked = card.id <= this.engine.campaignProgress.unlockedLevel;
            if (this.selectedLevelId === card.id && isUnlocked) {
              this.engine.sound.playClick();
              this.engine.startCampaignLevel(card.id);
              return;
            }
            this.selectedLevelId = card.id;
            this.engine.sound.playClick();
            return;
          }
        }
        if (rectContains(this.rectStartCampaign, x, y)) {
          if (this.selectedLevelId <= this.engine.campaignProgress.unlockedLevel) {
            this.engine.sound.playClick();
            this.engine.startCampaignLevel(this.selectedLevelId);
          }
          return;
        }
        return;
      }

      if (rectContains(this.rectStartBattle, x, y)) {
        this.engine.sound.playClick();
        this.engine.startNewMatch();
        return;
      }
      for (const btn of this.menuButtons) {
        if (this.hitWithPad(btn.rect, x, y, 5 * this.u)) {
          this.handleMenuButton(btn.id);
          return;
        }
      }
      return;
    }

    if (this.engine.screen === AppScreen.VICTORY) {
      if (this.engine.mode === GameMode.CAMPAIGN && this.engine.campaignResult) {
        const res = this.engine.campaignResult;
        if (res.won && res.levelId < 50 && rectContains(this.rectNextLevel, x, y)) {
          this.engine.sound.playClick();
          this.engine.startCampaignLevel(res.levelId + 1);
          return;
        }
        if (rectContains(this.rectRematch, x, y)) {
          this.engine.sound.playClick();
          this.engine.startCampaignLevel(res.levelId);
          return;
        }
        if (rectContains(this.rectVictoryCampaign, x, y)) {
          this.engine.sound.playClick();
          this.menuTab = 'CAMPAIGN';
          const focusId = res.won ? Math.min(50, res.levelId + 1) : res.levelId;
          this.selectedLevelId = focusId;
          this.selectedAct = getCampaignLevel(focusId).act;
          this.engine.startDemoBackground();
          return;
        }
        return;
      }

      if (rectContains(this.rectRematch, x, y)) {
        this.engine.sound.playClick();
        this.engine.startNewMatch();
        return;
      }
      if (rectContains(this.rectBackMenu, x, y)) {
        this.engine.sound.playClick();
        this.engine.startDemoBackground();
        return;
      }
      return;
    }

    // Weapon drawer absorbs pointers
    if (this.engine.weaponDrawerOpen) {
      this.draggingDrawer = true;
      this.drawerStartY = y;
      this.lastDrawerTouchY = y;
      this.drawerTouchMoved = false;
      this.pressedWeaponId =
        this.weaponCardRects.find((c) => rectContains(c.rect, x, y))?.id ?? null;
      return;
    }

    // Two-finger pan
    if (
      this.activePointers.size >= 2 &&
      !this.draggingAngle &&
      !this.draggingPower &&
      this.holdingMoveDir === 0
    ) {
      const pts = Array.from(this.activePointers.values());
      this.touchAiming = false;
      this.aimEngaged = false;
      this.panningMap = true;
      this.lastPanX = (pts[0].x + pts[1].x) * 0.5;
      this.lastPanY = (pts[0].y + pts[1].y) * 0.5;
      return;
    }

    const t = this.engine.activeTank();
    const canAct = this.engine.phase === TurnPhase.AIMING && t !== null && !t.isBot;
    const pad = 5 * this.u;

    this.activeControlPointer = pointerId;
    this.weaponBtnPressed = false;

    // 1. Top utility buttons
    if (this.hitWithPad(this.rectBtnAimPan, x, y, pad)) {
      this.panMode = !this.panMode;
      this.engine.sound.playClick();
      return;
    }
    if (this.hitWithPad(this.rectBtnZoom, x, y, pad)) {
      this.engine.overviewZoom = !this.engine.overviewZoom;
      this.engine.userPanning = false;
      this.engine.sound.playClick();
      return;
    }
    if (this.hitWithPad(this.rectBtnSpeed, x, y, pad)) {
      this.engine.botSpeedMultiplier = this.engine.botSpeedMultiplier > 1 ? 1 : 2;
      this.engine.sound.playClick();
      return;
    }
    if (this.hitWithPad(this.rectBtnMusic, x, y, pad)) {
      this.engine.sound.setMusicMuted(!this.engine.sound.musicMuted);
      if (!this.engine.sound.musicMuted && !this.engine.sound.muted) {
        this.engine.sound.playClick();
      }
      return;
    }
    if (this.hitWithPad(this.rectBtnMute, x, y, pad)) {
      this.engine.sound.setMuted(!this.engine.sound.muted);
      return;
    }
    if (this.hitWithPad(this.rectBtnMenu, x, y, pad)) {
      this.engine.sound.playClick();
      this.engine.startDemoBackground();
      return;
    }

    // 2. Vertical sliders
    if (rectContains(this.leftRailRect, x, y)) {
      if (canAct && t) {
        if (this.hitWithPad(this.rectAnglePlus, x, y, pad)) {
          t.angleDeg = clamp(t.angleDeg + 1, 0, 180);
          this.holdingAngleDir = 1;
          this.stepHoldDelay = 0.28;
          this.stepRepeatTimer = 0;
        } else if (this.hitWithPad(this.rectAngleMinus, x, y, pad)) {
          t.angleDeg = clamp(t.angleDeg - 1, 0, 180);
          this.holdingAngleDir = -1;
          this.stepHoldDelay = 0.28;
          this.stepRepeatTimer = 0;
        } else {
          this.draggingAngle = true;
          this.applyAngleTrack(t, y);
        }
      }
      return;
    }

    if (rectContains(this.rightRailRect, x, y)) {
      if (canAct && t) {
        if (this.hitWithPad(this.rectPowerPlus, x, y, pad)) {
          t.power = clamp(t.power + 1, 10, 100);
          this.holdingPowerDir = 1;
          this.stepHoldDelay = 0.28;
          this.stepRepeatTimer = 0;
        } else if (this.hitWithPad(this.rectPowerMinus, x, y, pad)) {
          t.power = clamp(t.power - 1, 10, 100);
          this.holdingPowerDir = -1;
          this.stepHoldDelay = 0.28;
          this.stepRepeatTimer = 0;
        } else {
          this.draggingPower = true;
          this.applyPowerTrack(t, y);
        }
      }
      return;
    }

    // 3. Bottom action dock
    if (this.hitWithPad(this.rectMoveL, x, y, pad)) {
      if (canAct) this.holdingMoveDir = -1;
      return;
    }
    if (this.hitWithPad(this.rectMoveR, x, y, pad)) {
      if (canAct) this.holdingMoveDir = 1;
      return;
    }
    if (this.hitWithPad(this.rectWeaponBtn, x, y, pad)) {
      if (canAct) this.weaponBtnPressed = true;
      return;
    }
    if (this.hitWithPad(this.rectFireBtn, x, y, pad)) {
      if (canAct) this.engine.fireActiveWeapon();
      return;
    }

    // 4. Playfield: aim slingshot or pan map
    if (canAct && t && !this.panMode) {
      const pivotSX = t.x * cam.scale + cam.offsetX;
      const pivotSY = (t.y - 16) * cam.scale + cam.offsetY;
      this.touchAiming = true;
      this.aimStartX = x;
      this.aimStartY = y;
      this.aimFingerX = x;
      this.aimFingerY = y;
      this.aimEngaged = Math.hypot(x - pivotSX, y - pivotSY) < 85 * this.u;
      if (this.aimEngaged) this.applyTouchAim(t, x, y, cam);
    } else {
      this.panningMap = true;
      this.lastPanX = x;
      this.lastPanY = y;
    }
  }

  onPointerMove(pointerId: number, x: number, y: number, cam: CameraTransform): void {
    if (this.activePointers.has(pointerId)) {
      this.activePointers.set(pointerId, { x, y });
    }

    if (this.engine.weaponDrawerOpen) {
      const touchSlop = 12 * this.u;
      if (this.draggingDrawer) {
        if (Math.abs(y - this.drawerStartY) > touchSlop) {
          this.drawerTouchMoved = true;
          this.pressedWeaponId = null;
        }
        if (this.drawerTouchMoved) {
          const dy = this.lastDrawerTouchY - y;
          this.drawerScrollY = clamp(this.drawerScrollY + dy, 0, this.maxDrawerScroll);
        }
        this.lastDrawerTouchY = y;
      }
      return;
    }

    if (this.panningMap && this.activePointers.size >= 2) {
      const pts = Array.from(this.activePointers.values());
      const mx = (pts[0].x + pts[1].x) * 0.5;
      const my = (pts[0].y + pts[1].y) * 0.5;
      this.panCameraBy(this.lastPanX - mx, this.lastPanY - my, cam.scale);
      this.lastPanX = mx;
      this.lastPanY = my;
      return;
    }

    if (pointerId !== this.activeControlPointer && !this.panningMap) return;

    const t = this.engine.activeTank();
    const canAct = this.engine.phase === TurnPhase.AIMING && t !== null && !t.isBot;
    if (canAct && t) {
      if (this.draggingAngle) this.applyAngleTrack(t, y);
      if (this.draggingPower) this.applyPowerTrack(t, y);
      if (this.weaponBtnPressed && !this.hitWithPad(this.rectWeaponBtn, x, y, 14 * this.u)) {
        this.weaponBtnPressed = false;
      }
      if (this.touchAiming) {
        this.aimFingerX = x;
        this.aimFingerY = y;
        if (!this.aimEngaged && Math.hypot(x - this.aimStartX, y - this.aimStartY) > 6 * this.u) {
          this.aimEngaged = true;
        }
        if (this.aimEngaged) this.applyTouchAim(t, x, y, cam);
      }
    }
    if (this.panningMap) {
      this.panCameraBy(this.lastPanX - x, this.lastPanY - y, cam.scale);
      this.lastPanX = x;
      this.lastPanY = y;
    }
  }

  onPointerUp(pointerId: number, x: number, y: number): void {
    this.activePointers.delete(pointerId);

    if (this.engine.weaponDrawerOpen) {
      if (this.draggingDrawer && !this.drawerTouchMoved) {
        if (this.hitWithPad(this.drawerCloseRect, x, y, 8 * this.u) || !rectContains(this.drawerRect, x, y)) {
          this.engine.weaponDrawerOpen = false;
          this.engine.sound.playClick();
        } else {
          const hit = this.weaponCardRects.find((c) => rectContains(c.rect, x, y));
          const t = this.engine.activeTank();
          if (hit && t) {
            if (t.hasAmmo(hit.id)) {
              t.selectedWeapon = hit.id;
              this.engine.weaponDrawerOpen = false;
              this.engine.sound.playClick();
            } else {
              this.engine.showBanner('Brak amunicji — zbieraj zrzuty!');
            }
          }
        }
      }
      this.draggingDrawer = false;
      this.pressedWeaponId = null;
      return;
    }

    const t = this.engine.activeTank();
    const canAct = this.engine.phase === TurnPhase.AIMING && t !== null && !t.isBot;
    if (this.weaponBtnPressed && canAct && this.hitWithPad(this.rectWeaponBtn, x, y, 14 * this.u)) {
      this.engine.weaponDrawerOpen = true;
      this.drawerScrollY = 0;
      this.pressedWeaponId = null;
      this.engine.sound.playClick();
    }
    if (this.activePointers.size === 0) {
      this.resetControls();
    } else if (pointerId === this.activeControlPointer) {
      this.resetControls();
    }
  }

  private panCameraBy(dxScreen: number, dyScreen: number, camScale: number): void {
    if (this.engine.overviewZoom) return;
    const s = Math.max(0.25, camScale);
    this.engine.userPanning = true;
    this.engine.targetCamX = clamp(this.engine.targetCamX + dxScreen / s, 0, this.engine.terrain.width);
    this.engine.targetCamY = clamp(this.engine.targetCamY + dyScreen / s, 0, this.engine.terrain.height);
    this.engine.camX = this.engine.targetCamX;
    this.engine.camY = this.engine.targetCamY;
  }

  private applyTouchAim(t: Tank, fingerX: number, fingerY: number, cam: CameraTransform): void {
    const pivotSX = t.x * cam.scale + cam.offsetX;
    const pivotSY = (t.y - 16) * cam.scale + cam.offsetY;
    const dx = fingerX - pivotSX;
    const dy = pivotSY - fingerY;

    const deg =
      dy >= 0 ? clamp((Math.atan2(dy, dx) * 180) / Math.PI, 0, 180) : dx >= 0 ? 0 : 180;
    t.angleDeg = deg;

    const dist = Math.hypot(dx, dy);
    const minD = 20 * this.u;
    const maxD = Math.min(this.viewW, this.viewH) * 0.42;
    const frac = clamp((dist - minD) / Math.max(1, maxD - minD), 0, 1);
    t.power = clamp(10 + frac * 90, 10, 100);
  }

  private applyAngleTrack(t: Tank, y: number): void {
    const frac = clamp((this.rectAngleTrack.bottom - y) / Math.max(1, rectHeight(this.rectAngleTrack)), 0, 1);
    t.angleDeg = clamp(frac * 180, 0, 180);
  }

  private applyPowerTrack(t: Tank, y: number): void {
    const frac = clamp((this.rectPowerTrack.bottom - y) / Math.max(1, rectHeight(this.rectPowerTrack)), 0, 1);
    t.power = clamp(10 + frac * 90, 10, 100);
  }

  private handleMenuButton(id: string): void {
    this.engine.sound.playClick();
    const cfg = this.engine.config;
    switch (id) {
      case 'H_DEC':
        if (cfg.humanPlayers > 0 && cfg.humanPlayers + cfg.botPlayers > 2) cfg.humanPlayers--;
        break;
      case 'H_INC':
        if (cfg.humanPlayers < 4 && cfg.humanPlayers + cfg.botPlayers < 6) cfg.humanPlayers++;
        break;
      case 'B_DEC':
        if (cfg.botPlayers > 0 && cfg.humanPlayers + cfg.botPlayers > 2) cfg.botPlayers--;
        break;
      case 'B_INC':
        if (cfg.botPlayers < 5 && cfg.humanPlayers + cfg.botPlayers < 6) cfg.botPlayers++;
        break;
      case 'D_DEC': {
        const i = DIFFICULTIES.findIndex((d) => d.id === cfg.difficulty);
        cfg.difficulty = DIFFICULTIES[(i - 1 + DIFFICULTIES.length) % DIFFICULTIES.length].id;
        break;
      }
      case 'D_INC': {
        const i = DIFFICULTIES.findIndex((d) => d.id === cfg.difficulty);
        cfg.difficulty = DIFFICULTIES[(i + 1) % DIFFICULTIES.length].id;
        break;
      }
      case 'M_DEC': {
        const i = MAP_SIZES.findIndex((m) => m.id === cfg.mapSize);
        cfg.mapSize = MAP_SIZES[(i - 1 + MAP_SIZES.length) % MAP_SIZES.length].id;
        break;
      }
      case 'M_INC': {
        const i = MAP_SIZES.findIndex((m) => m.id === cfg.mapSize);
        cfg.mapSize = MAP_SIZES[(i + 1) % MAP_SIZES.length].id;
        break;
      }
      case 'BI_DEC':
        cfg.biomeIndex = (cfg.biomeIndex - 1 + 5) % 5;
        break;
      case 'BI_INC':
        cfg.biomeIndex = (cfg.biomeIndex + 1) % 5;
        break;
      case 'W_DEC': {
        const i = WIND_MODES.findIndex((w) => w.id === cfg.windMode);
        cfg.windMode = WIND_MODES[(i - 1 + WIND_MODES.length) % WIND_MODES.length].id;
        break;
      }
      case 'W_INC': {
        const i = WIND_MODES.findIndex((w) => w.id === cfg.windMode);
        cfg.windMode = WIND_MODES[(i + 1) % WIND_MODES.length].id;
        break;
      }
      case 'DR_DEC':
        cfg.dropInterval = clamp(cfg.dropInterval - 1, 2, 4);
        break;
      case 'DR_INC':
        cfg.dropInterval = clamp(cfg.dropInterval + 1, 2, 4);
        break;
      case 'AR_DEC':
      case 'AR_INC':
        cfg.arsenalMode =
          cfg.arsenalMode === ArsenalMode.CLASSIC ? ArsenalMode.SANDBOX : ArsenalMode.CLASSIC;
        break;
    }
  }
}
