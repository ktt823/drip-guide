package app.dripguide

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.RectF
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
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlin.concurrent.thread

/** 介面全部在 assets 的網頁裡；這裡只負責手機功能：鏡頭、讀字、鬧鐘、存檔。 */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var scanner: Scanner
    private val file by lazy { AtomicFile(File(filesDir, "drip-guide.json")) }
    private val photos by lazy { File(filesDir, "photos").apply { mkdirs() } }
    private var pageReady = false
    private val waiting = ArrayDeque<String>() // 頁面還沒好時先排隊的事件
    private var insets = "{\"t\":0,\"b\":0}"

    private var asked: ((Boolean) -> Unit)? = null // 等著相機權限的那件事；App 被重開過就不接著開鏡頭
    private val askCamera = registerForActivityResult(RequestPermission()) { ok -> asked?.invoke(ok); asked = null }
    private val pick = registerForActivityResult(PickVisualMedia()) { uri -> if (uri != null) scanner.readImage(uri) }
    private var snapNo = 0
    private val pickSnap = registerForActivityResult(PickVisualMedia()) { uri -> if (uri != null) scanner.readSnap(snapNo, uri) }
    private val saveTo = registerForActivityResult(CreateDocument("application/zip")) { uri ->
        if (uri != null) thread {
            say(runCatching { writeBackup(contentResolver.openOutputStream(uri, "wt")!!) }.fold({ "備份存好了，照片也在裡面。" }, { "備份沒有存成功，請換個位置再試。" }))
        }
    }
    private val openFrom = registerForActivityResult(OpenDocument()) { uri ->
        if (uri != null) thread {
            runCatching { readBackup(contentResolver.openInputStream(uri)!!) }.fold({ (json, lost) ->
                send("import", JSONObject.quote(json))
                if (lost) say("紀錄匯入了，但有些照片讀不到。")
            }, { say("這個檔案打不開，或不是咖啡紀錄的備份。") })
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val preview = PreviewView(this).apply { visibility = View.GONE }
        val assets = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .addPathHandler("/photos/", WebViewAssetLoader.InternalStoragePathHandler(this, photos)).build()
        web = WebView(this).apply {
            setBackgroundColor(Color.TRANSPARENT)
            settings.javaScriptEnabled = true
            settings.allowFileAccess = false
            settings.textZoom = 100
            settings.mediaPlaybackRequiresUserGesture = false // 計時到一半被系統關掉再打開，時間到還是要響
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = assets.shouldInterceptRequest(r.url)
                override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true // 只看 App 自己的頁面
                override fun onPageFinished(v: WebView, url: String) { 
                    pageReady = true
                    send("insets", insets)
                    while (waiting.isNotEmpty()) web.evaluateJavascript(waiting.removeFirst(), null)
                }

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
        scanner = Scanner(this, preview, ::newPhoto) { type, json -> send(type, json) }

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

    private companion object {
        var lastGone = -10_000L
        val DOWNLOAD = Any()
        const val LATEST = "https://api.github.com/repos/ktt823/drip-guide/releases/latest"
        val PHOTO = Regex("[\\w-]+\\.jpg")
    }

    /** json 必須已經是合法的 JSON 文字 */
    private fun send(type: String, json: String) = runOnUiThread {
        val call = "fromNative('$type',$json)"
        if (isDestroyed) return@runOnUiThread
        if (pageReady) web.evaluateJavascript(call, null)
        else if (type == "import" || type == "said") waiting.addLast(call) // 選檔案時 App 被系統重開，結果會比頁面早到
    }

    private fun say(text: String) = send("said", JSONObject.quote(text))

    private fun stored(): String = synchronized(file) { file.readFully().decodeToString() }

    /** 檔名 c 開頭是裁好的，p 開頭是原圖 */
    private fun newPhoto(bytes: ByteArray, neat: Boolean) = "${if (neat) 'c' else 'p'}${System.currentTimeMillis()}.jpg".also { File(photos, it).writeBytes(bytes) }

    private fun withCamera(then: (Boolean) -> Unit) = runOnUiThread {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) then(true)
        else { asked = then; askCamera.launch(Manifest.permission.CAMERA) }
    }

    /** 備份是一個 zip：drip-guide.json 加上 photos 資料夾。只放紀錄用到的照片，換掉的和裁掉背景前的原圖不放 */
    private fun writeBackup(to: OutputStream) = ZipOutputStream(to.buffered()).use { zip ->
        zip.putNextEntry(ZipEntry("drip-guide.json"))
        val text = stored()
        zip.write(text.toByteArray())
        for (p in photos.listFiles().orEmpty().filter { "\"${it.name}\"" in text }) {
            zip.putNextEntry(ZipEntry("photos/${p.name}"))
            p.inputStream().use { it.copyTo(zip) }
        }
    }

    /** 讀回備份，照片先放好，回傳紀錄和「有沒有照片讀不到」。1.0 版的備份只有 JSON，也收。 */
    private fun readBackup(from: InputStream): Pair<String, Boolean> = from.buffered().use { src ->
        src.mark(2)
        val zipped = src.read() == 'P'.code && src.read() == 'K'.code
        src.reset()
        if (!zipped) return@use src.readBytes().decodeToString() to false
        var json = ""
        var lost = false
        val zip = ZipInputStream(src)
        while (true) {
            val e = runCatching { zip.nextEntry }.getOrElse { lost = true; null } ?: break
            val name = e.name.removePrefix("photos/")
            if (e.name == "drip-guide.json") json = zip.readBytes().decodeToString()
            else if (PHOTO.matches(name) && !File(photos, name).exists()) runCatching {
                // 先寫暫存檔，完整了才改名，不留下壞照片
                val part = File.createTempFile("photo", null, cacheDir)
                try { part.outputStream().use { zip.copyTo(it) }; part.copyTo(File(photos, name)) } finally { part.delete() }
            }.onFailure { lost = true }
        }
        check(json.isNotEmpty())
        json to lost
    }

    /* ---------- 更新：看 GitHub 上最新的 Release ---------- */
    @Volatile private var apk: JSONObject? = null
    private val apkFile get() = File(File(cacheDir, "update").apply { mkdirs() }, "${apk?.optLong("id")}.apk")

    private fun open(url: String) = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 10_000
        readTimeout = 20_000
        setRequestProperty("User-Agent", "drip-guide")
    }

    private fun findRelease(ask: Boolean) = thread {
        runCatching {
            val c = open(LATEST)
            // 404 代表還沒有發布過任何版本
            if (c.responseCode != 200 && c.responseCode != 404) { if (ask) say("現在查不到，晚點再試。"); return@thread }
            val r = if (c.responseCode == 404) JSONObject() else JSONObject(c.inputStream.use { it.readBytes().decodeToString() })
            val files = r.optJSONArray("assets") ?: JSONArray()
            File(cacheDir, "update").listFiles()?.filter { it.lastModified() < System.currentTimeMillis() - 86_400_000 }?.forEach { it.delete() }
            apk = List(files.length()) { files.getJSONObject(it) }.firstOrNull { it.getString("name").endsWith(".apk") }
            val now = packageManager.getPackageInfo(packageName, 0).versionName
            JSONObject().put("v", if (apk == null) now else r.getString("tag_name")).put("now", now).put("notes", r.optString("body")).put("ask", ask)
        }.fold({ send("release", it.toString()) }, { if (ask) say("連不到網路，等一下再檢查。") })
    }

    /** 下載好就通知頁面，由頁面決定何時安裝，才不會打斷正在沖的咖啡。 */
    private fun fetchApk() = thread {
        runCatching {
            val a = apk!!
            val size = a.getLong("size")
            val to = apkFile
            synchronized(DOWNLOAD) { // 重開 App 又按一次更新時，等前一次下載完再用同一個檔
                if (to.length() != size) {
                    val part = File(to.path + ".part")
                    open(a.getString("browser_download_url")).inputStream.use { save(it, part, size) }
                    check(part.length() == size && part.renameTo(to))
                }
            }
        }.fold({ send("update", "{\"st\":\"ready\"}") }, { send("update", "{\"st\":\"fail\"}") })
    }

    private fun save(from: InputStream, to: File, size: Long) = to.outputStream().use { out ->
        val buf = ByteArray(64 * 1024)
        var done = 0L
        var shown = -1L
        while (true) {
            val n = from.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            done += n
            val pct = done * 100 / size
            if (pct != shown) { shown = pct; send("update", "{\"pct\":$pct}") }
        }
    }

    /** 交給手機的安裝畫面。簽章不同的檔案，系統會拒絕安裝。 */
    private fun openInstaller() {
        val uri = FileProvider.getUriForFile(this, "$packageName.files", apkFile)
        val ok = runCatching {
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        }.isSuccess
        send("update", if (ok) "{\"st\":\"open\"}" else "{\"st\":\"fail\"}")
    }

    /** 網頁呼叫的手機功能。這些方法跑在背景執行緒，碰畫面的要切回主執行緒。 */
    inner class Bridge {
        @JavascriptInterface
        fun load(): String = runCatching { stored() }.getOrDefault("{}")

        @JavascriptInterface
        fun save(text: String) = synchronized(file) {
            val out = file.startWrite()
            try { out.write(text.toByteArray()); file.finishWrite(out) } catch (e: java.io.IOException) { file.failWrite(out) }
        }

        @JavascriptInterface
        fun scanStart() = withCamera { ok ->
            if (ok) scanner.start() else send("scanError", JSONObject.quote("沒有相機權限，沒辦法掃描。請到手機設定裡允許，或自己填。"))
        }

        @JavascriptInterface
        fun snapStart(n: Int) = withCamera { ok ->
            if (ok) scanner.snapStart(n) else send("shot", "{\"n\":$n,\"off\":true,\"err\":\"沒有相機權限。請到手機設定裡允許，或選照片。\"}")
        }

        @JavascriptInterface fun snap(n: Int, l: Float, t: Float, r: Float, b: Float) = runOnUiThread { scanner.snap(n, RectF(l, t, r, b)) }
        @JavascriptInterface fun snapPick(n: Int) = runOnUiThread { snapNo = n; pickSnap.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }

        /** 把以前存的照片裁掉背景，另存一張新的 */
        @JavascriptInterface fun trim(n: Int, name: String) = runOnUiThread { scanner.trimOld(n) { check(PHOTO.matches(name)); File(photos, name).readBytes() } }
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

        /** 把這次掃描的照片存成檔案，回傳檔名；沒有照片回空字串。 */
        @JavascriptInterface
        fun savePhoto(): String = runCatching {
            scanner.takePhoto().orEmpty()
        }.getOrDefault("")

        /** 刪掉沒有紀錄用到、而且放超過一小時的照片。 */
        @JavascriptInterface
        fun keepPhotos(names: String) {
            val used = JSONArray(names).let { a -> List(a.length()) { a.getString(it) } }.toSet()
            val hourAgo = System.currentTimeMillis() - 3_600_000
            photos.listFiles()?.filter { it.name !in used && it.lastModified() < hourAgo }?.forEach { it.delete() }
        }

        @JavascriptInterface fun checkUpdate(ask: Boolean) { findRelease(ask) }
        @JavascriptInterface fun update() { fetchApk() }
        @JavascriptInterface fun install() = runOnUiThread { openInstaller() }

        @JavascriptInterface
        fun exportLogs() = runOnUiThread { saveTo.launch("濾掛紀錄-${LocalDate.now()}.zip") }

        @JavascriptInterface
        fun importLogs() = runOnUiThread { openFrom.launch(arrayOf("application/zip", "application/x-zip-compressed", "application/json", "text/*", "application/octet-stream")) }
    }
}
