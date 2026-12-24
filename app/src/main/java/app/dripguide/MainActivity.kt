package app.dripguide

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.provider.AlarmClock
import android.util.AtomicFile
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.CreateDocument
import androidx.activity.result.contract.ActivityResultContracts.OpenDocument
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File
import java.time.LocalDate

/** 介面全部在 assets 的網頁裡；這裡只負責手機功能：鏡頭、讀字、鬧鐘、存檔。 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var scanner: Scanner
    private val file by lazy { AtomicFile(File(filesDir, "drip-guide.json")) }
    private var pendingExport = ""
    private var pageReady = false
    private var insets = "{\"t\":0,\"b\":0}"

    private val askCamera = registerForActivityResult(RequestPermission()) { ok ->
        if (ok) scanner.start() else send("scanError", JSONObject.quote("沒有相機權限，沒辦法掃描。請到手機設定裡允許，或自己填。"))
    }
    private val pick = registerForActivityResult(PickVisualMedia()) { uri -> if (uri != null) scanner.readImage(uri) }
    private val saveTo = registerForActivityResult(CreateDocument("application/json")) { uri ->
        if (uri != null) say(runCatching { contentResolver.openOutputStream(uri, "wt")!!.use { it.write(pendingExport.toByteArray()) } }
            .fold({ "備份存好了。" }, { "備份沒有存成功，請換個位置再試。" }))
    }
    private val openFrom = registerForActivityResult(OpenDocument()) { uri ->
        if (uri != null) runCatching { contentResolver.openInputStream(uri)!!.use { it.readBytes().decodeToString() } }
            .fold({ send("import", JSONObject.quote(it)) }, { say("這個檔案打不開。") })
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val preview = PreviewView(this).apply { visibility = View.GONE }
        val assets = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false
            settings.textZoom = 100
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = assets.shouldInterceptRequest(r.url)
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true // 只看 App 自己的頁面
                override fun onPageFinished(v: WebView, url: String) { pageReady = true; send("insets", insets) }

                /** 網頁引擎當掉或被系統收走時，重開畫面，不要讓整個 App 跟著關掉。短時間內連續當掉就放棄。 */
                override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                    pageReady = false
                    val now = SystemClock.elapsedRealtime()
                    if (now - lastGone < 10_000) finish() else recreate()
                    lastGone = now
                    return true
                }
            }
            addJavascriptInterface(Bridge(), "Native")
        }
        val root = FrameLayout(this)
        root.addView(preview, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        root.addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        setContentView(root)
        scanner = Scanner(this, preview) { type, json -> send(type, json) }

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, w ->
            val bars = w.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = w.getInsets(WindowInsetsCompat.Type.ime()).bottom
            v.setPadding(0, 0, 0, ime)
            val d = resources.displayMetrics.density
            insets = "{\"t\":${(bars.top / d).toInt()},\"b\":${if (ime > 0) 0 else (bars.bottom / d).toInt()}}"
            send("insets", insets)
            WindowInsetsCompat.CONSUMED
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = web.evaluateJavascript("window.onBack?onBack():false") { if (it != "true") finish() }
        })
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html")
    }

    override fun onDestroy() {
        scanner.close()
        web.destroy()
        super.onDestroy()
    }

    private companion object { var lastGone = -10_000L }

    /** json 必須已經是合法的 JSON 文字 */
    private fun send(type: String, json: String) = runOnUiThread {
        if (pageReady && !isDestroyed) web.evaluateJavascript("fromNative('$type',$json)", null)
    }

    private fun say(text: String) = send("said", JSONObject.quote(text))

    /** 網頁呼叫的手機功能。這些方法跑在背景執行緒，碰畫面的要切回主執行緒。 */
    inner class Bridge {
        @JavascriptInterface
        fun load(): String = synchronized(file) { runCatching { file.readFully().decodeToString() }.getOrDefault("{}") }

        @JavascriptInterface
        fun save(text: String) = synchronized(file) {
            val out = file.startWrite()
            try { out.write(text.toByteArray()); file.finishWrite(out) } catch (e: java.io.IOException) { file.failWrite(out) }
        }

        @JavascriptInterface
        fun scanStart() = runOnUiThread {
            if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) scanner.start()
            else askCamera.launch(Manifest.permission.CAMERA)
        }

        @JavascriptInterface fun scanStop() = runOnUiThread { scanner.stop() }
        @JavascriptInterface fun torch(on: Boolean) = runOnUiThread { scanner.torch(on) }
        @JavascriptInterface fun zoom(x: Float) = runOnUiThread { scanner.zoom(x) }
        @JavascriptInterface fun focus(x: Float, y: Float) = runOnUiThread { scanner.focus(x, y) }
        @JavascriptInterface fun pickImage() = runOnUiThread { pick.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }

        @JavascriptInterface
        fun keepOn(on: Boolean) = runOnUiThread {
            if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }

        @JavascriptInterface
        fun alarm(hour: Int, minute: Int, label: String): Boolean = try {
            startActivity(Intent(AlarmClock.ACTION_SET_ALARM).putExtra(AlarmClock.EXTRA_HOUR, hour).putExtra(AlarmClock.EXTRA_MINUTES, minute)
                .putExtra(AlarmClock.EXTRA_MESSAGE, label).putExtra(AlarmClock.EXTRA_SKIP_UI, true))
            true
        } catch (e: ActivityNotFoundException) { false } catch (e: SecurityException) { false }

        @JavascriptInterface
        fun exportLogs(json: String) = runOnUiThread { pendingExport = json; saveTo.launch("濾掛紀錄-${LocalDate.now()}.json") }

        @JavascriptInterface
        fun importLogs() = runOnUiThread { openFrom.launch(arrayOf("application/json", "text/*", "application/octet-stream")) }
    }
}
