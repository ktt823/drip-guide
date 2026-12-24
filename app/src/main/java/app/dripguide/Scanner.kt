package app.dripguide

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
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/** 連續讀鏡頭畫面裡的字。預設放大 2 倍，讓手機離遠一點，避開太近對不到焦的問題。 */
class Scanner(private val host: ComponentActivity, private val view: PreviewView, private val send: (String, String) -> Unit) {
    private val reader = TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
    private val worker = Executors.newSingleThreadExecutor()
    private var provider: ProcessCameraProvider? = null
    private var camera: Camera? = null
    @Volatile private var on = false

    fun start() {
        if (on) return
        on = true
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
        val image = runCatching { InputImage.fromFilePath(host, uri) }.getOrElse { return fail("這張照片打不開，換一張試試。") }
        reader.process(image).addOnSuccessListener { send("image", json(it)) }.addOnFailureListener { fail("這張照片讀不到字，換一張或自己填。") }
    }

    @OptIn(ExperimentalGetImage::class)
    private fun read(frame: ImageProxy) {
        val raw = frame.image
        if (raw == null || !on) return frame.close()
        reader.process(InputImage.fromMediaImage(raw, frame.imageInfo.rotationDegrees))
            .addOnSuccessListener { if (on && it.textBlocks.isNotEmpty()) send("lines", json(it)) }
            .addOnCompleteListener { frame.close() }
    }

    private fun json(text: Text) = JSONArray().apply {
        for (b in text.textBlocks) for (l in b.lines) put(JSONObject().put("t", l.text).put("h", l.boundingBox?.height() ?: 0))
    }.toString()

    private fun fail(message: String) = send("scanError", JSONObject.quote(message))
}
