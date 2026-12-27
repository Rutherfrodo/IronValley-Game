package pl.ironvolley.tanks

import android.graphics.Color
import android.graphics.PointF
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

class GameEngine(val sound: SoundEngine) {

    var config: GameConfig = GameConfig()
    var screen: AppScreen = AppScreen.MENU
    var phase: TurnPhase = TurnPhase.AIMING

    lateinit var terrain: Terrain
    var activeBiome: BiomeTheme = BiomeTheme.NIGHT_VALLEY
    val tanks: ArrayList<Tank> = ArrayList()
    val crates: ArrayList<Crate> = ArrayList()
    val projectiles: ArrayList<Projectile> = ArrayList()
    val particles: ArrayList<Particle> = ArrayList()
    val shockwaves: ArrayList<Shockwave> = ArrayList()
    val beams: ArrayList<BeamEffect> = ArrayList()
    val lightnings: ArrayList<LightningArc> = ArrayList()
    val blackHoles: ArrayList<BlackHoleEffect> = ArrayList()
    val firePools: ArrayList<FirePool> = ArrayList()
    val muzzleBlasts: ArrayList<MuzzleBlast> = ArrayList()
    val floatingTexts: ArrayList<FloatingText> = ArrayList()

    var currentTankIndex: Int = 0
    var roundNumber: Int = 1
    var turnsInRound: Int = 0
    var wind: Float = 0f
    var gravity: Float = 360f
    var botSpeedMultiplier: Float = 1f
    var nextCrateId: Int = 1

    // Timers
    private var transitionTimer: Float = 0f
    private var resolveTimer: Float = 0f
    private var botThinkTimer: Float = 0f
    private var botPlan: BotPlan? = null
    private var botMovedSoFar: Float = 0f
    var globalTime: Float = 0f
    var weaponDrawerOpen: Boolean = false

    // Camera state (world space center)
    var camX: Float = 700f
    var camY: Float = 400f
    var targetCamX: Float = 700f
    var targetCamY: Float = 400f
    var overviewZoom: Boolean = false
    var userPanning: Boolean = false
    var shakeMag: Float = 0f
    var bannerText: String = ""
    var bannerTimer: Float = 0f

    // Track ambient sky objects
    val stars: ArrayList<FloatArray> = ArrayList() // x(0..1), y(0..0.65), size, phase
    val clouds: ArrayList<FloatArray> = ArrayList() // x, y, w, speed

    var winner: Tank? = null

    init {
        initAmbient()
        startDemoBackground()
    }

    private fun initAmbient() {
        stars.clear()
        for (i in 0 until 110) {
            stars.add(
                floatArrayOf(
                    Random.nextFloat(),
                    Random.nextFloat() * 0.62f,
                    0.9f + Random.nextFloat() * 2.2f,
                    Random.nextFloat() * 6.28f
                )
            )
        }
        clouds.clear()
        for (i in 0 until 9) {
            clouds.add(
                floatArrayOf(
                    Random.nextFloat() * 1.4f - 0.2f,
                    0.08f + Random.nextFloat() * 0.30f,
                    0.12f + Random.nextFloat() * 0.14f,
                    0.004f + Random.nextFloat() * 0.008f
                )
            )
        }
    }

    fun startDemoBackground() {
        activeBiome = BiomeTheme.NIGHT_VALLEY
        terrain = Terrain(1400, 720, activeBiome)
        tanks.clear()
        crates.clear()
        projectiles.clear()
        particles.clear()
        shockwaves.clear()
        beams.clear()
        lightnings.clear()
        blackHoles.clear()
        firePools.clear()
        floatingTexts.clear()
        camX = 700f; camY = 380f
        targetCamX = camX; targetCamY = camY
        screen = AppScreen.MENU
        spawnTankPreviewPair()
        muzzleBlasts.clear()
    }

    private fun spawnTankPreviewPair() {
        val t1 = Tank(0, "Gracz 1", false, TANK_PALETTES[0][0], TANK_PALETTES[0][1], TANK_PALETTES[0][2])
        t1.x = 290f; t1.y = terrain.findSurfaceY(t1.x).toFloat(); t1.angleDeg = 46f
        val t2 = Tank(1, "Bot 1", true, TANK_PALETTES[1][0], TANK_PALETTES[1][1], TANK_PALETTES[1][2])
        t2.x = 1100f; t2.y = terrain.findSurfaceY(t2.x).toFloat(); t2.angleDeg = 136f
        tanks.add(t1); tanks.add(t2)
    }

    fun startNewMatch() {
        if (::terrain.isInitialized) terrain.recycle()
        val biomeIdx = if (config.biomeIndex == 4) Random.nextInt(BiomeTheme.entries.size) else config.biomeIndex.coerceIn(0, BiomeTheme.entries.size - 1)
        activeBiome = BiomeTheme.entries[biomeIdx]
        val ms = config.mapSize
        terrain = Terrain(ms.worldW, ms.worldH, activeBiome)

        tanks.clear(); crates.clear(); projectiles.clear(); particles.clear()
        shockwaves.clear(); beams.clear(); lightnings.clear(); blackHoles.clear()
        firePools.clear(); floatingTexts.clear()

        val humans = config.humanPlayers.coerceIn(0, 4)
        val bots = config.botPlayers.coerceIn(0, 5)
        var total = humans + bots
        if (total < 2) total = 2
        if (total > 6) total = 6

        val usedPositions = ArrayList<Float>()
        val margin = 120f
        val usable = (terrain.width - margin * 2f)
        val spacing = usable / maxOf(1, total - 1)

        var idx = 0
        for (h in 0 until humans) {
            if (idx >= 6) break
            val pal = TANK_PALETTES[idx % TANK_PALETTES.size]
            val t = Tank(idx, "Gracz ${h + 1}", false, pal[0], pal[1], pal[2])
            usedPositions.add(margin + idx * spacing + (Random.nextFloat() - 0.5f) * minOf(90f, spacing * 0.25f))
            setupTankStart(t, usedPositions.last())
            tanks.add(t)
            idx++
            muzzleBlasts.clear()
        }
        var botNum = 1
        while (idx < total && idx < 6) {
            val pal = TANK_PALETTES[idx % TANK_PALETTES.size]
            val t = Tank(idx, "Bot $botNum", true, pal[0], pal[1], pal[2])
            usedPositions.add(margin + idx * spacing + (Random.nextFloat() - 0.5f) * minOf(90f, spacing * 0.25f))
            setupTankStart(t, usedPositions.last())
            tanks.add(t)
            botNum++
            idx++
        }

        // Shuffle turn order slightly? Keep Player 1 starting for clear UX
        roundNumber = 1
        turnsInRound = 0
        currentTankIndex = 0
        winner = null
        weaponDrawerOpen = false
        overviewZoom = false
        userPanning = false
        rollWind()
        screen = AppScreen.PLAYING
        beginTurn(currentTankIndex)

        // Drop one opening crate in the air so players immediately notice parachute supply drops!
        spawnSupplyCrates(1)
    }

