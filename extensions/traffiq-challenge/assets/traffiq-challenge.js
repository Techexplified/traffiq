(function () {
  if (window.__TRAFFIQ_CHALLENGE_INITIALIZED__) return;
  window.__TRAFFIQ_CHALLENGE_INITIALIZED__ = true;

  var origFetch = (typeof window.fetch === "function") ? window.fetch.bind(window) : null;

  var KEY = "tq_challenge_verified";
  var BLOCKED_KEY = "tq_session_blocked";
  var PROD_URL = "https://traffiq-smoky.vercel.app";
  var TUNNEL = PROD_URL;

  // Shopify Theme Editor Detection - Must NEVER block or interfere with Theme Customizer
  var isDesignMode = false;
  try {
    isDesignMode = !!(window.Shopify && window.Shopify.designMode);
  } catch (e) { void e; }

  try {
    if (window.location.search.indexOf("test_challenge") !== -1 || window.location.search.indexOf("simulate_high_severity") !== -1) {
      sessionStorage.removeItem(KEY);
      sessionStorage.removeItem(BLOCKED_KEY);
      localStorage.removeItem(BLOCKED_KEY);
      console.log("[Traffiq Challenge] Test mode: session verification reset.");
    }
  } catch (e) { void e; }

  function isSessionVerified() {
    try {
      return sessionStorage.getItem(KEY) === "true";
    } catch (e) {
      return false;
    }
  }

  // Check persistent block flags immediately upon execution
  var isBlockedStored = false;
  try {
    isBlockedStored =
      sessionStorage.getItem(BLOCKED_KEY) === "true" ||
      localStorage.getItem(BLOCKED_KEY) === "true";
  } catch (e) { void e; }

  var cfg = window.TRAFFIQ_CONFIG || {};
  var shop = cfg.shopDomain || window.location.hostname;
  var appUrl = (cfg.appUrl || "").replace(/\/+$/, "");

  // Detect and override any stale tunnel endpoints with Vercel production URL
  if (
    !appUrl ||
    appUrl.indexOf("trycloudflare.com") !== -1 ||
    appUrl.indexOf("example.com") !== -1 ||
    appUrl.indexOf("graduates-compatibility") !== -1 ||
    appUrl.indexOf("talk-raise-trivia") !== -1 ||
    appUrl.indexOf("individual-runs") !== -1 ||
    appUrl.indexOf("cafe-eugene") !== -1 ||
    appUrl.indexOf("polymer-plots") !== -1 ||
    appUrl.indexOf("america-england") !== -1
  ) {
    appUrl = PROD_URL;
  }

  var isArmed = isBlockedStored;
  var pending = null;
  var isResumingAction = false;
  var activeProtectionMode = isBlockedStored ? "BLOCK" : (isSessionVerified() ? "ALLOW" : "ALLOW");
  var currentStatusPromise = null;
  window.TraffiqChallenge = {
    reset: function () {
      try {
        sessionStorage.removeItem(KEY);
        sessionStorage.removeItem(BLOCKED_KEY);
        localStorage.removeItem(BLOCKED_KEY);
      } catch (e) { void e; }
      activeProtectionMode = "ALLOW";
      isArmed = false;
      console.log("[Traffiq Challenge] Verification cleared.");
    },
    trigger: function () { showModal(); },
    check: function () { return initProtection(appUrl); },
    isBlocked: function () { return isCurrentlyBlocked(); },
    isVerified: function () { return isSessionVerified(); },
    getMode: function () { return activeProtectionMode; }
  };

  function isCurrentlyBlocked() {
    if (isDesignMode) return false;
    if (isSessionVerified()) return false;
    if (activeProtectionMode === "BLOCK") return true;
    try {
      if (sessionStorage.getItem(BLOCKED_KEY) === "true" || localStorage.getItem(BLOCKED_KEY) === "true") {
        activeProtectionMode = "BLOCK";
        isArmed = true;
        return true;
      }
    } catch (e) { void e; }
    return false;
  }

  function shouldIntercept(e) {
    if (isDesignMode) return false;
    if (isResumingAction) return false;
    if (e && e.__tq_bypass) return false;
    if (isSessionVerified()) return false;
    if (isCurrentlyBlocked()) return true;
    if (activeProtectionMode === "CHALLENGE" && isArmed) return true;
    return false;
  }

  function getAllCandidateIds() {
    var ids = [];
    function add(val) {
      if (!val) return;
      var clean = String(val).replace(/^["']+|["']+$/g, "").trim();
      if (clean && clean.length >= 6 && ids.indexOf(clean) === -1) {
        ids.push(clean);
      }
    }

    try {
      if (window.Shopify && window.Shopify.clientId) add(window.Shopify.clientId);
    } catch (e) { void e; }
    try {
      if (window.ShopifyAnalytics && window.ShopifyAnalytics.lib && typeof window.ShopifyAnalytics.lib.user === "function") {
        var u = window.ShopifyAnalytics.lib.user();
        if (u) {
          if (typeof u.anonymousId === "function") add(u.anonymousId());
          if (typeof u.id === "function") add(u.id());
        }
      }
    } catch (e) { void e; }

    try {
      var metaY = document.querySelector('meta[name="shopify-y"]');
      if (metaY) add(metaY.getAttribute("content"));
      var metaS = document.querySelector('meta[name="shopify-s"]');
      if (metaS) add(metaS.getAttribute("content"));
      var metaFeatures = document.getElementById("shopify-features");
      if (metaFeatures) {
        var featText = metaFeatures.getAttribute("content") || metaFeatures.innerText || "";
        var yMatch = featText.match(/_shopify_y\s*[:=]\s*["']?([^"',\s]+)/i);
        if (yMatch) add(yMatch[1]);
      }
    } catch (e) { void e; }

    try {
      var c = document.cookie.split(";");
      for (var i = 0; i < c.length; i++) {
        var s = c[i].trim();
        if (s.indexOf("_shopify_y=") === 0) add(decodeURIComponent(s.substring(11)));
        else if (s.indexOf("_shopify_s=") === 0) add(decodeURIComponent(s.substring(11)));
        else if (s.indexOf("_y=") === 0) add(decodeURIComponent(s.substring(3)));
        else if (s.indexOf("_s=") === 0) add(decodeURIComponent(s.substring(3)));
        else if (s.indexOf("traffiq_client_id=") === 0) add(decodeURIComponent(s.substring(18)));
        else if (s.indexOf("cart=") === 0) add(decodeURIComponent(s.substring(5)));
      }
    } catch (e) { void e; }

    try {
      if (window.localStorage) {
        add(window.localStorage.getItem("_shopify_y"));
        add(window.localStorage.getItem("_shopify_s"));
        add(window.localStorage.getItem("traffiq_client_id"));
      }
    } catch (e) { void e; }
    try {
      if (window.sessionStorage) {
        add(window.sessionStorage.getItem("_shopify_y"));
        add(window.sessionStorage.getItem("_shopify_s"));
        add(window.sessionStorage.getItem("traffiq_client_id"));
      }
    } catch (e) { void e; }

    return ids;
  }

  function getCid() {
    try {
      var all = getAllCandidateIds();
      if (all && all.length > 0) return all[0];
      var genId = "tqc_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      try {
        if (window.localStorage) window.localStorage.setItem("traffiq_client_id", genId);
        document.cookie = "traffiq_client_id=" + genId + ";path=/;max-age=31536000;SameSite=Lax";
      } catch (e) { void e; }
      return genId;
    } catch (e) { void e; }
    return "";
  }

  function getSid() {
    try {
      var metaS = document.querySelector('meta[name="shopify-s"]');
      if (metaS && metaS.getAttribute("content")) return metaS.getAttribute("content").trim();
      var c = document.cookie.split(";");
      for (var j = 0; j < c.length; j++) {
        var s2 = c[j].trim();
        if (s2.indexOf("_shopify_s=") === 0) {
          return decodeURIComponent(s2.substring(11)).replace(/^["']+|["']+$/g, "").trim();
        }
      }
    } catch (e) { void e; }
    return "";
  }

  function initProtection(endpoint) {
    if (isDesignMode) return Promise.resolve(null);
    var candidates = getAllCandidateIds();
    var cid = candidates[0] || getCid();
    var sid = getSid();
    var isTest = window.location.search.indexOf("test_challenge") !== -1 || window.location.search.indexOf("simulate_high_severity") !== -1;
    var q = endpoint + "/api/protection/status?shop=" + encodeURIComponent(shop) +
      (cid ? "&clientId=" + encodeURIComponent(cid) : "") +
      (sid ? "&sessionKey=" + encodeURIComponent(sid) : "") +
      (candidates.length ? "&candidates=" + encodeURIComponent(candidates.join(",")) : "") +
      (isTest ? "&test_challenge=1" : "") +
      "&_t=" + Date.now();

    currentStatusPromise = (origFetch || fetch)(q, {
      method: "GET",
      mode: "cors"
    })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (d) {
        if (d && (d.blockRequired || d.isManuallyBlocked)) {
          if (!isSessionVerified()) {
            appUrl = endpoint;
            activeProtectionMode = "BLOCK";
            isArmed = true;
            try {
              sessionStorage.setItem(BLOCKED_KEY, "true");
              localStorage.setItem(BLOCKED_KEY, "true");
              sessionStorage.removeItem(KEY);
            } catch (e) { void e; }
            console.log("[Traffiq Protection] 🛑 Hard Block Active (" + (d.reason || d.severity) + "). Restricted modal active.");
            showModal();
          }
        } else if (d && d.challengeRequired) {
          try {
            sessionStorage.removeItem(BLOCKED_KEY);
            localStorage.removeItem(BLOCKED_KEY);
          } catch (e) { void e; }
          var verified = isSessionVerified();
          appUrl = endpoint;
          if (verified) {
            activeProtectionMode = "ALLOW";
            isArmed = false;
            console.log("[Traffiq Protection] ✓ Session challenge-verified.");
          } else {
            activeProtectionMode = "CHALLENGE";
            isArmed = true;
            console.log("[Traffiq Protection] ⚠️ Challenge Required (" + (d.reason || d.severity) + "). Challenge armed.");
          }
        } else {
          try {
            sessionStorage.removeItem(BLOCKED_KEY);
            localStorage.removeItem(BLOCKED_KEY);
          } catch (e) { void e; }
          activeProtectionMode = "ALLOW";
          isArmed = false;
          console.log("[Traffiq Protection] ✓ Safe Shopper (Severity: " + (d ? d.severity : "LOW") + "). Traffic allowed.");
        }
        return d;
      })
      .catch(function (err) {
        console.warn("[Traffiq Protection] Status check error on " + endpoint + ":", err.message);
        if (endpoint !== TUNNEL) {
          return initProtection(TUNNEL);
        }
        if (!isBlockedStored && !isSessionVerified()) {
          activeProtectionMode = "ALLOW";
          isArmed = false;
        }
        return null;
      });

    return currentStatusPromise;
  }

  // ==========================================
  // STOREFRONT TELEMETRY INGESTION (Dual-Layer)
  // ==========================================
  var lastReportedEvents = {};

  function extractCartProductDetails(elOrForm) {
    var details = {};
    try {
      var root = elOrForm ? (elOrForm.closest ? (elOrForm.closest("form") || elOrForm) : elOrForm) : null;
      if (root) {
        var idInput = root.querySelector ? root.querySelector('input[name="id"], select[name="id"]') : null;
        if (idInput && idInput.value) details.variantId = idInput.value;
        var qtyInput = root.querySelector ? root.querySelector('input[name="quantity"]') : null;
        if (qtyInput && qtyInput.value) details.quantity = parseInt(qtyInput.value, 10) || 1;
        if (root.dataset && root.dataset.productId) details.productId = root.dataset.productId;
        if (root.dataset && root.dataset.variantId) details.variantId = root.dataset.variantId;
      }
      if (window.meta && window.meta.product && window.meta.product.id) {
        details.productId = details.productId || String(window.meta.product.id);
      }
    } catch (e) { void e; }
    return details;
  }

  function reportStorefrontEvent(eventType, extraData) {
    if (isDesignMode) return;
    try {
      var now = Date.now();
      var extra = extraData || {};
      var dedupeKey = eventType + "_" + (extra.variantId || extra.productId || window.location.pathname);
      if (lastReportedEvents[dedupeKey] && now - lastReportedEvents[dedupeKey] < 500) {
        return; // Client-side 500ms debounce
      }
      lastReportedEvents[dedupeKey] = now;

      var cid = getCid();
      var sid = getSid();
      var pageUrl = window.location.href;
      var targetUrl = (appUrl || PROD_URL) + "/api/events?shop=" + encodeURIComponent(shop);

      var utm = {};
      try {
        var parsedUrl = new URL(pageUrl);
        utm = {
          source: parsedUrl.searchParams.get("utm_source") || undefined,
          medium: parsedUrl.searchParams.get("utm_medium") || undefined,
          campaign: parsedUrl.searchParams.get("utm_campaign") || undefined,
        };
      } catch (e) { void e; }

      var clientTz = "";
      try { clientTz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { void e; }
      var clientLang = navigator.language || (navigator.languages && navigator.languages[0]) || "";

      var payload = {
        eventId: "tq_sf_" + now + "_" + Math.random().toString(36).slice(2, 8),
        eventType: eventType,
        timestamp: new Date(now).toISOString(),
        clientId: cid || "",
        sessionId: sid || "",
        shopDomain: shop,
        page: pageUrl,
        referrer: document.referrer || "",
        utm: utm,
        productId: extra.productId || undefined,
        variantId: extra.variantId || undefined,
        quantity: extra.quantity || 1,
        totalCost: extra.totalCost || undefined,
        timezone: clientTz,
        locale: clientLang,
        metadata: {
          ...extra,
          source: "traffiq_theme_embed",
          userAgent: navigator.userAgent || "",
          timezone: clientTz,
          language: clientLang,
        },
      };

      var body = JSON.stringify(payload);

      // Primary transport: fetch with keepalive & CORS
      if (origFetch) {
        origFetch(targetUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: body,
          keepalive: true,
          mode: "cors",
        }).catch(function () {
          if (navigator.sendBeacon) {
            navigator.sendBeacon(targetUrl, body);
          }
        });
      } else if (navigator.sendBeacon) {
        navigator.sendBeacon(targetUrl, body);
      }
    } catch (e) {
      // Non-blocking fail-safe
    }
  }

  function onDomReady(fn) {
    if (document.readyState === "complete" || document.readyState === "interactive") {
      setTimeout(fn, 1);
    } else {
      document.addEventListener("DOMContentLoaded", fn);
    }
  }

  // If already flagged blocked in storage, show restricted overlay as soon as DOM is ready
  if (isBlockedStored && !isDesignMode && !isSessionVerified()) {
    onDomReady(function () {
      showModal();
    });
  }

  // Initial protection status check
  if (!isDesignMode) {
    initProtection(appUrl);
  }

  // Report initial storefront telemetry
  if (!isDesignMode) {
    reportStorefrontEvent("page_viewed");
    if (window.location.pathname.indexOf("/products/") !== -1) {
      reportStorefrontEvent("product_viewed", extractCartProductDetails(document));
    } else if (window.location.pathname.indexOf("/collections/") !== -1) {
      reportStorefrontEvent("collection_viewed");
    } else if (window.location.pathname.indexOf("/cart") !== -1) {
      reportStorefrontEvent("cart_viewed");
    }
  }

  // Detect SPA client-side transitions
  var lastReportedPath = window.location.pathname;
  function handleUrlChange() {
    if (isDesignMode) return;
    if (window.location.pathname !== lastReportedPath) {
      lastReportedPath = window.location.pathname;
      reportStorefrontEvent("page_viewed");
      if (window.location.pathname.indexOf("/products/") !== -1) {
        reportStorefrontEvent("product_viewed", extractCartProductDetails(document));
      } else if (window.location.pathname.indexOf("/collections/") !== -1) {
        reportStorefrontEvent("collection_viewed");
      } else if (window.location.pathname.indexOf("/cart") !== -1) {
        reportStorefrontEvent("cart_viewed");
      }
    }
  }
  window.addEventListener("popstate", handleUrlChange);
  window.addEventListener("hashchange", handleUrlChange);

  // Auto-refresh protection status when tab regains focus
  document.addEventListener("visibilitychange", function () {
    if (!isDesignMode && document.visibilityState === "visible") {
      initProtection(appUrl);
    }
  });
  window.addEventListener("focus", function () {
    if (!isDesignMode) {
      initProtection(appUrl);
    }
  });

  // Periodic status poll (every 30 seconds if not currently blocked or verified)
  setInterval(function () {
    if (!isDesignMode && !isSessionVerified() && activeProtectionMode !== "BLOCK") {
      initProtection(appUrl);
    }
  }, 30000);

  // ==========================================
  // CART & CHECKOUT ACTION INTERCEPTION
  // ==========================================
  var CART_SELECTORS = [
    'button[name="add"]',
    'input[name="add"]',
    '[data-add-to-cart]',
    '.add-to-cart',
    '.product-form__submit',
    '.add-to-cart-button',
    '[data-testid*="add-to-cart"]',
    'button[id*="add-to-cart"]',
    'button[id*="ProductSubmitButton"]',
    'button[name="checkout"]',
    'input[name="checkout"]',
    'a[href*="/checkout"]',
    '[href*="/checkout"]',
    '.cart__checkout-button',
    '.checkout-btn',
    '.shopify-payment-button',
    '.shopify-payment-button__button',
    '[data-testid*="checkout"]',
    'product-form button[type="submit"]',
    'product-form button',
    'quick-add-modal button[type="submit"]',
    '.quick-add__submit',
    '#CartDrawer-Checkout',
    '#checkout',
    '[name="checkout"]',
    'form[action*="/checkout"] button',
    'form[action*="/cart"] button[type="submit"]'
  ].join(",");

  function isCartOrCheckoutElement(el) {
    if (!el) return null;
    var cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.matches && cur.matches(CART_SELECTORS)) return cur;
      if (cur.tagName === "BUTTON" || (cur.tagName === "INPUT" && (cur.type === "submit" || cur.type === "button"))) {
        var f = cur.form || (cur.closest && cur.closest("form"));
        var act = f ? (f.getAttribute("action") || "") : "";
        if (act.indexOf("/cart") !== -1 || act.indexOf("/checkout") !== -1) return cur;
        var fId = f ? (f.id || "") : "";
        if (fId.indexOf("product-form") !== -1 || fId.indexOf("cart") !== -1) return cur;
      }
      if (cur.tagName === "A") {
        var href = cur.getAttribute("href") || "";
        if (href.indexOf("/checkout") !== -1 || href.indexOf("/cart") !== -1) return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function isBuyItNowElement(el) {
    if (!el) return false;
    var cls = (el.className && typeof el.className === "string") ? el.className : "";
    if (cls.indexOf("shopify-payment-button") !== -1) return true;
    if (el.closest && el.closest(".shopify-payment-button")) return true;
    var dataTestId = (el.getAttribute && el.getAttribute("data-testid")) || "";
    if (dataTestId.indexOf("dynamic-checkout") !== -1) return true;
    return false;
  }

  function isAddToCartElement(el) {
    if (!el) return false;
    if (isBuyItNowElement(el)) return false;
    var name = (el.getAttribute && el.getAttribute("name")) || el.name || "";
    if (name === "add") return true;
    var cls = (el.className && typeof el.className === "string") ? el.className : "";
    if (cls.indexOf("add-to-cart") !== -1 || cls.indexOf("product-form__submit") !== -1 || cls.indexOf("quick-add__submit") !== -1) return true;
    var id = (el.id || "");
    if (id.indexOf("add-to-cart") !== -1 || id.indexOf("ProductSubmitButton") !== -1) return true;
    var form = el.form || (el.closest && el.closest("form"));
    var act = form ? (form.getAttribute("action") || "") : "";
    if (act.indexOf("/cart/add") !== -1) return true;
    return false;
  }

  function isCheckoutElement(el) {
    if (!el) return false;
    if (isBuyItNowElement(el)) return true;
    var name = (el.getAttribute && el.getAttribute("name")) || el.name || "";
    if (name === "checkout") return true;
    var href = (el.getAttribute && el.getAttribute("href")) || el.href || "";
    if (href.indexOf("/checkout") !== -1) return true;
    var cls = (el.className && typeof el.className === "string") ? el.className : "";
    if (cls.indexOf("checkout") !== -1) return true;
    var id = (el.id || "");
    if (id.indexOf("checkout") !== -1) return true;
    return false;
  }

  // Intercept Click events in Capture Phase ONLY when challenge or block is required
  document.addEventListener("click", function (e) {
    if (isDesignMode) return;
    if (isResumingAction || (e && e.__tq_bypass)) return;

    var btn = isCartOrCheckoutElement(e.target);
    if (!btn) return;

    // Report storefront telemetry non-blockingly
    if (isAddToCartElement(btn)) {
      reportStorefrontEvent("product_added_to_cart", extractCartProductDetails(btn));
    }

    // Normal safe shoppers and verified visitors: allow completely native behavior!
    if (!shouldIntercept(e)) {
      return;
    }

    // Suspicious or Blocked visitor:
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (isCurrentlyBlocked()) {
      console.log("[Traffiq Protection] 🛑 Blocked Add to Cart / Checkout click for restricted session.");
      pending = null;
      showModal();
      return false;
    }

    console.log("[Traffiq Protection] ⚠️ Intercepted action for human verification.");
    pending = {
      type: "click",
      el: btn,
      form: btn.form || (btn.closest && btn.closest("form")),
      isBuyItNow: isBuyItNowElement(btn),
      isAddToCart: isAddToCartElement(btn),
      isCheckout: isCheckoutElement(btn),
      productDetails: extractCartProductDetails(btn)
    };
    showModal();
    return false;
  }, true);

  // Intercept Form Submit events in Capture Phase ONLY when challenge or block is required
  document.addEventListener("submit", function (e) {
    if (isDesignMode) return;
    if (isResumingAction || (e && e.__tq_bypass)) return;

    var form = e.target;
    var act = (form && form.getAttribute ? form.getAttribute("action") : "") || "";
    var isCartSubmit = act.indexOf("/cart/add") !== -1 || act.indexOf("/cart") !== -1 || act.indexOf("/checkout") !== -1;
    if (!isCartSubmit) return;

    if (act.indexOf("/cart/add") !== -1 && !isCurrentlyBlocked()) {
      reportStorefrontEvent("product_added_to_cart", extractCartProductDetails(form));
    }

    // Normal safe shoppers and verified visitors: allow completely native behavior!
    if (!shouldIntercept(e)) {
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (isCurrentlyBlocked()) {
      console.log("[Traffiq Protection] 🛑 Blocked form submit for restricted session.");
      pending = null;
      showModal();
      return false;
    }

    console.log("[Traffiq Protection] ⚠️ Intercepted form submit for human verification.");
    pending = {
      type: "submit",
      form: form,
      isAddToCart: act.indexOf("/cart/add") !== -1,
      isCheckout: act.indexOf("/checkout") !== -1,
      productDetails: extractCartProductDetails(form)
    };
    showModal();
    return false;
  }, true);

  // Intercept fetch API calls ONLY when challenge or block is required
  if (origFetch) {
    window.fetch = function () {
      var args = arguments, raw = args[0];
      var url = typeof raw === "string" ? raw : (raw && typeof raw.url === "string" ? raw.url : "");
      var isCartUrl = !!(url && (
        url.indexOf("/cart/add") !== -1 ||
        url.indexOf("/cart/update") !== -1 ||
        url.indexOf("/cart/change") !== -1 ||
        url.indexOf("/checkout") !== -1
      ));

      // Normal safe shoppers, verified sessions, design mode, and resuming actions bypass immediately
      if (!isCartUrl || isDesignMode || isResumingAction || isSessionVerified()) {
        return origFetch.apply(window, args);
      }

      if (isCurrentlyBlocked()) {
        console.log("[Traffiq Protection] 🛑 Blocked fetch request for restricted session:", url);
        showModal();
        return Promise.reject(new Error("Traffiq: Action blocked by security policy"));
      }

      if (activeProtectionMode === "CHALLENGE" && isArmed) {
        console.log("[Traffiq Protection] Intercepted fetch for challenge verification:", url);
        return new Promise(function (res, rej) {
          pending = { type: "fetch", args: args, res: res, rej: rej, orig: origFetch };
          showModal();
        });
      }

      return origFetch.apply(window, args);
    };
  }

  // Intercept XMLHttpRequest calls ONLY when challenge or block is required
  var origOpen = XMLHttpRequest.prototype.open;
  var origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this._tq_url = typeof url === "string" ? url : "";
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    if (isDesignMode || isResumingAction || isSessionVerified()) {
      return origSend.apply(this, arguments);
    }
    var url = this._tq_url || "";
    var isCartUrl = url && (url.indexOf("/cart/add") !== -1 || url.indexOf("/checkout") !== -1);
    if (isCartUrl) {
      if (isCurrentlyBlocked()) {
        console.log("[Traffiq Protection] 🛑 Blocked XHR request for restricted session:", url);
        showModal();
        return;
      }
      if (activeProtectionMode === "CHALLENGE" && isArmed) {
        showModal();
        return;
      }
    }
    return origSend.apply(this, arguments);
  };

  // ==========================================
  // MODAL RENDERING & CONTROLS
  // ==========================================
  function getModal() {
    var m = document.getElementById("traffiq-challenge-modal");
    if (m) {
      if (m.dataset.mode !== activeProtectionMode) {
        m.remove();
        m = null;
      } else {
        return m;
      }
    }

    m = document.createElement("div");
    m.id = "traffiq-challenge-modal";
    m.dataset.mode = activeProtectionMode;
    m.className = "tq-modal-overlay";

    var target = document.body || document.documentElement;

    if (activeProtectionMode === "BLOCK") {
      var incidentId = "TQ-" + Math.floor(100000 + Math.random() * 900000);
      m.innerHTML =
        '<div class="tq-modal-card tq-blocked" role="dialog" aria-modal="true">' +
        '<button class="tq-modal-close" id="tq-c-btn" aria-label="Close">' +
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
        '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>' +
        '</svg>' +
        '</button>' +
        '<div class="tq-blocked-header">' +
        '<div class="tq-emblem-wrap">' +
        '<div class="tq-emblem-glow"></div>' +
        '<div class="tq-emblem-icon">' +
        '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' +
        '<line x1="9" y1="12" x2="15" y2="12"/>' +
        '</svg>' +
        '</div>' +
        '</div>' +
        '<div class="tq-blocked-titles">' +
        '<div class="tq-badge-row">' +
        '<span class="tq-defense-pill"><span class="tq-live-dot"></span>Traffiq Defense</span>' +
        '<span class="tq-code-ref">Rule #' + incidentId + '</span>' +
        '</div>' +
        '<h3 class="tq-blocked-title">Checkout Access Restricted</h3>' +
        '</div>' +
        '</div>' +
        '<div class="tq-reason-box">' +
        '<div class="tq-reason-heading">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">' +
        '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>' +
        '</svg>' +
        '<span>Automated Activity Signature Detected</span>' +
        '</div>' +
        '<p class="tq-reason-text">' +
        'High-velocity browsing or automated signals were detected on this session. Access to checkout and cart operations has been restricted to safeguard store inventory and prevent card testing.' +
        '</p>' +
        '</div>' +
        '<div class="tq-audit-strip">' +
        '<div class="tq-audit-item"><span class="tq-audit-label">Session Status</span><span class="tq-audit-val warning">Restricted</span></div>' +
        '<div class="tq-audit-item"><span class="tq-audit-label">Enforcement</span><span class="tq-audit-val">Shopify Engine</span></div>' +
        '<div class="tq-audit-item"><span class="tq-audit-label">Protected Store</span><span class="tq-audit-val text-truncate">' + shop + '</span></div>' +
        '</div>' +
        '<p class="tq-help-note">If you are a genuine customer, please disable automated extensions, VPN/proxies, or verify your browser below.</p>' +
        '<div class="tq-actions-row">' +
        '<button class="tq-btn-refresh" id="tq-reload-btn">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>' +
        '</svg>' +
        '<span>Refresh &amp; Re-verify Session</span>' +
        '</button>' +
        '<button class="tq-btn-dismiss" id="tq-dismiss-btn">Dismiss</button>' +
        '</div>' +
        '<div class="tq-modal-footer">' +
        '<div class="tq-footer-brand">' +
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>' +
        '<span>Secured by Traffiq AI Defense</span>' +
        '</div>' +
        '<span class="tq-verified-pill">Shopify Verified</span>' +
        '</div>' +
        '</div>';
      target.appendChild(m);
      var cBtn = m.querySelector("#tq-c-btn");
      if (cBtn) cBtn.addEventListener("click", hideModal);
      var dismissBtn = m.querySelector("#tq-dismiss-btn");
      if (dismissBtn) dismissBtn.addEventListener("click", hideModal);
      var reloadBtn = m.querySelector("#tq-reload-btn");
      if (reloadBtn) {
        reloadBtn.addEventListener("click", function () {
          reloadBtn.disabled = true;
          reloadBtn.innerHTML = '<span class="tq-spinner"></span> Checking...';
          try {
            sessionStorage.removeItem(BLOCKED_KEY);
            localStorage.removeItem(BLOCKED_KEY);
            sessionStorage.removeItem(KEY);
          } catch (e) { void e; }
          initProtection(appUrl).then(function (d) {
            if (d && !d.blockRequired && !d.isManuallyBlocked) {
              hideModal();
              window.location.reload();
            } else {
              setTimeout(function () { window.location.reload(); }, 400);
            }
          });
        });
      }
      m.addEventListener("click", function (e) { if (e.target === m) hideModal(); });
      return m;
    }

    m.innerHTML =
      '<div class="tq-modal-card" role="dialog" aria-modal="true">' +
      '<button class="tq-modal-close" id="tq-c-btn" aria-label="Close">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' +
      '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>' +
      '</svg>' +
      '</button>' +
      '<div class="tq-modal-header">' +
      '<div class="tq-shield-icon-badge"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg></div>' +
      '<div><h3 class="tq-modal-title">Security Verification</h3><span class="tq-modal-badge">Traffiq Defense</span></div>' +
      '</div>' +
      '<p class="tq-modal-desc">Please complete this quick human check to continue.</p>' +
      '<div class="tq-captcha-box" id="tq-box">' +
      '<div class="tq-slider-track" id="tq-trk">' +
      '<div class="tq-slider-fill" id="tq-fil"></div>' +
      '<span class="tq-slider-text" id="tq-txt">Slide to verify human ➔</span>' +
      '<div class="tq-slider-handle" id="tq-hdl"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg></div>' +
      '</div></div>' +
      '<div class="tq-modal-footer">' +
      '<div class="tq-footer-brand"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg><span>Secured by Traffiq AI Protection</span></div>' +
      '<span class="tq-verified-pill">Protected Store</span>' +
      '</div>' +
      '</div>';
    target.appendChild(m);
    var closeBtn = m.querySelector("#tq-c-btn");
    if (closeBtn) closeBtn.addEventListener("click", hideModal);
    m.addEventListener("click", function (e) { if (e.target === m) hideModal(); });
    setupSlider(m);
    return m;
  }

  function setupSlider(m) {
    var trk = m.querySelector("#tq-trk"), hdl = m.querySelector("#tq-hdl"), fil = m.querySelector("#tq-fil"), txt = m.querySelector("#tq-txt"), box = m.querySelector("#tq-box");
    var isDrag = false, startX = 0, max = 0;

    m._reset = function () {
      isDrag = false;
      if (hdl && hdl.style) hdl.style.transform = "translateX(0px)";
      if (fil && fil.style) fil.style.width = "0px";
      if (txt && txt.style) {
        txt.style.opacity = "1";
        txt.innerHTML = "Slide to verify human ➔";
      }
      if (box) box.className = "tq-captcha-box";
      if (hdl && hdl.style) hdl.style.display = "flex";
    };

    function start(e) {
      if (!box || box.classList.contains("tq-verifying") || box.classList.contains("tq-success")) return;
      isDrag = true;
      startX = e.touches ? e.touches[0].clientX : e.clientX;
      max = trk.getBoundingClientRect().width - hdl.getBoundingClientRect().width - 8;
    }

    function move(e) {
      if (!isDrag) return;
      var cx = e.touches ? e.touches[0].clientX : e.clientX;
      var d = Math.max(0, Math.min(cx - startX, max));
      hdl.style.transform = "translateX(" + d + "px)";
      fil.style.width = (d + 22) + "px";
      txt.style.opacity = String(Math.max(0, 1 - (d / max) * 1.5));
      if (d >= max * 0.92) {
        isDrag = false;
        success();
      }
    }

    function end() {
      if (!isDrag) return;
      isDrag = false;
      hdl.style.transition = "transform 0.2s";
      fil.style.transition = "width 0.2s";
      hdl.style.transform = "translateX(0px)";
      fil.style.width = "0px";
      txt.style.opacity = "1";
      setTimeout(function () {
        hdl.style.transition = "";
        fil.style.transition = "";
      }, 200);
    }

    function success() {
      box.className = "tq-captcha-box tq-verifying";
      txt.innerHTML = '<span class="tq-spinner"></span> Verifying...';
      txt.style.opacity = "1";
      var cid = getCid();
      var sid = getSid();
      (origFetch || fetch)(appUrl + "/api/protection/verify-challenge?shop=" + encodeURIComponent(shop), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopDomain: shop,
          clientId: cid,
          sessionKey: sid || cid,
          answer: "slider_verified",
          timestamp: Date.now()
        }),
      })
        .finally(function () {
          box.className = "tq-captcha-box tq-success";
          txt.innerHTML = "✓ Human Verified!";
          try { sessionStorage.setItem(KEY, "true"); } catch (e) { void e; }
          isArmed = false;
          activeProtectionMode = "ALLOW";
          setTimeout(function () {
            hideModal();
            resume();
          }, 450);
        });
    }

    if (hdl) {
      hdl.addEventListener("mousedown", start);
      hdl.addEventListener("touchstart", start, { passive: true });
    }
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
  }

  function showModal() {
    if (isDesignMode) return;
    var m = getModal();
    if (!m) return;
    if (!m.parentNode) {
      (document.body || document.documentElement).appendChild(m);
    }
    if (m._reset) m._reset();
    m.classList.add("tq-active");
    m.style.setProperty("display", "flex", "important");
    m.style.setProperty("opacity", "1", "important");
    m.style.setProperty("visibility", "visible", "important");
    m.style.setProperty("pointer-events", "auto", "important");
    m.style.setProperty("z-index", "2147483647", "important");
    try {
      document.documentElement.style.setProperty("overflow", "hidden", "important");
      if (document.body) document.body.style.setProperty("overflow", "hidden", "important");
    } catch (e) { void e; }
  }

  function hideModal() {
    var m = document.getElementById("traffiq-challenge-modal");
    if (m) {
      m.classList.remove("tq-active");
      m.style.setProperty("display", "none", "important");
      m.style.setProperty("opacity", "0", "important");
      m.style.setProperty("visibility", "hidden", "important");
      m.style.setProperty("pointer-events", "none", "important");
    }
    try {
      document.documentElement.style.removeProperty("overflow");
      if (document.body) document.body.style.removeProperty("overflow");
    } catch (e) { void e; }
  }

  // ==========================================
  // SAFE ACTION RESUMPTION ENGINE
  // ==========================================
  function resume() {
    if (!pending) return;
    var p = pending;
    pending = null;

    isResumingAction = true;

    try {
      if (p.type === "fetch") {
        p.orig.apply(window, p.args).then(p.res).catch(p.rej);
      } else if (p.isAddToCart) {
        resumeAddToCart(p);
      } else if (p.isBuyItNow) {
        resumeBuyItNow(p);
      } else if (p.isCheckout) {
        resumeCheckout(p);
      } else if (p.type === "submit" && p.form) {
        resumeFormSubmit(p.form);
      } else if (p.el) {
        resumeClick(p.el);
      }
    } catch (e) {
      console.warn("[Traffiq Protection] Resume error:", e);
    } finally {
      setTimeout(function () {
        isResumingAction = false;
      }, 600);
    }
  }

  function resumeAddToCart(p) {
    var form = p.form || (p.el && (p.el.form || (p.el.closest && p.el.closest("form"))));
    var btn = p.el || (form && form.querySelector('button[name="add"], [type="submit"], .product-form__submit'));
    var details = p.productDetails || extractCartProductDetails(form || btn);

    var handled = false;
    if (form) {
      try {
        var submitEvt;
        try {
          submitEvt = new SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: btn });
        } catch (err) {
          submitEvt = new Event("submit", { bubbles: true, cancelable: true });
        }
        submitEvt.__tq_bypass = true;
        var prevented = !form.dispatchEvent(submitEvt);
        if (prevented) {
          // Theme AJAX submit listener intercepted and started request
          handled = true;
        }
      } catch (e) { void e; }
    }

    if (!handled && btn) {
      try {
        var clickEvt = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
        clickEvt.__tq_bypass = true;
        btn.dispatchEvent(clickEvt);
        if (btn.click) btn.click();
        handled = true;
      } catch (e) { void e; }
    }

    if (!handled) {
      if (form) {
        try {
          var formData = new FormData(form);
          if (!formData.get("id") && details.variantId) {
            formData.set("id", details.variantId);
          }
          var variantId = formData.get("id");
          if (variantId && origFetch) {
            origFetch("/cart/add.js", {
              method: "POST",
              body: formData,
              headers: { "Accept": "application/json" }
            })
              .then(function (r) {
                if (r.ok) {
                  var cartDrawer = document.querySelector("cart-drawer") || document.querySelector("cart-notification");
                  if (cartDrawer && typeof cartDrawer.renderContents === "function") {
                    r.json().then(function () {
                      cartDrawer.renderContents({ sections: {} });
                    }).catch(function () {
                      window.location.href = "/cart";
                    });
                  } else {
                    window.location.href = "/cart";
                  }
                } else {
                  form.submit();
                }
              })
              .catch(function () {
                form.submit();
              });
            return;
          }
        } catch (e) { void e; }
        form.submit();
      } else if (details.variantId && origFetch) {
        origFetch("/cart/add.js", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({ id: details.variantId, quantity: details.quantity || 1 })
        }).then(function () {
          window.location.href = "/cart";
        });
      }
    }
  }

  function resumeBuyItNow(p) {
    var form = p.form || (p.el && (p.el.form || (p.el.closest && p.el.closest("form"))));
    var btn = p.el;
    var details = p.productDetails || extractCartProductDetails(form || btn);

    if (btn) {
      try {
        var clickEvt = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
        clickEvt.__tq_bypass = true;
        btn.dispatchEvent(clickEvt);
        if (btn.click) btn.click();
      } catch (e) { void e; }
    }

    var variantId = details.variantId;
    if (!variantId && form) {
      var idInput = form.querySelector('input[name="id"], select[name="id"]');
      if (idInput && idInput.value) variantId = idInput.value;
    }

    // Safety fallback: if Shopify Dynamic Checkout does not redirect within 500ms
    setTimeout(function () {
      if (window.location.pathname.indexOf("/checkouts") === -1 && window.location.pathname.indexOf("/checkout") === -1) {
        if (variantId) {
          var qty = details.quantity || 1;
          window.location.href = "/cart/" + encodeURIComponent(variantId) + ":" + encodeURIComponent(qty);
        } else {
          window.location.href = "/checkout";
        }
      }
    }, 500);
  }

  function resumeCheckout(p) {
    if (p.el) {
      if (p.el.tagName === "A" && p.el.href) {
        window.location.href = p.el.href;
        return;
      }
      try {
        var clickEvt = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
        clickEvt.__tq_bypass = true;
        p.el.dispatchEvent(clickEvt);
        if (p.el.click) p.el.click();
      } catch (e) { void e; }
    }
    if (p.form) {
      try {
        p.form.submit();
        return;
      } catch (e) { void e; }
    }
    setTimeout(function () {
      if (window.location.pathname.indexOf("/checkouts") === -1 && window.location.pathname.indexOf("/checkout") === -1) {
        window.location.href = "/checkout";
      }
    }, 400);
  }

  function resumeFormSubmit(form) {
    try {
      var submitEvt;
      try {
        submitEvt = new SubmitEvent("submit", { bubbles: true, cancelable: true });
      } catch (e) {
        submitEvt = new Event("submit", { bubbles: true, cancelable: true });
      }
      submitEvt.__tq_bypass = true;
      var prevented = !form.dispatchEvent(submitEvt);
      if (!prevented) {
        form.submit();
      }
    } catch (e) {
      form.submit();
    }
  }

  function resumeClick(el) {
    if (el.tagName === "A" && el.href) {
      window.location.href = el.href;
    } else {
      try {
        var clickEvt = new MouseEvent("click", { bubbles: true, cancelable: true, view: window });
        clickEvt.__tq_bypass = true;
        el.dispatchEvent(clickEvt);
      } catch (e) { void e; }
      if (el.click) {
        el.click();
      }
    }
  }
})();