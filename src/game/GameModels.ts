import { RGBA, rgb } from './color';

export enum AppScreen {
  MENU = 'MENU',
  PLAYING = 'PLAYING',
  VICTORY = 'VICTORY',
}

export enum GameMode {
  FREE_PLAY = 'FREE_PLAY',
  CAMPAIGN = 'CAMPAIGN',
}

export enum TurnPhase {
  AIMING = 'AIMING',
  BOT_THINKING = 'BOT_THINKING',
  RESOLVING = 'RESOLVING',
  TURN_TRANSITION = 'TURN_TRANSITION',
}

export enum Difficulty {
  EASY = 'EASY',
  NORMAL = 'NORMAL',
  SNIPER = 'SNIPER',
}

export interface DifficultySpec {
  id: Difficulty;
  label: string;
  angleSigma: number;
  powerSigma: number;
  useSmartWeapon: boolean;
}

export const DIFFICULTIES: DifficultySpec[] = [
  { id: Difficulty.EASY, label: 'Łatwy', angleSigma: 8.5, powerSigma: 11.5, useSmartWeapon: false },
  { id: Difficulty.NORMAL, label: 'Normalny', angleSigma: 3.6, powerSigma: 5.2, useSmartWeapon: true },
  { id: Difficulty.SNIPER, label: 'Snajper', angleSigma: 1.1, powerSigma: 1.8, useSmartWeapon: true },
];

export function getDifficultySpec(d: Difficulty): DifficultySpec {
  return DIFFICULTIES.find((s) => s.id === d) ?? DIFFICULTIES[1];
}

export enum MapSize {
  SMALL = 'SMALL',
  MEDIUM = 'MEDIUM',
  LARGE = 'LARGE',
  HUGE = 'HUGE',
}

export interface MapSizeSpec {
  id: MapSize;
  label: string;
  worldW: number;
  worldH: number;
}

export const MAP_SIZES: MapSizeSpec[] = [
  { id: MapSize.SMALL, label: 'Mała', worldW: 1400, worldH: 720 },
  { id: MapSize.MEDIUM, label: 'Średnia', worldW: 2000, worldH: 800 },
  { id: MapSize.LARGE, label: 'Duża', worldW: 2800, worldH: 900 },
  { id: MapSize.HUGE, label: 'Gigantyczna', worldW: 3600, worldH: 1000 },
];

export function getMapSizeSpec(m: MapSize): MapSizeSpec {
  return MAP_SIZES.find((s) => s.id === m) ?? MAP_SIZES[1];
}

export enum WindMode {
  NONE = 'NONE',
  NORMAL = 'NORMAL',
  STRONG = 'STRONG',
}

export interface WindModeSpec {
  id: WindMode;
  label: string;
  maxWind: number;
}

export const WIND_MODES: WindModeSpec[] = [
  { id: WindMode.NONE, label: 'Brak', maxWind: 0 },
  { id: WindMode.NORMAL, label: 'Zmienny', maxWind: 55 },
  { id: WindMode.STRONG, label: 'Wichura', maxWind: 110 },
];

export function getWindModeSpec(w: WindMode): WindModeSpec {
  return WIND_MODES.find((s) => s.id === w) ?? WIND_MODES[1];
}

export enum ArsenalMode {
  CLASSIC = 'CLASSIC',
  SANDBOX = 'SANDBOX',
}

export function getArsenalLabel(mode: ArsenalMode): string {
  return mode === ArsenalMode.CLASSIC ? '2 start + zrzuty' : 'Wszystkie 30';
}

export enum BiomeId {
  NIGHT_VALLEY = 'NIGHT_VALLEY',
  DESERT_CANYON = 'DESERT_CANYON',
  ARCTIC_FRONT = 'ARCTIC_FRONT',
  VOLCANO = 'VOLCANO',
}

export interface BiomeTheme {
  id: BiomeId;
  label: string;
  skyTop: RGBA;
  skyMid: RGBA;
  skyBottom: RGBA;
  hillFar: RGBA;
  hillNear: RGBA;
  grassTop: RGBA;
  grassEdge: RGBA;
  dirtMain: RGBA;
  dirtBand: RGBA;
  bedrock: RGBA;
  accentGlow: RGBA;
  hasAurora: boolean;
  hasStars: boolean;
  hasEmbers: boolean;
  hasSnow: boolean;
}

