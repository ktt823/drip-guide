package app.dripguide

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.cos
import kotlin.math.sin

/** 畫一張假照片：花花的背景上放一包歪歪的包裝，看找出來的範圍對不對。 */
class TrimTest {
    private val w = 240
    private val h = 320

    private inner class Photo(val deg: Float, val paint: (Float, Float) -> Int?) {
        val s = sin(Math.toRadians(deg.toDouble())).toFloat()
        val c = cos(Math.toRadians(deg.toDouble())).toFloat()
        val px = IntArray(w * h) { i ->
            val x = i % w - w / 2f
            val y = i / w - h / 2f
            paint(w / 2f + x * c + y * s, h / 2f - x * s + y * c) ?: noise(i % w, i / w)
        }

        /** 包裝上的一行字，用轉正後的位置表示 */
        fun line(l: Float, t: Float, r: Float, b: Float) = floatArrayOf(l, t, r, t, r, b, l, b).also {
            for (k in 0..3) {
                val u = it[k * 2] - w / 2f
                val v = it[k * 2 + 1] - h / 2f
                it[k * 2] = (w / 2f + u * c - v * s) / w
                it[k * 2 + 1] = (h / 2f + u * s + v * c) / h
            }
        }
    }

    private fun noise(x: Int, y: Int) = listOf(0x3a6b48, 0x2b4a80, 0xa08a30, 0x404040, 0xd8d8e8)[(x / 23 + y / 17 * 3) % 5]
    private fun inside(u: Float, v: Float, l: Int, t: Int, r: Int, b: Int) = u >= l && u < r && v >= t && v < b
    private fun near(want: Int, got: Float) = assertEquals(want.toFloat(), got, 8f)

    @Test fun 歪的包裝會轉正裁好() {
        for (deg in listOf(0f, 6f, -11f)) {
            val p = Photo(deg) { u, v -> if (!inside(u, v, 50, 60, 190, 260)) null else if (v.toInt() % 20 in 3..6 && u.toInt() % 3 == 0) 0x402020 else 0xe0b0a0 }
            val cut = Trim.find(p.px, w, h, (0..7).map { p.line(70f, 80f + it * 20, 170f, 90f + it * 20) })
            assertNotNull("$deg", cut)
            assertEquals(deg, cut!!.angle, .5f)
            near(45, cut.l); near(55, cut.t); near(195, cut.r); near(265, cut.b)
        }
    }

    @Test fun 背景海報的字不算() {
        val p = Photo(0f) { u, v -> if (inside(u, v, 60, 130, 200, 300)) 0xe0b0a0 else if (inside(u, v, 60, 5, 230, 115)) 0x2040c0 else null }
        val cut = Trim.find(p.px, w, h, (0..6).map { p.line(75f, 145f + it * 20, 185f, 155f + it * 20) } + (0..2).map { p.line(70f, 20f + it * 30, 200f, 30f + it * 30) })
        near(125, cut!!.t)
    }

    @Test fun 中間有色帶也找得到底() {
        val p = Photo(3f) { u, v -> if (!inside(u, v, 40, 40, 200, 280)) null else if (v in 200f..208f) 0x201010 else 0xf0ead8 }
        near(286, Trim.find(p.px, w, h, (0..5).map { p.line(60f, 70f + it * 20, 180f, 80f + it * 20) })!!.b)
    }

    @Test fun 沒把握就不裁() {
        val p = Photo(0f) { _, _ -> 0xe0b0a0 }
        assertNull("沒有字", Trim.find(p.px, w, h, emptyList()))
        assertNull("整張都是包裝", Trim.find(p.px, w, h, (0..5).map { p.line(60f, 70f + it * 20, 180f, 80f + it * 20) }))
        val tiny = Photo(0f) { u, v -> if (inside(u, v, 100, 100, 140, 130)) 0xffffff else null }
        assertNull("只有一小塊標籤", Trim.find(tiny.px, w, h, (0..1).map { tiny.line(105f, 105f + it * 10, 135f, 112f + it * 10) }))
        assertNull("轉太多", Trim.find(p.px, w, h, Photo(80f) { _, _ -> null }.let { q -> (0..3).map { q.line(60f, 70f + it * 20, 180f, 80f + it * 20) } }))
    }

    /** 拿真的照片試：DRIP_TRY=資料夾，裡面有 px.bin（寬、高、RGB）和 lines.txt。平常跳過，照片不進版本庫。 */
    @Test fun 真照片() {
        val dir = java.io.File(System.getenv("DRIP_TRY") ?: return)
        val d = java.io.DataInputStream(dir.resolve("px.bin").inputStream().buffered())
        val pw = d.readInt()
        val ph = d.readInt()
        val px = IntArray(pw * ph) { (d.read() shl 16) or (d.read() shl 8) or d.read() }
        val cut = Trim.find(px, pw, ph, dir.resolve("lines.txt").readLines().filter { it.isNotBlank() }.map { l -> l.split(" ").map { it.toFloat() }.toFloatArray() })
        assertTrue(cut != null)
        dir.resolve("cut.txt").writeText("${cut!!.angle} ${cut.l} ${cut.t} ${cut.r} ${cut.b} $pw $ph")
    }
}
