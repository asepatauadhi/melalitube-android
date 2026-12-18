(function () {
  'use strict';
  if (window.__MELALI_MOBILE_INIT__) return;
  window.__MELALI_MOBILE_INIT__ = true;

  const CFG_KEY = 'melalitube_mobile_cfg_v1';
  const DEFAULT_CFG = {
    enableAdBlock: true,
    enableBackgroundPlay: true,
    enableAutoPiP: true,
    enableNonStopPlay: true,
    enableHidePremiumUpsells: true,
    enableSponsorBlock: true,
    enableSponsorBlockToasts: true,
    sbSponsor: true,
    sbIntro: true,
    sbOutro: true,
    sbSelfpromo: true,
    sbInteraction: true,
    sbPreview: true,
    sbFiller: false,
    sbMusicOfftopic: true,
    sbHighlight: true,
    enableDeArrow: true,
    playbackSpeed: 1,
    enableIosAnimations: true,
    enableStartupLogin: true,
    hideShorts: false,
    hideEndScreen: false,
    enablePlayerBar: true
  };

  let cfg = Object.assign({}, DEFAULT_CFG);
  try {
    const saved = JSON.parse(localStorage.getItem(CFG_KEY) || '{}');
    if (saved && typeof saved === 'object') cfg = Object.assign({}, DEFAULT_CFG, saved);
  } catch (e) {}

  function saveCfg() {
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {}
    syncNativeConfig();
    applyBodyClasses();
  }

  function syncNativeConfig() {
    try {
      if (window.MelaliNative) {
        window.MelaliNative.setAdBlockEnabled(!!cfg.enableAdBlock);
        window.MelaliNative.setBackgroundPlayEnabled(!!cfg.enableBackgroundPlay);
        window.MelaliNative.setAutoPiPEnabled(!!cfg.enableAutoPiP);
      }
    } catch (e) {}
  }

  function getAssetUrl(name, fallbackCdn) {
    try {
      if (window.MelaliNative && window.MelaliNative.getAssetDataUrl) {
        const u = window.MelaliNative.getAssetDataUrl(name);
        if (u && u.startsWith('data:')) return u;
      }
    } catch (e) {}
    return fallbackCdn;
  }

  const MELALI_LOGO_SRC = () =>
    getAssetUrl('melalitube_logo.png', 'https://cdn.jsdelivr.net/gh/asepatauadhi/melalitube@v2.0.7/assets/melalitube-settings-logo.png');
  const SAD_YT_LOGO_SRC = () =>
    getAssetUrl('sad_youtube.png', 'https://cdn.jsdelivr.net/gh/asepatauadhi/melalitube@v2.0.7/assets/sad-youtube-logo.png');

  // =========================================================================
  // 1. Background Playback (Visibility Override)
  // =========================================================================
  try {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: function () { return cfg.enableBackgroundPlay ? false : false; }
    });
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: function () { return cfg.enableBackgroundPlay ? 'visible' : 'visible'; }
    });
    const blockVis = function (ev) {
      if (cfg.enableBackgroundPlay) {
        ev.stopImmediatePropagation();
      }
    };
    window.addEventListener('visibilitychange', blockVis, true);
    document.addEventListener('visibilitychange', blockVis, true);
    window.addEventListener('webkitvisibilitychange', blockVis, true);
    window.addEventListener('pagehide', blockVis, true);
  } catch (e) {}

  // =========================================================================
  // 2. JSON AdBlock + Premium Upsell Blocker + Non-Stop Playback
  // =========================================================================
  function stripAdsAndUpsells(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 8) return obj;
    if (Array.isArray(obj)) {
      for (let i = obj.length - 1; i >= 0; i--) {
        const it = obj[i];
        if (!it || typeof it !== 'object') continue;
        if (cfg.enableAdBlock && (
          it.adSlotRenderer ||
          it.promotedSparklesWebRenderer ||
          it.compactPromotedVideoRenderer ||
          it.inFeedAdLayoutRenderer ||
          it.displayAdRenderer ||
          it.statementBannerRenderer ||
          it.command?.reelWatchEndpoint?.adClientParams?.isAd
        )) {
          obj.splice(i, 1);
          continue;
        }
        if (cfg.enableHidePremiumUpsells && (
          it.mealbarPromoRenderer ||
          it.upsellDialogRenderer ||
          it.interstitialPromoRenderer ||
          it.unlimitedOfferModuleRenderer
        )) {
          obj.splice(i, 1);
          continue;
        }
        if (cfg.hideShorts && (it.reelShelfRenderer || it.richShelfRenderer?.isShorts)) {
          obj.splice(i, 1);
          continue;
        }
        stripAdsAndUpsells(it, depth + 1);
      }
      return obj;
    }

    if (cfg.enableAdBlock) {
      if (obj.adPlacements) obj.adPlacements = [];
      if (obj.playerAds) obj.playerAds = [];
      if (obj.adSlots) obj.adSlots = [];
      if (obj.adBreakHeartbeatParams) delete obj.adBreakHeartbeatParams;
    }
    if (cfg.enableNonStopPlay && Array.isArray(obj.messages)) {
      obj.messages = obj.messages.filter(function (m) { return !(m && m.youThereRenderer); });
    }
    if (cfg.enableHidePremiumUpsells) {
      if (obj.overlay && (obj.overlay.upsellDialogRenderer || obj.overlay.mealbarPromoRenderer || obj.overlay.interstitialPromoRenderer)) {
        obj.overlay = null;
      }
    }

    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === 'streamingData' || k === 'formats' || k === 'adaptiveFormats' || k === 'thumbnails' || k === 'trackingParams') continue;
      const v = obj[k];
      if (v && typeof v === 'object') stripAdsAndUpsells(v, depth + 1);
    }
    return obj;
  }

  try {
    const origParse = JSON.parse;
    JSON.parse = function () {
      const res = origParse.apply(this, arguments);
      try { return stripAdsAndUpsells(res, 0); } catch (e) { return res; }
    };
  } catch (e) {}

  try {
    if (window.Response && Response.prototype && Response.prototype.json) {
      const origRespJson = Response.prototype.json;
      Response.prototype.json = function () {
        return origRespJson.apply(this, arguments).then(function (data) {
          try { return stripAdsAndUpsells(data, 0); } catch (e) { return data; }
        });
      };
    }
  } catch (e) {}

  // =========================================================================
  // 3. CSS Styles (Apple iOS Smooth Curves, Modern Login Screen, Settings Sheet)
  // =========================================================================
  const CSS_TEXT = `
    :root {
      --melali-ios-spring: cubic-bezier(0.32, 0.72, 0, 1);
      --melali-red: #FF1428;
    }

    /* Non-destructive iOS super-smooth easing across YouTube Android UI */
    body.melali-ios-motion *,
    body.melali-ios-motion *::before,
    body.melali-ios-motion *::after {
      transition-timing-function: var(--melali-ios-spring) !important;
    }
    body.melali-ios-motion video {
      transition: none !important;
      animation: none !important;
    }

    /* Hide ad slots & optional Shorts / Endscreens */
    body.melali-adblock ytm-promoted-sparkles-web-renderer,
    body.melali-adblock ytm-promoted-video-renderer,
    body.melali-adblock ytm-companion-ad-renderer,
    body.melali-adblock .ad-created,
    body.melali-adblock .ytp-ad-module,
    body.melali-adblock .video-ads,
    body.melali-adblock ytm-mealbar-promo-renderer {
      display: none !important;
    }

    body.melali-hide-shorts ytm-reel-shelf-renderer,
    body.melali-hide-shorts ytm-pivot-bar-item-renderer:has(.pivot-shorts),
    body.melali-hide-shorts a[href^="/shorts"] {
      display: none !important;
    }

    body.melali-hide-endscreen .ytp-ce-element,
    body.melali-hide-endscreen .ytm-autonav-endscreen-countdown-overlay {
      display: none !important;
    }

    /* Picture-in-Picture clean video framing */
    body.melali-pip-active #melali-header-btn,
    body.melali-pip-active #melali-player-bar,
    body.melali-pip-active #melali-sheet-backdrop,
    body.melali-pip-active #melali-startup-login,
    body.melali-pip-active #melali-toast,
    body.melali-pip-active #melali-jump-ahead {
      display: none !important;
    }

    /* Header Melalitube Settings Button */
    #melali-header-btn {
      position: fixed;
      top: 8px;
      right: 92px;
      z-index: 9990;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: rgba(18, 18, 24, 0.88);
      border: 1.5px solid rgba(255, 25, 45, 0.55);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
      cursor: pointer;
      transition: transform 220ms var(--melali-ios-spring), opacity 220ms ease;
    }
    #melali-header-btn:active {
      transform: scale(0.9);
    }
    #melali-header-btn img {
      width: 24px;
      height: 24px;
      object-fit: contain;
      pointer-events: none;
    }

    /* Watch-page Quick Premium Bar (Speed, PiP, Settings) */
    #melali-player-bar {
      position: fixed;
      right: 12px;
      bottom: 66px;
      z-index: 9985;
      display: none;
      align-items: center;
      gap: 6px;
      padding: 5px 8px;
      border-radius: 999px;
      background: rgba(14, 15, 22, 0.86);
      border: 1px solid rgba(255, 255, 255, 0.14);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    }
    #melali-player-bar.visible {
      display: flex;
    }
    .melali-mini-btn {
      border: none;
      background: rgba(255, 255, 255, 0.1);
      color: #ffffff;
      font-family: Roboto, system-ui, sans-serif;
      font-size: 12px;
      font-weight: 700;
      padding: 6px 10px;
      border-radius: 999px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .melali-mini-btn.accent {
      background: rgba(255, 20, 40, 0.9);
    }

    /* Jump Ahead Floating Pill */
    #melali-jump-ahead {
      position: fixed;
      left: 14px;
      bottom: 68px;
      z-index: 9986;
      display: none;
      border: 1px solid rgba(255, 45, 70, 0.65);
      background: rgba(16, 16, 24, 0.92);
      color: #ffffff;
      font-family: Roboto, system-ui, sans-serif;
      font-size: 12px;
      font-weight: 700;
      padding: 8px 14px;
      border-radius: 999px;
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.55);
      cursor: pointer;
    }

    /* Toast Notification */
    #melali-toast {
      position: fixed;
      left: 50%;
      bottom: 84px;
      transform: translate3d(-50%, 16px, 0);
      opacity: 0;
      pointer-events: none;
      z-index: 10050;
      background: rgba(16, 17, 26, 0.94);
      color: #ffffff;
      border: 1px solid rgba(255, 30, 56, 0.5);
      border-radius: 999px;
      padding: 9px 18px;
      font-family: Roboto, system-ui, sans-serif;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55);
      transition: transform 280ms var(--melali-ios-spring), opacity 240ms ease;
      max-width: 86vw;
      text-align: center;
    }
    #melali-toast.show {
      opacity: 1;
      transform: translate3d(-50%, 0, 0);
    }

    /* Modern Startup Login Screen ("nyen kel melali jani?" + 36 scattered "Adhi") */
    #melali-startup-login {
      position: fixed;
      inset: 0;
      z-index: 10020;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background:
        radial-gradient(circle at 18% 20%, rgba(229, 9, 20, 0.28) 0%, rgba(229, 9, 20, 0) 48%),
        radial-gradient(circle at 82% 78%, rgba(255, 45, 85, 0.22) 0%, rgba(255, 45, 85, 0) 50%),
        radial-gradient(circle at 78% 18%, rgba(37, 99, 235, 0.16) 0%, rgba(37, 99, 235, 0) 44%),
        linear-gradient(135deg, #06070c 0%, #0b0e18 48%, #15080f 100%);
      font-family: Roboto, system-ui, -apple-system, sans-serif;
      color: #ffffff;
      transition: opacity 320ms var(--melali-ios-spring), transform 320ms var(--melali-ios-spring);
    }
    #melali-startup-login.hiding {
      opacity: 0;
      transform: scale(1.03);
      pointer-events: none;
    }
    .melali-login-grid {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
      background-size: 42px 42px;
    }
    .melali-adhi-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      user-select: none;
    }
    .melali-adhi-item {
      position: absolute;
      white-space: nowrap;
      line-height: 1;
      letter-spacing: 0.05em;
      transform: translate3d(-50%, -50%, 0) rotate(var(--r, 0deg));
      animation: melaliMobFloat 8s cubic-bezier(0.32, 0.72, 0, 1) infinite alternate;
    }
    .melali-adhi-solid { color: #ffffff; }
    .melali-adhi-outline { color: transparent; -webkit-text-stroke: 1.2px rgba(255, 255, 255, 0.85); }
    .melali-adhi-crimson { color: #ff2e43; }

    @keyframes melaliMobFloat {
      0% { transform: translate3d(-50%, -50%, 0) rotate(var(--r, 0deg)) translateY(0); }
      100% { transform: translate3d(-50%, -50%, 0) rotate(var(--r, 0deg)) translateY(-8px); }
    }

    .melali-login-card {
      position: relative;
      z-index: 2;
      width: 100%;
      max-width: 360px;
      background: rgba(15, 16, 26, 0.84);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 26px;
      padding: 28px 22px 24px;
      text-align: center;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
    }
    .melali-login-logo {
      width: 82px;
      height: 82px;
      object-fit: contain;
      margin: 0 auto 12px;
      display: block;
    }
    .melali-login-brand {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #ff3b52;
      margin-bottom: 6px;
    }
    .melali-login-title {
      font-size: 26px;
      font-weight: 900;
      line-height: 1.2;
      margin: 0 0 8px;
      color: #ffffff;
      text-shadow: 0 4px 20px rgba(255, 20, 40, 0.35);
    }
    .melali-login-sub {
      font-size: 13px;
      color: rgba(255, 255, 255, 0.72);
      margin: 0 0 22px;
    }
    .melali-btn-primary {
      width: 100%;
      border: none;
      border-radius: 14px;
      padding: 14px 16px;
      font-size: 15px;
      font-weight: 800;
      color: #ffffff;
      background: linear-gradient(135deg, #ff1428 0%, #d90429 100%);
      box-shadow: 0 8px 22px rgba(255, 20, 40, 0.38);
      margin-bottom: 10px;
      cursor: pointer;
    }
    .melali-btn-secondary {
      width: 100%;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 14px;
      padding: 13px 16px;
      font-size: 14px;
      font-weight: 700;
      color: #ffffff;
      background: rgba(255, 255, 255, 0.08);
      margin-bottom: 10px;
      cursor: pointer;
    }
    .melali-btn-ghost {
      width: 100%;
      border: none;
      background: transparent;
      color: rgba(255, 255, 255, 0.72);
      font-size: 13px;
      font-weight: 600;
      padding: 8px;
      cursor: pointer;
    }
    .melali-login-credit {
      position: absolute;
      bottom: 20px;
      z-index: 2;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 14px;
      border-radius: 999px;
      background: rgba(16, 17, 26, 0.8);
      border: 1px solid rgba(255, 45, 68, 0.4);
      font-size: 12px;
      color: rgba(255, 255, 255, 0.86);
    }
    .melali-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #ff1e38;
    }

    /* Melalitube Settings iOS Bottom Sheet */
    #melali-sheet-backdrop {
      position: fixed;
      inset: 0;
      z-index: 10040;
      background: rgba(0, 0, 0, 0.62);
      display: none;
      align-items: flex-end;
      justify-content: center;
      font-family: Roboto, system-ui, -apple-system, sans-serif;
    }
    #melali-sheet-backdrop.open {
      display: flex;
    }
    #melali-sheet {
      width: 100%;
      max-width: 520px;
      max-height: 86vh;
      background: #12131c;
      color: #ffffff;
      border-top-left-radius: 24px;
      border-top-right-radius: 24px;
      border-top: 1px solid rgba(255, 255, 255, 0.14);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 -16px 48px rgba(0, 0, 0, 0.65);
      animation: melaliSheetUp 280ms var(--melali-ios-spring) both;
    }
    @keyframes melaliSheetUp {
      0% { opacity: 0; transform: translate3d(0, 48px, 0); }
      100% { opacity: 1; transform: translate3d(0, 0, 0); }
    }
    .melali-sheet-header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px 18px 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.09);
      background: linear-gradient(135deg, rgba(255, 20, 40, 0.14), rgba(18, 19, 28, 0.95));
    }
    .melali-sheet-header img {
      width: 44px;
      height: 44px;
      object-fit: contain;
    }
    .melali-sheet-htext { flex: 1; }
    .melali-sheet-title { font-size: 17px; font-weight: 800; }
    .melali-sheet-sub { font-size: 12px; color: rgba(255, 255, 255, 0.72); margin-top: 2px; }
    .melali-sheet-close {
      border: none;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.12);
      color: #ffffff;
      font-size: 18px;
      font-weight: 700;
      cursor: pointer;
    }
    .melali-sheet-body {
      overflow-y: auto;
      padding: 14px 16px 28px;
      -webkit-overflow-scrolling: touch;
    }
    .melali-sec-title {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #ff4458;
      margin: 16px 4px 8px;
    }
    .melali-sec-title:first-child { margin-top: 2px; }
    .melali-roast-banner {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 16px;
      background: rgba(255, 30, 56, 0.12);
      border: 1px solid rgba(255, 45, 70, 0.3);
      margin-bottom: 10px;
    }
    .melali-roast-banner img {
      width: 52px;
      height: 40px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .melali-roast-text {
      font-size: 13px;
      font-weight: 700;
      line-height: 1.35;
      color: #ffffff;
    }
    .melali-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.05);
      margin-bottom: 8px;
      cursor: pointer;
    }
    .melali-row-text { flex: 1; }
    .melali-row-title { font-size: 14px; font-weight: 700; color: #ffffff; }
    .melali-row-desc { font-size: 11.5px; color: rgba(255, 255, 255, 0.62); margin-top: 2px; }
    .melali-switch {
      width: 44px;
      height: 26px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.22);
      position: relative;
      flex-shrink: 0;
      transition: background-color 220ms var(--melali-ios-spring);
    }
    .melali-switch.on {
      background: #ff1e38;
    }
    .melali-switch::after {
      content: '';
      position: absolute;
      top: 3px;
      left: 3px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #ffffff;
      transition: transform 220ms var(--melali-ios-spring);
    }
    .melali-switch.on::after {
      transform: translate3d(18px, 0, 0);
    }
    .melali-speed-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 10px;
    }
    .melali-speed-chip {
      border: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.07);
      color: #ffffff;
      border-radius: 999px;
      padding: 7px 12px;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .melali-speed-chip.active {
      background: #ff1e38;
      border-color: #ff1e38;
    }
    .melali-sad-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .melali-sad-badge img {
      width: 30px;
      height: 22px;
      object-fit: contain;
      vertical-align: middle;
    }
  `;

  function injectCss() {
    if (document.getElementById('melali-mobile-css')) return;
    if (!document.head) return setTimeout(injectCss, 60);
    const st = document.createElement('style');
    st.id = 'melali-mobile-css';
    st.textContent = CSS_TEXT;
    document.head.appendChild(st);
  }

  function applyBodyClasses() {
    if (!document.body) return;
    document.body.classList.toggle('melali-ios-motion', !!cfg.enableIosAnimations);
    document.body.classList.toggle('melali-adblock', !!cfg.enableAdBlock);
    document.body.classList.toggle('melali-hide-shorts', !!cfg.hideShorts);
    document.body.classList.toggle('melali-hide-endscreen', !!cfg.hideEndScreen);
  }

  // =========================================================================
  // 4. Toast Helper
  // =========================================================================
  let toastTimer = null;
  function showMelaliToast(msg) {
    if (!document.body) return;
    let el = document.getElementById('melali-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'melali-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('show');
    }, 2400);
  }

  // =========================================================================
  // 5. Modern Startup Login Screen ("nyen kel melali jani?" + 36 "Adhi")
  // =========================================================================
  const ADHI_NODES = [
    { x: 6,  y: 5,  s: 1.8, r: -18, t: 'outline', w: 800, o: 0.16, d: 0.0 },
    { x: 26, y: 9,  s: 1.1, r: 14,  t: 'solid',   w: 600, o: 0.11, d: 1.1 },
    { x: 48, y: 4,  s: 2.2, r: -8,  t: 'crimson', w: 900, o: 0.17, d: 2.2 },
    { x: 74, y: 7,  s: 1.3, r: 21,  t: 'solid',   w: 700, o: 0.10, d: 0.6 },
    { x: 92, y: 11, s: 2.0, r: -15, t: 'outline', w: 800, o: 0.16, d: 2.9 },
    { x: 14, y: 19, s: 1.4, r: 16,  t: 'crimson', w: 700, o: 0.15, d: 1.6 },
    { x: 38, y: 17, s: 2.5, r: -22, t: 'outline', w: 900, o: 0.13, d: 0.4 },
    { x: 64, y: 18, s: 1.2, r: 11,  t: 'solid',   w: 600, o: 0.10, d: 3.2 },
    { x: 86, y: 22, s: 1.7, r: -12, t: 'solid',   w: 800, o: 0.11, d: 1.3 },
    { x: 7,  y: 32, s: 2.3, r: -14, t: 'solid',   w: 900, o: 0.10, d: 2.5 },
    { x: 28, y: 31, s: 1.3, r: 19,  t: 'outline', w: 700, o: 0.15, d: 0.8 },
    { x: 54, y: 29, s: 1.8, r: -24, t: 'crimson', w: 800, o: 0.14, d: 1.9 },
    { x: 80, y: 34, s: 2.4, r: 9,   t: 'outline', w: 900, o: 0.12, d: 3.1 },
    { x: 95, y: 38, s: 1.2, r: -19, t: 'solid',   w: 600, o: 0.10, d: 1.0 },
    { x: 10, y: 47, s: 1.6, r: 22,  t: 'crimson', w: 800, o: 0.15, d: 2.1 },
    { x: 32, y: 45, s: 2.1, r: -11, t: 'outline', w: 800, o: 0.14, d: 0.5 },
    { x: 66, y: 46, s: 1.5, r: 15,  t: 'solid',   w: 700, o: 0.10, d: 2.7 },
    { x: 90, y: 50, s: 2.2, r: -16, t: 'crimson', w: 900, o: 0.16, d: 1.4 },
    { x: 5,  y: 60, s: 2.0, r: 13,  t: 'outline', w: 800, o: 0.15, d: 3.0 },
    { x: 22, y: 63, s: 1.2, r: -20, t: 'solid',   w: 600, o: 0.10, d: 0.7 },
    { x: 46, y: 61, s: 2.4, r: 10,  t: 'solid',   w: 900, o: 0.09, d: 2.0 },
    { x: 72, y: 64, s: 1.5, r: -17, t: 'crimson', w: 700, o: 0.15, d: 1.5 },
    { x: 92, y: 62, s: 1.9, r: 18,  t: 'outline', w: 800, o: 0.14, d: 3.3 },
    { x: 11, y: 74, s: 2.2, r: -19, t: 'crimson', w: 800, o: 0.16, d: 1.8 },
    { x: 34, y: 76, s: 1.6, r: 14,  t: 'outline', w: 700, o: 0.14, d: 2.9 },
    { x: 58, y: 74, s: 1.2, r: -10, t: 'solid',   w: 600, o: 0.10, d: 0.9 },
    { x: 82, y: 77, s: 2.3, r: 16,  t: 'crimson', w: 900, o: 0.14, d: 2.4 },
    { x: 7,  y: 86, s: 1.4, r: 11,  t: 'solid',   w: 700, o: 0.11, d: 1.2 },
    { x: 26, y: 88, s: 2.1, r: -15, t: 'outline', w: 800, o: 0.15, d: 0.3 },
    { x: 48, y: 85, s: 1.7, r: 20,  t: 'solid',   w: 800, o: 0.10, d: 2.6 },
    { x: 70, y: 88, s: 1.3, r: -22, t: 'crimson', w: 700, o: 0.15, d: 1.7 },
    { x: 90, y: 86, s: 2.0, r: 12,  t: 'outline', w: 800, o: 0.14, d: 3.4 },
    { x: 16, y: 95, s: 1.5, r: -13, t: 'solid',   w: 600, o: 0.11, d: 2.2 },
    { x: 40, y: 95, s: 1.9, r: 8,   t: 'crimson', w: 800, o: 0.14, d: 0.6 },
    { x: 64, y: 96, s: 1.4, r: -18, t: 'outline', w: 700, o: 0.14, d: 1.9 },
    { x: 86, y: 95, s: 1.8, r: 15,  t: 'solid',   w: 800, o: 0.10, d: 2.8 }
  ];

  function dismissStartupLogin() {
    try { sessionStorage.setItem('melali_startup_dismissed', '1'); } catch (e) {}
    const el = document.getElementById('melali-startup-login');
    if (el) {
      el.classList.add('hiding');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }
  }

  function showStartupLoginIfNeeded() {
    if (!cfg.enableStartupLogin) return;
    try {
      if (sessionStorage.getItem('melali_startup_dismissed') === '1') return;
    } catch (e) {}
    if (document.getElementById('melali-startup-login')) return;
    if (!document.body) return;

    const wrap = document.createElement('div');
    wrap.id = 'melali-startup-login';

    const grid = document.createElement('div');
    grid.className = 'melali-login-grid';
    wrap.appendChild(grid);

    const scatter = document.createElement('div');
    scatter.className = 'melali-adhi-layer';
    for (let i = 0; i < ADHI_NODES.length; i++) {
      const n = ADHI_NODES[i];
      const sp = document.createElement('span');
      sp.className = 'melali-adhi-item melali-adhi-' + n.t;
      sp.textContent = 'Adhi';
      sp.style.left = n.x + '%';
      sp.style.top = n.y + '%';
      sp.style.fontSize = n.s + 'rem';
      sp.style.fontWeight = String(n.w);
      sp.style.opacity = String(n.o);
      sp.style.setProperty('--r', n.r + 'deg');
      sp.style.animationDelay = n.d + 's';
      scatter.appendChild(sp);
    }
    wrap.appendChild(scatter);

    const card = document.createElement('div');
    card.className = 'melali-login-card';

    const logo = document.createElement('img');
    logo.className = 'melali-login-logo';
    logo.src = MELALI_LOGO_SRC();
    logo.alt = 'Melalitube';
    card.appendChild(logo);

    const brand = document.createElement('div');
    brand.className = 'melali-login-brand';
    brand.textContent = 'MELALITUBE ANDROID';
    card.appendChild(brand);

    const title = document.createElement('h1');
    title.className = 'melali-login-title';
    title.textContent = 'nyen kel melali jani?';
    card.appendChild(title);

    const sub = document.createElement('p');
    sub.className = 'melali-login-sub';
    sub.textContent = 'Ad-Free • Background Play • PiP • SponsorSkip — by Adhi';
    card.appendChild(sub);

    const btnLogin = document.createElement('button');
    btnLogin.className = 'melali-btn-primary';
    btnLogin.textContent = 'Login Akun Google';
    btnLogin.onclick = function () {
      dismissStartupLogin();
      window.location.href = 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fm.youtube.com%2F';
    };
    card.appendChild(btnLogin);

    const btnContinue = document.createElement('button');
    btnContinue.className = 'melali-btn-secondary';
    btnContinue.textContent = 'Lanjut Nonton ke Melalitube';
    btnContinue.onclick = dismissStartupLogin;
    card.appendChild(btnContinue);

    const btnSettings = document.createElement('button');
    btnSettings.className = 'melali-btn-ghost';
    btnSettings.textContent = '⚙ Pengaturan Melalitube (by Adhi)';
    btnSettings.onclick = function () {
      dismissStartupLogin();
      openMelaliSettings();
    };
    card.appendChild(btnSettings);

    wrap.appendChild(card);

    const credit = document.createElement('div');
    credit.className = 'melali-login-credit';
    const dot = document.createElement('span');
    dot.className = 'melali-dot';
    const ctxt = document.createElement('span');
    ctxt.textContent = 'Crafted by Adhi';
    credit.appendChild(dot);
    credit.appendChild(ctxt);
    wrap.appendChild(credit);

    document.body.appendChild(wrap);
  }

  // =========================================================================
  // 6. Melalitube Settings Bottom-Sheet (with Logo, Premium Suite & Credits)
  // =========================================================================
  function createToggleRow(title, desc, key, onChangeExtra) {
    const row = document.createElement('div');
    row.className = 'melali-row';

    const txt = document.createElement('div');
    txt.className = 'melali-row-text';
    const tEl = document.createElement('div');
    tEl.className = 'melali-row-title';
    tEl.textContent = title;
    txt.appendChild(tEl);
    if (desc) {
      const dEl = document.createElement('div');
      dEl.className = 'melali-row-desc';
      dEl.textContent = desc;
      txt.appendChild(dEl);
    }

    const sw = document.createElement('div');
    sw.className = 'melali-switch' + (cfg[key] ? ' on' : '');

    row.appendChild(txt);
    row.appendChild(sw);

    row.onclick = function () {
      cfg[key] = !cfg[key];
      sw.classList.toggle('on', !!cfg[key]);
      saveCfg();
      if (onChangeExtra) onChangeExtra(cfg[key]);
      showMelaliToast(title + ': ' + (cfg[key] ? 'Aktif' : 'Nonaktif'));
    };
    return row;
  }

  function createActionRow(title, desc, onClick) {
    const row = document.createElement('div');
    row.className = 'melali-row';
    const txt = document.createElement('div');
    txt.className = 'melali-row-text';
    const tEl = document.createElement('div');
    tEl.className = 'melali-row-title';
    tEl.textContent = title;
    txt.appendChild(tEl);
    if (desc) {
      const dEl = document.createElement('div');
      dEl.className = 'melali-row-desc';
      dEl.textContent = desc;
      txt.appendChild(dEl);
    }
    const arrow = document.createElement('span');
    arrow.textContent = '›';
    arrow.style.fontSize = '22px';
    arrow.style.color = 'rgba(255,255,255,0.55)';
    row.appendChild(txt);
    row.appendChild(arrow);
    row.onclick = onClick;
    return row;
  }

  function addSectionTitle(parent, label) {
    const h = document.createElement('div');
    h.className = 'melali-sec-title';
    h.textContent = label;
    parent.appendChild(h);
  }

  function closeMelaliSettings() {
    const bd = document.getElementById('melali-sheet-backdrop');
    if (bd) bd.classList.remove('open');
  }

  function openMelaliSettings() {
    if (!document.body) return;
    let bd = document.getElementById('melali-sheet-backdrop');
    if (bd && bd.parentNode) bd.parentNode.removeChild(bd);

    bd = document.createElement('div');
    bd.id = 'melali-sheet-backdrop';
    bd.onclick = function (e) {
      if (e.target === bd) closeMelaliSettings();
    };

    const sheet = document.createElement('div');
    sheet.id = 'melali-sheet';

    // Header with Melalitube Logo & Adhi credit
    const header = document.createElement('div');
    header.className = 'melali-sheet-header';
    const hLogo = document.createElement('img');
    hLogo.src = MELALI_LOGO_SRC();
    hLogo.alt = 'Melalitube';
    const hText = document.createElement('div');
    hText.className = 'melali-sheet-htext';
    const hTitle = document.createElement('div');
    hTitle.className = 'melali-sheet-title';
    hTitle.textContent = 'Pengaturan Melalitube';
    const hSub = document.createElement('div');
    hSub.className = 'melali-sheet-sub';
    hSub.textContent = 'Dibuat & Dimodifikasi oleh Adhi ❤️';
    hText.appendChild(hTitle);
    hText.appendChild(hSub);
    const closeBtn = document.createElement('button');
    closeBtn.className = 'melali-sheet-close';
    closeBtn.textContent = '×';
    closeBtn.onclick = closeMelaliSettings;
    header.appendChild(hLogo);
    header.appendChild(hText);
    header.appendChild(closeBtn);
    sheet.appendChild(header);

    const body = document.createElement('div');
    body.className = 'melali-sheet-body';

    // Section 1: Melalitube Premium (YT Premium Suite)
    addSectionTitle(body, 'Melalitube Premium (Fitur YT Premium Gratis)');

    const roast = document.createElement('div');
    roast.className = 'melali-roast-banner';
    const sadImg = document.createElement('img');
    sadImg.src = SAD_YT_LOGO_SRC();
    sadImg.alt = 'Sad YouTube';
    const roastTxt = document.createElement('div');
    roastTxt.className = 'melali-roast-text';
    roastTxt.textContent = 'Why would u need yt premium, when u have melalitube';
    roast.appendChild(sadImg);
    roast.appendChild(roastTxt);
    body.appendChild(roast);

    body.appendChild(createToggleRow('Melalitube AdBlocker (Bebas Iklan Total)', 'Blokir iklan video, beranda, banner & Shorts', 'enableAdBlock'));
    body.appendChild(createToggleRow('Putar di Latar Belakang & Layar Mati', 'Audio/musik tetap jalan saat keluar aplikasi atau layar dikunci', 'enableBackgroundPlay'));
    body.appendChild(createToggleRow('Picture-in-Picture (PiP) Otomatis', 'Otomatis mengecil jadi jendela melayang saat tekan Home', 'enableAutoPiP'));
    body.appendChild(createActionRow('Masuk Mode Picture-in-Picture Sekarang', 'Langsung ubah video yang diputar menjadi jendela PiP', function () {
      closeMelaliSettings();
      if (window.MelaliNative) window.MelaliNative.enterPiP();
    }));
    body.appendChild(createToggleRow('Putar Tanpa Henti (Non-Stop Play)', 'Matikan jeda otomatis "Masih menonton?"', 'enableNonStopPlay'));
    body.appendChild(createToggleRow('Sembunyikan Promo & Popup YouTube Premium', 'Hapus banner ajakan langganan YT Premium', 'enableHidePremiumUpsells'));

    // Playback Speed Chips (0.5x to 4x)
    addSectionTitle(body, 'Melalitube Kecepatan Putar (Hingga 4x)');
    const speedWrap = document.createElement('div');
    speedWrap.className = 'melali-speed-grid';
    [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4].forEach(function (sp) {
      const chip = document.createElement('button');
      chip.className = 'melali-speed-chip' + (cfg.playbackSpeed === sp ? ' active' : '');
      chip.textContent = sp + 'x';
      chip.onclick = function () {
        cfg.playbackSpeed = sp;
        saveCfg();
        applyPlaybackSpeed();
        speedWrap.querySelectorAll('.melali-speed-chip').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        showMelaliToast('Kecepatan putar: ' + sp + 'x');
      };
      speedWrap.appendChild(chip);
    });
    body.appendChild(speedWrap);

    // Section 2: Melalitube SponsorSkip (SponsorBlock)
    addSectionTitle(body, 'Melalitube SponsorSkip & Jump Ahead');
    body.appendChild(createToggleRow('Aktifkan Melalitube SponsorSkip', 'Lewati segmen sponsor & bagian membosankan otomatis', 'enableSponsorBlock'));
    body.appendChild(createToggleRow('Jump Ahead (Tombol Lompat ke Sorotan)', 'Tampilkan tombol cepat ke inti video (Highlight)', 'sbHighlight'));
    body.appendChild(createToggleRow('Lewati Segmen Sponsor Berbayar', null, 'sbSponsor'));
    body.appendChild(createToggleRow('Lewati Intro / Pembukaan Video', null, 'sbIntro'));
    body.appendChild(createToggleRow('Lewati Outro / Layar Akhir', null, 'sbOutro'));
    body.appendChild(createToggleRow('Lewati Promosi Diri / Merch', null, 'sbSelfpromo'));
    body.appendChild(createToggleRow('Lewati Pengingat Like & Subscribe', null, 'sbInteraction'));
    body.appendChild(createToggleRow('Lewati Cuplikan / Rekap', null, 'sbPreview'));
    body.appendChild(createToggleRow('Lewati Bagian Non-Musik di Video Musik', null, 'sbMusicOfftopic'));
    body.appendChild(createToggleRow('Tampilkan Notifikasi SponsorSkip', null, 'enableSponsorBlockToasts'));

    // Section 3: DeArrow & Tampilan UI
    addSectionTitle(body, 'Melalitube Tampilan & Fitur Tambahan');
    body.appendChild(createToggleRow('Melalitube Judul Bersih (DeArrow)', 'Ganti judul clickbait dengan judul akurat', 'enableDeArrow'));
    body.appendChild(createToggleRow('Animasi UI Gaya iOS Super Smooth (Anti-Lag)', 'Kurva transisi halus ala Apple iOS tanpa merusak UI', 'enableIosAnimations'));
    body.appendChild(createToggleRow('Layar Login Awal ("nyen kel melali jani?")', 'Tampilkan layar awal modern dengan teks Adhi saat buka aplikasi', 'enableStartupLogin'));
    body.appendChild(createToggleRow('Tombol Cepat Speed & PiP di Video', 'Tampilkan bar melayang mini saat menonton video', 'enablePlayerBar', updatePlayerBarVisibility));
    body.appendChild(createToggleRow('Sembunyikan YouTube Shorts', 'Hapus rak & tab Shorts dari beranda', 'hideShorts'));
    body.appendChild(createToggleRow('Sembunyikan Kartu Layar Akhir Video', null, 'hideEndScreen'));

    // Section 4: Credits
    addSectionTitle(body, 'Tentang & Kredit Melalitube');
    body.appendChild(createActionRow(
      'Melalitube Android v1.0.0 — by Adhi',
      'Modifikasi, Rebrand & Desain UI oleh Adhi (github.com/asepatauadhi)',
      function () { showMelaliToast('Melalitube by Adhi ❤️ — nyen kel melali jani?'); }
    ));

    sheet.appendChild(body);
    bd.appendChild(sheet);
    document.body.appendChild(bd);
    bd.classList.add('open');
  }

  window.__melaliHandleBack = function () {
    const bd = document.getElementById('melali-sheet-backdrop');
    if (bd && bd.classList.contains('open')) {
      closeMelaliSettings();
      return true;
    }
    const login = document.getElementById('melali-startup-login');
    if (login) {
      dismissStartupLogin();
      return true;
    }
    return false;
  };

  // =========================================================================
  // 7. Persistent Header Melalitube Logo Button & Watch Quick Bar
  // =========================================================================
  function ensureControls() {
    if (!document.body) return;

    if (!document.getElementById('melali-header-btn')) {
      const btn = document.createElement('button');
      btn.id = 'melali-header-btn';
      btn.title = 'Pengaturan Melalitube';
      const img = document.createElement('img');
      img.src = MELALI_LOGO_SRC();
      img.alt = 'Melalitube';
      btn.appendChild(img);
      btn.onclick = openMelaliSettings;
      document.body.appendChild(btn);
    }

    if (!document.getElementById('melali-player-bar')) {
      const bar = document.createElement('div');
      bar.id = 'melali-player-bar';

      const spdBtn = document.createElement('button');
      spdBtn.id = 'melali-spd-btn';
      spdBtn.className = 'melali-mini-btn';
      spdBtn.textContent = cfg.playbackSpeed + 'x';
      spdBtn.onclick = function () {
        const steps = [1, 1.25, 1.5, 2, 3];
        const idx = steps.indexOf(cfg.playbackSpeed);
        cfg.playbackSpeed = steps[(idx + 1) % steps.length];
        saveCfg();
        applyPlaybackSpeed();
        spdBtn.textContent = cfg.playbackSpeed + 'x';
        showMelaliToast('Kecepatan: ' + cfg.playbackSpeed + 'x');
      };

      const pipBtn = document.createElement('button');
      pipBtn.className = 'melali-mini-btn';
      pipBtn.textContent = 'PiP';
      pipBtn.onclick = function () {
        if (window.MelaliNative) window.MelaliNative.enterPiP();
      };

      const setBtn = document.createElement('button');
      setBtn.className = 'melali-mini-btn accent';
      setBtn.textContent = 'M';
      setBtn.onclick = openMelaliSettings;

      bar.appendChild(spdBtn);
      bar.appendChild(pipBtn);
      bar.appendChild(setBtn);
      document.body.appendChild(bar);
    }

    if (!document.getElementById('melali-jump-ahead')) {
      const ja = document.createElement('button');
      ja.id = 'melali-jump-ahead';
      ja.textContent = '⚡ Lompat ke Sorotan';
      document.body.appendChild(ja);
    }

    updatePlayerBarVisibility();
  }

  function updatePlayerBarVisibility() {
    const bar = document.getElementById('melali-player-bar');
    if (!bar) return;
    const isWatch = location.pathname === '/watch';
    bar.classList.toggle('visible', isWatch && !!cfg.enablePlayerBar);
    const spdBtn = document.getElementById('melali-spd-btn');
    if (spdBtn) spdBtn.textContent = cfg.playbackSpeed + 'x';
  }

  // =========================================================================
  // 8. Roast YouTube Premium Option in YouTube Android Account/Settings UI
  // =========================================================================
  const PREMIUM_RE = /^(get\s+youtube\s+premium|dapatkan\s+youtube\s+premium|youtube\s+premium|coba\s+youtube\s+premium|purchases?\s+and\s+memberships?|pembelian\s+dan\s+langganan)$/i;
  const ROAST_TEXT = 'Why would u need yt premium, when u have melalitube';

  function roastYouTubePremiumDom() {
    try {
      const items = document.querySelectorAll(
        'ytm-compact-link-renderer, ytm-setting-action-renderer, a.compact-link-endpoint, [role="listitem"], ytm-account-item-section-renderer a, ytm-multi-page-menu-renderer a'
      );
      for (let i = 0; i < items.length; i++) {
        const el = items[i];
        if (el.dataset.melaliRoasted === '1') continue;
        const txt = (el.textContent || '').trim();
        if (!txt || txt.length > 60) continue;
        if (PREMIUM_RE.test(txt)) {
          el.dataset.melaliRoasted = '1';
          // Replace text nodes cleanly without innerHTML
          const titleNode = el.querySelector('.compact-link-title, h3, h4, span.yt-core-attributed-string') || el;
          titleNode.textContent = ROAST_TEXT;
          titleNode.style.fontWeight = '700';
          titleNode.style.color = '#ffffff';

          // Replace icon with Sad YouTube Logo
          const iconSlot = el.querySelector('c3-icon, yt-icon, svg, img');
          if (iconSlot && iconSlot.parentNode) {
            const sad = document.createElement('img');
            sad.src = SAD_YT_LOGO_SRC();
            sad.alt = 'Sad YouTube';
            sad.style.width = '30px';
            sad.style.height = '22px';
            sad.style.objectFit = 'contain';
            sad.style.marginRight = '8px';
            iconSlot.parentNode.replaceChild(sad, iconSlot);
          }

          el.addEventListener('click', function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            openMelaliSettings();
          }, true);
        }
      }
    } catch (e) {}
  }

  // =========================================================================
  // 9. Video Monitor: Ad Auto-Skip, Playback Speed, SponsorSkip, DeArrow, BgPlay
  // =========================================================================
  let lastVideoId = null;
  let sbSegments = [];
  let lastSkippedSegmentUuid = null;

  function getCurrentVideoId() {
    try {
      const u = new URL(location.href);
      if (u.pathname === '/watch') return u.searchParams.get('v');
    } catch (e) {}
    return null;
  }

  function getActiveSbCategories() {
    const cats = [];
    if (cfg.sbSponsor) cats.push('sponsor');
    if (cfg.sbIntro) cats.push('intro');
    if (cfg.sbOutro) cats.push('outro');
    if (cfg.sbSelfpromo) cats.push('selfpromo');
    if (cfg.sbInteraction) cats.push('interaction');
    if (cfg.sbPreview) cats.push('preview');
    if (cfg.sbFiller) cats.push('filler');
    if (cfg.sbMusicOfftopic) cats.push('music_offtopic');
    if (cfg.sbHighlight) cats.push('poi_highlight');
    return cats;
  }

  function fetchSponsorBlock(videoId) {
    sbSegments = [];
    lastSkippedSegmentUuid = null;
    const ja = document.getElementById('melali-jump-ahead');
    if (ja) ja.style.display = 'none';
    if (!cfg.enableSponsorBlock || !videoId) return;

    const cats = getActiveSbCategories();
    if (!cats.length) return;
    const url = 'https://sponsor.ajay.app/api/skipSegments?videoID=' + encodeURIComponent(videoId) +
      '&categories=' + encodeURIComponent(JSON.stringify(cats));

    fetch(url).then(function (r) { return r.ok ? r.json() : []; }).then(function (data) {
      if (videoId !== getCurrentVideoId() || !Array.isArray(data)) return;
      sbSegments = data;
      const hl = data.find(function (s) { return s.category === 'poi_highlight' && Array.isArray(s.segment); });
      if (hl && cfg.sbHighlight && ja) {
        ja.style.display = 'block';
        ja.onclick = function () {
          const v = document.querySelector('video');
          if (v) {
            v.currentTime = hl.segment[0];
            showMelaliToast('⚡ Melalitube melompat ke sorotan');
            ja.style.display = 'none';
          }
        };
      }
    }).catch(function () {});
  }

  function fetchDeArrow(videoId) {
    if (!cfg.enableDeArrow || !videoId) return;
    fetch('https://sponsor.ajay.app/api/branding?videoID=' + encodeURIComponent(videoId))
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        if (!data || !Array.isArray(data.titles) || !data.titles.length) return;
        if (videoId !== getCurrentVideoId()) return;
        const cleanTitle = data.titles[0].title;
        if (!cleanTitle) return;
        const titleEl = document.querySelector('.slim-video-information-title .yt-core-attributed-string, h2.slim-video-information-title');
        if (titleEl) titleEl.textContent = cleanTitle;
      }).catch(function () {});
  }

  function applyPlaybackSpeed() {
    const v = document.querySelector('video');
    if (v && cfg.playbackSpeed && Math.abs(v.playbackRate - cfg.playbackSpeed) > 0.01) {
      try { v.playbackRate = cfg.playbackSpeed; } catch (e) {}
    }
  }

  function tickPlayer() {
    updatePlayerBarVisibility();

    const vid = getCurrentVideoId();
    if (vid !== lastVideoId) {
      lastVideoId = vid;
      fetchSponsorBlock(vid);
      setTimeout(function () { fetchDeArrow(vid); }, 800);
    }

    const video = document.querySelector('video');
    if (!video) {
      try { window.MelaliNative && window.MelaliNative.notifyPlaybackState(false, ''); } catch (e) {}
      return;
    }

    // Residual video ad auto-skip fallback
    if (cfg.enableAdBlock) {
      const adShowing = document.querySelector('.ad-showing, .ad-interrupting');
      if (adShowing) {
        if (isFinite(video.duration) && video.duration > 0) {
          video.currentTime = video.duration;
        }
        const skipBtn = document.querySelector('.ytp-ad-skip-button, .ytp-ad-skip-button-modern, .ytp-skip-ad-button');
        if (skipBtn) skipBtn.click();
      }
    }

    // Maintain user's chosen speed
    applyPlaybackSpeed();

    // SponsorBlock segment check
    if (cfg.enableSponsorBlock && sbSegments.length && !video.paused) {
      const t = video.currentTime;
      for (let i = 0; i < sbSegments.length; i++) {
        const seg = sbSegments[i];
        if (!seg || seg.category === 'poi_highlight' || !Array.isArray(seg.segment)) continue;
        if (t >= seg.segment[0] && t < seg.segment[1] - 0.3 && lastSkippedSegmentUuid !== seg.UUID) {
          lastSkippedSegmentUuid = seg.UUID;
          video.currentTime = seg.segment[1];
          if (cfg.enableSponsorBlockToasts) {
            showMelaliToast('Melalitube melewati segmen: ' + seg.category);
          }
          break;
        }
      }
    }

    // Notify Android native BackgroundPlaybackService of playing state + title
    try {
      if (window.MelaliNative && window.MelaliNative.notifyPlaybackState) {
        const playing = !video.paused && !video.ended && video.readyState > 2;
        const titleEl = document.querySelector('.slim-video-information-title, h2.slim-video-information-title');
        const title = titleEl ? titleEl.textContent.trim() : document.title.replace(/\s*-\s*YouTube$/, '');
        window.MelaliNative.notifyPlaybackState(playing, title || 'Melalitube');
      }
    } catch (e) {}
  }

  // =========================================================================
  // 10. Bootstrap
  // =========================================================================
  window.__melaliEnsureUI = function () {
    injectCss();
    syncNativeConfig();
    applyBodyClasses();
    ensureControls();
    showStartupLoginIfNeeded();
    roastYouTubePremiumDom();
    updatePlayerBarVisibility();
  };

  function boot() {
    injectCss();
    syncNativeConfig();
    if (!document.body) {
      return setTimeout(boot, 80);
    }
    window.__melaliEnsureUI();

    const obs = new MutationObserver(function () {
      roastYouTubePremiumDom();
      ensureControls();
    });
    obs.observe(document.body, { childList: true, subtree: true });

    setInterval(tickPlayer, 500);
  }

  boot();
})();