    private fun setupTankStart(t: Tank, rawX: Float) {
        t.x = rawX.coerceIn(75f, (terrain.width - 75).toFloat())
        // Slightly flatten ground right underneath spawn for neat placement
        val sy = terrain.findSurfaceY(t.x).toFloat()
        t.y = sy
        t.tiltAngle = terrain.getSlopeAngle(t.x, t.y)
        t.angleDeg = if (t.x < terrain.width * 0.5f) 48f else 132f
        t.power = 54f
        t.maxMoveFuel = 96f
        t.moveFuel = t.maxMoveFuel
        // Base 2 starter infinite weapons
        t.ammo.clear()
        t.ammo[WeaponId.STANDARD] = -1
        t.ammo[WeaponId.LIGHT_MORTAR] = -1
        if (config.arsenalMode == ArsenalMode.SANDBOX) {
            for (def in Weapons.NON_STARTERS) {
                t.ammo[def.id] = 3
            }
        }
        t.selectedWeapon = WeaponId.STANDARD
    }

    fun activeTank(): Tank? = tanks.getOrNull(currentTankIndex)?.takeIf { it.alive }

    private fun rollWind() {
        val m = config.windMode.maxWind
        wind = if (m <= 0f) 0f else (Random.nextFloat() * 2f - 1f) * m
    }

    private fun beginTurn(index: Int) {
        currentTankIndex = index
        val t = activeTank() ?: return
        t.maxMoveFuel = if (t.frozenTurns > 0) {
            t.frozenTurns--
            48f
        } else 96f
        t.moveFuel = t.maxMoveFuel
        if (!t.hasAmmo(t.selectedWeapon)) {
            t.selectedWeapon = WeaponId.STANDARD
        }
        userPanning = false
        weaponDrawerOpen = false
        targetCamX = t.x
        targetCamY = t.y - 60f
        showBanner("Runda $roundNumber  •  ${t.name}")
        if (t.isBot) {
            phase = TurnPhase.BOT_THINKING
            botPlan = BotAI.planTurn(t, tanks, crates, terrain, wind, gravity, config.difficulty)
            botThinkTimer = 0f
            botMovedSoFar = 0f
        } else {
            phase = TurnPhase.AIMING
        }
    }

     fun showBanner(text: String) {
        bannerText = text
        bannerTimer = 1.9f
    }

    fun moveActiveTank(dir: Float, dt: Float) {
        if (phase != TurnPhase.AIMING) return
        val t = activeTank() ?: return
        moveTankStep(t, dir, dt)
    }

    private fun moveTankStep(t: Tank, dir: Float, dt: Float): Boolean {
        if (t.moveFuel <= 0f) return false
        val speed = 82f
        val step = dir * speed * dt
        val nextX = (t.x + step).coerceIn(26f, (terrain.width - 26).toFloat())
        val dx = abs(nextX - t.x)
        if (dx < 0.05f) return false
        val curY = t.y
        val nextSurface = terrain.findSurfaceY(nextX, maxOf(0f, curY - 26f)).toFloat()
        // Reject steep vertical cliffs
        if (curY - nextSurface > 17f) return false
        t.x = nextX
        t.y = nextSurface
        t.tiltAngle = terrain.getSlopeAngle(t.x, t.y)
        t.moveFuel = (t.moveFuel - dx).coerceAtLeast(0f)
        t.wheelPhase += step * 0.25f
        t.angleDeg = if (dir > 0f && t.angleDeg > 90f) 180f - t.angleDeg else if (dir < 0f && t.angleDeg < 90f) 180f - t.angleDeg else t.angleDeg
        if (Random.nextFloat() < 0.35f) {
            particles.add(
                Particle(
                    t.x - dir * 16f, t.y - 2f,
                    -dir * (10f + Random.nextFloat() * 20f), -(15f + Random.nextFloat() * 25f),
                    0.35f, 0.35f, 4f, Color.argb(150, 175, 165, 155), 0.1f
                )
            )
        }
        checkCratePickup(t)
        return true
    }

   fun fireActiveWeapon() {
        if (phase != TurnPhase.AIMING && phase != TurnPhase.BOT_THINKING) return
        val t = activeTank() ?: return
        if (!t.hasAmmo(t.selectedWeapon)) t.selectedWeapon = WeaponId.STANDARD
        val wid = t.selectedWeapon
        val def = Weapons.get(wid)

        val blastScale = when {
            wid == WeaponId.MINI_NUKE || wid == WeaponId.THERMOBARIC -> 1.65f
            def.category == WeaponCategory.HEAVY -> 1.45f
            def.category == WeaponCategory.CLUSTER -> 1.25f
            def.category == WeaponCategory.ENERGY -> 1.2f
            else -> 1.0f
        }
        val (blastCore, blastOuter) = when (wid) {
            WeaponId.PLASMA_ORB, WeaponId.TESLA_LIGHTNING, WeaponId.CRYO_FREEZE, WeaponId.TELEPORTER ->
                Pair(Color.rgb(235, 255, 255), Color.rgb(72, 218, 255))
            WeaponId.BLACK_HOLE, WeaponId.ORBITAL_LASER, WeaponId.CHAOS_GRENADE, WeaponId.CHAOS_FIREWORK ->
                Pair(Color.rgb(255, 240, 255), Color.rgb(218, 72, 255))
            WeaponId.ACID_GLOB ->
                Pair(Color.rgb(245, 255, 195), Color.rgb(122, 245, 48))
            else ->
                Pair(Color.rgb(255, 252, 210), Color.rgb(255, 118, 28))
        }

        t.consumeAmmo(wid)
        t.shotsFired++
        t.recoil = 11f * blastScale.coerceAtMost(1.38f)
        t.muzzleFlash = 0.24f
        shakeMag = maxOf(shakeMag, 4.8f * blastScale)
        weaponDrawerOpen = false
        overviewZoom = false
        userPanning = false
        sound.playShoot()

        val rad = t.angleDeg * PI.toFloat() / 180f
        val muzzleX = t.x + cos(rad) * 28f
        val muzzleY = (t.y - 16f) - sin(rad) * 28f
        val baseSpeed = 840f * def.speedScale * (t.power / 100f)

        if (wid == WeaponId.TRIPLE_BURST) {
            for (dAng in floatArrayOf(-4.5f, 0f, 4.5f)) {
                val r = (t.angleDeg + dAng) * PI.toFloat() / 180f
                spawnProjectile(t.id, wid, muzzleX, muzzleY, cos(r) * baseSpeed, -sin(r) * baseSpeed)
            }
        } else {
            spawnProjectile(t.id, wid, muzzleX, muzzleY, cos(rad) * baseSpeed, -sin(rad) * baseSpeed)
        }

        // Kierunkowy rozbłysk lufy + mała fala ciśnienia
        muzzleBlasts.add(
            MuzzleBlast(
                x = muzzleX, y = muzzleY, angleRad = rad,
                life = 0.24f, maxLife = 0.24f, scale = blastScale,
                colorCore = blastCore, colorOuter = blastOuter
            )
        )
        shockwaves.add(
            Shockwave(
                x = muzzleX + cos(rad) * 10f,
                y = muzzleY - sin(rad) * 10f,
                radius = 4f,
                maxRadius = 26f * blastScale,
                life = 0.20f, maxLife = 0.20f,
                color = blastOuter,
                strokeWidth = 3.5f
            )
        )

        // Szybkie iskry wylotowe (ze smugą)
        val sparkCount = (10 * blastScale).toInt().coerceIn(9, 18)
        for (i in 0 until sparkCount) {
            val spread = (Random.nextFloat() - 0.5f) * 0.62f
            val sp = (145f + Random.nextFloat() * 195f) * (0.85f + blastScale * 0.22f)
            val life = 0.22f + Random.nextFloat() * 0.22f
            particles.add(
                Particle(
                    x = muzzleX, y = muzzleY,
                    vx = cos(rad + spread) * sp,
                    vy = -sin(rad + spread) * sp,
                    life = life, maxLife = life,
                    size = 2.6f + Random.nextFloat() * 2.4f,
                    color = if (i % 3 == 0) blastCore else blastOuter,
                    gravityScale = 0.38f,
                    fadeOut = true,
                    isGlow = true,
                    isSmoke = false
                )
            )
        }

        // Kłęby dymu prochowego unoszące się ku górze
        val smokeCount = (7 * blastScale).toInt().coerceIn(6, 12)
        for (i in 0 until smokeCount) {
            val spread = (Random.nextFloat() - 0.5f) * 0.95f
            val sp = 28f + Random.nextFloat() * 78f
            val life = 0.55f + Random.nextFloat() * 0.45f
            val shade = 185 + Random.nextInt(50)
            particles.add(
                Particle(
                    x = muzzleX + cos(rad) * Random.nextFloat() * 6f,
                    y = muzzleY - sin(rad) * Random.nextFloat() * 6f,
                    vx = cos(rad + spread) * sp,
                    vy = -sin(rad + spread) * sp - 12f,
                    life = life, maxLife = life,
                    size = 5.5f + Random.nextFloat() * 5.0f * blastScale,
                    color = Color.argb(145, shade, shade - 4, shade - 10),
                    gravityScale = -0.09f,
                    fadeOut = true,
                    isGlow = false,
                    isSmoke = true
                )
            )
        }

        phase = TurnPhase.RESOLVING
        resolveTimer = 0f
    }

