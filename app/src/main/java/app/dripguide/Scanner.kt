package app.dripguide

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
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
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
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
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

/** 連續讀鏡頭畫面裡的字。預設放大 2 倍，讓手機離遠一點，避開太近對不到焦的問題。 */
class Scanner(private val host: ComponentActivity, private val view: PreviewView, private val send: (String, String) -> Unit) {
    private val reader = TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
    private val worker = Executors.newSingleThreadExecutor()
    private var provider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    @Volatile private var on = false

    // 這次掃描要留下的包裝照片：picked 是自己選的，best 是鏡頭裡讀到最多字的那一格
    @Volatile private var picked: ByteArray? = null
    @Volatile private var best: ByteArray? = null
    private var bestScore = 0

    fun start() {
        if (on) return
        on = true
        picked = null
        best = null
        bestScore = 0
        view.visibility = View.VISIBLE
        val soon = ProcessCameraProvider.getInstance(host)
        soon.addListener({
            if (!on || host.isDestroyed) return@addListener
            try {
                val size = ResolutionSelector.Builder()
                    .setResolutionStrategy(ResolutionStrategy(Size(1920, 1080), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build()
                val preview = Preview.Builder().build().also { it.surfaceProvider = view.surfaceProvider }
                val frames = ImageAnalysis.Builder().setResolutionSelector(size)
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build().also { it.setAnalyzer(worker, ::read) }
                provider = soon.get().also { it.unbindAll() }
                camera = provider!!.bindToLifecycle(host, CameraSelector.DEFAULT_BACK_CAMERA, preview, frames)
                zoom(2f)
            } catch (e: Exception) {
                stop()
                fail("相機打不開。關掉其他正在用相機的 App 再試，或自己填。")
            }
        }, ContextCompat.getMainExecutor(host))
    }

    fun stop() {
        on = false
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

    private fun jpeg(b: Bitmap, turn: Int): ByteArray {
        val k = minOf(1f, LONG_SIDE.toFloat() / maxOf(b.width, b.height))
        val m = Matrix().apply { postScale(k, k); postRotate(turn.toFloat()) }
        val out = ByteArrayOutputStream()
        Bitmap.createBitmap(b, 0, 0, b.width, b.height, m, true).compress(Bitmap.CompressFormat.JPEG, 82, out)
        return out.toByteArray()
    }

    private companion object { const val LONG_SIDE = 1280 }

    private fun json(text: Text) = JSONArray().apply {
        for (b in text.textBlocks) for (l in b.lines) put(JSONObject().put("t", l.text).put("h", l.boundingBox?.height() ?: 0))
    }.toString()

    private fun fail(message: String) = send("scanError", JSONObject.quote(message))
}
