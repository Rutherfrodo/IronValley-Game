package pl.ironvolley.tanks

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import kotlin.math.cos
import kotlin.math.sin

enum class WeaponCategory(val label: String) {
    STARTER("Start"),
    CLUSTER("Klastrowe"),
    HEAVY("Ciężkie"),
    TACTICAL("Odbicie/Ruch"),
    ENERGY("Energia/Niebo"),
    ELEMENTAL("Żywioły")
}

enum class WeaponId {
    // 1-2: Startowe (nieskończone)
    STANDARD,
    LIGHT_MORTAR,
    // 3-8: Klastrowe i wielostrzałowe
    CLUSTER_BOMB,
    TRIPLE_BURST,
    RUSSIAN_DOLL,
    SHRAPNEL_RAIN,
    CHAOS_FIREWORK,
    CARPET_STRIKE,
    // 9-13: Ciężkie i niszczycielskie
    HEAVY_SHELL,
    MINI_NUKE,
    THERMOBARIC,
    SEISMIC_QUAKE,
    BLACK_HOLE,
    // 14-18: Odbijające, toczące i penetrujące
    BOUNCY_BALL,
    IRON_ROLLER,
    GROUND_DRILLER,
    FROG_HOPPER,
    ARC_BOOMERANG,
    // 19-23: Energetyczne i z nieba
    ORBITAL_LASER,
    TESLA_LIGHTNING,
    METEOR_SHOWER,
    PLASMA_ORB,
    ACID_GLOB,
    // 24-28: Żywioły i gadżety
    NAPALM,
    CRYO_FREEZE,
    DIRT_BUILDER,
    HOMING_MISSILE,
    VOLCANO_MAKER,
    // 29-30: Taktyczne i ekstremalne
    TELEPORTER,
    CHAOS_GRENADE
}

data class WeaponDef(
    val id: WeaponId,
    val name: String,
    val shortDesc: String,
    val category: WeaponCategory,
    val rarity: Int, // 0=starter, 1=common, 2=rare, 3=elite
    val crateGrant: Int,
    val damage: Int,
    val blastRadius: Float,
    val craterRadius: Float,
    val windFactor: Float,
    val gravityFactor: Float,
    val speedScale: Float,
    val colorPrimary: Int,
    val colorSecondary: Int
)

