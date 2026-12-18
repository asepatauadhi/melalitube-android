package com.adhi.melalitube.mobile;

import android.net.Uri;
import java.util.Locale;

public final class AdBlockFilter {
    private static volatile boolean enabled = true;

    private static final String[] BLOCKED_HOSTS = new String[] {
        "doubleclick.net",
        "googlesyndication.com",
        "googleadservices.com",
        "adservice.google.com",
        "pagead2.googlesyndication.com",
        "ads.youtube.com",
        "static.doubleclick.net",
        "googleads.g.doubleclick.net",
        "pubads.g.doubleclick.net",
        "tpc.googlesyndication.com",
        "s0.2mdn.net"
    };

    private static final String[] BLOCKED_PATH_SEGMENTS = new String[] {
        "/pagead/",
        "/api/stats/ads",
        "/api/stats/atr",
        "/ptracking",
        "/get_midroll_info",
        "/youtubei/v1/log_event",
        "/generate_204?ad"
    };

    private AdBlockFilter() {}

    public static void setEnabled(boolean value) {
        enabled = value;
    }

    public static boolean isEnabled() {
        return enabled;
    }

    public static boolean shouldBlock(Uri uri) {
        if (!enabled || uri == null) return false;
        String host = uri.getHost();
        if (host == null) return false;
        String lowerHost = host.toLowerCase(Locale.US);

        for (String blocked : BLOCKED_HOSTS) {
            if (lowerHost.equals(blocked) || lowerHost.endsWith("." + blocked)) {
                return true;
            }
        }

        String fullUrl = uri.toString().toLowerCase(Locale.US);
        for (String seg : BLOCKED_PATH_SEGMENTS) {
            if (fullUrl.contains(seg)) {
                return true;
            }
        }

        // Block googlevideo ad playback URLs (ctier=L / oad= / adformat=)
        if (lowerHost.endsWith("googlevideo.com")
                && (fullUrl.contains("&oad=") || fullUrl.contains("&adformat=") || fullUrl.contains("ctier=l"))) {
            return true;
        }

        return false;
    }
}
