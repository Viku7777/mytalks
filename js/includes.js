(function () {
  function getBasePath() {
    const scripts = document.querySelectorAll("script[src]");
    for (let i = 0; i < scripts.length; i++) {
      const src = scripts[i].getAttribute("src") || "";
      if (src.includes("includes.js")) {
        if (src.startsWith("../")) return "..";
        return ".";
      }
    }
    const path = window.location.pathname;
    if (path.includes("/pages/")) return "..";
    return ".";
  }

  const BASE = getBasePath();

  // Queues Analytics hits until cookie consent starts Firebase Analytics.
  // Every public page loads this file, so page views and actions share one pipe.
  window.MyTalksAnalytics = (function () {
    var queue = [];
    var MAX = 40;

    function declined() {
      try {
        return localStorage.getItem("mytalks-cookies") === "declined";
      } catch (e) {
        return false;
      }
    }

    function sendNow(name, params) {
      var fb = window.MyTalksFirebase;
      if (!fb || typeof fb.logEvent !== "function") return false;
      if (typeof fb.analyticsReady === "function" && !fb.analyticsReady()) return false;
      fb.logEvent(name, params || {});
      return true;
    }

    function track(name, params) {
      if (!name || declined()) return;
      if (sendNow(name, params)) return;
      if (queue.length < MAX) queue.push({ name: name, params: params || {} });
    }

    function flush() {
      var items = queue.slice();
      queue = [];
      items.forEach(function (item) {
        track(item.name, item.params);
      });
    }

    document.addEventListener("mytalks:analytics-ready", flush);

    return {
      track: track,
      clear: function () {
        queue = [];
      },
    };
  })();

  function pageUrl(path) {
    // Extensionless public URLs: /pages/about (not about.html)
    return BASE + "/" + String(path || "").replace(/^\//, "").replace(/\.html$/i, "");
  }

  function rewriteLinks(root) {
    root.querySelectorAll("[data-link]").forEach(function (el) {
      const key = el.getAttribute("data-link");
      const map = {
        home: "/",
        about: pageUrl("pages/about"),
        how: pageUrl("pages/how-it-works"),
        services: pageUrl("pages/services"),
        advisors: pageUrl("pages/find-advisor"),
        pricing: pageUrl("pages/pricing"),
        testimonials: pageUrl("pages/testimonials"),
        blog: pageUrl("pages/blog"),
        faq: pageUrl("pages/faq"),
        contact: pageUrl("pages/contact"),
        book: pageUrl("pages/find-advisor"),
        login: pageUrl("pages/login"),
        register: pageUrl("pages/register"),
        dashboard: pageUrl("pages/dashboard"),
        admin: pageUrl("pages/admin"),
        help: pageUrl("pages/help-center"),
        support: pageUrl("pages/support"),
        careers: pageUrl("pages/careers"),
        become: pageUrl("pages/become-advisor"),
        privacy: pageUrl("pages/privacy"),
        terms: pageUrl("pages/terms"),
        cookie: pageUrl("pages/cookie-policy"),
        refund: pageUrl("pages/refund-policy"),
        cancellation: pageUrl("pages/cancellation-policy"),
        disclaimer: pageUrl("pages/disclaimer"),
        community: pageUrl("pages/community-guidelines"),
        conduct: pageUrl("pages/code-of-conduct"),
        safety: pageUrl("pages/safety-policy"),
        emergency: pageUrl("pages/emergency"),
      };
      if (map[key]) el.setAttribute("href", map[key]);
    });
    root.querySelectorAll("[data-brand]").forEach(function (img) {
      img.src = BASE + "/assets/brand/" + img.getAttribute("data-brand");
    });
  }

  function pageKey(pathOrHref) {
    var seg = String(pathOrHref || "")
      .split("?")[0]
      .split("#")[0]
      .replace(/\/+$/, "")
      .split("/")
      .pop();
    if (!seg || seg === "." || seg === "..") return "index";
    return seg.replace(/\.html$/i, "") || "index";
  }

  function markActiveNav(root) {
    const current = pageKey(window.location.pathname);
    root.querySelectorAll("a[data-link]").forEach(function (a) {
      const href = a.getAttribute("href") || "";
      if (pageKey(href) === current) a.classList.add("is-active");
    });
  }

  async function loadPartial(selector, file) {
    const el = document.querySelector(selector);
    if (!el) return null;
    try {
      const res = await fetch(BASE + "/partials/" + file);
      if (!res.ok) throw new Error("Failed to load " + file);
      el.innerHTML = await res.text();
      rewriteLinks(el);
      markActiveNav(el);
      return el;
    } catch (err) {
      console.warn(err);
      el.innerHTML =
        '<div class="container" style="padding:1rem 0;color:#ef4444">Unable to load layout. Please serve this site via a local server (e.g. <code>npx serve</code>).</div>';
      return el;
    }
  }

  function initMobileNav(headerRoot) {
    if (!headerRoot) return;
    const toggle = headerRoot.querySelector(".nav-toggle");
    const mobile = headerRoot.querySelector(".mobile-nav");
    if (!toggle || !mobile) return;

    function setOpen(open) {
      mobile.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      document.body.style.overflow = open ? "hidden" : "";
    }

    toggle.addEventListener("click", function () {
      setOpen(!mobile.classList.contains("is-open"));
    });
    function closeMobile() {
      setOpen(false);
    }
    mobile.querySelectorAll("a, [data-logout]").forEach(function (item) {
      item.addEventListener("click", closeMobile);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && mobile.classList.contains("is-open")) {
        closeMobile();
      }
    });
  }

  var GTM_ID = "GTM-KJ9864MH";
  var GOOGLE_ADS_ID = "AW-18546580616";
  var META_PIXEL_ID = "2605677083229760";

  function trackMeta(eventName, params) {
    try {
      if (typeof window.fbq !== "function") return;
      window.fbq("track", eventName, params || {});
    } catch (e) {
      /* Marketing pixels must never break the page */
    }
  }

  window.MyTalksPixel = { track: trackMeta };

  function loadGoogleTagManager() {
    if (window.__mytalksGtmLoaded) return;
    try {
      if (localStorage.getItem("mytalks-cookies") !== "accepted") return;
    } catch (e) {
      return;
    }
    window.__mytalksGtmLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () {
      window.dataLayer.push(arguments);
    };
    window.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
    if (!document.querySelector('script[src*="id=' + GOOGLE_ADS_ID + '"]')) {
      window.gtag("js", new Date());
      window.gtag("config", GOOGLE_ADS_ID);
      var ads = document.createElement("script");
      ads.async = true;
      ads.src = "https://www.googletagmanager.com/gtag/js?id=" + GOOGLE_ADS_ID;
      document.head.appendChild(ads);
    }
    var gtm = document.createElement("script");
    gtm.async = true;
    gtm.src = "https://www.googletagmanager.com/gtm.js?id=" + GTM_ID;
    document.head.appendChild(gtm);
  }

  function loadMetaPixel() {
    if (window.__mytalksMetaPixelLoaded) return;
    try {
      if (localStorage.getItem("mytalks-cookies") !== "accepted") return;
    } catch (e) {
      return;
    }
    window.__mytalksMetaPixelLoaded = true;
    !(function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = !0;
      n.version = "2.0";
      n.queue = [];
      t = b.createElement(e);
      t.async = !0;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    window.fbq("init", META_PIXEL_ID);
    window.fbq("track", "PageView");
  }

  document.addEventListener("mytalks:cookies-accepted", loadGoogleTagManager);
  document.addEventListener("mytalks:cookies-accepted", loadMetaPixel);
  document.addEventListener("mytalks:cookies-accepted", function loadFirebaseAnalytics() {
    var sdk = "https://www.gstatic.com/firebasejs/11.0.2/firebase-analytics-compat.js";
    function start() {
      if (window.MyTalksFirebase && typeof MyTalksFirebase.initAnalytics === "function") {
        MyTalksFirebase.initAnalytics();
      }
    }
    if (window.firebase && typeof firebase.analytics === "function") {
      start();
      return;
    }
    loadScript(sdk).then(start).catch(function (analyticsErr) {
      console.warn("Firebase Analytics SDK failed to load:", analyticsErr);
    });
  });

  function initCookieBanner(root) {
    if (!root) return;
    const banner = root.querySelector(".cookie-banner");
    if (!banner) return;
    if (localStorage.getItem("mytalks-cookies")) return;
    banner.classList.add("is-visible");
    root.querySelectorAll("[data-cookie-accept]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        localStorage.setItem("mytalks-cookies", "accepted");
        banner.classList.remove("is-visible");
        document.dispatchEvent(new CustomEvent("mytalks:cookies-accepted"));
        if (window.MyTalksAnalytics) {
          window.MyTalksAnalytics.track("cookie_consent", { status: "accepted" });
        }
      });
    });
    root.querySelectorAll("[data-cookie-decline]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        localStorage.setItem("mytalks-cookies", "declined");
        banner.classList.remove("is-visible");
        if (window.MyTalksAnalytics) window.MyTalksAnalytics.clear();
      });
    });
  }

  var lastTapAt = 0;
  var lastTapKey = "";

  function mailTap(el) {
    if (!window.MyTalksVisit || !el) return;
    var path = window.location.pathname || "/";
    if (/\/pages\/admin/.test(path)) return;
    if (el.classList && el.classList.contains("skip-link")) return;
    if (el.closest && (el.closest("[data-topic-ask]") || el.closest("[data-topic-hook]"))) return;
    var href = el.getAttribute("href") || "";
    if (href && href.charAt(0) !== "#" && !/^(mailto:|tel:|javascript:)/i.test(href)) {
      try {
        var next = new URL(href, window.location.href);
        if (next.origin === window.location.origin) return;
      } catch (err) {}
    }
    var text = (el.getAttribute("aria-label") || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (!text) return;
    var key = text + "|" + href;
    var now = Date.now();
    if (key === lastTapKey && now - lastTapAt < 500) return;
    lastTapKey = key;
    lastTapAt = now;
    window.MyTalksVisit.track("tap", {
      target: text,
      label: (el.getAttribute("data-link") || el.getAttribute("data-topic") || href).slice(0, 160),
    });
  }

  function trackClick(event) {
    var el = event.target && event.target.closest ? event.target.closest("a, button") : null;
    if (!el) return;
    mailTap(el);
    if (!window.MyTalksAnalytics) return;
    var href = el.getAttribute("href") || "";
    var text = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80);
    var pagePath = window.location.pathname || "/";
    var share = el.closest("[data-share]");
    if (share) {
      window.MyTalksAnalytics.track("share", {
        method: share.getAttribute("data-share") || "copy",
        content_type: "blog",
        page_path: pagePath,
      });
      return;
    }
    if (/twitter\.com\/intent|x\.com\/intent/i.test(href)) {
      window.MyTalksAnalytics.track("share", {
        method: "twitter",
        content_type: "blog",
        page_path: pagePath,
      });
      return;
    }
    var cta = "";
    if (/book-session/i.test(href)) cta = "book_session";
    else if (/find-advisor/i.test(href)) cta = "find_advisor";
    else if (/become-advisor/i.test(href)) cta = "become_advisor";
    else if (/\/register/i.test(href) || /pages\/register/i.test(href)) cta = "register";
    else if (/\/login/i.test(href) || /pages\/login/i.test(href)) cta = "login";
    else if (/\/contact/i.test(href) || /pages\/contact/i.test(href)) cta = "contact";
    else if (/\/pricing/i.test(href) || /pages\/pricing/i.test(href)) cta = "pricing";
    else if (/advisor-profile/i.test(href)) cta = "advisor_profile";
    if (!cta) return;
    var advisorId = "";
    var planId = "";
    try {
      var query = href.split("?")[1] || "";
      var params = new URLSearchParams(query);
      advisorId = params.get("advisor") || "";
      planId = params.get("duration") || params.get("id") || "";
    } catch (e) {
      advisorId = "";
    }
    window.MyTalksAnalytics.track("cta_click", {
      cta_name: cta,
      link_text: text,
      page_path: pagePath,
    });
    if (cta === "book_session") {
      try {
        if (typeof window.gtag === "function") {
          window.gtag("event", "book_session", {
            send_to: GOOGLE_ADS_ID,
            advisor_id: advisorId || "",
            page_path: pagePath,
          });
        }
      } catch (e) {
        /* Ads must never block the booking link */
      }
    }
    if (cta === "book_session" && advisorId) {
      window.MyTalksAnalytics.track("select_item", {
        item_id: advisorId,
        item_list_name: "advisors",
        page_path: pagePath,
      });
    }
    if (cta === "book_session" && planId) {
      window.MyTalksAnalytics.track("select_item", {
        item_id: planId,
        item_list_name: "pricing",
        page_path: pagePath,
      });
    }
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      if (document.querySelector('script[data-src="' + src + '"], script[src="' + src + '"]')) {
        resolve();
        return;
      }
      var s = document.createElement("script");
      s.src = src;
      s.setAttribute("data-src", src);
      s.onload = function () {
        resolve();
      };
      s.onerror = function () {
        reject(new Error("Failed to load " + src));
      };
      document.body.appendChild(s);
    });
  }

  async function loadFirebaseStack() {
    var sdk = "https://www.gstatic.com/firebasejs/11.0.2";
    try {
      if (!window.MyTalksFirebase) {
        await loadScript(sdk + "/firebase-app-compat.js");
        await Promise.all([
          loadScript(sdk + "/firebase-auth-compat.js"),
          loadScript(sdk + "/firebase-firestore-compat.js"),
        ]);
        await loadScript(BASE + "/js/firebase-config.js");
      }
      try {
        if (!window.MyTalksErrors) {
          await loadScript(BASE + "/js/error-reporting.js");
        }
      } catch (errReportErr) {
        /* Error reporting optional */
      }
      if (!window.MyTalksDB) {
        await loadScript(BASE + "/js/firestore.js?v=202701021");
      }
      if (!window.MyTalksAuth) {
        await loadScript(BASE + "/js/auth.js");
      }
      await loadScript(BASE + "/js/auth-ui.js");
    } catch (err) {
      console.warn("Firebase stack failed to load:", err);
    }
  }

  function applySessionHintToHeader(headerRoot) {
    if (!headerRoot) return;
    var hint = null;
    try {
      hint = JSON.parse(localStorage.getItem("mytalks-session") || "null");
    } catch (e) {
      hint = null;
    }
    var isUser = !!(hint && hint.uid);
    document.documentElement.setAttribute(
      "data-auth-state",
      isUser ? "user" : "guest"
    );
    headerRoot.querySelectorAll("[data-auth-guest]").forEach(function (el) {
      el.hidden = isUser;
      el.setAttribute("aria-hidden", isUser ? "true" : "false");
    });
    headerRoot.querySelectorAll("[data-auth-user]").forEach(function (el) {
      el.hidden = !isUser;
      el.setAttribute("aria-hidden", isUser ? "false" : "true");
    });
    if (isUser) {
      headerRoot.querySelectorAll("[data-auth-name]").forEach(function (el) {
        el.textContent = hint.name || "Account";
        if (hint.email) el.setAttribute("title", hint.email);
      });
      var adminUid = "";
      try {
        adminUid = localStorage.getItem("mytalks-admin-uid") || "";
      } catch (e) {
        adminUid = "";
      }
      if (adminUid && adminUid === hint.uid) {
        document.documentElement.setAttribute("data-admin", "true");
        headerRoot.querySelectorAll("[data-auth-admin]").forEach(function (el) {
          el.hidden = false;
          el.setAttribute("aria-hidden", "false");
        });
      }
    }
  }

  var PAGE_LABELS = {
    index: "Home",
    about: "About",
    "how-it-works": "How it works",
    services: "Services",
    "find-advisor": "Find an advisor",
    pricing: "Pricing",
    testimonials: "Testimonials",
    blog: "Blog",
    "blog-details": "Blog article",
    faq: "FAQ",
    contact: "Contact",
    "book-session": "Book a session",
    login: "Log in",
    register: "Create account",
    dashboard: "Dashboard",
    "help-center": "Help center",
    support: "Support",
    careers: "Careers",
    "become-advisor": "Become an advisor",
    privacy: "Privacy",
    terms: "Terms",
    "cookie-policy": "Cookie policy",
    "refund-policy": "Refund policy",
    "cancellation-policy": "Cancellation policy",
    disclaimer: "Disclaimer",
    "community-guidelines": "Community guidelines",
    "code-of-conduct": "Code of conduct",
    "safety-policy": "Safety policy",
    emergency: "Emergency",
    "advisor-profile": "Advisor profile",
  };

  function waitForHeading(selector, ms) {
    return new Promise(function (resolve) {
      var started = Date.now();
      function look() {
        var el = document.querySelector(selector);
        var text = el ? String(el.textContent || "").trim() : "";
        if (text && text !== "Advisor not found.") {
          resolve(text);
          return;
        }
        if (Date.now() - started >= ms) {
          resolve("");
          return;
        }
        setTimeout(look, 200);
      }
      look();
    });
  }

  function visitStamp(mode, page) {
    var key = mode + "|" + page;
    try {
      var prev = sessionStorage.getItem("mytalks-visit-key") || "";
      var at = Number(sessionStorage.getItem("mytalks-visit-at") || 0);
      if (prev === key && Date.now() - at < 8 * 1000) return false;
      sessionStorage.setItem("mytalks-visit-key", key);
      sessionStorage.setItem("mytalks-visit-at", String(Date.now()));
    } catch (err) {
      /* private mode still sends once */
    }
    return true;
  }

  function deviceComes() {
    try {
      return Number(localStorage.getItem("mytalks-come-count") || 0) || 0;
    } catch (err) {
      return 0;
    }
  }

  function bumpDeviceComes() {
    try {
      var n = deviceComes() + 1;
      localStorage.setItem("mytalks-come-count", String(n));
      return n;
    } catch (err) {
      return 0;
    }
  }

  function visitPayload(page, extra) {
    extra = extra || {};
    var eventName = extra.event || "page_open";
    var path = (window.location.pathname || "/") + (window.location.search || "");
    var comes = eventName === "page_open" ? bumpDeviceComes() : deviceComes();
    return {
      path: path,
      page: page === "index" ? "home" : page,
      event: eventName,
      screen: extra.screen || (page === "index" ? "home" : page),
      target: extra.target || "",
      label: extra.label || "",
      comes: comes,
    };
  }

  function sendVisitBeacon(payload) {
    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon("/api/visit", blob)) return true;
      }
    } catch (err) {}
    fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      keepalive: true,
    }).catch(function () {});
    return true;
  }

  function postVisit(page, token, user, extra) {
    extra = extra || {};
    var eventName = extra.event || "page_open";
    var path = (window.location.pathname || "/") + (window.location.search || "");
    var payload = visitPayload(page, extra);
    if (eventName === "page_open" && !visitStamp(token ? "user" : "guest", page + path)) {
      return Promise.resolve();
    }
    if (eventName !== "page_open") {
      sendVisitBeacon(payload);
      return Promise.resolve();
    }
    var headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = "Bearer " + token;
    return fetch("/api/visit", {
      method: "POST",
      headers: headers,
      body: JSON.stringify(payload),
      keepalive: true,
    })
      .then(function (res) {
        return res.json();
      })
      .then(function (data) {
        if (eventName !== "page_open") return null;
        if (!user || !user.uid || !data || !data.ip || !window.MyTalksDB || !window.MyTalksDB.recordUserIp) {
          return null;
        }
        return window.MyTalksDB.recordUserIp(user, {
          ip: data.ip,
          path: path,
          page: page === "index" ? "home" : page,
        }).then(function (saved) {
          if (!saved || !saved.isNewIp || !token) return null;
          return fetch((window.MyTalksBase || "") + "/api/admin-notice", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + token,
            },
            body: JSON.stringify({
              kind: "ip",
              path: path,
              page: page === "index" ? "home" : page,
              hits: saved.hits || 1,
            }),
            keepalive: true,
          });
        });
      })
      .then(function () {
        if (user && user.uid) {
          document.dispatchEvent(new CustomEvent("mytalks:ip-saved", { detail: { uid: user.uid } }));
        }
      })
      .catch(function (err) {
        console.warn("Visit IP was not saved:", err);
      });
  }

  function postVisitForUser(page, user, extra) {
    if (user && user.getIdToken) {
      user.getIdToken().then(function (token) {
        postVisit(page, token || "", user, extra);
      }).catch(function () {
        postVisit(page, "", user, extra);
      });
      return;
    }
    postVisit(page, "", null, extra);
  }

  function trackVisitEvent(eventName, extra) {
    extra = extra || {};
    extra.event = eventName || "tap";
    extra.screen = extra.screen || pageKey(window.location.pathname);
    var page = extra.screen === "home" || extra.screen === "index" ? "index" : extra.screen;
    sendVisitBeacon(visitPayload(page, extra));
  }

  window.MyTalksVisit = { track: trackVisitEvent };

  function recordSiteVisit(key) {
    if (key === "google-callback") return;
    var staff = key === "admin" || key === "admin-user" || key === "admin-advisor";
    var hinted = false;
    try {
      hinted = !!(JSON.parse(localStorage.getItem("mytalks-session") || "null") || {}).uid;
    } catch (err) {
      hinted = false;
    }
    function recordSignedIn() {
      ensureFirebase().then(function () {
        var auth = window.MyTalksAuth;
        var ready = auth && auth.ready ? auth.ready : Promise.resolve(auth && auth.getUser ? auth.getUser() : null);
        Promise.resolve(ready).then(function (user) {
          if (staff && (!user || !user.uid)) return;
          postVisitForUser(key, user);
        }).catch(function () {
          if (!staff) postVisit(key, "");
        });
      });
    }
    if (staff) {
      recordSignedIn();
      return;
    }
    if (!hinted) {
      var sendGuest = function () {
        postVisit(key, "");
      };
      if (key === "index" && window.requestIdleCallback) requestIdleCallback(sendGuest, { timeout: 1500 });
      else if (key === "index") setTimeout(sendGuest, 400);
      else sendGuest();
      return;
    }
    if (key === "index") return;
    recordSignedIn();
  }

  async function trackSignedInPage() {
    var auth = window.MyTalksAuth;
    var user = auth && auth.getUser ? auth.getUser() : null;
    if ((!user || !user.uid) && auth && auth.ready) {
      try {
        user = await auth.ready;
      } catch (err) {
        user = null;
      }
    }
    if (!user || !user.uid || !window.MyTalksDB || !window.MyTalksDB.recordActivity) return;
    var path = window.location.pathname || "/";
    var key = pageKey(path);
    if (
      key === "admin" ||
      key === "admin-user" ||
      key === "admin-advisor" ||
      key === "google-callback" ||
      key === "book-session"
    ) {
      return;
    }
    var params = new URLSearchParams(window.location.search);
    var advisorId = key === "advisor-profile" ? params.get("id") || "" : "";
    var advisorName = "";
    if (key === "advisor-profile") advisorName = await waitForHeading("[data-advisor-profile] h1", 6000);
    var label = PAGE_LABELS[key] || key;
    if (key === "blog-details") {
      var article = await waitForHeading("h1", 2500);
      var slug = params.get("slug") || "";
      label = article || (slug ? "Blog · " + slug : label);
    }
    if (advisorName) label = advisorName;
    window.MyTalksDB.recordActivity(user, {
      kind: key === "advisor-profile" ? "advisor" : "page",
      action: "view",
      page: key,
      path: path,
      label: label,
      advisorId: advisorId,
      advisorName: advisorName,
      detail: advisorName ? "Opened the profile" : "",
    }).catch(function (err) {
      console.warn("Page activity was not saved:", err);
    });
  }

  var firebaseStack = null;
  function ensureFirebase() {
    if (!firebaseStack) firebaseStack = loadFirebaseStack();
    return firebaseStack;
  }

  function scheduleHelp(key) {
    if (
      key === "admin" ||
      key === "admin-user" ||
      key === "admin-advisor" ||
      key === "google-callback" ||
      key === "book-session" ||
      key === "login" ||
      key === "register" ||
      key === "index"
    ) {
      return;
    }
    try {
      if (localStorage.getItem("mytalks-help-offer-3") === "1") return;
    } catch (err) {
      return;
    }
    var started = Date.now();
    try {
      var saved = Number(sessionStorage.getItem("mytalks-help-started") || 0);
      if (saved) started = saved;
      else sessionStorage.setItem("mytalks-help-started", String(started));
    } catch (err) {
      /* keep the in-memory start */
    }
    var wait = Math.max(0, 25000 - (Date.now() - started));
    function tryOpen() {
      if (document.querySelector(".cookie-banner.is-visible")) {
        setTimeout(tryOpen, 2500);
        return;
      }
      openHelpDialog();
    }
    setTimeout(tryOpen, wait);
  }

  function dismissHelp(dialog) {
    try {
      localStorage.setItem("mytalks-help-offer-3", "1");
    } catch (err) {
      /* still close the dialog */
    }
    if (dialog && dialog.parentNode) dialog.parentNode.removeChild(dialog);
    document.body.style.overflow = "";
  }

  function openHelpDialog() {
    if (document.getElementById("help-dialog")) return;
    try {
      if (localStorage.getItem("mytalks-help-offer-3") === "1") return;
      localStorage.setItem("mytalks-help-offer-3", "1");
    } catch (err) {
      return;
    }
    var dialog = document.createElement("div");
    dialog.className = "help-dialog";
    dialog.id = "help-dialog";
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "help-dialog-title");
    dialog.innerHTML =
      '<div class="help-dialog__card">' +
      '<button type="button" class="help-dialog__close" aria-label="Close">&times;</button>' +
      '<div class="help-dialog__mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg></div>' +
      '<h2 id="help-dialog-title">Need any help?</h2>' +
      "<p>Questions about a session, a booking, or the site? Message us on WhatsApp and we will help.</p>" +
      '<a class="help-dialog__wa" href="https://wa.me/917777050076?text=Hi%20MyTalk%2C%20I%20need%20some%20help." target="_blank" rel="noopener noreferrer">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>' +
      "Message on WhatsApp</a></div>";
    document.body.appendChild(dialog);
    document.body.style.overflow = "hidden";
    var close = dialog.querySelector(".help-dialog__close");
    if (close) close.focus();
    dialog.addEventListener("click", function (event) {
      if (event.target.closest(".help-dialog__close")) dismissHelp(dialog);
    });
    dialog.querySelector(".help-dialog__wa").addEventListener("click", function () {
      dismissHelp(dialog);
    });
    document.addEventListener("keydown", function onKey(event) {
      if (event.key !== "Escape") return;
      document.removeEventListener("keydown", onKey);
      dismissHelp(dialog);
    });
  }

  async function init() {
    const [header, footer, cookie] = await Promise.all([
      loadPartial("#header-root", "header.html"),
      loadPartial("#footer-root", "footer.html"),
      loadPartial("#cookie-root", "cookie-banner.html"),
    ]);
    applySessionHintToHeader(header);
    initMobileNav(header);
    initCookieBanner(cookie);
    document.dispatchEvent(new CustomEvent("mytalks:layout-ready"));
    function dispatchStoredConsent() {
      try {
        if (localStorage.getItem("mytalks-cookies") === "accepted") {
          document.dispatchEvent(new CustomEvent("mytalks:cookies-accepted"));
        }
      } catch (e) {
        /* storage unavailable */
      }
    }
    var key = pageKey(window.location.pathname);
    scheduleHelp(key);
    recordSiteVisit(key);
    var needFirebaseNow =
      key === "login" ||
      key === "register" ||
      key === "dashboard" ||
      key === "book-session" ||
      key === "admin" ||
      key === "admin-user" ||
      key === "admin-advisor";
    function bootFirebase() {
      ensureFirebase().then(function () {
        dispatchStoredConsent();
        trackSignedInPage();
        if (key !== "index") return;
        var auth = window.MyTalksAuth;
        var ready = auth && auth.ready ? auth.ready : Promise.resolve(auth && auth.getUser ? auth.getUser() : null);
        Promise.resolve(ready)
          .then(function (user) {
            postVisitForUser("index", user);
          })
          .catch(function () {});
      });
    }
    if (needFirebaseNow) {
      await ensureFirebase();
      dispatchStoredConsent();
      trackSignedInPage();
    } else {
      var started = false;
      var kick = function () {
        if (started) return;
        started = true;
        bootFirebase();
      };
      window.addEventListener("pointerdown", kick, { once: true, passive: true });
      window.addEventListener("keydown", kick, { once: true });
      if (typeof requestIdleCallback === "function") requestIdleCallback(kick, { timeout: 2500 });
      else setTimeout(kick, 1800);
    }
  }

  document.addEventListener("click", trackClick, true);
  window.MyTalksBase = BASE;
  init();
})();
