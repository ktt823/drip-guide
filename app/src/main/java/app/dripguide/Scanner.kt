package app.dripguide

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.graphics.RectF
import android.net.Uri
import android.util.Size
import android.view.View
import androidx.activity.ComponentActivity
import androidx.annotation.OptIn
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.UseCase
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.exifinterface.media.ExifInterface
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/** 連續讀鏡頭畫面裡的字。預設放大 2 倍，讓手機離遠一點，避開太近對不到焦的問題。 */
class Scanner(
    private val host: ComponentActivity, private val view: PreviewView,
    private val save: (ByteArray) -> String, private val send: (String, String) -> Unit,
) {
    private val reader = TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
    private val worker = Executors.newSingleThreadExecutor()
    private val later = Executor { try { worker.execute(it) } catch (e: RejectedExecutionException) { } } // 畫面已經關了就不做
    private var provider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    private var shutter: ImageCapture? = null
    private var turn = 0 // 鏡頭每次開關都加一，慢回來的舊動作對不上就停
    @Volatile private var on = false // 正在連續讀字

    // 這次掃描要留下的包裝照片：picked 是自己選的，best 是鏡頭裡讀到最多字的那一格
    @Volatile private var picked: ByteArray? = null
    @Volatile private var best: ByteArray? = null
    private var bestScore = 0

    fun start() {
        if (on) return
        stop()
        on = true
        picked = null
        best = null
        bestScore = 0
        open({
            val size = ResolutionSelector.Builder()
                .setResolutionStrategy(ResolutionStrategy(Size(1920, 1080), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build()
            ImageAnalysis.Builder().setResolutionSelector(size)
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build().also { it.setAnalyzer(worker, ::read) }
        }, { zoom(2f) }, { fail("相機打不開。關掉其他正在用相機的 App 再試，或自己填。") })
    }

    private fun open(use: () -> UseCase, ready: () -> Unit, broken: () -> Unit) {
        val mine = ++turn
        view.visibility = View.VISIBLE
        val soon = ProcessCameraProvider.getInstance(host)
        soon.addListener({
            if (mine != turn || host.isDestroyed) return@addListener
            try {
                val preview = Preview.Builder().build().also { it.surfaceProvider = view.surfaceProvider }
                provider = soon.get().also { it.unbindAll() }
                camera = provider!!.bindToLifecycle(host, CameraSelector.DEFAULT_BACK_CAMERA, preview, use())
                ready()
            } catch (e: Exception) {
                stop()
                broken()
            }
        }, ContextCompat.getMainExecutor(host))
    }

    /* ---------- 拍包裝正面：不讀字，不放大，按快門才拍。n 是網頁給的編號，結果帶著同一個編號回去 ---------- */
    fun snapStart(n: Int) {
        stop()
        open({
            val size = ResolutionSelector.Builder()
                .setResolutionStrategy(ResolutionStrategy(Size(2560, 1920), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build()
            // 畫質優先，按下快門會先確定對好焦才拍
            ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY).setResolutionSelector(size).build().also { shutter = it }
        }, {}, { shotFail(n, "相機打不開。關掉其他正在用相機的 App 再試，或選照片。", true) })
    }

    /** frame 是畫面上那個框，用整個畫面的比例表示（0 到 1），只留框裡的。 */
    fun snap(n: Int, frame: RectF) {
        val lens = shutter ?: return shotFail(n, "相機還沒準備好，再按一次。")
        val w = view.width.toFloat()
        val h = view.height.toFloat()
        lens.takePicture(later, object : ImageCapture.OnImageCapturedCallback() {
            override fun onCaptureSuccess(image: ImageProxy) = keepShot(n) {
                image.use { val turn = it.imageInfo.rotationDegrees; jpeg(it.toBitmap(), turn, inFrame(it, turn, w, h, frame)) }
            }

            override fun onError(e: ImageCaptureException) = shotFail(n, "沒有拍成功，再按一次。")
        })
    }

    fun readSnap(n: Int, uri: Uri) = later.execute { keepShot(n, "這張照片打不開，換一張試試。") { shrink(uri) } }

    private fun keepShot(n: Int, sorry: String = "照片沒有存成功，再試一次。", make: () -> ByteArray) {
        runCatching { save(make()) }.fold({ send("shot", JSONObject().put("n", n).put("photo", it).toString()) }, { shotFail(n, sorry) })
    }

    private fun shotFail(n: Int, message: String, off: Boolean = false) =
        send("shot", JSONObject().put("n", n).put("err", message).put("off", off).toString())

    /** 預覽是置中裁滿畫面，拍下來的比看到的寬；換算出框在原圖（還沒轉正）的哪一塊。 */
    private fun inFrame(image: ImageProxy, turn: Int, w: Float, h: Float, frame: RectF): RectF {
        val all = RectF(0f, 0f, 1f, 1f)
        if (w <= 0 || h <= 0 || frame.isEmpty) return all
        val side = turn % 180 != 0
        val iw = (if (side) image.height else image.width).toFloat()
        val ih = (if (side) image.width else image.height).toFloat()
        val k = maxOf(w / iw, h / ih)
        val part = RectF(frame)
        Matrix().apply { setScale(w / (iw * k), h / (ih * k), .5f, .5f); postRotate(-turn.toFloat(), .5f, .5f) }.mapRect(part)
        return if (part.intersect(all)) part else all
    }

    fun stop() {
        turn++
        on = false
        shutter = null
        provider?.unbindAll()
        camera = null
        view.visibility = View.GONE
    }

    fun close() {
        stop()
        worker.shutdown()
        reader.close()
    }

    fun torch(on: Boolean) { camera?.cameraControl?.enableTorch(on) }

    fun zoom(x: Float) {
        val c = camera ?: return
        val max = c.cameraInfo.zoomState.value?.maxZoomRatio ?: 1f
        c.cameraControl.setZoomRatio(x.coerceIn(1f, maxOf(1f, max)))
    }

    fun focus(x: Float, y: Float) {
        val c = camera ?: return
        c.cameraControl.startFocusAndMetering(FocusMeteringAction.Builder(view.meteringPointFactory.createPoint(x * view.width, y * view.height)).build())
    }

    /** 從相簿選的照片 */
    fun readImage(uri: Uri) {
        try { worker.execute { readPicked(uri) } } catch (e: RejectedExecutionException) { } // 畫面已經關了
    }

    private fun readPicked(uri: Uri) {
        val image = runCatching { InputImage.fromFilePath(host, uri) }.getOrElse { return fail("這張照片打不開，換一張試試。") }
        picked = runCatching { shrink(uri) }.getOrNull()
        reader.process(image).addOnSuccessListener { send("image", json(it)) }.addOnFailureListener { fail("這張照片讀不到字，換一張或自己填。") }
    }

    @OptIn(ExperimentalGetImage::class)
    private fun read(frame: ImageProxy) {
        val raw = frame.image
        if (raw == null || !on) return frame.close()
        reader.process(InputImage.fromMediaImage(raw, frame.imageInfo.rotationDegrees))
            .addOnCompleteListener({ job -> try { worker.execute(job) } catch (e: RejectedExecutionException) { frame.close() } }) { task ->
                try {
                    val text = if (task.isSuccessful) task.result else null
                    if (on && text != null && text.textBlocks.isNotEmpty()) {
                        runCatching { keepBest(frame, text) } // 照片沒留成不影響讀字
                        send("lines", json(text))
                    }
                } finally { frame.close() }
            }
    }

    /** 交出這次的照片，交出後就清掉。沒有就回 null。 */
    fun takePhoto(): ByteArray? = (picked ?: best).also { picked = null; best = null }

    private fun keepBest(frame: ImageProxy, text: Text) {
        val score = text.text.count { !it.isWhitespace() }
        if (score * 10 <= bestScore * 11) return // 多一成以上的字才換，省電
        best = jpeg(frame.toBitmap(), frame.imageInfo.rotationDegrees)
        bestScore = score
    }

    private fun shrink(uri: Uri): ByteArray {
        fun open() = host.contentResolver.openInputStream(uri)!!
        val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open().use { BitmapFactory.decodeStream(it, null, size) }
        val o = BitmapFactory.Options().apply { inSampleSize = maxOf(1, Integer.highestOneBit(maxOf(size.outWidth, size.outHeight) / LONG_SIDE)) }
        val turn = open().use { ExifInterface(it).rotationDegrees }
        return jpeg(open().use { BitmapFactory.decodeStream(it, null, o) }!!, turn)
    }

    /** 只留 part 那一塊（原圖的比例），縮小、轉正 */
    private fun jpeg(b: Bitmap, turn: Int, part: RectF = RectF(0f, 0f, 1f, 1f)): ByteArray {
        val x = (part.left * b.width).toInt().coerceIn(0, b.width - 1)
        val y = (part.top * b.height).toInt().coerceIn(0, b.height - 1)
        val w = (part.width() * b.width).toInt().coerceIn(1, b.width - x)
        val h = (part.height() * b.height).toInt().coerceIn(1, b.height - y)
        val k = minOf(1f, LONG_SIDE.toFloat() / maxOf(w, h))
        val m = Matrix().apply { postScale(k, k); postRotate(turn.toFloat()) }
        val out = ByteArrayOutputStream()
        Bitmap.createBitmap(b, x, y, w, h, m, true).compress(Bitmap.CompressFormat.JPEG, 82, out)
        return out.toByteArray()
    }

    private companion object { const val LONG_SIDE = 1280 }

    private fun json(text: Text) = JSONArray().apply {
        for (b in text.textBlocks) for (l in b.lines) put(JSONObject().put("t", l.text).put("h", l.boundingBox?.height() ?: 0))
    }.toString()

    private fun fail(message: String) = send("scanError", JSONObject.quote(message))
}
