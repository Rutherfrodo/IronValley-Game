package pl.ironvolley.tanks

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

data class BotPlan(
    val weapon: WeaponId,
    val angleDeg: Float,
    val power: Float,
    val moveDeltaX: Float
)

object BotAI {

    fun planTurn(
        bot: Tank,
        tanks: List<Tank>,
        crates: List<Crate>,
        terrain: Terrain,
        wind: Float,
        gravity: Float,
        difficulty: Difficulty
    ): BotPlan {
        val enemies = tanks.filter { it.alive && it.id != bot.id }
        if (enemies.isEmpty()) {
            return BotPlan(WeaponId.STANDARD, 60f, 50f, 0f)
        }

        // Pick closest enemy (with small random bias)
        val target = enemies.minByOrNull { hypot(it.x - bot.x, it.y - bot.y) * (0.85f + Random.nextFloat() * 0.3f) }
            ?: enemies[0]

        // Decide whether to move toward a nearby crate or slightly reposition
        var moveDelta = 0f
        if (bot.moveFuel > 15f) {
            val nearCrate = crates.firstOrNull { it.alive && abs(it.x - bot.x) < bot.moveFuel * 2.2f && abs(it.y - bot.y) < 120f }
            moveDelta = if (nearCrate != null) {
                (nearCrate.x - bot.x).coerceIn(-bot.moveFuel, bot.moveFuel)
            } else if (Random.nextFloat() < 0.45f) {
                (Random.nextFloat() * 2f - 1f) * bot.moveFuel * 0.7f
            } else 0f
        }

        val weapon = pickWeapon(bot, target, terrain, difficulty)
        val def = Weapons.get(weapon)

        val simX0 = (bot.x + moveDelta * 0.45f).coerceIn(28f, (terrain.width - 28).toFloat())
        val simY0 = terrain.findSurfaceY(simX0, maxOf(0f, bot.y - 60f)) - 18f

        val toRight = target.x >= simX0
        val angleStart = if (toRight) 20f else 102f
        val angleEnd = if (toRight) 78f else 160f

        var bestAngle = if (toRight) 48f else 132f
        var bestPower = 55f
        var bestDist = Float.MAX_VALUE

        val maxSpeed = 840f * def.speedScale

        // Fast ballistic grid search
        var a = angleStart
        while (a <= angleEnd) {
            val rad = a * PI.toFloat() / 180f
            val ca = cos(rad)
            val sa = sin(rad)
            var p = 24f
            while (p <= 98f) {
                val spd = maxSpeed * (p / 100f)
                val dist = simulateShot(
                    simX0, simY0,
                    ca * spd, -sa * spd,
                    target.x, target.y - 10f,
                    terrain,
                    wind * def.windFactor,
                    gravity * def.gravityFactor,
                    weapon == WeaponId.GROUND_DRILLER
                )
                if (dist < bestDist) {
                    bestDist = dist
                    bestAngle = a
                    bestPower = p
                }
                p += 6f
            }
            a += 5f
        }

        // Fine local refinement around best hit
        val refA0 = (bestAngle - 5f).coerceIn(8f, 172f)
        val refA1 = (bestAngle + 5f).coerceIn(8f, 172f)
        val refP0 = (bestPower - 6f).coerceIn(18f, 100f)
        val refP1 = (bestPower + 6f).coerceIn(18f, 100f)
        var ra = refA0
        while (ra <= refA1) {
            val rad = ra * PI.toFloat() / 180f
            val ca = cos(rad); val sa = sin(rad)
            var rp = refP0
            while (rp <= refP1) {
                val spd = maxSpeed * (rp / 100f)
                val dist = simulateShot(
                    simX0, simY0,
                    ca * spd, -sa * spd,
                    target.x, target.y - 10f,
                    terrain,
                    wind * def.windFactor,
                    gravity * def.gravityFactor,
                    weapon == WeaponId.GROUND_DRILLER
                )
                if (dist < bestDist) {
                    bestDist = dist
                    bestAngle = ra
                    bestPower = rp
                }
                rp += 2f
            }
            ra += 2f
        }

        // Apply difficulty inaccuracy
        val finalAngle = (bestAngle + gaussian() * difficulty.angleSigma).coerceIn(8f, 172f)
        val finalPower = (bestPower + gaussian() * difficulty.powerSigma).coerceIn(15f, 100f)

        return BotPlan(weapon, finalAngle, finalPower, moveDelta)
    }

    private fun pickWeapon(bot: Tank, target: Tank, terrain: Terrain, difficulty: Difficulty): WeaponId {
        val available = bot.ammo.keys.filter { bot.hasAmmo(it) && it != WeaponId.TELEPORTER && it != WeaponId.DIRT_BUILDER }
        val specials = available.filter { it != WeaponId.STANDARD && it != WeaponId.LIGHT_MORTAR }
        if (specials.isEmpty() || !difficulty.useSmartWeapon) {
            return if (specials.isNotEmpty() && Random.nextFloat() < 0.35f) {
                specials.random()
            } else if (Random.nextFloat() < 0.55f) WeaponId.STANDARD else WeaponId.LIGHT_MORTAR
        }

        // Prefer fun destructive weapons when bot has them
        val dist = hypot(target.x - bot.x, target.y - bot.y)
        val dir = if (target.x > bot.x) 1 else -1
        val wallAhead = terrain.isSolidF(bot.x + dir * 45f, bot.y - 38f)
        if (wallAhead && specials.contains(WeaponId.GROUND_DRILLER)) return WeaponId.GROUND_DRILLER
        if (dist > 600f && specials.contains(WeaponId.HOMING_MISSILE)) return WeaponId.HOMING_MISSILE
        if (dist > 450f && specials.contains(WeaponId.ORBITAL_LASER) && Random.nextFloat() < 0.5f) return WeaponId.ORBITAL_LASER

        return if (Random.nextFloat() < 0.72f) {
            specials.maxByOrNull { Weapons.get(it).damage + Random.nextInt(30) } ?: WeaponId.STANDARD
        } else {
            WeaponId.STANDARD
        }
    }

    private fun simulateShot(
        x0: Float, y0: Float,
        vx0: Float, vy0: Float,
        tx: Float, ty: Float,
        terrain: Terrain,
        windAx: Float,
        gravity: Float,
        ignoresFirstWall: Boolean
    ): Float {
        var x = x0
        var y = y0
        var vx = vx0
        var vy = vy0
        val dt = 0.045f
        var best = Float.MAX_VALUE
        var passedWall = !ignoresFirstWall
        for (i in 0 until 210) {
            vx += windAx * dt
            vy += gravity * dt
            x += vx * dt
            y += vy * dt
            val d = hypot(x - tx, y - ty)
            if (d < best) best = d
            if (d < 22f) return d
            if (x < -80f || x > terrain.width + 80f || y > terrain.height + 60f) break
            if (i > 4 && terrain.isSolidF(x, y)) {
                if (!passedWall) {
                    passedWall = true
                    continue
                }
                return d
            }
        }
        return best
    }

    private fun gaussian(): Float {
        // Approximate N(0,1) via Irwin-Hall sum
        var s = 0f
        for (i in 0 until 4) s += Random.nextFloat()
        return (s - 2f) * 1.25f
    }
}
