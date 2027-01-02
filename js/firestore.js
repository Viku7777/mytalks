/**
 * Firestore data layer for tickets, bookings, contacts, advisors, and pricing.
 * Public advisor lists fall back to JSON when Firestore has no advisors yet.
 */
(function () {
  var COL = {
    tickets: "tickets",
    bookings: "bookings",
    contacts: "contacts",
    settings: "settings",
    users: "users",
    bookingVisits: "booking_visits",
    visitorIps: "visitor_ips",
    activity: "activity",
    advisors: "advisors",
    transactions: "transactions",
    coupons: "coupons",
  };

  function blockedError() {
    var err = new Error(
      "Your account has been blocked. Please contact support."
    );
    err.code = "auth/account-blocked";
    return err;
  }

  var readyResolve;
  var ready = new Promise(function (resolve) {
    readyResolve = resolve;
  });

  function db() {
    return window.MyTalksFirebase && window.MyTalksFirebase.db
      ? window.MyTalksFirebase.db
      : null;
  }

  function waitForDb(timeoutMs) {
    timeoutMs = timeoutMs || 8000;
    if (db()) return Promise.resolve(db());
    return new Promise(function (resolve) {
      var done = false;
      function finish(value) {
        if (done) return;
        done = true;
        resolve(value);
      }
      document.addEventListener(
        "mytalks:firestore-ready",
        function () {
          finish(db());
        },
        { once: true }
      );
      setTimeout(function () {
        finish(db());
      }, timeoutMs);
    });
  }

  function ticketId() {
    var n = Date.now().toString(36).toUpperCase().slice(-5);
    var r = Math.floor(Math.random() * 36)
      .toString(36)
      .toUpperCase();
    return "T-" + n + r;
  }

  function bookingId() {
    return "B-" + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1000);
  }

  function toMillis(value) {
    if (!value) return null;
    if (typeof value.toDate === "function") return value.toDate().toISOString();
    if (value instanceof Date) return value.toISOString();
    return value;
  }

  function normalizeDoc(id, data) {
    var out = Object.assign({ id: id }, data || {});
    ["createdAt", "updatedAt", "lastLoginAt", "visitedAt", "lastSeenAt", "lastBookingPageVisitAt", "lastIpAt"].forEach(function (key) {
      if (out[key]) out[key] = toMillis(out[key]);
    });
    return out;
  }

  function providerFromUser(user) {
    if (!user || !user.providerData || !user.providerData.length) return "password";
    return user.providerData[0].providerId || "password";
  }

  async function getUserProfile(uid) {
    var firestore = await waitForDb();
    if (!firestore || !uid) return null;
    var snap = await firestore.collection(COL.users).doc(uid).get();
    if (!snap.exists) return null;
    return normalizeDoc(snap.id, snap.data());
  }

  /**
   * Create or update users/{uid}. New accounts get is_block: false + timestamps.
   * Throws auth/account-blocked when is_block is true.
   */
  async function upsertUserProfile(user, extras, options) {
    extras = extras || {};
    options = options || {};
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    if (!user || !user.uid) throw new Error("Missing auth user.");

    var ref = firestore.collection(COL.users).doc(user.uid);
    var now = firebase.firestore.FieldValue.serverTimestamp();
    var clientNow = new Date().toISOString();
    var name = String(extras.name != null ? extras.name : user.displayName || "").trim();
    var email = String(extras.email != null ? extras.email : user.email || "")
      .trim()
      .toLowerCase();
    var phone = String(
      extras.phone != null ? extras.phone : user.phoneNumber || ""
    ).trim();

    var result = await firestore.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) {
          var created = {
            uid: user.uid,
            name: name,
            displayName: name,
            email: email,
            phone: phone,
            photoURL: user.photoURL || "",
            provider: providerFromUser(user),
            emailVerified: !!user.emailVerified,
            is_block: false,
            role: "user",
            createdAt: now,
            updatedAt: now,
            lastLoginAt: now,
            createdAtClient: clientNow,
            lastLoginAtClient: clientNow,
            timezone:
              (Intl.DateTimeFormat &&
                Intl.DateTimeFormat().resolvedOptions().timeZone) ||
              "",
            userAgent: (typeof navigator !== "undefined" && navigator.userAgent) || "",
            platform: (typeof navigator !== "undefined" && navigator.platform) || "",
            locale: (typeof navigator !== "undefined" && navigator.language) || "",
          };
          tx.set(ref, created);
          return Object.assign({ isNew: true }, created);
        }

        var existing = snap.data() || {};
        if (existing.is_block === true) {
          throw blockedError();
        }

        var patch = {
          name: name || existing.name || "",
          displayName: name || existing.displayName || existing.name || "",
          email: email || existing.email || "",
          photoURL: user.photoURL || existing.photoURL || "",
          provider: providerFromUser(user) || existing.provider || "password",
          emailVerified: !!user.emailVerified,
          updatedAt: now,
          lastLoginAt: now,
          lastLoginAtClient: clientNow,
          timezone:
            (Intl.DateTimeFormat &&
              Intl.DateTimeFormat().resolvedOptions().timeZone) ||
            existing.timezone ||
            "",
          userAgent: (typeof navigator !== "undefined" && navigator.userAgent) || "",
        };

        if (phone) patch.phone = phone;
        if (options.touchOnly) {
          patch = {
            lastLoginAt: now,
            lastLoginAtClient: clientNow,
            updatedAt: now,
            emailVerified: !!user.emailVerified,
          };
        }

        // Leave role, is_block, uid, and createdAt untouched. Rules reject changes to those.
        tx.set(ref, patch, { merge: true });
        return Object.assign({}, existing, patch, { is_block: existing.is_block === true });
      });
    });

    return normalizeDoc(user.uid, result);
  }

  async function assertUserNotBlocked(uid) {
    var profile = await getUserProfile(uid);
    if (profile && profile.is_block === true) {
      throw blockedError();
    }
    return profile;
  }

  async function updateUserProfile(uid, fields) {
    var firestore = await waitForDb();
    if (!firestore || !uid) throw new Error("Firestore is not available.");
    var safe = Object.assign({}, fields || {});
    delete safe.is_block;
    delete safe.uid;
    delete safe.createdAt;
    safe.updatedAt = firebase.firestore.FieldValue.serverTimestamp();
    await firestore.collection(COL.users).doc(uid).set(safe, { merge: true });
    return getUserProfile(uid);
  }

  async function recordUserIp(user, info) {
    info = info || {};
    var ip = String(info.ip || "").trim();
    if (!user || !user.uid || !ip) return null;
    var firestore = await waitForDb();
    if (!firestore) return null;
    var ref = firestore.collection(COL.users).doc(user.uid);
    var nowIso = new Date().toISOString();
    var page = String(info.page || "").slice(0, 80);
    var path = String(info.path || "").slice(0, 300);
    var isNewIp = false;
    var visitCount = 1;
    await firestore.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) return;
        var data = snap.data() || {};
        var ips = Array.isArray(data.ips) ? data.ips.map(function (entry) {
          return Object.assign({}, entry);
        }) : [];
        var found = null;
        ips.forEach(function (entry) {
          if (entry && entry.ip === ip) found = entry;
        });
        var createdIp = false;
        if (found) {
          found.lastSeenAt = nowIso;
          found.hits = (Number(found.hits) || 1) + 1;
          found.lastPath = path;
          found.lastPage = page;
          visitCount = found.hits;
        } else {
          createdIp = true;
          visitCount = 1;
          ips.unshift({
            ip: ip,
            firstSeenAt: nowIso,
            lastSeenAt: nowIso,
            hits: 1,
            lastPath: path,
            lastPage: page,
          });
        }
        isNewIp = createdIp;
        ips.sort(function (a, b) {
          return String(b.lastSeenAt || "").localeCompare(String(a.lastSeenAt || ""));
        });
        if (ips.length > 30) ips = ips.slice(0, 30);
        tx.set(
          ref,
          {
            lastIp: ip,
            lastIpAt: nowIso,
            ips: ips,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      });
    });
    return { profile: await getUserProfile(user.uid), isNewIp: isNewIp, hits: visitCount };
  }

  /**
   * Track every open of the book-session page for funnel / admin analytics.
   */
  async function trackBookingPageVisit(user, extras) {
    extras = extras || {};
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");

    var now = firebase.firestore.FieldValue.serverTimestamp();
    var clientNow = new Date().toISOString();
    var params = new URLSearchParams(window.location.search || "");
    var local =
      (user &&
        window.MyTalksAuth &&
        window.MyTalksAuth.getLocalProfile &&
        window.MyTalksAuth.getLocalProfile(user.uid)) ||
      {};

    var visit = {
      page: "book-session",
      path: window.location.pathname || "/pages/book-session",
      url: window.location.href || "",
      referrer: document.referrer || "",
      advisorId: extras.advisorId || params.get("advisor") || "",
      userId: (user && user.uid) || null,
      email: String(
        (user && user.email) || local.email || extras.email || ""
      )
        .trim()
        .toLowerCase(),
      name: String(
        (user && user.displayName) || local.name || extras.name || ""
      ).trim(),
      phone: String(local.phone || extras.phone || "").trim(),
      isGuest: !user,
      visitedAt: now,
      visitedAtClient: clientNow,
      timezone:
        (Intl.DateTimeFormat &&
          Intl.DateTimeFormat().resolvedOptions().timeZone) ||
        "",
      userAgent: (typeof navigator !== "undefined" && navigator.userAgent) || "",
      platform: (typeof navigator !== "undefined" && navigator.platform) || "",
      locale: (typeof navigator !== "undefined" && navigator.language) || "",
      screen:
        typeof screen !== "undefined"
          ? screen.width + "x" + screen.height
          : "",
    };

    var ref = await firestore.collection(COL.bookingVisits).add(visit);

    if (user && user.uid) {
      try {
        await firestore
          .collection(COL.users)
          .doc(user.uid)
          .set(
            {
              lastBookingPageVisitAt: now,
              lastBookingPageVisitAtClient: clientNow,
              bookingPageVisitCount: firebase.firestore.FieldValue.increment(1),
              updatedAt: now,
            },
            { merge: true }
          );
      } catch (err) {
        console.warn("Could not update user booking visit counters:", err);
      }
    }

    return { id: ref.id };
  }

  function clipText(value, max) {
    return String(value == null ? "" : value).trim().slice(0, max);
  }

  function activityRepeat(key) {
    var now = Date.now();
    var fresh = {};
    try {
      fresh = JSON.parse(sessionStorage.getItem("mytalks-activity-recent") || "{}") || {};
    } catch (err) {
      fresh = {};
    }
    var kept = {};
    Object.keys(fresh).forEach(function (item) {
      if (now - Number(fresh[item]) < 20000) kept[item] = fresh[item];
    });
    if (kept[key]) {
      try {
        sessionStorage.setItem("mytalks-activity-recent", JSON.stringify(kept));
      } catch (err) {
        /* private mode */
      }
      return true;
    }
    kept[key] = now;
    var names = Object.keys(kept);
    if (names.length > 40) delete kept[names[0]];
    try {
      sessionStorage.setItem("mytalks-activity-recent", JSON.stringify(kept));
    } catch (err) {
      /* private mode */
    }
    return false;
  }

  /**
   * Save one signed-in page, advisor profile, or booking step.
   */
  async function recordActivity(user, event) {
    event = event || {};
    var firestore = await waitForDb();
    if (!firestore || !user || !user.uid) return null;
    var kind = event.kind === "advisor" || event.kind === "booking" ? event.kind : "page";
    var action = clipText(event.action || "view", 40) || "view";
    var page = clipText(event.page || "page", 80) || "page";
    var path = clipText(event.path || (window.location && window.location.pathname) || "", 300);
    var label = clipText(event.label || page, 160);
    var advisorId = clipText(event.advisorId, 80);
    var advisorName = clipText(event.advisorName, 120);
    var detail = clipText(event.detail, 500);
    var email = clipText(user.email || event.email || "", 200).toLowerCase();
    var name = clipText(user.displayName || user.name || event.name || "", 120);
    var repeatKey = [user.uid, kind, action, page, advisorId, detail].join("|");
    if (activityRepeat(repeatKey)) return { skipped: true };

    var now = firebase.firestore.FieldValue.serverTimestamp();
    var clientNow = new Date().toISOString();
    var doc = {
      userId: user.uid,
      email: email,
      name: name,
      kind: kind,
      action: action,
      page: page,
      path: path,
      label: label,
      advisorId: advisorId,
      advisorName: advisorName,
      detail: detail,
      createdAt: now,
      createdAtClient: clientNow,
    };
    var ref = await firestore.collection(COL.activity).add(doc);
    try {
      var summary = {
        lastSeenAt: now,
        lastSeenAtClient: clientNow,
        lastPage: page,
        lastPageLabel: label,
        activityCount: firebase.firestore.FieldValue.increment(1),
        updatedAt: now,
      };
      if (advisorId) summary.lastAdvisorId = advisorId;
      if (advisorName) summary.lastAdvisorName = advisorName;
      await firestore.collection(COL.users).doc(user.uid).set(summary, { merge: true });
    } catch (err) {
      console.warn("Could not update the user's latest activity:", err);
    }
    return { id: ref.id };
  }

  async function listActivityForUser(userId) {
    var firestore = await waitForDb();
    if (!firestore || !userId) return [];
    var snap = await firestore
      .collection(COL.activity)
      .where("userId", "==", String(userId))
      .limit(200)
      .get();
    var rows = [];
    snap.forEach(function (doc) {
      rows.push(normalizeDoc(doc.id, doc.data()));
    });
    rows.sort(function (a, b) {
      return String(b.createdAtClient || b.createdAt || "").localeCompare(
        String(a.createdAtClient || a.createdAt || "")
      );
    });
    return rows;
  }

  async function createTicket(payload) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");

    var id = ticketId();
    var now = firebase.firestore.FieldValue.serverTimestamp();
    var doc = {
      ticketId: id,
      email: String(payload.email || "").trim().toLowerCase(),
      category: payload.category || "Other",
      subject: String(payload.subject || "").trim(),
      description: String(payload.description || "").trim(),
      status: "Open",
      userId: payload.userId || null,
      createdAt: now,
      updatedAt: now,
    };

    await firestore.collection(COL.tickets).doc(id).set(doc);
    return { id: id, ticketId: id, status: "Open" };
  }

  async function getTicket(ticketIdValue) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");

    var id = String(ticketIdValue || "")
      .trim()
      .toUpperCase();
    if (!id) return null;
    var snap = await firestore.collection(COL.tickets).doc(id).get();
    if (!snap.exists) return null;
    return normalizeDoc(snap.id, snap.data());
  }

  async function getTicketsForUser(userId, email) {
    var firestore = await waitForDb();
    if (!firestore || (!userId && !email)) return [];

    var results = [];
    try {
      if (userId) {
        var byUser = await firestore
          .collection(COL.tickets)
          .where("userId", "==", userId)
          .limit(50)
          .get();
        byUser.forEach(function (doc) {
          results.push(normalizeDoc(doc.id, doc.data()));
        });
      }
    } catch (err) {
      console.warn("Ticket query by userId failed:", err);
    }

    try {
      if (email && results.length === 0) {
        var byEmail = await firestore
          .collection(COL.tickets)
          .where("email", "==", String(email).toLowerCase())
          .limit(50)
          .get();
        byEmail.forEach(function (doc) {
          results.push(normalizeDoc(doc.id, doc.data()));
        });
      }
    } catch (err) {
      console.warn("Ticket query by email failed:", err);
    }

    results.sort(function (a, b) {
      return String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    });
    return results;
  }

  async function createBooking(payload) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");

    var id = bookingId();
    var now = firebase.firestore.FieldValue.serverTimestamp();
    var doc = {
      bookingId: id,
      advisorId: payload.advisorId || "",
      advisorName: payload.advisorName || "",
      date: payload.date || "",
      time: payload.time || "",
      endTime: payload.endTime || "",
      durationMinutes: Number(payload.durationMinutes) || 0,
      mode: payload.mode || "voice",
      coupon: payload.coupon || "",
      subtotal: Number(payload.subtotal) || Number(payload.total) || 0,
      discount: Number(payload.discount) || 0,
      email: String(payload.email || "").trim().toLowerCase(),
      phone: String(payload.phone || "").trim(),
      userId: payload.userId || null,
      total: Number(payload.total) || 0,
      status: "Pending",
      paymentStatus: payload.paymentStatus || "",
      razorpayOrderId: payload.razorpayOrderId || "",
      razorpayPaymentId: payload.razorpayPaymentId || "",
      createdAt: now,
      updatedAt: now,
    };

    await firestore.collection(COL.bookings).doc(id).set(doc);
    return { id: id, bookingId: id, status: "Pending" };
  }

  async function getBookingsForUser(userId, email) {
    var firestore = await waitForDb();
    if (!firestore || (!userId && !email)) return [];

    var results = [];
    try {
      if (userId) {
        var byUser = await firestore
          .collection(COL.bookings)
          .where("userId", "==", userId)
          .limit(50)
          .get();
        byUser.forEach(function (doc) {
          results.push(normalizeDoc(doc.id, doc.data()));
        });
      }
    } catch (err) {
      console.warn("Booking query by userId failed:", err);
    }

    try {
      if (email && results.length === 0) {
        var byEmail = await firestore
          .collection(COL.bookings)
          .where("email", "==", String(email).toLowerCase())
          .limit(50)
          .get();
        byEmail.forEach(function (doc) {
          results.push(normalizeDoc(doc.id, doc.data()));
        });
      }
    } catch (err) {
      console.warn("Booking query by email failed:", err);
    }

    results.sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    return results;
  }

  async function createContact(payload) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");

    var now = firebase.firestore.FieldValue.serverTimestamp();
    var ref = firestore.collection(COL.contacts).doc();
    await ref.set({
      name: String(payload.name || "").trim(),
      email: String(payload.email || "").trim().toLowerCase(),
      phone: String(payload.phone || "").trim(),
      subject: String(payload.subject || "").trim(),
      message: String(payload.message || "").trim(),
      languages: String(payload.languages || "").trim(),
      experience: String(payload.experience || "").trim(),
      specialties: String(payload.specialties || "").trim(),
      why: String(payload.why || "").trim(),
      source: payload.source || "contact",
      userId: payload.userId || null,
      createdAt: now,
    });
    return { id: ref.id };
  }

  async function createTransaction(payload) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    payload = payload || {};
    var user =
      window.MyTalksAuth && window.MyTalksAuth.getUser
        ? window.MyTalksAuth.getUser()
        : null;
    var userId = payload.userId || (user && user.uid) || "";
    if (!userId) throw new Error("Sign in to pay.");

    var now = firebase.firestore.FieldValue.serverTimestamp();
    var ref = firestore.collection(COL.transactions).doc();
    await ref.set({
      userId: userId,
      name: String(payload.name || (user && user.displayName) || "").trim(),
      email: String(payload.email || (user && user.email) || "")
        .trim()
        .toLowerCase(),
      phone: String(payload.phone || "").trim(),
      advisorId: String(payload.advisorId || ""),
      advisorName: String(payload.advisorName || ""),
      date: String(payload.date || ""),
      time: String(payload.time || ""),
      endTime: String(payload.endTime || ""),
      durationMinutes: Number(payload.durationMinutes) || 0,
      mode: payload.mode || "voice",
      coupon: String(payload.coupon || ""),
      amount: Number(payload.amount) || 0,
      status: "pending",
      failureReason: "",
      razorpayOrderId: "",
      razorpayPaymentId: "",
      bookingId: "",
      createdAt: now,
      createdAtClient: new Date().toISOString(),
      updatedAt: now,
    });
    return { id: ref.id };
  }

  async function updateTransaction(id, fields) {
    var firestore = await waitForDb();
    if (!firestore || !id) throw new Error("Missing transaction.");
    fields = fields || {};
    var status = String(fields.status || "").toLowerCase();
    if (status !== "paid" && status !== "failed" && status !== "pending") {
      throw new Error("Transaction status must be pending, paid, or failed.");
    }
    var patch = {
      status: status,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (fields.failureReason != null) {
      patch.failureReason = String(fields.failureReason).slice(0, 300);
    }
    if (fields.razorpayOrderId != null) {
      patch.razorpayOrderId = String(fields.razorpayOrderId);
    }
    if (fields.razorpayPaymentId != null) {
      patch.razorpayPaymentId = String(fields.razorpayPaymentId);
    }
    if (fields.bookingId != null) patch.bookingId = String(fields.bookingId);
    await firestore.collection(COL.transactions).doc(String(id)).set(patch, { merge: true });
  }

  async function listTransactions() {
    var rows = await listCollection(COL.transactions, 400);
    rows.sort(function (a, b) {
      return String(b.createdAtClient || b.createdAt || "").localeCompare(
        String(a.createdAtClient || a.createdAt || "")
      );
    });
    return rows;
  }

  async function listContacts() {
    var rows = await listCollection(COL.contacts, 400);
    rows.sort(function (a, b) {
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
    return rows;
  }

  async function getPricingFromFirestore() {
    var firestore = await waitForDb();
    if (!firestore) return null;
    var snap = await firestore.collection(COL.settings).doc("pricing").get();
    if (!snap.exists) return { listenerDiscountPercent: 0, source: "firestore" };
    var data = snap.data() || {};
    return {
      plans: data.plans || [],
      discounts: data.discounts || [],
      paymentMethods: data.paymentMethods || [],
      coupons: data.coupons || {},
      listenerDiscountPercent: Number(data.listenerDiscountPercent) || 0,
      updatedAt: toMillis(data.updatedAt),
      source: "firestore",
    };
  }

  async function seedPricing(pricing) {
    var firestore = await waitForDb();
    if (!firestore || !pricing) return false;
    var existing = await firestore.collection(COL.settings).doc("pricing").get();
    if (existing.exists) return false;
    await firestore
      .collection(COL.settings)
      .doc("pricing")
      .set({
        plans: pricing.plans || [],
        discounts: pricing.discounts || [],
        paymentMethods: pricing.paymentMethods || [],
        coupons: pricing.coupons || { SAFE10: 10 },
        listenerDiscountPercent: Number(pricing.listenerDiscountPercent) || 0,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      });
    return true;
  }

  async function saveListenerDiscount(percent) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    var off = Math.round(Number(percent) || 0);
    if (off < 0) off = 0;
    if (off > 90) off = 90;
    await firestore.collection(COL.settings).doc("pricing").set(
      {
        listenerDiscountPercent: off,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    return off;
  }

  async function getPricing() {
    try {
      var remote = await getPricingFromFirestore();
      if (remote) return remote;
    } catch (err) {
      console.warn("Firestore pricing read failed:", err);
    }
    return null;
  }

  function splitList(value) {
    if (Array.isArray(value)) {
      return value.map(function (item) {
        return String(item || "").trim();
      }).filter(Boolean);
    }
    return String(value || "")
      .split(",")
      .map(function (item) {
        return item.trim();
      })
      .filter(Boolean);
  }

  function durationRates(base) {
    var amount = Number(base) || 0;
    var tiers = [
      { minutes: 30, discount: 0 },
      { minutes: 45, discount: 0.05 },
      { minutes: 60, discount: 0.1 },
      { minutes: 90, discount: 0.15 },
      { minutes: 120, discount: 0.2 },
    ];
    var prices = {};
    tiers.forEach(function (tier) {
      var gross = amount * (tier.minutes / 30);
      prices[String(tier.minutes)] = Math.round(gross * (1 - tier.discount));
    });
    return prices;
  }

  function advisorPayload(input, id) {
    input = input || {};
    var price30 =
      Number(input.price30 != null ? input.price30 : input.price) || 0;
    var rates = durationRates(price30);
    var hoursStart = String(input.hoursStart || "").trim();
    var hoursEnd = String(input.hoursEnd || "").trim();
    return {
      id: String(id || input.id || ""),
      name: String(input.name || "").trim(),
      photo: String(input.photo || "").trim(),
      gender: String(input.gender || "").trim(),
      languages: splitList(input.languages),
      experience: Number(input.experience) || 0,
      specialties: splitList(input.specialties),
      rating: Number(input.rating) || 0,
      reviewsCount: Number(input.reviewsCount) || 0,
      price: rates["30"] || price30,
      price30: rates["30"] || price30,
      currency: "INR",
      bio: String(input.bio || "").trim(),
      education: String(input.education || "").trim(),
      skills: splitList(input.skills),
      availability: splitList(input.availability),
      hoursStart: hoursStart,
      hoursEnd: hoursEnd,
      durationPrices: rates,
      sessionPrices: {
        chat: firebase.firestore.FieldValue.delete(),
        voice: firebase.firestore.FieldValue.delete(),
        video: firebase.firestore.FieldValue.delete(),
      },
      active: input.active !== false && input.active !== "false",
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
  }

  async function listAdvisors(options) {
    options = options || {};
    var firestore = await waitForDb();
    if (!firestore) return [];
    var snap = await firestore.collection(COL.advisors).get();
    var list = [];
    snap.forEach(function (doc) {
      var data = normalizeDoc(doc.id, doc.data());
      data.id = data.id || doc.id;
      if (!options.includeInactive && data.active === false) return;
      list.push(data);
    });
    list.sort(compareAdvisorRank);
    return list;
  }

  function advisorRankValue(advisor, fallback) {
    var rank = Number(advisor && advisor.rank);
    return rank > 0 ? rank : fallback;
  }

  function compareAdvisorRank(a, b) {
    var diff = advisorRankValue(a, 100000) - advisorRankValue(b, 100000);
    if (diff) return diff;
    return String(a.name || "").localeCompare(String(b.name || ""));
  }

  async function setAdvisorRank(id, rank) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    var list = await listAdvisors({ includeInactive: true });
    var index = list.findIndex(function (advisor) {
      return String(advisor.id) === String(id);
    });
    if (index < 0) throw new Error("Advisor not found.");
    var next = Math.max(1, Math.min(Number(rank) || 1, list.length));
    var moved = list.splice(index, 1)[0];
    list.splice(next - 1, 0, moved);
    var batch = firestore.batch();
    list.forEach(function (advisor, position) {
      batch.set(
        firestore.collection(COL.advisors).doc(String(advisor.id)),
        { rank: position + 1 },
        { merge: true }
      );
    });
    await batch.commit();
    return next;
  }

  async function saveAdvisor(input) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    var isNew = !String((input && input.id) || "").trim();
    var id = String((input && input.id) || "").trim();
    if (!id) {
      id = firestore.collection(COL.advisors).doc().id;
    }
    var payload = advisorPayload(input, id);
    if (!payload.name) throw new Error("Advisor name is required.");
    if (Number(input.rank) > 0) {
      payload.rank = Number(input.rank);
    } else if (isNew) {
      var existing = await listAdvisors({ includeInactive: true });
      var maxRank = 0;
      existing.forEach(function (advisor) {
        maxRank = Math.max(maxRank, Number(advisor.rank) || 0);
      });
      payload.rank = maxRank + 1;
    }
    await firestore.collection(COL.advisors).doc(id).set(payload, { merge: true });
    return payload;
  }

  async function deleteAdvisor(id) {
    var firestore = await waitForDb();
    if (!firestore || !id) throw new Error("Missing advisor.");
    await firestore.collection(COL.advisors).doc(String(id)).delete();
  }

  async function seedAdvisors(list) {
    var existing = await listAdvisors({ includeInactive: true });
    if (existing.length) return existing;
    var saved = [];
    for (var i = 0; i < (list || []).length; i++) {
      saved.push(await saveAdvisor(list[i]));
    }
    return saved;
  }

  async function listCollection(name, limitCount) {
    var firestore = await waitForDb();
    if (!firestore) return [];
    var snap = await firestore.collection(name).limit(limitCount || 200).get();
    var rows = [];
    snap.forEach(function (doc) {
      rows.push(normalizeDoc(doc.id, doc.data()));
    });
    return rows;
  }

  async function listUsers() {
    var rows = await listCollection(COL.users, 300);
    rows.sort(function (a, b) {
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
    return rows;
  }

  async function listTickets() {
    var rows = await listCollection(COL.tickets, 300);
    rows.sort(function (a, b) {
      return String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""));
    });
    return rows;
  }

  async function listBookingVisits() {
    var rows = await listCollection(COL.bookingVisits, 400);
    rows.sort(function (a, b) {
      return String(b.visitedAtClient || b.visitedAt || "").localeCompare(
        String(a.visitedAtClient || a.visitedAt || "")
      );
    });
    return rows;
  }

  async function listVisitorIps() {
    var rows = await listCollection(COL.visitorIps, 300);
    rows.sort(function (a, b) {
      return String(b.lastSeenAt || "").localeCompare(String(a.lastSeenAt || ""));
    });
    return rows;
  }

  async function listBookings() {
    var rows = await listCollection(COL.bookings, 400);
    rows.sort(function (a, b) {
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    return rows;
  }

  async function updateTicket(id, fields) {
    var firestore = await waitForDb();
    if (!firestore || !id) throw new Error("Missing ticket.");
    var patch = {
      status: String((fields && fields.status) || "Open"),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (fields && fields.adminNote != null) {
      patch.adminNote = String(fields.adminNote);
    }
    await firestore.collection(COL.tickets).doc(String(id)).set(patch, { merge: true });
  }

  async function updateBooking(id, fields) {
    var firestore = await waitForDb();
    if (!firestore || !id) throw new Error("Missing booking.");
    var patch = Object.assign({}, fields || {}, {
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
    delete patch.bookingId;
    delete patch.createdAt;
    await firestore.collection(COL.bookings).doc(String(id)).set(patch, { merge: true });
  }

  async function setUserAccess(uid, fields) {
    var firestore = await waitForDb();
    if (!firestore || !uid) throw new Error("Missing user.");
    var patch = {
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (fields && typeof fields.is_block === "boolean") patch.is_block = fields.is_block;
    if (fields && fields.role) patch.role = fields.role === "admin" ? "admin" : "user";
    await firestore.collection(COL.users).doc(String(uid)).set(patch, { merge: true });
  }

  function boot() {
    if (!db()) {
      readyResolve(false);
      return;
    }
    readyResolve(true);
    document.dispatchEvent(new CustomEvent("mytalks:firestore-ready"));
  }

  if (db()) {
    boot();
  } else {
    document.addEventListener("mytalks:firebase-ready", boot, { once: true });
    setTimeout(boot, 5000);
  }

  function couponCode(value) {
    return String(value || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
  }

  function todayKey() {
    var d = new Date();
    var month = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (month.length < 2) month = "0" + month;
    if (day.length < 2) day = "0" + day;
    return d.getFullYear() + "-" + month + "-" + day;
  }

  function normalizeCoupon(id, data) {
    data = data || {};
    return {
      id: id,
      code: couponCode(data.code || id),
      amount: Math.round(Number(data.amount) || 0),
      expiresAt: String(data.expiresAt || ""),
      maxUses: Math.round(Number(data.maxUses) || 0),
      usedCount: Math.round(Number(data.usedCount) || 0),
      active: data.active !== false,
    };
  }

  async function listCoupons() {
    var firestore = await waitForDb();
    if (!firestore) return [];
    var snap = await firestore.collection(COL.coupons).get();
    var rows = [];
    snap.forEach(function (doc) {
      rows.push(normalizeCoupon(doc.id, doc.data()));
    });
    rows.sort(function (a, b) {
      return a.code.localeCompare(b.code);
    });
    return rows;
  }

  async function saveCoupon(input) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    var code = couponCode(input && input.code);
    if (code.length < 3 || code.length > 20) {
      throw new Error("Use a code with 3 to 20 letters or numbers.");
    }
    var amount = Math.round(Number(input.amount));
    var maxUses = Math.round(Number(input.maxUses));
    var expiresAt = String((input && input.expiresAt) || "").trim();
    if (!Number.isFinite(amount) || amount < 1) {
      throw new Error("Enter how many rupees this coupon takes off.");
    }
    if (!Number.isFinite(maxUses) || maxUses < 1) {
      throw new Error("Enter how many people can use this coupon.");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      throw new Error("Choose an expiry date.");
    }
    var ref = firestore.collection(COL.coupons).doc(code);
    var existing = await ref.get();
    var active = !input || input.active !== false;
    var now = firebase.firestore.FieldValue.serverTimestamp();
    if (!existing.exists) {
      await ref.set({
        code: code,
        amount: amount,
        expiresAt: expiresAt,
        maxUses: maxUses,
        usedCount: 0,
        active: active,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      var used = Math.round(Number(existing.data().usedCount) || 0);
      if (maxUses < used) {
        throw new Error("The user limit cannot be lower than " + used + " people who already used it.");
      }
      await ref.set(
        {
          code: code,
          amount: amount,
          expiresAt: expiresAt,
          maxUses: maxUses,
          active: active,
          updatedAt: now,
        },
        { merge: true }
      );
    }
    return normalizeCoupon(code, {
      code: code,
      amount: amount,
      expiresAt: expiresAt,
      maxUses: maxUses,
      usedCount: existing.exists ? existing.data().usedCount : 0,
      active: active,
    });
  }

  async function getCoupon(code) {
    var firestore = await waitForDb();
    var key = couponCode(code);
    if (!firestore || !key) return null;
    var snap = await firestore.collection(COL.coupons).doc(key).get();
    if (!snap.exists) return null;
    return normalizeCoupon(snap.id, snap.data());
  }

  async function getCouponRedemption(code, uid) {
    var firestore = await waitForDb();
    var key = couponCode(code);
    if (!firestore || !key || !uid) return null;
    var snap = await firestore
      .collection(COL.coupons)
      .doc(key)
      .collection("redemptions")
      .doc(uid)
      .get();
    return snap.exists ? normalizeDoc(snap.id, snap.data()) : null;
  }

  async function listCouponRedemptions(code) {
    var firestore = await waitForDb();
    var key = couponCode(code);
    if (!firestore || !key) return [];
    var snap = await firestore
      .collection(COL.coupons)
      .doc(key)
      .collection("redemptions")
      .limit(100)
      .get();
    var rows = [];
    snap.forEach(function (doc) {
      rows.push(normalizeDoc(doc.id, doc.data()));
    });
    rows.sort(function (a, b) {
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
    return rows;
  }

  async function deleteCoupon(code) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    var key = couponCode(code);
    if (!key) throw new Error("Missing coupon.");
    var ref = firestore.collection(COL.coupons).doc(key);
    var uses = await ref.collection("redemptions").get();
    var batch = firestore.batch();
    var count = 0;
    uses.forEach(function (doc) {
      batch.delete(doc.ref);
      count += 1;
    });
    if (count > 450) {
      throw new Error("Too many uses to delete at once. Pause the coupon instead.");
    }
    batch.delete(ref);
    await batch.commit();
  }

  async function redeemCoupon(code, meta) {
    var firestore = await waitForDb();
    if (!firestore) throw new Error("Firestore is not available.");
    var user = firebase.auth() && firebase.auth().currentUser;
    if (!user) throw new Error("Sign in to use a coupon.");
    var key = couponCode(code);
    if (!key) return null;
    meta = meta || {};
    var ref = firestore.collection(COL.coupons).doc(key);
    var redemptionRef = ref.collection("redemptions").doc(user.uid);
    await firestore.runTransaction(function (tx) {
      return tx.get(ref).then(function (snap) {
        if (!snap.exists) throw new Error("This coupon is not valid.");
        var data = snap.data() || {};
        if (data.active === false) throw new Error("This coupon is not active.");
        if (String(data.expiresAt || "") < todayKey()) throw new Error("This coupon has expired.");
        return tx.get(redemptionRef).then(function (prior) {
          if (prior.exists) throw new Error("You have already used this coupon.");
          var used = Math.round(Number(data.usedCount) || 0);
          var maxUses = Math.round(Number(data.maxUses) || 0);
          if (used >= maxUses) throw new Error("This coupon has been fully used.");
          tx.update(ref, { usedCount: used + 1 });
          tx.set(redemptionRef, {
            uid: user.uid,
            email: String(meta.email || user.email || ""),
            bookingId: String(meta.bookingId || ""),
            amountOff: Math.round(Number(data.amount) || 0),
            paid: Math.round(Number(meta.paid) || 0),
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          });
        });
      });
    });
    return key;
  }

  window.MyTalksDB = {
    ready: ready,
    collections: COL,
    waitForDb: waitForDb,
    createTicket: createTicket,
    getTicket: getTicket,
    getTicketsForUser: getTicketsForUser,
    createBooking: createBooking,
    getBookingsForUser: getBookingsForUser,
    createContact: createContact,
    listContacts: listContacts,
    createTransaction: createTransaction,
    updateTransaction: updateTransaction,
    listTransactions: listTransactions,
    getPricing: getPricing,
    seedPricing: seedPricing,
    saveListenerDiscount: saveListenerDiscount,
    getUserProfile: getUserProfile,
    upsertUserProfile: upsertUserProfile,
    assertUserNotBlocked: assertUserNotBlocked,
    updateUserProfile: updateUserProfile,
    recordUserIp: recordUserIp,
    trackBookingPageVisit: trackBookingPageVisit,
    recordActivity: recordActivity,
    listActivityForUser: listActivityForUser,
    listAdvisors: listAdvisors,
    setAdvisorRank: setAdvisorRank,
    saveAdvisor: saveAdvisor,
    deleteAdvisor: deleteAdvisor,
    seedAdvisors: seedAdvisors,
    listUsers: listUsers,
    listTickets: listTickets,
    listBookings: listBookings,
    listBookingVisits: listBookingVisits,
    listVisitorIps: listVisitorIps,
    updateTicket: updateTicket,
    updateBooking: updateBooking,
    setUserAccess: setUserAccess,
    listCoupons: listCoupons,
    getCoupon: getCoupon,
    saveCoupon: saveCoupon,
    getCouponRedemption: getCouponRedemption,
    listCouponRedemptions: listCouponRedemptions,
    deleteCoupon: deleteCoupon,
    redeemCoupon: redeemCoupon,
  };
})();
