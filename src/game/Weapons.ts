import { RGBA, cssColor, cssWithAlpha, drawOvalPath, rgb } from './color';
import { WeaponCategory, WeaponId } from './GameModels';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortDesc: string;
  category: WeaponCategory;
  rarity: number; // 0=starter, 1=common, 2=rare, 3=elite
  crateGrant: number;
  damage: number;
  blastRadius: number;
  craterRadius: number;
  windFactor: number;
  gravityFactor: number;
  speedScale: number;
  colorPrimary: RGBA;
  colorSecondary: RGBA;
}

export const ALL_WEAPONS: WeaponDef[] = [
  // A. STARTOWE (2)
  { id: WeaponId.STANDARD, name: 'Pocisk Standard', shortDesc: 'Klasyczny strzał, średni krater.', category: WeaponCategory.STARTER, rarity: 0, crateGrant: 0, damage: 28, blastRadius: 52, craterRadius: 38, windFactor: 1.0, gravityFactor: 1.0, speedScale: 1.0, colorPrimary: rgb(255, 220, 90), colorSecondary: rgb(255, 130, 35) },
  { id: WeaponId.LIGHT_MORTAR, name: 'Moździerz Lekki', shortDesc: 'Mniejszy krater, mniejszy wpływ wiatru.', category: WeaponCategory.STARTER, rarity: 0, crateGrant: 0, damage: 32, blastRadius: 42, craterRadius: 26, windFactor: 0.45, gravityFactor: 1.15, speedScale: 0.94, colorPrimary: rgb(180, 225, 255), colorSecondary: rgb(90, 155, 225) },

  // B. KLASTROWE I WIELOSTRZAŁOWE (6)
  { id: WeaponId.CLUSTER_BOMB, name: 'Kasetówka', shortDesc: 'Rozpada się na 5 bomb w szczycie lotu.', category: WeaponCategory.CLUSTER, rarity: 1, crateGrant: 2, damage: 19, blastRadius: 36, craterRadius: 26, windFactor: 1.0, gravityFactor: 1.0, speedScale: 1.0, colorPrimary: rgb(255, 175, 65), colorSecondary: rgb(255, 90, 30) },
  { id: WeaponId.TRIPLE_BURST, name: 'Potrójna Salwa', shortDesc: '3 pociski naraz lekkim wachlarzem.', category: WeaponCategory.CLUSTER, rarity: 1, crateGrant: 2, damage: 18, blastRadius: 38, craterRadius: 27, windFactor: 0.9, gravityFactor: 1.0, speedScale: 1.0, colorPrimary: rgb(255, 232, 110), colorSecondary: rgb(245, 155, 40) },
  { id: WeaponId.RUSSIAN_DOLL, name: 'Matrioszka', shortDesc: 'Dzieli się 2 razy na mini-granaty!', category: WeaponCategory.CLUSTER, rarity: 2, crateGrant: 1, damage: 16, blastRadius: 34, craterRadius: 24, windFactor: 0.9, gravityFactor: 1.0, speedScale: 0.98, colorPrimary: rgb(255, 108, 175), colorSecondary: rgb(190, 62, 235) },
  { id: WeaponId.SHRAPNEL_RAIN, name: 'Grad Odłamków', shortDesc: 'Wypala deszcz 9 szybkich stalowych igieł.', category: WeaponCategory.CLUSTER, rarity: 2, crateGrant: 2, damage: 14, blastRadius: 28, craterRadius: 18, windFactor: 0.8, gravityFactor: 1.05, speedScale: 1.04, colorPrimary: rgb(220, 232, 245), colorSecondary: rgb(255, 165, 80) },
  { id: WeaponId.CHAOS_FIREWORK, name: 'Fajerwerk', shortDesc: 'Rozkwita na 8 kolorowych rakietek.', category: WeaponCategory.CLUSTER, rarity: 2, crateGrant: 2, damage: 15, blastRadius: 32, craterRadius: 22, windFactor: 0.85, gravityFactor: 0.95, speedScale: 1.0, colorPrimary: rgb(255, 95, 230), colorSecondary: rgb(90, 255, 220) },
  { id: WeaponId.CARPET_STRIKE, name: 'Dywan Bombowy', shortDesc: 'Zrzuca 6 bomb w dół podczas lotu.', category: WeaponCategory.CLUSTER, rarity: 2, crateGrant: 1, damage: 17, blastRadius: 36, craterRadius: 26, windFactor: 0.7, gravityFactor: 0.88, speedScale: 1.05, colorPrimary: rgb(255, 140, 52), colorSecondary: rgb(120, 125, 138) },

  // C. CIĘŻKIE I NISZCZYCIELSKIE (5)
  { id: WeaponId.HEAVY_SHELL, name: 'Mega Pocisk', shortDesc: 'Ciężki ładunek, wielki krater.', category: WeaponCategory.HEAVY, rarity: 1, crateGrant: 2, damage: 54, blastRadius: 82, craterRadius: 68, windFactor: 0.75, gravityFactor: 1.12, speedScale: 0.88, colorPrimary: rgb(255, 118, 48), colorSecondary: rgb(185, 42, 22) },
  { id: WeaponId.MINI_NUKE, name: 'Mini Nuke', shortDesc: 'Grzyb atomowy i gigantyczna dziura!', category: WeaponCategory.HEAVY, rarity: 3, crateGrant: 1, damage: 76, blastRadius: 128, craterRadius: 96, windFactor: 0.85, gravityFactor: 1.05, speedScale: 0.9, colorPrimary: rgb(255, 248, 120), colorSecondary: rgb(255, 92, 28) },
  { id: WeaponId.THERMOBARIC, name: 'Termobaryk', shortDesc: 'Potężna fala gorąca i odrzut czołgów.', category: WeaponCategory.HEAVY, rarity: 2, crateGrant: 1, damage: 48, blastRadius: 118, craterRadius: 44, windFactor: 0.9, gravityFactor: 1.0, speedScale: 0.96, colorPrimary: rgb(255, 148, 42), colorSecondary: rgb(255, 58, 38) },
  { id: WeaponId.SEISMIC_QUAKE, name: 'Wstrząs Sejsm.', shortDesc: 'Fala drgań rani czołgi na ziemi.', category: WeaponCategory.HEAVY, rarity: 2, crateGrant: 2, damage: 42, blastRadius: 148, craterRadius: 34, windFactor: 0.85, gravityFactor: 1.08, speedScale: 0.95, colorPrimary: rgb(206, 168, 96), colorSecondary: rgb(138, 96, 46) },
  { id: WeaponId.BLACK_HOLE, name: 'Czarna Dziura', shortDesc: 'Wsysa czołgi i znika kawał terenu!', category: WeaponCategory.HEAVY, rarity: 3, crateGrant: 1, damage: 62, blastRadius: 108, craterRadius: 74, windFactor: 0.4, gravityFactor: 0.92, speedScale: 0.96, colorPrimary: rgb(175, 90, 255), colorSecondary: rgb(35, 12, 65) },

  // D. ODBIJAJĄCE, TOCZĄCE I PENETRUJĄCE (5)
  { id: WeaponId.BOUNCY_BALL, name: 'Skacząca Piłka', shortDesc: 'Odbija się 4 razy, wybuch na 5. kontakcie.', category: WeaponCategory.TACTICAL, rarity: 1, crateGrant: 2, damage: 44, blastRadius: 64, craterRadius: 46, windFactor: 0.8, gravityFactor: 1.02, speedScale: 1.0, colorPrimary: rgb(88, 255, 138), colorSecondary: rgb(24, 175, 88) },
  { id: WeaponId.IRON_ROLLER, name: 'Kula Tocząca', shortDesc: 'Stacza się po zboczach w stronę wroga.', category: WeaponCategory.TACTICAL, rarity: 1, crateGrant: 2, damage: 42, blastRadius: 62, craterRadius: 44, windFactor: 0.5, gravityFactor: 1.1, speedScale: 0.94, colorPrimary: rgb(198, 206, 218), colorSecondary: rgb(92, 104, 122) },
  { id: WeaponId.GROUND_DRILLER, name: 'Kret / Wiertło', shortDesc: 'Przewierca górę i detonuje głęboko!', category: WeaponCategory.TACTICAL, rarity: 1, crateGrant: 2, damage: 46, blastRadius: 68, craterRadius: 52, windFactor: 0.7, gravityFactor: 1.05, speedScale: 1.0, colorPrimary: rgb(255, 202, 74), colorSecondary: rgb(132, 92, 42) },
  { id: WeaponId.FROG_HOPPER, name: 'Przeskakiwacz', shortDesc: '3 skoki, za każdym wybucha!', category: WeaponCategory.TACTICAL, rarity: 2, crateGrant: 2, damage: 22, blastRadius: 42, craterRadius: 30, windFactor: 0.85, gravityFactor: 1.04, speedScale: 0.98, colorPrimary: rgb(142, 255, 72), colorSecondary: rgb(62, 182, 34) },
  { id: WeaponId.ARC_BOOMERANG, name: 'Bumerang', shortDesc: 'Zawraca w locie za klify!', category: WeaponCategory.TACTICAL, rarity: 2, crateGrant: 2, damage: 40, blastRadius: 58, craterRadius: 42, windFactor: 0.25, gravityFactor: 0.82, speedScale: 1.02, colorPrimary: rgb(72, 228, 255), colorSecondary: rgb(42, 120, 238) },

  // E. ENERGETYCZNE I Z NIEBA (5)
  { id: WeaponId.ORBITAL_LASER, name: 'Wiązka Orbit.', shortDesc: 'Wypala pionową studnię prosto z nieba!', category: WeaponCategory.ENERGY, rarity: 3, crateGrant: 1, damage: 58, blastRadius: 60, craterRadius: 28, windFactor: 0.6, gravityFactor: 1.0, speedScale: 1.02, colorPrimary: rgb(255, 68, 128), colorSecondary: rgb(255, 220, 240) },
  { id: WeaponId.TESLA_LIGHTNING, name: 'Piorun Tesli', shortDesc: 'Błyskawica skacze między czołgami!', category: WeaponCategory.ENERGY, rarity: 2, crateGrant: 2, damage: 46, blastRadius: 130, craterRadius: 14, windFactor: 0.7, gravityFactor: 1.0, speedScale: 1.04, colorPrimary: rgb(112, 225, 255), colorSecondary: rgb(225, 252, 255) },
  { id: WeaponId.METEOR_SHOWER, name: 'Nalot Meteorów', shortDesc: 'Wzywa z nieba 4 płonące głazy.', category: WeaponCategory.ENERGY, rarity: 3, crateGrant: 1, damage: 30, blastRadius: 52, craterRadius: 38, windFactor: 0.8, gravityFactor: 1.0, speedScale: 0.98, colorPrimary: rgb(255, 138, 42), colorSecondary: rgb(255, 232, 150) },
  { id: WeaponId.PLASMA_ORB, name: 'Kula Plazmy', shortDesc: 'Leci niemal prosto, ignoruje wiatr.', category: WeaponCategory.ENERGY, rarity: 2, crateGrant: 2, damage: 45, blastRadius: 68, craterRadius: 50, windFactor: 0.0, gravityFactor: 0.28, speedScale: 1.18, colorPrimary: rgb(92, 248, 255), colorSecondary: rgb(138, 82, 255) },
  { id: WeaponId.ACID_GLOB, name: 'Kwasowy Pocisk', shortDesc: 'Rozbryzguje 5 kropli wyżerających doły.', category: WeaponCategory.ENERGY, rarity: 2, crateGrant: 2, damage: 24, blastRadius: 38, craterRadius: 30, windFactor: 0.95, gravityFactor: 1.02, speedScale: 0.96, colorPrimary: rgb(142, 255, 48), colorSecondary: rgb(52, 178, 28) },

  // F. ŻYWIOŁY I GADŻETY (5)
  { id: WeaponId.NAPALM, name: 'Napalm', shortDesc: 'Rozlewa płonącą maź po zboczu.', category: WeaponCategory.ELEMENTAL, rarity: 2, crateGrant: 2, damage: 22, blastRadius: 54, craterRadius: 18, windFactor: 0.9, gravityFactor: 1.0, speedScale: 0.97, colorPrimary: rgb(255, 102, 28), colorSecondary: rgb(255, 222, 68) },
  { id: WeaponId.CRYO_FREEZE, name: 'Działo Lodowe', shortDesc: 'Zamraża grunt i spowalnia wroga o 50%.', category: WeaponCategory.ELEMENTAL, rarity: 1, crateGrant: 2, damage: 22, blastRadius: 74, craterRadius: 14, windFactor: 0.85, gravityFactor: 0.98, speedScale: 1.02, colorPrimary: rgb(130, 232, 255), colorSecondary: rgb(225, 248, 255) },
  { id: WeaponId.DIRT_BUILDER, name: 'Bomba Ziemna', shortDesc: 'Usypuje wielką górę ziemi (osłona!).', category: WeaponCategory.ELEMENTAL, rarity: 1, crateGrant: 2, damage: 0, blastRadius: 10, craterRadius: 62, windFactor: 0.85, gravityFactor: 1.0, speedScale: 0.98, colorPrimary: rgb(132, 198, 92), colorSecondary: rgb(112, 82, 52) },
  { id: WeaponId.HOMING_MISSILE, name: 'Samonaprow.', shortDesc: 'Rakieta namierza najbliższego wroga!', category: WeaponCategory.ELEMENTAL, rarity: 2, crateGrant: 2, damage: 40, blastRadius: 56, craterRadius: 40, windFactor: 0.3, gravityFactor: 0.72, speedScale: 1.0, colorPrimary: rgb(255, 62, 62), colorSecondary: rgb(255, 215, 145) },
  { id: WeaponId.VOLCANO_MAKER, name: 'Gejzer Lawy', shortDesc: 'Wybija 7 płonących skał z ziemi.', category: WeaponCategory.ELEMENTAL, rarity: 2, crateGrant: 1, damage: 22, blastRadius: 42, craterRadius: 28, windFactor: 0.9, gravityFactor: 1.0, speedScale: 0.95, colorPrimary: rgb(255, 86, 22), colorSecondary: rgb(255, 200, 62) },

  // G. TAKTYCZNE I EKSTREMALNE (2)
  { id: WeaponId.TELEPORTER, name: 'Teleport', shortDesc: 'Przenosi TWÓJ czołg w punkt lądowania!', category: WeaponCategory.TACTICAL, rarity: 2, crateGrant: 2, damage: 0, blastRadius: 0, craterRadius: 0, windFactor: 0.6, gravityFactor: 1.0, speedScale: 1.0, colorPrimary: rgb(110, 255, 238), colorSecondary: rgb(175, 92, 255) },
  { id: WeaponId.CHAOS_GRENADE, name: 'Granat Chaosu', shortDesc: 'Seria 1-3 losowych szalonych eksplozji!', category: WeaponCategory.HEAVY, rarity: 3, crateGrant: 1, damage: 48, blastRadius: 86, craterRadius: 52, windFactor: 0.9, gravityFactor: 1.0, speedScale: 0.98, colorPrimary: rgb(255, 64, 210), colorSecondary: rgb(255, 240, 60) },
];

