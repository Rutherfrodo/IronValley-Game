package pl.ironvolley.tanks

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

class Terrain(val width: Int, val height: Int, val theme: BiomeTheme) {
    val bitmap: Bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    private val canvas: Canvas = Canvas(bitmap)
    private val solid: ByteArray = ByteArray(width * height) // 0=air, 1=earth, 2=ice

    private val clearPaint = Paint().apply {
        isAntiAlias = true
        xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR)
        style = Paint.Style.FILL
    }
    private val scorchPaint = Paint().apply {
        isAntiAlias = true
        xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP)
        style = Paint.Style.STROKE
    }
    private val iceOverlayPaint = Paint().apply {
        isAntiAlias = true
        xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_ATOP)
        style = Paint.Style.FILL
    }
    private val fillPaint = Paint().apply {
        isAntiAlias = true
        style = Paint.Style.FILL
    }
    private val rimPaint = Paint().apply {
        isAntiAlias = true
        style = Paint.Style.STROKE
        strokeWidth = 6f
    }

    init {
        generate()
    }

    private fun generate() {
        val rng = Random(System.nanoTime())
        val baseLine = height * 0.61f
        val p1 = rng.nextFloat() * 6.28f
        val p2 = rng.nextFloat() * 6.28f
        val p3 = rng.nextFloat() * 6.28f
        val p4 = rng.nextFloat() * 6.28f
        val f1 = (1.6f + rng.nextFloat() * 1.4f) * (width / 1600f)
        val f2 = (3.4f + rng.nextFloat() * 2.2f) * (width / 1600f)
        val f3 = (7.2f + rng.nextFloat() * 3.0f) * (width / 1600f)
        val f4 = (15f + rng.nextFloat() * 6f) * (width / 1600f)

        val surfaceY = IntArray(width)
        val minY = (height * 0.30f).toInt()
        val maxY = (height * 0.84f).toInt()

        for (x in 0 until width) {
            val u = x.toFloat() / width
            val edgeLift = (1f - sin(u * PI.toFloat()).coerceAtLeast(0.05f)) * height * 0.05f
            val h = baseLine +
                sin(u * f1 * PI.toFloat() * 2f + p1) * (height * 0.13f) +
                sin(u * f2 * PI.toFloat() * 2f + p2) * (height * 0.07f) +
                sin(u * f3 * PI.toFloat() * 2f + p3) * (height * 0.032f) +
                sin(u * f4 * PI.toFloat() * 2f + p4) * (height * 0.011f) -
                edgeLift
            surfaceY[x] = h.toInt().coerceIn(minY, maxY)
        }

        val pixels = IntArray(width * height)
        val gTopR = Color.red(theme.grassTop); val gTopG = Color.green(theme.grassTop); val gTopB = Color.blue(theme.grassTop)
        val gEdR = Color.red(theme.grassEdge); val gEdG = Color.green(theme.grassEdge); val gEdB = Color.blue(theme.grassEdge)
        val dMR = Color.red(theme.dirtMain); val dMG = Color.green(theme.dirtMain); val dMB = Color.blue(theme.dirtMain)
        val dBR = Color.red(theme.dirtBand); val dBG = Color.green(theme.dirtBand); val dBB = Color.blue(theme.dirtBand)
        val bR = Color.red(theme.bedrock); val bG = Color.green(theme.bedrock); val bB = Color.blue(theme.bedrock)

        for (x in 0 until width) {
            val sy = surfaceY[x]
            val grassThickness = 11 + (sin(x * 0.14) * 2.0 + cos(x * 0.37) * 1.4).toInt()
            val bottomWave = (sin(x * 0.025) * 6.0 + cos(x * 0.008) * 9.0).toInt()
            for (y in sy until height) {
                val depth = y - sy
                val idx = y * width + x
                solid[idx] = 1

                val grain = ((x * 37 + y * 17) xor (x * 13 - y * 29)) and 15
                val grainOff = (grain - 7) * 2
                // Subtelne naturalne ziarenka / kamyczki (bez pasów!)
                val hash = (x * 73856093 xor y * 19349663) and 255
                val speckle = when {
                    hash == 0 || hash == 1 -> 14
                    hash == 2 || hash == 3 -> -14
                    hash < 18 -> 5
                    hash > 240 -> -6
                    else -> 0
                }

                val r: Int; val g: Int; val b: Int
                when {
                    depth <= 4 -> {
                        r = gTopR + grainOff; g = gTopG + grainOff; b = gTopB + grainOff
                    }
                    depth <= grassThickness -> {
                        val t = (depth - 4).toFloat() / maxOf(1, grassThickness - 4)
                        r = (gTopR * (1f - t) + gEdR * t).toInt() + grainOff / 2
                        g = (gTopG * (1f - t) + gEdG * t).toInt() + grainOff / 2
                        b = (gTopB * (1f - t) + gEdB * t).toInt() + grainOff / 2
                    }
                    depth <= grassThickness + 5 -> {
                        // Cienkie, miękkie przejście z trawy w brązową ziemię (cień darni)
                        val t = (depth - grassThickness).toFloat() / 5f
                        val soilR = dMR * 0.80f
                        val soilG = dMG * 0.80f
                        val soilB = dMB * 0.80f
                        r = (gEdR * (1f - t) + soilR * t).toInt() + grainOff / 2
                        g = (gEdG * (1f - t) + soilG * t).toInt() + grainOff / 2
                        b = (gEdB * (1f - t) + soilB * t).toInt() + grainOff / 2
                    }
                    y > height - 42 + bottomWave -> {
                        val glow = if (theme.hasEmbers && ((x / 12 + y / 10) % 5 == 0)) 36 else 0
                        r = bR + grainOff + glow; g = bG + grainOff; b = bB + grainOff
                    }
                    else -> {
                        // Jednolita, naturalna ziemia z łagodnym ściemnianiem w głąb (zero pasów)
                        val depthFrac = ((depth - grassThickness).toFloat() / (height * 0.62f)).coerceIn(0f, 1f)
                        val mottle = ((sin(x * 0.031 + y * 0.019) + cos(x * 0.017 - y * 0.027)) * 0.5 + 0.5).toFloat()
                        val mix = (depthFrac * 0.72f + mottle * 0.28f).coerceIn(0f, 1f)
                        val baseR = dMR * (1f - mix) + dBR * mix
                        val baseG = dMG * (1f - mix) + dBG * mix
                        val baseB = dMB * (1f - mix) + dBB * mix
                        val shade = 1f - depthFrac * 0.22f
                        r = (baseR * shade).toInt() + grainOff + speckle
                        g = (baseG * shade).toInt() + grainOff + speckle
                        b = (baseB * shade).toInt() + grainOff + speckle
                    }
                }
                pixels[idx] = Color.argb(
                    255,
                    r.coerceIn(0, 255),
                    g.coerceIn(0, 255),
                    b.coerceIn(0, 255)
                )
            }
        }
        bitmap.setPixels(pixels, 0, width, 0, 0, width, height)
    }

    fun isSolid(x: Int, y: Int): Boolean {
        if (x < 0 || x >= width || y >= height) return false
        if (y < 0) return false
        return solid[y * width + x].toInt() != 0
    }

    fun isSolidF(x: Float, y: Float): Boolean = isSolid(x.toInt(), y.toInt())

    fun isIce(x: Int, y: Int): Boolean {
        if (x < 0 || x >= width || y < 0 || y >= height) return false
        return solid[y * width + x].toInt() == 2
    }

    fun findSurfaceY(x: Float, startY: Float = 0f): Int {
        val ix = x.toInt().coerceIn(0, width - 1)
        val sy = startY.toInt().coerceIn(0, height - 1)
        for (y in sy until height) {
            if (solid[y * width + ix].toInt() != 0) return y
        }
        return height
    }

    fun getSlopeAngle(x: Float, y: Float): Float {
        val sample = 10
        val ly = findSurfaceY(x - sample, maxOf(0f, y - 34f))
        val ry = findSurfaceY(x + sample, maxOf(0f, y - 34f))
        return atan2((ry - ly).toFloat(), (sample * 2).toFloat()).coerceIn(-0.62f, 0.62f)
    }

    fun getNormal(x: Float, y: Float): Pair<Float, Float> {
        var nx = 0f
        var ny = 0f
        val r = 5
        val ix = x.toInt()
        val iy = y.toInt()
        for (dy in -r..r) {
            for (dx in -r..r) {
                if (dx == 0 && dy == 0) continue
                if (isSolid(ix + dx, iy + dy)) {
                    nx -= dx.toFloat()
                    ny -= dy.toFloat()
                }
            }
        }
        val len = sqrt(nx * nx + ny * ny)
        return if (len > 0.001f) Pair(nx / len, ny / len) else Pair(0f, -1f)
    }

    fun carveCircle(cx: Float, cy: Float, radius: Float, scorchColor: Int = Color.argb(135, 16, 8, 6)) {
        if (radius <= 1f) return
        val r2 = radius * radius
        val minX = maxOf(0, (cx - radius).toInt() - 1)
        val maxX = minOf(width - 1, (cx + radius).toInt() + 1)
        val minY = maxOf(0, (cy - radius).toInt() - 1)
        val maxY = minOf(height - 1, (cy + radius).toInt() + 1)

        for (y in minY..maxY) {
            val dy = y - cy
            val row = y * width
            for (x in minX..maxX) {
                val dx = x - cx
                if (dx * dx + dy * dy <= r2) {
                    solid[row + x] = 0
                }
            }
        }

        scorchPaint.color = scorchColor
        scorchPaint.strokeWidth = maxOf(6f, radius * 0.24f)
        canvas.drawCircle(cx, cy, radius + scorchPaint.strokeWidth * 0.35f, scorchPaint)
        canvas.drawCircle(cx, cy, radius, clearPaint)
    }

    fun carveVerticalBeam(cx: Float, halfWidth: Float) {
        val minX = maxOf(0, (cx - halfWidth).toInt())
        val maxX = minOf(width - 1, (cx + halfWidth).toInt())
        for (y in 0 until height) {
            val row = y * width
            for (x in minX..maxX) {
                solid[row + x] = 0
            }
        }
        scorchPaint.color = Color.argb(165, 95, 18, 52)
        scorchPaint.strokeWidth = 10f
        canvas.drawLine(cx - halfWidth - 4f, 0f, cx - halfWidth - 4f, height.toFloat(), scorchPaint)
        canvas.drawLine(cx + halfWidth + 4f, 0f, cx + halfWidth + 4f, height.toFloat(), scorchPaint)
        canvas.drawRect(cx - halfWidth, 0f, cx + halfWidth, height.toFloat(), clearPaint)
    }

    fun addDirtCircle(cx: Float, cy: Float, radius: Float) {
        val r2 = radius * radius
        val minX = maxOf(0, (cx - radius).toInt() - 1)
        val maxX = minOf(width - 1, (cx + radius).toInt() + 1)
        val minY = maxOf(0, (cy - radius).toInt() - 1)
        val maxY = minOf(height - 1, (cy + radius).toInt() + 1)
        for (y in minY..maxY) {
            val dy = y - cy
            val row = y * width
            for (x in minX..maxX) {
                val dx = x - cx
                if (dx * dx + dy * dy <= r2 && y > 60) {
                    solid[row + x] = 1
                }
            }
        }
        fillPaint.color = theme.dirtMain
        canvas.drawCircle(cx, cy, radius, fillPaint)
        fillPaint.color = Color.argb(55, Color.red(theme.dirtBand), Color.green(theme.dirtBand), Color.blue(theme.dirtBand))
        canvas.drawCircle(cx, cy + radius * 0.2f, radius * 0.8f, fillPaint)
        rimPaint.color = theme.grassTop
        canvas.drawArc(
            cx - radius, cy - radius, cx + radius, cy + radius,
            195f, 150f, false,
            rimPaint
        )
    }

    fun freezeCircle(cx: Float, cy: Float, radius: Float) {
        val r2 = radius * radius
        val minX = maxOf(0, (cx - radius).toInt())
        val maxX = minOf(width - 1, (cx + radius).toInt())
        val minY = maxOf(0, (cy - radius).toInt())
        val maxY = minOf(height - 1, (cy + radius).toInt())
        for (y in minY..maxY) {
            val dy = y - cy
            val row = y * width
            for (x in minX..maxX) {
                val dx = x - cx
                if (dx * dx + dy * dy <= r2 && solid[row + x].toInt() != 0) {
                    solid[row + x] = 2
                }
            }
        }
        iceOverlayPaint.color = Color.argb(145, 130, 232, 255)
        canvas.drawCircle(cx, cy, radius, iceOverlayPaint)
    }

    fun recycle() {
        if (!bitmap.isRecycled) {
            bitmap.recycle()
        }
    }
}
