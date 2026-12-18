package com.adhi.melalitube.mobile;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.util.Rational;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String HOME_URL = "https://m.youtube.com/";
    private static final String MOBILE_CHROME_UA =
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

    private FrameLayout rootContainer;
    private MelaliWebView webView;
    private View customFullscreenView;
    private WebChromeClient.CustomViewCallback customViewCallback;

    private String cachedUserscript;
    private final Map<String, String> assetDataUrlCache = new HashMap<>();

    private boolean backgroundPlayEnabled = true;
    private boolean autoPiPEnabled = true;
    private boolean isVideoPlaying = false;
    private String currentVideoTitle = "Melalitube";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        SharedPreferences prefs = getSharedPreferences("melalitube_native", MODE_PRIVATE);
        backgroundPlayEnabled = prefs.getBoolean("bg_play", true);
        autoPiPEnabled = prefs.getBoolean("auto_pip", true);
        AdBlockFilter.setEnabled(prefs.getBoolean("adblock", true));

        rootContainer = new FrameLayout(this);
        rootContainer.setBackgroundColor(Color.parseColor("#0F0F0F"));

        // Safe-area insets for Android 15+ edge-to-edge so status/nav bars never overlap YouTube UI
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            rootContainer.setOnApplyWindowInsetsListener((v, insets) -> {
                if (customFullscreenView != null || isInPictureInPictureMode()) {
                    v.setPadding(0, 0, 0, 0);
                } else {
                    android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                    v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                }
                return insets;
            });
        }

        webView = new MelaliWebView(this);
        webView.setBackgroundColor(Color.parseColor("#0F0F0F"));
        webView.setBackgroundPlayEnabled(backgroundPlayEnabled);
        rootContainer.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(rootContainer);

        setupWebView();
        cachedUserscript = loadAssetText("melali-mobile.js");

        String initialUrl = extractYouTubeUrl(getIntent());
        webView.loadUrl(initialUrl != null ? initialUrl : HOME_URL);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setUserAgentString(MOBILE_CHROME_UA);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new MelaliJsBridge(), "MelaliNative");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request != null && AdBlockFilter.shouldBlock(request.getUrl())) {
                    return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            new ByteArrayInputStream(new byte[0])
                    );
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return false;
                Uri uri = request.getUrl();
                String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";

                // Keep YouTube & Google Auth inside Melalitube WebView
                if (host.endsWith("youtube.com")
                        || host.equals("youtu.be")
                        || host.endsWith("google.com")
                        || host.endsWith("googleapis.com")
                        || host.endsWith("gstatic.com")) {
                    if (host.equals("www.youtube.com") || host.equals("youtube.com")) {
                        Uri mobileUri = uri.buildUpon().authority("m.youtube.com").build();
                        view.loadUrl(mobileUri.toString());
                        return true;
                    }
                    return false;
                }

                // External links open in system browser
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    return true;
                } catch (Exception e) {
                    return false;
                }
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (url != null && url.contains("youtube.com")) {
                    injectMelaliScript();
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url != null && url.contains("youtube.com")) {
                    injectMelaliScript();
                    webView.evaluateJavascript("window.__melaliEnsureUI && window.__melaliEnsureUI();", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customFullscreenView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customFullscreenView = view;
                customViewCallback = callback;
                rootContainer.addView(view, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                ));
                webView.setVisibility(View.GONE);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                setImmersiveMode(true);
            }

            @Override
            public void onHideCustomView() {
                if (customFullscreenView == null) return;
                setImmersiveMode(false);
                rootContainer.removeView(customFullscreenView);
                customFullscreenView = null;
                if (customViewCallback != null) {
                    customViewCallback.onCustomViewHidden();
                    customViewCallback = null;
                }
                webView.setVisibility(View.VISIBLE);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            }
        });
    }

    private void injectMelaliScript() {
        if (cachedUserscript != null && !cachedUserscript.isEmpty()) {
            webView.evaluateJavascript(cachedUserscript, null);
        }
    }

    private void setImmersiveMode(boolean immersive) {
        if (immersive) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowInsetsController ctrl = getWindow().getInsetsController();
                if (ctrl != null) {
                    ctrl.hide(WindowInsets.Type.systemBars());
                    ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
                rootContainer.setPadding(0, 0, 0, 0);
            } else {
                getWindow().getDecorView().setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                );
            }
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowInsetsController ctrl = getWindow().getInsetsController();
                if (ctrl != null) {
                    ctrl.show(WindowInsets.Type.systemBars());
                }
                rootContainer.requestApplyInsets();
            } else {
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
            }
        }
    }

    private void triggerPictureInPicture() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                PictureInPictureParams params = new PictureInPictureParams.Builder()
                        .setAspectRatio(new Rational(16, 9))
                        .build();
                enterPictureInPictureMode(params);
            } catch (Exception e) {
                Toast.makeText(this, "PiP tidak didukung di perangkat ini", Toast.LENGTH_SHORT).show();
            }
        }
    }

    @Override
    protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (autoPiPEnabled && isVideoPlaying && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            triggerPictureInPicture();
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean isInPiP, Configuration newConfig) {
        super.onPictureInPictureModeChanged(isInPiP, newConfig);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            rootContainer.requestApplyInsets();
        }
        webView.evaluateJavascript(
                "document.body && document.body.classList.toggle('melali-pip-active', " + isInPiP + ");",
                null
        );
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String url = extractYouTubeUrl(intent);
        if (url != null) {
            webView.loadUrl(url);
        }
    }

    private String extractYouTubeUrl(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return null;
        Uri data = intent.getData();
        if (data == null) return null;
        String host = data.getHost() != null ? data.getHost().toLowerCase() : "";
        if (host.equals("youtu.be")) {
            String videoId = data.getLastPathSegment();
            if (videoId != null && !videoId.isEmpty()) {
                return "https://m.youtube.com/watch?v=" + Uri.encode(videoId);
            }
        }
        if (host.contains("youtube.com")) {
            return data.buildUpon().authority("m.youtube.com").build().toString();
        }
        return null;
    }

    @Override
    public void onBackPressed() {
        if (customFullscreenView != null) {
            webView.getWebChromeClient().onHideCustomView();
            return;
        }
        webView.evaluateJavascript(
                "(function(){ return window.__melaliHandleBack ? window.__melaliHandleBack() : false; })()",
                value -> {
                    if ("true".equals(value)) return;
                    if (webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        super.onBackPressed();
                    }
                }
        );
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (backgroundPlayEnabled && isVideoPlaying) {
            BackgroundPlaybackService.startOrUpdate(this, currentVideoTitle);
        } else if (!backgroundPlayEnabled && !isInPictureInPictureMode()) {
            webView.onPause();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
    }

    @Override
    protected void onDestroy() {
        BackgroundPlaybackService.stop(this);
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }

    private String loadAssetText(String name) {
        try (InputStream is = getAssets().open(name);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) {
                bos.write(buf, 0, n);
            }
            return bos.toString(StandardCharsets.UTF_8.name());
        } catch (Exception e) {
            return "";
        }
    }

    private String loadAssetDataUrl(String name) {
        synchronized (assetDataUrlCache) {
            if (assetDataUrlCache.containsKey(name)) {
                return assetDataUrlCache.get(name);
            }
            try (InputStream is = getAssets().open(name);
                 ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = is.read(buf)) > 0) {
                    bos.write(buf, 0, n);
                }
                String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                String dataUrl = "data:image/png;base64," + b64;
                assetDataUrlCache.put(name, dataUrl);
                return dataUrl;
            } catch (Exception e) {
                return "";
            }
        }
    }

    public class MelaliJsBridge {
        @JavascriptInterface
        public void setAdBlockEnabled(boolean enabled) {
            AdBlockFilter.setEnabled(enabled);
            getSharedPreferences("melalitube_native", MODE_PRIVATE)
                    .edit().putBoolean("adblock", enabled).apply();
        }

        @JavascriptInterface
        public void setBackgroundPlayEnabled(boolean enabled) {
            backgroundPlayEnabled = enabled;
            getSharedPreferences("melalitube_native", MODE_PRIVATE)
                    .edit().putBoolean("bg_play", enabled).apply();
            runOnUiThread(() -> {
                webView.setBackgroundPlayEnabled(enabled);
                if (!enabled) BackgroundPlaybackService.stop(MainActivity.this);
            });
        }

        @JavascriptInterface
        public void setAutoPiPEnabled(boolean enabled) {
            autoPiPEnabled = enabled;
            getSharedPreferences("melalitube_native", MODE_PRIVATE)
                    .edit().putBoolean("auto_pip", enabled).apply();
        }

        @JavascriptInterface
        public void enterPiP() {
            runOnUiThread(MainActivity.this::triggerPictureInPicture);
        }

        @JavascriptInterface
        public void notifyPlaybackState(boolean playing, String title) {
            isVideoPlaying = playing;
            if (title != null && !title.trim().isEmpty()) {
                currentVideoTitle = title.trim();
            }
            if (!playing) {
                BackgroundPlaybackService.stop(MainActivity.this);
            }
        }

        @JavascriptInterface
        public String getAssetDataUrl(String filename) {
            if ("melalitube_logo.png".equals(filename) || "sad_youtube.png".equals(filename)) {
                return loadAssetDataUrl(filename);
            }
            return "";
        }

        @JavascriptInterface
        public void showNativeToast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public String getVersionName() {
            return "1.0.0";
        }
    }
}