const WEAPON_MAP = new Map<WeaponId, WeaponDef>(ALL_WEAPONS.map((w) => [w.id, w]));

export const NON_STARTER_WEAPONS: WeaponDef[] = ALL_WEAPONS.filter((w) => w.rarity > 0);
export const ELITE_WEAPON_POOL: WeaponDef[] = ALL_WEAPONS.filter((w) => w.rarity >= 2);

export function getWeapon(id: WeaponId): WeaponDef {
  return WEAPON_MAP.get(id) ?? ALL_WEAPONS[0];
}

function fillCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.fill();
}

function strokeCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(0.5, r), 0, Math.PI * 2);
  ctx.stroke();
}

export function drawWeaponIcon(
  ctx: CanvasRenderingContext2D,
  id: WeaponId,
  cx: number,
  cy: number,
  r: number
): void {
  const def = getWeapon(id);
  ctx.save();

  // Subtle glow backing
  ctx.fillStyle = cssWithAlpha(def.colorPrimary, 65);
  fillCircle(ctx, cx, cy, r * 0.96);

  switch (id) {
    case WeaponId.STANDARD:
    case WeaponId.HEAVY_SHELL: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy, r * (id === WeaponId.HEAVY_SHELL ? 0.56 : 0.42));
      ctx.fillStyle = cssColor(def.colorSecondary);
      fillCircle(ctx, cx - r * 0.14, cy - r * 0.14, r * 0.18);
      break;
    }
    case WeaponId.LIGHT_MORTAR: {
      ctx.fillStyle = cssColor(def.colorSecondary);
      drawOvalPath(ctx, cx - r * 0.28, cy - r * 0.52, cx + r * 0.28, cy + r * 0.46);
      ctx.fill();
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy - r * 0.24, r * 0.2);
      break;
    }
    case WeaponId.CLUSTER_BOMB:
    case WeaponId.RUSSIAN_DOLL:
    case WeaponId.CHAOS_FIREWORK: {
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2.0) / 5.0;
        ctx.fillStyle = cssColor(i % 2 === 0 ? def.colorPrimary : def.colorSecondary);
        fillCircle(ctx, cx + Math.cos(a) * r * 0.4, cy + Math.sin(a) * r * 0.4, r * 0.22);
      }
      ctx.fillStyle = '#ffffff';
      fillCircle(ctx, cx, cy, r * 0.18);
      break;
    }
    case WeaponId.TRIPLE_BURST: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy - r * 0.34, r * 0.22);
      fillCircle(ctx, cx - r * 0.36, cy + r * 0.26, r * 0.22);
      fillCircle(ctx, cx + r * 0.36, cy + r * 0.26, r * 0.22);
      break;
    }
    case WeaponId.SHRAPNEL_RAIN:
    case WeaponId.CARPET_STRIKE: {
      ctx.strokeStyle = cssColor(def.colorPrimary);
      ctx.lineWidth = r * 0.18;
      ctx.lineCap = 'round';
      for (const dx of [-0.42, 0, 0.42]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * r, cy - r * 0.5);
        ctx.lineTo(cx + dx * r, cy + r * 0.45);
        ctx.stroke();
      }
      break;
    }
    case WeaponId.MINI_NUKE: {
      ctx.fillStyle = cssColor(def.colorSecondary);
      ctx.fillRect(cx - r * 0.18, cy, r * 0.36, r * 0.58);
      ctx.fillStyle = cssColor(def.colorPrimary);
      drawOvalPath(ctx, cx - r * 0.65, cy - r * 0.62, cx + r * 0.65, cy + r * 0.16);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      drawOvalPath(ctx, cx - r * 0.35, cy - r * 0.45, cx + r * 0.35, cy - r * 0.1);
      ctx.fill();
      break;
    }
    case WeaponId.THERMOBARIC:
    case WeaponId.SEISMIC_QUAKE: {
      ctx.lineWidth = r * 0.16;
      ctx.strokeStyle = cssColor(def.colorSecondary);
      strokeCircle(ctx, cx, cy, r * 0.62);
      ctx.strokeStyle = cssColor(def.colorPrimary);
      strokeCircle(ctx, cx, cy, r * 0.36);
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy, r * 0.16);
      break;
    }
    case WeaponId.BLACK_HOLE: {
      ctx.lineWidth = r * 0.22;
      ctx.strokeStyle = cssColor(def.colorPrimary);
      strokeCircle(ctx, cx, cy, r * 0.54);
      ctx.fillStyle = '#000000';
      fillCircle(ctx, cx, cy, r * 0.36);
      break;
    }
    case WeaponId.BOUNCY_BALL:
    case WeaponId.FROG_HOPPER: {
      ctx.lineWidth = r * 0.14;
      ctx.strokeStyle = cssColor(def.colorSecondary);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.55, cy + r * 0.35);
      ctx.quadraticCurveTo(cx - r * 0.2, cy - r * 0.55, cx, cy + r * 0.35);
      ctx.quadraticCurveTo(cx + r * 0.25, cy - r * 0.35, cx + r * 0.55, cy + r * 0.35);
      ctx.stroke();
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy - r * 0.12, r * 0.25);
      break;
    }
    case WeaponId.IRON_ROLLER: {
      ctx.fillStyle = cssColor(def.colorSecondary);
      fillCircle(ctx, cx, cy, r * 0.52);
      ctx.lineWidth = r * 0.12;
      ctx.strokeStyle = cssColor(def.colorPrimary);
      strokeCircle(ctx, cx, cy, r * 0.32);
      break;
    }
    case WeaponId.GROUND_DRILLER: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.62);
      ctx.lineTo(cx - r * 0.42, cy - r * 0.4);
      ctx.lineTo(cx + r * 0.42, cy - r * 0.4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case WeaponId.ARC_BOOMERANG: {
      ctx.lineWidth = r * 0.24;
      ctx.lineCap = 'round';
      ctx.strokeStyle = cssColor(def.colorPrimary);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy + r * 0.45);
      ctx.quadraticCurveTo(cx + r * 0.65, cy, cx - r * 0.45, cy - r * 0.45);
      ctx.stroke();
      break;
    }
    case WeaponId.ORBITAL_LASER: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      ctx.fillRect(cx - r * 0.22, cy - r * 0.72, r * 0.44, r * 1.44);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - r * 0.08, cy - r * 0.72, r * 0.16, r * 1.44);
      break;
    }
    case WeaponId.TESLA_LIGHTNING: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.15, cy - r * 0.65);
      ctx.lineTo(cx - r * 0.35, cy + r * 0.02);
      ctx.lineTo(cx + r * 0.08, cy + r * 0.02);
      ctx.lineTo(cx - r * 0.18, cy + r * 0.68);
      ctx.lineTo(cx + r * 0.38, cy - r * 0.12);
      ctx.lineTo(cx - r * 0.05, cy - r * 0.12);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case WeaponId.METEOR_SHOWER:
    case WeaponId.VOLCANO_MAKER: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx + r * 0.15, cy + r * 0.2, r * 0.32);
      ctx.lineWidth = r * 0.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = cssColor(def.colorSecondary);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.48, cy - r * 0.5);
      ctx.lineTo(cx + r * 0.08, cy + r * 0.1);
      ctx.stroke();
      break;
    }
    case WeaponId.PLASMA_ORB: {
      ctx.fillStyle = cssColor(def.colorSecondary);
      fillCircle(ctx, cx, cy, r * 0.54);
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy, r * 0.36);
      ctx.fillStyle = '#ffffff';
      fillCircle(ctx, cx - r * 0.08, cy - r * 0.08, r * 0.14);
      break;
    }
    case WeaponId.ACID_GLOB: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.62);
      ctx.quadraticCurveTo(cx + r * 0.55, cy + r * 0.25, cx, cy + r * 0.6);
      ctx.quadraticCurveTo(cx - r * 0.55, cy + r * 0.25, cx, cy - r * 0.62);
      ctx.fill();
      break;
    }
    case WeaponId.NAPALM: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.65);
      ctx.quadraticCurveTo(cx + r * 0.6, cy + r * 0.05, cx + r * 0.35, cy + r * 0.55);
      ctx.quadraticCurveTo(cx, cy + r * 0.25, cx - r * 0.35, cy + r * 0.55);
      ctx.quadraticCurveTo(cx - r * 0.6, cy + r * 0.05, cx, cy - r * 0.65);
      ctx.fill();
      ctx.fillStyle = cssColor(def.colorSecondary);
      fillCircle(ctx, cx, cy + r * 0.15, r * 0.2);
      break;
    }
    case WeaponId.CRYO_FREEZE: {
      ctx.lineWidth = r * 0.15;
      ctx.lineCap = 'round';
      ctx.strokeStyle = cssColor(def.colorPrimary);
      for (let i = 0; i < 3; i++) {
        const a = (i * 60 * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * r * 0.58, cy - Math.sin(a) * r * 0.58);
        ctx.lineTo(cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58);
        ctx.stroke();
      }
      break;
    }
    case WeaponId.DIRT_BUILDER: {
      ctx.fillStyle = cssColor(def.colorSecondary);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.6, cy + r * 0.45);
      ctx.quadraticCurveTo(cx, cy - r * 0.72, cx + r * 0.6, cy + r * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = r * 0.16;
      ctx.strokeStyle = cssColor(def.colorPrimary);
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.52, cy + r * 0.35);
      ctx.quadraticCurveTo(cx, cy - r * 0.66, cx + r * 0.52, cy + r * 0.35);
      ctx.stroke();
      break;
    }
    case WeaponId.HOMING_MISSILE: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      drawOvalPath(ctx, cx - r * 0.55, cy - r * 0.25, cx + r * 0.45, cy + r * 0.25);
      ctx.fill();
      ctx.fillStyle = cssColor(def.colorSecondary);
      fillCircle(ctx, cx + r * 0.38, cy, r * 0.15);
      break;
    }
    case WeaponId.TELEPORTER: {
      ctx.lineWidth = r * 0.18;
      ctx.strokeStyle = cssColor(def.colorPrimary);
      drawOvalPath(ctx, cx - r * 0.36, cy - r * 0.58, cx + r * 0.36, cy + r * 0.58);
      ctx.stroke();
      ctx.fillStyle = cssColor(def.colorSecondary);
      fillCircle(ctx, cx, cy, r * 0.2);
      break;
    }
    case WeaponId.CHAOS_GRENADE: {
      ctx.fillStyle = cssColor(def.colorPrimary);
      fillCircle(ctx, cx, cy, r * 0.52);
      ctx.lineWidth = r * 0.18;
      ctx.strokeStyle = cssColor(def.colorSecondary);
      strokeCircle(ctx, cx, cy, r * 0.35);
      ctx.fillStyle = '#ffffff';
      fillCircle(ctx, cx, cy, r * 0.14);
      break;
    }
  }

  ctx.restore();
}
