import { Difficulty, MapSize, WeaponId, WindMode } from './GameModels';

export interface CampaignLevel {
  id: number; // 1..50
  act: number; // 1..5
  title: string;
  biomeIndex: number; // 0..3
  mapSize: MapSize;
  windMode: WindMode;
  difficulty: Difficulty;
  botCount: number;
  botHp: number;
  bossName?: string;
  bossHp?: number;
  playerHp: number;
  playerMoveFuel: number;
  dropInterval: number;
  noDrops: boolean;
  noHealDrops: boolean;
  noAimPreview: boolean;
  windShiftEveryTurn: boolean;
  gravityScale: number; // 1.0 = normal, 0.78 = low, 1.28 = high
  turnLimit: number | null; // null = unlimited
  parRounds: number; // for 3rd star bonus
  ammo: Partial<Record<WeaponId, number>>; // -1 = infinite
  modifiers: string[]; // crisp Polish summary tags
}

export interface CampaignLevelRecord {
  stars: number; // 1..3
  bestScore: number;
  bestRounds: number;
}

export interface CampaignProgress {
  unlockedLevel: number; // 1..50
  completed: Record<number, CampaignLevelRecord>;
}

const STORAGE_KEY = 'iron_volley_campaign_v1';

export const ACT_NAMES: string[] = [
  'Akt I: Dolina Rekrutów',
  'Akt II: Kanion Wichrów',
  'Akt III: Lodowy Front',
  'Akt IV: Serce Kaldery',
  'Akt V: Żelazna Cytadela',
];

export function loadCampaignProgress(): CampaignProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { unlockedLevel: 1, completed: {} };
    const parsed = JSON.parse(raw) as Partial<CampaignProgress>;
    const unlocked =
      typeof parsed.unlockedLevel === 'number' && parsed.unlockedLevel >= 1
        ? Math.min(50, Math.floor(parsed.unlockedLevel))
        : 1;
    const completed =
      parsed.completed && typeof parsed.completed === 'object' ? parsed.completed : {};
    return { unlockedLevel: unlocked, completed };
  } catch {
    return { unlockedLevel: 1, completed: {} };
  }
}

