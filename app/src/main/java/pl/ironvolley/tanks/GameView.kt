package pl.ironvolley.tanks

import android.content.Context
import android.graphics.Canvas
import android.view.MotionEvent
import android.view.View

class GameView(context: Context) : View(context) {

    private val sound = SoundEngine(context.applicationContext)
    val engine = GameEngine(sound)
    private val renderer = GameRenderer()
    private val hud = HudAndMenu(engine)

    private var lastFrameNanos = 0L
    private var paused = false
    private var lastCam = GameRenderer.CameraTransform(1f, 0f, 0f, 0f, 0f, 1920f, 1080f)

    init {
        isFocusable = true
        isFocusableInTouchMode = true
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w > 0 && h > 0) {
            hud.onResize(w.toFloat(), h.toFloat())
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val now = System.nanoTime()
        val dt = if (lastFrameNanos == 0L) 0.016f else ((now - lastFrameNanos) / 1_000_000_000f).coerceIn(0.001f, 0.05f)
        lastFrameNanos = now

        if (!paused) {
            hud.update(dt)
            if (hud.holdingMoveDir != 0f) {
                engine.moveActiveTank(hud.holdingMoveDir, dt)
            }
            engine.update(dt)
        }

        val w = width.toFloat()
        val h = height.toFloat()
        if (w > 0f && h > 0f) {
            val safeRect = if (engine.screen == AppScreen.PLAYING) hud.playAreaRect else null
            val cam = renderer.renderWorld(canvas, engine, w, h, safeRect)
            lastCam = cam
            hud.draw(canvas, cam)
        }

        if (!paused) {
            postInvalidateOnAnimation()
        }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        return hud.onTouch(event, lastCam)
    }

    fun onHostPause() {
        paused = true
        hud.resetControls()
    }

    fun onHostResume() {
        paused = false
        lastFrameNanos = 0L
        postInvalidateOnAnimation()
    }

    fun onHostDestroy() {
        engine.release()
        sound.release()
    }
}
