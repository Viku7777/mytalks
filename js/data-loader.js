/**
 * Central data access layer.
 * Advisors prefer Firestore, then local JSON. Pricing prefers Firestore, then local JSON.
 */
(function () {
  function base() {
    return typeof window.MyTalksBase === "string" ? window.MyTalksBase : ".";
  }

  function escapeHtml(str) {
    if (str && typeof str === "object") return "";
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  async function loadJson(path) {
    const url = base() + "/data/" + path.replace(/^\//, "");
    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to load " + path);
    return res.json();
  }

  function advisorRank(advisor) {
    var rank = Number(advisor && advisor.rank);
    return rank > 0 ? rank : 100000;
  }

  function sortAdvisors(list) {
    return (list || []).slice().sort(function (a, b) {
      var diff = advisorRank(a) - advisorRank(b);
      if (diff) return diff;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }

  var advisorsCache = null;
  var ADVISOR_CACHE_KEY = "mytalks-advisors-v5";

  function waitForAdvisorDb(timeoutMs) {
    if (window.MyTalksDB && window.MyTalksDB.listAdvisors) {
      return Promise.resolve(window.MyTalksDB);
    }
    return new Promise(function (resolve) {
      var done = false;
      var timer = null;
      function finish(db) {
        if (done) return;
        done = true;
        if (timer) clearInterval(timer);
        resolve(db || null);
      }
      function onReady() {
        if (window.MyTalksDB && window.MyTalksDB.listAdvisors) finish(window.MyTalksDB);
      }
      document.addEventListener("mytalks:firestore-ready", onReady);
      timer = setInterval(onReady, 100);
      setTimeout(function () {
        finish((window.MyTalksDB && window.MyTalksDB.listAdvisors && window.MyTalksDB) || null);
      }, timeoutMs == null ? 8000 : timeoutMs);
    });
  }

  function readAdvisorCache() {
    try {
      var parsed = JSON.parse(sessionStorage.getItem(ADVISOR_CACHE_KEY) || "null");
      if (parsed && parsed.length) return sortAdvisors(parsed);
    } catch (err) {
      /* Ignore a bad cache and load fresh data. */
    }
    return null;
  }

  function publishAdvisors(list) {
    advisorsCache = list;
    try {
      sessionStorage.setItem(ADVISOR_CACHE_KEY, JSON.stringify(list));
    } catch (err) {
      /* Private mode can block storage. The in-memory list still works. */
    }
    document.dispatchEvent(
      new CustomEvent("mytalks:advisors-updated", { detail: list })
    );
  }

  var remoteAdvisorsPromise = null;

  function fetchRemoteAdvisors() {
    if (remoteAdvisorsPromise) return remoteAdvisorsPromise;
    remoteAdvisorsPromise = waitForAdvisorDb(8000)
      .then(async function (DB) {
        if (!DB || !DB.listAdvisors) return null;
        if (DB.ready) await DB.ready;
        return DB.listAdvisors();
      })
      .then(function (remote) {
        if (!remote || !remote.length) return null;
        var byId = {};
        (advisorsCache || []).forEach(function (a) {
          if (a && a.id) byId[a.id] = a;
        });
        var merged = remote.map(function (a) {
          var local = byId[a.id];
          if (!local) return a;
          return Object.assign({}, a, {
            name: local.name,
            photo: local.photo,
            bio: local.bio,
            education: local.education,
            imageAlt: local.imageAlt,
          });
        });
        var sorted = sortAdvisors(merged);
        publishAdvisors(sorted);
        return sorted;
      })
      .catch(function (err) {
        console.warn("Using local advisors fallback:", err);
        remoteAdvisorsPromise = null;
        return null;
      });
    return remoteAdvisorsPromise;
  }

  async function localAdvisors() {
    if (advisorsCache && advisorsCache.length) return advisorsCache.slice();
    var stored = readAdvisorCache();
    if (stored && stored.length) {
      advisorsCache = stored;
      return stored.slice();
    }
    var local = sortAdvisors(await loadJson("advisors.json"));
    advisorsCache = local;
    return local.slice();
  }

  async function getAdvisors() {
    var local = await localAdvisors();
    fetchRemoteAdvisors();
    return local;
  }

  async function getAdvisorById(id) {
    const list = await getAdvisors();
    return (
      list.find(function (a) {
        return String(a.id) === String(id);
      }) || null
    );
  }

  async function getTestimonials() {
    return loadJson("testimonials.json");
  }

  async function getFaqs() {
    return loadJson("faqs.json");
  }

  async function getBlogs() {
    return loadJson("blogs.json");
  }

  async function getBlogBySlug(slug) {
    const list = await getBlogs();
    return (
      list.find(function (b) {
        return b.slug === slug;
      }) || null
    );
  }

  async function getLocalPricing() {
    var data = await loadJson("pricing.json");
    if (!data.coupons) data.coupons = { SAFE10: 10 };
    data.source = "local";
    return data;
  }

  var DISCOUNT_CACHE_KEY = "mytalks-discount-v1";
  var cachedDiscountPercent = 0;

  try {
    var storedDiscount = sessionStorage.getItem(DISCOUNT_CACHE_KEY);
    if (storedDiscount != null && storedDiscount !== "") {
      cachedDiscountPercent = clampDiscountPercent(storedDiscount);
    }
  } catch (err) {
    /* Private mode can block storage. */
  }

  function clampDiscountPercent(value) {
    var n = Math.round(Number(value) || 0);
    if (n < 0) n = 0;
    if (n > 90) n = 90;
    return n;
  }

  function siteDiscountPercent() {
    return cachedDiscountPercent;
  }

  function setSiteDiscountPercent(value) {
    var next = clampDiscountPercent(value);
    var changed = next !== cachedDiscountPercent;
    cachedDiscountPercent = next;
    try {
      sessionStorage.setItem(DISCOUNT_CACHE_KEY, String(next));
    } catch (err) {
      /* Private mode can block storage. */
    }
    if (changed) {
      document.dispatchEvent(
        new CustomEvent("mytalks:pricing-updated", { detail: { percent: next } })
      );
    }
    return cachedDiscountPercent;
  }

  function charmPrice(amount) {
    var rounded = Math.round(Number(amount) || 0);
    if (rounded <= 0) return 0;
    return Math.max(49, Math.floor((rounded - 49) / 50) * 50 + 49);
  }

  function applyListenerDiscount(original, percent) {
    var base = Math.round(Number(original) || 0);
    var off = percent == null ? siteDiscountPercent() : clampDiscountPercent(percent);
    if (off <= 0 || base <= 0) return base;
    return charmPrice(base * (1 - off / 100));
  }

  function pricedAmount(original, percent) {
    var base = Math.round(Number(original) || 0);
    var off = percent == null ? siteDiscountPercent() : clampDiscountPercent(percent);
    var sale = applyListenerDiscount(base, off);
    return {
      original: base,
      price: sale,
      percent: off > 0 && sale < base ? off : 0,
    };
  }

  function priceMarkup(original, opts) {
    opts = opts || {};
    var info = pricedAmount(original, opts.percent);
    var unit = opts.unit ? " <small>" + escapeHtml(opts.unit) + "</small>" : "";
    if (!info.percent) {
      return "₹" + info.original + unit;
    }
    return (
      '<span class="price-now">₹' +
      info.price +
      "</span> <s class=\"price-was\">₹" +
      info.original +
      '</s> <span class="price-off">' +
      info.percent +
      "% off</span>" +
      unit
    );
  }

  function waitForMyTalksDB(timeoutMs) {
    timeoutMs = timeoutMs || 6000;
    if (window.MyTalksDB) return Promise.resolve(window.MyTalksDB);
    return new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        resolve(window.MyTalksDB || null);
      }
      document.addEventListener("mytalks:firestore-ready", finish, { once: true });
      document.addEventListener("mytalks:firebase-ready", finish, { once: true });
      setTimeout(finish, timeoutMs);
    });
  }

  async function getPricing() {
    var local = null;
    try {
      local = await getLocalPricing();
    } catch (err) {
      console.warn(err);
    }

    var DB = window.MyTalksDB || (await waitForMyTalksDB());
    if (DB && DB.getPricing) {
      try {
        if (DB.ready) await DB.ready;
        var remote = await DB.getPricing();
        if (remote) {
          if (!local) local = remote;
          else if (remote.listenerDiscountPercent != null) {
            local.listenerDiscountPercent = remote.listenerDiscountPercent;
          }
        }
      } catch (err) {
        console.warn("Using local pricing fallback:", err);
      }
    }

    if (!local) throw new Error("Pricing data unavailable");
    setSiteDiscountPercent(local.listenerDiscountPercent || 0);
    return local;
  }

  async function getServices() {
    return loadJson("services.json");
  }

  async function getCareers() {
    return loadJson("careers.json");
  }

  async function getDashboard() {
    // Always empty defaults — real sessions/tickets come from Firestore only.
    try {
      var data = await loadJson("dashboard.json");
      return {
        user: {
          name: "",
          email: "",
          walletBalance: (data.user && data.user.walletBalance) || 0,
          referralEarnings: (data.user && data.user.referralEarnings) || 0,
        },
        upcoming: [],
        past: [],
        invoices: [],
        notifications: [],
        tickets: [],
      };
    } catch (err) {
      return {
        user: { name: "", email: "", walletBalance: 0, referralEarnings: 0 },
        upcoming: [],
        past: [],
        invoices: [],
        notifications: [],
        tickets: [],
      };
    }
  }

  window.MyTalksData = {
    loadJson: loadJson,
    escapeHtml: escapeHtml,
    getAdvisors: getAdvisors,
    sortAdvisors: sortAdvisors,
    getAdvisorById: getAdvisorById,
    getTestimonials: getTestimonials,
    getFaqs: getFaqs,
    getBlogs: getBlogs,
    getBlogBySlug: getBlogBySlug,
    getPricing: getPricing,
    siteDiscountPercent: siteDiscountPercent,
    setSiteDiscountPercent: setSiteDiscountPercent,
    charmPrice: charmPrice,
    applyListenerDiscount: applyListenerDiscount,
    pricedAmount: pricedAmount,
    priceMarkup: priceMarkup,
    getServices: getServices,
    getCareers: getCareers,
    getDashboard: getDashboard,
  };
})();