export const BIOME_THEMES: BiomeTheme[] = [
  {
    id: BiomeId.NIGHT_VALLEY,
    label: 'Nocna Dolina',
    skyTop: rgb(6, 5, 18),
    skyMid: rgb(29, 10, 56),
    skyBottom: rgb(92, 24, 128),
    hillFar: rgb(34, 17, 64),
    hillNear: rgb(20, 22, 46),
    grassTop: rgb(92, 224, 96),
    grassEdge: rgb(42, 162, 58),
    dirtMain: rgb(112, 72, 42),
    dirtBand: rgb(86, 54, 32),
    bedrock: rgb(52, 34, 24),
    accentGlow: rgb(190, 90, 255),
    hasAurora: false,
    hasStars: true,
    hasEmbers: false,
    hasSnow: false,
  },
  {
    id: BiomeId.DESERT_CANYON,
    label: 'Kanion',
    skyTop: rgb(26, 20, 58),
    skyMid: rgb(176, 74, 52),
    skyBottom: rgb(248, 186, 98),
    hillFar: rgb(154, 72, 54),
    hillNear: rgb(118, 52, 38),
    grassTop: rgb(245, 206, 122),
    grassEdge: rgb(214, 146, 74),
    dirtMain: rgb(168, 92, 48),
    dirtBand: rgb(122, 58, 34),
    bedrock: rgb(72, 36, 30),
    accentGlow: rgb(255, 190, 80),
    hasAurora: false,
    hasStars: false,
    hasEmbers: false,
    hasSnow: false,
  },
  {
    id: BiomeId.ARCTIC_FRONT,
    label: 'Arktyka',
    skyTop: rgb(4, 18, 32),
    skyMid: rgb(10, 48, 72),
    skyBottom: rgb(32, 108, 134),
    hillFar: rgb(28, 66, 92),
    hillNear: rgb(22, 48, 72),
    grassTop: rgb(235, 248, 255),
    grassEdge: rgb(166, 218, 245),
    dirtMain: rgb(88, 142, 180),
    dirtBand: rgb(52, 92, 132),
    bedrock: rgb(28, 48, 78),
    accentGlow: rgb(80, 255, 210),
    hasAurora: true,
    hasStars: true,
    hasEmbers: false,
    hasSnow: true,
  },
  {
    id: BiomeId.VOLCANO,
    label: 'Kaldera',
    skyTop: rgb(14, 6, 10),
    skyMid: rgb(68, 16, 18),
    skyBottom: rgb(184, 52, 22),
    hillFar: rgb(54, 18, 18),
    hillNear: rgb(34, 14, 16),
    grassTop: rgb(138, 118, 112),
    grassEdge: rgb(255, 110, 32),
    dirtMain: rgb(66, 48, 46),
    dirtBand: rgb(42, 28, 30),
    bedrock: rgb(168, 42, 16),
    accentGlow: rgb(255, 120, 40),
    hasAurora: false,
    hasStars: false,
    hasEmbers: true,
    hasSnow: false,
  },
];

export enum CrateType {
  AMMO = 'AMMO',
  REPAIR = 'REPAIR',
  ELITE = 'ELITE',
}

export interface CrateStyle {
  label: string;
  colorMain: RGBA;
  colorGlow: RGBA;
}

export const CRATE_STYLES: Record<CrateType, CrateStyle> = {
  [CrateType.AMMO]: {
    label: 'AMUNICJA',
    colorMain: rgb(235, 192, 58),
    colorGlow: rgb(255, 225, 95),
  },
  [CrateType.REPAIR]: {
    label: 'NAPRAWA',
    colorMain: rgb(225, 68, 74),
    colorGlow: rgb(255, 110, 115),
  },
  [CrateType.ELITE]: {
    label: 'ELITARNA',
    colorMain: rgb(168, 88, 255),
    colorGlow: rgb(215, 145, 255),
  },
};