export function saveCampaignProgress(progress: CampaignProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordCampaignVictory(
  levelId: number,
  stars: number,
  score: number,
  rounds: number
): CampaignProgress {
  const prog = loadCampaignProgress();
  const clampedStars = Math.max(1, Math.min(3, stars));
  const prev = prog.completed[levelId];
  prog.completed[levelId] = {
    stars: prev ? Math.max(prev.stars, clampedStars) : clampedStars,
    bestScore: prev ? Math.max(prev.bestScore, score) : score,
    bestRounds: prev ? Math.min(prev.bestRounds, rounds) : rounds,
  };
  if (levelId >= prog.unlockedLevel && levelId < 50) {
    prog.unlockedLevel = levelId + 1;
  }
  saveCampaignProgress(prog);
  return prog;
}

export function countTotalStars(progress: CampaignProgress): number {
  let total = 0;
  for (const key of Object.keys(progress.completed)) {
    total += progress.completed[Number(key)]?.stars ?? 0;
  }
  return total;
}

export function countCompletedLevels(progress: CampaignProgress): number {
  return Object.keys(progress.completed).length;
}

function buildAmmoPack(
  preset:
    | 'STARTER_INF'
    | 'LIMITED_STD'
    | 'CLUSTER'
    | 'HEAVY'
    | 'TACTICAL'
    | 'ENERGY'
    | 'ELEMENTAL'
    | 'SCARCE_MIX'
    | 'BOSS_ARSENAL',
  tier: number // 0..4
): Partial<Record<WeaponId, number>> {
  switch (preset) {
    case 'STARTER_INF':
      return {
        [WeaponId.STANDARD]: -1,
        [WeaponId.LIGHT_MORTAR]: -1,
      };
    case 'LIMITED_STD': {
      const std = Math.max(4, 10 - tier);
      const mor = Math.max(2, 6 - tier);
      return {
        [WeaponId.STANDARD]: std,
        [WeaponId.LIGHT_MORTAR]: mor,
        [WeaponId.HEAVY_SHELL]: tier >= 1 ? 2 : 1,
      };
    }
    case 'CLUSTER':
      return {
        [WeaponId.STANDARD]: 4,
        [WeaponId.CLUSTER_BOMB]: 3 + Math.min(2, tier),
        [WeaponId.TRIPLE_BURST]: 3,
        [WeaponId.SHRAPNEL_RAIN]: tier >= 1 ? 2 : 1,
        [WeaponId.RUSSIAN_DOLL]: tier >= 2 ? 2 : 1,
        [WeaponId.CARPET_STRIKE]: tier >= 3 ? 2 : 1,
      };
    case 'HEAVY':
      return {
        [WeaponId.LIGHT_MORTAR]: 3,
        [WeaponId.HEAVY_SHELL]: 4 + Math.min(2, tier),
        [WeaponId.THERMOBARIC]: 2 + (tier >= 2 ? 1 : 0),
        [WeaponId.SEISMIC_QUAKE]: 2,
        [WeaponId.MINI_NUKE]: tier >= 2 ? 1 : 0,
      };
    case 'TACTICAL':
      return {
        [WeaponId.STANDARD]: 3,
        [WeaponId.BOUNCY_BALL]: 4,
        [WeaponId.IRON_ROLLER]: 3,
        [WeaponId.GROUND_DRILLER]: 3 + (tier >= 2 ? 1 : 0),
        [WeaponId.FROG_HOPPER]: 2,
        [WeaponId.ARC_BOOMERANG]: 3,
        [WeaponId.TELEPORTER]: 2,
      };
    case 'ENERGY':
      return {
        [WeaponId.LIGHT_MORTAR]: 2,
        [WeaponId.PLASMA_ORB]: 4,
        [WeaponId.TESLA_LIGHTNING]: 3,
        [WeaponId.ACID_GLOB]: 3,
        [WeaponId.ORBITAL_LASER]: tier >= 2 ? 2 : 1,
        [WeaponId.METEOR_SHOWER]: tier >= 3 ? 2 : 1,
      };
    case 'ELEMENTAL':
      return {
        [WeaponId.STANDARD]: 3,
        [WeaponId.NAPALM]: 3,
        [WeaponId.CRYO_FREEZE]: 3,
        [WeaponId.DIRT_BUILDER]: 3,
        [WeaponId.HOMING_MISSILE]: 3,
        [WeaponId.VOLCANO_MAKER]: 2,
      };
    case 'SCARCE_MIX':
      return {
        [WeaponId.LIGHT_MORTAR]: 3,
        [WeaponId.HEAVY_SHELL]: 2,
        [WeaponId.CLUSTER_BOMB]: 2,
        [WeaponId.GROUND_DRILLER]: 2,
        [WeaponId.PLASMA_ORB]: 2,
        [WeaponId.HOMING_MISSILE]: 1,
      };
    case 'BOSS_ARSENAL':
      return {
        [WeaponId.STANDARD]: 6,
        [WeaponId.HEAVY_SHELL]: 4,
        [WeaponId.CLUSTER_BOMB]: 3,
        [WeaponId.ORBITAL_LASER]: 2,
        [WeaponId.MINI_NUKE]: tier >= 2 ? 2 : 1,
        [WeaponId.BLACK_HOLE]: tier >= 3 ? 2 : 1,
        [WeaponId.CHAOS_GRENADE]: tier >= 4 ? 2 : 1,
        [WeaponId.TESLA_LIGHTNING]: 2,
        [WeaponId.HOMING_MISSILE]: 2,
      };
  }
}

interface LevelBlueprint {
  title: string;
  preset:
    | 'STARTER_INF'
    | 'LIMITED_STD'
    | 'CLUSTER'
    | 'HEAVY'
    | 'TACTICAL'
    | 'ENERGY'
    | 'ELEMENTAL'
    | 'SCARCE_MIX'
    | 'BOSS_ARSENAL';
  botCount: number;
  botHp: number;
  bossName?: string;
  bossHp?: number;
  playerHp?: number;
  moveFuel?: number;
  wind?: WindMode;
  difficulty?: Difficulty;
  mapSize?: MapSize;
  biome?: number;
  noDrops?: boolean;
  noHealDrops?: boolean;
  noAimPreview?: boolean;
  windShiftEveryTurn?: boolean;
  gravityScale?: number;
  turnLimit?: number | null;
}

const BLUEPRINTS: LevelBlueprint[] = [
  // === AKT I: DOLINA REKRUTÓW (1-10) ===
  { title: 'Pierwszy Strzał', preset: 'STARTER_INF', botCount: 1, botHp: 60, wind: WindMode.NONE, difficulty: Difficulty.EASY, mapSize: MapSize.SMALL },
  { title: 'Lekki Wietrzyk', preset: 'STARTER_INF', botCount: 1, botHp: 80, wind: WindMode.NORMAL, difficulty: Difficulty.EASY, mapSize: MapSize.SMALL },
  { title: 'Oszczędzaj Pociski', preset: 'LIMITED_STD', botCount: 1, botHp: 90, wind: WindMode.NONE, difficulty: Difficulty.EASY, mapSize: MapSize.SMALL, noDrops: true },
  { title: 'Podwójny Patrol', preset: 'CLUSTER', botCount: 2, botHp: 70, wind: WindMode.NORMAL, difficulty: Difficulty.EASY, mapSize: MapSize.SMALL },
  { title: 'Zasypane Wzgórza', preset: 'TACTICAL', botCount: 2, botHp: 80, wind: WindMode.NONE, difficulty: Difficulty.EASY, mapSize: MapSize.MEDIUM },
  { title: 'Bez Zrzutów', preset: 'LIMITED_STD', botCount: 2, botHp: 85, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noDrops: true },
  { title: 'Szybka Akcja', preset: 'HEAVY', botCount: 2, botHp: 80, wind: WindMode.NORMAL, difficulty: Difficulty.EASY, mapSize: MapSize.SMALL, turnLimit: 7 },
  { title: 'Okopany Strzelec', preset: 'TACTICAL', botCount: 2, botHp: 95, moveFuel: 0, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Nocna Zasadzka', preset: 'SCARCE_MIX', botCount: 3, botHp: 75, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noHealDrops: true },
  { title: 'Strażnik Doliny', preset: 'BOSS_ARSENAL', botCount: 2, botHp: 75, bossName: 'STALOWY ŻNIWIARZ', bossHp: 150, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noHealDrops: true },

  // === AKT II: KANION WICHRÓW (11-20) ===
  { title: 'Pustynna Bryza', preset: 'CLUSTER', botCount: 2, botHp: 90, wind: WindMode.STRONG, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Kret w Kanionie', preset: 'TACTICAL', botCount: 2, botHp: 95, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noDrops: true },
  { title: 'Zmienny Kierunek', preset: 'LIMITED_STD', botCount: 2, botHp: 90, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Rzadkie Zrzuty', preset: 'ELEMENTAL', botCount: 3, botHp: 85, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noHealDrops: true },
  { title: 'Złomowisko', preset: 'HEAVY', botCount: 3, botHp: 95, wind: WindMode.STRONG, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE, turnLimit: 10 },
  { title: 'Bunkier Piaskowy', preset: 'CLUSTER', botCount: 2, botHp: 105, moveFuel: 0, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noDrops: true },
  { title: 'Uszkodzony Pancerz', preset: 'ENERGY', botCount: 2, botHp: 95, playerHp: 70, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noHealDrops: true },
  { title: 'Burza Piaskowa', preset: 'SCARCE_MIX', botCount: 3, botHp: 95, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE },
  { title: 'Bez Celownika', preset: 'LIMITED_STD', botCount: 2, botHp: 95, wind: WindMode.NORMAL, noAimPreview: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Pan Kanionu', preset: 'BOSS_ARSENAL', botCount: 3, botHp: 85, bossName: 'PUSTYNNY BARON', bossHp: 190, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE, noHealDrops: true },

  // === AKT III: LODOWY FRONT (21-30) ===
  { title: 'Lekka Grawitacja', preset: 'ENERGY', botCount: 2, botHp: 100, gravityScale: 0.78, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Śliski Lód', preset: 'ELEMENTAL', botCount: 3, botHp: 95, moveFuel: 48, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Ciężka Zima', preset: 'HEAVY', botCount: 2, botHp: 110, gravityScale: 1.25, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noDrops: true },
  { title: 'Polarny Snajper', preset: 'LIMITED_STD', botCount: 2, botHp: 95, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.MEDIUM },
  { title: 'Zorza Elektryczna', preset: 'ENERGY', botCount: 3, botHp: 100, wind: WindMode.NORMAL, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE, noHealDrops: true },
  { title: 'Biały Błysk', preset: 'CLUSTER', botCount: 3, botHp: 95, noAimPreview: true, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, turnLimit: 9 },
  { title: 'Lodowa Pułapka', preset: 'TACTICAL', botCount: 3, botHp: 105, moveFuel: 0, noDrops: true, wind: WindMode.STRONG, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Mroźne Braki', preset: 'SCARCE_MIX', botCount: 3, botHp: 100, playerHp: 75, noDrops: true, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE },
  { title: 'Księżycowa Arktyka', preset: 'ENERGY', botCount: 3, botHp: 110, gravityScale: 0.72, noAimPreview: true, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE },
  { title: 'Lodowy Tytan', preset: 'BOSS_ARSENAL', botCount: 3, botHp: 95, bossName: 'FROSTBREAKER', bossHp: 230, gravityScale: 0.85, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE, noDrops: true },

  // === AKT IV: SERCE KALDERY (31-40) ===
  { title: 'Płonący Przełom', preset: 'ELEMENTAL', botCount: 3, botHp: 105, wind: WindMode.NORMAL, difficulty: Difficulty.SNIPER, mapSize: MapSize.MEDIUM },
  { title: 'Ciężka Lawa', preset: 'HEAVY', botCount: 3, botHp: 115, gravityScale: 1.30, wind: WindMode.NORMAL, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM, noHealDrops: true },
  { title: 'Ogień bez Końca', preset: 'CLUSTER', botCount: 4, botHp: 95, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE },
  { title: 'Skażona Ziemia', preset: 'ENERGY', botCount: 3, botHp: 110, playerHp: 65, noDrops: true, wind: WindMode.NORMAL, difficulty: Difficulty.SNIPER, mapSize: MapSize.MEDIUM },
  { title: 'Ślepy Ostrzał', preset: 'HEAVY', botCount: 3, botHp: 105, noAimPreview: true, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE, noHealDrops: true },
  { title: 'Wyścig z Lawą', preset: 'CLUSTER', botCount: 3, botHp: 100, turnLimit: 8, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.NORMAL, mapSize: MapSize.MEDIUM },
  { title: 'Krater Snajperów', preset: 'LIMITED_STD', botCount: 3, botHp: 95, noDrops: true, moveFuel: 32, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE },
  { title: 'Wulkaniczny Gąszcz', preset: 'TACTICAL', botCount: 4, botHp: 105, noDrops: true, gravityScale: 1.22, wind: WindMode.STRONG, difficulty: Difficulty.NORMAL, mapSize: MapSize.LARGE },
  { title: 'Czterech Jeźdźców', preset: 'SCARCE_MIX', botCount: 4, botHp: 100, noAimPreview: true, noHealDrops: true, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE },
  { title: 'Władca Kaldery', preset: 'BOSS_ARSENAL', botCount: 3, botHp: 110, bossName: 'MAGMA CORE', bossHp: 280, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE, noDrops: true },

  // === AKT V: ŻELAZNA CYTADELA (41-50) ===
  { title: 'Wrota Cytadeli', preset: 'HEAVY', botCount: 4, botHp: 110, biome: 0, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE, noHealDrops: true },
  { title: 'Wieża Bez Ruchu', preset: 'ENERGY', botCount: 3, botHp: 120, biome: 1, moveFuel: 0, noDrops: true, noAimPreview: true, wind: WindMode.STRONG, difficulty: Difficulty.SNIPER, mapSize: MapSize.MEDIUM },
  { title: 'Orbitalna Cisza', preset: 'SCARCE_MIX', botCount: 4, botHp: 105, biome: 2, gravityScale: 0.72, noDrops: true, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE },
  { title: 'Ostatnia Nadzieja', preset: 'LIMITED_STD', botCount: 3, botHp: 100, biome: 3, playerHp: 60, noDrops: true, noAimPreview: true, wind: WindMode.NORMAL, difficulty: Difficulty.SNIPER, mapSize: MapSize.MEDIUM },
  { title: 'Błyskawiczny Szturm', preset: 'CLUSTER', botCount: 4, botHp: 100, biome: 0, turnLimit: 9, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE, noHealDrops: true },
  { title: 'Pancerne Koło', preset: 'TACTICAL', botCount: 5, botHp: 95, biome: 1, noDrops: true, gravityScale: 1.25, wind: WindMode.STRONG, difficulty: Difficulty.NORMAL, mapSize: MapSize.HUGE },
  { title: 'Śmierć z Nieba', preset: 'ENERGY', botCount: 4, botHp: 115, biome: 2, noAimPreview: true, noDrops: true, turnLimit: 11, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE },
  { title: 'Przelot Przez Piekło', preset: 'ELEMENTAL', botCount: 4, botHp: 120, biome: 3, playerHp: 70, noDrops: true, moveFuel: 48, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.LARGE },
  { title: 'Przedmurze Elity', preset: 'BOSS_ARSENAL', botCount: 4, botHp: 115, biome: 0, noAimPreview: true, noDrops: true, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.HUGE },
  { title: 'Żelazny Kolos', preset: 'BOSS_ARSENAL', botCount: 4, botHp: 115, bossName: 'ŻELAZNY KOLOS', bossHp: 350, biome: 3, playerHp: 90, noAimPreview: true, noDrops: true, wind: WindMode.STRONG, windShiftEveryTurn: true, difficulty: Difficulty.SNIPER, mapSize: MapSize.HUGE, turnLimit: 16 },
];

export const CAMPAIGN_LEVELS: CampaignLevel[] = BLUEPRINTS.map((bp, idx) => {
  const id = idx + 1;
  const act = Math.floor(idx / 10) + 1;
  const tier = act - 1;
  const biomeIndex = bp.biome !== undefined ? bp.biome : Math.min(3, tier);
  const windMode = bp.wind ?? WindMode.NORMAL;
  const difficulty = bp.difficulty ?? Difficulty.NORMAL;
  const mapSize = bp.mapSize ?? MapSize.MEDIUM;
  const playerHp = bp.playerHp ?? 100;
  const playerMoveFuel = bp.moveFuel ?? 96;
  const noDrops = bp.noDrops ?? false;
  const noHealDrops = bp.noHealDrops ?? false;
  const noAimPreview = bp.noAimPreview ?? false;
  const windShiftEveryTurn = bp.windShiftEveryTurn ?? false;
  const gravityScale = bp.gravityScale ?? 1.0;
  const turnLimit = bp.turnLimit ?? null;
  const ammo = buildAmmoPack(bp.preset, tier);

  const modifiers: string[] = [];
  if (bp.bossName) modifiers.push(`BOSS: ${bp.bossName}`);
  if (noAimPreview) modifiers.push('Bez linii celowania');
  if (noDrops) modifiers.push('Brak zrzutów');
  else if (noHealDrops) modifiers.push('Bez napraw');
  if (windShiftEveryTurn) modifiers.push('Zmienny wiatr co turę');
  else if (windMode === WindMode.STRONG) modifiers.push('Wichura');
  if (playerMoveFuel === 0) modifiers.push('Brak ruchu');
  else if (playerMoveFuel < 96) modifiers.push('Ograniczony ruch');
  if (gravityScale < 0.9) modifiers.push('Niska grawitacja');
  else if (gravityScale > 1.1) modifiers.push('Wysoka grawitacja');
  if (playerHp < 100) modifiers.push(`Start: ${playerHp} HP`);
  if (turnLimit !== null) modifiers.push(`Limit: ${turnLimit} rund`);
  if (bp.preset === 'LIMITED_STD' || bp.preset === 'SCARCE_MIX') {
    modifiers.push('Ograniczona amunicja');
  } else if (bp.preset !== 'STARTER_INF') {
    modifiers.push('Specjalny arsenał');
  }

  return {
    id,
    act,
    title: bp.title,
    biomeIndex,
    mapSize,
    windMode,
    difficulty,
    botCount: bp.botCount,
    botHp: bp.botHp,
    bossName: bp.bossName,
    bossHp: bp.bossHp,
    playerHp,
    playerMoveFuel,
    dropInterval: noDrops ? 99 : Math.min(4, 2 + Math.floor(tier / 2)),
    noDrops,
    noHealDrops,
    noAimPreview,
    windShiftEveryTurn,
    gravityScale,
    turnLimit,
    parRounds: turnLimit !== null ? Math.max(3, Math.ceil(turnLimit * 0.72)) : 5 + bp.botCount * 2,
    ammo,
    modifiers,
  };
});

export function getCampaignLevel(id: number): CampaignLevel {
  return CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, id - 1))];
}
