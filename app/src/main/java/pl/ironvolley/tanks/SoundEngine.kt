package pl.ironvolley.tanks

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.SoundPool
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin
import kotlin.random.Random

/**
 * Własny dźwięk wystrzału wrzuć do:
 *   app/src/main/res/raw/tank_fire.wav   (lub .ogg / .mp3 — tylko jeden plik o nazwie "tank_fire")
 * Dopóki pliku nie ma w repozytorium, gra automatycznie odtwarza dźwięk proceduralny (shootPcm).
 */
class SoundEngine(context: Context) {
    var muted: Boolean = false
    private val sampleRate = 22050
    private val executor = Executors.newCachedThreadPool()

    private val soundPool: SoundPool = SoundPool.Builder()
        .setMaxStreams(4)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        )
        .build()

    private var shootSoundId: Int = 0
    @Volatile private var shootLoaded: Boolean = false

    private val shootPcm = synthShoot()
    private val boomSmallPcm = synthExplosion(0.32f, 110f, 0.7f)
    private val boomBigPcm = synthExplosion(0.68f, 65f, 1.0f)
    private val laserPcm = synthSweep(1100f, 180f, 0.34f, 0.6f)
    private val bouncePcm = synthSweep(280f, 520f, 0.09f, 0.4f)
    private val pickupPcm = synthArpeggio(floatArrayOf(523f, 659f, 784f, 1046f), 0.06f)
    private val clickPcm = synthSweep(640f, 440f, 0.045f, 0.22f)
    private val victoryPcm = synthArpeggio(floatArrayOf(392f, 523f, 659f, 784f, 1046f), 0.11f)
    private val teleportPcm = synthSweep(220f, 1400f, 0.32f, 0.5f)
    private val thunderPcm = synthExplosion(0.45f, 220f, 0.85f)

    init {
        try {
            soundPool.setOnLoadCompleteListener { _, sampleId, status ->
                if (status == 0 && sampleId == shootSoundId) {
                    shootLoaded = true
                }
            }
            // Bezpieczne odwołanie do app/src/main/res/raw/tank_fire.(wav|ogg|mp3)
            val resId = context.resources.getIdentifier("tank_fire", "raw", context.packageName)
            if (resId != 0) {
                shootSoundId = soundPool.load(context, resId, 1)
            }
        } catch (_: Throwable) {
        }
    }

    fun playShoot() {
        if (muted) return
        if (shootLoaded && shootSoundId != 0) {
            try {
                val streamId = soundPool.play(shootSoundId, 1f, 1f, 1, 0, 1f)
                if (streamId != 0) return
            } catch (_: Throwable) {
            }
        }
        play(shootPcm)
    }

    fun playBoomSmall() = play(boomSmallPcm)
    fun playBoomBig() = play(boomBigPcm)
    fun playLaser() = play(laserPcm)
    fun playBounce() = play(bouncePcm)
    fun playPickup() = play(pickupPcm)
    fun playClick() = play(clickPcm)
    fun playVictory() = play(victoryPcm)
    fun playTeleport() = play(teleportPcm)
    fun playThunder() = play(thunderPcm)

    private fun play(pcm: ShortArray) {
        if (muted) return
        try {
            executor.execute {
                var track: AudioTrack? = null
                try {
                    val minBuf = AudioTrack.getMinBufferSize(
                        sampleRate,
                        AudioFormat.CHANNEL_OUT_MONO,
                        AudioFormat.ENCODING_PCM_16BIT
                    )
                    val bufSize = maxOf(pcm.size * 2, minBuf)
                    track = AudioTrack.Builder()
                        .setAudioAttributes(
                            AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_GAME)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build()
                        )
                        .setAudioFormat(
                            AudioFormat.Builder()
                                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                                .setSampleRate(sampleRate)
                                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                                .build()
                        )
                        .setTransferMode(AudioTrack.MODE_STATIC)
                        .setBufferSizeInBytes(bufSize)
                        .build()
                    track.write(pcm, 0, pcm.size)
                    track.play()
                    Thread.sleep((pcm.size * 1000L / sampleRate) + 40L)
                } catch (_: Throwable) {
                } finally {
                    try {
                        track?.stop()
                        track?.release()
                    } catch (_: Throwable) {
                    }
                }
            }
        } catch (_: Throwable) {
        }
    }

    fun release() {
        try {
            soundPool.release()
        } catch (_: Throwable) {
        }
        try {
            executor.shutdownNow()
        } catch (_: Throwable) {
        }
    }

    private fun synthShoot(): ShortArray {
        val len = (sampleRate * 0.22f).toInt()
        val out = ShortArray(len)
        var phase = 0.0
        for (i in 0 until len) {
            val t = i.toFloat() / len
            val freq = 260f * exp(-t * 4.5f) + 55f
            phase += 2.0 * PI * freq / sampleRate
            val noise = (Random.nextFloat() * 2f - 1f) * exp(-t * 9f)
            val env = exp(-t * 6.5f)
            val sample = (sin(phase) * 0.72 + noise * 0.55) * env * 0.8
            out[i] = (sample.coerceIn(-1.0, 1.0) * 32000).toInt().toShort()
        }
        return out
    }

    private fun synthExplosion(duration: Float, baseFreq: Float, volume: Float): ShortArray {
        val len = (sampleRate * duration).toInt()
        val out = ShortArray(len)
        var phase = 0.0
        var lp = 0f
        for (i in 0 until len) {
            val t = i.toFloat() / len
            val freq = baseFreq * (1f - t * 0.65f)
            phase += 2.0 * PI * freq / sampleRate
            val rawNoise = Random.nextFloat() * 2f - 1f
            lp += (rawNoise - lp) * (0.28f * (1f - t * 0.7f))
            val env = exp(-t * 3.8f)
            val sample = (lp * 0.95 + sin(phase) * 0.45) * env * volume
            out[i] = (sample.coerceIn(-1.0, 1.0) * 32000).toInt().toShort()
        }
        return out
    }

    private fun synthSweep(startFreq: Float, endFreq: Float, duration: Float, volume: Float): ShortArray {
        val len = (sampleRate * duration).toInt()
        val out = ShortArray(len)
        var phase = 0.0
        for (i in 0 until len) {
            val t = i.toFloat() / len
            val f = startFreq + (endFreq - startFreq) * t
            phase += 2.0 * PI * f / sampleRate
            val env = (1f - t) * exp(-t * 1.4f)
            val sample = sin(phase) * env * volume
            out[i] = (sample.coerceIn(-1.0, 1.0) * 32000).toInt().toShort()
        }
        return out
    }

    private fun synthArpeggio(freqs: FloatArray, noteDur: Float): ShortArray {
        val noteLen = (sampleRate * noteDur).toInt()
        val out = ShortArray(freqs.size * noteLen)
        for (n in freqs.indices) {
            val f = freqs[n]
            var phase = 0.0
            for (i in 0 until noteLen) {
                val t = i.toFloat() / noteLen
                phase += 2.0 * PI * f / sampleRate
                val env = (1f - t * 0.65f) * 0.45f
                val s = sin(phase) * env
                out[n * noteLen + i] = (s.coerceIn(-1.0, 1.0) * 32000).toInt().toShort()
            }
        }
        return out
    }
}