export interface GameConfig {
  humanPlayers: number;
  botPlayers: number;
  difficulty: Difficulty;
  mapSize: MapSize;
  biomeIndex: number; // 0..3 = specific, 4 = random
  windMode: WindMode;
  dropInterval: number;
  arsenalMode: ArsenalMode;
}

export function createDefaultConfig(): GameConfig {
  return {
    humanPlayers: 1,
    botPlayers: 2,
    difficulty: Difficulty.NORMAL,
    mapSize: MapSize.MEDIUM,
    biomeIndex: 0,
    windMode: WindMode.NORMAL,
    dropInterval: 3,
    arsenalMode: ArsenalMode.CLASSIC,
  };
}

export const TANK_PALETTES: [RGBA, RGBA, RGBA][] = [
  [rgb(66, 168, 255), rgb(32, 92, 190), rgb(175, 225, 255)], // Blue
  [rgb(255, 86, 86), rgb(178, 34, 42), rgb(255, 190, 190)], // Red
  [rgb(72, 228, 128), rgb(26, 134, 68), rgb(190, 255, 210)], // Emerald
  [rgb(255, 200, 62), rgb(184, 120, 18), rgb(255, 240, 175)], // Gold
  [rgb(192, 108, 255), rgb(108, 42, 182), rgb(232, 195, 255)], // Violet
  [rgb(52, 232, 224), rgb(20, 128, 138), rgb(188, 255, 250)], // Cyan
];

export enum WeaponCategory {
  STARTER = 'STARTER',
  CLUSTER = 'CLUSTER',
  HEAVY = 'HEAVY',
  TACTICAL = 'TACTICAL',
  ENERGY = 'ENERGY',
  ELEMENTAL = 'ELEMENTAL',
}

export enum WeaponId {
  STANDARD = 'STANDARD',
  LIGHT_MORTAR = 'LIGHT_MORTAR',
  CLUSTER_BOMB = 'CLUSTER_BOMB',
  TRIPLE_BURST = 'TRIPLE_BURST',
  RUSSIAN_DOLL = 'RUSSIAN_DOLL',
  SHRAPNEL_RAIN = 'SHRAPNEL_RAIN',
  CHAOS_FIREWORK = 'CHAOS_FIREWORK',
  CARPET_STRIKE = 'CARPET_STRIKE',
  HEAVY_SHELL = 'HEAVY_SHELL',
  MINI_NUKE = 'MINI_NUKE',
  THERMOBARIC = 'THERMOBARIC',
  SEISMIC_QUAKE = 'SEISMIC_QUAKE',
  BLACK_HOLE = 'BLACK_HOLE',
  BOUNCY_BALL = 'BOUNCY_BALL',
  IRON_ROLLER = 'IRON_ROLLER',
  GROUND_DRILLER = 'GROUND_DRILLER',
  FROG_HOPPER = 'FROG_HOPPER',
  ARC_BOOMERANG = 'ARC_BOOMERANG',
  ORBITAL_LASER = 'ORBITAL_LASER',
  TESLA_LIGHTNING = 'TESLA_LIGHTNING',
  METEOR_SHOWER = 'METEOR_SHOWER',
  PLASMA_ORB = 'PLASMA_ORB',
  ACID_GLOB = 'ACID_GLOB',
  NAPALM = 'NAPALM',
  CRYO_FREEZE = 'CRYO_FREEZE',
  DIRT_BUILDER = 'DIRT_BUILDER',
  HOMING_MISSILE = 'HOMING_MISSILE',
  VOLCANO_MAKER = 'VOLCANO_MAKER',
  TELEPORTER = 'TELEPORTER',
  CHAOS_GRENADE = 'CHAOS_GRENADE',
}

