package pl.ironvolley.tanks

import android.graphics.Color
import android.graphics.PointF

enum class AppScreen { MENU, PLAYING, VICTORY }

enum class TurnPhase {
    AIMING,
    BOT_THINKING,
    RESOLVING,
    TURN_TRANSITION
}

enum class Difficulty(val label: String, val angleSigma: Float, val powerSigma: Float, val useSmartWeapon: Boolean) {
    EASY("Łatwy", 8.5f, 11.5f, false),
    NORMAL("Normalny", 3.6f, 5.2f, true),
    SNIPER("Snajper", 1.1f, 1.8f, true)
}

enum class MapSize(val label: String, val worldW: Int, val worldH: Int) {
    SMALL("Mała", 1400, 720),
    MEDIUM("Średnia", 2000, 800),
    LARGE("Duża", 2800, 900),
    HUGE("Gigantyczna", 3600, 1000)
}

enum class WindMode(val label: String, val maxWind: Float) {
    NONE("Brak", 0f),
    NORMAL("Zmienny", 55f),
    STRONG("Wichura", 110f)
}

enum class ArsenalMode(val label: String) {
    CLASSIC("2 start + zrzuty"),
    SANDBOX("Wszystkie 30")
}

enum class BiomeTheme(
    val label: String,
    val skyTop: Int,
    val skyMid: Int,
    val skyBottom: Int,
    val hillFar: Int,
    val hillNear: Int,
    val grassTop: Int,
    val grassEdge: Int,
    val dirtMain: Int,
    val dirtBand: Int,
    val bedrock: Int,
    val accentGlow: Int,
    val hasAurora: Boolean = false,
    val hasStars: Boolean = true,
    val hasEmbers: Boolean = false,
    val hasSnow: Boolean = false
) {
 NIGHT_VALLEY(
        label = "Nocna Dolina",
        skyTop = Color.rgb(6, 5, 18),
        skyMid = Color.rgb(29, 10, 56),
        skyBottom = Color.rgb(92, 24, 128),
        hillFar = Color.rgb(34, 17, 64),
        hillNear = Color.rgb(20, 22, 46),
        grassTop = Color.rgb(92, 224, 96),
        grassEdge = Color.rgb(42, 162, 58),
        dirtMain = Color.rgb(112, 72, 42),
        dirtBand = Color.rgb(86, 54, 32),
        bedrock = Color.rgb(52, 34, 24),
        accentGlow = Color.rgb(190, 90, 255),
        hasStars = true
    ),
    DESERT_CANYON(
        label = "Kanion",
        skyTop = Color.rgb(26, 20, 58),
        skyMid = Color.rgb(176, 74, 52),
        skyBottom = Color.rgb(248, 186, 98),
        hillFar = Color.rgb(154, 72, 54),
        hillNear = Color.rgb(118, 52, 38),
        grassTop = Color.rgb(245, 206, 122),
        grassEdge = Color.rgb(214, 146, 74),
        dirtMain = Color.rgb(168, 92, 48),
        dirtBand = Color.rgb(122, 58, 34),
        bedrock = Color.rgb(72, 36, 30),
        accentGlow = Color.rgb(255, 190, 80),
        hasStars = false
    ),
    ARCTIC_FRONT(
        label = "Arktyka",
        skyTop = Color.rgb(4, 18, 32),
        skyMid = Color.rgb(10, 48, 72),
        skyBottom = Color.rgb(32, 108, 134),
        hillFar = Color.rgb(28, 66, 92),
        hillNear = Color.rgb(22, 48, 72),
        grassTop = Color.rgb(235, 248, 255),
        grassEdge = Color.rgb(166, 218, 245),
        dirtMain = Color.rgb(88, 142, 180),
        dirtBand = Color.rgb(52, 92, 132),
        bedrock = Color.rgb(28, 48, 78),
        accentGlow = Color.rgb(80, 255, 210),
        hasAurora = true,
        hasStars = true,
        hasSnow = true
    ),
    VOLCANO(
        label = "Kaldera",
        skyTop = Color.rgb(14, 6, 10),
        skyMid = Color.rgb(68, 16, 18),
        skyBottom = Color.rgb(184, 52, 22),
        hillFar = Color.rgb(54, 18, 18),
        hillNear = Color.rgb(34, 14, 16),
        grassTop = Color.rgb(138, 118, 112),
        grassEdge = Color.rgb(255, 110, 32),
        dirtMain = Color.rgb(66, 48, 46),
        dirtBand = Color.rgb(42, 28, 30),
        bedrock = Color.rgb(168, 42, 16),
        accentGlow = Color.rgb(255, 120, 40),
        hasStars = false,
        hasEmbers = true
    )
}

enum class CrateType(val label: String, val colorMain: Int, val colorGlow: Int) {
    AMMO("AMUNICJA", Color.rgb(235, 192, 58), Color.rgb(255, 225, 95)),
    REPAIR("NAPRAWA", Color.rgb(225, 68, 74), Color.rgb(255, 110, 115)),
    ELITE("ELITARNA", Color.rgb(168, 88, 255), Color.rgb(215, 145, 255))
}

data class GameConfig(
    var humanPlayers: Int = 1,
    var botPlayers: Int = 2,
    var difficulty: Difficulty = Difficulty.NORMAL,
    var mapSize: MapSize = MapSize.MEDIUM,
    var biomeIndex: Int = 0, // 0..3 = specific, 4 = random
    var windMode: WindMode = WindMode.NORMAL,
    var dropInterval: Int = 3,
    var arsenalMode: ArsenalMode = ArsenalMode.CLASSIC
)