    private fun spawnProjectile(
        ownerId: Int,
        wid: WeaponId,
        x: Float, y: Float,
        vx: Float, vy: Float,
        isSub: Boolean = false,
        generation: Int = 0
    ): Projectile {
        val bounces = when (wid) {
            WeaponId.BOUNCY_BALL -> 4
            WeaponId.FROG_HOPPER -> 3
            else -> 0
        }
        val r = when (wid) {
            WeaponId.MINI_NUKE, WeaponId.HEAVY_SHELL, WeaponId.BLACK_HOLE, WeaponId.DIRT_BUILDER -> 7f
            WeaponId.SHRAPNEL_RAIN -> 3.5f
            else -> if (isSub) 4f else 5.5f
        }
        val p = Projectile(
            ownerId = ownerId, weapon = wid, x = x, y = y, vx = vx, vy = vy,
            isSub = isSub, bouncesLeft = bounces, generation = generation, radius = r
        )
        projectiles.add(p)
        return p
    }

    fun update(rawDt: Float) {
        val dt = rawDt.coerceIn(0.001f, 0.05f)
        globalTime += dt

        // Update drifting clouds always
        for (c in clouds) {
            c[0] += c[3] * dt
            if (c[0] > 1.25f) c[0] = -0.28f
        }

        if (screen == AppScreen.MENU) {
            camX = 700f + sin(globalTime * 0.2f) * 90f
            camY = 390f
            return
        }

        if (bannerTimer > 0f) bannerTimer = (bannerTimer - dt).coerceAtLeast(0f)
        shakeMag = (shakeMag - dt * 28f).coerceAtLeast(0f)

        val simDt = if (phase == TurnPhase.RESOLVING && activeTank()?.isBot == true) dt * botSpeedMultiplier else dt

        // Decay tank muzzle flashes & recoil + apply gravity
        for (t in tanks) {
            if (!t.alive) continue
            t.recoil = (t.recoil - dt * 36f).coerceAtLeast(0f)
            t.muzzleFlash = (t.muzzleFlash - dt).coerceAtLeast(0f)
            updateTankGravity(t, dt)
        }

        updateCrates(simDt)
        updateProjectiles(simDt)
        updateBlackHoles(simDt)
        updateFirePools(simDt)
        updateEffects(dt)

        if (phase == TurnPhase.BOT_THINKING) {
            updateBotThinking(dt * botSpeedMultiplier)
        } else if (phase == TurnPhase.RESOLVING) {
            resolveTimer += simDt
            val anyBusy = projectiles.isNotEmpty() || blackHoles.isNotEmpty() || firePools.isNotEmpty() ||
                tanks.any { it.alive && it.falling } || crates.any { it.alive && it.parachuteOpen }
            if (!anyBusy || resolveTimer > 13.5f) {
                if (resolveTimer > 13.5f) {
                    projectiles.clear(); blackHoles.clear(); firePools.clear()
                }
                checkWinOrNextTurn()
            }
        } else if (phase == TurnPhase.TURN_TRANSITION) {
            transitionTimer -= dt
            if (transitionTimer <= 0f) {
                advanceToNextTank()
            }
        }

        // Smooth camera tracking
        if (!userPanning) {
            if (phase == TurnPhase.RESOLVING && projectiles.isNotEmpty()) {
                val lead = projectiles[0]
                targetCamX = lead.x
                targetCamY = lead.y.coerceIn(100f, terrain.height - 120f)
            } else if (phase == TurnPhase.RESOLVING && blackHoles.isNotEmpty()) {
                targetCamX = blackHoles[0].x
                targetCamY = blackHoles[0].y
            } else if (!overviewZoom) {
                activeTank()?.let {
                    targetCamX = it.x
                    targetCamY = it.y - 55f
                }
            }
        }
        val lerp = (dt * 5.2f).coerceAtMost(1f)
        camX += (targetCamX - camX) * lerp
        camY += (targetCamY - camY) * lerp
    }

    private fun updateTankGravity(t: Tank, dt: Float) {
        val belowSolid = terrain.isSolidF(t.x, t.y + 1f) || terrain.isSolidF(t.x - 10f, t.y + 1f) || terrain.isSolidF(t.x + 10f, t.y + 1f)
        if (!belowSolid && t.y < terrain.height + 30f) {
            if (!t.falling) {
                t.falling = true
                t.fallStartY = t.y
            }
            t.vy += gravity * 0.9f * dt
            t.y += t.vy * dt
            if (t.y >= terrain.height - 4f) {
                t.y = (terrain.height - 4f)
                t.falling = false
                t.vy = 0f
                damageTank(t, 12, -1, "UPADEK")
            }
        } else {
            if (t.falling) {
                val fellDist = t.y - t.fallStartY
                t.falling = false
                t.vy = 0f
                if (fellDist > 85f) {
                    val dmg = ((fellDist - 60f) * 0.14f).toInt().coerceIn(3, 25)
                    damageTank(t, dmg, -1, "UPADEK")
                }
            }
            // Pull up slightly if buried slightly
            var lift = 0
            while (terrain.isSolidF(t.x, t.y - 1f) && lift < 18) {
                t.y -= 1f
                lift++
            }
            t.tiltAngle = terrain.getSlopeAngle(t.x, t.y)
        }
        checkCratePickup(t)
    }

