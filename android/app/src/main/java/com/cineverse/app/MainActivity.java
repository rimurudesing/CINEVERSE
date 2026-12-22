package com.cineverse.app;

import android.app.UiModeManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;

public class MainActivity extends BridgeActivity {
    private long lastBackPressTime = 0;
    private boolean isTVDevice = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            // 1. Mantener pantalla encendida + Aceleración Hardware explícita
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            window.setFlags(
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED
            );

            // 2. Barras del sistema oscuras (#07070a) para inmersión total en móviles
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                window.setStatusBarColor(Color.parseColor("#07070A"));
                window.setNavigationBarColor(Color.parseColor("#07070A"));
            }

            // 3. Detección de Android TV / Fire TV / TV Box
            UiModeManager uiModeManager = (UiModeManager) getSystemService(UI_MODE_SERVICE);
            isTVDevice = (uiModeManager != null && uiModeManager.getCurrentModeType() == Configuration.UI_MODE_TYPE_TELEVISION)
                    || getPackageManager().hasSystemFeature("android.software.leanback")
                    || getPackageManager().hasSystemFeature("android.hardware.type.television")
                    || (Build.MANUFACTURER != null && Build.MANUFACTURER.toLowerCase().contains("amazon"));

            if (isTVDevice) {
                enableImmersiveTVMode();
            }

            // 4. Optimización profunda del WebView (LAYER_TYPE_NONE evita saturar VRAM en TVs)
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.setBackgroundColor(Color.parseColor("#07070A"));
                webView.setLayerType(View.LAYER_TYPE_NONE, null);
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

                WebSettings settings = webView.getSettings();
                settings.setRenderPriority(WebSettings.RenderPriority.HIGH);
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setMediaPlaybackRequiresUserGesture(false);
                settings.setSupportZoom(false);
                settings.setBuiltInZoomControls(false);
                settings.setDisplayZoomControls(false);
                settings.setUseWideViewPort(true);
                settings.setLoadWithOverviewMode(true);
                settings.setCacheMode(WebSettings.LOAD_DEFAULT);
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
                settings.setJavaScriptCanOpenWindowsAutomatically(false);
                settings.setSupportMultipleWindows(false);

                // Limpiar '; wv' del User-Agent para compatibilidad total con servidores de video
                String currentUA = settings.getUserAgentString().replace("; wv)", ")").replace("; wv;", ";");
                if (isTVDevice) {
                    settings.setUserAgentString(currentUA + " CineVerseTV");
                } else {
                    settings.setUserAgentString(currentUA + " CineVerseAPK");
                }

                // Bloqueador nativo de ads/popups/trackers y redirecciones en embeds externos
                webView.setWebViewClient(new BridgeWebViewClient(getBridge()) {
                    private final String[] BLOCKED_HOSTS = new String[] {
                        "doubleclick.net", "googlesyndication.com", "adservice.google.",
                        "google-analytics.com", "googletagmanager.com", "facebook.net",
                        "popads.net", "popcash.net", "propellerads.com", "adsterra.com",
                        "effectivecpmnetwork.com", "effectivegatecpm.com", "highperformanceformat.com",
                        "profitableratecpm.com", "topcreativeformat.com", "adcreative",
                        "acscdn.com", "onclickads.net", "onclickperformance.com", "exoclick.com",
                        "juicyads.com", "histats.com", "mc.yandex.ru", "clarity.ms", "hotjar.com",
                        "taboola.com", "outbrain.com", "mgid.com", "adskeeper.com",
                        "trafficjunky.net", "adnium.com", "admaven.com", "monetag.com",
                        "tsyndicate.com", "realsrv.com", "wpadmngr.com", "magsrv.com",
                        "a-ads.com", "adsco.re", "alwingulla.com", "pushame.com",
                        "dolohen.com", "iqoption", "1xbet", "bet365", "caliente.mx",
                        "chaturbate", "stripchat", "bongacams", "livejasmin", "onlyfans"
                    };

                    private boolean isBlockedUrl(String url) {
                        if (url == null || url.isEmpty()) return false;
                        String lower = url.toLowerCase();
                        for (String host : BLOCKED_HOSTS) {
                            if (lower.contains(host)) return true;
                        }
                        return false;
                    }

                    private boolean isAllowedTopNavigation(String url) {
                        if (url == null) return false;
                        String lower = url.toLowerCase();
                        return lower.startsWith("https://localhost")
                            || lower.startsWith("http://localhost")
                            || lower.startsWith("https://127.0.0.1")
                            || lower.startsWith("http://127.0.0.1")
                            || lower.contains("cineverse-7u5.pages.dev")
                            || lower.contains("supabase.co")
                            || lower.contains("accounts.google.com")
                            || lower.contains("checkout.stripe.com")
                            || lower.contains("ko-fi.com")
                            || lower.contains("paypal.me");
                    }

                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        try {
                            String url = request.getUrl() != null ? request.getUrl().toString() : "";
                            if (!url.startsWith("https://localhost") && !url.startsWith("http://localhost")) {
                                if (isBlockedUrl(url)) {
                                    return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
                                }
                            }
                        } catch (Exception ignored) {}
                        return super.shouldInterceptRequest(view, request);
                    }

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                        try {
                            String url = request.getUrl() != null ? request.getUrl().toString() : "";
                            String lower = url.toLowerCase();
                            // Bloquear esquemas externos abusivos (intent://, market://, etc.) y dominios de anuncios
                            if (lower.startsWith("intent:") || lower.startsWith("market:") || isBlockedUrl(lower)) {
                                return true;
                            }
                            // Si el iframe intenta redirigir la ventana principal fuera de CineVerse, bloquearlo
                            if (request.isForMainFrame() && !isAllowedTopNavigation(lower)) {
                                return true;
                            }
                        } catch (Exception ignored) {}
                        return super.shouldOverrideUrlLoading(view, request);
                    }
                });

                // Bridge nativo para tocar el reproductor desde control remoto TV
                webView.addJavascriptInterface(new CineVerseNativeBridge(webView), "CineVerseNative");

                if (isTVDevice) {
                    webView.setFocusable(true);
                    webView.setFocusableInTouchMode(true);
                    webView.requestFocus();
                }
            }

            // 5. Manejo inteligente del botón físico Atrás (móvil y control remoto TV)
            getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    WebView webView = getBridge().getWebView();
                    if (webView != null) {
                        String currentUrl = webView.getUrl();
                        boolean isHomePage = currentUrl == null
                                || currentUrl.endsWith("/index.html")
                                || currentUrl.endsWith("localhost/")
                                || currentUrl.endsWith("localhost");

                        webView.evaluateJavascript(
                            "(function(){ " +
                            "  if(window.__cvHandleNativeBack && window.__cvHandleNativeBack()) return 'handled'; " +
                            "  return 'pass'; " +
                            "})()",
                            result -> {
                                if (result != null && result.contains("handled")) {
                                    return;
                                }
                                if (!isHomePage && webView.canGoBack()) {
                                    webView.goBack();
                                } else {
                                    long now = System.currentTimeMillis();
                                    if (now - lastBackPressTime < 2200) {
                                        finish();
                                    } else {
                                        lastBackPressTime = now;
                                        Toast.makeText(
                                            MainActivity.this,
                                            "Presiona atrás de nuevo para salir de CineVerse",
                                            Toast.LENGTH_SHORT
                                        ).show();
                                    }
                                }
                            }
                        );
                    } else {
                        finish();
                    }
                }
            });
        } catch (Exception e) {
            // Silencioso para máxima estabilidad
        }
    }

    private class CineVerseNativeBridge {
        private final WebView webView;

        CineVerseNativeBridge(WebView webView) {
            this.webView = webView;
        }

        @JavascriptInterface
        public void tapAtRatio(final float xRatio, final float yRatio) {
            runOnUiThread(() -> {
                try {
                    int w = webView.getWidth();
                    int h = webView.getHeight();
                    if (w <= 0 || h <= 0) return;

                    float x = w * xRatio;
                    float y = h * yRatio;
                    long downTime = SystemClock.uptimeMillis();

                    MotionEvent down = MotionEvent.obtain(downTime, downTime, MotionEvent.ACTION_DOWN, x, y, 0);
                    down.setSource(InputDevice.SOURCE_TOUCHSCREEN);
                    MotionEvent up = MotionEvent.obtain(downTime, downTime + 55, MotionEvent.ACTION_UP, x, y, 0);
                    up.setSource(InputDevice.SOURCE_TOUCHSCREEN);
                    webView.dispatchTouchEvent(down);
                    webView.dispatchTouchEvent(up);
                    down.recycle();
                    up.recycle();
                } catch (Exception ignored) {}
            });
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && isTVDevice) {
            enableImmersiveTVMode();
        }
    }

    private void enableImmersiveTVMode() {
        try {
            View decorView = getWindow().getDecorView();
            decorView.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
        } catch (Exception ignored) {}
    }
}