object Weapons {
    val ALL: List<WeaponDef> = listOf(
        // A. STARTOWE (2)
        WeaponDef(WeaponId.STANDARD, "Pocisk Standard", "Klasyczny strzał, średni krater.", WeaponCategory.STARTER, 0, 0, 28, 52f, 38f, 1.0f, 1.0f, 1.0f, Color.rgb(255, 220, 90), Color.rgb(255, 130, 35)),
        WeaponDef(WeaponId.LIGHT_MORTAR, "Moździerz Lekki", "Mniejszy krater, mniejszy wpływ wiatru.", WeaponCategory.STARTER, 0, 0, 32, 42f, 26f, 0.45f, 1.15f, 0.94f, Color.rgb(180, 225, 255), Color.rgb(90, 155, 225)),

        // B. KLASTROWE I WIELOSTRZAŁOWE (6)
        WeaponDef(WeaponId.CLUSTER_BOMB, "Kasetówka", "Rozpada się na 5 bomb w szczycie lotu.", WeaponCategory.CLUSTER, 1, 2, 19, 36f, 26f, 1.0f, 1.0f, 1.0f, Color.rgb(255, 175, 65), Color.rgb(255, 90, 30)),
        WeaponDef(WeaponId.TRIPLE_BURST, "Potrójna Salwa", "3 pociski naraz lekkim wachlarzem.", WeaponCategory.CLUSTER, 1, 2, 18, 38f, 27f, 0.9f, 1.0f, 1.0f, Color.rgb(255, 232, 110), Color.rgb(245, 155, 40)),
        WeaponDef(WeaponId.RUSSIAN_DOLL, "Matrioszka", "Dzieli się 2 razy na mini-granaty!", WeaponCategory.CLUSTER, 2, 1, 16, 34f, 24f, 0.9f, 1.0f, 0.98f, Color.rgb(255, 108, 175), Color.rgb(190, 62, 235)),
        WeaponDef(WeaponId.SHRAPNEL_RAIN, "Grad Odłamków", "Wypala deszcz 9 szybkich stalowych igieł.", WeaponCategory.CLUSTER, 2, 2, 14, 28f, 18f, 0.8f, 1.05f, 1.04f, Color.rgb(220, 232, 245), Color.rgb(255, 165, 80)),
        WeaponDef(WeaponId.CHAOS_FIREWORK, "Fajerwerk", "Rozkwita na 8 kolorowych rakietek.", WeaponCategory.CLUSTER, 2, 2, 15, 32f, 22f, 0.85f, 0.95f, 1.0f, Color.rgb(255, 95, 230), Color.rgb(90, 255, 220)),
        WeaponDef(WeaponId.CARPET_STRIKE, "Dywan Bombowy", "Zrzuca 6 bomb w dół podczas lotu.", WeaponCategory.CLUSTER, 2, 1, 17, 36f, 26f, 0.7f, 0.88f, 1.05f, Color.rgb(255, 140, 52), Color.rgb(120, 125, 138)),

        // C. CIĘŻKIE I NISZCZYCIELSKIE (5)
        WeaponDef(WeaponId.HEAVY_SHELL, "Mega Pocisk", "Ciężki ładunek, wielki krater.", WeaponCategory.HEAVY, 1, 2, 54, 82f, 68f, 0.75f, 1.12f, 0.88f, Color.rgb(255, 118, 48), Color.rgb(185, 42, 22)),
        WeaponDef(WeaponId.MINI_NUKE, "Mini Nuke", "Grzyb atomowy i gigantyczna dziura!", WeaponCategory.HEAVY, 3, 1, 76, 128f, 96f, 0.85f, 1.05f, 0.90f, Color.rgb(255, 248, 120), Color.rgb(255, 92, 28)),
        WeaponDef(WeaponId.THERMOBARIC, "Termobaryk", "Potężna fala gorąca i odrzut czołgów.", WeaponCategory.HEAVY, 2, 1, 48, 118f, 44f, 0.9f, 1.0f, 0.96f, Color.rgb(255, 148, 42), Color.rgb(255, 58, 38)),
        WeaponDef(WeaponId.SEISMIC_QUAKE, "Wstrząs Sejsm.", "Fala drgań rani czołgi na ziemi.", WeaponCategory.HEAVY, 2, 2, 42, 148f, 34f, 0.85f, 1.08f, 0.95f, Color.rgb(206, 168, 96), Color.rgb(138, 96, 46)),
        WeaponDef(WeaponId.BLACK_HOLE, "Czarna Dziura", "Wsysa czołgi i znika kawał terenu!", WeaponCategory.HEAVY, 3, 1, 62, 108f, 74f, 0.4f, 0.92f, 0.96f, Color.rgb(175, 90, 255), Color.rgb(35, 12, 65)),

        // D. ODBIJAJĄCE, TOCZĄCE I PENETRUJĄCE (5)
        WeaponDef(WeaponId.BOUNCY_BALL, "Skacząca Piłka", "Odbija się 4 razy, wybuch na 5. kontakcie.", WeaponCategory.TACTICAL, 1, 2, 44, 64f, 46f, 0.8f, 1.02f, 1.0f, Color.rgb(88, 255, 138), Color.rgb(24, 175, 88)),
        WeaponDef(WeaponId.IRON_ROLLER, "Kula Tocząca", "Stacza się po zboczach w stronę wroga.", WeaponCategory.TACTICAL, 1, 2, 42, 62f, 44f, 0.5f, 1.1f, 0.94f, Color.rgb(198, 206, 218), Color.rgb(92, 104, 122)),
        WeaponDef(WeaponId.GROUND_DRILLER, "Kret / Wiertło", "Przewierca górę i detonuje głęboko!", WeaponCategory.TACTICAL, 1, 2, 46, 68f, 52f, 0.7f, 1.05f, 1.0f, Color.rgb(255, 202, 74), Color.rgb(132, 92, 42)),
        WeaponDef(WeaponId.FROG_HOPPER, "Przeskakiwacz", "3 skoki, za każdym wybucha!", WeaponCategory.TACTICAL, 2, 2, 22, 42f, 30f, 0.85f, 1.04f, 0.98f, Color.rgb(142, 255, 72), Color.rgb(62, 182, 34)),
        WeaponDef(WeaponId.ARC_BOOMERANG, "Bumerang", "Zawraca w locie za klify!", WeaponCategory.TACTICAL, 2, 2, 40, 58f, 42f, 0.25f, 0.82f, 1.02f, Color.rgb(72, 228, 255), Color.rgb(42, 120, 238)),

        // E. ENERGETYCZNE I Z NIEBA (5)
        WeaponDef(WeaponId.ORBITAL_LASER, "Wiązka Orbit.", "Wypala pionową studnię prosto z nieba!", WeaponCategory.ENERGY, 3, 1, 58, 60f, 28f, 0.6f, 1.0f, 1.02f, Color.rgb(255, 68, 128), Color.rgb(255, 220, 240)),
        WeaponDef(WeaponId.TESLA_LIGHTNING, "Piorun Tesli", "Błyskawica skacze między czołgami!", WeaponCategory.ENERGY, 2, 2, 46, 130f, 14f, 0.7f, 1.0f, 1.04f, Color.rgb(112, 225, 255), Color.rgb(225, 252, 255)),
        WeaponDef(WeaponId.METEOR_SHOWER, "Nalot Meteorów", "Wzywa z nieba 4 płonące głazy.", WeaponCategory.ENERGY, 3, 1, 30, 52f, 38f, 0.8f, 1.0f, 0.98f, Color.rgb(255, 138, 42), Color.rgb(255, 232, 150)),
        WeaponDef(WeaponId.PLASMA_ORB, "Kula Plazmy", "Leci niemal prosto, ignoruje wiatr.", WeaponCategory.ENERGY, 2, 2, 45, 68f, 50f, 0.0f, 0.28f, 1.18f, Color.rgb(92, 248, 255), Color.rgb(138, 82, 255)),
        WeaponDef(WeaponId.ACID_GLOB, "Kwasowy Pocisk", "Rozbryzguje 5 kropli wyżerających doły.", WeaponCategory.ENERGY, 2, 2, 24, 38f, 30f, 0.95f, 1.02f, 0.96f, Color.rgb(142, 255, 48), Color.rgb(52, 178, 28)),

        // F. ŻYWIOŁY I GADŻETY (5)
        WeaponDef(WeaponId.NAPALM, "Napalm", "Rozlewa płonącą maź po zboczu.", WeaponCategory.ELEMENTAL, 2, 2, 22, 54f, 18f, 0.9f, 1.0f, 0.97f, Color.rgb(255, 102, 28), Color.rgb(255, 222, 68)),
        WeaponDef(WeaponId.CRYO_FREEZE, "Działo Lodowe", "Zamraża grunt i spowalnia wroga o 50%.", WeaponCategory.ELEMENTAL, 1, 2, 22, 74f, 14f, 0.85f, 0.98f, 1.02f, Color.rgb(130, 232, 255), Color.rgb(225, 248, 255)),
        WeaponDef(WeaponId.DIRT_BUILDER, "Bomba Ziemna", "Usypuje wielką górę ziemi (osłona!).", WeaponCategory.ELEMENTAL, 1, 2, 0, 10f, 62f, 0.85f, 1.0f, 0.98f, Color.rgb(132, 198, 92), Color.rgb(112, 82, 52)),
        WeaponDef(WeaponId.HOMING_MISSILE, "Samonaprow.", "Rakieta namierza najbliższego wroga!", WeaponCategory.ELEMENTAL, 2, 2, 40, 56f, 40f, 0.3f, 0.72f, 1.0f, Color.rgb(255, 62, 62), Color.rgb(255, 215, 145)),
        WeaponDef(WeaponId.VOLCANO_MAKER, "Gejzer Lawy", "Wybija 7 płonących skał z ziemi.", WeaponCategory.ELEMENTAL, 2, 1, 22, 42f, 28f, 0.9f, 1.0f, 0.95f, Color.rgb(255, 86, 22), Color.rgb(255, 200, 62)),

        // G. TAKTYCZNE I EKSTREMALNE (2)
        WeaponDef(WeaponId.TELEPORTER, "Teleport", "Przenosi TWÓJ czołg w punkt lądowania!", WeaponCategory.TACTICAL, 2, 2, 0, 0f, 0f, 0.6f, 1.0f, 1.0f, Color.rgb(110, 255, 238), Color.rgb(175, 92, 255)),
        WeaponDef(WeaponId.CHAOS_GRENADE, "Granat Chaosu", "Seria 1-3 losowych szalonych eksplozji!", WeaponCategory.HEAVY, 3, 1, 48, 86f, 52f, 0.9f, 1.0f, 0.98f, Color.rgb(255, 64, 210), Color.rgb(255, 240, 60))
    )

