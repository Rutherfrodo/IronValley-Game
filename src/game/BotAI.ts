import { clamp } from './color';
import { Crate, Difficulty, getDifficultySpec, Tank, WeaponId } from './GameModels';
import { Terrain } from './Terrain';
import { getWeapon } from './Weapons';

export interface BotPlan {
  weapon: WeaponId;
  angleDeg: number;
  power: number;
  moveDeltaX: number;
}

function gaussian(): number {
  // Approximate N(0,1) via Irwin-Hall sum
  let s = 0;
  for (let i = 0; i < 4; i++) s += Math.random();
  return (s - 2) * 1.25;
}

function simulateShot(
  x0: number,
  y0: number,
  vx0: number,
  vy0: number,
  tx: number,
  ty: number,
  terrain: Terrain,
  windAx: number,
  gravity: number,
  ignoresFirstWall: boolean
): number {
  let x = x0;
  let y = y0;
  let vx = vx0;
  let vy = vy0;
  const dt = 0.045;
  let best = Number.MAX_VALUE;
  let passedWall = !ignoresFirstWall;
  for (let i = 0; i < 210; i++) {
    vx += windAx * dt;
    vy += gravity * dt;
    x += vx * dt;
    y += vy * dt;
    const d = Math.hypot(x - tx, y - ty);
    if (d < best) best = d;
    if (d < 22) return d;
    if (x < -80 || x > terrain.width + 80 || y > terrain.height + 60) break;
    if (i > 4 && terrain.isSolidF(x, y)) {
      if (!passedWall) {
        passedWall = true;
        continue;
      }
      return d;
    }
  }
  return best;
}

function pickWeapon(bot: Tank, target: Tank, terrain: Terrain, difficulty: Difficulty): WeaponId {
  const diffSpec = getDifficultySpec(difficulty);
  const available: WeaponId[] = [];
  for (const id of bot.ammo.keys()) {
    if (bot.hasAmmo(id) && id !== WeaponId.TELEPORTER && id !== WeaponId.DIRT_BUILDER) {
      available.push(id);
    }
  }
  const specials = available.filter((id) => id !== WeaponId.STANDARD && id !== WeaponId.LIGHT_MORTAR);
  if (specials.length === 0 || !diffSpec.useSmartWeapon) {
    if (specials.length > 0 && Math.random() < 0.35) {
      return specials[Math.floor(Math.random() * specials.length)];
    }
    return Math.random() < 0.55 ? WeaponId.STANDARD : WeaponId.LIGHT_MORTAR;
  }

  const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
  const dir = target.x > bot.x ? 1 : -1;
  const wallAhead = terrain.isSolidF(bot.x + dir * 45, bot.y - 38);
  if (wallAhead && specials.includes(WeaponId.GROUND_DRILLER)) return WeaponId.GROUND_DRILLER;
  if (dist > 600 && specials.includes(WeaponId.HOMING_MISSILE)) return WeaponId.HOMING_MISSILE;
  if (dist > 450 && specials.includes(WeaponId.ORBITAL_LASER) && Math.random() < 0.5) {
    return WeaponId.ORBITAL_LASER;
  }

  if (Math.random() < 0.72) {
    let best = specials[0];
    let bestScore = -1;
    for (const s of specials) {
      const score = getWeapon(s).damage + Math.floor(Math.random() * 30);
      if (score > bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }
  return WeaponId.STANDARD;
}

export function planBotTurn(
  bot: Tank,
  tanks: Tank[],
  crates: Crate[],
  terrain: Terrain,
  wind: number,
  gravity: number,
  difficulty: Difficulty
): BotPlan {
  const diffSpec = getDifficultySpec(difficulty);
  const enemies = tanks.filter((t) => t.alive && t.id !== bot.id);
  if (enemies.length === 0) {
    return { weapon: WeaponId.STANDARD, angleDeg: 60, power: 50, moveDeltaX: 0 };
  }

  let target = enemies[0];
  let bestTargetMetric = Number.MAX_VALUE;
  for (const e of enemies) {
    const m = Math.hypot(e.x - bot.x, e.y - bot.y) * (0.85 + Math.random() * 0.3);
    if (m < bestTargetMetric) {
      bestTargetMetric = m;
      target = e;
    }
  }

  let moveDelta = 0;
  if (bot.moveFuel > 15) {
    const nearCrate = crates.find(
      (c) => c.alive && Math.abs(c.x - bot.x) < bot.moveFuel * 2.2 && Math.abs(c.y - bot.y) < 120
    );
    if (nearCrate) {
      moveDelta = clamp(nearCrate.x - bot.x, -bot.moveFuel, bot.moveFuel);
    } else if (Math.random() < 0.45) {
      moveDelta = (Math.random() * 2 - 1) * bot.moveFuel * 0.7;
    }
  }

  const weapon = pickWeapon(bot, target, terrain, difficulty);
  const def = getWeapon(weapon);

  const simX0 = clamp(bot.x + moveDelta * 0.45, 28, terrain.width - 28);
  const simY0 = terrain.findSurfaceY(simX0, Math.max(0, bot.y - 60)) - 18;

  const toRight = target.x >= simX0;
  const angleStart = toRight ? 20 : 102;
  const angleEnd = toRight ? 78 : 160;

  let bestAngle = toRight ? 48 : 132;
  let bestPower = 55;
  let bestDist = Number.MAX_VALUE;
  const maxSpeed = 840 * def.speedScale;

  // Coarse ballistic grid search
  for (let a = angleStart; a <= angleEnd; a += 5) {
    const rad = (a * Math.PI) / 180;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    for (let p = 24; p <= 98; p += 6) {
      const spd = maxSpeed * (p / 100);
      const dist = simulateShot(
        simX0,
        simY0,
        ca * spd,
        -sa * spd,
        target.x,
        target.y - 10,
        terrain,
        wind * def.windFactor,
        gravity * def.gravityFactor,
        weapon === WeaponId.GROUND_DRILLER
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestAngle = a;
        bestPower = p;
      }
    }
  }

  // Fine local refinement
  const refA0 = clamp(bestAngle - 5, 8, 172);
  const refA1 = clamp(bestAngle + 5, 8, 172);
  const refP0 = clamp(bestPower - 6, 18, 100);
  const refP1 = clamp(bestPower + 6, 18, 100);
  for (let ra = refA0; ra <= refA1; ra += 2) {
    const rad = (ra * Math.PI) / 180;
    const ca = Math.cos(rad);
    const sa = Math.sin(rad);
    for (let rp = refP0; rp <= refP1; rp += 2) {
      const spd = maxSpeed * (rp / 100);
      const dist = simulateShot(
        simX0,
        simY0,
        ca * spd,
        -sa * spd,
        target.x,
        target.y - 10,
        terrain,
        wind * def.windFactor,
        gravity * def.gravityFactor,
        weapon === WeaponId.GROUND_DRILLER
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestAngle = ra;
        bestPower = rp;
      }
    }
  }

  const finalAngle = clamp(bestAngle + gaussian() * diffSpec.angleSigma, 8, 172);
  const finalPower = clamp(bestPower + gaussian() * diffSpec.powerSigma, 15, 100);

  return { weapon, angleDeg: finalAngle, power: finalPower, moveDeltaX: moveDelta };
}
