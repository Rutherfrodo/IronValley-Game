package pl.ironvolley.tanks

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.view.MotionEvent
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

class HudAndMenu(private val engine: GameEngine) {

    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }
    private val textLeft = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.LEFT
        isFakeBoldText = true
    }

    var viewW = 1920f
    var viewH = 1080f
    var hudH = 128f
    var topBarH = 56f

    // Interactive HUD rects
    private val rectMoveL = RectF()
    private val rectMoveR = RectF()
    private val rectWeaponBtn = RectF()
    private val rectFireBtn = RectF()
    private val rectAngleMinus = RectF()
    private val rectAnglePlus = RectF()
    private val rectAngleTrack = RectF()
    private val rectPowerMinus = RectF()
    private val rectPowerPlus = RectF()
    private val rectPowerTrack = RectF()

    // Top bar rects
    private val rectBtnZoom = RectF()
    private val rectBtnSpeed = RectF()
    private val rectBtnMute = RectF()
    private val rectBtnMenu = RectF()

    // Drawer rects
    private val drawerRect = RectF()
    private val drawerCloseRect = RectF()
    private val weaponCardRects = ArrayList<Pair<WeaponId, RectF>>()
    var drawerScrollY = 0f
    private var maxDrawerScroll = 0f

    // Active drag states
    var holdingMoveDir = 0f
    private var draggingAngle = false
    private var draggingPower = false
    private var draggingDrawer = false
    private var lastDrawerTouchY = 0f
    private var drawerTouchMoved = false
    private var panningMap = false
    private var lastPanX = 0f
    private var lastPanY = 0f

    // Menu / Victory buttons
    private val menuButtons = ArrayList<Pair<String, RectF>>()
    private val rectStartBattle = RectF()
    private val rectRematch = RectF()
    private val rectBackMenu = RectF()

    fun onResize(w: Float, h: Float) {
        viewW = w
        viewH = h
        hudH = (h * 0.21f).coerceIn(104f, 168f)
        topBarH = (h * 0.088f).coerceIn(44f, 68f)
        layoutHud()
    }

    private fun layoutHud() {
        val barTop = viewH - hudH
        val pad = hudH * 0.11f
        val bh = hudH - pad * 2f
        val midY = barTop + pad

        // Left: Move control
        val moveW = viewW * 0.145f
        rectMoveL.set(pad, midY + bh * 0.30f, pad + moveW * 0.44f, midY + bh)
        rectMoveR.set(pad + moveW * 0.56f, midY + bh * 0.30f, pad + moveW, midY + bh)

        // Weapon Selector
        val wx = pad + moveW + pad * 1.1f
        val wW = viewW * 0.21f
        rectWeaponBtn.set(wx, midY, wx + wW, midY + bh)

        // Center-right: Fire trigger!
        val fx = wx + wW + pad * 1.1f
        val fW = viewW * 0.135f
        rectFireBtn.set(fx, midY, fx + fW, midY + bh)

        // Right block: Angle (top row) & Power (bottom row)
        val ax = fx + fW + pad * 1.2f
        val rightEdge = viewW - hudH * 0.92f - pad // leave space for live mini tank preview
        val ctrlW = maxOf(140f, rightEdge - ax)
        val rowH = bh * 0.44f
        val stepW = minOf(44f, ctrlW * 0.16f)

        rectAngleMinus.set(ax, midY, ax + stepW, midY + rowH)
        rectAnglePlus.set(ax + ctrlW - stepW, midY, ax + ctrlW, midY + rowH)
        rectAngleTrack.set(ax + stepW + 6f, midY, ax + ctrlW - stepW - 6f, midY + rowH)

        val row2Top = midY + bh - rowH
        rectPowerMinus.set(ax, row2Top, ax + stepW, row2Top + rowH)
        rectPowerPlus.set(ax + ctrlW - stepW, row2Top, ax + ctrlW, row2Top + rowH)
        rectPowerTrack.set(ax + stepW + 6f, row2Top, ax + ctrlW - stepW - 6f, row2Top + rowH)

        // Top right utility buttons
        val iconSz = topBarH * 0.72f
        val ty = (topBarH - iconSz) * 0.5f + 4f
        val gap = 8f
        rectBtnMenu.set(viewW - iconSz - 10f, ty, viewW - 10f, ty + iconSz)
        rectBtnMute.set(rectBtnMenu.left - gap - iconSz, ty, rectBtnMenu.left - gap, ty + iconSz)
        rectBtnSpeed.set(rectBtnMute.left - gap - iconSz, ty, rectBtnMute.left - gap, ty + iconSz)
        rectBtnZoom.set(rectBtnSpeed.left - gap - iconSz, ty, rectBtnSpeed.left - gap, ty + iconSz)
    }

    fun draw(canvas: Canvas, cam: GameRenderer.CameraTransform) {
        when (engine.screen) {
            AppScreen.MENU -> drawMenu(canvas)
            AppScreen.PLAYING -> {
                drawTopBar(canvas)
                drawBottomConsole(canvas)
                drawBanner(canvas)
                if (engine.weaponDrawerOpen) drawWeaponDrawer(canvas)
            }
            AppScreen.VICTORY -> {
                drawTopBar(canvas)
                drawVictory(canvas)
            }
        }
    }

    private fun drawMenu(canvas: Canvas) {
        menuButtons.clear()
        // Dark glass veil over live animated battlefield
        paint.color = Color.argb(132, 10, 8, 22)
        canvas.drawRect(0f, 0f, viewW, viewH, paint)

        val cardW = minOf(viewW * 0.88f, 940f)
        val cardH = minOf(viewH * 0.86f, 520f)
        val left = (viewW - cardW) * 0.5f
        val top = (viewH - cardH) * 0.5f
        val cardRect = RectF(left, top, left + cardW, top + cardH)

        paint.shader = LinearGradient(
            left, top, left, top + cardH,
            Color.argb(236, 26, 20, 48), Color.argb(242, 14, 16, 30), Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(cardRect, 22f, 22f, paint)
        paint.shader = null
        stroke.color = Color.argb(150, 175, 115, 255)
        stroke.strokeWidth = 2.6f
        canvas.drawRoundRect(cardRect, 22f, 22f, stroke)

        // Title header
        text.textSize = cardH * 0.115f
        text.color = Color.rgb(255, 220, 92)
        canvas.drawText("IRON VOLLEY", viewW * 0.5f, top + cardH * 0.15f, text)
        text.textSize = cardH * 0.042f
        text.color = Color.rgb(198, 175, 245)
        canvas.drawText("30 broni • zniszczalny teren • zrzuty ze spadochronem", viewW * 0.5f, top + cardH * 0.21f, text)

        // 2-column options grid
        val colGap = cardW * 0.04f
        val colW = (cardW - colGap - cardW * 0.1f) * 0.5f
        val c1X = left + cardW * 0.05f
        val c2X = c1X + colW + colGap
        val rowStart = top + cardH * 0.28f
        val rowStep = cardH * 0.132f
        val cfg = engine.config

        drawOptionRow(canvas, c1X, rowStart, colW, rowStep * 0.78f, "Gracze (ekran):", "${cfg.humanPlayers}", "H_DEC", "H_INC")
        drawOptionRow(canvas, c1X, rowStart + rowStep, colW, rowStep * 0.78f, "Boty (AI):", "${cfg.botPlayers}", "B_DEC", "B_INC")
        drawOptionRow(canvas, c1X, rowStart + rowStep * 2f, colW, rowStep * 0.78f, "Poziom AI:", cfg.difficulty.label, "D_DEC", "D_INC")
        drawOptionRow(canvas, c1X, rowStart + rowStep * 3f, colW, rowStep * 0.78f, "Zrzuty paczek:", "co ${cfg.dropInterval} rundy", "DR_DEC", "DR_INC")

        drawOptionRow(canvas, c2X, rowStart, colW, rowStep * 0.78f, "Rozmiar mapy:", cfg.mapSize.label, "M_DEC", "M_INC")
        val biomeName = if (cfg.biomeIndex == 4) "Losowy" else BiomeTheme.entries[cfg.biomeIndex].label
        drawOptionRow(canvas, c2X, rowStart + rowStep, colW, rowStep * 0.78f, "Biom / Niebo:", biomeName, "BI_DEC", "BI_INC")
        drawOptionRow(canvas, c2X, rowStart + rowStep * 2f, colW, rowStep * 0.78f, "Wiatr:", cfg.windMode.label, "W_DEC", "W_INC")
        drawOptionRow(canvas, c2X, rowStart + rowStep * 3f, colW, rowStep * 0.78f, "Arsenał:", cfg.arsenalMode.label, "AR_DEC", "AR_INC")

        val totalTanks = (cfg.humanPlayers + cfg.botPlayers).coerceIn(2, 6)
        text.textSize = cardH * 0.036f
        text.color = Color.rgb(160, 220, 255)
        canvas.drawText("Łącznie na mapie: $totalTanks czołgów (min. 2, maks. 6)", viewW * 0.5f, top + cardH * 0.815f, text)

        // Start Battle CTA
        val bw = cardW * 0.44f
        val bh = cardH * 0.125f
        rectStartBattle.set(viewW * 0.5f - bw * 0.5f, top + cardH * 0.84f, viewW * 0.5f + bw * 0.5f, top + cardH * 0.84f + bh)
        paint.shader = LinearGradient(
            rectStartBattle.left, rectStartBattle.top, rectStartBattle.left, rectStartBattle.bottom,
            Color.rgb(255, 168, 42), Color.rgb(225, 72, 28), Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rectStartBattle, bh * 0.35f, bh * 0.35f, paint)
        paint.shader = null
        stroke.color = Color.rgb(255, 240, 165)
        stroke.strokeWidth = 2.5f
        canvas.drawRoundRect(rectStartBattle, bh * 0.35f, bh * 0.35f, stroke)

        text.textSize = bh * 0.44f
        text.color = Color.WHITE
        canvas.drawText("ROZPOCZNIJ BITWĘ!", rectStartBattle.centerX(), rectStartBattle.centerY() + bh * 0.15f, text)
    }

    private fun drawOptionRow(
        canvas: Canvas, x: Float, y: Float, w: Float, h: Float,
        label: String, value: String, decId: String, incId: String
    ) {
        val rowRect = RectF(x, y, x + w, y + h)
        paint.color = Color.argb(145, 42, 34, 72)
        canvas.drawRoundRect(rowRect, 12f, 12f, paint)

        val btnSz = h * 0.78f
        val pad = (h - btnSz) * 0.5f
        val decRect = RectF(x + w - btnSz * 2.25f - pad * 3f, y + pad, x + w - btnSz * 1.25f - pad * 3f, y + pad + btnSz)
        val incRect = RectF(x + w - btnSz - pad, y + pad, x + w - pad, y + pad + btnSz)

        paint.color = Color.argb(220, 74, 62, 118)
        canvas.drawRoundRect(decRect, 9f, 9f, paint)
        canvas.drawRoundRect(incRect, 9f, 9f, paint)

        text.textSize = btnSz * 0.58f
        text.color = Color.WHITE
        canvas.drawText("◀", decRect.centerX(), decRect.centerY() + btnSz * 0.2f, text)
        canvas.drawText("▶", incRect.centerX(), incRect.centerY() + btnSz * 0.2f, text)

        textLeft.textSize = h * 0.34f
        textLeft.color = Color.rgb(200, 210, 232)
        canvas.drawText(label, x + 12f, y + h * 0.42f, textLeft)
        textLeft.textSize = h * 0.36f
        textLeft.color = Color.rgb(255, 224, 108)
        canvas.drawText(value, x + 12f, y + h * 0.80f, textLeft)

        menuButtons.add(decId to decRect)
        menuButtons.add(incId to incRect)
    }

    private fun drawTopBar(canvas: Canvas) {
        // Subtle gradient strip
        paint.shader = LinearGradient(0f, 0f, 0f, topBarH + 14f, Color.argb(190, 8, 10, 22), Color.argb(0, 8, 10, 22), Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, viewW, topBarH + 14f, paint)
        paint.shader = null

        // Tank score/HP badges on left-center
        val maxBadgesArea = rectBtnZoom.left - 18f
        val count = maxOf(1, engine.tanks.size)
        val badgeW = minOf(128f, (maxBadgesArea - 16f - (count - 1) * 6f) / count)
        val activeId = engine.activeTank()?.id ?: -1

        var bx = 12f
        val by = 7f
        val bh = topBarH - 12f
        for (t in engine.tanks) {
            val r = RectF(bx, by, bx + badgeW, by + bh)
            paint.color = when {
                !t.alive -> Color.argb(110, 28, 28, 34)
                t.id == activeId -> Color.argb(230, 50, 42, 82)
                else -> Color.argb(165, 20, 22, 36)
            }
            canvas.drawRoundRect(r, 9f, 9f, paint)
            if (t.id == activeId && t.alive) {
                stroke.color = Color.rgb(255, 225, 88)
                stroke.strokeWidth = 2f
                canvas.drawRoundRect(r, 9f, 9f, stroke)
            }
            textLeft.textSize = bh * 0.30f
            textLeft.color = if (t.alive) t.colorTrim else Color.GRAY
            canvas.drawText(t.name, bx + 6f, by + bh * 0.38f, textLeft)

            val hpStr = if (t.alive) "${t.hp} HP" else "KO"
            textLeft.textSize = bh * 0.27f
            textLeft.color = if (t.alive) Color.WHITE else Color.rgb(255, 92, 92)
            canvas.drawText(hpStr, bx + 6f, by + bh * 0.72f, textLeft)

            // Mini HP line
            if (t.alive) {
                val frac = (t.hp.toFloat() / t.maxHp).coerceIn(0f, 1f)
                paint.color = Color.argb(140, 0, 0, 0)
                canvas.drawRect(bx + 6f, by + bh - 6f, bx + badgeW - 6f, by + bh - 2.5f, paint)
                paint.color = t.colorLight
                canvas.drawRect(bx + 6f, by + bh - 6f, bx + 6f + (badgeW - 12f) * frac, by + bh - 2.5f, paint)
            }
            bx += badgeW + 6f
        }

        // Wind & Round pill floating below top bar center
        val pw = 178f
        val ph = 30f
        val px = viewW * 0.5f - pw * 0.5f
        val py = topBarH + 4f
        paint.color = Color.argb(165, 16, 18, 32)
        canvas.drawRoundRect(RectF(px, py, px + pw, py + ph), 15f, 15f, paint)
        val wStr = when {
            abs(engine.wind) < 1f -> "R${engine.roundNumber}  •  WIATR: 0"
            engine.wind > 0f -> "R${engine.roundNumber}  •  WIATR: ${engine.wind.toInt()} ▶"
            else -> "R${engine.roundNumber}  •  ◀ WIATR: ${abs(engine.wind.toInt())}"
        }
        text.textSize = 14f
        text.color = if (abs(engine.wind) > 50f) Color.rgb(255, 185, 85) else Color.rgb(190, 232, 255)
        canvas.drawText(wStr, viewW * 0.5f, py + 20f, text)

        // Utility buttons
        drawTopIconBtn(canvas, rectBtnZoom, if (engine.overviewZoom) "1:1" else "MAP", engine.overviewZoom)
        drawTopIconBtn(canvas, rectBtnSpeed, "${engine.botSpeedMultiplier.toInt()}x", engine.botSpeedMultiplier > 1f)
        drawTopIconBtn(canvas, rectBtnMute, if (engine.sound.muted) "OFF" else "SFX", !engine.sound.muted)
        drawTopIconBtn(canvas, rectBtnMenu, "≡", false)
    }

    private fun drawTopIconBtn(canvas: Canvas, r: RectF, label: String, active: Boolean) {
        paint.color = if (active) Color.argb(230, 88, 62, 168) else Color.argb(190, 28, 32, 50)
        canvas.drawRoundRect(r, 10f, 10f, paint)
        stroke.color = if (active) Color.rgb(215, 175, 255) else Color.argb(120, 145, 165, 200)
        stroke.strokeWidth = 1.6f
        canvas.drawRoundRect(r, 10f, 10f, stroke)
        text.textSize = r.height() * 0.36f
        text.color = Color.WHITE
        canvas.drawText(label, r.centerX(), r.centerY() + r.height() * 0.13f, text)
    }

    private fun drawBottomConsole(canvas: Canvas) {
        val t = engine.activeTank()
        val canAct = engine.phase == TurnPhase.AIMING && t != null && !t.isBot
        val barTop = viewH - hudH

        // Brushed dark metallic console panel (modernized homage to Pocket Tanks bar)
        paint.shader = LinearGradient(
            0f, barTop, 0f, viewH,
            Color.rgb(42, 46, 62), Color.rgb(18, 20, 30), Shader.TileMode.CLAMP
        )
        canvas.drawRect(0f, barTop, viewW, viewH, paint)
        paint.shader = null
        stroke.color = Color.argb(190, 152, 118, 225)
        stroke.strokeWidth = 2.5f
        canvas.drawLine(0f, barTop, viewW, barTop, stroke)

        val alphaMod = if (canAct) 255 else 135

        // 1. MOVE controls & fuel gauge
        val moveL = rectMoveL.left
        val moveR = rectMoveR.right
        val fuelY = barTop + hudH * 0.14f
        val fuelPct = if (t != null && t.maxMoveFuel > 0f) (t.moveFuel / t.maxMoveFuel).coerceIn(0f, 1f) else 0f
        text.textSize = hudH * 0.135f
        text.color = Color.argb(alphaMod, 205, 215, 238)
        val stepsLeft = if (t != null) (t.moveFuel / 24f).toInt() else 0
        canvas.drawText("RUCH: $stepsLeft", (moveL + moveR) * 0.5f, fuelY + hudH * 0.11f, text)
        paint.color = Color.argb(180, 12, 14, 22)
        canvas.drawRoundRect(RectF(moveL, fuelY + hudH * 0.15f, moveR, fuelY + hudH * 0.22f), 5f, 5f, paint)
        paint.color = if (t != null && t.frozenTurns > 0) Color.rgb(120, 230, 255) else Color.rgb(88, 228, 128)
        canvas.drawRoundRect(RectF(moveL, fuelY + hudH * 0.15f, moveL + (moveR - moveL) * fuelPct, fuelY + hudH * 0.22f), 5f, 5f, paint)

        drawActionBtn(canvas, rectMoveL, "◀", canAct && fuelPct > 0.01f, Color.rgb(62, 74, 108))
        drawActionBtn(canvas, rectMoveR, "▶", canAct && fuelPct > 0.01f, Color.rgb(62, 74, 108))

        // 2. WEAPON selector button
        val selWid = t?.selectedWeapon ?: WeaponId.STANDARD
        val selDef = Weapons.get(selWid)
        val selCount = t?.ammo?.get(selWid) ?: -1
        paint.color = Color.argb(225, 26, 28, 44)
        canvas.drawRoundRect(rectWeaponBtn, 14f, 14f, paint)
        stroke.color = selDef.colorPrimary
        stroke.strokeWidth = 2.2f
        canvas.drawRoundRect(rectWeaponBtn, 14f, 14f, stroke)

        Weapons.drawIcon(canvas, selWid, rectWeaponBtn.left + rectWeaponBtn.height() * 0.48f, rectWeaponBtn.centerY(), rectWeaponBtn.height() * 0.34f, paint)
        val tx = rectWeaponBtn.left + rectWeaponBtn.height() * 0.90f
        textLeft.textSize = rectWeaponBtn.height() * 0.165f
        textLeft.color = Color.rgb(175, 190, 215)
        canvas.drawText("AMUNICJA (▼)", tx, rectWeaponBtn.top + rectWeaponBtn.height() * 0.28f, textLeft)
        textLeft.textSize = rectWeaponBtn.height() * 0.21f
        textLeft.color = Color.WHITE
        canvas.drawText(selDef.name, tx, rectWeaponBtn.top + rectWeaponBtn.height() * 0.56f, textLeft)
        textLeft.textSize = rectWeaponBtn.height() * 0.18f
        textLeft.color = selDef.colorPrimary
        val cntStr = if (selCount == -1) "∞ bez limitu" else "Pozostało: x$selCount"
        canvas.drawText(cntStr, tx, rectWeaponBtn.top + rectWeaponBtn.height() * 0.80f, textLeft)

        // 3. FIRE button
        val pulse = if (canAct) 0.5f + 0.5f * sin(engine.globalTime * 6f) else 0f
        paint.shader = LinearGradient(
            rectFireBtn.left, rectFireBtn.top, rectFireBtn.left, rectFireBtn.bottom,
            if (canAct) Color.rgb(255, (140 + pulse * 40).toInt(), 32) else Color.rgb(74, 74, 84),
            if (canAct) Color.rgb(212, 46, 26) else Color.rgb(48, 48, 56),
            Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rectFireBtn, 16f, 16f, paint)
        paint.shader = null
        stroke.color = if (canAct) Color.rgb(255, 240, 150) else Color.GRAY
        stroke.strokeWidth = if (canAct) 2.6f else 1.5f
        canvas.drawRoundRect(rectFireBtn, 16f, 16f, stroke)
        text.textSize = rectFireBtn.height() * 0.29f
        text.color = Color.WHITE
        canvas.drawText(if (t?.isBot == true) "BOT..." else "OGIEŃ!", rectFireBtn.centerX(), rectFireBtn.centerY() + rectFireBtn.height() * 0.10f, text)

        // 4. ANGLE slider
        val ang = t?.angleDeg ?: 45f
        drawSliderRow(canvas, rectAngleMinus, rectAnglePlus, rectAngleTrack, "KĄT: ${ang.toInt()}°", ang / 180f, Color.rgb(92, 198, 255), canAct)

        // 5. POWER slider
        val pow = t?.power ?: 55f
        drawSliderRow(canvas, rectPowerMinus, rectPowerPlus, rectPowerTrack, "SIŁA: ${pow.toInt()}%", (pow - 10f) / 90f, Color.rgb(255, 118, 58), canAct)

        // 6. Live mini tank turret preview on far right!
        val prevCX = viewW - hudH * 0.46f
        val prevCY = barTop + hudH * 0.62f
        val pr = hudH * 0.38f
        paint.color = Color.argb(185, 18, 22, 34)
        canvas.drawCircle(prevCX, barTop + hudH * 0.5f, pr, paint)
        stroke.color = Color.argb(120, 155, 175, 210)
        stroke.strokeWidth = 1.6f
        canvas.drawCircle(prevCX, barTop + hudH * 0.5f, pr, stroke)
        if (t != null) {
            val rad = t.angleDeg * PI.toFloat() / 180f
            stroke.color = t.colorTrim
            stroke.strokeWidth = 5f
            stroke.strokeCap = Paint.Cap.ROUND
            canvas.drawLine(prevCX, prevCY - 8f, prevCX + cos(rad) * (pr * 0.72f), prevCY - 8f - sin(rad) * (pr * 0.72f), stroke)
            paint.color = t.colorLight
            canvas.drawOval(prevCX - 14f, prevCY - 16f, prevCX + 14f, prevCY + 1f, paint)
            paint.color = Color.rgb(32, 36, 46)
            canvas.drawRoundRect(RectF(prevCX - 22f, prevCY - 3f, prevCX + 22f, prevCY + 8f), 5f, 5f, paint)
        }
    }

    private fun drawActionBtn(canvas: Canvas, r: RectF, label: String, enabled: Boolean, bg: Int) {
        paint.color = if (enabled) bg else Color.argb(115, 42, 46, 58)
        canvas.drawRoundRect(r, 11f, 11f, paint)
        stroke.color = if (enabled) Color.rgb(175, 195, 232) else Color.argb(70, 120, 120, 130)
        stroke.strokeWidth = 1.6f
        canvas.drawRoundRect(r, 11f, 11f, stroke)
        text.textSize = r.height() * 0.44f
        text.color = if (enabled) Color.WHITE else Color.GRAY
        canvas.drawText(label, r.centerX(), r.centerY() + r.height() * 0.16f, text)
    }

    private fun drawSliderRow(
        canvas: Canvas, minus: RectF, plus: RectF, track: RectF,
        label: String, fracRaw: Float, fillColor: Int, enabled: Boolean
    ) {
        val frac = fracRaw.coerceIn(0f, 1f)
        drawActionBtn(canvas, minus, "-", enabled, Color.rgb(52, 58, 86))
        drawActionBtn(canvas, plus, "+", enabled, Color.rgb(52, 58, 86))

        paint.color = Color.argb(210, 16, 18, 30)
        canvas.drawRoundRect(track, 9f, 9f, paint)
        val fillR = RectF(track.left + 2f, track.top + 2f, track.left + 2f + (track.width() - 4f) * frac, track.bottom - 2f)
        paint.color = Color.argb(if (enabled) 225 else 110, Color.red(fillColor), Color.green(fillColor), Color.blue(fillColor))
        canvas.drawRoundRect(fillR, 8f, 8f, paint)
        stroke.color = Color.argb(120, 160, 175, 210)
        stroke.strokeWidth = 1.4f
        canvas.drawRoundRect(track, 9f, 9f, stroke)
        text.textSize = track.height() * 0.44f
        text.color = Color.WHITE
        canvas.drawText(label, track.centerX(), track.centerY() + track.height() * 0.16f, text)
    }

    private fun drawBanner(canvas: Canvas) {
        if (engine.bannerTimer <= 0f || engine.bannerText.isEmpty()) return
        val a = (minOf(1f, engine.bannerTimer * 1.4f) * 235).toInt()
        val bw = minOf(viewW * 0.56f, 480f)
        val bh = 46f
        val top = topBarH + 46f
        paint.color = Color.argb((a * 0.85f).toInt(), 20, 14, 42)
        canvas.drawRoundRect(RectF(viewW * 0.5f - bw * 0.5f, top, viewW * 0.5f + bw * 0.5f, top + bh), 22f, 22f, paint)
        stroke.color = Color.argb(a, 255, 215, 92)
        stroke.strokeWidth = 2f
        canvas.drawRoundRect(RectF(viewW * 0.5f - bw * 0.5f, top, viewW * 0.5f + bw * 0.5f, top + bh), 22f, 22f, stroke)
        text.textSize = 20f
        text.color = Color.argb(a, 255, 238, 145)
        canvas.drawText(engine.bannerText, viewW * 0.5f, top + 30f, text)
    }

    private fun drawWeaponDrawer(canvas: Canvas) {
        val t = engine.activeTank() ?: return
        paint.color = Color.argb(175, 4, 4, 14)
        canvas.drawRect(0f, 0f, viewW, viewH, paint)

        val dw = minOf(viewW * 0.90f, 1040f)
        val dh = minOf(viewH * 0.84f, 540f)
        val dl = (viewW - dw) * 0.5f
        val dt = (viewH - dh) * 0.5f
        drawerRect.set(dl, dt, dl + dw, dt + dh)

        paint.color = Color.argb(248, 22, 20, 40)
        canvas.drawRoundRect(drawerRect, 20f, 20f, paint)
        stroke.color = Color.rgb(175, 118, 255)
        stroke.strokeWidth = 2.4f
        canvas.drawRoundRect(drawerRect, 20f, 20f, stroke)

        // Header
        val hdrH = 56f
        textLeft.textSize = 22f
        textLeft.color = Color.rgb(255, 226, 105)
        val ownedCount = t.ammo.count { t.hasAmmo(it.key) }
        canvas.drawText("ARSENAŁ: $ownedCount / 30 rodzajów dostępnych (przewijaj w dół)", dl + 22f, dt + 36f, textLeft)

        drawerCloseRect.set(dl + dw - 104f, dt + 10f, dl + dw - 14f, dt + hdrH - 8f)
        drawActionBtn(canvas, drawerCloseRect, "ZAMKNIJ", true, Color.rgb(172, 48, 56))

        // Scrollable 3-column weapon grid
        weaponCardRects.clear()
        val listTop = dt + hdrH + 4f
        val listBottom = dt + dh - 14f
        val cols = 3
        val gap = 10f
        val cw = (dw - 36f - gap * (cols - 1)) / cols
        val ch = 66f

        // Sort: owned first, then unavailable dimmed!
        val sorted = Weapons.ALL.sortedByDescending {
            when {
                it.id == t.selectedWeapon -> 3
                t.hasAmmo(it.id) && (t.ammo[it.id] == -1) -> 2
                t.hasAmmo(it.id) -> 1
                else -> 0
            }
        }

        val totalRows = (sorted.size + cols - 1) / cols
        val contentH = totalRows * (ch + gap)
        maxDrawerScroll = maxOf(0f, contentH - (listBottom - listTop))
        drawerScrollY = drawerScrollY.coerceIn(0f, maxDrawerScroll)

        canvas.save()
        canvas.clipRect(dl + 8f, listTop, dl + dw - 8f, listBottom)

        for (i in sorted.indices) {
            val def = sorted[i]
            val r = i / cols
            val c = i % cols
            val cx = dl + 18f + c * (cw + gap)
            val cy = listTop + r * (ch + gap) - drawerScrollY
            val card = RectF(cx, cy, cx + cw, cy + ch)
            if (card.bottom < listTop || card.top > listBottom) continue

            val qty = t.ammo[def.id] ?: 0
            val avail = qty == -1 || qty > 0
            val selected = def.id == t.selectedWeapon

            paint.color = when {
                selected -> Color.argb(245, 72, 50, 128)
                avail -> Color.argb(235, 36, 38, 62)
                else -> Color.argb(140, 20, 22, 30)
            }
            canvas.drawRoundRect(card, 12f, 12f, paint)
            if (selected || avail) {
                stroke.color = if (selected) Color.rgb(255, 228, 95) else def.colorPrimary
                stroke.strokeWidth = if (selected) 2.5f else 1.2f
                canvas.drawRoundRect(card, 12f, 12f, stroke)
            }

            Weapons.drawIcon(canvas, def.id, cx + 30f, cy + ch * 0.5f, 20f, paint)
            if (!avail) {
                paint.color = Color.argb(145, 16, 18, 28)
                canvas.drawCircle(cx + 30f, cy + ch * 0.5f, 22f, paint)
            }

            textLeft.textSize = 15.5f
            textLeft.color = if (avail) Color.WHITE else Color.rgb(120, 126, 140)
            canvas.drawText(def.name, cx + 56f, cy + 25f, textLeft)

            textLeft.textSize = 11.5f
            textLeft.color = if (avail) Color.rgb(185, 198, 225) else Color.rgb(95, 100, 114)
            canvas.drawText(def.shortDesc.take(36), cx + 56f, cy + 45f, textLeft)

            // Qty badge
            val badge = when {
                qty == -1 -> "∞"
                qty > 0 -> "x$qty"
                else -> "0"
            }
            text.textSize = 15f
            text.color = when {
                qty == -1 -> Color.rgb(115, 232, 255)
                qty > 0 -> Color.rgb(255, 218, 88)
                else -> Color.rgb(110, 110, 120)
            }
            canvas.drawText(badge, card.right - 22f, cy + 26f, text)

            if (avail) {
                weaponCardRects.add(def.id to RectF(card))
            }
        }
        canvas.restore()
    }

    private fun drawVictory(canvas: Canvas) {
        paint.color = Color.argb(170, 6, 6, 18)
        canvas.drawRect(0f, 0f, viewW, viewH, paint)

        val cw = minOf(viewW * 0.78f, 760f)
        val ch = minOf(viewH * 0.78f, 440f)
        val cl = (viewW - cw) * 0.5f
        val ct = (viewH - ch) * 0.5f
        paint.color = Color.argb(242, 24, 18, 44)
        canvas.drawRoundRect(RectF(cl, ct, cl + cw, ct + ch), 22f, 22f, paint)
        stroke.color = Color.rgb(255, 218, 82)
        stroke.strokeWidth = 3f
        canvas.drawRoundRect(RectF(cl, ct, cl + cw, ct + ch), 22f, 22f, stroke)

        val winText = if (engine.winner != null) "ZWYCIĘSTWO: ${engine.winner!!.name}!" else "REMIS — WSZYSCY ZNISZCZENI!"
        text.textSize = ch * 0.095f
        text.color = engine.winner?.colorTrim ?: Color.rgb(255, 220, 92)
        canvas.drawText(winText, viewW * 0.5f, ct + ch * 0.16f, text)

        val ordered = engine.tanks.sortedByDescending { (if (it.alive) 10000 else 0) + it.score }
        var ry = ct + ch * 0.28f
        val rh = ch * 0.095f
        textLeft.textSize = rh * 0.44f
        textLeft.color = Color.rgb(190, 198, 225)
        canvas.drawText("Czołg", cl + 32f, ry, textLeft)
        canvas.drawText("Obrażenia", cl + cw * 0.42f, ry, textLeft)
        canvas.drawText("Frag / Paczki", cl + cw * 0.62f, ry, textLeft)
        canvas.drawText("Wynik", cl + cw * 0.84f, ry, textLeft)
        ry += rh * 0.35f

        for (tk in ordered) {
            ry += rh * 0.85f
            paint.color = if (tk.alive) Color.argb(120, 72, 58, 128) else Color.argb(80, 32, 32, 42)
            canvas.drawRoundRect(RectF(cl + 22f, ry - rh * 0.6f, cl + cw - 22f, ry + rh * 0.22f), 8f, 8f, paint)
            textLeft.color = tk.colorTrim
            canvas.drawText(tk.name + if (tk.alive) " ★" else "", cl + 32f, ry, textLeft)
            textLeft.color = Color.WHITE
            canvas.drawText("${tk.damageDealt}", cl + cw * 0.42f, ry, textLeft)
            canvas.drawText("${tk.kills} / ${tk.cratesCollected}", cl + cw * 0.62f, ry, textLeft)
            textLeft.color = Color.rgb(255, 224, 98)
            canvas.drawText("${tk.score}", cl + cw * 0.84f, ry, textLeft)
        }

        val bw = cw * 0.34f
        val bh = ch * 0.135f
        val btnY = ct + ch - bh - 20f
        rectRematch.set(viewW * 0.5f - bw - 14f, btnY, viewW * 0.5f - 14f, btnY + bh)
        rectBackMenu.set(viewW * 0.5f + 14f, btnY, viewW * 0.5f + bw + 14f, btnY + bh)
        drawActionBtn(canvas, rectRematch, "REWANŻ", true, Color.rgb(232, 118, 32))
        drawActionBtn(canvas, rectBackMenu, "MENU", true, Color.rgb(68, 72, 112))
    }

    fun onTouch(ev: MotionEvent, camScale: Float): Boolean {
        val x = ev.x
        val y = ev.y
        val action = ev.actionMasked

        if (engine.screen == AppScreen.MENU) {
            if (action == MotionEvent.ACTION_DOWN) {
                if (rectStartBattle.contains(x, y)) {
                    engine.sound.playClick()
                    engine.startNewMatch()
                    return true
                }
                for ((id, r) in menuButtons) {
                    if (r.contains(x, y)) {
                        handleMenuButton(id)
                        return true
                    }
                }
            }
            return true
        }

        if (engine.screen == AppScreen.VICTORY) {
            if (action == MotionEvent.ACTION_DOWN) {
                if (rectRematch.contains(x, y)) {
                    engine.sound.playClick()
                    engine.startNewMatch()
                    return true
                }
                if (rectBackMenu.contains(x, y)) {
                    engine.sound.playClick()
                    engine.startDemoBackground()
                    return true
                }
            }
            return true
        }

        // Weapon drawer consumes all touches while open
        if (engine.weaponDrawerOpen) {
            when (action) {
                MotionEvent.ACTION_DOWN -> {
                    draggingDrawer = true
                    lastDrawerTouchY = y
                    drawerTouchMoved = false
                }
                MotionEvent.ACTION_MOVE -> {
                    if (draggingDrawer) {
                        val dy = lastDrawerTouchY - y
                        if (abs(dy) > 6f) drawerTouchMoved = true
                        drawerScrollY = (drawerScrollY + dy).coerceIn(0f, maxDrawerScroll)
                        lastDrawerTouchY = y
                    }
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (!drawerTouchMoved) {
                        if (drawerCloseRect.contains(x, y) || !drawerRect.contains(x, y)) {
                            engine.weaponDrawerOpen = false
                            engine.sound.playClick()
                        } else {
                            for ((wid, r) in weaponCardRects) {
                                if (r.contains(x, y)) {
                                    engine.activeTank()?.selectedWeapon = wid
                                    engine.weaponDrawerOpen = false
                                    engine.sound.playClick()
                                    break
                                }
                            }
                        }
                    }
                    draggingDrawer = false
                }
            }
            return true
        }

        // Top utility bar
        if (action == MotionEvent.ACTION_DOWN) {
            if (rectBtnZoom.contains(x, y)) {
                engine.overviewZoom = !engine.overviewZoom
                engine.userPanning = false
                engine.sound.playClick()
                return true
            }
            if (rectBtnSpeed.contains(x, y)) {
                engine.botSpeedMultiplier = if (engine.botSpeedMultiplier > 1f) 1f else 2f
                engine.sound.playClick()
                return true
            }
            if (rectBtnMute.contains(x, y)) {
                engine.sound.muted = !engine.sound.muted
                return true
            }
            if (rectBtnMenu.contains(x, y)) {
                engine.sound.playClick()
                engine.startDemoBackground()
                return true
            }
        }

        val t = engine.activeTank()
        val canAct = engine.phase == TurnPhase.AIMING && t != null && !t.isBot

        // Bottom console controls
        if (y >= viewH - hudH) {
            if (!canAct || t == null) return true
            when (action) {
                MotionEvent.ACTION_DOWN -> {
                    when {
                        rectMoveL.contains(x, y) -> holdingMoveDir = -1f
                        rectMoveR.contains(x, y) -> holdingMoveDir = 1f
                        rectWeaponBtn.contains(x, y) -> {
                            engine.weaponDrawerOpen = true
                            drawerScrollY = 0f
                            engine.sound.playClick()
                        }
                        rectFireBtn.contains(x, y) -> engine.fireActiveWeapon()
                        rectAngleMinus.contains(x, y) -> {
                            t.angleDeg = (t.angleDeg - 1f).coerceIn(0f, 180f)
                        }
                        rectAnglePlus.contains(x, y) -> {
                            t.angleDeg = (t.angleDeg + 1f).coerceIn(0f, 180f)
                        }
                        rectPowerMinus.contains(x, y) -> {
                            t.power = (t.power - 1f).coerceIn(10f, 100f)
                        }
                        rectPowerPlus.contains(x, y) -> {
                            t.power = (t.power + 1f).coerceIn(10f, 100f)
                        }
                        rectAngleTrack.contains(x, y) -> {
                            draggingAngle = true
                            applyAngleTrack(t, x)
                        }
                        rectPowerTrack.contains(x, y) -> {
                            draggingPower = true
                            applyPowerTrack(t, x)
                        }
                    }
                }
                MotionEvent.ACTION_MOVE -> {
                    if (draggingAngle) applyAngleTrack(t, x)
                    if (draggingPower) applyPowerTrack(t, x)
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    holdingMoveDir = 0f
                    draggingAngle = false
                    draggingPower = false
                }
            }
            return true
        }

        // Playfield drag-to-pan camera on large maps!
        when (action) {
            MotionEvent.ACTION_DOWN -> {
                panningMap = true
                lastPanX = x
                lastPanY = y
            }
            MotionEvent.ACTION_MOVE -> {
                if (panningMap && !engine.overviewZoom) {
                    val dx = (lastPanX - x) / maxOf(0.25f, camScale)
                    val dy = (lastPanY - y) / maxOf(0.25f, camScale)
                    engine.userPanning = true
                    engine.targetCamX = (engine.targetCamX + dx).coerceIn(0f, engine.terrain.width.toFloat())
                    engine.targetCamY = (engine.targetCamY + dy).coerceIn(0f, engine.terrain.height.toFloat())
                    engine.camX = engine.targetCamX
                    engine.camY = engine.targetCamY
                    lastPanX = x
                    lastPanY = y
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                holdingMoveDir = 0f
                draggingAngle = false
                draggingPower = false
                panningMap = false
            }
        }
        return true
    }

    private fun applyAngleTrack(t: Tank, x: Float) {
        val frac = ((x - rectAngleTrack.left) / maxOf(1f, rectAngleTrack.width())).coerceIn(0f, 1f)
        t.angleDeg = (frac * 180f).coerceIn(0f, 180f)
    }

    private fun applyPowerTrack(t: Tank, x: Float) {
        val frac = ((x - rectPowerTrack.left) / maxOf(1f, rectPowerTrack.width())).coerceIn(0f, 1f)
        t.power = (10f + frac * 90f).coerceIn(10f, 100f)
    }

    private fun handleMenuButton(id: String) {
        engine.sound.playClick()
        val cfg = engine.config
        when (id) {
            "H_DEC" -> if (cfg.humanPlayers > 0 && cfg.humanPlayers + cfg.botPlayers > 2) cfg.humanPlayers--
            "H_INC" -> if (cfg.humanPlayers < 4 && cfg.humanPlayers + cfg.botPlayers < 6) cfg.humanPlayers++
            "B_DEC" -> if (cfg.botPlayers > 0 && cfg.humanPlayers + cfg.botPlayers > 2) cfg.botPlayers--
            "B_INC" -> if (cfg.botPlayers < 5 && cfg.humanPlayers + cfg.botPlayers < 6) cfg.botPlayers++
            "D_DEC" -> {
                val e = Difficulty.entries
                cfg.difficulty = e[(cfg.difficulty.ordinal - 1 + e.size) % e.size]
            }
            "D_INC" -> {
                val e = Difficulty.entries
                cfg.difficulty = e[(cfg.difficulty.ordinal + 1) % e.size]
            }
            "M_DEC" -> {
                val e = MapSize.entries
                cfg.mapSize = e[(cfg.mapSize.ordinal - 1 + e.size) % e.size]
            }
            "M_INC" -> {
                val e = MapSize.entries
                cfg.mapSize = e[(cfg.mapSize.ordinal + 1) % e.size]
            }
            "BI_DEC" -> cfg.biomeIndex = (cfg.biomeIndex - 1 + 5) % 5
            "BI_INC" -> cfg.biomeIndex = (cfg.biomeIndex + 1) % 5
            "W_DEC" -> {
                val e = WindMode.entries
                cfg.windMode = e[(cfg.windMode.ordinal - 1 + e.size) % e.size]
            }
            "W_INC" -> {
                val e = WindMode.entries
                cfg.windMode = e[(cfg.windMode.ordinal + 1) % e.size]
            }
            "DR_DEC" -> cfg.dropInterval = (cfg.dropInterval - 1).coerceIn(2, 4)
            "DR_INC" -> cfg.dropInterval = (cfg.dropInterval + 1).coerceIn(2, 4)
            "AR_DEC", "AR_INC" -> {
                cfg.arsenalMode = if (cfg.arsenalMode == ArsenalMode.CLASSIC) ArsenalMode.SANDBOX else ArsenalMode.CLASSIC
            }
        }
    }
}
