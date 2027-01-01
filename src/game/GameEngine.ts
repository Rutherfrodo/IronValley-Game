import { BotPlan, planBotTurn } from './BotAI';
import {
  CampaignLevel,
  CampaignProgress,
  getCampaignLevel,
  loadCampaignProgress,
  recordCampaignVictory,
} from './Campaign';
import { argb, clamp, RGBA, rgb } from './color';
import {
  AppScreen,
  ArsenalMode,
  BeamEffect,
  BIOME_THEMES,
  BiomeTheme,
  BlackHoleEffect,
  Crate,
  CRATE_STYLES,
  CrateType,
  createDefaultConfig,
  ExplosionEffect,
  FirePool,
  FloatingText,
  GameConfig,
  GameMode,
  getMapSizeSpec,
  getWindModeSpec,
  LightningArc,
  MuzzleBlast,
  Particle,
  ParticleShape,
  Point2D,
  Projectile,
  Shockwave,
  Tank,
  TANK_PALETTES,
  TurnPhase,
  WeaponCategory,
  WeaponId,
} from './GameModels';
import { SoundEngine } from './SoundEngine';
import { Terrain } from './Terrain';
import { ELITE_WEAPON_POOL, getWeapon, NON_STARTER_WEAPONS, WeaponDef } from './Weapons';

export interface StarSpec {
  x: number;
  y: number;
  size: number;
  phase: number;
}

export interface CloudSpec {
  x: number;
  y: number;
  w: number;
  speed: number;
}

export class GameEngine {
  readonly sound: SoundEngine;

  config: GameConfig = createDefaultConfig();
  mode: GameMode = GameMode.FREE_PLAY;
  screen: AppScreen = AppScreen.MENU;
  phase: TurnPhase = TurnPhase.AIMING;

  activeCampaignLevel: CampaignLevel | null = null;
  campaignProgress: CampaignProgress = loadCampaignProgress();
  campaignResult: {
    won: boolean;
    stars: number;
    reason?: string;
    levelId: number;
  } | null = null;

  terrain!: Terrain;
  activeBiome: BiomeTheme = BIOME_THEMES[0];
  tanks: Tank[] = [];
  crates: Crate[] = [];
  projectiles: Projectile[] = [];
  particles: Particle[] = [];
  shockwaves: Shockwave[] = [];
  beams: BeamEffect[] = [];
  lightnings: LightningArc[] = [];
  blackHoles: BlackHoleEffect[] = [];
  firePools: FirePool[] = [];
  muzzleBlasts: MuzzleBlast[] = [];
  explosions: ExplosionEffect[] = [];
  floatingTexts: FloatingText[] = [];
  flashAlpha = 0;
  flashColor: RGBA = rgb(255, 255, 255);

  currentTankIndex = 0;
  roundNumber = 1;
  turnsInRound = 0;
  wind = 0;
  gravity = 360;
  botSpeedMultiplier = 1;
  nextCrateId = 1;

  // Timers
  private transitionTimer = 0;
  private resolveTimer = 0;
  private botThinkTimer = 0;
  private botPlan: BotPlan | null = null;
  private botMovedSoFar = 0;
  private victorySoundPlayed = false;
  globalTime = 0;
  weaponDrawerOpen = false;

  // Camera state (world space center)
  camX = 700;
  camY = 400;
  targetCamX = 700;
  targetCamY = 400;
  overviewZoom = false;
  userPanning = false;
  shakeMag = 0;
  bannerText = '';
  bannerTimer = 0;

  // Ambient sky objects
  stars: StarSpec[] = [];
  clouds: CloudSpec[] = [];

  winner: Tank | null = null;

  constructor(sound: SoundEngine) {
    this.sound = sound;
    this.initAmbient();
    this.startDemoBackground();
  }