    private val MAP: Map<WeaponId, WeaponDef> = ALL.associateBy { it.id }

    fun get(id: WeaponId): WeaponDef = MAP[id] ?: ALL[0]

    val NON_STARTERS: List<WeaponDef> = ALL.filter { it.rarity > 0 }
    val ELITE_POOL: List<WeaponDef> = ALL.filter { it.rarity >= 2 }

    fun drawIcon(c: Canvas, id: WeaponId, cx: Float, cy: Float, r: Float, p: Paint) {
        val def = get(id)
        p.reset()
        p.isAntiAlias = true
        // Subtle glow backing
        p.style = Paint.Style.FILL
        p.color = Color.argb(65, Color.red(def.colorPrimary), Color.green(def.colorPrimary), Color.blue(def.colorPrimary))
        c.drawCircle(cx, cy, r * 0.96f, p)

        when (id) {
            WeaponId.STANDARD, WeaponId.HEAVY_SHELL -> {
                p.color = def.colorPrimary
                c.drawCircle(cx, cy, r * (if (id == WeaponId.HEAVY_SHELL) 0.56f else 0.42f), p)
                p.color = def.colorSecondary
                c.drawCircle(cx - r * 0.14f, cy - r * 0.14f, r * 0.18f, p)
            }
            WeaponId.LIGHT_MORTAR -> {
                p.color = def.colorSecondary
                c.drawOval(cx - r * 0.28f, cy - r * 0.52f, cx + r * 0.28f, cy + r * 0.46f, p)
                p.color = def.colorPrimary
                c.drawCircle(cx, cy - r * 0.24f, r * 0.2f, p)
            }
            WeaponId.CLUSTER_BOMB, WeaponId.RUSSIAN_DOLL, WeaponId.CHAOS_FIREWORK -> {
                for (i in 0 until 5) {
                    val a = i * (Math.PI * 2.0 / 5.0).toFloat()
                    p.color = if (i % 2 == 0) def.colorPrimary else def.colorSecondary
                    c.drawCircle(cx + cos(a) * r * 0.4f, cy + sin(a) * r * 0.4f, r * 0.22f, p)
                }
                p.color = Color.WHITE
                c.drawCircle(cx, cy, r * 0.18f, p)
            }
            WeaponId.TRIPLE_BURST -> {
                p.color = def.colorPrimary
                c.drawCircle(cx, cy - r * 0.34f, r * 0.22f, p)
                c.drawCircle(cx - r * 0.36f, cy + r * 0.26f, r * 0.22f, p)
                c.drawCircle(cx + r * 0.36f, cy + r * 0.26f, r * 0.22f, p)
            }
            WeaponId.SHRAPNEL_RAIN, WeaponId.CARPET_STRIKE -> {
                p.color = def.colorPrimary
                p.strokeWidth = r * 0.18f
                p.strokeCap = Paint.Cap.ROUND
                for (dx in arrayOf(-0.42f, 0f, 0.42f)) {
                    c.drawLine(cx + dx * r, cy - r * 0.5f, cx + dx * r, cy + r * 0.45f, p)
                }
            }
            WeaponId.MINI_NUKE -> {
                p.color = def.colorSecondary
                c.drawRect(cx - r * 0.18f, cy, cx + r * 0.18f, cy + r * 0.58f, p)
                p.color = def.colorPrimary
                c.drawOval(cx - r * 0.65f, cy - r * 0.62f, cx + r * 0.65f, cy + r * 0.16f, p)
                p.color = Color.WHITE
                c.drawOval(cx - r * 0.35f, cy - r * 0.45f, cx + r * 0.35f, cy - r * 0.1f, p)
            }
            WeaponId.THERMOBARIC, WeaponId.SEISMIC_QUAKE -> {
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.16f
                p.color = def.colorSecondary
                c.drawCircle(cx, cy, r * 0.62f, p)
                p.color = def.colorPrimary
                c.drawCircle(cx, cy, r * 0.36f, p)
                p.style = Paint.Style.FILL
                c.drawCircle(cx, cy, r * 0.16f, p)
            }
            WeaponId.BLACK_HOLE -> {
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.22f
                p.color = def.colorPrimary
                c.drawCircle(cx, cy, r * 0.54f, p)
                p.style = Paint.Style.FILL
                p.color = Color.BLACK
                c.drawCircle(cx, cy, r * 0.36f, p)
            }
            WeaponId.BOUNCY_BALL, WeaponId.FROG_HOPPER -> {
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.14f
                p.color = def.colorSecondary
                val path = Path()
                path.moveTo(cx - r * 0.55f, cy + r * 0.35f)
                path.quadTo(cx - r * 0.2f, cy - r * 0.55f, cx, cy + r * 0.35f)
                path.quadTo(cx + r * 0.25f, cy - r * 0.35f, cx + r * 0.55f, cy + r * 0.35f)
                c.drawPath(path, p)
                p.style = Paint.Style.FILL
                p.color = def.colorPrimary
                c.drawCircle(cx, cy - r * 0.12f, r * 0.25f, p)
            }
            WeaponId.IRON_ROLLER -> {
                p.color = def.colorSecondary
                c.drawCircle(cx, cy, r * 0.52f, p)
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.12f
                p.color = def.colorPrimary
                c.drawCircle(cx, cy, r * 0.32f, p)
            }
            WeaponId.GROUND_DRILLER -> {
                p.color = def.colorPrimary
                val path = Path()
                path.moveTo(cx, cy + r * 0.62f)
                path.lineTo(cx - r * 0.42f, cy - r * 0.4f)
                path.lineTo(cx + r * 0.42f, cy - r * 0.4f)
                path.close()
                c.drawPath(path, p)
            }
            WeaponId.ARC_BOOMERANG -> {
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.24f
                p.strokeCap = Paint.Cap.ROUND
                p.color = def.colorPrimary
                val path = Path()
                path.moveTo(cx - r * 0.45f, cy + r * 0.45f)
                path.quadTo(cx + r * 0.65f, cy, cx - r * 0.45f, cy - r * 0.45f)
                c.drawPath(path, p)
            }
            WeaponId.ORBITAL_LASER -> {
                p.color = def.colorPrimary
                c.drawRect(cx - r * 0.22f, cy - r * 0.72f, cx + r * 0.22f, cy + r * 0.72f, p)
                p.color = Color.WHITE
                c.drawRect(cx - r * 0.08f, cy - r * 0.72f, cx + r * 0.08f, cy + r * 0.72f, p)
            }
            WeaponId.TESLA_LIGHTNING -> {
                p.color = def.colorPrimary
                val path = Path()
                path.moveTo(cx + r * 0.15f, cy - r * 0.65f)
                path.lineTo(cx - r * 0.35f, cy + r * 0.02f)
                path.lineTo(cx + r * 0.08f, cy + r * 0.02f)
                path.lineTo(cx - r * 0.18f, cy + r * 0.68f)
                path.lineTo(cx + r * 0.38f, cy - r * 0.12f)
                path.lineTo(cx - r * 0.05f, cy - r * 0.12f)
                path.close()
                c.drawPath(path, p)
            }
            WeaponId.METEOR_SHOWER, WeaponId.VOLCANO_MAKER -> {
                p.color = def.colorPrimary
                c.drawCircle(cx + r * 0.15f, cy + r * 0.2f, r * 0.32f, p)
                p.strokeWidth = r * 0.2f
                p.strokeCap = Paint.Cap.ROUND
                p.color = def.colorSecondary
                c.drawLine(cx - r * 0.48f, cy - r * 0.5f, cx + r * 0.08f, cy + r * 0.1f, p)
            }
            WeaponId.PLASMA_ORB -> {
                p.color = def.colorSecondary
                c.drawCircle(cx, cy, r * 0.54f, p)
                p.color = def.colorPrimary
                c.drawCircle(cx, cy, r * 0.36f, p)
                p.color = Color.WHITE
                c.drawCircle(cx - r * 0.08f, cy - r * 0.08f, r * 0.14f, p)
            }
            WeaponId.ACID_GLOB -> {
                p.color = def.colorPrimary
                val path = Path()
                path.moveTo(cx, cy - r * 0.62f)
                path.quadTo(cx + r * 0.55f, cy + r * 0.25f, cx, cy + r * 0.6f)
                path.quadTo(cx - r * 0.55f, cy + r * 0.25f, cx, cy - r * 0.62f)
                c.drawPath(path, p)
            }
            WeaponId.NAPALM -> {
                p.color = def.colorPrimary
                val path = Path()
                path.moveTo(cx, cy - r * 0.65f)
                path.quadTo(cx + r * 0.6f, cy + r * 0.05f, cx + r * 0.35f, cy + r * 0.55f)
                path.quadTo(cx, cy + r * 0.25f, cx - r * 0.35f, cy + r * 0.55f)
                path.quadTo(cx - r * 0.6f, cy + r * 0.05f, cx, cy - r * 0.65f)
                c.drawPath(path, p)
                p.color = def.colorSecondary
                c.drawCircle(cx, cy + r * 0.15f, r * 0.2f, p)
            }
            WeaponId.CRYO_FREEZE -> {
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.15f
                p.strokeCap = Paint.Cap.ROUND
                p.color = def.colorPrimary
                for (i in 0 until 3) {
                    val a = (i * 60f) * Math.PI.toFloat() / 180f
                    c.drawLine(
                        cx - cos(a) * r * 0.58f, cy - sin(a) * r * 0.58f,
                        cx + cos(a) * r * 0.58f, cy + sin(a) * r * 0.58f, p
                    )
                }
            }
            WeaponId.DIRT_BUILDER -> {
                p.color = def.colorSecondary
                val path = Path()
                path.moveTo(cx - r * 0.6f, cy + r * 0.45f)
                path.quadTo(cx, cy - r * 0.72f, cx + r * 0.6f, cy + r * 0.45f)
                path.close()
                c.drawPath(path, p)
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.16f
                p.color = def.colorPrimary
                val rim = Path()
                rim.moveTo(cx - r * 0.52f, cy + r * 0.35f)
                rim.quadTo(cx, cy - r * 0.66f, cx + r * 0.52f, cy + r * 0.35f)
                c.drawPath(rim, p)
            }
            WeaponId.HOMING_MISSILE -> {
                p.color = def.colorPrimary
                c.drawOval(cx - r * 0.55f, cy - r * 0.25f, cx + r * 0.45f, cy + r * 0.25f, p)
                p.color = def.colorSecondary
                c.drawCircle(cx + r * 0.38f, cy, r * 0.15f, p)
            }
            WeaponId.TELEPORTER -> {
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.18f
                p.color = def.colorPrimary
                c.drawOval(cx - r * 0.36f, cy - r * 0.58f, cx + r * 0.36f, cy + r * 0.58f, p)
                p.color = def.colorSecondary
                c.drawCircle(cx, cy, r * 0.2f, p)
            }
            WeaponId.CHAOS_GRENADE -> {
                p.color = def.colorPrimary
                c.drawCircle(cx, cy, r * 0.52f, p)
                p.style = Paint.Style.STROKE
                p.strokeWidth = r * 0.18f
                p.color = def.colorSecondary
                c.drawCircle(cx, cy, r * 0.35f, p)
                p.style = Paint.Style.FILL
                p.color = Color.WHITE
                c.drawCircle(cx, cy, r * 0.14f, p)
            }
        }
    }
}
