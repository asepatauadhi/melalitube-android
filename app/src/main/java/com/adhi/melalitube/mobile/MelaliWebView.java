package com.adhi.melalitube.mobile;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.webkit.WebView;

public class MelaliWebView extends WebView {
    private boolean backgroundPlayEnabled = true;

    public MelaliWebView(Context context) {
        super(context);
    }

    public MelaliWebView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    public void setBackgroundPlayEnabled(boolean enabled) {
        this.backgroundPlayEnabled = enabled;
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        // Keep media playback alive when screen turns off or app moves to background
        if (backgroundPlayEnabled && visibility != View.VISIBLE) {
            super.onWindowVisibilityChanged(View.VISIBLE);
        } else {
            super.onWindowVisibilityChanged(visibility);
        }
    }
}