  private initAmbient(): void {
    this.stars = [];
    for (let i = 0; i < 110; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.62,
        size: 0.9 + Math.random() * 2.2,
        phase: Math.random() * 6.28,
      });
    }
    this.clouds = [];
    for (let i = 0; i < 9; i++) {
      this.clouds.push({
        x: Math.random() * 1.4 - 0.2,
        y: 0.08 + Math.random() * 0.30,
        w: 0.12 + Math.random() * 0.14,
        speed: 0.004 + Math.random() * 0.008,
      });
    }
  }

  startDemoBackground(): void {
    if (this.terrain) this.terrain.recycle();
    this.activeBiome = BIOME_THEMES[0];
    this.terrain = new Terrain(1400, 720, this.activeBiome);
    this.tanks = [];
    this.crates = [];
    this.projectiles = [];
    this.particles = [];
    this.shockwaves = [];
    this.beams = [];
    this.lightnings = [];
    this.blackHoles = [];
    this.firePools = [];
    this.floatingTexts = [];
    this.muzzleBlasts = [];
    this.explosions = [];
    this.flashAlpha = 0;
    this.winner = null;
    this.activeCampaignLevel = null;
    this.campaignResult = null;
    this.gravity = 360;
    this.victorySoundPlayed = false;
    this.wind = 0;
    this.camX = 700;
    this.camY = 380;
    this.targetCamX = this.camX;
    this.targetCamY = this.camY;
    this.screen = AppScreen.MENU;
    this.phase = TurnPhase.AIMING;
    this.spawnTankPreviewPair();
    this.sound.setMusicMode('menu');
  }

  private spawnTankPreviewPair(): void {
    const t1 = new Tank(0, 'Gracz 1', false, TANK_PALETTES[0][0], TANK_PALETTES[0][1], TANK_PALETTES[0][2]);
    t1.x = 290;
    t1.y = this.terrain.findSurfaceY(t1.x);
    t1.tiltAngle = this.terrain.getSlopeAngle(t1.x, t1.y);
    t1.angleDeg = 46;
    const t2 = new Tank(1, 'Bot 1', true, TANK_PALETTES[1][0], TANK_PALETTES[1][1], TANK_PALETTES[1][2]);
    t2.x = 1100;
    t2.y = this.terrain.findSurfaceY(t2.x);
    t2.tiltAngle = this.terrain.getSlopeAngle(t2.x, t2.y);
    t2.angleDeg = 136;
    this.tanks.push(t1, t2);
  }

  startNewMatch(): void {
    this.mode = GameMode.FREE_PLAY;
    this.activeCampaignLevel = null;
    this.campaignResult = null;
    this.gravity = 360;

    if (this.terrain) this.terrain.recycle();
    const biomeIdx =
      this.config.biomeIndex === 4
        ? Math.floor(Math.random() * BIOME_THEMES.length)
        : clamp(this.config.biomeIndex, 0, BIOME_THEMES.length - 1);
    this.activeBiome = BIOME_THEMES[biomeIdx];
    const ms = getMapSizeSpec(this.config.mapSize);
    this.terrain = new Terrain(ms.worldW, ms.worldH, this.activeBiome);

    this.tanks = [];
    this.crates = [];
    this.projectiles = [];
    this.particles = [];
    this.shockwaves = [];
    this.beams = [];
    this.lightnings = [];
    this.blackHoles = [];
    this.firePools = [];
    this.floatingTexts = [];
    this.muzzleBlasts = [];
    this.explosions = [];
    this.flashAlpha = 0;
    this.victorySoundPlayed = false;

    const humans = clamp(this.config.humanPlayers, 0, 4);
    const bots = clamp(this.config.botPlayers, 0, 5);
    let total = humans + bots;
    if (total < 2) total = 2;
    if (total > 6) total = 6;

    const margin = 120;
    const usable = this.terrain.width - margin * 2;
    const spacing = usable / Math.max(1, total - 1);

    let idx = 0;
    for (let h = 0; h < humans; h++) {
      if (idx >= 6) break;
      const pal = TANK_PALETTES[idx % TANK_PALETTES.length];
      const t = new Tank(idx, `Gracz ${h + 1}`, false, pal[0], pal[1], pal[2]);
      const rawX = margin + idx * spacing + (Math.random() - 0.5) * Math.min(90, spacing * 0.25);
      this.setupTankStart(t, rawX);
      this.tanks.push(t);
      idx++;
    }
    let botNum = 1;
    while (idx < total && idx < 6) {
      const pal = TANK_PALETTES[idx % TANK_PALETTES.length];
      const t = new Tank(idx, `Bot ${botNum}`, true, pal[0], pal[1], pal[2]);
      const rawX = margin + idx * spacing + (Math.random() - 0.5) * Math.min(90, spacing * 0.25);
      this.setupTankStart(t, rawX);
      this.tanks.push(t);
      botNum++;
      idx++;
    }

    this.roundNumber = 1;
    this.turnsInRound = 0;
    this.currentTankIndex = 0;
    this.winner = null;
    this.weaponDrawerOpen = false;
    this.overviewZoom = false;
    this.userPanning = false;
    this.rollWind();
    this.screen = AppScreen.PLAYING;
    this.sound.setMusicMode('battle');
    this.beginTurn(this.currentTankIndex);

    this.spawnSupplyCrates(1);
  }

  startCampaignLevel(levelId: number): void {
    const level = getCampaignLevel(levelId);
    this.mode = GameMode.CAMPAIGN;
    this.activeCampaignLevel = level;
    this.campaignResult = null;
    this.gravity = 360 * level.gravityScale;

    if (this.terrain) this.terrain.recycle();
    this.activeBiome = BIOME_THEMES[clamp(level.biomeIndex, 0, BIOME_THEMES.length - 1)];
    const ms = getMapSizeSpec(level.mapSize);
    this.terrain = new Terrain(ms.worldW, ms.worldH, this.activeBiome);

    this.tanks = [];
    this.crates = [];
    this.projectiles = [];
    this.particles = [];
    this.shockwaves = [];
    this.beams = [];
    this.lightnings = [];
    this.blackHoles = [];
    this.firePools = [];
    this.floatingTexts = [];
    this.muzzleBlasts = [];
    this.explosions = [];
    this.flashAlpha = 0;
    this.victorySoundPlayed = false;

    const total = 1 + level.botCount;
    const margin = 120;
    const usable = this.terrain.width - margin * 2;
    const spacing = usable / Math.max(1, total - 1);

    // Player tank
    const pPal = TANK_PALETTES[0];
    const player = new Tank(0, 'Gracz', false, pPal[0], pPal[1], pPal[2], level.playerHp);
    this.setupTankStart(player, margin);
    player.maxMoveFuel = level.playerMoveFuel;
    player.moveFuel = level.playerMoveFuel;
    player.ammo.clear();
    for (const [widStr, qty] of Object.entries(level.ammo)) {
      if (qty !== undefined && (qty === -1 || qty > 0)) {
        player.ammo.set(widStr as WeaponId, qty);
      }
    }
    player.selectedWeapon = player.firstAvailableWeapon() ?? WeaponId.STANDARD;
    this.tanks.push(player);

    // Enemy bots (and optional boss as last unit)
    for (let b = 0; b < level.botCount; b++) {
      const idx = b + 1;
      const isBoss = Boolean(level.bossName && b === level.botCount - 1);
      const pal = isBoss ? TANK_PALETTES[4] : TANK_PALETTES[idx % TANK_PALETTES.length];
      const botName = isBoss ? level.bossName! : `Wróg ${b + 1}`;
      const botHp = isBoss && level.bossHp ? level.bossHp : level.botHp;
      const bot = new Tank(idx, botName, true, pal[0], pal[1], pal[2], botHp);
      const rawX = margin + idx * spacing + (Math.random() - 0.5) * Math.min(70, spacing * 0.2);
      this.setupTankStart(bot, rawX);
      bot.ammo.clear();
      bot.ammo.set(WeaponId.STANDARD, -1);
      bot.ammo.set(WeaponId.LIGHT_MORTAR, -1);
      if (isBoss) {
        bot.ammo.set(WeaponId.HEAVY_SHELL, 2);
        bot.ammo.set(WeaponId.CLUSTER_BOMB, 2);
      } else if (level.act >= 4) {
        bot.ammo.set(WeaponId.HEAVY_SHELL, 1);
      }
      bot.selectedWeapon = WeaponId.STANDARD;
      this.tanks.push(bot);
    }

    this.roundNumber = 1;
    this.turnsInRound = 0;
    this.currentTankIndex = 0;
    this.winner = null;
    this.weaponDrawerOpen = false;
    this.overviewZoom = false;
    this.userPanning = false;
    this.rollWind();
    this.screen = AppScreen.PLAYING;
    this.sound.setMusicMode('battle');
    this.beginTurn(0);
    this.showBanner(`Misja ${level.id}: ${level.title}`);

    if (!level.noDrops && level.act <= 3) {
      this.spawnSupplyCrates(1, false);
    }
  }

  private setupTankStart(t: Tank, rawX: number): void {
    t.x = clamp(rawX, 75, this.terrain.width - 75);
    const sy = this.terrain.findSurfaceY(t.x);
    t.y = sy;
    t.tiltAngle = this.terrain.getSlopeAngle(t.x, t.y);
    t.angleDeg = t.x < this.terrain.width * 0.5 ? 48 : 132;
    t.power = 54;
    t.maxMoveFuel = 96;
    t.moveFuel = t.maxMoveFuel;
    t.ammo.clear();
    t.ammo.set(WeaponId.STANDARD, -1);
    t.ammo.set(WeaponId.LIGHT_MORTAR, -1);
    if (this.config.arsenalMode === ArsenalMode.SANDBOX) {
      for (const def of NON_STARTER_WEAPONS) {
        t.ammo.set(def.id, 3);
      }
    }
    t.selectedWeapon = WeaponId.STANDARD;
  }

  activeTank(): Tank | null {
    const t = this.tanks[this.currentTankIndex];
    return t && t.alive ? t : null;
  }

  private rollWind(): void {
    const mode = this.activeCampaignLevel ? this.activeCampaignLevel.windMode : this.config.windMode;
    const m = getWindModeSpec(mode).maxWind;
    this.wind = m <= 0 ? 0 : Math.round((Math.random() * 2 - 1) * m);
  }

  private beginTurn(index: number): void {
    if (this.screen !== AppScreen.PLAYING) return;
    if (index < 0 || index >= this.tanks.length) {
      this.checkWinOrNextTurn();
      return;
    }
    this.currentTankIndex = index;
    const t = this.activeTank();
    if (!t) {
      this.checkWinOrNextTurn();
      return;
    }
    const baseFuel =
      this.activeCampaignLevel && !t.isBot ? this.activeCampaignLevel.playerMoveFuel : 96;
    if (t.frozenTurns > 0) {
      t.frozenTurns--;
      t.maxMoveFuel = Math.round(baseFuel * 0.5);
    } else {
      t.maxMoveFuel = baseFuel;
    }
    t.moveFuel = t.maxMoveFuel;
    if (!t.hasAmmo(t.selectedWeapon)) {
      const fallback = t.firstAvailableWeapon();
      if (fallback) {
        t.selectedWeapon = fallback;
      } else if (this.mode === GameMode.CAMPAIGN && !t.isBot) {
        this.finishCampaign(false, 'Brak amunicji!');
        return;
      }
    }
    this.userPanning = false;
    this.weaponDrawerOpen = false;
    this.targetCamX = t.x;
    this.targetCamY = t.y - 60;
    const roundLabel =
      this.activeCampaignLevel?.turnLimit != null
        ? `Runda ${this.roundNumber}/${this.activeCampaignLevel.turnLimit}`
        : `Runda ${this.roundNumber}`;
    this.showBanner(`${roundLabel}  •  ${t.name}`);
    if (t.isBot) {
      this.phase = TurnPhase.BOT_THINKING;
      this.botPlan = planBotTurn(
        t,
        this.tanks,
        this.crates,
        this.terrain,
        this.wind,
        this.gravity,
        this.activeCampaignLevel ? this.activeCampaignLevel.difficulty : this.config.difficulty
      );
      this.botThinkTimer = 0;
      this.botMovedSoFar = 0;
    } else {
      this.phase = TurnPhase.AIMING;
    }
  }

  showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 1.9;
  }

  moveActiveTank(dir: number, dt: number): void {
    if (this.screen !== AppScreen.PLAYING || this.phase !== TurnPhase.AIMING) return;
    const t = this.activeTank();
    if (!t) return;
    this.moveTankStep(t, dir, dt);
  }

  private moveTankStep(t: Tank, dir: number, dt: number): boolean {
    if (t.moveFuel <= 0) return false;
    const speed = 82;
    const step = dir * speed * dt;
    const nextX = clamp(t.x + step, 26, this.terrain.width - 26);
    const dx = Math.abs(nextX - t.x);
    if (dx < 0.05) return false;
    const curY = t.y;
    const nextSurface = this.terrain.findSurfaceY(nextX, Math.max(0, curY - 26));
    if (curY - nextSurface > 17) return false;
    t.x = nextX;
    t.y = nextSurface;
    t.tiltAngle = this.terrain.getSlopeAngle(t.x, t.y);
    t.moveFuel = Math.max(0, t.moveFuel - dx);
    t.wheelPhase += step * 0.25;
    if (dir > 0 && t.angleDeg > 90) t.angleDeg = 180 - t.angleDeg;
    else if (dir < 0 && t.angleDeg < 90) t.angleDeg = 180 - t.angleDeg;
    if (Math.random() < 0.35) {
      this.particles.push({
        x: t.x - dir * 16,
        y: t.y - 2,
        vx: -dir * (10 + Math.random() * 20),
        vy: -(15 + Math.random() * 25),
        life: 0.35,
        maxLife: 0.35,
        size: 4,
        color: argb(150, 175, 165, 155),
        gravityScale: 0.1,
        fadeOut: true,
        isGlow: false,
        isSmoke: false,
      });
    }
    this.checkCratePickup(t);
    return true;
  }

  fireActiveWeapon(): void {
    if (this.screen !== AppScreen.PLAYING) return;
    if (this.phase !== TurnPhase.AIMING && this.phase !== TurnPhase.BOT_THINKING) return;
    const t = this.activeTank();
    if (!t) return;
    if (!t.hasAmmo(t.selectedWeapon)) {
      const fallback = t.firstAvailableWeapon();
      if (!fallback) {
        if (this.mode === GameMode.CAMPAIGN && !t.isBot) {
          this.finishCampaign(false, 'Brak amunicji!');
        }
        return;
      }
      t.selectedWeapon = fallback;
    }
    const wid = t.selectedWeapon;
    const def = getWeapon(wid);

    let blastScale = 1.0;
    if (wid === WeaponId.MINI_NUKE || wid === WeaponId.THERMOBARIC) blastScale = 1.65;
    else if (def.category === WeaponCategory.HEAVY) blastScale = 1.45;
    else if (def.category === WeaponCategory.CLUSTER) blastScale = 1.25;
    else if (def.category === WeaponCategory.ENERGY) blastScale = 1.2;

    let blastCore: RGBA = rgb(255, 252, 210);
    let blastOuter: RGBA = rgb(255, 118, 28);
    if (
      wid === WeaponId.PLASMA_ORB ||
      wid === WeaponId.TESLA_LIGHTNING ||
      wid === WeaponId.CRYO_FREEZE ||
      wid === WeaponId.TELEPORTER
    ) {
      blastCore = rgb(235, 255, 255);
      blastOuter = rgb(72, 218, 255);
    } else if (
      wid === WeaponId.BLACK_HOLE ||
      wid === WeaponId.ORBITAL_LASER ||
      wid === WeaponId.CHAOS_GRENADE ||
      wid === WeaponId.CHAOS_FIREWORK
    ) {
      blastCore = rgb(255, 240, 255);
      blastOuter = rgb(218, 72, 255);
    } else if (wid === WeaponId.ACID_GLOB) {
      blastCore = rgb(245, 255, 195);
      blastOuter = rgb(122, 245, 48);
    }

    t.consumeAmmo(wid);
    t.shotsFired++;
    t.recoil = 11 * Math.min(blastScale, 1.38);
    t.muzzleFlash = 0.24;
    this.shakeMag = Math.max(this.shakeMag, 4.8 * blastScale);
    this.weaponDrawerOpen = false;
    this.overviewZoom = false;
    this.userPanning = false;
    this.sound.playShoot();

    const rad = (t.angleDeg * Math.PI) / 180;
    const muzzleX = t.x + Math.cos(rad) * 28;
    const muzzleY = t.y - 16 - Math.sin(rad) * 28;
    const baseSpeed = 840 * def.speedScale * (t.power / 100);

    if (wid === WeaponId.TRIPLE_BURST) {
      for (const dAng of [-4.5, 0, 4.5]) {
        const r = ((t.angleDeg + dAng) * Math.PI) / 180;
        this.spawnProjectile(t.id, wid, muzzleX, muzzleY, Math.cos(r) * baseSpeed, -Math.sin(r) * baseSpeed);
      }
    } else {
      this.spawnProjectile(t.id, wid, muzzleX, muzzleY, Math.cos(rad) * baseSpeed, -Math.sin(rad) * baseSpeed);
    }

    this.muzzleBlasts.push({
      x: muzzleX,
      y: muzzleY,
      angleRad: rad,
      life: 0.24,
      maxLife: 0.24,
      scale: blastScale,
      colorCore: blastCore,
      colorOuter: blastOuter,
    });
    this.shockwaves.push({
      x: muzzleX + Math.cos(rad) * 10,
      y: muzzleY - Math.sin(rad) * 10,
      radius: 4,
      maxRadius: 26 * blastScale,
      life: 0.20,
      maxLife: 0.20,
      color: blastOuter,
      strokeWidth: 3.5,
    });

    const sparkCount = clamp(Math.trunc(10 * blastScale), 9, 18);
    for (let i = 0; i < sparkCount; i++) {
      const spread = (Math.random() - 0.5) * 0.62;
      const sp = (145 + Math.random() * 195) * (0.85 + blastScale * 0.22);
      const life = 0.22 + Math.random() * 0.22;
      this.particles.push({
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(rad + spread) * sp,
        vy: -Math.sin(rad + spread) * sp,
        life,
        maxLife: life,
        size: 2.6 + Math.random() * 2.4,
        color: i % 3 === 0 ? blastCore : blastOuter,
        gravityScale: 0.38,
        fadeOut: true,
        isGlow: true,
        isSmoke: false,
      });
    }

    const smokeCount = clamp(Math.trunc(7 * blastScale), 6, 12);
    for (let i = 0; i < smokeCount; i++) {
      const spread = (Math.random() - 0.5) * 0.95;
      const sp = 28 + Math.random() * 78;
      const life = 0.55 + Math.random() * 0.45;
      const shade = 185 + Math.floor(Math.random() * 50);
      this.particles.push({
        x: muzzleX + Math.cos(rad) * Math.random() * 6,
        y: muzzleY - Math.sin(rad) * Math.random() * 6,
        vx: Math.cos(rad + spread) * sp,
        vy: -Math.sin(rad + spread) * sp - 12,
        life,
        maxLife: life,
        size: 5.5 + Math.random() * 5.0 * blastScale,
        color: argb(145, shade, shade - 4, shade - 10),
        gravityScale: -0.09,
        fadeOut: true,
        isGlow: false,
        isSmoke: true,
      });
    }

    this.phase = TurnPhase.RESOLVING;
    this.resolveTimer = 0;
  }

  private spawnProjectile(
    ownerId: number,
    wid: WeaponId,
    x: number,
    y: number,
    vx: number,
    vy: number,
    isSub = false,
    generation = 0,
    customRadius?: number
  ): Projectile {
    let bounces = 0;
    if (wid === WeaponId.BOUNCY_BALL) bounces = 4;
    else if (wid === WeaponId.FROG_HOPPER) bounces = 3;

    let r = isSub ? 4 : 5.5;
    if (customRadius !== undefined) {
      r = customRadius;
    } else if (
      wid === WeaponId.MINI_NUKE ||
      wid === WeaponId.HEAVY_SHELL ||
      wid === WeaponId.BLACK_HOLE ||
      wid === WeaponId.DIRT_BUILDER
    ) {
      r = 7;
    } else if (wid === WeaponId.SHRAPNEL_RAIN) {
      r = 3.5;
    }

    const p: Projectile = {
      ownerId,
      weapon: wid,
      x,
      y,
      vx,
      vy,
      isSub,
      age: 0,
      maxAge: 12,
      bouncesLeft: bounces,
      subTimer: 0,
      splitDone: false,
      drilling: false,
      drillDistance: 0,
      rolling: false,
      alive: true,
      generation,
      radius: r,
      trail: [],
      spinAngle: 0,
      targetTankId: undefined,
    };
    this.projectiles.push(p);
    return p;
  }

  update(rawDt: number): void {
    const dt = clamp(rawDt, 0.001, 0.05);
    this.globalTime += dt;

    // Clouds drift softly with wind direction when playing
    const windCloudBoost = this.screen === AppScreen.PLAYING ? this.wind * 0.00055 : 0;
    for (const c of this.clouds) {
      c.x += (c.speed + windCloudBoost) * dt;
      if (c.x > 1.28) c.x = -0.28;
      if (c.x < -0.32) c.x = 1.24;
    }

    if (this.screen === AppScreen.MENU) {
      this.camX = 700 + Math.sin(this.globalTime * 0.2) * 90;
      this.camY = 390;
      return;
    }

    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.shakeMag = Math.max(0, this.shakeMag - dt * 28);

    // Fix end-game crash: never re-run combat resolution or victory triggers on VICTORY screen!
    if (this.screen === AppScreen.VICTORY) {
      this.updateEffects(dt);
      return;
    }

    const active = this.activeTank();
    const simDt =
      this.phase === TurnPhase.RESOLVING && active && active.isBot
        ? dt * this.botSpeedMultiplier
        : dt;

    for (const t of this.tanks) {
      if (!t.alive) continue;
      t.recoil = Math.max(0, t.recoil - dt * 36);
      t.muzzleFlash = Math.max(0, t.muzzleFlash - dt);
      this.updateTankGravity(t, dt);
    }

    this.updateCrates(simDt);
    this.updateProjectiles(simDt);
    this.updateBlackHoles(simDt);
    this.updateFirePools(simDt);
    this.updateEffects(dt);

    if (this.phase === TurnPhase.BOT_THINKING) {
      this.updateBotThinking(dt * this.botSpeedMultiplier);
    } else if (this.phase === TurnPhase.RESOLVING) {
      this.resolveTimer += simDt;
      // Falling supply crates do NOT block the next turn!
      const anyBusy =
        this.projectiles.length > 0 ||
        this.blackHoles.length > 0 ||
        this.firePools.length > 0 ||
        this.tanks.some((t) => t.alive && t.falling);
      if (!anyBusy || this.resolveTimer > 13.5) {
        if (this.resolveTimer > 13.5) {
          this.projectiles = [];
          this.blackHoles = [];
          this.firePools = [];
        }
        this.checkWinOrNextTurn();
        if ((this.screen as AppScreen) === AppScreen.VICTORY) return;
      }
    } else if (this.phase === TurnPhase.TURN_TRANSITION) {
      this.transitionTimer -= dt;
      if (this.transitionTimer <= 0) {
        this.advanceToNextTank();
        if ((this.screen as AppScreen) === AppScreen.VICTORY) return;
      }
    }

    // Smooth camera tracking
    if (!this.userPanning) {
      if (this.phase === TurnPhase.RESOLVING && this.projectiles.length > 0) {
        const lead = this.projectiles[0];
        this.targetCamX = lead.x;
        this.targetCamY = clamp(lead.y, 100, this.terrain.height - 120);
      } else if (this.phase === TurnPhase.RESOLVING && this.blackHoles.length > 0) {
        this.targetCamX = this.blackHoles[0].x;
        this.targetCamY = this.blackHoles[0].y;
      } else if (!this.overviewZoom) {
        const cur = this.activeTank();
        if (cur) {
          this.targetCamX = cur.x;
          this.targetCamY = cur.y - 55;
        }
      }
    }
    const lerp = Math.min(1, dt * 5.2);
    this.camX += (this.targetCamX - this.camX) * lerp;
    this.camY += (this.targetCamY - this.camY) * lerp;
  }

  private updateTankGravity(t: Tank, dt: number): void {
    const belowSolid =
      this.terrain.isSolidF(t.x, t.y + 1) ||
      this.terrain.isSolidF(t.x - 10, t.y + 1) ||
      this.terrain.isSolidF(t.x + 10, t.y + 1);
    if (!belowSolid && t.y < this.terrain.height + 30) {
      if (!t.falling) {
        t.falling = true;
        t.fallStartY = t.y;
      }
      t.vy += this.gravity * 0.9 * dt;
      t.y += t.vy * dt;
      if (t.y >= this.terrain.height - 4) {
        t.y = this.terrain.height - 4;
        t.falling = false;
        t.vy = 0;
        this.damageTank(t, 12, -1, 'UPADEK');
      }
    } else {
      if (t.falling) {
        const fellDist = t.y - t.fallStartY;
        t.falling = false;
        t.vy = 0;
        if (fellDist > 85) {
          const dmg = clamp(Math.trunc((fellDist - 60) * 0.14), 3, 25);
          this.damageTank(t, dmg, -1, 'UPADEK');
        }
      }
      let lift = 0;
      while (this.terrain.isSolidF(t.x, t.y - 1) && lift < 18) {
        t.y -= 1;
        lift++;
      }
      t.tiltAngle = this.terrain.getSlopeAngle(t.x, t.y);
    }
    this.checkCratePickup(t);
  }

  private updateBotThinking(dt: number): void {
    const t = this.activeTank();
    const plan = this.botPlan;
    if (!t || !plan) return;
    this.botThinkTimer += dt;

    const targetMove = plan.moveDeltaX;
    if (Math.abs(targetMove - this.botMovedSoFar) > 4 && this.botThinkTimer < 1.1) {
      const dir = targetMove > this.botMovedSoFar ? 1 : -1;
      const prevX = t.x;
      this.moveTankStep(t, dir, dt);
      this.botMovedSoFar += t.x - prevX;
    }

    t.selectedWeapon = plan.weapon;
    t.angleDeg += (plan.angleDeg - t.angleDeg) * Math.min(1, dt * 6);
    t.power += (plan.power - t.power) * Math.min(1, dt * 6);

    if (this.botThinkTimer >= 1.35) {
      t.angleDeg = plan.angleDeg;
      t.power = plan.power;
      this.fireActiveWeapon();
    }
  }

  private updateProjectiles(dt: number): void {
    const spawned: Projectile[] = [];
    const nextList: Projectile[] = [];

    for (let idx = 0; idx < this.projectiles.length; idx++) {
      const p = this.projectiles[idx];
      if (!p.alive) continue;
      p.age += dt;
      const def = getWeapon(p.weapon);

      if (
        p.age > p.maxAge ||
        p.x < -500 ||
        p.x > this.terrain.width + 500 ||
        p.y > this.terrain.height + 160
      ) {
        continue;
      }

      // Spin visual update for distinct silhouettes
      p.spinAngle = (p.spinAngle ?? 0) + dt * (p.weapon === WeaponId.ARC_BOOMERANG ? 16 : p.weapon === WeaponId.GROUND_DRILLER ? 22 : 9);

      // Special flight behaviors
      if (p.weapon === WeaponId.CLUSTER_BOMB && !p.isSub && !p.splitDone && p.vy > -10 && p.age > 0.30) {
        p.splitDone = true;
        this.sound.playSplit();
        for (let i = -2; i <= 2; i++) {
          spawned.push(this.makeSub(p.ownerId, p.weapon, p.x, p.y, p.vx + i * 54, p.vy - 38, 4.2));
        }
        this.addExplosionFx(WeaponId.CLUSTER_BOMB, p.x, p.y, 38, 0.38, def.colorPrimary, def.colorSecondary, true);
        this.spawnShapedBurst(p.x, p.y, 12, def.colorPrimary, 125, 'spark', 2.6, 4.2, 0.22, 0.42, 0.3, 0.94);
        this.spawnSmokePlume(p.x, p.y, 5, argb(150, 210, 185, 165), 10, 28, 5, 9);
        p.alive = false;
        continue;
      }
      if (p.weapon === WeaponId.CARPET_STRIKE && !p.isSub && p.vy > -95 && p.age > 0.25 && p.generation < 6) {
        p.subTimer += dt;
        if (p.subTimer >= 0.15) {
          p.subTimer = 0;
          p.generation++;
          spawned.push(
            this.makeSub(p.ownerId, p.weapon, p.x, p.y + 5, p.vx * 0.34, Math.max(60, p.vy * 0.4 + 45), 4.2)
          );
          this.sound.playSplit();
          this.spawnSmokePlume(p.x, p.y + 4, 2, argb(140, 180, 180, 188), 4, 14, 4, 7);
          this.spawnShapedBurst(p.x, p.y + 4, 4, def.colorPrimary, 65, 'spark', 2, 3.2, 0.14, 0.24, 0.2, 0.95);
        }
      }
      if (p.weapon === WeaponId.SHRAPNEL_RAIN && !p.isSub && !p.splitDone && p.vy > 18 && p.age > 0.28) {
        p.splitDone = true;
        this.sound.playSplit();
        for (let i = 0; i < 9; i++) {
          const ox = (i - 4) * 34;
          spawned.push(
            this.makeSub(p.ownerId, p.weapon, p.x, p.y, p.vx * 0.32 + ox, 195 + Math.random() * 95, 3.4)
          );
        }
        this.addExplosionFx(WeaponId.SHRAPNEL_RAIN, p.x, p.y, 44, 0.32, def.colorPrimary, def.colorSecondary, true);
        this.spawnShapedBurst(p.x, p.y, 14, def.colorPrimary, 170, 'spark', 2.4, 4, 0.18, 0.34, 0.3, 0.92);
        p.alive = false;
        continue;
      }
      if (p.weapon === WeaponId.CHAOS_FIREWORK && !p.isSub && !p.splitDone && p.vy > 8 && p.age > 0.32) {
        p.splitDone = true;
        this.sound.playBoomSmall();
        const rainbow = [
          rgb(255, 80, 180),
          rgb(80, 255, 220),
          rgb(255, 230, 80),
          rgb(160, 110, 255),
          rgb(255, 130, 62),
        ];
        this.addExplosionFx(WeaponId.CHAOS_FIREWORK, p.x, p.y, 68, 0.65, def.colorPrimary, def.colorSecondary, true);
        for (let i = 0; i < 8; i++) {
          const a = ((i * 45 + Math.random() * 14) * Math.PI) / 180;
          const sp = 148 + Math.random() * 88;
          spawned.push(
            this.makeSub(p.ownerId, p.weapon, p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp - 42, 4.1, i)
          );
          const col = rainbow[i % rainbow.length];
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * sp * 0.72,
            vy: Math.sin(a) * sp * 0.72,
            life: 0.62,
            maxLife: 0.62,
            size: 6,
            color: col,
            gravityScale: 0.18,
            fadeOut: true,
            isGlow: true,
            isSmoke: false,
            shape: 'star',
            rotation: Math.random() * 6.28,
            spin: (Math.random() - 0.5) * 10,
            drag: 0.96,
          });
        }
        p.alive = false;
        continue;
      }
      if (p.weapon === WeaponId.ARC_BOOMERANG && p.age > 0.66) {
        if (!p.splitDone && p.age > 0.68) {
          p.splitDone = true;
          p.generation = p.vx >= 0 ? -1 : 1;
          this.spawnShapedBurst(p.x, p.y, 10, def.colorPrimary, 110, 'spark', 2.2, 3.8, 0.2, 0.35, 0.05, 0.93);
        }
        p.vx += (p.generation < 0 ? -485 : 485) * dt;
        // Gentle aerodynamic lift so boomerang curves back over ridges
        if (p.vy > 40) p.vy -= 145 * dt;
      }
      if (p.weapon === WeaponId.HOMING_MISSILE && p.age > 0.34) {
        let bestTarget: Tank | null = null;
        let bestD = Number.MAX_VALUE;
        for (const t of this.tanks) {
          if (!t.alive || t.id === p.ownerId) continue;
          const d = Math.hypot(t.x - p.x, t.y - 12 - p.y);
          if (d < bestD) {
            bestD = d;
            bestTarget = t;
          }
        }
        if (bestTarget && bestD < 540) {
          p.targetTankId = bestTarget.id;
          const speed = Math.max(280, Math.hypot(p.vx, p.vy));
          const dirX = (bestTarget.x - p.x) / Math.max(1, bestD);
          const dirY = (bestTarget.y - 12 - p.y) / Math.max(1, bestD);
          p.vx += (dirX * speed - p.vx) * Math.min(1, dt * 5.8);
          p.vy += (dirY * speed - p.vy) * Math.min(1, dt * 5.8);
        } else {
          p.targetTankId = undefined;
        }
      }

      // Rolling iron ball along terrain
      if (p.rolling) {
        p.subTimer += dt;
        const prevRollX = p.x;
        const surfY = this.terrain.findSurfaceY(p.x, Math.max(0, p.y - 14));
        const slope = this.terrain.getSlopeAngle(p.x, surfY);
        p.vx += Math.sin(slope) * 440 * dt;
        p.vx *= 1 - 0.45 * dt;
        p.x = clamp(p.x + p.vx * dt, 6, this.terrain.width - 6);
        p.y = this.terrain.findSurfaceY(p.x, Math.max(0, p.y - 20)) - 5;
        p.spinAngle = (p.spinAngle ?? 0) + (p.vx * dt) / Math.max(2, p.radius);
        if (Math.random() < 0.65 && Math.abs(p.vx) > 25) {
          this.particles.push({
            x: p.x,
            y: p.y + 4,
            vx: -p.vx * 0.25 + (Math.random() - 0.5) * 38,
            vy: -30 - Math.random() * 45,
            life: 0.26,
            maxLife: 0.26,
            size: 2.2 + Math.random() * 1.8,
            color: Math.random() < 0.5 ? rgb(255, 220, 120) : this.activeBiome.dirtMain,
            gravityScale: 0.9,
            fadeOut: true,
            isGlow: true,
            isSmoke: false,
            shape: 'spark',
          });
        }
        const hitWall = p.subTimer > 0.35 && Math.abs(p.x - prevRollX) < 0.22;
        const hitTank = this.findHitTank(p, 17);
        if (hitTank || hitWall || p.subTimer > 4.2 || (Math.abs(p.vx) < 18 && p.subTimer > 0.85)) {
          this.detonateProjectile(p, spawned, hitTank);
          p.alive = false;
          continue;
        }
        nextList.push(p);
        continue;
      }

      // Driller digging through terrain
      if (p.drilling) {
        const spd = Math.max(120, Math.hypot(p.vx, p.vy));
        const step = spd * 0.44 * dt;
        p.x += (p.vx / spd) * step;
        p.y += (p.vy / spd) * step;
        p.drillDistance += step;
        this.shakeMag = Math.max(this.shakeMag, 2.2);
        this.terrain.carveCircle(p.x, p.y, 11, argb(145, 28, 18, 10));
        if (Math.random() < 0.85) {
          const isSpark = Math.random() < 0.45;
          this.particles.push({
            x: p.x,
            y: p.y,
            vx: -(p.vx / spd) * (40 + Math.random() * 65) + (Math.random() - 0.5) * 90,
            vy: -55 - Math.random() * 85,
            life: isSpark ? 0.24 : 0.44,
            maxLife: isSpark ? 0.24 : 0.44,
            size: isSpark ? 2.8 : 4.2,
            color: isSpark ? rgb(255, 212, 82) : this.activeBiome.dirtMain,
            gravityScale: isSpark ? 0.6 : 1.05,
            fadeOut: true,
            isGlow: isSpark,
            isSmoke: false,
            shape: isSpark ? 'spark' : 'debris',
            rotation: Math.random() * 6.28,
            spin: (Math.random() - 0.5) * 12,
          });
        }
        const hitTank = this.findHitTank(p, 20);
        if (p.drillDistance > 98 || hitTank || p.y > this.terrain.height - 16) {
          this.detonateProjectile(p, spawned, hitTank);
          p.alive = false;
          continue;
        }
        nextList.push(p);
        continue;
      }

      // Integrate velocity (wind matches aim preview & BotAI exactly)
      const prevX = p.x;
      const prevY = p.y;
      p.vx += this.wind * def.windFactor * dt;
      p.vy += this.gravity * def.gravityFactor * dt;

      const steps = 4;
      let collided = false;
      for (let s = 1; s <= steps; s++) {
        const frac = s / steps;
        const tx = prevX + p.vx * dt * frac;
        const ty = prevY + p.vy * dt * frac;
        p.x = tx;
        p.y = ty;

        // Shoot-to-collect supply crates!
        const hitCrate = this.crates.find((c) => c.alive && Math.hypot(c.x - tx, c.y - ty) < 22);
        if (hitCrate) {
          const owner = this.tanks.find((t) => t.id === p.ownerId && t.alive);
          if (owner) this.collectCrate(owner, hitCrate);
        }

        // Direct tank hit
        const hitTank = this.findHitTank(p, p.age < 0.22 ? 0 : 18);
        if (hitTank) {
          this.detonateProjectile(p, spawned, hitTank);
          collided = true;
          break;
        }

        if (this.terrain.isSolidF(tx, ty)) {
          if (p.weapon === WeaponId.GROUND_DRILLER && !p.drilling) {
            p.drilling = true;
            this.sound.playBounce();
            this.spawnShapedBurst(tx, ty, 10, def.colorPrimary, 110, 'spark', 2.4, 3.6, 0.2, 0.35, 0.5, 0.94);
            break;
          } else if (p.weapon === WeaponId.IRON_ROLLER && !p.rolling) {
            p.rolling = true;
            p.subTimer = 0;
            p.vx = clamp(p.vx, -195, 195);
            if (Math.abs(p.vx) < 42) p.vx = p.vx >= 0 ? 64 : -64;
            this.sound.playBounce();
            this.spawnShapedBurst(tx, ty, 8, rgb(255, 224, 145), 95, 'spark', 2, 3, 0.18, 0.3, 0.6, 0.95);
            break;
          } else if (
            (p.weapon === WeaponId.BOUNCY_BALL || p.weapon === WeaponId.FROG_HOPPER) &&
            p.bouncesLeft > 0
          ) {
            p.bouncesLeft--;
            this.sound.playBounce();
            const [nx, ny] = this.terrain.getNormal(tx, ty);
            const dot = p.vx * nx + p.vy * ny;
            p.vx = (p.vx - 2 * dot * nx) * 0.78;
            p.vy = (p.vy - 2 * dot * ny) * 0.78;
            p.x = tx + nx * 6;
            p.y = ty + ny * 6;
            if (p.weapon === WeaponId.FROG_HOPPER) {
              this.addExplosionFx(WeaponId.FROG_HOPPER, tx, ty, 42, 0.42, def.colorPrimary, def.colorSecondary, true);
              this.explodeAt(tx, ty, p.ownerId, 20, 40, 24, def.colorPrimary, def.colorSecondary, false, false);
            } else {
              this.terrain.carveCircle(tx, ty, 10);
              this.addExplosionFx(WeaponId.BOUNCY_BALL, tx, ty, 28, 0.28, def.colorPrimary, def.colorSecondary, true);
              this.spawnShapedBurst(tx, ty, 8, def.colorPrimary, 95, 'circle', 2.4, 4, 0.22, 0.36, 0.25, 0.94);
            }
            break;
          } else {
            this.detonateProjectile(p, spawned, null);
            collided = true;
            break;
          }
        }
      }

      if (!collided && p.alive) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 26) p.trail.shift();
        this.emitProjectileTrailParticle(p, def);
        nextList.push(p);
      } else {
        p.alive = false;
      }
    }

    if (spawned.length > 0) {
      nextList.push(...spawned);
    }
    this.projectiles = nextList;
  }

  private makeSub(
    ownerId: number,
    weapon: WeaponId,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    generation = 0
  ): Projectile {
    return {
      ownerId,
      weapon,
      x,
      y,
      vx,
      vy,
      isSub: true,
      age: 0,
      maxAge: 12,
      bouncesLeft: 0,
      subTimer: 0,
      splitDone: false,
      drilling: false,
      drillDistance: 0,
      rolling: false,
      alive: true,
      generation,
      radius,
      trail: [],
    };
  }

  private findHitTank(p: Projectile, radius: number): Tank | null {
    if (radius <= 0) return null;
    for (const t of this.tanks) {
      if (!t.alive) continue;
      if (t.id === p.ownerId && p.age < 0.25) continue;
      if (Math.hypot(t.x - p.x, t.y - 12 - p.y) <= radius) return t;
    }
    return null;
  }

  private detonateProjectile(
    p: Projectile,
    spawned: Projectile[],
    directTank: Tank | null
  ): void {
    const def = getWeapon(p.weapon);
    const x = p.x;
    const y = p.y;

    if (directTank && p.ownerId !== directTank.id) {
      const shooter = this.tanks.find((t) => t.id === p.ownerId);
      if (shooter) shooter.directHits++;
    }

    switch (p.weapon) {
      case WeaponId.TELEPORTER: {
        const shooter = this.tanks.find((t) => t.id === p.ownerId && t.alive);
        if (shooter) {
          const oldX = shooter.x;
          const oldY = shooter.y;
          this.addExplosionFx(WeaponId.TELEPORTER, oldX, oldY - 12, 46, 0.52, def.colorPrimary, def.colorSecondary, true);
          this.spawnShapedBurst(oldX, oldY - 12, 20, def.colorPrimary, 145, 'spark', 2.4, 4, 0.25, 0.45, -0.1, 0.94);

          shooter.x = clamp(x, 28, this.terrain.width - 28);
          shooter.y = this.terrain.findSurfaceY(shooter.x, Math.max(0, y - 36)) - 2;
          shooter.falling = false;
          shooter.vy = 0;

          this.addExplosionFx(WeaponId.TELEPORTER, shooter.x, shooter.y - 12, 58, 0.62, def.colorPrimary, def.colorSecondary, false);
          this.beams.push({
            x: shooter.x,
            topY: Math.max(0, shooter.y - 190),
            bottomY: shooter.y + 8,
            life: 0.34,
            maxLife: 0.34,
            width: 24,
            color: def.colorPrimary,
          });
          this.shockwaves.push({
            x: shooter.x,
            y: shooter.y - 10,
            radius: 8,
            maxRadius: 72,
            life: 0.48,
            maxLife: 0.48,
            color: def.colorPrimary,
            strokeWidth: 5,
          });
          this.spawnShapedBurst(shooter.x, shooter.y - 12, 24, def.colorSecondary, 165, 'star', 3, 5, 0.32, 0.58, -0.12, 0.94);
          this.floatingTexts.push({
            x: shooter.x,
            y: shooter.y - 42,
            text: 'SKOK!',
            color: def.colorPrimary,
            life: 1.2,
            maxLife: 1.35,
            scale: 1,
          });
          this.triggerFlash(def.colorPrimary, 0.14);
          this.sound.playTeleport();
        }
        break;
      }
      case WeaponId.DIRT_BUILDER: {
        this.terrain.addDirtCircle(x, y, def.craterRadius);
        // Safely lift any tank inside the newly formed mound
        for (const tk of this.tanks) {
          if (!tk.alive) continue;
          if (Math.hypot(tk.x - x, tk.y - y) <= def.craterRadius + 18) {
            tk.y = this.terrain.findSurfaceY(tk.x, Math.max(0, y - def.craterRadius - 42)) - 2;
            tk.falling = false;
            tk.vy = 0;
          }
        }
        this.addExplosionFx(WeaponId.DIRT_BUILDER, x, y, def.craterRadius * 1.15, 0.58, def.colorPrimary, def.colorSecondary, false);
        this.shockwaves.push({
          x,
          y,
          radius: 8,
          maxRadius: def.craterRadius * 1.25,
          life: 0.44,
          maxLife: 0.44,
          color: def.colorPrimary,
          strokeWidth: 5,
        });
        this.spawnShapedBurst(x, y - 10, 22, def.colorSecondary, 150, 'debris', 3, 6, 0.45, 0.85, 0.95, 0.98);
        this.spawnShapedBurst(x, y - 14, 14, def.colorPrimary, 120, 'debris', 2.5, 4.8, 0.35, 0.68, 0.72, 0.97);
        this.sound.playBounce();
        break;
      }
      case WeaponId.RUSSIAN_DOLL: {
        this.addExplosionFx(WeaponId.RUSSIAN_DOLL, x, y, def.blastRadius * 1.15, 0.54, def.colorPrimary, def.colorSecondary, p.isSub);
        this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false, false);
        this.spawnShapedBurst(x, y, 12, def.colorPrimary, 140, 'star', 2.8, 4.8, 0.25, 0.5, 0.15, 0.94);
        if (p.generation < 2) {
          const count = p.generation === 0 ? 3 : 2;
          this.sound.playSplit();
          for (let i = 0; i < count; i++) {
            const vx = (i - (count - 1) * 0.5) * 98 + (Math.random() - 0.5) * 28;
            const vy = -(190 + Math.random() * 75);
            spawned.push(this.makeSub(p.ownerId, p.weapon, x, y - 8, vx, vy, 4.2, p.generation + 1));
          }
        }
        break;
      }
      case WeaponId.ORBITAL_LASER: {
        this.sound.playLaser();
        this.beams.push({
          x,
          topY: 0,
          bottomY: this.terrain.height,
          life: 1.0,
          maxLife: 1.0,
          width: 58,
          color: def.colorPrimary,
        });
        this.addExplosionFx(WeaponId.ORBITAL_LASER, x, y, def.blastRadius * 1.3, 0.85, def.colorPrimary, def.colorSecondary, false);
        this.terrain.carveVerticalBeam(x, def.craterRadius);
        this.shakeMag = Math.max(this.shakeMag, 18);
        this.triggerFlash(def.colorPrimary, 0.28);
        for (const t of this.tanks) {
          if (!t.alive) continue;
          if (Math.abs(t.x - x) <= def.blastRadius) {
            const ratio = 1 - (Math.abs(t.x - x) / def.blastRadius) * 0.52;
            this.damageTank(t, Math.trunc(def.damage * ratio), p.ownerId);
          }
        }
        this.spawnShapedBurst(x, y, 30, def.colorPrimary, 260, 'spark', 2.8, 5, 0.35, 0.65, 0.08, 0.94);
        this.spawnShapedBurst(x, y, 16, rgb(255, 255, 255), 180, 'star', 2.5, 4.5, 0.25, 0.5, -0.05, 0.95);
        for (let sy = 40; sy < this.terrain.height; sy += 56) {
          this.particles.push({
            x: x + (Math.random() - 0.5) * 32,
            y: sy,
            vx: (Math.random() - 0.5) * 75,
            vy: -35 - Math.random() * 45,
            life: 0.45 + Math.random() * 0.3,
            maxLife: 0.75,
            size: 3 + Math.random() * 2.5,
            color: Math.random() < 0.5 ? def.colorPrimary : def.colorSecondary,
            gravityScale: -0.1,
            fadeOut: true,
            isGlow: true,
            isSmoke: false,
            shape: 'spark',
          });
        }
        break;
      }
      case WeaponId.TESLA_LIGHTNING: {
        this.sound.playThunder();
        this.addExplosionFx(WeaponId.TESLA_LIGHTNING, x, y, 76, 0.62, def.colorPrimary, def.colorSecondary, false);
        this.addLightningChain(x, y, p.ownerId, def);
        this.terrain.carveCircle(x, y, def.craterRadius, argb(150, 18, 42, 78));
        this.shakeMag = Math.max(this.shakeMag, 12);
        this.triggerFlash(def.colorPrimary, 0.26);
        break;
      }
      case WeaponId.METEOR_SHOWER: {
        if (p.isSub) {
          this.addExplosionFx(WeaponId.METEOR_SHOWER, x, y, def.blastRadius * 1.15, 0.62, def.colorPrimary, def.colorSecondary, true);
          this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, true, false);
          this.spawnSmokePlume(x, y - 6, 8, argb(175, 82, 62, 54), 18, 52, 8, 15);
          this.spawnShapedBurst(x, y, 16, rgb(255, 198, 72), 210, 'spark', 2.8, 4.8, 0.28, 0.55, 0.5, 0.94);
        } else {
          this.addExplosionFx(WeaponId.METEOR_SHOWER, x, y, 52, 0.5, def.colorPrimary, def.colorSecondary, false);
          this.explodeAt(x, y, p.ownerId, 18, 42, 24, def.colorPrimary, def.colorSecondary, false, false);
          for (let i = 0; i < 4; i++) {
            const offset = -135 + i * 90 + (Math.random() - 0.5) * 32;
            const spawnX = clamp(x + offset - 95, 24, this.terrain.width - 24);
            const spawnY = -45 - i * 115;
            spawned.push(
              this.makeSub(p.ownerId, WeaponId.METEOR_SHOWER, spawnX, spawnY, 92 + (Math.random() - 0.5) * 28, 420 + i * 18, 7.2)
            );
          }
          this.floatingTexts.push({
            x,
            y: y - 48,
            text: 'METEORY!',
            color: def.colorPrimary,
            life: 1.1,
            maxLife: 1.1,
            scale: 1.05,
          });
        }
        break;
      }
      case WeaponId.BLACK_HOLE: {
        this.sound.playLaser();
        this.addExplosionFx(WeaponId.BLACK_HOLE, x, y, 64, 0.55, def.colorPrimary, rgb(255, 255, 255), true);
        this.blackHoles.push({
          ownerId: p.ownerId,
          x,
          y,
          life: 1.65,
          maxLife: 1.65,
          carved: false,
        });
        this.shakeMag = Math.max(this.shakeMag, 12);
        this.triggerFlash(def.colorPrimary, 0.22);
        break;
      }
      case WeaponId.ACID_GLOB: {
        this.addExplosionFx(WeaponId.ACID_GLOB, x, y, def.blastRadius * 1.18, 0.62, def.colorPrimary, def.colorSecondary, p.isSub);
        this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false, false, argb(175, 42, 118, 22));
        this.spawnShapedBurst(x, y - 4, p.isSub ? 9 : 16, def.colorPrimary, 115, 'bubble', 3.5, 7.5, 0.45, 0.9, -0.25, 0.96);
        this.spawnShapedBurst(x, y, p.isSub ? 6 : 12, def.colorSecondary, 145, 'circle', 2.4, 4.5, 0.28, 0.52, 0.72, 0.97);
        if (!p.isSub) {
          this.sound.playSplit();
          for (let i = -2; i <= 2; i++) {
            spawned.push(this.makeSub(p.ownerId, p.weapon, x, y - 6, i * 52, -118 - Math.random() * 68, 4));
          }
        }
        break;
      }
      case WeaponId.NAPALM: {
        this.addExplosionFx(WeaponId.NAPALM, x, y, def.blastRadius * 1.2, 0.65, def.colorPrimary, def.colorSecondary, false);
        this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false, false, argb(170, 56, 20, 8));
        this.spawnSmokePlume(x, y - 6, 8, argb(165, 58, 34, 24), 22, 54, 9, 16);
        for (const dir of [-1, 1]) {
          for (let k = 0; k <= 2; k++) {
            this.firePools.push({
              ownerId: p.ownerId,
              x,
              y: y - 4,
              vx: dir * (30 + k * 26),
              life: 2.15,
              maxLife: 2.15,
              tickTimer: 0,
            });
          }
        }
        break;
      }
      case WeaponId.CRYO_FREEZE: {
        this.sound.playFreeze();
        this.terrain.freezeCircle(x, y, def.blastRadius);
        this.addExplosionFx(WeaponId.CRYO_FREEZE, x, y, def.blastRadius * 1.15, 0.78, def.colorPrimary, def.colorSecondary, false);
        this.shockwaves.push({
          x,
          y,
          radius: 6,
          maxRadius: def.blastRadius * 1.18,
          life: 0.56,
          maxLife: 0.56,
          color: def.colorPrimary,
          strokeWidth: 6,
        });
        this.spawnShapedBurst(x, y, 24, def.colorPrimary, 175, 'shard', 3.5, 7, 0.42, 0.78, 0.35, 0.94);
        this.spawnSmokePlume(x, y - 4, 9, argb(135, 200, 242, 255), 26, 24, 9, 16);
        this.triggerFlash(def.colorSecondary, 0.16);
        for (const t of this.tanks) {
          if (!t.alive) continue;
          const d = Math.hypot(t.x - x, t.y - 12 - y);
          if (d <= def.blastRadius) {
            this.damageTank(t, Math.trunc(def.damage * (1 - (d / def.blastRadius) * 0.45)), p.ownerId, 'MRÓZ!');
            t.frozenTurns = 1;
          }
        }
        break;
      }
      case WeaponId.VOLCANO_MAKER: {
        if (p.isSub) {
          this.addExplosionFx(WeaponId.VOLCANO_MAKER, x, y, def.blastRadius * 1.15, 0.52, def.colorPrimary, def.colorSecondary, true);
          this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false, false, argb(175, 92, 28, 10));
          this.spawnShapedBurst(x, y, 9, rgb(255, 168, 42), 145, 'spark', 2.4, 4, 0.25, 0.45, 0.75, 0.96);
          if (Math.random() < 0.55) {
            this.firePools.push({
              ownerId: p.ownerId,
              x,
              y: y - 4,
              vx: (Math.random() - 0.5) * 32,
              life: 1.2,
              maxLife: 1.2,
              tickTimer: 0,
            });
          }
        } else {
          this.addExplosionFx(WeaponId.VOLCANO_MAKER, x, y, 78, 0.85, def.colorPrimary, def.colorSecondary, false);
          this.explodeAt(x, y, p.ownerId, 26, 48, 34, def.colorPrimary, def.colorSecondary, true, false, argb(180, 112, 32, 10));
          this.spawnSmokePlume(x, y - 10, 10, argb(175, 72, 42, 34), 22, 72, 9, 17);
          for (let i = 0; i < 7; i++) {
            const vx = (Math.random() * 2 - 1) * 215;
            const vy = -(265 + Math.random() * 175);
            spawned.push(this.makeSub(p.ownerId, WeaponId.VOLCANO_MAKER, x, y - 12, vx, vy, 5.2));
          }
        }
        break;
      }
      case WeaponId.SEISMIC_QUAKE: {
        this.sound.playBoomBig();
        this.terrain.carveCircle(x, y, def.craterRadius);
        this.shakeMag = Math.max(this.shakeMag, 22);
        this.addExplosionFx(WeaponId.SEISMIC_QUAKE, x, y, def.blastRadius, 0.86, def.colorPrimary, def.colorSecondary, false);
        this.shockwaves.push({
          x,
          y,
          radius: 10,
          maxRadius: def.blastRadius,
          life: 0.72,
          maxLife: 0.72,
          color: def.colorPrimary,
          strokeWidth: 9,
        });
        this.shockwaves.push({
          x,
          y,
          radius: 6,
          maxRadius: def.blastRadius * 0.65,
          life: 0.52,
          maxLife: 0.52,
          color: def.colorSecondary,
          strokeWidth: 5,
        });
        this.spawnShapedBurst(x, y, 28, this.activeBiome.dirtMain, 240, 'debris', 3.5, 7.5, 0.5, 0.95, 1.1, 0.98);
        this.spawnSmokePlume(x, y - 4, 10, argb(150, 162, 136, 104), 38, 36, 10, 18);
        for (const t of this.tanks) {
          if (!t.alive) continue;
          const d = Math.hypot(t.x - x, t.y - y);
          if (d <= def.blastRadius) {
            const factor = 1 - (d / def.blastRadius) * 0.58;
            this.damageTank(t, Math.trunc(def.damage * factor), p.ownerId);
            t.vy -= 155 * factor;
            t.x = clamp(t.x + (t.x >= x ? 1 : -1) * 14 * factor, 26, this.terrain.width - 26);
            t.falling = true;
          }
        }
        break;
      }
      case WeaponId.THERMOBARIC: {
        this.addExplosionFx(WeaponId.THERMOBARIC, x, y, def.blastRadius * 1.15, 0.85, def.colorPrimary, def.colorSecondary, false);
        this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, true, false);
        this.shockwaves.push({
          x,
          y,
          radius: 12,
          maxRadius: def.blastRadius * 1.3,
          life: 0.64,
          maxLife: 0.64,
          color: rgb(255, 224, 130),
          strokeWidth: 9,
        });
        this.spawnShapedBurst(x, y, 22, rgb(255, 200, 82), 290, 'spark', 2.8, 5, 0.3, 0.58, 0.15, 0.92);
        this.spawnSmokePlume(x, y - 10, 12, argb(175, 92, 48, 32), 34, 64, 11, 20);
        this.triggerFlash(rgb(255, 198, 110), 0.28);
        for (const t of this.tanks) {
          if (!t.alive) continue;
          const d = Math.hypot(t.x - x, t.y - 12 - y);
          if (d <= def.blastRadius * 1.3) {
            const dir = t.x >= x ? 1 : -1;
            t.x = clamp(t.x + dir * (44 * (1 - d / (def.blastRadius * 1.35))), 26, this.terrain.width - 26);
            t.y = this.terrain.findSurfaceY(t.x, Math.max(0, t.y - 25));
          }
        }
        break;
      }
      case WeaponId.MINI_NUKE: {
        this.addExplosionFx(WeaponId.MINI_NUKE, x, y, def.blastRadius * 1.25, 1.75, def.colorPrimary, def.colorSecondary, false);
        this.explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, true, false);
        this.shakeMag = Math.max(this.shakeMag, 26);
        this.triggerFlash(rgb(255, 250, 210), 0.55);
        this.shockwaves.push({
          x,
          y,
          radius: 14,
          maxRadius: def.blastRadius * 1.55,
          life: 0.95,
          maxLife: 0.95,
          color: rgb(255, 248, 175),
          strokeWidth: 14,
        });
        this.spawnSmokePlume(x, y - 18, 18, argb(190, 96, 72, 62), 36, 98, 14, 24);
        for (let i = 0; i < 42; i++) {
          this.particles.push({
            x: x + (Math.random() - 0.5) * 34,
            y: y - Math.random() * 48,
            vx: (Math.random() - 0.5) * 78,
            vy: -(95 + Math.random() * 210),
            life: 1.05 + Math.random() * 0.55,
            maxLife: 1.6,
            size: 9 + Math.random() * 14,
            color: i % 3 === 0 ? rgb(255, 242, 125) : rgb(255, 118, 38),
            gravityScale: -0.09,
            fadeOut: true,
            isGlow: true,
            isSmoke: false,
            shape: i % 5 === 0 ? 'spark' : 'circle',
          });
        }
        break;
      }
      case WeaponId.CHAOS_GRENADE: {
        const blasts = 2 + Math.floor(Math.random() * 2);
        const colors = [
          rgb(255, 65, 210),
          rgb(255, 235, 60),
          rgb(75, 255, 220),
          rgb(165, 85, 255),
        ];
        this.triggerFlash(colors[Math.floor(Math.random() * colors.length)], 0.30);
        for (let b = 0; b < blasts; b++) {
          const ox = b === 0 ? 0 : (Math.random() - 0.5) * 90;
          const oy = b === 0 ? 0 : (Math.random() - 0.5) * 42;
          const col = colors[b % colors.length];
          const col2 = colors[(b + 1) % colors.length];
          this.addExplosionFx(WeaponId.CHAOS_GRENADE, x + ox, y + oy, 78, 0.72, col, col2, b > 0);
          this.explodeAt(x + ox, y + oy, p.ownerId, 24 + Math.floor(Math.random() * 18), 68, 40, col, col2, b === 0, false);
          this.spawnShapedBurst(x + ox, y + oy, 14, col, 210, 'star', 3, 5.5, 0.35, 0.7, 0.16, 0.94);
        }
        this.floatingTexts.push({
          x,
          y: y - 52,
          text: 'CHAOS!',
          color: rgb(255, 92, 225),
          life: 1.25,
          maxLife: 1.25,
          scale: 1.25,
        });
        const subPool = [WeaponId.CLUSTER_BOMB, WeaponId.CHAOS_FIREWORK, WeaponId.ACID_GLOB];
        for (let i = 0; i < 6; i++) {
          const vx = (Math.random() * 2 - 1) * 195;
          const vy = -(185 + Math.random() * 145);
          spawned.push(this.makeSub(p.ownerId, subPool[i % subPool.length], x, y - 10, vx, vy, 4.2));
        }
        break;
      }
      default: {
        const big = def.craterRadius >= 50;
        this.addExplosionFx(p.weapon, x, y, def.blastRadius * 1.15, big ? 0.72 : 0.48, def.colorPrimary, def.colorSecondary, p.isSub);
        this.explodeAt(
          x,
          y,
          p.ownerId,
          def.damage,
          def.blastRadius,
          def.craterRadius,
          def.colorPrimary,
          def.colorSecondary,
          big,
          false
        );
        this.emitWeaponDetonationParticles(p, def);
        break;
      }
    }
  }

  private addLightningChain(x: number, y: number, ownerId: number, def: WeaponDef): void {
    const skyPts: Point2D[] = [];
    const topX = x + (Math.random() - 0.5) * 90;
    const segs = 12;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = topX + (x - topX) * t + (i > 0 && i < segs ? (Math.random() - 0.5) * 52 : 0);
      const py = y * t;
      skyPts.push({ x: px, y: py });
    }
    this.lightnings.push({ points: skyPts, life: 0.62, maxLife: 0.62, color: def.colorPrimary });

    // True tank-to-tank chain lightning (up to 3 hops within 180px of each struck tank)
    const hitIds = new Set<number>();
    let curX = x;
    let curY = y;
    let curDmg = def.damage;
    const maxChainDist = Math.max(def.blastRadius + 30, 175);

    for (let hop = 0; hop < 4; hop++) {
      let best: Tank | null = null;
      let bestD = hop === 0 ? def.blastRadius : maxChainDist;
      for (const t of this.tanks) {
        if (!t.alive || hitIds.has(t.id)) continue;
        const d = Math.hypot(t.x - curX, t.y - 12 - curY);
        if (d <= bestD) {
          bestD = d;
          best = t;
        }
      }
      if (!best) break;
      hitIds.add(best.id);

      const chain: Point2D[] = [];
      for (let i = 0; i <= 6; i++) {
        const u = i / 6;
        chain.push({
          x: curX + (best.x - curX) * u + (i > 0 && i < 6 ? (Math.random() - 0.5) * 24 : 0),
          y: curY + (best.y - 14 - curY) * u + (i > 0 && i < 6 ? (Math.random() - 0.5) * 24 : 0),
        });
      }
      this.lightnings.push({ points: chain, life: 0.56, maxLife: 0.56, color: hop === 0 ? def.colorSecondary : def.colorPrimary });
      this.spawnShapedBurst(best.x, best.y - 14, 10, def.colorSecondary, 140, 'spark', 2, 3.6, 0.2, 0.36, 0.1, 0.92);
      const dmg = Math.max(12, Math.trunc(curDmg * (hop === 0 ? 1 : 0.78)));
      this.damageTank(best, dmg, ownerId, hop === 0 ? 'PRĄD!' : 'ŁAŃCUCH!');
      curX = best.x;
      curY = best.y - 14;
      curDmg = dmg;
    }

    this.spawnShapedBurst(x, y, 22, def.colorPrimary, 210, 'spark', 2.4, 4.4, 0.22, 0.45, 0.12, 0.92);
  }

  private explodeAt(
    x: number,
    y: number,
    ownerId: number,
    damage: number,
    blastRadius: number,
    craterRadius: number,
    colorA: RGBA,
    colorB: RGBA,
    big: boolean,
    addDefaultFx = true,
    scorchColor?: RGBA
  ): void {
    if (big) {
      this.sound.playBoomBig();
      this.shakeMag = Math.max(this.shakeMag, 14);
    } else {
      this.sound.playBoomSmall();
      this.shakeMag = Math.max(this.shakeMag, 6.5);
    }
    if (craterRadius > 1) {
      this.terrain.carveCircle(x, y, craterRadius, scorchColor);
    }
    if (addDefaultFx) {
      this.addExplosionFx(
        big ? WeaponId.HEAVY_SHELL : WeaponId.STANDARD,
        x,
        y,
        blastRadius * 1.05,
        big ? 0.65 : 0.44,
        colorA,
        colorB,
        false
      );
    }
    this.shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: blastRadius * 1.05,
      life: big ? 0.55 : 0.36,
      maxLife: big ? 0.55 : 0.36,
      color: colorA,
      strokeWidth: big ? 9 : 5.5,
    });
    this.spawnBurst(x, y, big ? 30 : 16, colorA, big ? 235 : 155);
    this.spawnBurst(x, y, big ? 16 : 9, colorB, big ? 165 : 108);
    const chunks = big ? 14 : 6;
    for (let i = 0; i < chunks; i++) {
      const a = -Math.random() * Math.PI;
      const sp = 95 + Math.random() * 195;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 42,
        life: 0.72 + Math.random() * 0.32,
        maxLife: 1.04,
        size: 3.5 + Math.random() * 3.2,
        color: this.activeBiome.dirtMain,
        gravityScale: 1.1,
        fadeOut: true,
        isGlow: false,
        isSmoke: false,
        shape: 'debris',
        rotation: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 14,
      });
    }

    if (damage > 0) {
      for (const t of this.tanks) {
        if (!t.alive) continue;
        const d = Math.hypot(t.x - x, t.y - 12 - y);
        if (d <= blastRadius) {
          const ratio = clamp(1 - (d / blastRadius) * 0.72, 0.25, 1);
          const dmg = Math.max(1, Math.trunc(damage * ratio));
          this.damageTank(t, dmg, ownerId);
        }
      }
    }
  }

  private damageTank(t: Tank, amount: number, attackerId: number, tag?: string): void {
    if (!t.alive || amount <= 0) return;
    t.hp = Math.max(0, t.hp - amount);
    const txt = tag ? `-${amount} (${tag})` : `-${amount}`;
    this.floatingTexts.push({
      x: t.x,
      y: t.y - 42,
      text: txt,
      color: rgb(255, 96, 82),
      life: 1.35,
      maxLife: 1.35,
      scale: amount >= 40 ? 1.25 : 1,
    });
    if (attackerId >= 0 && attackerId !== t.id) {
      const att = this.tanks.find((x) => x.id === attackerId);
      if (att) {
        att.damageDealt += amount;
        att.score += amount * 10;
      }
    }
    if (t.hp <= 0) {
      t.alive = false;
      this.sound.playBoomBig();
      this.shakeMag = Math.max(this.shakeMag, 20);
      this.triggerFlash(rgb(255, 210, 120), 0.32);
      this.addExplosionFx(WeaponId.HEAVY_SHELL, t.x, t.y - 10, 96, 0.92, rgb(255, 165, 48), rgb(255, 62, 28), false);
      this.shockwaves.push({
        x: t.x,
        y: t.y - 10,
        radius: 10,
        maxRadius: 120,
        life: 0.65,
        maxLife: 0.65,
        color: rgb(255, 195, 70),
        strokeWidth: 10,
      });
      this.spawnBurst(t.x, t.y - 12, 42, rgb(255, 125, 38), 265);
      this.spawnShapedBurst(t.x, t.y - 12, 18, t.colorLight, 210, 'debris', 4, 7.5, 0.55, 1.0, 1.0, 0.98);
      this.spawnSmokePlume(t.x, t.y - 14, 14, argb(185, 48, 44, 48), 24, 68, 10, 18);
      this.terrain.carveCircle(t.x, t.y, 28);
      this.floatingTexts.push({
        x: t.x,
        y: t.y - 68,
        text: 'ZNISZCZONY!',
        color: rgb(255, 225, 80),
        life: 1.9,
        maxLife: 1.9,
        scale: 1.35,
      });
      if (attackerId >= 0 && attackerId !== t.id) {
        const att = this.tanks.find((x) => x.id === attackerId);
        if (att) {
          att.kills++;
          att.score += 500;
        }
      }
    }
  }

  private updateBlackHoles(dt: number): void {
    const next: BlackHoleEffect[] = [];
    for (const bh of this.blackHoles) {
      bh.life -= dt;
      for (const t of this.tanks) {
        if (!t.alive) continue;
        const dx = bh.x - t.x;
        const dy = bh.y - (t.y - 12);
        const d = Math.hypot(dx, dy);
        if (d >= 12 && d <= 235) {
          const pull = (1 - d / 235) * 115 * dt;
          t.x = clamp(t.x + (dx / d) * pull, 26, this.terrain.width - 26);
          if (dy < -10) {
            t.y -= pull * 0.55;
            t.falling = true;
          }
        }
      }
      if (Math.random() < 0.85) {
        const a = Math.random() * 6.28;
        const dist = 56 + Math.random() * 68;
        this.particles.push({
          x: bh.x + Math.cos(a) * dist,
          y: bh.y + Math.sin(a) * dist,
          vx: -Math.cos(a) * 135 - Math.sin(a) * 55,
          vy: -Math.sin(a) * 135 + Math.cos(a) * 55,
          life: 0.36,
          maxLife: 0.36,
          size: 3.6 + Math.random() * 2,
          color: Math.random() < 0.4 ? rgb(245, 200, 255) : rgb(185, 85, 255),
          gravityScale: 0,
          fadeOut: true,
          isGlow: true,
          isSmoke: false,
          shape: 'spark',
        });
      }
      if (!bh.carved && bh.life <= bh.maxLife * 0.4) {
        bh.carved = true;
        this.terrain.carveCircle(bh.x, bh.y, 74, argb(180, 32, 8, 52));
      }
      if (bh.life <= 0) {
        this.addExplosionFx(WeaponId.BLACK_HOLE, bh.x, bh.y, 126, 0.92, rgb(185, 92, 255), rgb(255, 255, 255), false);
        this.explodeAt(bh.x, bh.y, bh.ownerId, 62, 112, 40, rgb(185, 92, 255), rgb(255, 255, 255), true, false, argb(185, 36, 10, 60));
        this.spawnShapedBurst(bh.x, bh.y, 26, rgb(225, 165, 255), 255, 'star', 3, 5.5, 0.38, 0.72, 0, 0.93);
        this.triggerFlash(rgb(215, 145, 255), 0.38);
      } else {
        next.push(bh);
      }
    }
    this.blackHoles = next;
  }

  private updateFirePools(dt: number): void {
    const next: FirePool[] = [];
    for (const fp of this.firePools) {
      fp.life -= dt;
      fp.x = clamp(fp.x + fp.vx * dt, 10, this.terrain.width - 10);
      fp.vx *= 1 - 0.8 * dt;
      fp.y = this.terrain.findSurfaceY(fp.x, Math.max(0, fp.y - 22)) - 2;
      fp.tickTimer += dt;
      if (Math.random() < 0.65) {
        this.particles.push({
          x: fp.x + (Math.random() - 0.5) * 8,
          y: fp.y,
          vx: (Math.random() - 0.5) * 20,
          vy: -(45 + Math.random() * 55),
          life: 0.35,
          maxLife: 0.35,
          size: 5,
          color: Math.random() < 0.5 ? rgb(255, 110, 28) : rgb(255, 225, 70),
          gravityScale: -0.25,
          fadeOut: true,
          isGlow: true,
          isSmoke: false,
        });
      }
      if (fp.tickTimer >= 0.52) {
        fp.tickTimer = 0;
        this.terrain.carveCircle(fp.x, fp.y + 2, 5);
        for (const t of this.tanks) {
          if (t.alive && Math.hypot(t.x - fp.x, t.y - fp.y) < 30) {
            this.damageTank(t, 5, fp.ownerId, 'OGIEŃ');
          }
        }
      }
      if (fp.life > 0) next.push(fp);
    }
    this.firePools = next;
  }

  private spawnSupplyCrates(count: number, showBanner = true): void {
    if (this.activeCampaignLevel?.noDrops) return;
    for (let i = 0; i < count; i++) {
      if (this.crates.length >= 5) break;
      const roll = Math.random();
      const noHeal = Boolean(this.activeCampaignLevel?.noHealDrops);
      const type = noHeal
        ? roll < 0.28
          ? CrateType.ELITE
          : CrateType.AMMO
        : roll < 0.20
          ? CrateType.ELITE
          : roll < 0.48
            ? CrateType.REPAIR
            : CrateType.AMMO;
      const cx = 90 + Math.random() * (this.terrain.width - 180);
      this.crates.push({
        id: this.nextCrateId++,
        type,
        x: cx,
        y: -30 - i * 45,
        vy: 42,
        parachuteOpen: true,
        swayPhase: Math.random() * 6.28,
        alive: true,
      });
    }
    if (showBanner) this.showBanner('ZRZUT ZAOPATRZENIA!');
  }

  private updateCrates(dt: number): void {
    const next: Crate[] = [];
    for (const c of this.crates) {
      if (!c.alive) continue;
      const onGround = this.terrain.isSolidF(c.x, c.y + 11);
      if (onGround) {
        c.parachuteOpen = false;
        c.vy = 0;
      } else {
        if (c.parachuteOpen) {
          c.swayPhase += dt * 3.1;
          c.x = clamp(
            c.x + (this.wind * 0.42 + Math.sin(c.swayPhase) * 24) * dt,
            28,
            this.terrain.width - 28
          );
          c.vy = 62;
        } else {
          c.vy += this.gravity * 0.7 * dt;
        }
        c.y += c.vy * dt;
        if (c.y >= this.terrain.height - 10) {
          c.y = this.terrain.height - 10;
          c.parachuteOpen = false;
          c.vy = 0;
        }
      }
      for (const t of this.tanks) {
        if (t.alive && Math.hypot(t.x - c.x, t.y - 12 - c.y) < 30) {
          this.collectCrate(t, c);
          break;
        }
      }
      if (c.alive) next.push(c);
    }
    this.crates = next;
  }

  private checkCratePickup(t: Tank): void {
    for (const c of this.crates) {
      if (c.alive && Math.hypot(t.x - c.x, t.y - 12 - c.y) < 30) {
        this.collectCrate(t, c);
      }
    }
  }

  private collectCrate(t: Tank, c: Crate): void {
    if (!c.alive) return;
    c.alive = false;
    t.cratesCollected++;
    t.score += 120;
    this.sound.playPickup();
    const style = CRATE_STYLES[c.type];
    this.spawnBurst(c.x, c.y, 20, style.colorGlow, 145);
    switch (c.type) {
      case CrateType.AMMO: {
        const pool = [...NON_STARTER_WEAPONS];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = pool[i];
          pool[i] = pool[j];
          pool[j] = tmp;
        }
        const picks = pool.slice(0, 2);
        for (const w of picks) t.addAmmo(w.id, w.crateGrant);
        this.floatingTexts.push({
          x: t.x,
          y: t.y - 46,
          text: `+${picks[0].name}`,
          color: style.colorGlow,
          life: 1.8,
          maxLife: 1.8,
          scale: 0.95,
        });
        this.floatingTexts.push({
          x: t.x,
          y: t.y - 68,
          text: `+${picks[1].name}`,
          color: style.colorGlow,
          life: 1.8,
          maxLife: 1.8,
          scale: 0.95,
        });
        break;
      }
      case CrateType.REPAIR: {
        const heal = Math.min(35, t.maxHp - t.hp);
        t.hp += heal;
        const w = NON_STARTER_WEAPONS[Math.floor(Math.random() * NON_STARTER_WEAPONS.length)];
        t.addAmmo(w.id, 1);
        this.floatingTexts.push({
          x: t.x,
          y: t.y - 46,
          text: `+${heal} HP  +${w.name}`,
          color: rgb(120, 255, 140),
          life: 1.8,
          maxLife: 1.8,
          scale: 0.95,
        });
        break;
      }
      case CrateType.ELITE: {
        const w = ELITE_WEAPON_POOL[Math.floor(Math.random() * ELITE_WEAPON_POOL.length)];
        t.addAmmo(w.id, Math.max(1, w.crateGrant));
        this.floatingTexts.push({
          x: t.x,
          y: t.y - 50,
          text: `ELITA: +${w.name}!`,
          color: style.colorGlow,
          life: 2.0,
          maxLife: 2.0,
          scale: 1.1,
        });
        break;
      }
    }
  }

  private finishCampaign(won: boolean, reason?: string): void {
    const level = this.activeCampaignLevel;
    const player = this.tanks.find((t) => !t.isBot) ?? this.tanks[0];
    let stars = 0;
    if (won && level && player) {
      stars = 1;
      if (player.hp >= player.maxHp * 0.5) stars++;
      if (this.roundNumber <= level.parRounds) stars++;
      this.campaignProgress = recordCampaignVictory(
        level.id,
        stars,
        player.score,
        this.roundNumber
      );
      this.winner = player;
    } else {
      this.winner = this.tanks.find((t) => t.alive && t.isBot) ?? null;
    }
    this.campaignResult = {
      won,
      stars,
      reason,
      levelId: level?.id ?? 1,
    };
    this.screen = AppScreen.VICTORY;
    this.phase = TurnPhase.TURN_TRANSITION;
    this.weaponDrawerOpen = false;
    this.botPlan = null;
    if (!this.victorySoundPlayed) {
      this.victorySoundPlayed = true;
      if (won) {
        this.sound.playVictory();
        this.sound.setMusicMode('victory');
      } else {
        this.sound.playBoomBig();
        this.sound.setMusicMode('menu');
      }
    }
  }

  private checkWinOrNextTurn(): void {
    if (this.screen !== AppScreen.PLAYING) return;
    if (this.mode === GameMode.CAMPAIGN && this.activeCampaignLevel) {
      const player = this.tanks.find((t) => !t.isBot);
      const aliveBots = this.tanks.filter((t) => t.isBot && t.alive);
      if (!player || !player.alive) {
        this.finishCampaign(false, 'Czołg zniszczony!');
        return;
      }
      if (aliveBots.length === 0) {
        this.finishCampaign(true);
        return;
      }
      if (!player.hasAnyAmmo() && this.crates.length === 0) {
        this.finishCampaign(false, 'Brak amunicji!');
        return;
      }
      this.phase = TurnPhase.TURN_TRANSITION;
      this.transitionTimer = 0.65;
      return;
    }

    const aliveTanks = this.tanks.filter((t) => t.alive);
    if (aliveTanks.length <= 1) {
      this.winner = aliveTanks[0] ?? null;
      this.screen = AppScreen.VICTORY;
      this.phase = TurnPhase.TURN_TRANSITION;
      this.weaponDrawerOpen = false;
      this.botPlan = null;
      if (!this.victorySoundPlayed) {
        this.victorySoundPlayed = true;
        this.sound.playVictory();
        this.sound.setMusicMode('victory');
      }
      return;
    }
    this.phase = TurnPhase.TURN_TRANSITION;
    this.transitionTimer = 0.65;
  }

  private advanceToNextTank(): void {
    if (this.screen !== AppScreen.PLAYING) return;
    const aliveCount = this.tanks.filter((t) => t.alive).length;
    if (aliveCount <= 1 || this.tanks.length === 0) {
      this.checkWinOrNextTurn();
      return;
    }
    if (this.mode === GameMode.CAMPAIGN) {
      const player = this.tanks.find((t) => !t.isBot);
      const aliveBots = this.tanks.filter((t) => t.isBot && t.alive);
      if (!player || !player.alive || aliveBots.length === 0) {
        this.checkWinOrNextTurn();
        return;
      }
    }
    let nextIdx = (this.currentTankIndex + 1) % this.tanks.length;
    let guard = 0;
    while (!this.tanks[nextIdx].alive && guard < this.tanks.length + 1) {
      nextIdx = (nextIdx + 1) % this.tanks.length;
      guard++;
    }
    this.turnsInRound++;
    if (this.activeCampaignLevel?.windShiftEveryTurn) {
      this.rollWind();
    }
    if (this.turnsInRound >= aliveCount) {
      this.turnsInRound = 0;
      this.roundNumber++;
      if (
        this.activeCampaignLevel?.turnLimit != null &&
        this.roundNumber > this.activeCampaignLevel.turnLimit
      ) {
        this.finishCampaign(false, 'Przekroczono limit rund!');
        return;
      }
      if (!this.activeCampaignLevel?.windShiftEveryTurn) {
        this.rollWind();
      }
      const dropInt = this.activeCampaignLevel
        ? this.activeCampaignLevel.dropInterval
        : this.config.dropInterval;
      if (
        !this.activeCampaignLevel?.noDrops &&
        (this.roundNumber % dropInt === 0 || (this.roundNumber === 2 && this.crates.length === 0))
      ) {
        this.spawnSupplyCrates(this.tanks.length >= 4 ? 2 : 1);
      }
    }
    this.beginTurn(nextIdx);
  }

  private spawnBurst(x: number, y: number, count: number, color: RGBA, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.28318;
      const sp = (0.25 + Math.random() * 0.75) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.32 + Math.random() * 0.35,
        maxLife: 0.67,
        size: 2.5 + Math.random() * 4.5,
        color,
        gravityScale: 0.35,
        fadeOut: true,
        isGlow: true,
        isSmoke: false,
      });
    }
  }

  private addExplosionFx(
    weapon: WeaponId,
    x: number,
    y: number,
    radius: number,
    duration: number,
    colorA: RGBA,
    colorB: RGBA,
    isSub = false
  ): void {
    this.explosions.push({
      weapon,
      x,
      y,
      radius,
      life: duration,
      maxLife: duration,
      colorA,
      colorB,
      seed: Math.random() * 1000,
      isSub,
    });
  }

  private triggerFlash(color: RGBA, alpha: number): void {
    if (alpha > this.flashAlpha) {
      this.flashAlpha = Math.min(0.6, alpha);
      this.flashColor = color;
    }
  }

  private spawnShapedBurst(
    x: number,
    y: number,
    count: number,
    color: RGBA,
    speed: number,
    shape: ParticleShape,
    sizeMin: number,
    sizeMax: number,
    lifeMin: number,
    lifeMax: number,
    gravityScale: number,
    drag = 0.96
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.75) * speed;
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        gravityScale,
        fadeOut: true,
        isGlow: shape === 'spark' || shape === 'star' || shape === 'shard',
        isSmoke: shape === 'smoke',
        shape,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
        drag,
      });
    }
  }

  private spawnSmokePlume(
    x: number,
    y: number,
    count: number,
    color: RGBA,
    radiusSpread: number,
    riseSpeed: number,
    sizeMin: number,
    sizeMax: number
  ): void {
    for (let i = 0; i < count; i++) {
      const life = 0.65 + Math.random() * 0.55;
      this.particles.push({
        x: x + (Math.random() - 0.5) * radiusSpread * 2,
        y: y + (Math.random() - 0.5) * radiusSpread * 0.6,
        vx: (Math.random() - 0.5) * 32 + this.wind * 0.25,
        vy: -riseSpeed * (0.55 + Math.random() * 0.7),
        life,
        maxLife: life,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        gravityScale: -0.06,
        fadeOut: true,
        isGlow: false,
        isSmoke: true,
        shape: 'smoke',
        drag: 0.97,
      });
    }
  }

  private emitProjectileTrailParticle(p: Projectile, def: WeaponDef): void {
    const wid = p.weapon;
    if (wid === WeaponId.ACID_GLOB) {
      if (Math.random() < 0.72) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 4,
          y: p.y + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 24,
          vy: -15 - Math.random() * 20,
          life: 0.34,
          maxLife: 0.34,
          size: 2.5 + Math.random() * 2.8,
          color: def.colorPrimary,
          gravityScale: -0.1,
          fadeOut: true,
          isGlow: false,
          isSmoke: false,
          shape: 'bubble',
        });
      }
      return;
    }
    if (wid === WeaponId.CRYO_FREEZE) {
      if (Math.random() < 0.8) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 5,
          y: p.y + (Math.random() - 0.5) * 5,
          vx: (Math.random() - 0.5) * 26,
          vy: 12 + Math.random() * 18,
          life: 0.38,
          maxLife: 0.38,
          size: 3 + Math.random() * 2.6,
          color: Math.random() < 0.5 ? def.colorPrimary : def.colorSecondary,
          gravityScale: 0.12,
          fadeOut: true,
          isGlow: true,
          isSmoke: false,
          shape: 'shard',
          rotation: Math.random() * 6.28,
          spin: (Math.random() - 0.5) * 9,
        });
      }
      return;
    }
    if (wid === WeaponId.CHAOS_FIREWORK || wid === WeaponId.CHAOS_GRENADE) {
      const cols = [rgb(255, 80, 190), rgb(80, 255, 225), rgb(255, 232, 82), rgb(175, 110, 255)];
      if (Math.random() < 0.85) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 4,
          y: p.y + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          life: 0.34,
          maxLife: 0.34,
          size: 3.2 + Math.random() * 2.2,
          color: cols[Math.floor(Math.random() * cols.length)],
          gravityScale: 0.08,
          fadeOut: true,
          isGlow: true,
          isSmoke: false,
          shape: 'star',
          rotation: Math.random() * 6.28,
          spin: (Math.random() - 0.5) * 14,
        });
      }
      return;
    }
    if (wid === WeaponId.MINI_NUKE || wid === WeaponId.HEAVY_SHELL || wid === WeaponId.THERMOBARIC || wid === WeaponId.CARPET_STRIKE) {
      if (Math.random() < 0.8) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 4,
          y: p.y + (Math.random() - 0.5) * 4,
          vx: (Math.random() - 0.5) * 18,
          vy: -12 - Math.random() * 14,
          life: 0.42,
          maxLife: 0.42,
          size: wid === WeaponId.MINI_NUKE ? 5.6 : 4.2,
          color: Math.random() < 0.55 ? argb(150, 92, 82, 78) : def.colorPrimary,
          gravityScale: -0.04,
          fadeOut: true,
          isGlow: false,
          isSmoke: true,
          shape: 'smoke',
        });
      }
      return;
    }
    if (wid === WeaponId.METEOR_SHOWER || wid === WeaponId.VOLCANO_MAKER || wid === WeaponId.NAPALM) {
      if (Math.random() < 0.9) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 5,
          y: p.y + (Math.random() - 0.5) * 5,
          vx: -p.vx * 0.08 + (Math.random() - 0.5) * 28,
          vy: -20 - Math.random() * 35,
          life: 0.36,
          maxLife: 0.36,
          size: 3.4 + Math.random() * 3,
          color: Math.random() < 0.5 ? def.colorPrimary : def.colorSecondary,
          gravityScale: -0.1,
          fadeOut: true,
          isGlow: true,
          isSmoke: false,
          shape: 'spark',
        });
      }
      return;
    }
    if (wid === WeaponId.PLASMA_ORB || wid === WeaponId.TESLA_LIGHTNING || wid === WeaponId.TELEPORTER || wid === WeaponId.ARC_BOOMERANG) {
      if (Math.random() < 0.8) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 5,
          y: p.y + (Math.random() - 0.5) * 5,
          vx: (Math.random() - 0.5) * 32,
          vy: (Math.random() - 0.5) * 32,
          life: 0.24,
          maxLife: 0.24,
          size: 2.8 + Math.random() * 2,
          color: Math.random() < 0.45 ? def.colorSecondary : def.colorPrimary,
          gravityScale: 0,
          fadeOut: true,
          isGlow: true,
          isSmoke: false,
          shape: wid === WeaponId.TELEPORTER ? 'star' : 'spark',
        });
      }
      return;
    }
    if (wid === WeaponId.HOMING_MISSILE) {
      if (Math.random() < 0.9) {
        this.particles.push({
          x: p.x,
          y: p.y,
          vx: -p.vx * 0.1 + (Math.random() - 0.5) * 18,
          vy: -p.vy * 0.1 + (Math.random() - 0.5) * 18,
          life: 0.4,
          maxLife: 0.4,
          size: 4,
          color: Math.random() < 0.45 ? rgb(255, 210, 92) : argb(145, 210, 212, 222),
          gravityScale: -0.05,
          fadeOut: true,
          isGlow: false,
          isSmoke: true,
          shape: 'smoke',
        });
      }
      return;
    }
    if (Math.random() < 0.65) {
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 18,
        vy: (Math.random() - 0.5) * 18,
        life: 0.28,
        maxLife: 0.28,
        size: 3,
        color: def.colorPrimary,
        gravityScale: 0.02,
        fadeOut: true,
        isGlow: true,
        isSmoke: false,
        shape: 'circle',
      });
    }
  }

  private emitWeaponDetonationParticles(p: Projectile, def: WeaponDef): void {
    const x = p.x;
    const y = p.y;
    switch (p.weapon) {
      case WeaponId.SHRAPNEL_RAIN:
        this.spawnShapedBurst(x, y, 10, rgb(235, 244, 255), 185, 'spark', 2, 3.6, 0.22, 0.42, 0.55, 0.94);
        break;
      case WeaponId.CHAOS_FIREWORK: {
        const cols = [rgb(255, 80, 180), rgb(80, 255, 220), rgb(255, 230, 80), rgb(160, 110, 255)];
        for (let i = 0; i < 4; i++) {
          this.spawnShapedBurst(x, y, 4, cols[i], 145, 'star', 2.8, 4.8, 0.35, 0.65, 0.2, 0.94);
        }
        break;
      }
      case WeaponId.HEAVY_SHELL:
        this.spawnSmokePlume(x, y - 10, 12, argb(180, 62, 54, 52), 26, 72, 10, 19);
        this.spawnShapedBurst(x, y, 18, rgb(255, 192, 68), 240, 'spark', 2.6, 4.5, 0.3, 0.6, 0.55, 0.94);
        break;
      case WeaponId.CARPET_STRIKE:
        this.spawnSmokePlume(x, y - 6, 6, argb(165, 58, 56, 62), 14, 52, 7, 13);
        break;
      case WeaponId.PLASMA_ORB:
        this.spawnShapedBurst(x, y, 18, def.colorPrimary, 195, 'spark', 2.5, 4.4, 0.28, 0.52, 0.05, 0.92);
        this.spawnShapedBurst(x, y, 10, def.colorSecondary, 140, 'star', 2.8, 4.8, 0.26, 0.48, 0, 0.93);
        this.triggerFlash(def.colorPrimary, 0.14);
        break;
      case WeaponId.GROUND_DRILLER:
        this.spawnShapedBurst(x, y - 8, 18, this.activeBiome.dirtMain, 220, 'debris', 3.5, 6.8, 0.5, 0.92, 1.05, 0.98);
        this.spawnSmokePlume(x, y - 12, 9, argb(155, 138, 114, 88), 18, 68, 9, 16);
        break;
      case WeaponId.IRON_ROLLER:
        this.spawnShapedBurst(x, y, 18, rgb(255, 226, 138), 210, 'spark', 2.2, 4, 0.28, 0.52, 0.65, 0.94);
        this.spawnSmokePlume(x, y - 6, 6, argb(145, 165, 168, 178), 16, 42, 7, 13);
        break;
      case WeaponId.ARC_BOOMERANG:
        this.spawnShapedBurst(x, y, 14, def.colorPrimary, 165, 'spark', 2.4, 4, 0.24, 0.42, 0.1, 0.93);
        break;
      case WeaponId.HOMING_MISSILE:
        this.spawnSmokePlume(x, y - 6, 7, argb(165, 76, 68, 68), 16, 48, 8, 14);
        this.spawnShapedBurst(x, y, 14, rgb(255, 200, 72), 185, 'spark', 2.4, 4.2, 0.25, 0.45, 0.35, 0.94);
        break;
      case WeaponId.LIGHT_MORTAR:
        this.spawnSmokePlume(x, y - 5, 5, argb(135, 185, 208, 232), 10, 34, 6, 10);
        break;
      case WeaponId.STANDARD:
      case WeaponId.TRIPLE_BURST:
      case WeaponId.CLUSTER_BOMB:
      case WeaponId.BOUNCY_BALL:
      case WeaponId.FROG_HOPPER:
        this.spawnSmokePlume(x, y - 6, 5, argb(145, 92, 84, 82), 12, 38, 6, 12);
        break;
      default:
        break;
    }
  }

  private updateEffects(dt: number): void {
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.45);
    }

    const nextParticles: Particle[] = [];
    for (const p of this.particles) {
      p.life -= dt;
      if (p.life <= 0) continue;
      if (p.drag !== undefined) {
        const d = Math.pow(p.drag, dt * 60);
        p.vx *= d;
        p.vy *= d;
      }
      p.vy += this.gravity * p.gravityScale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.spin !== undefined) {
        p.rotation = (p.rotation ?? 0) + p.spin * dt;
      }
      nextParticles.push(p);
    }
    this.particles = nextParticles;

    const nextSw: Shockwave[] = [];
    for (const s of this.shockwaves) {
      s.life -= dt;
      if (s.life <= 0) continue;
      const t = 1 - s.life / s.maxLife;
      s.radius = s.maxRadius * (1 - (1 - t) * (1 - t));
      nextSw.push(s);
    }
    this.shockwaves = nextSw;

    this.explosions = this.explosions.filter((e) => {
      e.life -= dt;
      return e.life > 0;
    });

    this.beams = this.beams.filter((b) => {
      b.life -= dt;
      return b.life > 0;
    });
    this.lightnings = this.lightnings.filter((l) => {
      l.life -= dt;
      return l.life > 0;
    });

    const nextFt: FloatingText[] = [];
    for (const f of this.floatingTexts) {
      f.life -= dt;
      f.y -= 36 * dt;
      if (f.life > 0) nextFt.push(f);
    }
    this.floatingTexts = nextFt;

    this.muzzleBlasts = this.muzzleBlasts.filter((m) => {
      m.life -= dt;
      return m.life > 0;
    });
  }

  release(): void {
    if (this.terrain) this.terrain.recycle();
  }
}