export class Tank {
  readonly id: number;
  readonly name: string;
  readonly isBot: boolean;
  readonly colorLight: RGBA;
  readonly colorDark: RGBA;
  readonly colorTrim: RGBA;

  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  tiltAngle = 0;
  hp = 100;
  maxHp = 100;
  alive = true;
  angleDeg = 45;
  power = 55;
  moveFuel = 96;
  maxMoveFuel = 96;
  frozenTurns = 0;
  recoil = 0;
  muzzleFlash = 0;
  damageDealt = 0;
  shotsFired = 0;
  directHits = 0;
  cratesCollected = 0;
  kills = 0;
  score = 0;
  selectedWeapon: WeaponId = WeaponId.STANDARD;
  readonly ammo: Map<WeaponId, number> = new Map();
  wheelPhase = 0;
  falling = false;
  fallStartY = 0;

  constructor(
    id: number,
    name: string,
    isBot: boolean,
    colorLight: RGBA,
    colorDark: RGBA,
    colorTrim: RGBA,
    maxHp = 100
  ) {
    this.id = id;
    this.name = name;
    this.isBot = isBot;
    this.colorLight = colorLight;
    this.colorDark = colorDark;
    this.colorTrim = colorTrim;
    this.maxHp = maxHp;
    this.hp = maxHp;
  }

  hasAmmo(id: WeaponId): boolean {
    const count = this.ammo.get(id) ?? 0;
    return count === -1 || count > 0;
  }

  hasAnyAmmo(): boolean {
    for (const count of this.ammo.values()) {
      if (count === -1 || count > 0) return true;
    }
    return false;
  }

  firstAvailableWeapon(): WeaponId | null {
    for (const [id, count] of this.ammo.entries()) {
      if (count === -1 || count > 0) return id;
    }
    return null;
  }

  consumeAmmo(id: WeaponId): void {
    const count = this.ammo.get(id);
    if (count === undefined) return;
    if (count > 0) {
      const next = count - 1;
      if (next <= 0) {
        this.ammo.delete(id);
        this.selectedWeapon = this.firstAvailableWeapon() ?? WeaponId.STANDARD;
      } else {
        this.ammo.set(id, next);
      }
    }
  }

  addAmmo(id: WeaponId, amount: number): void {
    const cur = this.ammo.get(id) ?? 0;
    if (cur === -1) return;
    this.ammo.set(id, cur + amount);
  }
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Crate {
  id: number;
  type: CrateType;
  x: number;
  y: number;
  vy: number;
  parachuteOpen: boolean;
  swayPhase: number;
  alive: boolean;
}

export type ParticleShape =
  | 'circle'
  | 'spark'
  | 'shard'
  | 'ring'
  | 'bubble'
  | 'smoke'
  | 'star'
  | 'debris';

export interface Projectile {
  ownerId: number;
  weapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  isSub: boolean;
  age: number;
  maxAge: number;
  bouncesLeft: number;
  subTimer: number;
  splitDone: boolean;
  drilling: boolean;
  drillDistance: number;
  rolling: boolean;
  alive: boolean;
  generation: number;
  radius: number;
  trail: Point2D[];
  spinAngle?: number;
  targetTankId?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: RGBA;
  gravityScale: number;
  fadeOut: boolean;
  isGlow: boolean;
  isSmoke: boolean;
  shape?: ParticleShape;
  rotation?: number;
  spin?: number;
  drag?: number;
}

export interface ExplosionEffect {
  weapon: WeaponId;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  colorA: RGBA;
  colorB: RGBA;
  seed: number;
  isSub: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: RGBA;
  strokeWidth: number;
}

export interface BeamEffect {
  x: number;
  topY: number;
  bottomY: number;
  life: number;
  maxLife: number;
  width: number;
  color: RGBA;
}

export interface LightningArc {
  points: Point2D[];
  life: number;
  maxLife: number;
  color: RGBA;
}

export interface BlackHoleEffect {
  ownerId: number;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  carved: boolean;
}

export interface FirePool {
  ownerId: number;
  x: number;
  y: number;
  vx: number;
  life: number;
  maxLife: number;
  tickTimer: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: RGBA;
  life: number;
  maxLife: number;
  scale: number;
}

export interface MuzzleBlast {
  x: number;
  y: number;
  angleRad: number;
  life: number;
  maxLife: number;
  scale: number;
  colorCore: RGBA;
  colorOuter: RGBA;
}