    private fun updateBotThinking(dt: Float) {
        val t = activeTank() ?: return
        val plan = botPlan ?: return
        botThinkTimer += dt

        // Move smoothly toward target delta first
        val targetMove = plan.moveDeltaX
        if (abs(targetMove - botMovedSoFar) > 4f && botThinkTimer < 1.1f) {
            val dir = if (targetMove > botMovedSoFar) 1f else -1f
            val prevX = t.x
            moveTankStep(t, dir, dt)
            botMovedSoFar += (t.x - prevX)
        }

        // Smoothly sweep turret angle and power
        t.selectedWeapon = plan.weapon
        t.angleDeg += (plan.angleDeg - t.angleDeg) * minOf(1f, dt * 6f)
        t.power += (plan.power - t.power) * minOf(1f, dt * 6f)

        if (botThinkTimer >= 1.35f) {
            t.angleDeg = plan.angleDeg
            t.power = plan.power
            fireActiveWeapon()
        }
    }

    private fun updateProjectiles(dt: Float) {
        val spawned = ArrayList<Projectile>()
        val iter = projectiles.iterator()
        while (iter.hasNext()) {
            val p = iter.next()
            if (!p.alive) {
                iter.remove()
                continue
            }
            p.age += dt
            val def = Weapons.get(p.weapon)

            if (p.age > p.maxAge || p.x < -500f || p.x > terrain.width + 500f || p.y > terrain.height + 160f) {
                iter.remove()
                continue
            }

            // Special flight behaviors
            when (p.weapon) {
                WeaponId.CLUSTER_BOMB -> {
                    if (!p.isSub && !p.splitDone && p.vy > 10f && p.age > 0.35f) {
                        p.splitDone = true
                        sound.playBounce()
                        for (i in -2..2) {
                            spawned.add(
                                Projectile(p.ownerId, p.weapon, p.x, p.y, p.vx + i * 52f, p.vy - 35f, isSub = true, radius = 4f)
                            )
                        }
                        spawnBurst(p.x, p.y, 12, def.colorPrimary, 110f)
                        p.alive = false
                        iter.remove()
                        continue
                    }
                }
                WeaponId.CARPET_STRIKE -> {
                    if (!p.isSub && p.vy > -60f && p.generation < 6) {
                        p.subTimer += dt
                        if (p.subTimer >= 0.16f) {
                            p.subTimer = 0f
                            p.generation++
                            spawned.add(
                                Projectile(p.ownerId, p.weapon, p.x, p.y + 4f, p.vx * 0.25f, 40f, isSub = true, radius = 4f)
                            )
                        }
                    }
                }
                WeaponId.SHRAPNEL_RAIN -> {
                    if (!p.isSub && !p.splitDone && p.vy > 30f && p.age > 0.3f) {
                        p.splitDone = true
                        sound.playBounce()
                        for (i in 0 until 9) {
                            val ox = (i - 4) * 32f
                            spawned.add(
                                Projectile(p.ownerId, p.weapon, p.x, p.y, p.vx * 0.3f + ox, 180f + Random.nextFloat() * 90f, isSub = true, radius = 3.2f)
                            )
                        }
                        spawnBurst(p.x, p.y, 14, def.colorPrimary, 140f)
                        p.alive = false
                        iter.remove()
                        continue
                    }
                }
                WeaponId.CHAOS_FIREWORK -> {
                    if (!p.isSub && !p.splitDone && p.vy > 15f && p.age > 0.35f) {
                        p.splitDone = true
                        sound.playBoomSmall()
                        val rainbow = intArrayOf(
                            Color.rgb(255, 80, 180), Color.rgb(80, 255, 220),
                            Color.rgb(255, 230, 80), Color.rgb(160, 110, 255)
                        )
                        for (i in 0 until 8) {
                            val a = (i * 45f + Random.nextFloat() * 18f) * PI.toFloat() / 180f
                            val sp = 140f + Random.nextFloat() * 90f
                            spawned.add(
                                Projectile(p.ownerId, p.weapon, p.x, p.y, cos(a) * sp, sin(a) * sp - 40f, isSub = true, radius = 4f)
                            )
                            particles.add(Particle(p.x, p.y, cos(a) * sp * 0.6f, sin(a) * sp * 0.6f, 0.55f, 0.55f, 6f, rainbow[i % rainbow.size], 0.2f, isGlow = true))
                        }
                        p.alive = false
                        iter.remove()
                        continue
                    }
                }
                WeaponId.ARC_BOOMERANG -> {
                    if (p.age > 0.72f) {
                        if (!p.splitDone && p.age > 0.75f) {
                            p.splitDone = true
                            p.generation = if (p.vx >= 0f) -1 else 1
                        }
                        p.vx += (if (p.generation < 0) -460f else 460f) * dt
                    }
                }
                WeaponId.HOMING_MISSILE -> {
                    if (p.age > 0.42f) {
                        val target = tanks.filter { it.alive && it.id != p.ownerId }
                            .minByOrNull { hypot(it.x - p.x, it.y - 12f - p.y) }
                        if (target != null) {
                            val dist = hypot(target.x - p.x, (target.y - 12f) - p.y)
                            if (dist < 380f) {
                                val speed = maxOf(260f, hypot(p.vx, p.vy))
                                val dirX = (target.x - p.x) / maxOf(1f, dist)
                                val dirY = ((target.y - 12f) - p.y) / maxOf(1f, dist)
                                p.vx += (dirX * speed - p.vx) * minOf(1f, dt * 4.5f)
                                p.vy += (dirY * speed - p.vy) * minOf(1f, dt * 4.5f)
                            }
                        }
                    }
                }
                else -> {}
            }

            // Rolling iron ball along terrain
            if (p.rolling) {
                p.subTimer += dt
                val surfY = terrain.findSurfaceY(p.x, maxOf(0f, p.y - 14f)).toFloat()
                val slope = terrain.getSlopeAngle(p.x, surfY)
                p.vx += sin(slope) * 420f * dt
                p.vx *= (1f - 0.5f * dt)
                p.x += p.vx * dt
                p.y = terrain.findSurfaceY(p.x, maxOf(0f, p.y - 18f)).toFloat() - 5f
                val hitTank = findHitTank(p, 16f)
                if (hitTank != null || p.subTimer > 4.2f || (abs(p.vx) < 18f && p.subTimer > 0.9f)) {
                    detonateProjectile(p, spawned)
                    p.alive = false
                    iter.remove()
                }
                continue
            }

            // Driller digging through terrain
            if (p.drilling) {
                val spd = maxOf(120f, hypot(p.vx, p.vy))
                val step = spd * 0.42f * dt
                p.x += (p.vx / spd) * step
                p.y += (p.vy / spd) * step
                p.drillDistance += step
                terrain.carveCircle(p.x, p.y, 11f, Color.argb(140, 28, 18, 10))
                if (Random.nextFloat() < 0.7f) {
                    particles.add(Particle(p.x, p.y, (Random.nextFloat() - 0.5f) * 90f, -60f - Random.nextFloat() * 70f, 0.4f, 0.4f, 4f, activeBiome.dirtMain, 1f))
                }
                if (p.drillDistance > 92f || findHitTank(p, 20f) != null || p.y > terrain.height - 16f) {
                    detonateProjectile(p, spawned)
                    p.alive = false
                    iter.remove()
                }
                continue
            }

            // Integrate velocity & substep collision
            val prevX = p.x
            val prevY = p.y
            p.vx += wind * def.windFactor * dt
            p.vy += gravity * def.gravityFactor * dt

            val steps = 4
            var collided = false
            for (s in 1..steps) {
                val tx = prevX + (p.vx * dt) * (s.toFloat() / steps)
                val ty = prevY + (p.vy * dt) * (s.toFloat() / steps)
                p.x = tx
                p.y = ty

                // Shoot-to-collect supply crates!
                val hitCrate = crates.firstOrNull { it.alive && hypot(it.x - tx, it.y - ty) < 22f }
                if (hitCrate != null) {
                    val owner = tanks.firstOrNull { it.id == p.ownerId && it.alive }
                    if (owner != null) {
                        collectCrate(owner, hitCrate)
                    }
                }

                // Direct tank hit (ignore own tank in first 0.2s)
                val hitTank = findHitTank(p, if (p.age < 0.22f) 0f else 18f)
                if (hitTank != null) {
                    detonateProjectile(p, spawned, hitTank)
                    collided = true
                    break
                }

                if (terrain.isSolidF(tx, ty)) {
                    if (p.weapon == WeaponId.GROUND_DRILLER && !p.drilling) {
                        p.drilling = true
                        sound.playBounce()
                        break
                    } else if (p.weapon == WeaponId.IRON_ROLLER && !p.rolling) {
                        p.rolling = true
                        p.subTimer = 0f
                        p.vx = p.vx.coerceIn(-180f, 180f)
                        if (abs(p.vx) < 40f) p.vx = if (p.vx >= 0f) 60f else -60f
                        break
                    } else if ((p.weapon == WeaponId.BOUNCY_BALL || p.weapon == WeaponId.FROG_HOPPER) && p.bouncesLeft > 0) {
                        p.bouncesLeft--
                        sound.playBounce()
                        val (nx, ny) = terrain.getNormal(tx, ty)
                        val dot = p.vx * nx + p.vy * ny
                        p.vx = (p.vx - 2f * dot * nx) * 0.78f
                        p.vy = (p.vy - 2f * dot * ny) * 0.78f
                        p.x = tx + nx * 5f
                        p.y = ty + ny * 5f
                        if (p.weapon == WeaponId.FROG_HOPPER) {
                            explodeAt(tx, ty, p.ownerId, 20, 40f, 24f, def.colorPrimary, def.colorSecondary, false)
                        } else {
                            terrain.carveCircle(tx, ty, 10f)
                            spawnBurst(tx, ty, 6, def.colorPrimary, 80f)
                        }
                        break
                    } else {
                        detonateProjectile(p, spawned)
                        collided = true
                        break
                    }
                }
            }

            // Record trail
            if (!collided && p.alive) {
                p.trail.add(PointF(p.x, p.y))
                if (p.trail.size > 26) p.trail.removeAt(0)
                if (Random.nextFloat() < 0.65f) {
                    particles.add(
                        Particle(
                            p.x, p.y,
                            (Random.nextFloat() - 0.5f) * 18f, (Random.nextFloat() - 0.5f) * 18f,
                            0.28f, 0.28f, if (p.weapon == WeaponId.MINI_NUKE) 4.5f else 3f,
                            def.colorPrimary, 0.02f, isGlow = true
                        )
                    )
                }
            }

            if (collided) {
                p.alive = false
                iter.remove()
            }
        }
        if (spawned.isNotEmpty()) {
            projectiles.addAll(spawned)
        }
    }

