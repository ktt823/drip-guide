package app.dripguide

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * 從照片裡找出咖啡包裝在哪裡。包裝上有字，所以從讀到的字開始，
 * 往四邊找跟包裝同一個底色的範圍，顏色斷掉的地方就是包裝的邊。
 * 不碰 Android 的東西，才能在電腦上測試。
 */
object Trim {
    /** 先把照片繞中心轉 -angle 度，再留下 l t r b 這一塊（單位是傳進來的小圖的像素）。paper 是包裝的底色。 */
    class Cut(val angle: Float, val l: Float, val t: Float, val r: Float, val b: Float, val paper: Int)

    private class Box(var l: Float, var t: Float, var r: Float, var b: Float) {
        val area get() = (r - l) * (b - t)
        fun gap(o: Box) = max(max(o.l - r, l - o.r), max(o.t - b, t - o.b))
        fun add(o: Box) { l = min(l, o.l); t = min(t, o.t); r = max(r, o.r); b = max(b, o.b) }
    }

    /** px 是小圖；lines 是每行字的四個角（左上、右上、右下、左下的 x y，0 到 1）。沒把握就回 null，照片維持原樣。 */
    fun find(px: IntArray, w: Int, h: Int, lines: List<FloatArray>): Cut? {
        if (lines.size < 2) return null
        val turns = lines.map { atan2((it[3] - it[1]) * h, (it[2] - it[0]) * w) }.sorted()
        val a = turns[turns.size / 2]
        if (abs(a) > MAX_TURN) return null
        val s = sin(a)
        val c = cos(a)
        val cx = w / 2f
        val cy = h / 2f
        // 轉正之後 (u, v) 這一點的顏色；照片外面回 null
        fun at(u: Float, v: Float): Int? {
            val x = (cx + (u - cx) * c - (v - cy) * s).toInt()
            val y = (cy + (u - cx) * s + (v - cy) * c).toInt()
            return if (x in 0 until w && y in 0 until h) px[y * w + x] else null
        }
        val boxes = lines.map { q ->
            val us = (0..3).map { cx + (q[it * 2] * w - cx) * c + (q[it * 2 + 1] * h - cy) * s }
            val vs = (0..3).map { cy - (q[it * 2] * w - cx) * s + (q[it * 2 + 1] * h - cy) * c }
            Box(us.min(), vs.min(), us.max(), vs.max())
        }.filter { it.r - it.l >= 2 && it.b - it.t >= 1 }
        val near = max(w, h) * .12f

        // 靠在一起、底色又一樣的字才算同一包，背景的海報和別的包裝不算
        val inks = boxes.map { b -> paper(b, ::at) }
        val group = IntArray(boxes.size) { it }
        for (n in boxes.indices) for (i in boxes.indices) for (j in 0 until i)
            if (group[i] != group[j] && boxes[i].gap(boxes[j]) < near && inks[i].like(inks[j], 2f)) {
                val from = group[i]
                val to = group[j]
                for (k in group.indices) if (group[k] == from) group[k] = to
            }
        val mine = boxes.indices.groupBy { group[it] }.maxByOrNull { g -> g.value.sumOf { boxes[it].area.toDouble() } }?.value ?: return null
        if (mine.size < 2) return null
        val text = Box(boxes[mine[0]].l, boxes[mine[0]].t, boxes[mine[0]].r, boxes[mine[0]].b)
        mine.forEach { text.add(boxes[it]) }

        val tone = paper(text, ::at)
        val edge = Box(text.l, text.t, text.r, text.b)
        // 一條線上有一半以上是包裝的底色，就還在包裝上；中間隔著圖案或色帶可以跳過去
        fun grow(from: Float, to: Float, a0: Float, a1: Float, dot: (Float, Float) -> Int?): Float {
            val step = if (to > from) 1f else -1f
            val skip = max(3f, near * .35f)
            var last = from
            var p = from
            while (abs(p - from) <= abs(to - from) && abs(p - last) <= skip) {
                var hit = 0
                var all = 0
                var q = a0
                while (q <= a1) { all++; dot(p, q)?.let { if (tone.like(Tone(it))) hit++ }; q++ }
                if (hit * 2 >= all) last = p
                p += step
            }
            return last
        }
        val far = max(w, h).toFloat()
        edge.l = grow(text.l, text.l - far, text.t, text.b) { p, q -> at(p, q) }
        edge.r = grow(text.r, text.r + far, text.t, text.b) { p, q -> at(p, q) }
        edge.t = grow(text.t, text.t - far, text.l, text.r) { p, q -> at(q, p) }
        edge.b = grow(text.b, text.b + far, text.l, text.r) { p, q -> at(q, p) }

        // 留一點邊
        val pad = max(edge.r - edge.l, edge.b - edge.t) * .008f
        val lo = Box(edge.l - pad, edge.t - pad, edge.r + pad, edge.b + pad)
        val share = lo.area / (w * h)
        if (share < .12f || share > .9f) return null // 太小可能只找到標籤，太大就不用裁
        return Cut(Math.toDegrees(a.toDouble()).toFloat(), lo.l, lo.t, lo.r, lo.b, tone.rgb)
    }

    private const val MAX_TURN = .5f // 約 29 度，再歪就不是手拿歪了

    /** 一塊範圍裡最常見的底色；字是少數，取中位數就會避開 */
    private fun paper(b: Box, at: (Float, Float) -> Int?): Tone {
        val seen = ArrayList<Tone>()
        val du = max(1f, (b.r - b.l) / 40)
        val dv = max(1f, (b.b - b.t) / 40)
        var v = b.t
        while (v <= b.b) {
            var u = b.l
            while (u <= b.r) { at(u, v)?.let { seen.add(Tone(it)) }; u += du }
            v += dv
        }
        if (seen.isEmpty()) return Tone(0)
        fun mid(f: (Tone) -> Float) = seen.map(f).sorted()[seen.size / 2]
        return Tone(mid { it.y }, mid { it.cb }, mid { it.cr })
    }

    /** 亮度和顏色分開比：同一包裝上會有陰影，亮度可以差比較多，顏色不行 */
    private class Tone(val y: Float, val cb: Float, val cr: Float) {
        constructor(p: Int) : this(p shr 16 and 255, p shr 8 and 255, p and 255)
        constructor(r: Int, g: Int, b: Int) : this(.299f * r + .587f * g + .114f * b, -.169f * r - .331f * g + .5f * b, .5f * r - .419f * g - .081f * b)

        fun like(o: Tone, loose: Float = 1f) = abs(y - o.y) < 48 * loose && abs(cb - o.cb) < 10 * loose && abs(cr - o.cr) < 10 * loose

        val rgb: Int get() {
            fun c(v: Float) = v.toInt().coerceIn(0, 255)
            return (255 shl 24) or (c(y + 1.402f * cr) shl 16) or (c(y - .344f * cb - .714f * cr) shl 8) or c(y + 1.772f * cb)
        }
    }
}