val TANK_PALETTES = arrayOf(
    intArrayOf(Color.rgb(66, 168, 255), Color.rgb(32, 92, 190), Color.rgb(175, 225, 255)),  // Blue
    intArrayOf(Color.rgb(255, 86, 86), Color.rgb(178, 34, 42), Color.rgb(255, 190, 190)),   // Red
    intArrayOf(Color.rgb(72, 228, 128), Color.rgb(26, 134, 68), Color.rgb(190, 255, 210)),  // Emerald
    intArrayOf(Color.rgb(255, 200, 62), Color.rgb(184, 120, 18), Color.rgb(255, 240, 175)), // Gold
    intArrayOf(Color.rgb(192, 108, 255), Color.rgb(108, 42, 182), Color.rgb(232, 195, 255)),// Violet
    intArrayOf(Color.rgb(52, 232, 224), Color.rgb(20, 128, 138), Color.rgb(188, 255, 250))  // Cyan
)

class Tank(
    val id: Int,
    val name: String,
    val isBot: Boolean,
    val colorLight: Int,
    val colorDark: Int,
    val colorTrim: Int
) {
    var x: Float = 0f
    var y: Float = 0f
    var vx: Float = 0f
    var vy: Float = 0f
    var tiltAngle: Float = 0f
    var hp: Int = 100
    val maxHp: Int = 100
    var alive: Boolean = true
    var angleDeg: Float = 45f // 0=right, 90=up, 180=left
    var power: Float = 55f    // 1..100
    var moveFuel: Float = 96f
    var maxMoveFuel: Float = 96f
    var frozenTurns: Int = 0
    var recoil: Float = 0f
    var muzzleFlash: Float = 0f
    var damageDealt: Int = 0
    var shotsFired: Int = 0
    var directHits: Int = 0
    var cratesCollected: Int = 0
    var kills: Int = 0
    var score: Int = 0
    var selectedWeapon: WeaponId = WeaponId.STANDARD
    val ammo: MutableMap<WeaponId, Int> = LinkedHashMap() // -1 = infinite
    var wheelPhase: Float = 0f
    var falling: Boolean = false
    var fallStartY: Float = 0f

    fun hasAmmo(id: WeaponId): Boolean {
        val count = ammo[id] ?: 0
        return count == -1 || count > 0
    }

    fun consumeAmmo(id: WeaponId) {
        val count = ammo[id] ?: return
        if (count > 0) {
            val next = count - 1
            if (next <= 0) {
                ammo.remove(id)
                selectedWeapon = WeaponId.STANDARD
            } else {
                ammo[id] = next
            }
        }
    }

    fun addAmmo(id: WeaponId, amount: Int) {
        val cur = ammo[id] ?: 0
        if (cur == -1) return
        ammo[id] = cur + amount
    }
}

class Crate(
    val id: Int,
    val type: CrateType,
    var x: Float,
    var y: Float,
    var vy: Float = 38f,
    var parachuteOpen: Boolean = true,
    var swayPhase: Float = 0f,
    var alive: Boolean = true
)

class Projectile(
    val ownerId: Int,
    val weapon: WeaponId,
    var x: Float,
    var y: Float,
    var vx: Float,
    var vy: Float,
    val isSub: Boolean = false,
    var age: Float = 0f,
    val maxAge: Float = 12f,
    var bouncesLeft: Int = 0,
    var subTimer: Float = 0f,
    var splitDone: Boolean = false,
    var drilling: Boolean = false,
    var drillDistance: Float = 0f,
    var rolling: Boolean = false,
    var alive: Boolean = true,
    var generation: Int = 0,
    var radius: Float = 5f,
    val trail: ArrayList<PointF> = ArrayList(28)
)

class Particle(
    var x: Float,
    var y: Float,
    var vx: Float,
    var vy: Float,
    var life: Float,
    val maxLife: Float,
    var size: Float,
    val color: Int,
    val gravityScale: Float = 1f,
    val fadeOut: Boolean = true,
    val isGlow: Boolean = false,
    val isSmoke: Boolean = false
)

class Shockwave(
    val x: Float,
    val y: Float,
    var radius: Float,
    val maxRadius: Float,
    var life: Float,
    val maxLife: Float,
    val color: Int,
    val strokeWidth: Float = 5f
)

class BeamEffect(
    val x: Float,
    val topY: Float,
    val bottomY: Float,
    var life: Float,
    val maxLife: Float,
    val width: Float,
    val color: Int
)

class LightningArc(
    val points: List<PointF>,
    var life: Float,
    val maxLife: Float,
    val color: Int
)

class BlackHoleEffect(
    val ownerId: Int,
    val x: Float,
    val y: Float,
    var life: Float,
    val maxLife: Float = 1.65f,
    var carved: Boolean = false
)

class FirePool(
    val ownerId: Int,
    var x: Float,
    var y: Float,
    var vx: Float,
    var life: Float,
    val maxLife: Float = 2.6f,
    var tickTimer: Float = 0f
)

class FloatingText(
    var x: Float,
    var y: Float,
    val text: String,
    val color: Int,
    var life: Float,
    val maxLife: Float = 1.35f,
    val scale: Float = 1f
)

class MuzzleBlast(
    val x: Float,
    val y: Float,
    val angleRad: Float,
    var life: Float,
    val maxLife: Float,
    val scale: Float,
    val colorCore: Int,
    val colorOuter: Int
)
