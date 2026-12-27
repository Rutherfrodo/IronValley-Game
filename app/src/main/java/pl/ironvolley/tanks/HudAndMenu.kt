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
import kotlin.math.atan2
import kotlin.math.hypot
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
    private val textRight = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.RIGHT
        isFakeBoldText = true
    }

    var viewW = 1920f
    var viewH = 1080f
    var u = 2.4f // jednostka skalowania (bazowy układ ~790u x 390u)
    var topBarH = 110f
    var bottomSafeH = 178f

    // Bezpieczny prostokąt pola gry (niezasłaniany przez przyciski i paski UI)
    val playAreaRect = RectF()

    // Panele pionowe (KĄT po lewej, SIŁA po prawej)
    private val leftRailRect = RectF()
    private val rightRailRect = RectF()
    private val rectAnglePlus = RectF()
    private val rectAngleTrack = RectF()
    private val rectAngleMinus = RectF()
    private val rectPowerPlus = RectF()
    private val rectPowerTrack = RectF()
    private val rectPowerMinus = RectF()

    // Dolny pasek akcji
    private val rectMoveL = RectF()
    private val rectMoveR = RectF()
    private val rectWeaponBtn = RectF()
    private val rectFireBtn = RectF()

    // Górny pasek narzędzi
    private val rectBtnAimPan = RectF()
    private val rectBtnZoom = RectF()
    private val rectBtnSpeed = RectF()
    private val rectBtnMute = RectF()
    private val rectBtnMenu = RectF()

    // Szuflada wyboru broni
    private val drawerRect = RectF()
    private val drawerCloseRect = RectF()
    private val weaponCardRects = ArrayList<Pair<WeaponId, RectF>>()
    private var drawerScrollY = 0f
    private var maxDrawerScroll = 0f
    private var pressedWeaponId: WeaponId? = null

    // Menu / Wygrana
    private val menuButtons = ArrayList<Pair<String, RectF>>()
    private val rectStartBattle = RectF()
    private val rectRematch = RectF()
    private val rectBackMenu = RectF()

    // Stany sterowania
    var holdingMoveDir = 0f
    private var holdingAngleDir = 0f
    private var holdingPowerDir = 0f
    private var stepHoldDelay = 0f
    private var stepRepeatTimer = 0f
    private var panMode = false

    private var activeControlPointer = -1
    private var draggingAngle = false
    private var draggingPower = false
    private var weaponBtnPressed = false

    // Stan celowania palcem („naciąganie” linii strzału)
    private var touchAiming = false
    private var aimEngaged = false
    private var aimStartX = 0f
    private var aimStartY = 0f
    private var aimFingerX = 0f
    private var aimFingerY = 0f

    // Przewijanie szuflady broni
    private var draggingDrawer = false
    private var drawerStartY = 0f
    private var lastDrawerTouchY = 0f
    private var drawerTouchMoved = false

    // Przesuwanie kamery
    private var panningMap = false
    private var lastPanX = 0f
    private var lastPanY = 0f

    private val tmpRect = RectF()

    fun onResize(w: Float, h: Float) {
        viewW = w
        viewH = h
        u = minOf(h / 390f, w / 790f).coerceIn(1.0f, 4.2f)
        topBarH = 46f * u
        bottomSafeH = 74f * u
        layoutHud()
    }

    fun resetControls() {
        holdingMoveDir = 0f
        holdingAngleDir = 0f
        holdingPowerDir = 0f
        draggingAngle = false
        draggingPower = false
        weaponBtnPressed = false
        touchAiming = false
        aimEngaged = false
        panningMap = false
        draggingDrawer = false
        pressedWeaponId = null
        activeControlPointer = -1
    }

    fun update(dt: Float) {
        val t = engine.activeTank()
        val canAct = engine.screen == AppScreen.PLAYING && !engine.weaponDrawerOpen &&
            engine.phase == TurnPhase.AIMING && t != null && !t.isBot
        if (!canAct || t == null) {
            holdingAngleDir = 0f
            holdingPowerDir = 0f
            holdingMoveDir = 0f
            return
        }
        if (holdingAngleDir != 0f || holdingPowerDir != 0f) {
            if (stepHoldDelay > 0f) {
                stepHoldDelay -= dt
            } else {
                stepRepeatTimer -= dt
                if (stepRepeatTimer <= 0f) {
                    stepRepeatTimer = 0.052f
                    if (holdingAngleDir != 0f) {
                        t.angleDeg = (t.angleDeg + holdingAngleDir).coerceIn(0f, 180f)
                    }
                    if (holdingPowerDir != 0f) {
                        t.power = (t.power + holdingPowerDir).coerceIn(10f, 100f)
                    }
                }
            }
        }
    }

    private fun layoutHud() {
        val margin = 8f * u
        val railW = 76f * u
        val railTop = topBarH + 6f * u
        val railBot = viewH - margin

        // Lewy pionowy panel: KĄT
        leftRailRect.set(margin, railTop, margin + railW, railBot)
        layoutVerticalRail(leftRailRect, rectAnglePlus, rectAngleTrack, rectAngleMinus)

        // Prawy pionowy panel: SIŁA
        rightRailRect.set(viewW - margin - railW, railTop, viewW - margin, railBot)
        layoutVerticalRail(rightRailRect, rectPowerPlus, rectPowerTrack, rectPowerMinus)

        // Dolny pasek akcji — dokładnie pomiędzy lewym i prawym panelem pionowym
        val innerL = leftRailRect.right + 10f * u
        val innerR = rightRailRect.left - 10f * u
        val innerW = maxOf(280f * u, innerR - innerL)
        val dockH = 58f * u
        val dockTop = viewH - dockH - margin
        val gap = 10f * u
        val moveGap = 6f * u

        val moveW = minOf(84f * u, innerW * 0.145f)
        val fireW = minOf(152f * u, innerW * 0.245f)
        val weaponW = maxOf(140f * u, innerW - (moveW * 2f + moveGap) - fireW - gap * 2f)

        val totalDockW = moveW * 2f + moveGap + gap + weaponW + gap + fireW
        var curX = (innerL + innerR - totalDockW) * 0.5f

        rectMoveL.set(curX, dockTop, curX + moveW, dockTop + dockH)
        curX += moveW + moveGap
        rectMoveR.set(curX, dockTop, curX + moveW, dockTop + dockH)
        curX += moveW + gap
        rectWeaponBtn.set(curX, dockTop, curX + weaponW, dockTop + dockH)
        curX += weaponW + gap
        rectFireBtn.set(curX, dockTop, curX + fireW, dockTop + dockH)

        // Górne przyciski narzędziowe
        val iconH = 34f * u
        val iconW = 42f * u
        val ty = (topBarH - iconH) * 0.5f
        val topGap = 6f * u
        var rx = viewW - margin
        rectBtnMenu.set(rx - iconW, ty, rx, ty + iconH); rx -= iconW + topGap
        rectBtnMute.set(rx - iconW, ty, rx, ty + iconH); rx -= iconW + topGap
        rectBtnSpeed.set(rx - iconW, ty, rx, ty + iconH); rx -= iconW + topGap
        rectBtnZoom.set(rx - iconW * 1.12f, ty, rx, ty + iconH); rx -= iconW * 1.12f + topGap
        rectBtnAimPan.set(rx - iconW * 1.12f, ty, rx, ty + iconH)

        // Obszar pola gry wolny od pasków i wszystkich przycisków UI
        val uiGap = 6f * u
        val statusBarBottom = topBarH + 35f * u // topBarH + 5u + 30u (drawTopStatusAndMoveBar)
        val pLeft = leftRailRect.right + uiGap
        val pTop = statusBarBottom + uiGap
        val pRight = maxOf(pLeft + 100f, rightRailRect.left - uiGap)
        val pBottom = maxOf(pTop + 100f, dockTop - uiGap)
        playAreaRect.set(pLeft, pTop, pRight, pBottom)
    }

    private fun layoutVerticalRail(rail: RectF, plus: RectF, track: RectF, minus: RectF) {
        val pad = 7f * u
        val headerH = 44f * u
        val btnH = 54f * u
        val btnGap = 8f * u

        plus.set(rail.left + pad, rail.top + headerH, rail.right - pad, rail.top + headerH + btnH)
        minus.set(rail.left + pad, rail.bottom - pad - btnH, rail.right - pad, rail.bottom - pad)

        val trackW = 32f * u
        val tTop = plus.bottom + btnGap
        val tBot = minus.top - btnGap
        track.set(rail.centerX() - trackW * 0.5f, tTop, rail.centerX() + trackW * 0.5f, maxOf(tTop + 20f * u, tBot))
    }

    fun draw(canvas: Canvas, cam: GameRenderer.CameraTransform) {
        when (engine.screen) {
            AppScreen.MENU -> drawMenu(canvas)
            AppScreen.PLAYING -> {
                if (touchAiming && aimEngaged && !engine.weaponDrawerOpen) {
                    drawTouchAimOverlay(canvas, cam)
                }
                drawTopBar(canvas)
                drawTopStatusAndMoveBar(canvas)
                drawVerticalControls(canvas)
                drawBottomDock(canvas)
                drawBanner(canvas)
                if (engine.weaponDrawerOpen) drawWeaponDrawer(canvas)
            }
            AppScreen.VICTORY -> {
                drawTopBar(canvas)
                drawVictory(canvas)
            }
        }
    }

    private fun drawTouchAimOverlay(canvas: Canvas, cam: GameRenderer.CameraTransform) {
        val t = engine.activeTank() ?: return
        val pivotSX = t.x * cam.scale + cam.offsetX
        val pivotSY = (t.y - 16f) * cam.scale + cam.offsetY

        val powFrac = ((t.power - 10f) / 90f).coerceIn(0f, 1f)
        val lineColor = when {
            powFrac < 0.4f -> Color.rgb(92, 232, 255)
            powFrac < 0.72f -> Color.rgb(255, 224, 88)
            else -> Color.rgb(255, 98, 48)
        }

        // Glow + główna naciągnięta linia strzału
        stroke.strokeCap = Paint.Cap.ROUND
        stroke.color = Color.argb(95, Color.red(lineColor), Color.green(lineColor), Color.blue(lineColor))
        stroke.strokeWidth = 9f * u
        canvas.drawLine(pivotSX, pivotSY, aimFingerX, aimFingerY, stroke)

        stroke.color = Color.argb(235, Color.red(lineColor), Color.green(lineColor), Color.blue(lineColor))
        stroke.strokeWidth = 3f * u
        canvas.drawLine(pivotSX, pivotSY, aimFingerX, aimFingerY, stroke)

        // Podziałki mocy 25/50/75/100% na linii
        val minD = 20f * u
        val maxD = minOf(viewW, viewH) * 0.42f
        val dx = aimFingerX - pivotSX
        val dy = aimFingerY - pivotSY
        val dist = hypot(dx, dy).coerceAtLeast(1f)
        val ux = dx / dist
        val uy = dy / dist
        for (pct in floatArrayOf(0.25f, 0.5f, 0.75f, 1.0f)) {
            val d = minD + (maxD - minD) * pct
            val mx = pivotSX + ux * d
            val my = pivotSY + uy * d
            paint.color = Color.argb(180, 255, 255, 255)
            canvas.drawCircle(mx, my, if (pct == 1f) 4.2f * u else 2.6f * u, paint)
        }

        // Celownik przy palcu
        stroke.color = lineColor
        stroke.strokeWidth = 2.6f * u
        val r = 18f * u
        canvas.drawCircle(aimFingerX, aimFingerY, r, stroke)
        canvas.drawCircle(aimFingerX, aimFingerY, r * 0.35f, stroke)

        // Etykieta KĄT • SIŁA ponad palcem
        val pillW = 128f * u
        val pillH = 30f * u
        val px = aimFingerX.coerceIn(pillW * 0.5f + 10f * u, viewW - pillW * 0.5f - 10f * u)
        val py = (aimFingerY - 46f * u).coerceAtLeast(playAreaRect.top + 18f * u)
        tmpRect.set(px - pillW * 0.5f, py - pillH * 0.5f, px + pillW * 0.5f, py + pillH * 0.5f)
        paint.color = Color.argb(230, 14, 16, 30)
        canvas.drawRoundRect(tmpRect, pillH * 0.5f, pillH * 0.5f, paint)
        stroke.color = lineColor
        stroke.strokeWidth = 2f * u
        canvas.drawRoundRect(tmpRect, pillH * 0.5f, pillH * 0.5f, stroke)

        text.textSize = 14.5f * u
        text.color = Color.WHITE
        canvas.drawText("${t.angleDeg.toInt()}°  •  ${t.power.toInt()}%", px, py + 5f * u, text)
    }

    private fun drawMenu(canvas: Canvas) {
        menuButtons.clear()
        paint.color = Color.argb(138, 10, 8, 22)
        canvas.drawRect(0f, 0f, viewW, viewH, paint)

        val cardW = minOf(viewW * 0.92f, 720f * u)
        val cardH = minOf(viewH * 0.90f, 355f * u)
        val left = (viewW - cardW) * 0.5f
        val top = (viewH - cardH) * 0.5f
        val cardRect = RectF(left, top, left + cardW, top + cardH)

        paint.shader = LinearGradient(
            left, top, left, top + cardH,
            Color.argb(240, 26, 20, 48), Color.argb(245, 14, 16, 30), Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(cardRect, 18f * u, 18f * u, paint)
        paint.shader = null
        stroke.color = Color.argb(160, 175, 115, 255)
        stroke.strokeWidth = 2.2f * u
        canvas.drawRoundRect(cardRect, 18f * u, 18f * u, stroke)

        text.textSize = 34f * u
        text.color = Color.rgb(255, 220, 92)
        canvas.drawText("IRON VOLLEY", viewW * 0.5f, top + 40f * u, text)
        text.textSize = 13.5f * u
        text.color = Color.rgb(198, 175, 245)
        canvas.drawText("30 broni • zniszczalny teren • zrzuty ze spadochronem", viewW * 0.5f, top + 60f * u, text)

        val colGap = 16f * u
        val padX = 20f * u
        val colW = (cardW - colGap - padX * 2f) * 0.5f
        val c1X = left + padX
        val c2X = c1X + colW + colGap
        val rowStart = top + 74f * u
        val rowH = 44f * u
        val rowStep = 51f * u
        val cfg = engine.config

        drawOptionRow(canvas, c1X, rowStart, colW, rowH, "Gracze (ekran):", "${cfg.humanPlayers}", "H_DEC", "H_INC")
        drawOptionRow(canvas, c1X, rowStart + rowStep, colW, rowH, "Boty (AI):", "${cfg.botPlayers}", "B_DEC", "B_INC")
        drawOptionRow(canvas, c1X, rowStart + rowStep * 2f, colW, rowH, "Poziom AI:", cfg.difficulty.label, "D_DEC", "D_INC")
        drawOptionRow(canvas, c1X, rowStart + rowStep * 3f, colW, rowH, "Zrzuty paczek:", "co ${cfg.dropInterval} rundy", "DR_DEC", "DR_INC")

        drawOptionRow(canvas, c2X, rowStart, colW, rowH, "Rozmiar mapy:", cfg.mapSize.label, "M_DEC", "M_INC")
        val biomeName = if (cfg.biomeIndex == 4) "Losowy" else BiomeTheme.entries[cfg.biomeIndex].label
        drawOptionRow(canvas, c2X, rowStart + rowStep, colW, rowH, "Biom / Niebo:", biomeName, "BI_DEC", "BI_INC")
        drawOptionRow(canvas, c2X, rowStart + rowStep * 2f, colW, rowH, "Wiatr:", cfg.windMode.label, "W_DEC", "W_INC")
        drawOptionRow(canvas, c2X, rowStart + rowStep * 3f, colW, rowH, "Arsenał:", cfg.arsenalMode.label, "AR_DEC", "AR_INC")

        val totalTanks = (cfg.humanPlayers + cfg.botPlayers).coerceIn(2, 6)
        text.textSize = 12.5f * u
        text.color = Color.rgb(160, 220, 255)
        canvas.drawText("Łącznie na mapie: $totalTanks czołgów (min. 2, maks. 6)", viewW * 0.5f, cardRect.bottom - 62f * u, text)

        val bw = cardW * 0.46f
        val bh = 46f * u
        rectStartBattle.set(viewW * 0.5f - bw * 0.5f, cardRect.bottom - bh - 12f * u, viewW * 0.5f + bw * 0.5f, cardRect.bottom - 12f * u)
        paint.shader = LinearGradient(
            rectStartBattle.left, rectStartBattle.top, rectStartBattle.left, rectStartBattle.bottom,
            Color.rgb(255, 168, 42), Color.rgb(225, 72, 28), Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rectStartBattle, bh * 0.35f, bh * 0.35f, paint)
        paint.shader = null
        stroke.color = Color.rgb(255, 240, 165)
        stroke.strokeWidth = 2.2f * u
        canvas.drawRoundRect(rectStartBattle, bh * 0.35f, bh * 0.35f, stroke)

        text.textSize = 18.5f * u
        text.color = Color.WHITE
        canvas.drawText("ROZPOCZNIJ BITWĘ!", rectStartBattle.centerX(), rectStartBattle.centerY() + 6.5f * u, text)
    }

    private fun drawOptionRow(
        canvas: Canvas, x: Float, y: Float, w: Float, h: Float,
        label: String, value: String, decId: String, incId: String
    ) {
        tmpRect.set(x, y, x + w, y + h)
        paint.color = Color.argb(155, 42, 34, 72)
        canvas.drawRoundRect(tmpRect, 10f * u, 10f * u, paint)

        val btnSz = h * 0.80f
        val pad = (h - btnSz) * 0.5f
        val decRect = RectF(x + w - btnSz * 2.15f - pad * 2.4f, y + pad, x + w - btnSz * 1.15f - pad * 2.4f, y + pad + btnSz)
        val incRect = RectF(x + w - btnSz - pad, y + pad, x + w - pad, y + pad + btnSz)

        paint.color = Color.argb(230, 74, 62, 118)
        canvas.drawRoundRect(decRect, 8f * u, 8f * u, paint)
        canvas.drawRoundRect(incRect, 8f * u, 8f * u, paint)

        text.textSize = btnSz * 0.52f
        text.color = Color.WHITE
        canvas.drawText("◀", decRect.centerX(), decRect.centerY() + btnSz * 0.18f, text)
        canvas.drawText("▶", incRect.centerX(), incRect.centerY() + btnSz * 0.18f, text)

        textLeft.textSize = 12.2f * u
        textLeft.color = Color.rgb(200, 210, 232)
        canvas.drawText(label, x + 10f * u, y + h * 0.40f, textLeft)
        textLeft.textSize = 14f * u
        textLeft.color = Color.rgb(255, 224, 108)
        canvas.drawText(value, x + 10f * u, y + h * 0.82f, textLeft)

        menuButtons.add(decId to decRect)
        menuButtons.add(incId to incRect)
    }

    private fun drawTopBar(canvas: Canvas) {
        paint.shader = LinearGradient(0f, 0f, 0f, topBarH + 10f * u, Color.argb(205, 8, 10, 22), Color.argb(0, 8, 10, 22), Shader.TileMode.CLAMP)
        canvas.drawRect(0f, 0f, viewW, topBarH + 10f * u, paint)
        paint.shader = null

        val maxBadgesArea = rectBtnAimPan.left - 12f * u
        val count = maxOf(1, engine.tanks.size)
        val badgeGap = 5f * u
        val badgeW = minOf(102f * u, (maxBadgesArea - 8f * u - (count - 1) * badgeGap) / count)
        val activeId = engine.activeTank()?.id ?: -1

        var bx = 8f * u
        val by = 5f * u
        val bh = topBarH - 10f * u
        for (t in engine.tanks) {
            tmpRect.set(bx, by, bx + badgeW, by + bh)
            paint.color = when {
                !t.alive -> Color.argb(120, 28, 28, 34)
                t.id == activeId -> Color.argb(235, 56, 46, 94)
                else -> Color.argb(175, 20, 22, 36)
            }
            canvas.drawRoundRect(tmpRect, 8f * u, 8f * u, paint)
            if (t.id == activeId && t.alive) {
                stroke.color = Color.rgb(255, 225, 88)
                stroke.strokeWidth = 2f * u
                canvas.drawRoundRect(tmpRect, 8f * u, 8f * u, stroke)
            }
            textLeft.textSize = 11.2f * u
            textLeft.color = if (t.alive) t.colorTrim else Color.GRAY
            canvas.drawText(t.name.take(9), bx + 5f * u, by + bh * 0.39f, textLeft)

            val hpStr = if (t.alive) "${t.hp} HP" else "KO"
            textLeft.textSize = 10.5f * u
            textLeft.color = if (t.alive) Color.WHITE else Color.rgb(255, 92, 92)
            canvas.drawText(hpStr, bx + 5f * u, by + bh * 0.72f, textLeft)

            if (t.alive) {
                val frac = (t.hp.toFloat() / t.maxHp).coerceIn(0f, 1f)
                val barY = by + bh - 5.5f * u
                paint.color = Color.argb(150, 0, 0, 0)
                canvas.drawRect(bx + 5f * u, barY, bx + badgeW - 5f * u, barY + 3.2f * u, paint)
                paint.color = t.colorLight
                canvas.drawRect(bx + 5f * u, barY, bx + 5f * u + (badgeW - 10f * u) * frac, barY + 3.2f * u, paint)
            }
            bx += badgeW + badgeGap
        }

        drawTopIconBtn(canvas, rectBtnAimPan, if (panMode) "✋" else "🎯", !panMode)
        drawTopIconBtn(canvas, rectBtnZoom, if (engine.overviewZoom) "1:1" else "MAP", engine.overviewZoom)
        drawTopIconBtn(canvas, rectBtnSpeed, "${engine.botSpeedMultiplier.toInt()}x", engine.botSpeedMultiplier > 1f)
        drawTopIconBtn(canvas, rectBtnMute, if (engine.sound.muted) "OFF" else "SFX", !engine.sound.muted)
        drawTopIconBtn(canvas, rectBtnMenu, "≡", false)
    }

    private fun drawTopIconBtn(canvas: Canvas, r: RectF, label: String, active: Boolean) {
        paint.color = if (active) Color.argb(235, 88, 62, 168) else Color.argb(200, 28, 32, 50)
        canvas.drawRoundRect(r, 9f * u, 9f * u, paint)
        stroke.color = if (active) Color.rgb(215, 175, 255) else Color.argb(135, 145, 165, 200)
        stroke.strokeWidth = 1.6f * u
        canvas.drawRoundRect(r, 9f * u, 9f * u, stroke)
        text.textSize = if (label.length <= 2) 15f * u else 12.2f * u
        text.color = Color.WHITE
        canvas.drawText(label, r.centerX(), r.centerY() + 4.8f * u, text)
    }

    private fun drawTopStatusAndMoveBar(canvas: Canvas) {
        val t = engine.activeTank()
        val barW = minOf(rightRailRect.left - leftRailRect.right - 20f * u, 420f * u)
        val barH = 30f * u
        val bx = viewW * 0.5f - barW * 0.5f
        val by = topBarH + 5f * u

        tmpRect.set(bx, by, bx + barW, by + barH)
        paint.color = Color.argb(195, 14, 18, 32)
        canvas.drawRoundRect(tmpRect, barH * 0.5f, barH * 0.5f, paint)
        stroke.color = Color.argb(145, 155, 180, 225)
        stroke.strokeWidth = 1.5f * u
        canvas.drawRoundRect(tmpRect, barH * 0.5f, barH * 0.5f, stroke)

        // Lewa połowa: runda + wiatr
        val wStr = when {
            abs(engine.wind) < 1f -> "R${engine.roundNumber} • WIATR 0"
            engine.wind > 0f -> "R${engine.roundNumber} • WIATR ${engine.wind.toInt()} ▶"
            else -> "R${engine.roundNumber} • ◀ ${abs(engine.wind.toInt())}"
        }
        text.textSize = 12.5f * u
        text.color = if (abs(engine.wind) > 50f) Color.rgb(255, 185, 85) else Color.rgb(190, 232, 255)
        canvas.drawText(wStr, bx + barW * 0.25f, by + barH * 0.65f, text)

        // Separator pionowy
        stroke.color = Color.argb(95, 180, 195, 225)
        stroke.strokeWidth = 1.2f * u
        canvas.drawLine(bx + barW * 0.50f, by + 6f * u, bx + barW * 0.50f, by + barH - 6f * u, stroke)

        // Prawa połowa: pasek RUCH (paliwo ruchu na górze!)
        val fuelPct = if (t != null && t.maxMoveFuel > 0f) (t.moveFuel / t.maxMoveFuel).coerceIn(0f, 1f) else 0f
        val stepsLeft = if (t != null) (t.moveFuel / 24f).toInt() else 0
        val labelX = bx + barW * 0.53f
        textLeft.textSize = 11.8f * u
        textLeft.color = if (t != null && t.frozenTurns > 0) Color.rgb(125, 235, 255) else Color.rgb(195, 240, 205)
        canvas.drawText("RUCH: $stepsLeft", labelX, by + barH * 0.65f, textLeft)

        val meterL = bx + barW * 0.72f
        val meterR = bx + barW - 10f * u
        val meterTop = by + 8f * u
        val meterBot = by + barH - 8f * u
        tmpRect.set(meterL, meterTop, meterR, meterBot)
        paint.color = Color.argb(190, 6, 8, 16)
        canvas.drawRoundRect(tmpRect, 6f * u, 6f * u, paint)

        val fillR = meterL + (meterR - meterL) * fuelPct
        if (fuelPct > 0.01f) {
            tmpRect.set(meterL, meterTop, fillR, meterBot)
            paint.color = if (t != null && t.frozenTurns > 0) Color.rgb(112, 232, 255) else Color.rgb(84, 232, 122)
            canvas.drawRoundRect(tmpRect, 6f * u, 6f * u, paint)
        }
        stroke.color = Color.argb(110, 175, 200, 225)
        stroke.strokeWidth = 1f * u
        tmpRect.set(meterL, meterTop, meterR, meterBot)
        canvas.drawRoundRect(tmpRect, 6f * u, 6f * u, stroke)
    }

    private fun drawVerticalControls(canvas: Canvas) {
        val t = engine.activeTank()
        val canAct = engine.phase == TurnPhase.AIMING && t != null && !t.isBot
        val ang = t?.angleDeg ?: 45f
        val pow = t?.power ?: 55f

        drawVerticalRailPanel(
            canvas, leftRailRect, rectAnglePlus, rectAngleTrack, rectAngleMinus,
            "KĄT", "${ang.toInt()}°", ang / 180f,
            Color.rgb(92, 205, 255), Color.rgb(36, 128, 225), canAct
        )

        drawVerticalRailPanel(
            canvas, rightRailRect, rectPowerPlus, rectPowerTrack, rectPowerMinus,
            "SIŁA", "${pow.toInt()}%", (pow - 10f) / 90f,
            Color.rgb(255, 212, 82), Color.rgb(235, 78, 32), canAct
        )
    }

    private fun drawVerticalRailPanel(
        canvas: Canvas, panel: RectF, plus: RectF, track: RectF, minus: RectF,
        title: String, valueStr: String, fracRaw: Float,
        colTop: Int, colBot: Int, enabled: Boolean
    ) {
        val frac = fracRaw.coerceIn(0f, 1f)
        paint.color = Color.argb(185, 16, 20, 36)
        canvas.drawRoundRect(panel, 16f * u, 16f * u, paint)
        stroke.color = if (enabled) {
            Color.argb(150, Color.red(colTop), Color.green(colTop), Color.blue(colTop))
        } else Color.argb(75, 120, 130, 150)
        stroke.strokeWidth = 1.8f * u
        canvas.drawRoundRect(panel, 16f * u, 16f * u, stroke)

        text.textSize = 11.5f * u
        text.color = if (enabled) Color.rgb(190, 205, 232) else Color.GRAY
        canvas.drawText(title, panel.centerX(), panel.top + 15f * u, text)

        text.textSize = 18.5f * u
        text.color = if (enabled) colTop else Color.GRAY
        canvas.drawText(valueStr, panel.centerX(), panel.top + 36f * u, text)

        drawActionBtn(canvas, plus, "+", enabled, Color.rgb(58, 66, 98), 26f * u)
        drawActionBtn(canvas, minus, "−", enabled, Color.rgb(58, 66, 98), 26f * u)

        // Pionowy tor suwaka
        val rad = track.width() * 0.45f
        paint.color = Color.argb(225, 10, 12, 22)
        canvas.drawRoundRect(track, rad, rad, paint)

        val fillTop = track.bottom - 3f * u - (track.height() - 6f * u) * frac
        if (frac > 0.01f) {
            tmpRect.set(track.left + 3f * u, fillTop, track.right - 3f * u, track.bottom - 3f * u)
            paint.shader = LinearGradient(
                track.left, track.top, track.left, track.bottom,
                colTop, colBot, Shader.TileMode.CLAMP
            )
            canvas.drawRoundRect(tmpRect, rad * 0.85f, rad * 0.85f, paint)
            paint.shader = null
        }

        // Znaczniki podziałki 25/50/75%
        stroke.color = Color.argb(95, 255, 255, 255)
        stroke.strokeWidth = 1.2f * u
        for (tick in floatArrayOf(0.25f, 0.5f, 0.75f)) {
            val ty = track.bottom - track.height() * tick
            canvas.drawLine(track.left + 3f * u, ty, track.right - 3f * u, ty, stroke)
        }

        stroke.color = Color.argb(145, 170, 185, 220)
        stroke.strokeWidth = 1.6f * u
        canvas.drawRoundRect(track, rad, rad, stroke)

        // Duży uchwyt (gałka) suwaka
        val knobY = (track.bottom - track.height() * frac).coerceIn(track.top + 8f * u, track.bottom - 8f * u)
        paint.color = if (enabled) Color.WHITE else Color.LTGRAY
        canvas.drawCircle(track.centerX(), knobY, track.width() * 0.58f, paint)
        stroke.color = if (enabled) colTop else Color.GRAY
        stroke.strokeWidth = 3f * u
        canvas.drawCircle(track.centerX(), knobY, track.width() * 0.58f, stroke)
    }

    private fun drawBottomDock(canvas: Canvas) {
        val t = engine.activeTank()
        val canAct = engine.phase == TurnPhase.AIMING && t != null && !t.isBot
        val fuelPct = if (t != null && t.maxMoveFuel > 0f) (t.moveFuel / t.maxMoveFuel).coerceIn(0f, 1f) else 0f

        drawActionBtn(canvas, rectMoveL, "◀", canAct && fuelPct > 0.01f, Color.rgb(62, 78, 118), 26f * u)
        drawActionBtn(canvas, rectMoveR, "▶", canAct && fuelPct > 0.01f, Color.rgb(62, 78, 118), 26f * u)

        // Przycisk wyboru amunicji
        val selWid = t?.selectedWeapon ?: WeaponId.STANDARD
        val selDef = Weapons.get(selWid)
        val selCount = t?.ammo?.get(selWid) ?: -1
        paint.color = if (weaponBtnPressed) Color.argb(245, 58, 48, 92) else Color.argb(232, 24, 28, 46)
        canvas.drawRoundRect(rectWeaponBtn, 14f * u, 14f * u, paint)
        stroke.color = if (weaponBtnPressed) Color.rgb(255, 232, 115) else selDef.colorPrimary
        stroke.strokeWidth = 2.4f * u
        canvas.drawRoundRect(rectWeaponBtn, 14f * u, 14f * u, stroke)

        val iconCX = rectWeaponBtn.left + 29f * u
        Weapons.drawIcon(canvas, selWid, iconCX, rectWeaponBtn.centerY(), 18f * u, paint)

        val tx = rectWeaponBtn.left + 56f * u
        textLeft.textSize = 10.5f * u
        textLeft.color = Color.rgb(185, 200, 228)
        canvas.drawText("AMUNICJA  ▲", tx, rectWeaponBtn.top + 16f * u, textLeft)

        textLeft.textSize = 14.5f * u
        textLeft.color = Color.WHITE
        canvas.drawText(selDef.name, tx, rectWeaponBtn.top + 35f * u, textLeft)

        textLeft.textSize = 11.8f * u
        textLeft.color = selDef.colorPrimary
        val cntStr = if (selCount == -1) "∞ bez limitu" else "Pozostało: x$selCount"
        canvas.drawText(cntStr, tx, rectWeaponBtn.top + 50f * u, textLeft)

        // Przycisk OGIEŃ!
        val pulse = if (canAct) 0.5f + 0.5f * sin(engine.globalTime * 6f) else 0f
        paint.shader = LinearGradient(
            rectFireBtn.left, rectFireBtn.top, rectFireBtn.left, rectFireBtn.bottom,
            if (canAct) Color.rgb(255, (140 + pulse * 42).toInt(), 32) else Color.rgb(74, 74, 84),
            if (canAct) Color.rgb(212, 46, 26) else Color.rgb(48, 48, 56),
            Shader.TileMode.CLAMP
        )
        canvas.drawRoundRect(rectFireBtn, 15f * u, 15f * u, paint)
        paint.shader = null
        stroke.color = if (canAct) Color.rgb(255, 240, 150) else Color.GRAY
        stroke.strokeWidth = if (canAct) 2.6f * u else 1.5f * u
        canvas.drawRoundRect(rectFireBtn, 15f * u, 15f * u, stroke)
        text.textSize = 20f * u
        text.color = Color.WHITE
        canvas.drawText(if (t?.isBot == true) "BOT..." else "OGIEŃ!", rectFireBtn.centerX(), rectFireBtn.centerY() + 7f * u, text)
    }

    private fun drawActionBtn(canvas: Canvas, r: RectF, label: String, enabled: Boolean, bg: Int, fontSize: Float) {
        paint.color = if (enabled) bg else Color.argb(120, 42, 46, 58)
        canvas.drawRoundRect(r, 12f * u, 12f * u, paint)
        stroke.color = if (enabled) Color.rgb(185, 205, 240) else Color.argb(75, 120, 120, 130)
        stroke.strokeWidth = 1.8f * u
        canvas.drawRoundRect(r, 12f * u, 12f * u, stroke)
        text.textSize = fontSize
        text.color = if (enabled) Color.WHITE else Color.GRAY
        canvas.drawText(label, r.centerX(), r.centerY() + fontSize * 0.34f, text)
    }

    private fun drawBanner(canvas: Canvas) {
        if (engine.bannerTimer <= 0f || engine.bannerText.isEmpty()) return
        val a = (minOf(1f, engine.bannerTimer * 1.4f) * 238).toInt()
        val bw = minOf(viewW * 0.56f, 360f * u)
        val bh = 34f * u
        val top = playAreaRect.top + 8f * u
        tmpRect.set(viewW * 0.5f - bw * 0.5f, top, viewW * 0.5f + bw * 0.5f, top + bh)
        paint.color = Color.argb((a * 0.88f).toInt(), 20, 14, 42)
        canvas.drawRoundRect(tmpRect, bh * 0.5f, bh * 0.5f, paint)
        stroke.color = Color.argb(a, 255, 215, 92)
        stroke.strokeWidth = 1.8f * u
        canvas.drawRoundRect(tmpRect, bh * 0.5f, bh * 0.5f, stroke)
        text.textSize = 14.5f * u
        text.color = Color.argb(a, 255, 238, 145)
        canvas.drawText(engine.bannerText, viewW * 0.5f, top + bh * 0.66f, text)
    }

    private fun drawWeaponDrawer(canvas: Canvas) {
        val t = engine.activeTank() ?: return
        paint.color = Color.argb(185, 4, 4, 14)
        canvas.drawRect(0f, 0f, viewW, viewH, paint)

        val dw = minOf(viewW * 0.92f, 700f * u)
        val dh = minOf(viewH * 0.88f, 340f * u)
        val dl = (viewW - dw) * 0.5f
        val dt = (viewH - dh) * 0.5f
        drawerRect.set(dl, dt, dl + dw, dt + dh)

        paint.color = Color.argb(248, 22, 20, 40)
        canvas.drawRoundRect(drawerRect, 16f * u, 16f * u, paint)
        stroke.color = Color.rgb(175, 118, 255)
        stroke.strokeWidth = 2.2f * u
        canvas.drawRoundRect(drawerRect, 16f * u, 16f * u, stroke)

        val hdrH = 44f * u
        textLeft.textSize = 15.5f * u
        textLeft.color = Color.rgb(255, 226, 105)
        val ownedCount = t.ammo.count { t.hasAmmo(it.key) }
        canvas.drawText("ARSENAŁ: $ownedCount / 30 broni (kliknij, aby wybrać)", dl + 16f * u, dt + 28f * u, textLeft)

        drawerCloseRect.set(dl + dw - 92f * u, dt + 7f * u, dl + dw - 10f * u, dt + hdrH - 6f * u)
        drawActionBtn(canvas, drawerCloseRect, "ZAMKNIJ", true, Color.rgb(172, 48, 56), 12.5f * u)

        weaponCardRects.clear()
        val listTop = dt + hdrH + 4f * u
        val listBottom = dt + dh - 10f * u
        val cols = 2
        val gap = 8f * u
        val padSide = 14f * u
        val cw = (dw - padSide * 2f - gap * (cols - 1)) / cols
        val ch = 58f * u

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
        canvas.clipRect(dl + 6f * u, listTop, dl + dw - 6f * u, listBottom)

        for (i in sorted.indices) {
            val def = sorted[i]
            val r = i / cols
            val c = i % cols
            val cx = dl + padSide + c * (cw + gap)
            val cy = listTop + r * (ch + gap) - drawerScrollY
            val card = RectF(cx, cy, cx + cw, cy + ch)
            if (card.bottom < listTop || card.top > listBottom) continue

            val qty = t.ammo[def.id] ?: 0
            val avail = qty == -1 || qty > 0
            val selected = def.id == t.selectedWeapon
            val pressed = def.id == pressedWeaponId

            paint.color = when {
                pressed -> Color.argb(250, 96, 68, 168)
                selected -> Color.argb(245, 72, 50, 128)
                avail -> Color.argb(235, 36, 40, 66)
                else -> Color.argb(140, 20, 22, 30)
            }
            canvas.drawRoundRect(card, 11f * u, 11f * u, paint)
            if (selected || avail) {
                stroke.color = if (selected || pressed) Color.rgb(255, 228, 95) else def.colorPrimary
                stroke.strokeWidth = if (selected || pressed) 2.2f * u else 1.2f * u
                canvas.drawRoundRect(card, 11f * u, 11f * u, stroke)
            }

            Weapons.drawIcon(canvas, def.id, cx + 27f * u, cy + ch * 0.5f, 17f * u, paint)
            if (!avail) {
                paint.color = Color.argb(150, 16, 18, 28)
                canvas.drawCircle(cx + 27f * u, cy + ch * 0.5f, 19f * u, paint)
            }

            textLeft.textSize = 14f * u
            textLeft.color = if (avail) Color.WHITE else Color.rgb(122, 128, 142)
            canvas.drawText(def.name, cx + 52f * u, cy + 23f * u, textLeft)

            textLeft.textSize = 10.6f * u
            textLeft.color = if (avail) Color.rgb(188, 202, 230) else Color.rgb(95, 100, 114)
            canvas.drawText(def.shortDesc.take(40), cx + 52f * u, cy + 42f * u, textLeft)

            val badge = when {
                qty == -1 -> "∞"
                qty > 0 -> "x$qty"
                else -> "BRAK"
            }
            textRight.textSize = if (avail) 13.5f * u else 10.5f * u
            textRight.color = when {
                qty == -1 -> Color.rgb(115, 232, 255)
                qty > 0 -> Color.rgb(255, 218, 88)
                else -> Color.rgb(120, 120, 132)
            }
            canvas.drawText(badge, card.right - 10f * u, cy + 24f * u, textRight)

            // Przycinamy klikalny obszar do widocznego okna listy
            val hitTop = maxOf(card.top, listTop)
            val hitBot = minOf(card.bottom, listBottom)
            if (hitBot > hitTop) {
                weaponCardRects.add(def.id to RectF(card.left, hitTop, card.right, hitBot))
            }
        }
        canvas.restore()
    }

    private fun drawVictory(canvas: Canvas) {
        paint.color = Color.argb(175, 6, 6, 18)
        canvas.drawRect(0f, 0f, viewW, viewH, paint)

        val cw = minOf(viewW * 0.86f, 640f * u)
        val ch = minOf(viewH * 0.84f, 320f * u)
        val cl = (viewW - cw) * 0.5f
        val ct = (viewH - ch) * 0.5f
        tmpRect.set(cl, ct, cl + cw, ct + ch)
        paint.color = Color.argb(244, 24, 18, 44)
        canvas.drawRoundRect(tmpRect, 18f * u, 18f * u, paint)
        stroke.color = Color.rgb(255, 218, 82)
        stroke.strokeWidth = 2.4f * u
        canvas.drawRoundRect(tmpRect, 18f * u, 18f * u, stroke)

        val winText = if (engine.winner != null) "ZWYCIĘSTWO: ${engine.winner!!.name}!" else "REMIS — WSZYSCY ZNISZCZENI!"
        text.textSize = 23f * u
        text.color = engine.winner?.colorTrim ?: Color.rgb(255, 220, 92)
        canvas.drawText(winText, viewW * 0.5f, ct + 38f * u, text)

        val ordered = engine.tanks.sortedByDescending { (if (it.alive) 10000 else 0) + it.score }
        var ry = ct + 68f * u
        val rh = 30f * u
        textLeft.textSize = 12.5f * u
        textLeft.color = Color.rgb(190, 198, 225)
        canvas.drawText("Czołg", cl + 22f * u, ry, textLeft)
        canvas.drawText("Obrażenia", cl + cw * 0.42f, ry, textLeft)
        canvas.drawText("Frag / Paczki", cl + cw * 0.62f, ry, textLeft)
        canvas.drawText("Wynik", cl + cw * 0.85f, ry, textLeft)

        for (tk in ordered) {
            ry += rh
            tmpRect.set(cl + 16f * u, ry - 18f * u, cl + cw - 16f * u, ry + 7f * u)
            paint.color = if (tk.alive) Color.argb(120, 72, 58, 128) else Color.argb(80, 32, 32, 42)
            canvas.drawRoundRect(tmpRect, 7f * u, 7f * u, paint)
            textLeft.color = tk.colorTrim
            canvas.drawText(tk.name + if (tk.alive) " ★" else "", cl + 22f * u, ry, textLeft)
            textLeft.color = Color.WHITE
            canvas.drawText("${tk.damageDealt}", cl + cw * 0.42f, ry, textLeft)
            canvas.drawText("${tk.kills} / ${tk.cratesCollected}", cl + cw * 0.62f, ry, textLeft)
            textLeft.color = Color.rgb(255, 224, 98)
            canvas.drawText("${tk.score}", cl + cw * 0.85f, ry, textLeft)
        }

        val bw = cw * 0.36f
        val bh = 44f * u
        val btnY = ct + ch - bh - 14f * u
        rectRematch.set(viewW * 0.5f - bw - 10f * u, btnY, viewW * 0.5f - 10f * u, btnY + bh)
        rectBackMenu.set(viewW * 0.5f + 10f * u, btnY, viewW * 0.5f + bw + 10f * u, btnY + bh)
        drawActionBtn(canvas, rectRematch, "REWANŻ", true, Color.rgb(232, 118, 32), 16f * u)
        drawActionBtn(canvas, rectBackMenu, "MENU", true, Color.rgb(68, 72, 112), 16f * u)
    }

    private fun hitWithPad(r: RectF, x: Float, y: Float, pad: Float): Boolean =
        x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad

    fun onTouch(ev: MotionEvent, cam: GameRenderer.CameraTransform): Boolean {
        val action = ev.actionMasked
        val idx = ev.actionIndex
        val x = ev.x
        val y = ev.y

        if (engine.screen == AppScreen.MENU) {
            if (action == MotionEvent.ACTION_DOWN) {
                if (rectStartBattle.contains(x, y)) {
                    engine.sound.playClick()
                    engine.startNewMatch()
                    return true
                }
                for ((id, r) in menuButtons) {
                    if (hitWithPad(r, x, y, 5f * u)) {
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

        // Szuflada broni pochłania wszystkie dotknięcia i poprawnie odróżnia klik od przewijania
        if (engine.weaponDrawerOpen) {
            val touchSlop = 16f * u
            when (action) {
                MotionEvent.ACTION_DOWN -> {
                    draggingDrawer = true
                    drawerStartY = y
                    lastDrawerTouchY = y
                    drawerTouchMoved = false
                    pressedWeaponId = weaponCardRects.firstOrNull { it.second.contains(x, y) }?.first
                }
                MotionEvent.ACTION_MOVE -> {
                    if (draggingDrawer) {
                        if (abs(y - drawerStartY) > touchSlop) {
                            drawerTouchMoved = true
                            pressedWeaponId = null
                        }
                        if (drawerTouchMoved) {
                            val dy = lastDrawerTouchY - y
                            drawerScrollY = (drawerScrollY + dy).coerceIn(0f, maxDrawerScroll)
                        }
                        lastDrawerTouchY = y
                    }
                }
                MotionEvent.ACTION_UP -> {
                    if (draggingDrawer && !drawerTouchMoved) {
                        if (hitWithPad(drawerCloseRect, x, y, 8f * u) || !drawerRect.contains(x, y)) {
                            engine.weaponDrawerOpen = false
                            engine.sound.playClick()
                        } else {
                            val hit = weaponCardRects.firstOrNull { it.second.contains(x, y) }
                            val t = engine.activeTank()
                            if (hit != null && t != null) {
                                if (t.hasAmmo(hit.first)) {
                                    t.selectedWeapon = hit.first
                                    engine.weaponDrawerOpen = false
                                    engine.sound.playClick()
                                } else {
                                    engine.showBanner("Brak amunicji — zbieraj zrzuty!")
                                }
                            }
                        }
                    }
                    draggingDrawer = false
                    pressedWeaponId = null
                }
                MotionEvent.ACTION_CANCEL -> {
                    draggingDrawer = false
                    pressedWeaponId = null
                }
            }
            return true
        }

        // Dwa palce na polu bitwy = przesuwanie mapy
        if (action == MotionEvent.ACTION_POINTER_DOWN && ev.pointerCount >= 2 &&
            !draggingAngle && !draggingPower && holdingMoveDir == 0f
        ) {
            touchAiming = false
            aimEngaged = false
            panningMap = true
            lastPanX = (ev.getX(0) + ev.getX(1)) * 0.5f
            lastPanY = (ev.getY(0) + ev.getY(1)) * 0.5f
            return true
        }

        if (panningMap && ev.pointerCount >= 2 && action == MotionEvent.ACTION_MOVE) {
            val mx = (ev.getX(0) + ev.getX(1)) * 0.5f
            val my = (ev.getY(0) + ev.getY(1)) * 0.5f
            panCameraBy(lastPanX - mx, lastPanY - my, cam.scale)
            lastPanX = mx
            lastPanY = my
            return true
        }

        val t = engine.activeTank()
        val canAct = engine.phase == TurnPhase.AIMING && t != null && !t.isBot
        val pad = 5f * u

        when (action) {
            MotionEvent.ACTION_DOWN -> {
                activeControlPointer = ev.getPointerId(idx)
                weaponBtnPressed = false

                // 1. Górne przyciski narzędzi
                when {
                    hitWithPad(rectBtnAimPan, x, y, pad) -> {
                        panMode = !panMode
                        engine.sound.playClick()
                        return true
                    }
                    hitWithPad(rectBtnZoom, x, y, pad) -> {
                        engine.overviewZoom = !engine.overviewZoom
                        engine.userPanning = false
                        engine.sound.playClick()
                        return true
                    }
                    hitWithPad(rectBtnSpeed, x, y, pad) -> {
                        engine.botSpeedMultiplier = if (engine.botSpeedMultiplier > 1f) 1f else 2f
                        engine.sound.playClick()
                        return true
                    }
                    hitWithPad(rectBtnMute, x, y, pad) -> {
                        engine.sound.muted = !engine.sound.muted
                        return true
                    }
                    hitWithPad(rectBtnMenu, x, y, pad) -> {
                        engine.sound.playClick()
                        engine.startDemoBackground()
                        return true
                    }
                }

                // 2. Panele pionowe (KĄT po lewej, SIŁA po prawej)
                if (leftRailRect.contains(x, y)) {
                    if (canAct && t != null) {
                        when {
                            hitWithPad(rectAnglePlus, x, y, pad) -> {
                                t.angleDeg = (t.angleDeg + 1f).coerceIn(0f, 180f)
                                holdingAngleDir = 1f
                                stepHoldDelay = 0.28f
                                stepRepeatTimer = 0f
                            }
                            hitWithPad(rectAngleMinus, x, y, pad) -> {
                                t.angleDeg = (t.angleDeg - 1f).coerceIn(0f, 180f)
                                holdingAngleDir = -1f
                                stepHoldDelay = 0.28f
                                stepRepeatTimer = 0f
                            }
                            else -> {
                                draggingAngle = true
                                applyAngleTrack(t, y)
                            }
                        }
                    }
                    return true
                }

                if (rightRailRect.contains(x, y)) {
                    if (canAct && t != null) {
                        when {
                            hitWithPad(rectPowerPlus, x, y, pad) -> {
                                t.power = (t.power + 1f).coerceIn(10f, 100f)
                                holdingPowerDir = 1f
                                stepHoldDelay = 0.28f
                                stepRepeatTimer = 0f
                            }
                            hitWithPad(rectPowerMinus, x, y, pad) -> {
                                t.power = (t.power - 1f).coerceIn(10f, 100f)
                                holdingPowerDir = -1f
                                stepHoldDelay = 0.28f
                                stepRepeatTimer = 0f
                            }
                            else -> {
                                draggingPower = true
                                applyPowerTrack(t, y)
                            }
                        }
                    }
                    return true
                }

                // 3. Dolny pasek akcji
                when {
                    hitWithPad(rectMoveL, x, y, pad) -> {
                        if (canAct) holdingMoveDir = -1f
                        return true
                    }
                    hitWithPad(rectMoveR, x, y, pad) -> {
                        if (canAct) holdingMoveDir = 1f
                        return true
                    }
                    hitWithPad(rectWeaponBtn, x, y, pad) -> {
                        // Otwieramy dopiero na ACTION_UP, żeby puszczenie palca nie zamknęło okna!
                        if (canAct) weaponBtnPressed = true
                        return true
                    }
                    hitWithPad(rectFireBtn, x, y, pad) -> {
                        if (canAct) engine.fireActiveWeapon()
                        return true
                    }
                }

                // 4. Pole gry: celowanie palcem albo przesuwanie mapy
                if (canAct && t != null && !panMode) {
                    val pivotSX = t.x * cam.scale + cam.offsetX
                    val pivotSY = (t.y - 16f) * cam.scale + cam.offsetY
                    touchAiming = true
                    aimStartX = x
                    aimStartY = y
                    aimFingerX = x
                    aimFingerY = y
                    aimEngaged = hypot(x - pivotSX, y - pivotSY) < 85f * u
                    if (aimEngaged) applyTouchAim(t, x, y, cam)
                } else {
                    panningMap = true
                    lastPanX = x
                    lastPanY = y
                }
            }

            MotionEvent.ACTION_MOVE -> {
                if (ev.getPointerId(idx) != activeControlPointer && !panningMap) return true
                if (canAct && t != null) {
                    if (draggingAngle) applyAngleTrack(t, y)
                    if (draggingPower) applyPowerTrack(t, y)
                    if (weaponBtnPressed && !hitWithPad(rectWeaponBtn, x, y, 14f * u)) {
                        weaponBtnPressed = false
                    }
                    if (touchAiming) {
                        aimFingerX = x
                        aimFingerY = y
                        if (!aimEngaged && hypot(x - aimStartX, y - aimStartY) > 6f * u) {
                            aimEngaged = true
                        }
                        if (aimEngaged) applyTouchAim(t, x, y, cam)
                    }
                }
                if (panningMap) {
                    panCameraBy(lastPanX - x, lastPanY - y, cam.scale)
                    lastPanX = x
                    lastPanY = y
                }
            }

            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (action == MotionEvent.ACTION_UP && weaponBtnPressed && canAct && hitWithPad(rectWeaponBtn, x, y, 14f * u)) {
                    engine.weaponDrawerOpen = true
                    drawerScrollY = 0f
                    pressedWeaponId = null
                    engine.sound.playClick()
                }
                resetControls()
            }

            MotionEvent.ACTION_POINTER_UP -> {
                if (ev.pointerCount <= 2 && panningMap) {
                    panningMap = false
                }
            }
        }
        return true
    }

    private fun panCameraBy(dxScreen: Float, dyScreen: Float, camScale: Float) {
        if (engine.overviewZoom) return
        val s = maxOf(0.25f, camScale)
        engine.userPanning = true
        engine.targetCamX = (engine.targetCamX + dxScreen / s).coerceIn(0f, engine.terrain.width.toFloat())
        engine.targetCamY = (engine.targetCamY + dyScreen / s).coerceIn(0f, engine.terrain.height.toFloat())
        engine.camX = engine.targetCamX
        engine.camY = engine.targetCamY
    }

    private fun applyTouchAim(t: Tank, fingerX: Float, fingerY: Float, cam: GameRenderer.CameraTransform) {
        val pivotSX = t.x * cam.scale + cam.offsetX
        val pivotSY = (t.y - 16f) * cam.scale + cam.offsetY
        val dx = fingerX - pivotSX
        val dy = pivotSY - fingerY

        val deg = if (dy >= 0f) {
            (atan2(dy, dx) * 180f / PI.toFloat()).coerceIn(0f, 180f)
        } else {
            if (dx >= 0f) 0f else 180f
        }
        t.angleDeg = deg

        val dist = hypot(dx, dy)
        val minD = 20f * u
        val maxD = minOf(viewW, viewH) * 0.42f
        val frac = ((dist - minD) / maxOf(1f, maxD - minD)).coerceIn(0f, 1f)
        t.power = (10f + frac * 90f).coerceIn(10f, 100f)
    }

    private fun applyAngleTrack(t: Tank, y: Float) {
        val frac = ((rectAngleTrack.bottom - y) / maxOf(1f, rectAngleTrack.height())).coerceIn(0f, 1f)
        t.angleDeg = (frac * 180f).coerceIn(0f, 180f)
    }

    private fun applyPowerTrack(t: Tank, y: Float) {
        val frac = ((rectPowerTrack.bottom - y) / maxOf(1f, rectPowerTrack.height())).coerceIn(0f, 1f)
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
