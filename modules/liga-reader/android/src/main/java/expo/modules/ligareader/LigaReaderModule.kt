package expo.modules.ligareader

import android.annotation.SuppressLint
import android.os.Build
import android.view.View
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads one page at a time in a browser that is on no screen. React Native mounts no view while the
 * app is behind another one, so a page that has to load by then cannot be one of its views.
 * It shares the cookies of the other browsers of the app, so a check the person passed there counts here.
 */
class LigaReaderModule : Module() {
  // Only touched on the main thread.
  private var web: WebView? = null

  override fun definition() = ModuleDefinition {
    Name("LigaReader")

    Events("onPage")

    // Loads a page, in place of the one before, and runs the script on it. What the script posts
    // comes as "onPage" with the id given here.
    AsyncFunction("open") { id: Int, url: String, script: String ->
      show(id, url, script)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("close") {
      drop()
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      val last = web
      web = null
      last?.post { last.destroy() }
    }
  }

  private fun drop() {
    web?.apply {
      stopLoading()
      destroy()
    }
    web = null
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun show(id: Int, url: String, script: String) {
    drop()
    val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
    val page = WebView(context)
    page.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      allowFileAccess = false
      allowContentAccess = false
      mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
    }
    CookieManager.getInstance().setAcceptThirdPartyCookies(page, true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Without this Android takes the page of an app out of sight as the first thing to close.
      page.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
    }
    page.addJavascriptInterface(Bridge(id), "ReactNativeWebView")
    page.webViewClient = object : WebViewClient() {
      // Only pages: a link to another app would open it over whatever the person is doing.
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        request.url.scheme != "https"

      override fun onPageFinished(view: WebView, url: String?) {
        view.evaluateJavascript(script, null)
      }

      // Android closed the page: without an answer here it would close the app too.
      override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        if (web === view) web = null
        view.destroy()
        return true
      }
    }
    // The size of a phone, so the page lays out as usual.
    val density = context.resources.displayMetrics.density
    val width = (360 * density).toInt()
    val height = (640 * density).toInt()
    page.measure(
      View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
      View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY)
    )
    page.layout(0, 0, width, height)
    web = page
    page.loadUrl(url)
  }

  /** Same name and method as in react-native-webview, so one script serves both. */
  private inner class Bridge(private val id: Int) {
    @JavascriptInterface
    fun postMessage(data: String) {
      sendEvent("onPage", mapOf("id" to id, "data" to data))
    }
  }
}