    private fun findHitTank(p: Projectile, radius: Float): Tank? {
        if (radius <= 0f) return null
        for (t in tanks) {
            if (!t.alive) continue
            if (t.id == p.ownerId && p.age < 0.25f) continue
            if (hypot(t.x - p.x, (t.y - 12f) - p.y) <= radius) return t
        }
        return null
    }

    private fun detonateProjectile(p: Projectile, spawned: ArrayList<Projectile>, directTank: Tank? = null) {
        val def = Weapons.get(p.weapon)
        val x = p.x
        val y = p.y

        if (directTank != null && p.ownerId != directTank.id) {
            tanks.firstOrNull { it.id == p.ownerId }?.let { it.directHits++ }
        }

        when (p.weapon) {
            WeaponId.TELEPORTER -> {
                val shooter = tanks.firstOrNull { it.id == p.ownerId && it.alive }
                if (shooter != null) {
                    spawnBurst(shooter.x, shooter.y - 12f, 24, def.colorPrimary, 160f)
                    shooter.x = x.coerceIn(28f, (terrain.width - 28).toFloat())
                    shooter.y = terrain.findSurfaceY(shooter.x, maxOf(0f, y - 36f)).toFloat() - 2f
                    shooter.falling = false; shooter.vy = 0f
                    shockwaves.add(Shockwave(shooter.x, shooter.y - 10f, 8f, 70f, 0.48f, 0.48f, def.colorPrimary, 6f))
                    spawnBurst(shooter.x, shooter.y - 12f, 28, def.colorSecondary, 180f)
                    floatingTexts.add(FloatingText(shooter.x, shooter.y - 40f, "SKOK!", def.colorPrimary, 1.2f))
                    sound.playTeleport()
                }
            }
            WeaponId.DIRT_BUILDER -> {
                terrain.addDirtCircle(x, y, def.craterRadius)
                shockwaves.add(Shockwave(x, y, 8f, def.craterRadius * 1.2f, 0.42f, 0.42f, def.colorPrimary, 5f))
                spawnBurst(x, y - 10f, 18, def.colorPrimary, 120f)
                sound.playBounce()
            }
            WeaponId.RUSSIAN_DOLL -> {
                explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false)
                if (p.generation < 2) {
                    val count = if (p.generation == 0) 3 else 2
                    for (i in 0 until count) {
                        val vx = (i - (count - 1) * 0.5f) * 95f + (Random.nextFloat() - 0.5f) * 28f
                        val vy = -(185f + Random.nextFloat() * 75f)
                        spawned.add(Projectile(p.ownerId, p.weapon, x, y - 8f, vx, vy, isSub = true, generation = p.generation + 1, radius = 4f))
                    }
                }
            }
            WeaponId.ORBITAL_LASER -> {
                sound.playLaser()
                beams.add(BeamEffect(x, 0f, terrain.height.toFloat(), 0.9f, 0.9f, 52f, def.colorPrimary))
                terrain.carveVerticalBeam(x, def.craterRadius)
                shakeMag = maxOf(shakeMag, 16f)
                for (t in tanks) {
                    if (!t.alive) continue
                    if (abs(t.x - x) <= def.blastRadius) {
                        val ratio = 1f - (abs(t.x - x) / def.blastRadius) * 0.55f
                        damageTank(t, (def.damage * ratio).toInt(), p.ownerId)
                    }
                }
                spawnBurst(x, y, 36, def.colorPrimary, 260f)
            }
            WeaponId.TESLA_LIGHTNING -> {
                sound.playThunder()
                addLightningChain(x, y, p.ownerId, def)
                terrain.carveCircle(x, y, def.craterRadius)
                shakeMag = maxOf(shakeMag, 10f)
            }
            WeaponId.METEOR_SHOWER -> {
                explodeAt(x, y, p.ownerId, 20, 44f, 26f, def.colorPrimary, def.colorSecondary, false)
                for (i in 0 until 4) {
                    val mx = (x - 160f + i * 95f + (Random.nextFloat() - 0.5f) * 40f).coerceIn(30f, (terrain.width - 30).toFloat())
                    val my = -40f - i * 110f
                    spawned.add(
                        Projectile(p.ownerId, WeaponId.HEAVY_SHELL, mx, my, 85f + (Random.nextFloat() - 0.5f) * 35f, 430f, isSub = true, radius = 7.5f)
                    )
                }
            }
            WeaponId.BLACK_HOLE -> {
                sound.playLaser()
                blackHoles.add(BlackHoleEffect(p.ownerId, x, y, 1.65f))
                shakeMag = maxOf(shakeMag, 12f)
            }
            WeaponId.ACID_GLOB -> {
                explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false)
                if (!p.isSub) {
                    for (i in -2..2) {
                        spawned.add(
                            Projectile(p.ownerId, p.weapon, x, y - 6f, i * 48f, -110f - Random.nextFloat() * 70f, isSub = true, radius = 3.8f)
                        )
                    }
                }
            }
            WeaponId.NAPALM -> {
                explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, false)
                for (dir in intArrayOf(-1, 1)) {
                    for (k in 0..2) {
                        firePools.add(FirePool(p.ownerId, x, y - 4f, dir * (28f + k * 24f), 2.5f))
                    }
                }
            }
            WeaponId.CRYO_FREEZE -> {
                sound.playLaser()
                terrain.freezeCircle(x, y, def.blastRadius)
                shockwaves.add(Shockwave(x, y, 6f, def.blastRadius * 1.15f, 0.55f, 0.55f, def.colorPrimary, 7f))
                spawnBurst(x, y, 28, def.colorPrimary, 175f)
                for (t in tanks) {
                    if (!t.alive) continue
                    val d = hypot(t.x - x, (t.y - 12f) - y)
                    if (d <= def.blastRadius) {
                        damageTank(t, (def.damage * (1f - d / def.blastRadius * 0.45f)).toInt(), p.ownerId, "MRÓZ!")
                        t.frozenTurns = 1
                    }
                }
            }
            WeaponId.VOLCANO_MAKER -> {
                explodeAt(x, y, p.ownerId, 26, 48f, 34f, def.colorPrimary, def.colorSecondary, true)
                for (i in 0 until 7) {
                    val vx = (Random.nextFloat() * 2f - 1f) * 210f
                    val vy = -(260f + Random.nextFloat() * 170f)
                    spawned.add(Projectile(p.ownerId, WeaponId.STANDARD, x, y - 10f, vx, vy, isSub = true, radius = 4.5f))
                }
            }
            WeaponId.SEISMIC_QUAKE -> {
                sound.playBoomBig()
                terrain.carveCircle(x, y, def.craterRadius)
                shakeMag = maxOf(shakeMag, 19f)
                shockwaves.add(Shockwave(x, y, 10f, def.blastRadius, 0.72f, 0.72f, def.colorPrimary, 10f))
                shockwaves.add(Shockwave(x, y, 6f, def.blastRadius * 0.65f, 0.52f, 0.52f, def.colorSecondary, 6f))
                spawnBurst(x, y, 26, activeBiome.dirtMain, 220f)
                for (t in tanks) {
                    if (!t.alive) continue
                    val d = hypot(t.x - x, t.y - y)
                    if (d <= def.blastRadius) {
                        val factor = 1f - (d / def.blastRadius) * 0.6f
                        damageTank(t, (def.damage * factor).toInt(), p.ownerId)
                        t.vy -= 140f * factor
                        t.falling = true
                    }
                }
            }
            WeaponId.THERMOBARIC -> {
                explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, true)
                shockwaves.add(Shockwave(x, y, 12f, def.blastRadius * 1.25f, 0.62f, 0.62f, Color.rgb(255, 220, 120), 9f))
                for (t in tanks) {
                    if (!t.alive) continue
                    val d = hypot(t.x - x, (t.y - 12f) - y)
                    if (d <= def.blastRadius * 1.3f) {
                        val dir = if (t.x >= x) 1f else -1f
                        t.x = (t.x + dir * (40f * (1f - d / (def.blastRadius * 1.35f)))).coerceIn(26f, (terrain.width - 26).toFloat())
                        t.y = terrain.findSurfaceY(t.x, maxOf(0f, t.y - 25f)).toFloat()
                    }
                }
            }
            WeaponId.MINI_NUKE -> {
                explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, true)
                shockwaves.add(Shockwave(x, y, 14f, def.blastRadius * 1.45f, 0.85f, 0.85f, Color.rgb(255, 248, 175), 14f))
                // Mushroom stem particles
                for (i in 0 until 45) {
                    particles.add(
                        Particle(
                            x + (Random.nextFloat() - 0.5f) * 28f,
                            y - Random.nextFloat() * 45f,
                            (Random.nextFloat() - 0.5f) * 65f,
                            -(90f + Random.nextFloat() * 190f),
                            1.1f + Random.nextFloat() * 0.5f, 1.6f,
                            10f + Random.nextFloat() * 16f,
                            if (i % 3 == 0) Color.rgb(255, 235, 110) else Color.rgb(255, 115, 42),
                            -0.08f, isGlow = true
                        )
                    )
                }
            }
            WeaponId.CHAOS_GRENADE -> {
                val blasts = 1 + Random.nextInt(3)
                val colors = intArrayOf(
                    Color.rgb(255, 65, 210), Color.rgb(255, 235, 60),
                    Color.rgb(75, 255, 220), Color.rgb(165, 85, 255)
                )
                for (b in 0 until blasts) {
                    val ox = (Random.nextFloat() - 0.5f) * 85f
                    val oy = (Random.nextFloat() - 0.5f) * 40f
                    val col = colors[b % colors.size]
                    explodeAt(x + ox, y + oy, p.ownerId, 26 + Random.nextInt(24), 72f, 44f, col, Color.WHITE, b == 0)
                }
                for (i in 0 until 6) {
                    val vx = (Random.nextFloat() * 2f - 1f) * 180f
                    val vy = -(180f + Random.nextFloat() * 140f)
                    spawned.add(Projectile(p.ownerId, WeaponId.CLUSTER_BOMB, x, y - 10f, vx, vy, isSub = true, radius = 4.2f))
                }
            }
            else -> {
                explodeAt(x, y, p.ownerId, def.damage, def.blastRadius, def.craterRadius, def.colorPrimary, def.colorSecondary, def.craterRadius >= 50f)
            }
        }
    }

    private fun addLightningChain(x: Float, y: Float, ownerId: Int, def: WeaponDef) {
        val skyPts = ArrayList<PointF>()
        val topX = x + (Random.nextFloat() - 0.5f) * 80f
        val segs = 10
        for (i in 0..segs) {
            val t = i.toFloat() / segs
            val px = topX + (x - topX) * t + if (i in 1 until segs) (Random.nextFloat() - 0.5f) * 46f else 0f
            val py = y * t
            skyPts.add(PointF(px, py))
        }
        lightnings.add(LightningArc(skyPts, 0.55f, 0.55f, def.colorPrimary))

        // Chain to nearby tanks
        for (t in tanks) {
            if (!t.alive) continue
            val d = hypot(t.x - x, (t.y - 12f) - y)
            if (d <= def.blastRadius) {
                val chain = ArrayList<PointF>()
                for (i in 0..5) {
                    val u = i / 5f
                    chain.add(
                        PointF(
                            x + (t.x - x) * u + (Random.nextFloat() - 0.5f) * 18f,
                            y + (t.y - 14f - y) * u + (Random.nextFloat() - 0.5f) * 18f
                        )
                    )
                }
                lightnings.add(LightningArc(chain, 0.5f, 0.5f, def.colorSecondary))
                damageTank(t, (def.damage * (1f - d / (def.blastRadius * 1.4f))).toInt().coerceAtLeast(14), ownerId, "PRĄD!")
            }
        }
        spawnBurst(x, y, 22, def.colorPrimary, 190f)
    }

    private fun explodeAt(
        x: Float, y: Float,
        ownerId: Int,
        damage: Int,
        blastRadius: Float,
        craterRadius: Float,
        colorA: Int,
        colorB: Int,
        big: Boolean
    ) {
        if (big) {
            sound.playBoomBig()
            shakeMag = maxOf(shakeMag, 14f)
        } else {
            sound.playBoomSmall()
            shakeMag = maxOf(shakeMag, 6.5f)
        }
        if (craterRadius > 1f) terrain.carveCircle(x, y, craterRadius)
        shockwaves.add(Shockwave(x, y, 6f, blastRadius * 1.05f, if (big) 0.55f else 0.36f, if (big) 0.55f else 0.36f, colorA, if (big) 9f else 5.5f))
        spawnBurst(x, y, if (big) 34 else 18, colorA, if (big) 240f else 155f)
        spawnBurst(x, y, if (big) 20 else 10, colorB, if (big) 170f else 110f)
        // Dirt debris chunks
        val chunks = if (big) 14 else 6
        for (i in 0 until chunks) {
            val a = -Random.nextFloat() * PI.toFloat()
            val sp = 90f + Random.nextFloat() * 190f
            particles.add(Particle(x, y, cos(a) * sp, sin(a) * sp - 40f, 0.9f, 0.9f, 3.5f + Random.nextFloat() * 3f, activeBiome.dirtMain, 1.1f))
        }

        if (damage > 0) {
            for (t in tanks) {
                if (!t.alive) continue
                val d = hypot(t.x - x, (t.y - 12f) - y)
                if (d <= blastRadius) {
                    val ratio = (1f - (d / blastRadius) * 0.72f).coerceIn(0.25f, 1f)
                    val dmg = (damage * ratio).toInt().coerceAtLeast(1)
                    damageTank(t, dmg, ownerId)
                }
            }
        }
    }

    private fun damageTank(t: Tank, amount: Int, attackerId: Int, tag: String? = null) {
        if (!t.alive || amount <= 0) return
        t.hp = (t.hp - amount).coerceAtLeast(0)
        val txt = if (tag != null) "-$amount ($tag)" else "-$amount"
        floatingTexts.add(FloatingText(t.x, t.y - 42f, txt, Color.rgb(255, 96, 82), 1.35f, scale = if (amount >= 40) 1.25f else 1f))
        if (attackerId >= 0 && attackerId != t.id) {
            tanks.firstOrNull { it.id == attackerId }?.let {
                it.damageDealt += amount
                it.score += amount * 10
            }
        }
        if (t.hp <= 0) {
            t.alive = false
            sound.playBoomBig()
            shakeMag = maxOf(shakeMag, 18f)
            shockwaves.add(Shockwave(t.x, t.y - 10f, 10f, 115f, 0.65f, 0.65f, Color.rgb(255, 195, 70), 10f))
            spawnBurst(t.x, t.y - 12f, 45, Color.rgb(255, 125, 38), 260f)
            spawnBurst(t.x, t.y - 12f, 22, t.colorLight, 200f)
            terrain.carveCircle(t.x, t.y, 28f)
            floatingTexts.add(FloatingText(t.x, t.y - 68f, "ZNISZCZONY!", Color.rgb(255, 225, 80), 1.9f, scale = 1.35f))
            if (attackerId >= 0 && attackerId != t.id) {
                tanks.firstOrNull { it.id == attackerId }?.let {
                    it.kills++
                    it.score += 500
                }
            }
        }
    }

    private fun updateBlackHoles(dt: Float) {
        val iter = blackHoles.iterator()
        while (iter.hasNext()) {
            val bh = iter.next()
            bh.life -= dt
            // Pull nearby tanks gently inward
            for (t in tanks) {
                if (!t.alive) continue
                val dx = bh.x - t.x
                val dy = bh.y - (t.y - 12f)
                val d = hypot(dx, dy)
                if (d in 14f..220f) {
                    val pull = (1f - d / 220f) * 95f * dt
                    t.x = (t.x + (dx / d) * pull).coerceIn(26f, (terrain.width - 26).toFloat())
                    if (dy < -12f) {
                        t.y -= pull * 0.5f
                        t.falling = true
                    }
                }
            }
            if (Random.nextFloat() < 0.7f) {
                val a = Random.nextFloat() * 6.28f
                val dist = 60f + Random.nextFloat() * 55f
                particles.add(Particle(bh.x + cos(a) * dist, bh.y + sin(a) * dist, -cos(a) * 120f, -sin(a) * 120f, 0.36f, 0.36f, 4f, Color.rgb(195, 110, 255), 0f, isGlow = true))
            }
            if (!bh.carved && bh.life <= bh.maxLife * 0.4f) {
                bh.carved = true
                terrain.carveCircle(bh.x, bh.y, 74f, Color.argb(180, 32, 8, 52))
            }
            if (bh.life <= 0f) {
                explodeAt(bh.x, bh.y, bh.ownerId, 62, 112f, 40f, Color.rgb(185, 92, 255), Color.WHITE, true)
                iter.remove()
            }
        }
    }

    private fun updateFirePools(dt: Float) {
        val iter = firePools.iterator()
        while (iter.hasNext()) {
            val fp = iter.next()
            fp.life -= dt
            fp.x = (fp.x + fp.vx * dt).coerceIn(10f, (terrain.width - 10).toFloat())
            fp.vx *= (1f - 0.8f * dt)
            fp.y = terrain.findSurfaceY(fp.x, maxOf(0f, fp.y - 22f)).toFloat() - 2f
            fp.tickTimer += dt
            if (Random.nextFloat() < 0.65f) {
                particles.add(Particle(fp.x + (Random.nextFloat() - 0.5f) * 8f, fp.y, (Random.nextFloat() - 0.5f) * 20f, -(45f + Random.nextFloat() * 55f), 0.35f, 0.35f, 5f, if (Random.nextBoolean()) Color.rgb(255, 110, 28) else Color.rgb(255, 225, 70), -0.25f, isGlow = true))
            }
            if (fp.tickTimer >= 0.52f) {
                fp.tickTimer = 0f
                terrain.carveCircle(fp.x, fp.y + 2f, 5f)
                for (t in tanks) {
                    if (t.alive && hypot(t.x - fp.x, t.y - fp.y) < 30f) {
                        damageTank(t, 5, fp.ownerId, "OGIEŃ")
                    }
                }
            }
            if (fp.life <= 0f) iter.remove()
        }
    }

    private fun spawnSupplyCrates(count: Int) {
        for (i in 0 until count) {
            if (crates.size >= 5) break
            val roll = Random.nextFloat()
            val type = when {
                roll < 0.20f -> CrateType.ELITE
                roll < 0.48f -> CrateType.REPAIR
                else -> CrateType.AMMO
            }
            val cx = 90f + Random.nextFloat() * (terrain.width - 180f)
            crates.add(Crate(nextCrateId++, type, cx, -30f - i * 45f, vy = 42f, parachuteOpen = true, swayPhase = Random.nextFloat() * 6.28f))
        }
        showBanner("ZRZUT ZAOPATRZENIA!")
    }

    private fun updateCrates(dt: Float) {
        val iter = crates.iterator()
        while (iter.hasNext()) {
            val c = iter.next()
            if (!c.alive) {
                iter.remove()
                continue
            }
            val onGround = terrain.isSolidF(c.x, c.y + 11f)
            if (onGround) {
                c.parachuteOpen = false
                c.vy = 0f
            } else {
                if (c.parachuteOpen) {
                    c.swayPhase += dt * 3.1f
                    c.x = (c.x + (wind * 0.42f + sin(c.swayPhase) * 24f) * dt).coerceIn(28f, (terrain.width - 28).toFloat())
                    c.vy = 62f
                } else {
                    c.vy += gravity * 0.7f * dt
                }
                c.y += c.vy * dt
                if (c.y >= terrain.height - 10f) {
                    c.y = (terrain.height - 10f)
                    c.parachuteOpen = false
                    c.vy = 0f
                }
            }
            for (t in tanks) {
                if (t.alive && hypot(t.x - c.x, (t.y - 12f) - c.y) < 30f) {
                    collectCrate(t, c)
                    break
                }
            }
        }
    }

    private fun checkCratePickup(t: Tank) {
        for (c in crates) {
            if (c.alive && hypot(t.x - c.x, (t.y - 12f) - c.y) < 30f) {
                collectCrate(t, c)
            }
        }
    }

    private fun collectCrate(t: Tank, c: Crate) {
        if (!c.alive) return
        c.alive = false
        t.cratesCollected++
        t.score += 120
        sound.playPickup()
        spawnBurst(c.x, c.y, 20, c.type.colorGlow, 145f)
        when (c.type) {
            CrateType.AMMO -> {
                val picks = Weapons.NON_STARTERS.shuffled().take(2)
                for (w in picks) t.addAmmo(w.id, w.crateGrant)
                floatingTexts.add(FloatingText(t.x, t.y - 46f, "+${picks[0].name}", c.type.colorGlow, 1.8f, scale = 0.95f))
                floatingTexts.add(FloatingText(t.x, t.y - 68f, "+${picks[1].name}", c.type.colorGlow, 1.8f, scale = 0.95f))
            }
            CrateType.REPAIR -> {
                val heal = minOf(35, t.maxHp - t.hp)
                t.hp += heal
                val w = Weapons.NON_STARTERS.random()
                t.addAmmo(w.id, 1)
                floatingTexts.add(FloatingText(t.x, t.y - 46f, "+$heal HP  +${w.name}", Color.rgb(120, 255, 140), 1.8f, scale = 0.95f))
            }
            CrateType.ELITE -> {
                val w = Weapons.ELITE_POOL.random()
                t.addAmmo(w.id, maxOf(1, w.crateGrant))
                floatingTexts.add(FloatingText(t.x, t.y - 50f, "ELITA: +${w.name}!", c.type.colorGlow, 2.0f, scale = 1.1f))
            }
        }
    }

    private fun checkWinOrNextTurn() {
        val aliveTanks = tanks.filter { it.alive }
        if (aliveTanks.size <= 1) {
            winner = aliveTanks.firstOrNull()
            screen = AppScreen.VICTORY
            sound.playVictory()
            return
        }
        phase = TurnPhase.TURN_TRANSITION
        transitionTimer = 0.65f
    }

    private fun advanceToNextTank() {
        val aliveCount = tanks.count { it.alive }
        if (aliveCount <= 1) {
            checkWinOrNextTurn()
            return
        }
        var nextIdx = (currentTankIndex + 1) % tanks.size
        var guard = 0
        while (!tanks[nextIdx].alive && guard < tanks.size + 1) {
            nextIdx = (nextIdx + 1) % tanks.size
            guard++
        }
        turnsInRound++
        if (turnsInRound >= aliveCount) {
            turnsInRound = 0
            roundNumber++
            rollWind()
            if (roundNumber % config.dropInterval == 0 || (roundNumber == 2 && crates.isEmpty())) {
                spawnSupplyCrates(if (tanks.size >= 4) 2 else 1)
            }
        }
        beginTurn(nextIdx)
    }

    private fun spawnBurst(x: Float, y: Float, count: Int, color: Int, speed: Float) {
        for (i in 0 until count) {
            val a = Random.nextFloat() * 6.28318f
            val sp = (0.25f + Random.nextFloat() * 0.75f) * speed
            particles.add(
                Particle(
                    x, y, cos(a) * sp, sin(a) * sp,
                    0.32f + Random.nextFloat() * 0.35f, 0.67f,
                    2.5f + Random.nextFloat() * 4.5f, color, 0.35f, isGlow = true
                )
            )
        }
    }

    private fun updateEffects(dt: Float) {
        val pIt = particles.iterator()
        while (pIt.hasNext()) {
            val p = pIt.next()
            p.life -= dt
            if (p.life <= 0f) { pIt.remove(); continue }
            p.vy += gravity * p.gravityScale * dt
            p.x += p.vx * dt
            p.y += p.vy * dt
        }
        val sIt = shockwaves.iterator()
        while (sIt.hasNext()) {
            val s = sIt.next()
            s.life -= dt
            if (s.life <= 0f) { sIt.remove(); continue }
            val t = 1f - s.life / s.maxLife
            s.radius = s.maxRadius * (1f - (1f - t) * (1f - t))
        }
        val bIt = beams.iterator()
        while (bIt.hasNext()) {
            val b = bIt.next(); b.life -= dt; if (b.life <= 0f) bIt.remove()
        }
        val lIt = lightnings.iterator()
        while (lIt.hasNext()) {
            val l = lIt.next(); l.life -= dt; if (l.life <= 0f) lIt.remove()
        }
        val fIt = floatingTexts.iterator()
        while (fIt.hasNext()) {
            val f = fIt.next()
            f.life -= dt
            f.y -= 36f * dt
            if (f.life <= 0f) fIt.remove()
        }
        val mIt = muzzleBlasts.iterator()
        while (mIt.hasNext()) {
            val m = mIt.next()
            m.life -= dt
            if (m.life <= 0f) mIt.remove()
        }
    }

    fun release() {
        if (::terrain.isInitialized) terrain.recycle()
    }
}
