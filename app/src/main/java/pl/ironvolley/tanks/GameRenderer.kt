package pl.ironvolley.tanks

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

class GameRenderer {

    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }
    private val dashPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        pathEffect = DashPathEffect(floatArrayOf(10f, 8f), 0f)
    }
    private val hillPath = Path()
    private val trailPath = Path()
    private val tmpRect = RectF()
    private var cachedSkyBiome: BiomeTheme? = null
    private var cachedSkyH: Float = 0f
    private var skyShader: LinearGradient? = null

    data class CameraTransform(val scale: Float, val offsetX: Float, val offsetY: Float, val playH: Float)

    fun computeCamera(engine: GameEngine, viewW: Float, viewH: Float, hudH: Float): CameraTransform {
        val playH = maxOf(100f, viewH - hudH)
        val tw = engine.terrain.width.toFloat()
        val th = engine.terrain.height.toFloat()

        val fitScaleX = viewW / tw
        val fitScaleY = playH / th
        val baseScale = if (engine.overviewZoom || engine.screen == AppScreen.MENU) {
            minOf(fitScaleX, fitScaleY)
        } else {
            maxOf(fitScaleX, fitScaleY * 0.92f).coerceIn(fitScaleX, 1.35f)
        }
        val scale = if (engine.overviewZoom) minOf(fitScaleX, fitScaleY) else maxOf(baseScale, fitScaleY)

        val visibleW = viewW / scale
        val visibleH = playH / scale

        val minCX = minOf(tw * 0.5f, visibleW * 0.5f)
        val maxCX = maxOf(tw * 0.5f, tw - visibleW * 0.5f)
        val minCY = minOf(th * 0.5f, visibleH * 0.5f)
        val maxCY = maxOf(th * 0.5f, th - visibleH * 0.5f)

        val clampedCX = if (visibleW >= tw) tw * 0.5f else engine.camX.coerceIn(minCX, maxCX)
        val clampedCY = if (visibleH >= th) th * 0.5f else engine.camY.coerceIn(minCY, maxCY)
        if (!engine.userPanning && !engine.overviewZoom) {
            engine.targetCamX = clampedCX
            engine.targetCamY = clampedCY
        }

        val shakeX = if (engine.shakeMag > 0.2f) (Math.random().toFloat() - 0.5f) * 2f * engine.shakeMag else 0f
        val shakeY = if (engine.shakeMag > 0.2f) (Math.random().toFloat() - 0.5f) * 2f * engine.shakeMag else 0f

        val offsetX = viewW * 0.5f - clampedCX * scale + shakeX
        val offsetY = playH * 0.5f - clampedCY * scale + shakeY
        return CameraTransform(scale, offsetX, offsetY, playH)
    }

    fun renderWorld(canvas: Canvas, engine: GameEngine, viewW: Float, viewH: Float, hudH: Float): CameraTransform {
        val theme = engine.activeBiome
        val cam = computeCamera(engine, viewW, viewH, hudH)

        // 1. Rich sky backdrop (screen space)
        if (cachedSkyBiome != theme || abs(cachedSkyH - cam.playH) > 2f) {
            cachedSkyBiome = theme
            cachedSkyH = cam.playH
            skyShader = LinearGradient(
                0f, 0f, 0f, viewH,
                intArrayOf(theme.skyTop, theme.skyMid, theme.skyBottom),
                floatArrayOf(0f, 0.55f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        paint.shader = skyShader
        paint.style = Paint.Style.FILL
        canvas.drawRect(0f, 0f, viewW, viewH, paint)
        paint.shader = null

        drawSkyDetails(canvas, engine, theme, viewW, cam.playH)
        drawParallaxHills(canvas, engine, theme, viewW, cam.playH)

        // 2. World space rendering
        canvas.save()
        canvas.clipRect(0f, 0f, viewW, viewH)
        canvas.translate(cam.offsetX, cam.offsetY)
        canvas.scale(cam.scale, cam.scale)

        // Draw destructible terrain bitmap
        canvas.drawBitmap(engine.terrain.bitmap, 0f, 0f, null)

        // Subtle atmospheric horizon glow behind lower world edge
        drawWorldBorderGlow(canvas, engine, theme)

        // Aim trajectory preview dots (for active human tank)
        if (engine.screen == AppScreen.PLAYING && engine.phase == TurnPhase.AIMING) {
            engine.activeTank()?.let { drawAimPreview(canvas, engine, it) }
        }

        // Fire pools
        drawFirePools(canvas, engine)

        // Parachute crates
        for (c in engine.crates) {
            if (c.alive) drawCrate(canvas, c, engine.globalTime)
        }

        // Tanks
        val activeId = engine.activeTank()?.id ?: -1
        for (t in engine.tanks) {
            if (t.alive) drawTank(canvas, t, t.id == activeId && engine.screen == AppScreen.PLAYING, engine.globalTime)
        }

        // Orbital Beams
        for (b in engine.beams) drawBeam(canvas, b)

        // Black Holes
        for (bh in engine.blackHoles) drawBlackHole(canvas, bh, engine.globalTime)

        // Projectiles & trails
        for (p in engine.projectiles) drawProjectile(canvas, p)

        // Lightning arcs
        for (l in engine.lightnings) drawLightning(canvas, l)

        // Shockwaves
        for (sw in engine.shockwaves) {
            val a = ((sw.life / sw.maxLife).coerceIn(0f, 1f) * 230).toInt()
            strokePaint.color = Color.argb(a, Color.red(sw.color), Color.green(sw.color), Color.blue(sw.color))
            strokePaint.strokeWidth = sw.strokeWidth * (sw.life / sw.maxLife).coerceIn(0.25f, 1f)
            canvas.drawCircle(sw.x, sw.y, sw.radius, strokePaint)
        }

        // Particles
        for (pt in engine.particles) {
            val frac = (pt.life / pt.maxLife).coerceIn(0f, 1f)
            val a = if (pt.fadeOut) (frac * Color.alpha(pt.color)).toInt() else Color.alpha(pt.color)
            if (pt.isGlow) {
                paint.color = Color.argb(a / 3, Color.red(pt.color), Color.green(pt.color), Color.blue(pt.color))
                canvas.drawCircle(pt.x, pt.y, pt.size * 2.1f, paint)
            }
            paint.color = Color.argb(a, Color.red(pt.color), Color.green(pt.color), Color.blue(pt.color))
            canvas.drawCircle(pt.x, pt.y, pt.size * (0.4f + 0.6f * frac), paint)
        }

        // Floating damage/pickup texts
        for (ft in engine.floatingTexts) {
            val a = ((ft.life / ft.maxLife).coerceIn(0f, 1f) * 255).toInt()
            textPaint.textSize = 18f * ft.scale
            textPaint.color = Color.argb((a * 0.85f).toInt(), 0, 0, 0)
            canvas.drawText(ft.text, ft.x + 1.5f, ft.y + 1.5f, textPaint)
            textPaint.color = Color.argb(a, Color.red(ft.color), Color.green(ft.color), Color.blue(ft.color))
            canvas.drawText(ft.text, ft.x, ft.y, textPaint)
        }

        canvas.restore()
        return cam
    }

    private fun drawSkyDetails(canvas: Canvas, engine: GameEngine, theme: BiomeTheme, w: Float, h: Float) {
        // Twinkling stars
        if (theme.hasStars) {
            for (s in engine.stars) {
                val tw = 0.5f + 0.5f * sin(engine.globalTime * 2.2f + s[3])
                paint.color = Color.argb((75 + tw * 170).toInt(), 240, 244, 255)
                canvas.drawCircle(s[0] * w, s[1] * h, s[2], paint)
            }
        }

        // Aurora ribbons for Arctic theme
        if (theme.hasAurora) {
            strokePaint.strokeWidth = 24f
            for (band in 0..1) {
                trailPath.reset()
                val baseY = h * (0.16f + band * 0.09f)
                trailPath.moveTo(0f, baseY)
                var x = 0f
                while (x <= w + 40f) {
                    val y = baseY + sin(x * 0.008f + engine.globalTime * (0.5f + band * 0.25f)) * 22f
                    trailPath.lineTo(x, y)
                    x += 40f
                }
                strokePaint.color = if (band == 0) Color.argb(42, 70, 255, 195) else Color.argb(34, 120, 175, 255)
                canvas.drawPath(trailPath, strokePaint)
            }
        }

        // Moon / Sun celestial body
        val cx = w * 0.78f
        val cy = h * 0.22f
        val r = minOf(w, h) * 0.085f
        val celColor = when (theme) {
            BiomeTheme.DESERT_CANYON -> Color.rgb(255, 224, 130)
            BiomeTheme.VOLCANO -> Color.rgb(255, 108, 48)
            else -> Color.rgb(235, 240, 255)
        }
        paint.shader = RadialGradient(
            cx, cy, r * 3.1f,
            intArrayOf(
                Color.argb(120, Color.red(celColor), Color.green(celColor), Color.blue(celColor)),
                Color.argb(0, Color.red(celColor), Color.green(celColor), Color.blue(celColor))
            ),
            null, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, r * 3.1f, paint)
        paint.shader = null
        paint.color = celColor
        canvas.drawCircle(cx, cy, r * 0.85f, paint)
        if (theme == BiomeTheme.NIGHT_VALLEY) {
            paint.color = theme.skyMid
            canvas.drawCircle(cx - r * 0.28f, cy - r * 0.16f, r * 0.72f, paint)
        }

        // Drifting stylized translucent clouds
        for (c in engine.clouds) {
            val cw = c[2] * w
            val ch = cw * 0.22f
            val x = c[0] * w
            val y = c[1] * h
            paint.color = Color.argb(if (theme == BiomeTheme.DESERT_CANYON) 48 else 26, 255, 255, 255)
            tmpRect.set(x, y, x + cw, y + ch)
            canvas.drawRoundRect(tmpRect, ch * 0.5f, ch * 0.5f, paint)
            canvas.drawCircle(x + cw * 0.35f, y + ch * 0.1f, ch * 0.52f, paint)
            canvas.drawCircle(x + cw * 0.62f, y + ch * 0.16f, ch * 0.44f, paint)
        }

        // Ambient snow or volcanic embers
        if (theme.hasSnow || theme.hasEmbers) {
            for (i in 0 until 24) {
                val px = ((i * 173f + engine.globalTime * (if (theme.hasSnow) 22f else 18f) * (1 + i % 3)) % w)
                val dir = if (theme.hasSnow) 1f else -1f
                val rawY = (i * 97f + dir * engine.globalTime * (28f + (i % 4) * 10f)) % h
                val py = if (rawY < 0f) rawY + h else rawY
                paint.color = if (theme.hasSnow) Color.argb(135, 235, 248, 255) else Color.argb(150, 255, 130, 42)
                canvas.drawCircle(px, py, if (theme.hasSnow) 2.2f else 2.6f, paint)
            }
        }
    }

    private fun drawParallaxHills(canvas: Canvas, engine: GameEngine, theme: BiomeTheme, w: Float, h: Float) {
        for (layer in 0..1) {
            val parallax = if (layer == 0) 0.08f else 0.18f
            val baseY = h * (if (layer == 0) 0.68f else 0.77f)
            val amp = h * (if (layer == 0) 0.10f else 0.08f)
            val freq = if (layer == 0) 0.0042f else 0.0068f
            val shift = engine.camX * parallax
            hillPath.reset()
            hillPath.moveTo(0f, h + 160f)
            var x = 0f
            while (x <= w + 32f) {
                val y = baseY - abs(sin((x + shift) * freq + layer * 1.9f)) * amp -
                    sin((x + shift) * freq * 2.1f) * (amp * 0.25f)
                hillPath.lineTo(x, y)
                x += 32f
            }
            hillPath.lineTo(w, h + 160f)
            hillPath.close()
            paint.color = if (layer == 0) theme.hillFar else theme.hillNear
            canvas.drawPath(hillPath, paint)
        }
    }

    private fun drawWorldBorderGlow(canvas: Canvas, engine: GameEngine, theme: BiomeTheme) {
        strokePaint.color = Color.argb(80, Color.red(theme.accentGlow), Color.green(theme.accentGlow), Color.blue(theme.accentGlow))
        strokePaint.strokeWidth = 3f
        canvas.drawLine(0f, 0f, 0f, engine.terrain.height.toFloat(), strokePaint)
        canvas.drawLine(engine.terrain.width.toFloat(), 0f, engine.terrain.width.toFloat(), engine.terrain.height.toFloat(), strokePaint)
    }

    private fun drawAimPreview(canvas: Canvas, engine: GameEngine, t: Tank) {
        val def = Weapons.get(t.selectedWeapon)
        val rad = t.angleDeg * PI.toFloat() / 180f
        val startX = t.x + cos(rad) * 28f
        val startY = (t.y - 16f) - sin(rad) * 28f
        val spd = 840f * def.speedScale * (t.power / 100f)
        var vx = cos(rad) * spd
        var vy = -sin(rad) * spd
        var x = startX
        var y = startY
        val dt = 0.048f

        // Draw crisp dotted initial arc (12 points so player feels power & wind without spoiling full shot!)
        for (i in 1..12) {
            vx += engine.wind * def.windFactor * dt
            vy += engine.gravity * def.gravityFactor * dt
            x += vx * dt
            y += vy * dt
            val alpha = ((1f - i / 13f) * 220).toInt()
            paint.color = Color.argb(alpha, 255, 240, 165)
            canvas.drawCircle(x, y, maxOf(2f, 4.4f - i * 0.2f), paint)
        }
    }

    private fun drawTank(canvas: Canvas, t: Tank, isActive: Boolean, time: Float) {
        canvas.save()
        canvas.translate(t.x, t.y)

        // Ground shadow
        paint.color = Color.argb(115, 0, 0, 0)
        canvas.drawOval(-24f, -3f, 24f, 6f, paint)

        // Active turn halo & bouncing pointer arrow
        if (isActive) {
            val pulse = 0.6f + 0.4f * sin(time * 5.5f)
            strokePaint.color = Color.argb((110 + pulse * 110).toInt(), 255, 232, 95)
            strokePaint.strokeWidth = 2.8f
            canvas.drawCircle(0f, -12f, 29f + pulse * 4f, strokePaint)

            val arrowY = -58f + sin(time * 6f) * 5f
            paint.color = Color.rgb(255, 232, 95)
            hillPath.reset()
            hillPath.moveTo(0f, arrowY + 11f)
            hillPath.lineTo(-8f, arrowY)
            hillPath.lineTo(8f, arrowY)
            hillPath.close()
            canvas.drawPath(hillPath, paint)
        }

        // Cannon barrel (rotates smoothly with exact world angleDeg!)
        val rad = t.angleDeg * PI.toFloat() / 180f
        val barrelLen = 28f - t.recoil
        val bx = cos(rad) * barrelLen
        val by = -16f - sin(rad) * barrelLen
        strokePaint.strokeCap = Paint.Cap.ROUND
        strokePaint.color = Color.rgb(30, 34, 42)
        strokePaint.strokeWidth = 9.5f
        canvas.drawLine(0f, -16f, bx, by, strokePaint)
        strokePaint.color = t.colorTrim
        strokePaint.strokeWidth = 5.2f
        canvas.drawLine(0f, -16f, bx, by, strokePaint)
        // Muzzle ring
        paint.color = Color.rgb(215, 224, 238)
        canvas.drawCircle(bx, by, 4.2f, paint)
        if (t.muzzleFlash > 0f) {
            paint.color = Color.argb(220, 255, 235, 120)
            canvas.drawCircle(bx + cos(rad) * 6f, by - sin(rad) * 6f, 12f * (t.muzzleFlash / 0.22f), paint)
        }

        // Tilt chassis slightly with terrain slope
        canvas.rotate(t.tiltAngle * 180f / PI.toFloat() * 0.65f)

        // Turret dome with specular shading
        paint.color = t.colorDark
        tmpRect.set(-13f, -25f, 13f, -5f)
        canvas.drawArc(tmpRect, 180f, 180f, true, paint)
        paint.color = t.colorLight
        tmpRect.set(-11f, -23f, 11f, -7f)
        canvas.drawArc(tmpRect, 185f, 130f, true, paint)
        // Hatch highlight
        paint.color = t.colorTrim
        canvas.drawOval(-5f, -22f, 5f, -17f, paint)

        // Armored Hull
        paint.color = t.colorDark
        tmpRect.set(-20f, -14f, 20f, -4f)
        canvas.drawRoundRect(tmpRect, 5f, 5f, paint)
        paint.color = t.colorLight
        tmpRect.set(-19f, -13f, 19f, -8f)
        canvas.drawRoundRect(tmpRect, 4f, 4f, paint)

        // Caterpillar treads housing
        paint.color = Color.rgb(24, 28, 34)
        tmpRect.set(-22f, -6f, 22f, 3f)
        canvas.drawRoundRect(tmpRect, 4.5f, 4.5f, paint)
        strokePaint.color = Color.rgb(112, 126, 146)
        strokePaint.strokeWidth = 1.6f
        canvas.drawRoundRect(tmpRect, 4.5f, 4.5f, strokePaint)

        // Articulated road wheels
        for (wx in floatArrayOf(-15f, -5f, 5f, 15f)) {
            paint.color = Color.rgb(152, 168, 188)
            canvas.drawCircle(wx, -1.5f, 3.2f, paint)
            paint.color = Color.rgb(42, 48, 58)
            canvas.drawCircle(wx + cos(t.wheelPhase) * 1.1f, -1.5f + sin(t.wheelPhase) * 1.1f, 1.3f, paint)
        }

        // Frost overlay if hit by Cryo Freeze
        if (t.frozenTurns > 0) {
            strokePaint.color = Color.argb(190, 140, 238, 255)
            strokePaint.strokeWidth = 2.4f
            tmpRect.set(-23f, -25f, 23f, 4f)
            canvas.drawRoundRect(tmpRect, 8f, 8f, strokePaint)
        }

        canvas.restore()

        // Floating HP bar + name badge above tank
        val hpFrac = (t.hp.toFloat() / t.maxHp).coerceIn(0f, 1f)
        val bw = 42f
        val bh = 5.5f
        val barY = t.y - 38f
        paint.color = Color.argb(170, 12, 16, 24)
        tmpRect.set(t.x - bw * 0.5f - 1f, barY - 1f, t.x + bw * 0.5f + 1f, barY + bh + 1f)
        canvas.drawRoundRect(tmpRect, 3f, 3f, paint)
        paint.color = when {
            hpFrac > 0.55f -> Color.rgb(78, 235, 118)
            hpFrac > 0.25f -> Color.rgb(255, 204, 62)
            else -> Color.rgb(255, 76, 76)
        }
        tmpRect.set(t.x - bw * 0.5f, barY, t.x - bw * 0.5f + bw * hpFrac, barY + bh)
        canvas.drawRoundRect(tmpRect, 2.5f, 2.5f, paint)

        textPaint.textSize = 11f
        textPaint.color = Color.argb(210, 0, 0, 0)
        canvas.drawText(t.name, t.x + 1f, barY - 4f, textPaint)
        textPaint.color = t.colorTrim
        canvas.drawText(t.name, t.x, barY - 5f, textPaint)
    }

    private fun drawCrate(canvas: Canvas, c: Crate, time: Float) {
        canvas.save()
        canvas.translate(c.x, c.y)
        val sway = if (c.parachuteOpen) sin(c.swayPhase) * 10f else 0f
        canvas.rotate(sway)

        // Glowing beacon aura
        val pulse = 0.55f + 0.45f * sin(time * 4f + c.id)
        paint.color = Color.argb((45 + pulse * 55).toInt(), Color.red(c.type.colorGlow), Color.green(c.type.colorGlow), Color.blue(c.type.colorGlow))
        canvas.drawCircle(0f, 0f, 18f + pulse * 4f, paint)

        if (c.parachuteOpen) {
            // Ropes
            strokePaint.color = Color.argb(210, 230, 235, 240)
            strokePaint.strokeWidth = 1.4f
            canvas.drawLine(-9f, -9f, -18f, -34f, strokePaint)
            canvas.drawLine(9f, -9f, 18f, -34f, strokePaint)
            canvas.drawLine(0f, -9f, 0f, -36f, strokePaint)
            // Canopy stripes
            paint.color = Color.rgb(245, 245, 248)
            tmpRect.set(-22f, -54f, 22f, -18f)
            canvas.drawArc(tmpRect, 180f, 180f, true, paint)
            paint.color = c.type.colorMain
            canvas.drawArc(tmpRect, 218f, 36f, true, paint)
            canvas.drawArc(tmpRect, 286f, 36f, true, paint)
        }

        // Wooden/metal supply crate
        paint.color = Color.rgb(34, 30, 28)
        tmpRect.set(-11f, -11f, 11f, 11f)
        canvas.drawRoundRect(tmpRect, 3f, 3f, paint)
        paint.color = c.type.colorMain
        tmpRect.set(-9f, -9f, 9f, 9f)
        canvas.drawRoundRect(tmpRect, 2f, 2f, paint)

        // Symbol inside crate
        paint.color = Color.WHITE
        if (c.type == CrateType.REPAIR) {
            canvas.drawRect(-2f, -6f, 2f, 6f, paint)
            canvas.drawRect(-6f, -2f, 6f, 2f, paint)
        } else if (c.type == CrateType.ELITE) {
            paint.color = Color.rgb(255, 240, 120)
            canvas.drawCircle(0f, 0f, 4.5f, paint)
        } else {
            strokePaint.color = Color.rgb(52, 34, 14)
            strokePaint.strokeWidth = 2f
            canvas.drawLine(-7f, -7f, 7f, 7f, strokePaint)
            canvas.drawLine(7f, -7f, -7f, 7f, strokePaint)
        }
        canvas.restore()
    }

    private fun drawProjectile(canvas: Canvas, p: Projectile) {
        val def = Weapons.get(p.weapon)
        // Fading ribbon trail
        if (p.trail.size >= 2) {
            for (i in 1 until p.trail.size) {
                val a = p.trail[i - 1]
                val b = p.trail[i]
                val frac = i.toFloat() / p.trail.size
                strokePaint.color = Color.argb(
                    (frac * 175).toInt(),
                    Color.red(def.colorPrimary), Color.green(def.colorPrimary), Color.blue(def.colorPrimary)
                )
                strokePaint.strokeWidth = p.radius * 1.4f * frac
                strokePaint.strokeCap = Paint.Cap.ROUND
                canvas.drawLine(a.x, a.y, b.x, b.y, strokePaint)
            }
        }
        // Outer glow
        paint.color = Color.argb(110, Color.red(def.colorPrimary), Color.green(def.colorPrimary), Color.blue(def.colorPrimary))
        canvas.drawCircle(p.x, p.y, p.radius * 2.1f, paint)
        // Core
        paint.color = def.colorPrimary
        canvas.drawCircle(p.x, p.y, p.radius, paint)
        paint.color = Color.WHITE
        canvas.drawCircle(p.x - p.radius * 0.25f, p.y - p.radius * 0.25f, p.radius * 0.42f, paint)
    }

    private fun drawBeam(canvas: Canvas, b: BeamEffect) {
        val frac = (b.life / b.maxLife).coerceIn(0f, 1f)
        paint.color = Color.argb((frac * 120).toInt(), Color.red(b.color), Color.green(b.color), Color.blue(b.color))
        canvas.drawRect(b.x - b.width * 0.9f * frac, b.topY, b.x + b.width * 0.9f * frac, b.bottomY, paint)
        paint.color = Color.argb((frac * 240).toInt(), Color.red(b.color), Color.green(b.color), Color.blue(b.color))
        canvas.drawRect(b.x - b.width * 0.45f * frac, b.topY, b.x + b.width * 0.45f * frac, b.bottomY, paint)
        paint.color = Color.argb((frac * 255).toInt(), 255, 255, 255)
        canvas.drawRect(b.x - b.width * 0.16f * frac, b.topY, b.x + b.width * 0.16f * frac, b.bottomY, paint)
    }

    private fun drawBlackHole(canvas: Canvas, bh: BlackHoleEffect, time: Float) {
        val pulse = 1f + sin(time * 18f) * 0.08f
        paint.shader = RadialGradient(
            bh.x, bh.y, 92f * pulse,
            intArrayOf(Color.argb(240, 12, 4, 24), Color.argb(190, 168, 72, 255), Color.argb(0, 168, 72, 255)),
            floatArrayOf(0.28f, 0.56f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(bh.x, bh.y, 92f * pulse, paint)
        paint.shader = null
        paint.color = Color.BLACK
        canvas.drawCircle(bh.x, bh.y, 26f * pulse, paint)
        strokePaint.color = Color.rgb(225, 160, 255)
        strokePaint.strokeWidth = 3f
        canvas.drawCircle(bh.x, bh.y, 28f * pulse, strokePaint)
    }

    private fun drawLightning(canvas: Canvas, l: LightningArc) {
        val a = ((l.life / l.maxLife).coerceIn(0f, 1f) * 255).toInt()
        strokePaint.strokeCap = Paint.Cap.ROUND
        strokePaint.strokeJoin = Paint.Join.ROUND
        trailPath.reset()
        for (i in l.points.indices) {
            val pt = l.points[i]
            if (i == 0) trailPath.moveTo(pt.x, pt.y) else trailPath.lineTo(pt.x, pt.y)
        }
        strokePaint.color = Color.argb(a / 2, Color.red(l.color), Color.green(l.color), Color.blue(l.color))
        strokePaint.strokeWidth = 12f
        canvas.drawPath(trailPath, strokePaint)
        strokePaint.color = Color.argb(a, 240, 252, 255)
        strokePaint.strokeWidth = 3.5f
        canvas.drawPath(trailPath, strokePaint)
    }

    private fun drawFirePools(canvas: Canvas, engine: GameEngine) {
        for (fp in engine.firePools) {
            val frac = (fp.life / fp.maxLife).coerceIn(0f, 1f)
            paint.color = Color.argb((frac * 210).toInt(), 255, 108, 28)
            canvas.drawCircle(fp.x, fp.y, 9f + frac * 4f, paint)
            paint.color = Color.argb((frac * 235).toInt(), 255, 228, 80)
            canvas.drawCircle(fp.x, fp.y - 3f, 5f * frac + 2f, paint)
        }
    }
}
