(function () {
  var root = document.querySelector("[data-admin-root]");
  if (!root) return;

  var state = {
    users: [],
    tickets: [],
    bookings: [],
    advisors: [],
    tab: "users",
    bookingView: "upcoming",
    joinLinkId: "",
    editing: null,
    selectedUserId: null,
    selectedAdvisorId: null,
    visits: [],
    visitors: [],
    contacts: [],
    transactions: [],
    coupons: [],
    couponUses: [],
    couponUsesLoading: false,
    couponEditing: "",
    couponInfo: "",
    transactionsError: "",
    txStatus: "all",
    txFrom: "",
    txTo: "",
    rankSaving: "",
    userFilter: "all",
    listenerDiscountPercent: 0,
  };

  function esc(value) {
    return window.MyTalksData
      ? window.MyTalksData.escapeHtml(value)
      : String(value == null ? "" : value);
  }

  function toast(message, type) {
    if (window.MyTalksUI) window.MyTalksUI.showToast(message, type);
  }

  function waitAuth() {
    if (window.MyTalksAuth && window.MyTalksAuth.ready) return window.MyTalksAuth.ready;
    return new Promise(function (resolve) {
      document.addEventListener("mytalks:auth-ready", function () {
        resolve(window.MyTalksAuth && window.MyTalksAuth.getUser());
      }, { once: true });
    });
  }

  function money(n) {
    return "₹" + (Number(n) || 0).toLocaleString("en-IN");
  }

  function dayKey(value) {
    var text = String(value || "");
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    var date = new Date(text);
    if (isNaN(date.getTime())) return "Unknown date";
    return date.toISOString().slice(0, 10);
  }

  async function loadAll() {
    var DB = window.MyTalksDB;
    state.transactionsError = "";
    var results = await Promise.all([
      DB.listUsers(),
      DB.listTickets(),
      DB.listBookings(),
      DB.listAdvisors({ includeInactive: true }),
      DB.listBookingVisits
        ? DB.listBookingVisits().catch(function () {
            return [];
          })
        : [],
      DB.listContacts
        ? DB.listContacts().catch(function () {
            return [];
          })
        : [],
      DB.listTransactions
        ? DB.listTransactions().catch(function (err) {
            state.transactionsError =
              (err && err.message) || "Could not load transactions.";
            return [];
          })
        : [],
      DB.listCoupons
        ? DB.listCoupons().catch(function () {
            return [];
          })
        : [],
      DB.listVisitorIps
        ? DB.listVisitorIps().catch(function () {
            return [];
          })
        : [],
    ]);
    state.users = results[0];
    state.tickets = results[1];
    state.bookings = results[2];
    state.advisors = results[3];
    state.visits = results[4] || [];
    state.contacts = results[5] || [];
    state.transactions = results[6] || [];
    state.coupons = results[7] || [];
    state.visitors = results[8] || [];
    if (state.transactions.length) state.transactionsError = "";
    if (!state.advisors.length && window.MyTalksData) {
      var sample = await window.MyTalksData.loadJson("advisors.json");
      state.advisors = await DB.seedAdvisors(sample);
    }
    try {
      var pricing = window.MyTalksData && window.MyTalksData.getPricing
        ? await window.MyTalksData.getPricing()
        : DB.getPricing
          ? await DB.getPricing()
          : null;
      state.listenerDiscountPercent = Number(pricing && pricing.listenerDiscountPercent) || 0;
    } catch (discountErr) {
      state.listenerDiscountPercent = 0;
    }
    saveAdminCache();
  }

  var ADMIN_CACHE_KEY = "mytalks-admin-cache";

  function navigationIsReload() {
    try {
      var nav = performance.getEntriesByType("navigation")[0];
      return !!(nav && nav.type === "reload");
    } catch (err) {
      return false;
    }
  }

  function saveAdminCache() {
    try {
      sessionStorage.setItem(
        ADMIN_CACHE_KEY,
        JSON.stringify({
          users: state.users,
          tickets: state.tickets,
          bookings: state.bookings,
          advisors: state.advisors,
          visits: state.visits,
          contacts: state.contacts,
          transactions: state.transactions,
          coupons: state.coupons,
          visitors: state.visitors,
          listenerDiscountPercent: state.listenerDiscountPercent || 0,
          transactionsError: state.transactionsError || "",
        })
      );
    } catch (err) {
      /* storage full or private mode */
    }
  }

  function restoreAdminCache() {
    if (navigationIsReload()) {
      try {
        sessionStorage.removeItem(ADMIN_CACHE_KEY);
      } catch (err) {
        /* ignore */
      }
      return false;
    }
    try {
      var raw = sessionStorage.getItem(ADMIN_CACHE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.users)) return false;
      state.users = data.users;
      state.tickets = data.tickets || [];
      state.bookings = data.bookings || [];
      state.advisors = data.advisors || [];
      state.visits = data.visits || [];
      state.contacts = data.contacts || [];
      state.transactions = data.transactions || [];
      state.coupons = data.coupons || [];
      state.visitors = data.visitors || [];
      state.listenerDiscountPercent = Number(data.listenerDiscountPercent) || 0;
      state.transactionsError = data.transactionsError || "";
      return true;
    } catch (err) {
      return false;
    }
  }

  function advisorOptions(selected) {
    return sortedAdvisors()
      .map(function (a) {
        var rank = Number(a.rank) > 0 ? "#" + Number(a.rank) + " " : "";
        return (
          '<option value="' +
          esc(a.id) +
          '"' +
          (String(selected) === String(a.id) ? " selected" : "") +
          ">" +
          rank +
          esc(a.name) +
          "</option>"
        );
      })
      .join("");
  }

  var USER_LABELS = {
    name: "Name",
    displayName: "Display name",
    email: "Email",
    phone: "Phone",
    uid: "User ID",
    id: "Document ID",
    role: "Role",
    is_block: "Blocked",
    emailVerified: "Email verified",
    provider: "Sign-in method",
    photoURL: "Photo",
    createdAt: "Created",
    createdAtClient: "Created on device",
    updatedAt: "Updated",
    lastLoginAt: "Last login",
    lastLoginAtClient: "Last login on device",
    timezone: "Timezone",
    locale: "Language",
    platform: "Platform",
    userAgent: "Browser",
    bookingPageVisitCount: "Booking page visits",
    lastBookingPageVisitAt: "Last booking page visit",
    lastBookingPageVisitAtClient: "Last booking page visit on device",
    lastSeenAt: "Last seen",
    lastSeenAtClient: "Last seen on device",
    lastPageLabel: "Last page",
    lastAdvisorName: "Last advisor",
    activityCount: "Pages and steps",
  };

  function formatDetail(key, value) {
    if (value == null || value === "") return "—";
    if (key === "is_block" || key === "emailVerified") return value === true ? "Yes" : "No";
    if (key === "photoURL") {
      return (
        '<a href="' +
        esc(value) +
        '" target="_blank" rel="noopener noreferrer">' +
        esc(value) +
        "</a>"
      );
    }
    if (typeof value === "object") return esc(JSON.stringify(value));
    return esc(value);
  }

  function recordId() {
    return new URLSearchParams(window.location.search).get("id") || "";
  }

  function statusBadge(status) {
    var raw = String(status || "Pending");
    var lower = raw.toLowerCase();
    var label = lower === "cancelled" || lower === "canceled" ? "Cancel" : raw;
    var kind = "badge";
    if (lower === "pending") kind = "badge badge--warning";
    if (lower === "failed") kind = "badge badge--danger";
    if (
      lower === "paid" ||
      lower === "confirmed" ||
      lower === "completed" ||
      lower === "complete"
    ) {
      kind = "badge badge--success";
    }
    return '<span class="' + kind + '">' + esc(label) + "</span>";
  }

  function prettyWhen(value) {
    if (!value) return "—";
    var date = new Date(value);
    if (isNaN(date.getTime())) return esc(String(value));
    return esc(
      date.toLocaleString([], {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    );
  }

  function advisorNameById(id) {
    var found = state.advisors.find(function (a) {
      return String(a.id) === String(id);
    });
    return found && found.name ? found.name : id || "Not chosen";
  }

  function bookingClock(booking) {
    if (!booking) return "—";
    if (booking.endTime) return (booking.time || "") + "–" + booking.endTime;
    return booking.time || "—";
  }

  function ipLookupUrl(ip) {
    return "https://ipinfo.io/" + encodeURIComponent(String(ip || "").trim());
  }

  function ipRows(entries, emptyText) {
    var rows = (Array.isArray(entries) ? entries.slice() : []).filter(function (entry) {
      return entry && entry.ip;
    });
    rows.sort(function (a, b) {
      return String(b.lastSeenAt || "").localeCompare(String(a.lastSeenAt || ""));
    });
    if (!rows.length) {
      return '<tr><td colspan="6">' + esc(emptyText) + "</td></tr>";
    }
    return rows
      .map(function (entry) {
        var address = String(entry.ip || "").trim();
        var lookup = ipLookupUrl(address);
        return (
          '<tr><td data-label="IP"><a href="' +
          esc(lookup) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(address) +
          '</a></td><td data-label="First seen">' +
          prettyWhen(entry.firstSeenAt) +
          '</td><td data-label="Last seen">' +
          prettyWhen(entry.lastSeenAt) +
          '</td><td data-label="Visits">' +
          esc(entry.hits || 1) +
          '</td><td data-label="Last page">' +
          esc(entry.lastPage || entry.lastPath || "—") +
          '</td><td data-label=""><a class="btn btn--ghost btn--sm" href="' +
          esc(lookup) +
          '" target="_blank" rel="noopener noreferrer">Open</a></td></tr>'
        );
      })
      .join("");
  }

  function renderVisitors() {
    return (
      '<p class="admin-user__hint">People who opened the site without signing in. A signed-in address stays on that user’s profile, not in this list.</p>' +
      '<div class="table-wrap card"><table><thead><tr><th>IP</th><th>First seen</th><th>Last seen</th><th>Visits</th><th>Last page</th><th></th></tr></thead><tbody>' +
      ipRows(state.visitors, "No signed-out visits yet.") +
      "</tbody></table></div>"
    );
  }

  function fact(label, value) {
    if (value == null || value === "") return "";
    var text = Array.isArray(value) ? value.join(", ") : String(value);
    if (!text) return "";
    return "<div><dt>" + esc(label) + "</dt><dd>" + esc(text) + "</dd></div>";
  }

  function statBox(value, label) {
    return (
      '<div class="card stat-box"><strong>' +
      esc(value) +
      "</strong><span>" +
      esc(label) +
      "</span></div>"
    );
  }

  var USER_FILTERS = {
    all: "All",
    new: "New",
    active: "Active",
    upcoming: "Upcoming bookings",
    quiet: "Quiet",
  };

  function userSeenAt(user) {
    return Date.parse(user.lastSeenAt || user.lastSeenAtClient || user.lastLoginAt || "") || 0;
  }

  function userCreatedAt(user) {
    return Date.parse(user.createdAt || user.createdAtClient || "") || 0;
  }

  function isNewUser(user) {
    var created = userCreatedAt(user);
    return created > 0 && Date.now() - created < 7 * 86400000;
  }

  function isActiveUser(user) {
    var seen = userSeenAt(user);
    return seen > 0 && Date.now() - seen < 7 * 86400000;
  }

  function isQuietUser(user) {
    var seen = userSeenAt(user) || userCreatedAt(user);
    if (!seen) return true;
    return Date.now() - seen > 14 * 86400000;
  }

  function upcomingForUser(user) {
    return bookingsForUser(user).filter(function (booking) {
      return bookingBucket(booking) === "upcoming";
    }).length;
  }

  function userMatchesFilter(user, filter) {
    if (filter === "new") return isNewUser(user);
    if (filter === "active") return isActiveUser(user);
    if (filter === "upcoming") return upcomingForUser(user) > 0;
    if (filter === "quiet") return isQuietUser(user);
    return true;
  }

  function filteredUsers() {
    var list = state.users.filter(function (user) {
      return userMatchesFilter(user, state.userFilter);
    });
    if (state.userFilter === "active" || state.userFilter === "quiet") {
      list.sort(function (a, b) {
        return userSeenAt(b) - userSeenAt(a);
      });
    }
    return list;
  }

  function renderUsers() {
    if (!state.users.length) return '<p class="empty-state">No users yet.</p>';
    var filters = Object.keys(USER_FILTERS)
      .map(function (key) {
        var count = state.users.filter(function (user) {
          return userMatchesFilter(user, key);
        }).length;
        return (
          '<button type="button" class="tab-btn' +
          (state.userFilter === key ? " is-active" : "") +
          '" data-user-filter="' +
          key +
          '">' +
          esc(USER_FILTERS[key]) +
          " (" +
          count +
          ")</button>"
        );
      })
      .join("");
    var rows = filteredUsers();
    var body = rows.length
      ? rows
          .map(function (u) {
            var id = u.id || u.uid;
            var blocked = u.is_block === true;
            var upcoming = upcomingForUser(u);
            return (
              '<tr class="admin-user-row" data-open-user="' +
              esc(id) +
              '" tabindex="0"><td data-label="Name"><a href="admin-user?id=' +
              esc(encodeURIComponent(id)) +
              '">' +
              esc(u.name || u.displayName || "—") +
              "</a>" +
              '</td><td data-label="Email">' +
              esc(u.email || "—") +
              '</td><td data-label="Last seen">' +
              prettyWhen(u.lastSeenAt || u.lastLoginAt) +
              '</td><td data-label="Last page">' +
              esc(u.lastPageLabel || "—") +
              '</td><td data-label="Upcoming">' +
              esc(upcoming) +
              '</td><td data-label="Status">' +
              (blocked ? "Blocked" : "Active") +
              '</td><td data-label=""><button type="button" class="btn btn--ghost btn--sm" data-block="' +
              esc(id) +
              '" data-next="' +
              (blocked ? "false" : "true") +
              '">' +
              (blocked ? "Unblock" : "Block") +
              "</button></td></tr>"
            );
          })
          .join("")
      : '<tr><td colspan="7">No users in this filter.</td></tr>';
    return (
      '<p class="admin-user__hint">New is the last 7 days. Active visited in the last 7 days. Quiet has not been seen for 14 days. Tap a name for the full timeline.</p>' +
      '<div class="tabs tabs--sub user-filters" role="tablist">' +
      filters +
      "</div>" +
      '<div class="table-wrap card"><table><thead><tr><th>Name</th><th>Email</th><th>Last seen</th><th>Last page</th><th>Upcoming</th><th>Status</th><th></th></tr></thead><tbody>' +
      body +
      "</tbody></table></div>"
    );
  }

  function renderTickets() {
    if (!state.tickets.length) return '<p class="empty-state">No tickets yet.</p>';
    return (
      '<div class="admin-stack">' +
      state.tickets
        .map(function (t) {
          var id = t.ticketId || t.id;
          return (
            '<article class="card admin-record"><div><strong>' +
            esc(id) +
            "</strong> · " +
            esc(t.email || "") +
            "<h3>" +
            esc(t.subject || "Ticket") +
            "</h3><p>" +
            esc(t.description || "") +
            '</p></div><label>Status<select class="form-select" data-ticket-status="' +
            esc(id) +
            '"><option' +
            (t.status === "Open" ? " selected" : "") +
            '>Open</option><option' +
            (t.status === "In progress" ? " selected" : "") +
            '>In progress</option><option' +
            (t.status === "Resolved" ? " selected" : "") +
            ">Resolved</option></select></label></article>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function bookingEnd(b) {
    var dateText = dayKey(b.date);
    if (!/^\d{4}-\d{2}-\d{2}/.test(dateText)) return 0;
    var clock = b.endTime || b.time || "00:00";
    var parts = String(clock).split(":");
    var when = new Date(
      Number(dateText.slice(0, 4)),
      Number(dateText.slice(5, 7)) - 1,
      Number(dateText.slice(8, 10)),
      Number(parts[0]) || 0,
      Number(parts[1]) || 0,
      0,
      0
    );
    if (!b.endTime && b.durationMinutes) {
      when = new Date(when.getTime() + Number(b.durationMinutes) * 60000);
    }
    return when.getTime();
  }

  function bookingBucket(b) {
    var status = String((b && b.status) || "").toLowerCase();
    if (status === "completed" || status === "complete" || status === "cancelled" || status === "canceled") {
      return "complete";
    }
    var end = bookingEnd(b);
    if (end > 0 && end < Date.now()) return "pending";
    return "upcoming";
  }

  function isCompleteBooking(b) {
    return bookingBucket(b) === "complete";
  }

  function notifyBookingMail(event, booking, extras) {
    if (!window.MyTalksMail || !window.MyTalksMail.notify || !booking) return;
    window.MyTalksMail.notify(event, booking, extras || {}).catch(function () {});
  }

  async function markBookingCompleted(id) {
    var row = bookingById(id);
    await window.MyTalksDB.updateBooking(id, { status: "Completed" });
    var payload = Object.assign({}, row || {}, {
      bookingId: id,
      status: "Completed",
    });
    var mailed = window.MyTalksMail
      ? await window.MyTalksMail.notify("completed", payload)
      : { ok: false, error: "Email is not available." };
    await loadAll();
    state.bookingView = "complete";
    historyMode = "replace";
    render();
    if (!payload.email || !mailed || !mailed.ok) {
      toast(
        "Marked complete, but the email was not sent." +
          (mailed && mailed.error ? " " + mailed.error : ""),
        "error"
      );
      return;
    }
    toast("Booking completed. Email sent to " + payload.email + ".");
  }

  function setBookingBusy(button, label) {
    if (!button) return;
    var row = button.closest("tr");
    if (row) {
      row.classList.add("is-saving");
      row.querySelectorAll("button, input, select").forEach(function (el) {
        el.disabled = true;
      });
    }
    if (!button.getAttribute("data-label")) {
      button.setAttribute("data-label", button.textContent);
    }
    button.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> ' + label;
    button.setAttribute("aria-busy", "true");
  }

  function clearBookingBusy(button) {
    if (!button) return;
    var row = button.closest("tr");
    if (row) {
      row.classList.remove("is-saving");
      row.querySelectorAll("button, input, select").forEach(function (el) {
        el.disabled = false;
      });
    }
    button.removeAttribute("aria-busy");
    button.textContent = button.getAttribute("data-label") || button.textContent;
  }

  function endClock(start, minutes) {
    var parts = String(start || "00:00").split(":");
    var total = (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0) + (Number(minutes) || 0);
    total = ((total % 1440) + 1440) % 1440;
    var h = Math.floor(total / 60);
    var m = total % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  function modeLabel(mode) {
    var value = String(mode || "").toLowerCase();
    if (!value || value === "chat") return "Voice";
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function renderBookings() {
    var view =
      state.bookingView === "pending" || state.bookingView === "complete"
        ? state.bookingView
        : "upcoming";
    var counts = { upcoming: 0, pending: 0, complete: 0 };
    state.bookings.forEach(function (b) {
      counts[bookingBucket(b)] += 1;
    });
    var rows = state.bookings.filter(function (b) {
      return bookingBucket(b) === view;
    });
    rows.sort(function (a, b) {
      var diff = bookingEnd(a) - bookingEnd(b);
      return view === "upcoming" ? diff : -diff;
    });
    function viewTab(key, label) {
      return (
        '<button type="button" class="tab-btn' +
        (view === key ? " is-active" : "") +
        '" data-booking-view="' +
        key +
        '">' +
        label +
        " (" +
        counts[key] +
        ")</button>"
      );
    }
    var sub =
      '<div class="tabs tabs--sub" role="tablist">' +
      viewTab("upcoming", "Upcoming bookings") +
      viewTab("pending", "Pending bookings") +
      viewTab("complete", "Complete bookings") +
      "</div>";
    var empty = {
      upcoming: "No upcoming bookings.",
      pending: "No bookings are waiting to be marked complete.",
      complete: "No complete bookings.",
    };
    if (!rows.length) return sub + '<p class="empty-state">' + empty[view] + "</p>";
    var head =
      view === "complete"
        ? "<th>Advisor</th><th>User</th><th>Date</th><th>Time</th><th>Mode</th><th>Status</th><th>Amount</th>"
        : "<th>User</th><th>Date and time</th><th>Advisor</th><th>Mode</th><th>Status</th><th>Amount</th><th>Actions</th>";
    return (
      sub +
      '<div class="table-wrap card"><table><thead><tr>' +
      head +
      "</tr></thead><tbody>" +
      rows
        .map(function (b) {
          var id = b.bookingId || b.id;
          var confirmed = String(b.status || "").toLowerCase() === "confirmed";
          if (view === "complete") {
            return (
              "<tr><td data-label=\"Advisor\">" +
              esc(b.advisorName || b.advisorId || "—") +
              '</td><td data-label="User">' +
              esc(b.email || b.phone || "—") +
              '</td><td data-label="Date">' +
              esc(dayKey(b.date)) +
              '</td><td data-label="Time">' +
              esc(b.endTime ? (b.time || "") + "–" + b.endTime : b.time || "—") +
              '</td><td data-label="Mode">' +
              esc(modeLabel(b.mode)) +
              '</td><td data-label="Status">' +
              esc(b.status || "Complete") +
              '</td><td data-label="Amount">' +
              money(b.total) +
              "</td></tr>"
            );
          }
          return (
            "<tr><td data-label=\"User\">" +
            esc(b.email || b.phone || "—") +
            '</td><td data-label="Date and time"><div class="booking-edit">' +
            '<input class="form-control" type="date" data-booking-date value="' +
            esc(dayKey(b.date)) +
            '" />' +
            '<input class="form-control" type="time" data-booking-time value="' +
            esc(b.time || "") +
            '" />' +
            '<button type="button" class="btn btn--ghost btn--sm" data-booking-save="' +
            esc(id) +
            '">Update time</button></div></td>' +
            '<td data-label="Advisor"><select class="form-select" data-booking-advisor="' +
            esc(id) +
            '">' +
            advisorOptions(b.advisorId) +
            "</select></td>" +
            '<td data-label="Mode">' +
            esc(modeLabel(b.mode)) +
            '</td><td data-label="Status">' +
            esc(b.status || "Pending") +
            '</td><td data-label="Amount">' +
            money(b.total) +
            '</td><td data-label="Actions"><div class="booking-actions">' +
            (confirmed
              ? '<button type="button" class="btn btn--ghost btn--sm" disabled>Confirmed</button>'
              : '<button type="button" class="btn btn--primary btn--sm" data-booking-confirm="' +
                esc(id) +
                '">Confirm</button>') +
            '<button type="button" class="btn btn--primary btn--sm" data-booking-complete="' +
            esc(id) +
            '">Complete</button>' +
            '<button type="button" class="btn btn--ghost btn--sm" data-booking-cancel="' +
            esc(id) +
            '">Cancel</button>' +
            '<button type="button" class="btn btn--ghost btn--sm" data-booking-link="' +
            esc(id) +
            '">' +
            (b.joinUrl ? "Resend link" : "Send link") +
            "</button></div></td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>" +
      joinLinkDialog()
    );
  }

  function bookingById(id) {
    return state.bookings.find(function (item) {
      return String(item.bookingId || item.id) === String(id);
    });
  }

  function joinLinkDialog() {
    if (!state.joinLinkId || state.bookingView === "complete") return "";
    var booking = bookingById(state.joinLinkId);
    if (!booking) return "";
    var who = booking.email || booking.phone || "this guest";
    return (
      '<div class="modal-backdrop is-open" data-join-link-modal>' +
      '<form class="modal" data-join-link-form role="dialog" aria-modal="true" aria-labelledby="join-link-title">' +
      '<h3 id="join-link-title">Send joining link</h3>' +
      '<p class="hint">Email the session details and this link to ' +
      esc(who) +
      ".</p>" +
      '<div class="form-group mt-4"><label for="join-link-url">Joining link</label>' +
      '<input class="form-control" id="join-link-url" name="joinUrl" type="url" inputmode="url" required placeholder="https://" value="' +
      esc(booking.joinUrl || "") +
      '" /></div>' +
      '<div class="modal__actions">' +
      '<button type="button" class="btn btn--ghost" data-join-link-close>Cancel</button>' +
      '<button type="submit" class="btn btn--primary">Send email</button>' +
      "</div></form></div>"
    );
  }

  function localDayKey(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return "";
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
  }

  function txStamp(tx) {
    return (tx && (tx.createdAtClient || tx.createdAt)) || "";
  }

  function txInDateRange(tx) {
    var day = localDayKey(txStamp(tx));
    if (!day) return !state.txFrom && !state.txTo;
    if (state.txFrom && day < state.txFrom) return false;
    if (state.txTo && day > state.txTo) return false;
    return true;
  }

  function txStatusLabel(status) {
    var lower = String(status || "pending").toLowerCase();
    if (lower === "paid") return "Success";
    if (lower === "failed") return "Failed";
    return "Pending";
  }

  function renderTransactions() {
    var dated = (state.transactions || []).filter(txInDateRange);
    var counts = { all: dated.length, paid: 0, failed: 0, pending: 0 };
    dated.forEach(function (tx) {
      var key = String(tx.status || "pending").toLowerCase();
      if (counts[key] != null) counts[key] += 1;
    });
    var rows = dated.filter(function (tx) {
      if (state.txStatus === "all") return true;
      return String(tx.status || "pending").toLowerCase() === state.txStatus;
    });
    var paidTotal = dated.reduce(function (sum, tx) {
      return sum + (String(tx.status || "").toLowerCase() === "paid" ? Number(tx.amount) || 0 : 0);
    }, 0);

    var filters =
      '<div class="tx-filters">' +
      '<div class="tabs tabs--sub" role="tablist">' +
      [
        ["all", "All"],
        ["paid", "Success"],
        ["failed", "Failed"],
        ["pending", "Pending"],
      ]
        .map(function (item) {
          return (
            '<button type="button" class="tab-btn' +
            (state.txStatus === item[0] ? " is-active" : "") +
            '" data-tx-status="' +
            item[0] +
            '">' +
            item[1] +
            " (" +
            counts[item[0]] +
            ")</button>"
          );
        })
        .join("") +
      "</div>" +
      '<div class="tx-filters__dates">' +
      '<label>From<input class="form-control" type="date" data-tx-from value="' +
      esc(state.txFrom) +
      '"></label>' +
      '<label>To<input class="form-control" type="date" data-tx-to value="' +
      esc(state.txTo) +
      '"></label>' +
      (state.txFrom || state.txTo
        ? '<button type="button" class="btn btn--ghost btn--sm" data-tx-clear>Clear dates</button>'
        : "") +
      "</div></div>" +
      '<p class="hint">' +
      dated.length +
      " in this range · " +
      counts.paid +
      " paid · " +
      money(paidTotal) +
      "</p>";

    if (state.transactionsError && !(state.transactions || []).length) {
      return (
        filters +
        '<div class="card"><p>Could not load transactions.</p><p class="mt-4">' +
        esc(state.transactionsError) +
        "</p><p class=\"mt-4\">Deploy <code>firestore.rules</code> so admins can read the transactions collection.</p></div>"
      );
    }
    if (!(state.transactions || []).length) {
      return filters + '<p class="empty-state">No payment attempts yet.</p>';
    }
    if (!rows.length) {
      return filters + '<p class="empty-state">No transactions match this filter.</p>';
    }

    return (
      filters +
      '<div class="table-wrap card"><table><thead><tr><th>When</th><th>User</th><th>Advisor</th><th>Session</th><th>Amount</th><th>Status</th></tr></thead><tbody>' +
      rows
        .map(function (tx) {
          var session =
            (tx.date || "—") +
            (tx.time ? " · " + bookingClock(tx) : "") +
            (tx.durationMinutes ? " · " + tx.durationMinutes + " min" : "");
          var user =
            esc(tx.name || "—") +
            (tx.email ? '<div class="tx-sub">' + esc(tx.email) + "</div>" : "") +
            (tx.phone ? '<div class="tx-sub">' + esc(tx.phone) + "</div>" : "");
          var currentStatus = String(tx.status || "pending").toLowerCase();
          if (currentStatus !== "paid" && currentStatus !== "failed") currentStatus = "pending";
          var status =
            '<select class="form-select tx-status-select" data-tx-set="' +
            esc(tx.id) +
            '" aria-label="Change transaction status">' +
            '<option value="pending"' +
            (currentStatus === "pending" ? " selected" : "") +
            ">Pending</option>" +
            '<option value="paid"' +
            (currentStatus === "paid" ? " selected" : "") +
            ">Success</option>" +
            '<option value="failed"' +
            (currentStatus === "failed" ? " selected" : "") +
            ">Failed</option></select>" +
            (currentStatus === "failed" && tx.failureReason
              ? '<div class="tx-sub">' + esc(tx.failureReason) + "</div>"
              : "") +
            (tx.bookingId
              ? '<div class="tx-sub">' + esc(tx.bookingId) + "</div>"
              : "");
          return (
            "<tr><td data-label=\"When\">" +
            prettyWhen(txStamp(tx)) +
            '</td><td data-label="User">' +
            user +
            '</td><td data-label="Advisor">' +
            esc(tx.advisorName || tx.advisorId || "—") +
            '</td><td data-label="Session">' +
            esc(session) +
            '</td><td data-label="Amount">' +
            money(tx.amount) +
            '</td><td data-label="Status">' +
            status +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>"
    );
  }

  function renderPayments() {
    var groups = {};
    state.bookings.forEach(function (b) {
      var key = dayKey(b.date || b.createdAt);
      if (!groups[key]) groups[key] = { total: 0, count: 0, rows: [] };
      groups[key].total += Number(b.total) || 0;
      groups[key].count += 1;
      groups[key].rows.push(b);
    });
    var days = Object.keys(groups).sort().reverse();
    if (!days.length) return '<p class="empty-state">No bookings yet.</p>';
    return days
      .map(function (day) {
        var group = groups[day];
        return (
          '<section class="admin-day"><h3>' +
          esc(day) +
          " · " +
          group.count +
          " sessions · " +
          money(group.total) +
          "</h3>" +
          '<div class="table-wrap card"><table><thead><tr><th>Booking</th><th>User</th><th>Advisor</th><th>Time</th><th>Mode</th><th>Amount</th><th>Change advisor</th></tr></thead><tbody>' +
          group.rows
            .map(function (b) {
              var id = b.bookingId || b.id;
              return (
                '<tr><td data-label="Booking">' +
                esc(id) +
                '</td><td data-label="User">' +
                esc(b.email || "—") +
                '</td><td data-label="Advisor">' +
                esc(b.advisorName || b.advisorId || "—") +
                '</td><td data-label="Time">' +
                esc(b.endTime ? (b.time || "") + "–" + b.endTime : b.time || "—") +
                '</td><td data-label="Mode">' +
                esc(modeLabel(b.mode)) +
                '</td><td data-label="Amount">' +
                money(b.total) +
                '</td><td data-label="Advisor"><select class="form-select" data-booking-advisor="' +
                esc(id) +
                '">' +
                advisorOptions(b.advisorId) +
                "</select></td></tr>"
              );
            })
            .join("") +
          "</tbody></table></div></section>"
        );
      })
      .join("");
  }

  var RATE_TIERS = [
    { minutes: 30, discount: 0 },
    { minutes: 45, discount: 0.05 },
    { minutes: 60, discount: 0.1 },
    { minutes: 90, discount: 0.15 },
    { minutes: 120, discount: 0.2 },
  ];

  function sessionRates(base) {
    var amount = Number(base) || 0;
    return RATE_TIERS.map(function (tier) {
      var gross = amount * (tier.minutes / 30);
      return {
        minutes: tier.minutes,
        discount: tier.discount,
        price: Math.round(gross * (1 - tier.discount)),
      };
    });
  }

  function ratePreviewHtml(base) {
    return sessionRates(base)
      .map(function (tier) {
        var off = tier.discount ? " · " + Math.round(tier.discount * 100) + "% off" : "";
        return (
          "<div><strong>" +
          tier.minutes +
          " min</strong> " +
          money(tier.price) +
          off +
          "</div>"
        );
      })
      .join("");
  }

  function parseClock(value) {
    if (!value) return null;
    var parts = String(value).split(":");
    var hours = Number(parts[0]);
    var minutes = Number(parts[1] || 0);
    if (!isFinite(hours) || !isFinite(minutes)) return null;
    if (hours === 24 && minutes === 0) return 1440;
    return hours * 60 + minutes;
  }

  function storeClock(mins) {
    var total = Math.max(0, Math.min(1440, mins));
    if (total === 1440) return "24:00";
    var hours = Math.floor(total / 60);
    var minutes = total % 60;
    return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
  }

  function prettyClock(mins) {
    var normalized = mins >= 1440 ? 0 : mins;
    var hours = Math.floor(normalized / 60);
    var minutes = normalized % 60;
    var suffix = hours >= 12 ? "PM" : "AM";
    var hour12 = hours % 12 || 12;
    return hour12 + ":" + String(minutes).padStart(2, "0") + " " + suffix;
  }

  function spanLabel(mins) {
    var hours = Math.floor(mins / 60);
    var minutes = mins % 60;
    if (!minutes) return hours + (hours === 1 ? " hour" : " hours");
    if (!hours) return minutes + " min";
    return hours + " h " + minutes + " min";
  }

  var HOUR_PRESETS = [
    { label: "Morning", start: "08:00", end: "12:00" },
    { label: "Afternoon", start: "12:00", end: "17:00" },
    { label: "Evening", start: "17:00", end: "22:00" },
    { label: "Daytime", start: "09:00", end: "18:00" },
    { label: "Extended", start: "10:00", end: "22:00" },
  ];

  function paintHours(picker) {
    if (!picker) return;
    var startInput = picker.querySelector("[data-hours-start]");
    var endInput = picker.querySelector("[data-hours-end]");
    var start = parseClock(startInput.value);
    var end = parseClock(endInput.value);
    if (start == null) start = 9 * 60;
    if (end == null || end <= start) end = Math.min(1440, start + 12 * 60);
    startInput.value = storeClock(start);
    endInput.value = storeClock(end);
    var startPct = (start / 1440) * 100;
    var endPct = (end / 1440) * 100;
    var fill = picker.querySelector("[data-hours-fill]");
    var startHandle = picker.querySelector('[data-hours-handle="start"]');
    var endHandle = picker.querySelector('[data-hours-handle="end"]');
    if (fill) {
      fill.style.left = startPct + "%";
      fill.style.width = Math.max(0, endPct - startPct) + "%";
    }
    if (startHandle) {
      startHandle.style.left = startPct + "%";
      startHandle.setAttribute("aria-valuenow", String(start));
      startHandle.setAttribute("aria-valuetext", prettyClock(start));
    }
    if (endHandle) {
      endHandle.style.left = endPct + "%";
      endHandle.setAttribute("aria-valuenow", String(end));
      endHandle.setAttribute("aria-valuetext", prettyClock(end));
    }
    var open = picker.querySelector("[data-hours-open]");
    var close = picker.querySelector("[data-hours-close]");
    var summary = picker.querySelector("[data-hours-summary]");
    if (open) open.textContent = prettyClock(start);
    if (close) close.textContent = prettyClock(end);
    if (summary) {
      summary.textContent = prettyClock(start) + " – " + prettyClock(end) + " · " + spanLabel(end - start);
    }
    picker.querySelectorAll("[data-hours-preset]").forEach(function (btn) {
      var parts = btn.getAttribute("data-hours-preset").split(",");
      var active = storeClock(start) === parts[0] && storeClock(end) === parts[1];
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function setHours(picker, start, end) {
    if (!picker) return;
    var nextStart = Math.max(0, Math.min(start, 1410));
    var nextEnd = Math.max(nextStart + 30, Math.min(end, 1440));
    picker.querySelector("[data-hours-start]").value = storeClock(nextStart);
    picker.querySelector("[data-hours-end]").value = storeClock(nextEnd);
    paintHours(picker);
  }

  function minutesFromTrack(track, clientX) {
    var rect = track.getBoundingClientRect();
    var ratio = rect.width ? (clientX - rect.left) / rect.width : 0;
    ratio = Math.max(0, Math.min(1, ratio));
    return Math.round((ratio * 1440) / 30) * 30;
  }

  function hoursPickerHtml(startValue, endValue) {
    var start = parseClock(startValue);
    var end = parseClock(endValue);
    if (start == null) start = 9 * 60;
    if (end == null || end <= start) end = 21 * 60;
    var startPct = (start / 1440) * 100;
    var endPct = (end / 1440) * 100;
    return (
      '<section class="hours-picker" data-hours-picker>' +
      '<div class="hours-picker__head"><div><h4>Available hours</h4><p class="hint">Drag the handles, or pick a common shift. Bookings must fit inside this window.</p></div>' +
      '<p class="hours-picker__summary" data-hours-summary>' +
      esc(prettyClock(start) + " – " + prettyClock(end) + " · " + spanLabel(end - start)) +
      "</p></div>" +
      '<div class="hours-picker__presets" role="group" aria-label="Common shifts">' +
      HOUR_PRESETS.map(function (preset) {
        var active = storeClock(start) === preset.start && storeClock(end) === preset.end;
        return (
          '<button type="button" class="hours-picker__preset' +
          (active ? " is-active" : "") +
          '" data-hours-preset="' +
          preset.start +
          "," +
          preset.end +
          '" aria-pressed="' +
          (active ? "true" : "false") +
          '">' +
          esc(preset.label) +
          "<small>" +
          esc(prettyClock(parseClock(preset.start)) + "–" + prettyClock(parseClock(preset.end))) +
          "</small></button>"
        );
      }).join("") +
      "</div>" +
      '<div class="hours-picker__clock">' +
      '<div class="hours-picker__side"><span>Opens</span><strong data-hours-open>' +
      esc(prettyClock(start)) +
      '</strong><div class="hours-picker__step"><button type="button" data-hours-step="start" data-delta="-30" aria-label="Open 30 minutes earlier">−</button><button type="button" data-hours-step="start" data-delta="30" aria-label="Open 30 minutes later">+</button></div></div>' +
      '<div class="hours-picker__track-wrap"><div class="hours-picker__track" data-hours-track>' +
      '<div class="hours-picker__fill" data-hours-fill style="left:' +
      startPct +
      "%;width:" +
      (endPct - startPct) +
      '%"></div>' +
      '<button type="button" class="hours-picker__handle" data-hours-handle="start" aria-label="Opening time" role="slider" aria-valuemin="0" aria-valuemax="1410" aria-valuenow="' +
      start +
      '" style="left:' +
      startPct +
      '%"></button>' +
      '<button type="button" class="hours-picker__handle hours-picker__handle--end" data-hours-handle="end" aria-label="Closing time" role="slider" aria-valuemin="30" aria-valuemax="1440" aria-valuenow="' +
      end +
      '" style="left:' +
      endPct +
      '%"></button></div>' +
      '<div class="hours-picker__scale" aria-hidden="true"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div></div>' +
      '<div class="hours-picker__side hours-picker__side--end"><span>Closes</span><strong data-hours-close>' +
      esc(prettyClock(end)) +
      '</strong><div class="hours-picker__step"><button type="button" data-hours-step="end" data-delta="-30" aria-label="Close 30 minutes earlier">−</button><button type="button" data-hours-step="end" data-delta="30" aria-label="Close 30 minutes later">+</button></div></div>' +
      "</div>" +
      '<input type="hidden" name="hoursStart" data-hours-start value="' +
      esc(storeClock(start)) +
      '" />' +
      '<input type="hidden" name="hoursEnd" data-hours-end value="' +
      esc(storeClock(end)) +
      '" /></section>'
    );
  }

  function advisorForm(a) {
    a = a || {};
    var days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    var selected = a.availability || [];
    var price30 = a.price30 != null ? a.price30 : a.price || 0;
    var hoursStart = a.hoursStart || "";
    var hoursEnd = a.hoursEnd || "";
    return (
      '<form class="card admin-form" data-advisor-form><h3>' +
      (a.id ? "Edit advisor" : "New advisor") +
      '</h3><input type="hidden" name="id" value="' +
      esc(a.id || "") +
      '" /><div class="form-row"><div class="form-group"><label>Name</label><input class="form-control" name="name" required value="' +
      esc(a.name || "") +
      '" /></div><div class="form-group"><label>Gender</label><select class="form-select" name="gender"><option' +
      (a.gender === "Female" ? " selected" : "") +
      '>Female</option><option' +
      (a.gender === "Male" ? " selected" : "") +
      '>Male</option><option' +
      (a.gender === "Other" ? " selected" : "") +
      ">Other</option></select></div></div>" +
      '<div class="form-group"><label>Photo URL</label><input class="form-control" name="photo" value="' +
      esc(a.photo || "") +
      '" /></div><div class="form-group"><label>Bio</label><textarea class="form-textarea" name="bio">' +
      esc(a.bio || "") +
      '</textarea></div><div class="form-row"><div class="form-group"><label>Languages</label><input class="form-control" name="languages" value="' +
      esc((a.languages || []).join(", ")) +
      '" /></div><div class="form-group"><label>Specialties</label><input class="form-control" name="specialties" value="' +
      esc((a.specialties || []).join(", ")) +
      '" /></div></div><div class="form-row"><div class="form-group"><label>Skills</label><input class="form-control" name="skills" value="' +
      esc((a.skills || []).join(", ")) +
      '" /></div><div class="form-group"><label>Education</label><input class="form-control" name="education" value="' +
      esc(a.education || "") +
      '" /></div></div><div class="form-row"><div class="form-group"><label>Years</label><input class="form-control" name="experience" type="number" min="0" value="' +
      esc(a.experience || 0) +
      '" /></div><div class="form-group"><label>Rating</label><input class="form-control" name="rating" type="number" min="0" max="5" step="0.1" value="' +
      esc(a.rating || 5) +
      '" /></div><div class="form-group"><label>Reviews</label><input class="form-control" name="reviewsCount" type="number" min="0" value="' +
      esc(a.reviewsCount || 0) +
      '" /></div></div><div class="form-group"><label for="advisor-price-30">30 min price ₹</label><input class="form-control" id="advisor-price-30" name="price30" type="number" min="1" step="1" required value="' +
      esc(price30 || "") +
      '" /><p class="hint">Longer sessions use this price, then apply a discount: 45 min 5%, 60 min 10%, 90 min 15%, 120 min 20%.</p><div class="admin-rate-preview" data-rate-preview>' +
      ratePreviewHtml(price30) +
      '</div></div>' +
      hoursPickerHtml(hoursStart, hoursEnd) +
      '<fieldset class="form-group"><legend>Available days</legend><div class="admin-days">' +
      days
        .map(function (day) {
          return (
            '<label class="form-check"><input type="checkbox" name="availability" value="' +
            day +
            '"' +
            (selected.indexOf(day) >= 0 ? " checked" : "") +
            " /> " +
            day +
            "</label>"
          );
        })
        .join("") +
      '</div></fieldset><label class="form-check"><input type="checkbox" name="active"' +
      (a.active === false ? "" : " checked") +
      ' /> Visible on the website</label><div class="btn-group mt-4"><button class="btn btn--primary" type="submit">Save advisor</button><button class="btn btn--ghost" type="button" data-cancel-advisor>Cancel</button></div></form>'
    );
  }

  function sortedAdvisors() {
    return state.advisors.slice().sort(function (a, b) {
      var rankA = Number(a.rank) > 0 ? Number(a.rank) : 100000;
      var rankB = Number(b.rank) > 0 ? Number(b.rank) : 100000;
      if (rankA !== rankB) return rankA - rankB;
      return String(a.name || "").localeCompare(String(b.name || ""));
    });
  }

  function discountPreviewLine(percent) {
    var Data = window.MyTalksData;
    var samples = [499, 549, 599];
    return samples
      .map(function (amount) {
        var sale = Data && Data.applyListenerDiscount
          ? Data.applyListenerDiscount(amount, percent)
          : amount;
        return "₹" + amount + " → ₹" + sale;
      })
      .join(" · ");
  }

  function renderDiscountCard() {
    var percent = Number(state.listenerDiscountPercent) || 0;
    var presets = [0, 10, 20, 25, 50];
    var buttons = presets
      .map(function (value) {
        return (
          '<button type="button" class="btn btn--ghost btn--sm" data-discount-preset="' +
          value +
          '">' +
          value +
          "%</button>"
        );
      })
      .join(" ");
    return (
      '<div class="card mb-6"><h2>Listener discount</h2><p class="hint mt-4">Set a percent off every listener price. 50% makes ₹499 become ₹249. Leftover amounts like ₹259 or ₹279 round to ₹249.</p>' +
      '<form class="mt-6" data-discount-form><div class="form-row"><div class="form-group"><label for="site-discount">Percent off</label><input class="form-control" id="site-discount" name="percent" type="number" min="0" max="90" step="1" value="' +
      esc(percent) +
      '" /></div></div><p class="hint mt-4">' +
      buttons +
      '</p><p class="hint mt-4" data-discount-preview>' +
      esc(discountPreviewLine(percent)) +
      '</p><div class="mt-6"><button class="btn btn--primary" type="submit">Save discount</button></div></form></div>'
    );
  }

  function renderAdvisors() {
    var ordered = sortedAdvisors();
    var total = ordered.length;
    var visibleBefore = 0;
    var rows = total
      ? ordered
          .map(function (a, index) {
            var position = index + 1;
            var onHomepage = a.active !== false && visibleBefore < 3;
            if (a.active !== false) visibleBefore += 1;
            var options = "";
            var i;
            for (i = 1; i <= total; i++) {
              options +=
                '<option value="' +
                i +
                '"' +
                (i === position ? " selected" : "") +
                ">" +
                i +
                "</option>";
            }
            var saving = state.rankSaving && String(state.rankSaving) === String(a.id);
            return (
              '<li class="rank-board__row' +
              (saving ? " is-saving" : "") +
              '" data-open-advisor="' +
              esc(a.id) +
              '">' +
              '<span class="rank-board__badge">' +
              position +
              "</span>" +
              '<img src="' +
              esc(a.photo || "") +
              '" alt="" width="48" height="48" />' +
              '<div><a class="rank-board__name" href="admin-advisor?id=' +
              esc(encodeURIComponent(a.id)) +
              '"><strong>' +
              esc(a.name) +
              "</strong></a><p>" +
              esc((a.languages || []).join(", ")) +
              (a.active === false ? " · Hidden" : onHomepage ? " · On homepage" : "") +
              "</p></div>" +
              '<label class="rank-board__pick"><span>Rank</span><select class="form-select" data-advisor-rank="' +
              esc(a.id) +
              '">' +
              options +
              "</select></label>" +
              '<div class="rank-board__moves">' +
              '<button type="button" class="btn btn--ghost btn--sm" data-rank-move="up" data-rank-id="' +
              esc(a.id) +
              '"' +
              (position === 1 || state.rankSaving ? " disabled" : "") +
              ' aria-label="Move ' +
              esc(a.name) +
              ' up">' +
              (saving ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> ' : "") +
              "Up</button>" +
              '<button type="button" class="btn btn--ghost btn--sm" data-rank-move="down" data-rank-id="' +
              esc(a.id) +
              '"' +
              (position === total || state.rankSaving ? " disabled" : "") +
              ' aria-label="Move ' +
              esc(a.name) +
              ' down">Down</button></div>' +
              '<div class="btn-group">' +
              '<button type="button" class="btn btn--ghost btn--sm" data-edit-advisor="' +
              esc(a.id) +
              '">Edit</button>' +
              '<button type="button" class="btn btn--ghost btn--sm" data-delete-advisor="' +
              esc(a.id) +
              '">Delete</button></div></li>'
            );
          })
          .join("")
      : '<p class="empty-state">No advisors in Firestore yet.</p>';
    return (
      renderDiscountCard() +
      '<p class="admin-user__hint">Tap an advisor name to open their bookings.</p>' +
      '<div class="btn-group mb-6"><button type="button" class="btn btn--primary" data-new-advisor>Add advisor</button></div>' +
      (state.editing !== null ? advisorForm(state.editing) : "") +
      '<section class="rank-board"><div class="rank-board__head"><h3>Display order</h3><p class="hint">Rank 1 appears first. The homepage shows the first three visible advisors.</p>' +
      (state.rankSaving
        ? '<p class="rank-board__status" role="status"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Updating order…</p>'
        : "") +
      '</div><ol class="rank-board__list">' +
      rows +
      "</ol></section>"
    );
  }

  function bookingsForUser(user) {
    var id = user.id || user.uid;
    var email = String(user.email || "").toLowerCase();
    return state.bookings
      .filter(function (b) {
        return b.userId === id || String(b.email || "").toLowerCase() === email;
      })
      .sort(function (a, b) {
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      });
  }

  function unfinishedVisits(user, bookings) {
    var id = user.id || user.uid;
    var email = String(user.email || "").toLowerCase();
    return (state.visits || [])
      .filter(function (visit) {
        return visit.userId === id || String(visit.email || "").toLowerCase() === email;
      })
      .filter(function (visit) {
        var opened = Date.parse(visit.visitedAtClient || visit.visitedAt || "");
        if (isNaN(opened)) return true;
        return !bookings.some(function (booking) {
          var created = Date.parse(booking.createdAt || "");
          return !isNaN(created) && created >= opened - 60000;
        });
      })
      .sort(function (a, b) {
        return String(b.visitedAtClient || b.visitedAt || "").localeCompare(
          String(a.visitedAtClient || a.visitedAt || "")
        );
      });
  }

  function renderUserPage() {
    var id = recordId();
    var user = state.users.find(function (item) {
      return String(item.id || item.uid) === String(id);
    });
    var title = document.querySelector("[data-page-title]");
    if (!user) {
      if (title) title.textContent = "User";
      root.innerHTML =
        '<a class="profile-back" href="admin?tab=users" data-admin-back><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Users</a>' +
        '<div class="card"><h2>User not found</h2><p class="mt-4">This account is not in the admin list.</p></div>';
      return;
    }
    var name = user.name || user.displayName || user.email || "User";
    if (title) title.textContent = name;
    document.title = name + " — Admin";
    var bookings = bookingsForUser(user);
    var upcoming = bookings.filter(function (booking) {
      return bookingBucket(booking) === "upcoming";
    }).length;
    var visits = unfinishedVisits(user, bookings);
    var email = String(user.email || "").toLowerCase();
    var tickets = state.tickets.filter(function (ticket) {
      return ticket.userId === (user.id || user.uid) || String(ticket.email || "").toLowerCase() === email;
    });
    var blocked = user.is_block === true;
    var photo = user.photoURL
      ? '<img class="profile-hero__photo" src="' + esc(user.photoURL) + '" alt="" width="88" height="88" />'
      : '<span class="profile-hero__photo profile-hero__fallback" aria-hidden="true">' +
        esc(String(name).charAt(0).toUpperCase()) +
        "</span>";
    var bookingRows = bookings.length
      ? bookings
          .map(function (booking) {
            return (
              "<tr><td data-label=\"Advisor\">" +
              esc(booking.advisorName || advisorNameById(booking.advisorId)) +
              '</td><td data-label="Date">' +
              esc(dayKey(booking.date)) +
              '</td><td data-label="Time">' +
              esc(bookingClock(booking)) +
              '</td><td data-label="Status">' +
              statusBadge(booking.status) +
              '</td><td data-label="Amount">' +
              money(booking.total) +
              "</td></tr>"
            );
          })
          .join("")
      : '<tr><td colspan="5">No bookings yet.</td></tr>';
    var visitRows = visits.length
      ? visits
          .map(function (visit) {
            var when = visit.visitedAtClient || visit.visitedAt || "";
            return (
              "<tr><td data-label=\"When\">" +
              prettyWhen(when) +
              '</td><td data-label="Advisor">' +
              esc(advisorNameById(visit.advisorId)) +
              "</td></tr>"
            );
          })
          .join("")
      : '<tr><td colspan="2">Every booking-page visit was followed by a booking.</td></tr>';
    var ticketRows = tickets.length
      ? tickets
          .map(function (ticket) {
            return (
              "<tr><td data-label=\"Ticket\">" +
              esc(ticket.ticketId || ticket.id) +
              '</td><td data-label="Subject">' +
              esc(ticket.subject || "Ticket") +
              '</td><td data-label="Status">' +
              statusBadge(ticket.status || "Open") +
              "</td></tr>"
            );
          })
          .join("")
      : '<tr><td colspan="3">No support tickets.</td></tr>';
    root.innerHTML =
      '<a class="profile-back" href="admin?tab=users" data-admin-back><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Users</a>' +
      '<section class="card profile-hero">' +
      photo +
      '<div><p class="profile-kicker">User</p><h2>' +
      esc(name) +
      "</h2><p>" +
      esc(user.email || "No email on file") +
      '</p><div class="profile-pills">' +
      (blocked
        ? '<span class="badge">Blocked</span>'
        : '<span class="badge badge--success">Active</span>') +
      '<span class="badge">' +
      esc(user.role || "user") +
      "</span></div></div></section>" +
      '<div class="profile-stats">' +
      statBox(bookings.length, "Bookings") +
      statBox(upcoming, "Upcoming") +
      statBox(user.activityCount || 0, "Tracked steps") +
      statBox(visits.length, "Left without booking") +
      "</div>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Activity</h3><p data-activity-count>Loading the timeline…</p></div>' +
      '<div class="table-wrap card"><table class="activity-log"><thead><tr><th>When</th><th>What</th><th>Advisor</th><th>Details</th></tr></thead><tbody data-activity-body>' +
      '<tr><td colspan="4">Loading…</td></tr>' +
      "</tbody></table></div></section>" +
      '<section class="card profile-section"><h3>Account</h3><dl class="profile-facts">' +
      fact("Phone", user.phone) +
      fact("Sign-in", user.provider) +
      (user.createdAt ? '<div><dt>Created</dt><dd>' + prettyWhen(user.createdAt) + "</dd></div>" : "") +
      (user.lastSeenAt || user.lastLoginAt
        ? '<div><dt>Last seen</dt><dd>' + prettyWhen(user.lastSeenAt || user.lastLoginAt) + "</dd></div>"
        : "") +
      fact("Last page", user.lastPageLabel) +
      fact("Last advisor", user.lastAdvisorName) +
      fact("Timezone", user.timezone) +
      fact("Language", user.locale) +
      fact("Last IP", user.lastIp) +
      fact("Booking page visits", user.bookingPageVisitCount) +
      "</dl></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>IP addresses</h3><p>Every address this account has used.</p></div>' +
      '<div class="table-wrap card"><table><thead><tr><th>IP</th><th>First seen</th><th>Last seen</th><th>Visits</th><th>Last page</th><th></th></tr></thead><tbody>' +
      ipRows(
        user.ips && user.ips.length
          ? user.ips
          : user.lastIp
            ? [{ ip: user.lastIp, firstSeenAt: user.lastIpAt, lastSeenAt: user.lastIpAt, hits: 1, lastPage: user.lastPage }]
            : [],
        "No IP recorded for this account yet."
      ) +
      "</tbody></table></div></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Bookings</h3><p>Newest first.</p></div>' +
      '<div class="table-wrap card"><table><thead><tr><th>Advisor</th><th>Date</th><th>Time</th><th>Status</th><th>Amount</th></tr></thead><tbody>' +
      bookingRows +
      "</tbody></table></div></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Opened the booking page, did not finish</h3><p>Visits with no booking afterward.</p></div>' +
      '<div class="table-wrap card"><table><thead><tr><th>When</th><th>Advisor</th></tr></thead><tbody>' +
      visitRows +
      "</tbody></table></div></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Support tickets</h3></div>' +
      '<div class="table-wrap card"><table><thead><tr><th>Ticket</th><th>Subject</th><th>Status</th></tr></thead><tbody>' +
      ticketRows +
      "</tbody></table></div></section>";
    loadUserActivity(user.id || user.uid);
  }

  function activityAction(action) {
    var labels = {
      view: "Opened page",
      open: "Opened booking",
      "choose-advisor": "Chose advisor",
      "choose-date": "Chose a date",
      "choose-time": "Chose a start time",
      "choose-duration": "Chose a length",
      "choose-mode": "Chose chat, voice, or video",
      pay: "Tapped pay",
      booked: "Booking saved",
    };
    return labels[action] || action || "Opened page";
  }

  function activityRows(rows) {
    if (!rows.length) {
      return '<tr><td colspan="4">No signed-in page visits yet.</td></tr>';
    }
    return rows
      .map(function (item) {
        var what = activityAction(item.action);
        if (item.kind === "advisor" && item.advisorName) what = "Opened advisor profile";
        else if (item.label && item.kind === "page") what = "Opened " + item.label;
        return (
          "<tr><td data-label=\"When\">" +
          prettyWhen(item.createdAtClient || item.createdAt) +
          '</td><td data-label="What">' +
          esc(what) +
          '</td><td data-label="Advisor">' +
          esc(item.advisorName || (item.advisorId ? advisorNameById(item.advisorId) : "—")) +
          '</td><td data-label="Details">' +
          esc(item.detail || item.label || "—") +
          "</td></tr>"
        );
      })
      .join("");
  }

  function loadUserActivity(userId) {
    var request = ++activityRequest;
    var DB = window.MyTalksDB;
    if (!DB || !DB.listActivityForUser) {
      var missing = root.querySelector("[data-activity-body]");
      if (missing) missing.innerHTML = '<tr><td colspan="4">Activity storage is not available.</td></tr>';
      return;
    }
    DB.listActivityForUser(userId)
      .then(function (rows) {
        if (request !== activityRequest) return;
        var body = root.querySelector("[data-activity-body]");
        var count = root.querySelector("[data-activity-count]");
        if (body) body.innerHTML = activityRows(rows || []);
        if (count) {
          var total = (rows || []).length;
          count.textContent =
            total + " recorded step" + (total === 1 ? "" : "s") + ", newest first.";
        }
      })
      .catch(function () {
        if (request !== activityRequest) return;
        var body = root.querySelector("[data-activity-body]");
        var count = root.querySelector("[data-activity-count]");
        if (body) body.innerHTML = '<tr><td colspan="4">Activity could not be loaded.</td></tr>';
        if (count) count.textContent = "The timeline did not load.";
      });
  }

  function renderAdvisorPage() {
    var id = recordId();
    var advisor = state.advisors.find(function (item) {
      return String(item.id) === String(id);
    });
    var title = document.querySelector("[data-page-title]");
    if (!advisor) {
      if (title) title.textContent = "Advisor";
      root.innerHTML =
        '<a class="profile-back" href="admin?tab=advisors" data-admin-back><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Advisors</a>' +
        '<div class="card"><h2>Advisor not found</h2><p class="mt-4">This profile is not in the admin list.</p></div>';
      return;
    }
    if (title) title.textContent = advisor.name || "Advisor";
    document.title = (advisor.name || "Advisor") + " — Admin";
    var mine = state.bookings.filter(function (booking) {
      return String(booking.advisorId) === String(advisor.id);
    });
    var upcoming = mine
      .filter(function (booking) {
        return bookingBucket(booking) === "upcoming";
      })
      .sort(function (a, b) {
        return bookingEnd(a) - bookingEnd(b);
      });
    var pending = mine
      .filter(function (booking) {
        return bookingBucket(booking) === "pending";
      })
      .sort(function (a, b) {
        return bookingEnd(b) - bookingEnd(a);
      });
    var complete = mine
      .filter(function (booking) {
        return bookingBucket(booking) === "complete";
      })
      .sort(function (a, b) {
        return bookingEnd(b) - bookingEnd(a);
      });
    function sessionRows(list, emptyText) {
      if (!list.length) return '<tr><td colspan="5">' + esc(emptyText) + "</td></tr>";
      return list
        .map(function (booking) {
          return (
            "<tr><td data-label=\"User\">" +
            esc(booking.email || booking.phone || "—") +
            '</td><td data-label="Date">' +
            esc(dayKey(booking.date)) +
            '</td><td data-label="Time">' +
            esc(bookingClock(booking)) +
            '</td><td data-label="Status">' +
            statusBadge(booking.status) +
            '</td><td data-label="Amount">' +
            money(booking.total) +
            "</td></tr>"
          );
        })
        .join("");
    }
    var photo = advisor.photo
      ? '<img class="profile-hero__photo" src="' + esc(advisor.photo) + '" alt="" width="88" height="88" />'
      : '<span class="profile-hero__photo profile-hero__fallback" aria-hidden="true">' +
        esc(String(advisor.name || "A").charAt(0).toUpperCase()) +
        "</span>";
    var hours =
      advisor.hoursStart && advisor.hoursEnd ? advisor.hoursStart + "–" + advisor.hoursEnd : "";
    root.innerHTML =
      '<a class="profile-back" href="admin?tab=advisors" data-admin-back><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Advisors</a>' +
      '<section class="card profile-hero">' +
      photo +
      '<div><p class="profile-kicker">Advisor</p><h2>' +
      esc(advisor.name || "Advisor") +
      "</h2><p>" +
      esc((advisor.languages || []).join(", ") || advisor.education || "") +
      '</p><div class="profile-pills">' +
      (advisor.active === false
        ? '<span class="badge">Hidden</span>'
        : '<span class="badge badge--success">Visible</span>') +
      (Number(advisor.rank) > 0
        ? '<span class="badge">Rank ' + esc(advisor.rank) + "</span>"
        : "") +
      "</div></div></section>" +
      '<div class="profile-stats">' +
      statBox(upcoming.length, "Upcoming") +
      statBox(pending.length, "Pending") +
      statBox(complete.length, "Complete") +
      "</div>" +
      '<section class="card profile-section"><h3>Profile</h3>' +
      (advisor.bio ? '<p class="profile-bio">' + esc(advisor.bio) + "</p>" : "") +
      '<dl class="profile-facts">' +
      fact("Specialties", advisor.specialties) +
      fact("Languages", advisor.languages) +
      fact("Experience", advisor.experience ? advisor.experience + " years" : "") +
      fact("Education", advisor.education) +
      fact("Hours", hours) +
      fact("Days", advisor.availability) +
      fact("30 min price", advisor.price30 || advisor.price ? money(advisor.price30 || advisor.price) : "") +
      "</dl></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Upcoming bookings</h3><p>' +
      upcoming.length +
      " session" +
      (upcoming.length === 1 ? "" : "s") +
      '</p></div><div class="table-wrap card"><table><thead><tr><th>User</th><th>Date</th><th>Time</th><th>Status</th><th>Amount</th></tr></thead><tbody>' +
      sessionRows(upcoming, "No upcoming bookings.") +
      "</tbody></table></div></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Pending bookings</h3><p>' +
      pending.length +
      " session" +
      (pending.length === 1 ? "" : "s") +
      " still need to be marked complete." +
      '</p></div><div class="table-wrap card"><table><thead><tr><th>User</th><th>Date</th><th>Time</th><th>Status</th><th>Amount</th></tr></thead><tbody>' +
      sessionRows(pending, "No bookings are waiting.") +
      "</tbody></table></div></section>" +
      '<section class="profile-section"><div class="profile-section__head"><h3>Complete bookings</h3><p>' +
      complete.length +
      " session" +
      (complete.length === 1 ? "" : "s") +
      '</p></div><div class="table-wrap card"><table><thead><tr><th>User</th><th>Date</th><th>Time</th><th>Status</th><th>Amount</th></tr></thead><tbody>' +
      sessionRows(complete, "No complete bookings.") +
      "</tbody></table></div></section>";
  }

  function contactRows(source) {
    return (state.contacts || []).filter(function (item) {
      var kind = item.source || "contact";
      return kind === source;
    });
  }

  function renderInquiries() {
    var rows = contactRows("contact");
    if (!rows.length) return '<p class="empty-state">No contact messages yet.</p>';
    return (
      '<div class="table-wrap card"><table><thead><tr><th>When</th><th>Name</th><th>Email</th><th>Subject</th><th>Message</th></tr></thead><tbody>' +
      rows
        .map(function (item) {
          return (
            "<tr><td data-label=\"When\">" +
            prettyWhen(item.createdAt) +
            '</td><td data-label="Name">' +
            esc(item.name || "—") +
            '</td><td data-label="Email">' +
            esc(item.email || "—") +
            '</td><td data-label="Subject">' +
            esc(item.subject || "—") +
            '</td><td data-label="Message">' +
            esc(item.message || "—") +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>"
    );
  }

  function renderApplications() {
    var rows = contactRows("advisor-apply");
    if (!rows.length) return '<p class="empty-state">No advisor applications yet.</p>';
    return (
      '<div class="table-wrap card"><table><thead><tr><th>When</th><th>Name</th><th>Email</th><th>Mobile</th><th>Languages</th><th>Experience</th><th>Specializations</th><th>Why they want to join</th></tr></thead><tbody>' +
      rows
        .map(function (item) {
          return (
            "<tr><td data-label=\"When\">" +
            prettyWhen(item.createdAt) +
            '</td><td data-label="Name">' +
            esc(item.name || "—") +
            '</td><td data-label="Email">' +
            esc(item.email || "—") +
            '</td><td data-label="Mobile">' +
            esc(item.phone || "—") +
            '</td><td data-label="Languages">' +
            esc(item.languages || "—") +
            '</td><td data-label="Experience">' +
            esc(item.experience || "—") +
            '</td><td data-label="Specializations">' +
            esc(item.specialties || "—") +
            '</td><td data-label="Why they want to join">' +
            esc(item.why || "—") +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>"
    );
  }

  function couponUseRows(uses) {
    return uses
      .map(function (use) {
        return (
          "<tr><td data-label=\"Email\">" +
          esc(use.email || use.uid || "—") +
          '</td><td data-label="Booking">' +
          esc(use.bookingId || "—") +
          '</td><td data-label="Paid">₹' +
          esc(use.paid || 0) +
          '</td><td data-label="When">' +
          esc(String(use.createdAt || "").slice(0, 16).replace("T", " ") || "—") +
          "</td></tr>"
        );
      })
      .join("");
  }

  function couponUsesDialog() {
    if (!state.couponInfo) return "";
    var body = state.couponUsesLoading
      ? '<p class="empty-state">Loading…</p>'
      : state.couponUses.length
        ? '<div class="table-wrap"><table><thead><tr><th>Email</th><th>Booking</th><th>Paid</th><th>When</th></tr></thead><tbody>' +
          couponUseRows(state.couponUses) +
          "</tbody></table></div>"
        : "<p>No one has used this coupon yet.</p>";
    return (
      '<div class="modal-backdrop is-open" data-coupon-info-modal><div class="modal coupon-uses-modal" role="dialog" aria-modal="true" aria-labelledby="coupon-uses-title"><h3 id="coupon-uses-title">Who used ' +
      esc(state.couponInfo) +
      "</h3>" +
      body +
      '<div class="modal__actions"><button type="button" class="btn btn--primary" data-coupon-info-close>Close</button></div></div></div>'
    );
  }

  function couponByCode(code) {
    var key = String(code || "").trim().toUpperCase();
    return state.coupons.find(function (coupon) {
      return coupon.code === key;
    });
  }

  function renderCoupons() {
    var editing = couponByCode(state.couponEditing);
    var amount = editing ? editing.amount : "";
    var expires = editing ? editing.expiresAt : "";
    var maxUses = editing ? editing.maxUses : "";
    var active = !editing || editing.active !== false;
    var rows = state.coupons.length
      ? state.coupons
          .map(function (coupon) {
            var expired = coupon.expiresAt && coupon.expiresAt < new Date().toISOString().slice(0, 10);
            var full = coupon.usedCount >= coupon.maxUses;
            var status = !coupon.active ? "Paused" : expired ? "Expired" : full ? "Full" : "Active";
            return (
              "<tr><td data-label=\"Code\"><strong>" +
              esc(coupon.code) +
              '</strong></td><td data-label="Off">₹' +
              esc(coupon.amount) +
              '</td><td data-label="Expires">' +
              esc(coupon.expiresAt || "—") +
              '</td><td data-label="Used"><span class="coupon-used">' +
              esc(coupon.usedCount) +
              " / " +
              esc(coupon.maxUses) +
              '<button type="button" class="coupon-info" data-coupon-info="' +
              esc(coupon.code) +
              '" aria-label="Who used ' +
              esc(coupon.code) +
              '"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button></span></td><td data-label="Status">' +
              esc(status) +
              '</td><td data-label=""><button type="button" class="btn btn--ghost btn--sm" data-coupon-edit="' +
              esc(coupon.code) +
              '">Edit</button> <button type="button" class="btn btn--ghost btn--sm" data-coupon-delete="' +
              esc(coupon.code) +
              '">Delete</button></td></tr>'
            );
          })
          .join("")
      : '<tr><td colspan="6">No coupons yet.</td></tr>';
    return (
      '<div class="card mb-6"><h2>' +
      (editing ? "Edit " + esc(editing.code) : "New coupon") +
      '</h2><p class="hint mt-4">The amount is taken off the session price. A booking is never free: at least ₹1 is charged.</p>' +
      '<form class="mt-6" data-coupon-form><div class="form-row"><div class="form-group"><label for="coupon-code">Code</label><input class="form-control" id="coupon-code" name="code" maxlength="20" autocomplete="off" placeholder="MYTALK100" value="' +
      esc(editing ? editing.code : "") +
      '"' +
      (editing ? " readonly" : "") +
      ' /></div><div class="form-group"><label for="coupon-amount">Discount up to (₹)</label><input class="form-control" id="coupon-amount" name="amount" type="number" min="1" step="1" required value="' +
      esc(amount) +
      '" /></div></div><div class="form-row"><div class="form-group"><label for="coupon-expires">Expiry date</label><input class="form-control" id="coupon-expires" name="expiresAt" type="date" required value="' +
      esc(expires) +
      '" /></div><div class="form-group"><label for="coupon-max">Number of people</label><input class="form-control" id="coupon-max" name="maxUses" type="number" min="1" step="1" required value="' +
      esc(maxUses) +
      '" /></div></div><label class="mt-4"><input type="checkbox" name="active"' +
      (active ? " checked" : "") +
      ' /> Active</label><div class="mt-6" style="display:flex;gap:0.75rem;flex-wrap:wrap"><button class="btn btn--primary" type="submit">' +
      (editing ? "Save coupon" : "Create coupon") +
      '</button>' +
      (editing
        ? '<button class="btn btn--ghost" type="button" data-coupon-cancel>Cancel</button><button class="btn btn--ghost" type="button" data-coupon-delete="' +
          esc(editing.code) +
          '">Delete coupon</button>'
        : "") +
      "</div></form></div>" +
      couponUsesDialog() +
      '<div class="table-wrap card"><table><thead><tr><th>Code</th><th>Off</th><th>Expires</th><th>Used</th><th>Status</th><th></th></tr></thead><tbody>' +
      rows +
      "</tbody></table></div>"
    );
  }

  function tabCount(tab) {
    if (tab === "users") return state.users.length;
    if (tab === "tickets") return state.tickets.length;
    if (tab === "payments" || tab === "bookings") return state.bookings.length;
    if (tab === "transactions") return (state.transactions || []).length;
    if (tab === "advisors") return state.advisors.length;
    if (tab === "coupons") return (state.coupons || []).length;
    if (tab === "visitors") return (state.visitors || []).length;
    if (tab === "inquiries") return contactRows("contact").length;
    if (tab === "applications") return contactRows("advisor-apply").length;
    return 0;
  }

  function render() {
    var labels = {
      users: "Users",
      tickets: "Tickets",
      payments: "Payments",
      transactions: "Transactions",
      bookings: "Bookings",
      advisors: "Advisors",
      inquiries: "Contact",
      applications: "Applications",
      coupons: "Coupons",
      visitors: "IP list",
    };
    var icons = {
      users: "fa-users",
      tickets: "fa-headset",
      payments: "fa-indian-rupee-sign",
      transactions: "fa-receipt",
      bookings: "fa-calendar-check",
      advisors: "fa-user-tie",
      inquiries: "fa-envelope",
      applications: "fa-user-plus",
      coupons: "fa-ticket",
      visitors: "fa-location-dot",
    };
    var blurbs = {
      users: "Filter by new, active, upcoming bookings, or quiet accounts, then open a timeline.",
      tickets: "Support requests and the status of each one.",
      payments: "Daily totals and the advisor on each session.",
      transactions: "Move a payment between pending, success, and failed.",
      bookings: "Confirm, reschedule, complete, or cancel a session.",
      advisors: "Profiles, hours, rates, and the order visitors see.",
      inquiries: "Messages sent from the contact form.",
      applications: "People who asked to become an advisor.",
      coupons: "Create a code, set the limit, and see who used it.",
      visitors: "Addresses from people who opened the site without signing in.",
    };
    var groups = [
      { label: "People", tabs: ["users", "visitors", "advisors"] },
      { label: "Sessions", tabs: ["bookings", "tickets"] },
      { label: "Money", tabs: ["payments", "transactions", "coupons"] },
      { label: "Inbox", tabs: ["inquiries", "applications"] },
    ];
    var panel =
      state.tab === "tickets"
        ? renderTickets()
        : state.tab === "payments"
          ? renderPayments()
          : state.tab === "transactions"
            ? renderTransactions()
            : state.tab === "bookings"
            ? renderBookings()
            : state.tab === "advisors"
              ? renderAdvisors()
              : state.tab === "inquiries"
                ? renderInquiries()
                : state.tab === "applications"
                ? renderApplications()
                : state.tab === "coupons"
                  ? renderCoupons()
                  : state.tab === "visitors"
                    ? renderVisitors()
                    : renderUsers();
    var count = tabCount(state.tab);
    var nav = groups
      .map(function (group) {
        return (
          '<p class="admin-nav__label">' +
          group.label +
          "</p>" +
          group.tabs
            .map(function (tab) {
              return (
                '<button type="button" class="admin-nav__btn' +
                (state.tab === tab ? " is-active" : "") +
                '" data-admin-tab="' +
                tab +
                '"><i class="fa-solid ' +
                icons[tab] +
                '" aria-hidden="true"></i><span>' +
                labels[tab] +
                "</span></button>"
              );
            })
            .join("")
        );
      })
      .join("");
    root.innerHTML =
      '<div class="admin-shell">' +
      '<aside class="admin-side">' +
      '<div class="admin-side__brand"><span class="admin-side__mark" aria-hidden="true">M</span><div><strong>MyTalk</strong><span>Control room</span></div></div>' +
      '<nav class="admin-nav" aria-label="Admin sections">' +
      nav +
      "</nav></aside>" +
      '<div class="admin-main">' +
      '<header class="admin-head"><div><p class="admin-kicker">Admin</p><h2>' +
      esc(labels[state.tab] || "Admin") +
      "</h2><p>" +
      esc(blurbs[state.tab] || "") +
      '</p></div><p class="admin-count"><strong>' +
      esc(count) +
      "</strong><span>" +
      (Number(count) === 1 ? "record" : "records") +
      "</span></p></header>" +
      '<div class="admin-panel">' +
      panel +
      "</div></div></div>";
    var mode = historyMode;
    historyMode = "replace";
    rememberAdminView(mode);
  }

  function showGate(html) {
    root.innerHTML = '<div class="admin-gate">' + html + "</div>";
  }

  function storedAdminUid() {
    try {
      return localStorage.getItem("mytalks-admin-uid") || "";
    } catch (e) {
      return "";
    }
  }

  function rememberAdmin(uid) {
    try {
      if (uid) localStorage.setItem("mytalks-admin-uid", uid);
      else localStorage.removeItem("mytalks-admin-uid");
    } catch (e) {
      /* ignore */
    }
  }

  function sessionUid() {
    try {
      var hint = JSON.parse(localStorage.getItem("mytalks-session") || "null");
      return hint && hint.uid ? hint.uid : "";
    } catch (e) {
      return "";
    }
  }

  var knownAdminUid = storedAdminUid();
  var knownAdmin = !!(knownAdminUid && sessionUid() === knownAdminUid);
  if (knownAdmin) {
    root.innerHTML = '<div class="admin-gate"><p class="empty-state">Loading admin…</p></div>';
  }

  function waitForKnownAdmin(Auth) {
    return new Promise(function (resolve) {
      var settled = false;
      var unsub = null;
      function finish(user) {
        if (settled) return;
        settled = true;
        if (typeof unsub === "function") {
          try {
            unsub();
          } catch (e) {
            /* ignore */
          }
        }
        resolve(user || null);
      }
      if (Auth && Auth.onAuthStateChanged) {
        unsub = Auth.onAuthStateChanged(function (next) {
          if (next && next.uid === knownAdminUid) finish(next);
        });
      }
      setTimeout(function () {
        finish(Auth && Auth.getUser ? Auth.getUser() : null);
      }, 2000);
    });
  }

  var ADMIN_TABS = {
    users: true,
    tickets: true,
    payments: true,
    transactions: true,
    bookings: true,
    advisors: true,
    inquiries: true,
    applications: true,
    coupons: true,
    visitors: true,
  };
  var historyMode = "replace";
  var adminReady = false;
  var activityRequest = 0;

  function readAdminLocation() {
    var params = new URLSearchParams(window.location.search);
    var tab = params.get("tab") || "users";
    state.tab = ADMIN_TABS[tab] ? tab : "users";
    var userFilter = params.get("users") || "all";
    state.userFilter = USER_FILTERS[userFilter] ? userFilter : "all";
    var bookingView = params.get("view");
    state.bookingView =
      bookingView === "pending" || bookingView === "complete" ? bookingView : "upcoming";
    var status = params.get("status") || "all";
    state.txStatus =
      status === "paid" || status === "failed" || status === "pending" ? status : "all";
    var from = params.get("from") || "";
    var to = params.get("to") || "";
    state.txFrom = /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : "";
    state.txTo = /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : "";
    state.joinLinkId = "";
    state.couponInfo = "";
    state.couponEditing = state.tab === "coupons" ? String(params.get("coupon") || "") : "";
    state.editing = null;
    if (state.tab === "advisors") {
      var edit = params.get("edit") || "";
      if (edit === "new") state.editing = {};
      else if (edit) {
        state.editing =
          state.advisors.find(function (advisor) {
            return String(advisor.id) === edit;
          }) || null;
      }
    }
  }

  function adminQuery() {
    var params = new URLSearchParams();
    if (state.tab && state.tab !== "users") params.set("tab", state.tab);
    if ((!state.tab || state.tab === "users") && state.userFilter && state.userFilter !== "all") {
      params.set("users", state.userFilter);
    }
    if (
      state.tab === "bookings" &&
      (state.bookingView === "complete" || state.bookingView === "pending")
    ) {
      params.set("view", state.bookingView);
    }
    if (state.tab === "transactions") {
      if (state.txStatus && state.txStatus !== "all") params.set("status", state.txStatus);
      if (state.txFrom) params.set("from", state.txFrom);
      if (state.txTo) params.set("to", state.txTo);
    }
    if (state.tab === "coupons" && state.couponEditing) params.set("coupon", state.couponEditing);
    if (state.tab === "advisors" && state.editing) {
      params.set("edit", state.editing.id ? String(state.editing.id) : "new");
    }
    var text = params.toString();
    return text ? "?" + text : "";
  }

  function rememberAdminView(mode) {
    if (root.getAttribute("data-admin-view")) return;
    var next = window.location.pathname + adminQuery();
    var current = window.location.pathname + window.location.search;
    if (next === current) return;
    var data = { mytalksAdmin: true };
    if (mode === "push") history.pushState(data, "", next);
    else history.replaceState(data, "", next);
  }

  async function refreshOpenUser() {
    var view = root.getAttribute("data-admin-view") || "";
    if (view !== "user" || !window.MyTalksDB || !window.MyTalksDB.getUserProfile) return;
    var id = recordId();
    if (!id) return;
    var fresh = await window.MyTalksDB.getUserProfile(id);
    if (!fresh) return;
    var idx = state.users.findIndex(function (item) {
      return String(item.id || item.uid) === String(id);
    });
    if (idx >= 0) state.users[idx] = Object.assign({}, state.users[idx], fresh);
    else state.users.push(fresh);
    saveAdminCache();
    renderUserPage();
  }

  async function openAdmin(user) {
    rememberAdmin(user.uid);
    if (!state.users.length) await loadAll();
    var view = root.getAttribute("data-admin-view") || "";
    if (!view) readAdminLocation();
    adminReady = true;
    if (view === "user") renderUserPage();
    else if (view === "advisor") renderAdvisorPage();
    else render();
  }

  async function boot() {
    await waitAuth();
    var Auth = window.MyTalksAuth;
    var user = Auth && Auth.getUser ? Auth.getUser() : null;
    if (!user && knownAdmin) user = await waitForKnownAdmin(Auth);
    if (!user) {
      var next = encodeURIComponent(window.location.pathname + window.location.search);
      showGate(
        '<div class="card"><h2>Sign in required</h2><p class="mt-4">Use an admin account to manage MyTalk.</p><a class="btn btn--primary mt-6" href="login?next=' +
          next +
          '">Log in</a></div>'
      );
      return;
    }
    var DB = window.MyTalksDB;
    if (!DB || !DB.getUserProfile) {
      showGate('<p class="empty-state">Firestore is not available.</p>');
      return;
    }
    if (DB.ready) await DB.ready;
    if (knownAdmin && user.uid === knownAdminUid) {
      DB.getUserProfile(user.uid)
        .then(function (profile) {
          if (profile && profile.role === "admin") {
            rememberAdmin(user.uid);
            return;
          }
          rememberAdmin("");
          showGate(
            '<div class="card"><h2>Admin access needed</h2><p class="mt-4">This account is signed in, but it no longer has admin access.</p></div>'
          );
        })
        .catch(function () {});
      try {
        await openAdmin(user);
      } catch (err) {
        showGate(
          '<div class="card"><h2>Could not load admin data</h2><p class="mt-4">' +
            esc((err && err.message) || "Permission denied") +
            "</p></div>"
        );
      }
      return;
    }
    var profile = await DB.getUserProfile(user.uid);
    if (!profile || profile.role !== "admin") {
      rememberAdmin("");
      showGate(
        '<div class="card"><h2>Admin access needed</h2><p class="mt-4">This account is signed in as <strong>' +
          esc(user.email || user.uid) +
          "</strong>, but it is not an admin yet.</p><p class=\"mt-4\">In Firebase Console → Firestore → <code>users/" +
          esc(user.uid) +
          '</code>, set <code>role</code> to <code>admin</code>, then reload this page. Also deploy the updated <code>firestore.rules</code>.</p></div>'
      );
      return;
    }
    try {
      await openAdmin(user);
    } catch (err) {
      showGate(
        '<div class="card"><h2>Could not load admin data</h2><p class="mt-4">' +
          esc((err && err.message) || "Permission denied") +
          "</p><p class=\"mt-4\">Deploy <code>firestore.rules</code> so admin accounts can read users, tickets, bookings, and advisors.</p></div>"
      );
    }
  }

  var hoursDrag = null;

  function moveHoursDrag(clientX) {
    if (!hoursDrag) return;
    var picker = hoursDrag.picker;
    var track = picker.querySelector("[data-hours-track]");
    var point = minutesFromTrack(track, clientX);
    var start = parseClock(picker.querySelector("[data-hours-start]").value);
    var end = parseClock(picker.querySelector("[data-hours-end]").value);
    if (hoursDrag.which === "start") setHours(picker, point, end);
    else setHours(picker, start, point);
  }

  root.addEventListener("keydown", function (e) {
    var handle = e.target.closest("[data-hours-handle]");
    if (handle) {
      var delta = 0;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = 30;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -30;
      if (!delta) return;
      e.preventDefault();
      var picker = handle.closest("[data-hours-picker]");
      var which = handle.getAttribute("data-hours-handle");
      var start = parseClock(picker.querySelector("[data-hours-start]").value);
      var end = parseClock(picker.querySelector("[data-hours-end]").value);
      if (which === "start") setHours(picker, start + delta, end);
      else setHours(picker, start, end + delta);
      return;
    }
    if (e.key !== "Enter" && e.key !== " ") return;
    var userRow = e.target.closest("[data-open-user]");
    if (!userRow || e.target.closest("[data-block]")) return;
    e.preventDefault();
    userRow.click();
  });

  root.addEventListener("click", function (e) {
    var discountPreset = e.target.closest("[data-discount-preset]");
    if (discountPreset) {
      var field = root.querySelector("[data-discount-form] [name=percent]");
      var preview = root.querySelector("[data-discount-preview]");
      var next = discountPreset.getAttribute("data-discount-preset");
      if (field) {
        field.value = next;
        if (preview) preview.textContent = discountPreviewLine(next);
      }
      return;
    }
    var preset = e.target.closest("[data-hours-preset]");
    if (preset) {
      var parts = preset.getAttribute("data-hours-preset").split(",");
      setHours(preset.closest("[data-hours-picker]"), parseClock(parts[0]), parseClock(parts[1]));
      return;
    }
    var step = e.target.closest("[data-hours-step]");
    if (!step) return;
    var picker = step.closest("[data-hours-picker]");
    var which = step.getAttribute("data-hours-step");
    var delta = Number(step.getAttribute("data-delta")) || 0;
    var start = parseClock(picker.querySelector("[data-hours-start]").value);
    var end = parseClock(picker.querySelector("[data-hours-end]").value);
    if (which === "start") setHours(picker, start + delta, end);
    else setHours(picker, start, end + delta);
  });

  root.addEventListener("pointerdown", function (e) {
    var handle = e.target.closest("[data-hours-handle]");
    var track = e.target.closest("[data-hours-track]");
    if (!handle && !track) return;
    var picker = (handle || track).closest("[data-hours-picker]");
    var which = "end";
    if (handle) {
      which = handle.getAttribute("data-hours-handle");
    } else {
      var start = parseClock(picker.querySelector("[data-hours-start]").value);
      var end = parseClock(picker.querySelector("[data-hours-end]").value);
      var point = minutesFromTrack(track, e.clientX);
      which = Math.abs(point - start) <= Math.abs(point - end) ? "start" : "end";
    }
    hoursDrag = { picker: picker, which: which };
    moveHoursDrag(e.clientX);
    e.preventDefault();
  });

  window.addEventListener("pointermove", function (e) {
    if (!hoursDrag) return;
    moveHoursDrag(e.clientX);
  });

  window.addEventListener("pointerup", function () {
    hoursDrag = null;
  });

  root.addEventListener("change", function (e) {
    if (e.target.matches("[data-tx-from]")) {
      state.txFrom = e.target.value || "";
      render();
      return;
    }
    if (e.target.matches("[data-tx-to]")) {
      state.txTo = e.target.value || "";
      render();
    }
  });

  root.addEventListener("click", async function (e) {
    var saveTime = e.target.closest("[data-booking-save]");
    if (saveTime) {
      var timeId = saveTime.getAttribute("data-booking-save");
      var timeRow = saveTime.closest("tr");
      var nextDate = timeRow.querySelector("[data-booking-date]").value;
      var nextTime = timeRow.querySelector("[data-booking-time]").value;
      var currentBooking = state.bookings.find(function (item) {
        return String(item.bookingId || item.id) === String(timeId);
      });
      if (!nextDate || !nextTime) {
        toast("Choose a date and a start time.", "error");
        return;
      }
      setBookingBusy(saveTime, "Updating…");
      try {
        var nextEnd = endClock(nextTime, currentBooking && currentBooking.durationMinutes);
        var previousTime =
          (currentBooking &&
            (dayKey(currentBooking.date) +
              ", " +
              (currentBooking.endTime
                ? (currentBooking.time || "") + "–" + currentBooking.endTime
                : currentBooking.time || ""))) ||
          "";
        await window.MyTalksDB.updateBooking(timeId, {
          date: nextDate,
          time: nextTime,
          endTime: nextEnd,
        });
        notifyBookingMail(
          "time-changed",
          Object.assign({}, currentBooking || {}, {
            bookingId: timeId,
            date: nextDate,
            time: nextTime,
            endTime: nextEnd,
          }),
          { previousTime: previousTime }
        );
        await loadAll();
        render();
        toast("Time updated.");
      } catch (err) {
        clearBookingBusy(saveTime);
        toast((err && err.message) || "Could not update the time.", "error");
      }
      return;
    }
    var confirmBooking = e.target.closest("[data-booking-confirm]");
    if (confirmBooking) {
      setBookingBusy(confirmBooking, "Confirming…");
      try {
        var confirmId = confirmBooking.getAttribute("data-booking-confirm");
        var confirmRow = state.bookings.find(function (item) {
          return String(item.bookingId || item.id) === String(confirmId);
        });
        await window.MyTalksDB.updateBooking(confirmId, {
          status: "Confirmed",
        });
        notifyBookingMail(
          "confirmed",
          Object.assign({}, confirmRow || {}, {
            bookingId: confirmId,
            status: "Confirmed",
          })
        );
        await loadAll();
        render();
        toast("Booking confirmed.");
      } catch (err) {
        clearBookingBusy(confirmBooking);
        toast((err && err.message) || "Could not confirm the booking.", "error");
      }
      return;
    }
    var completeBooking = e.target.closest("[data-booking-complete]");
    if (completeBooking) {
      if (!window.confirm("Mark this booking complete and email the customer?")) return;
      setBookingBusy(completeBooking, "Completing…");
      try {
        await markBookingCompleted(completeBooking.getAttribute("data-booking-complete"));
      } catch (err) {
        clearBookingBusy(completeBooking);
        toast((err && err.message) || "Could not complete the booking.", "error");
      }
      return;
    }
    var cancelBooking = e.target.closest("[data-booking-cancel]");
    if (cancelBooking) {
      if (!window.confirm("Cancel this booking?")) return;
      setBookingBusy(cancelBooking, "Cancelling…");
      try {
        var cancelId = cancelBooking.getAttribute("data-booking-cancel");
        var cancelRow = state.bookings.find(function (item) {
          return String(item.bookingId || item.id) === String(cancelId);
        });
        await window.MyTalksDB.updateBooking(cancelId, {
          status: "Cancelled",
        });
        notifyBookingMail(
          "cancelled",
          Object.assign({}, cancelRow || {}, {
            bookingId: cancelId,
            status: "Cancelled",
          })
        );
        await loadAll();
        render();
        toast("Booking cancelled.");
      } catch (err) {
        clearBookingBusy(cancelBooking);
        toast((err && err.message) || "Could not cancel the booking.", "error");
      }
      return;
    }
    var txStatus = e.target.closest("[data-tx-status]");
    if (txStatus) {
      state.txStatus = txStatus.getAttribute("data-tx-status") || "all";
      historyMode = "push";
      render();
      return;
    }
    if (e.target.closest("[data-tx-clear]")) {
      state.txFrom = "";
      state.txTo = "";
      render();
      return;
    }
    var bookingView = e.target.closest("[data-booking-view]");
    if (bookingView) {
      state.bookingView = bookingView.getAttribute("data-booking-view") || "upcoming";
      state.joinLinkId = "";
      historyMode = "push";
      render();
      return;
    }
    if (e.target.closest("[data-join-link-close]")) {
      state.joinLinkId = "";
      render();
      return;
    }
    var sendLink = e.target.closest("[data-booking-link]");
    if (sendLink) {
      var linkId = sendLink.getAttribute("data-booking-link") || "";
      var linkBooking = bookingById(linkId);
      if (!linkBooking || !linkBooking.email) {
        toast("This booking has no email address.", "error");
        return;
      }
      state.joinLinkId = linkId;
      render();
      var linkInput = root.querySelector("#join-link-url");
      if (linkInput) linkInput.focus();
      return;
    }
    var couponInfo = e.target.closest("[data-coupon-info]");
    if (couponInfo) {
      var infoCode = couponInfo.getAttribute("data-coupon-info") || "";
      state.couponInfo = infoCode;
      state.couponUses = [];
      state.couponUsesLoading = true;
      render();
      if (window.MyTalksDB && window.MyTalksDB.listCouponRedemptions) {
        window.MyTalksDB.listCouponRedemptions(infoCode)
          .then(function (rows) {
            if (state.couponInfo !== infoCode) return;
            state.couponUses = rows || [];
            state.couponUsesLoading = false;
            render();
          })
          .catch(function (err) {
            state.couponUsesLoading = false;
            toast((err && err.message) || "Could not load coupon uses.", "error");
            render();
          });
      } else {
        state.couponUsesLoading = false;
      }
      return;
    }
    if (e.target.closest("[data-coupon-info-close]") || e.target.matches("[data-coupon-info-modal]")) {
      state.couponInfo = "";
      state.couponUses = [];
      state.couponUsesLoading = false;
      render();
      return;
    }
    var couponDelete = e.target.closest("[data-coupon-delete]");
    if (couponDelete) {
      var deleteCode = couponDelete.getAttribute("data-coupon-delete") || "";
      if (!deleteCode || !window.confirm("Delete coupon " + deleteCode + "? This cannot be undone.")) return;
      window.MyTalksDB.deleteCoupon(deleteCode)
        .then(function () {
          if (state.couponEditing === deleteCode) state.couponEditing = "";
          if (state.couponInfo === deleteCode) state.couponInfo = "";
          state.couponUses = [];
          return loadAll();
        })
        .then(function () {
          render();
          toast("Coupon " + deleteCode + " deleted.");
        })
        .catch(function (err) {
          toast((err && err.message) || "Could not delete coupon.", "error");
        });
      return;
    }
    var couponEdit = e.target.closest("[data-coupon-edit]");
    if (couponEdit) {
      state.couponEditing = couponEdit.getAttribute("data-coupon-edit") || "";
      render();
      return;
    }
    if (e.target.closest("[data-coupon-cancel]")) {
      state.couponEditing = "";
      state.couponUses = [];
      render();
      return;
    }
    var userFilterBtn = e.target.closest("[data-user-filter]");
    if (userFilterBtn) {
      var nextFilter = userFilterBtn.getAttribute("data-user-filter") || "all";
      state.userFilter = USER_FILTERS[nextFilter] ? nextFilter : "all";
      historyMode = "push";
      render();
      return;
    }
    var tab = e.target.closest("[data-admin-tab]");
    if (tab) {
      state.tab = tab.getAttribute("data-admin-tab");
      state.editing = null;
      state.couponEditing = "";
      state.couponInfo = "";
      state.couponUses = [];
      state.couponUsesLoading = false;
      state.joinLinkId = "";
      historyMode = "push";
      render();
      return;
    }
    if (e.target.closest("[data-close-user]")) {
      state.selectedUserId = null;
      render();
      return;
    }
    var advisorOpen = e.target.closest("[data-open-advisor]");
    if (advisorOpen && !e.target.closest("button, a, select, label, input")) {
      window.location.href =
        "admin-advisor?id=" + encodeURIComponent(advisorOpen.getAttribute("data-open-advisor"));
      return;
    }
    var blockBtn = e.target.closest("[data-block]");
    if (blockBtn) {
      try {
        await window.MyTalksDB.setUserAccess(blockBtn.getAttribute("data-block"), {
          is_block: blockBtn.getAttribute("data-next") === "true",
        });
        await loadAll();
        render();
        toast("User updated.");
      } catch (err) {
        toast((err && err.message) || "Could not update user.", "error");
      }
      return;
    }
    var userRow = e.target.closest("[data-open-user]");
    if (userRow && !e.target.closest("button, a, select, label, input")) {
      window.location.href =
        "admin-user?id=" + encodeURIComponent(userRow.getAttribute("data-open-user"));
      return;
    }
    if (e.target.closest("[data-new-advisor]")) {
      state.editing = {};
      render();
      return;
    }
    if (e.target.closest("[data-cancel-advisor]")) {
      state.editing = null;
      render();
      return;
    }
    var editBtn = e.target.closest("[data-edit-advisor]");
    if (editBtn) {
      state.editing =
        state.advisors.find(function (a) {
          return String(a.id) === editBtn.getAttribute("data-edit-advisor");
        }) || {};
      render();
      return;
    }
    var moveBtn = e.target.closest("[data-rank-move]");
    if (moveBtn) {
      if (state.rankSaving || moveBtn.disabled) return;
      var moveId = moveBtn.getAttribute("data-rank-id");
      var ordered = sortedAdvisors();
      var from = ordered.findIndex(function (advisor) {
        return String(advisor.id) === String(moveId);
      });
      if (from < 0) return;
      var target = moveBtn.getAttribute("data-rank-move") === "up" ? from - 1 : from + 1;
      if (target < 0 || target >= ordered.length) return;
      var reordered = ordered.slice();
      var moved = reordered.splice(from, 1)[0];
      reordered.splice(target, 0, moved);
      reordered.forEach(function (advisor, index) {
        advisor.rank = index + 1;
      });
      state.advisors = reordered;
      state.rankSaving = String(moveId);
      render();
      try {
        if (!window.MyTalksDB || !window.MyTalksDB.setAdvisorRank) {
          throw new Error("Could not save the new order.");
        }
        await window.MyTalksDB.setAdvisorRank(moveId, target + 1);
        toast("Display order updated.");
      } catch (err) {
        toast((err && err.message) || "Could not change rank.", "error");
      }
      try {
        await loadAll();
      } catch (loadErr) {
        console.warn(loadErr);
      }
      state.rankSaving = "";
      render();
      return;
    }
    var deleteBtn = e.target.closest("[data-delete-advisor]");
    if (deleteBtn) {
      if (!window.confirm("Delete this advisor?")) return;
      try {
        await window.MyTalksDB.deleteAdvisor(deleteBtn.getAttribute("data-delete-advisor"));
        state.editing = null;
        await loadAll();
        render();
        toast("Advisor deleted.");
      } catch (err) {
        toast((err && err.message) || "Could not delete advisor.", "error");
      }
    }
  });

  function bookingFromTransaction(tx, bookingId) {
    var existing = state.bookings.find(function (item) {
      return String(item.bookingId || item.id) === String(bookingId || tx.bookingId || "");
    });
    return {
      bookingId: bookingId || tx.bookingId || (existing && (existing.bookingId || existing.id)) || "",
      advisorId: (existing && existing.advisorId) || tx.advisorId || "",
      advisorName: (existing && existing.advisorName) || tx.advisorName || "",
      date: (existing && existing.date) || tx.date || "",
      time: (existing && existing.time) || tx.time || "",
      endTime: (existing && existing.endTime) || tx.endTime || "",
      durationMinutes: (existing && existing.durationMinutes) || tx.durationMinutes || 0,
      mode: (existing && existing.mode) || tx.mode || "voice",
      email: (existing && existing.email) || tx.email || "",
      phone: (existing && existing.phone) || tx.phone || "",
      name: (existing && existing.name) || tx.name || "",
      total: (existing && existing.total) || tx.amount || 0,
      status: "Pending",
    };
  }

  root.addEventListener("change", async function (e) {
    var txSelect = e.target.closest("[data-tx-set]");
    if (txSelect) {
      var txId = txSelect.getAttribute("data-tx-set");
      var nextStatus = txSelect.value;
      var tx = (state.transactions || []).find(function (item) {
        return String(item.id) === String(txId);
      });
      var previous = String((tx && tx.status) || "pending").toLowerCase();
      if (previous !== "paid" && previous !== "failed") previous = "pending";
      if (!tx || nextStatus === previous) return;
      txSelect.disabled = true;
      try {
        var bookingId = tx.bookingId || "";
        if (nextStatus === "paid" && previous !== "paid" && !bookingId) {
          var created = await window.MyTalksDB.createBooking({
            advisorId: tx.advisorId,
            advisorName: tx.advisorName,
            date: tx.date,
            time: tx.time,
            endTime: tx.endTime,
            durationMinutes: tx.durationMinutes,
            mode: tx.mode || "voice",
            coupon: tx.coupon || "",
            email: tx.email,
            phone: tx.phone,
            userId: tx.userId,
            total: tx.amount,
            paymentStatus: "paid",
            razorpayOrderId: tx.razorpayOrderId || "",
            razorpayPaymentId: tx.razorpayPaymentId || "",
          });
          bookingId = created.bookingId || created.id || "";
        }
        await window.MyTalksDB.updateTransaction(txId, {
          status: nextStatus,
          failureReason: nextStatus === "failed" ? tx.failureReason || "Marked failed in admin" : "",
          bookingId: bookingId,
        });
        if (nextStatus === "paid" && previous !== "paid") {
          var mailed = bookingFromTransaction(tx, bookingId);
          if (!mailed.email) {
            toast("Marked success, but this transaction has no email address.", "error");
          } else {
            notifyBookingMail("pending", mailed);
            toast("Marked success. Booking email sent.");
          }
        } else {
          toast("Transaction marked " + (nextStatus === "paid" ? "success" : nextStatus) + ".");
        }
        await loadAll();
        render();
      } catch (err) {
        txSelect.disabled = false;
        txSelect.value = previous;
        toast((err && err.message) || "Could not update the transaction.", "error");
      }
      return;
    }
    var ticket = e.target.closest("[data-ticket-status]");
    if (ticket) {
      try {
        await window.MyTalksDB.updateTicket(ticket.getAttribute("data-ticket-status"), {
          status: ticket.value,
        });
        toast("Ticket updated.");
      } catch (err) {
        toast((err && err.message) || "Could not update ticket.", "error");
      }
      return;
    }
    var rankSelect = e.target.closest("[data-advisor-rank]");
    if (rankSelect) {
      var rankId = rankSelect.getAttribute("data-advisor-rank");
      var nextRank = Number(rankSelect.value);
      rankSelect.disabled = true;
      try {
        await window.MyTalksDB.setAdvisorRank(rankId, nextRank);
        await loadAll();
        render();
        toast("Display order updated.");
      } catch (err) {
        rankSelect.disabled = false;
        toast((err && err.message) || "Could not change rank.", "error");
      }
      return;
    }
    var booking = e.target.closest("[data-booking-advisor]");
    if (booking) {
      var advisor = state.advisors.find(function (a) {
        return String(a.id) === booking.value;
      });
      var advisorBookingId = booking.getAttribute("data-booking-advisor");
      var advisorRow = state.bookings.find(function (item) {
        return String(item.bookingId || item.id) === String(advisorBookingId);
      });
      var previousAdvisor = (advisorRow && advisorRow.advisorName) || "";
      try {
        await window.MyTalksDB.updateBooking(advisorBookingId, {
          advisorId: booking.value,
          advisorName: advisor ? advisor.name : "",
        });
        notifyBookingMail(
          "advisor-changed",
          Object.assign({}, advisorRow || {}, {
            bookingId: advisorBookingId,
            advisorId: booking.value,
            advisorName: advisor ? advisor.name : "",
          }),
          { previousAdvisor: previousAdvisor }
        );
        await loadAll();
        render();
        toast("Advisor changed.");
      } catch (err) {
        toast((err && err.message) || "Could not change advisor.", "error");
      }
    }
  });

  root.addEventListener("input", function (e) {
    if (e.target && e.target.closest("[data-discount-form]") && e.target.name === "percent") {
      var discountPreview = root.querySelector("[data-discount-preview]");
      if (discountPreview) discountPreview.textContent = discountPreviewLine(e.target.value);
      return;
    }
    if (!e.target || e.target.name !== "price30") return;
    var preview = e.target.closest("form");
    preview = preview && preview.querySelector("[data-rate-preview]");
    if (preview) preview.innerHTML = ratePreviewHtml(e.target.value);
  });

  root.addEventListener("submit", async function (e) {
    var linkForm = e.target.closest("[data-join-link-form]");
    if (linkForm) {
      e.preventDefault();
      var linkBooking = bookingById(state.joinLinkId);
      var joinUrl = String((linkForm.querySelector("[name=joinUrl]") || {}).value || "").trim();
      var submitBtn = linkForm.querySelector("[type=submit]");
      if (!linkBooking || !linkBooking.email) {
        toast("This booking has no email address.", "error");
        return;
      }
      if (!/^https?:\/\//i.test(joinUrl)) {
        toast("Enter a full link starting with https://.", "error");
        return;
      }
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending…";
      }
      try {
        var mailed = window.MyTalksMail
          ? await window.MyTalksMail.notify(
              "join-link",
              Object.assign({}, linkBooking, { bookingId: state.joinLinkId }),
              { joinUrl: joinUrl }
            )
          : { ok: false, error: "Email is not available." };
        if (!mailed || !mailed.ok) {
          throw new Error((mailed && mailed.error) || "Could not send the email.");
        }
        try {
          await window.MyTalksDB.updateBooking(state.joinLinkId, { joinUrl: joinUrl });
        } catch (saveErr) {
          /* The email already went out. */
        }
        state.joinLinkId = "";
        await loadAll();
        render();
        toast("Joining link sent to " + linkBooking.email + ".");
      } catch (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Send email";
        }
        toast((err && err.message) || "Could not send the email.", "error");
      }
      return;
    }
    var discountForm = e.target.closest("[data-discount-form]");
    if (discountForm) {
      e.preventDefault();
      var percentField = discountForm.querySelector("[name=percent]");
      var percent = percentField ? percentField.value : 0;
      try {
        if (!window.MyTalksDB || !window.MyTalksDB.saveListenerDiscount) {
          throw new Error("Could not save discount.");
        }
        var saved = await window.MyTalksDB.saveListenerDiscount(percent);
        state.listenerDiscountPercent = saved;
        if (window.MyTalksData && window.MyTalksData.setSiteDiscountPercent) {
          window.MyTalksData.setSiteDiscountPercent(saved);
        }
        saveAdminCache();
        render();
        toast(saved ? saved + "% off listener prices." : "Listener discount cleared.");
      } catch (err) {
        toast((err && err.message) || "Could not save discount.", "error");
      }
      return;
    }
    var couponForm = e.target.closest("[data-coupon-form]");
    if (couponForm) {
      e.preventDefault();
      var couponData = {
        code: couponForm.querySelector("[name=code]").value,
        amount: couponForm.querySelector("[name=amount]").value,
        expiresAt: couponForm.querySelector("[name=expiresAt]").value,
        maxUses: couponForm.querySelector("[name=maxUses]").value,
        active: couponForm.querySelector("[name=active]").checked,
      };
      try {
        var saved = await window.MyTalksDB.saveCoupon(couponData);
        state.couponEditing = "";
        state.couponUses = [];
        await loadAll();
        render();
        toast("Coupon " + (saved && saved.code ? saved.code : "") + " saved.");
      } catch (err) {
        toast((err && err.message) || "Could not save coupon.", "error");
      }
      return;
    }
    var form = e.target.closest("[data-advisor-form]");
    if (!form) return;
    e.preventDefault();
    var data = {};
    new FormData(form).forEach(function (value, key) {
      if (key === "availability") {
        data.availability = data.availability || [];
        data.availability.push(value);
        return;
      }
      data[key] = value;
    });
    data.active = !!form.querySelector("[name=active]").checked;
    data.availability = data.availability || [];
    var open = String(data.hoursStart || "");
    var close = String(data.hoursEnd || "");
    if (!data.price30 || Number(data.price30) <= 0) {
      toast("Enter a 30 minute price.", "error");
      return;
    }
    if (!open || !close || open >= close) {
      toast("Available hours need a start time before the end time.", "error");
      return;
    }
    try {
      await window.MyTalksDB.saveAdvisor(data);
      state.editing = null;
      await loadAll();
      render();
      toast("Advisor saved.");
    } catch (err) {
      toast((err && err.message) || "Could not save advisor.", "error");
    }
  });

  window.addEventListener("popstate", function () {
    if (!adminReady || root.getAttribute("data-admin-view")) return;
    readAdminLocation();
    render();
  });

  document.addEventListener("mytalks:ip-saved", function (event) {
    var savedUid = event.detail && event.detail.uid;
    if (!savedUid || root.getAttribute("data-admin-view") !== "user") return;
    if (String(savedUid) !== String(recordId())) return;
    refreshOpenUser();
  });

  root.addEventListener("click", function (e) {
    var back = e.target.closest("[data-admin-back]");
    if (!back) return;
    var ref = document.referrer || "";
    if (ref.indexOf("/admin") === -1) return;
    e.preventDefault();
    history.back();
  });

  if (restoreAdminCache() && storedAdminUid()) {
    var cachedView = root.getAttribute("data-admin-view") || "";
    if (cachedView === "user") renderUserPage();
    else if (cachedView === "advisor") renderAdvisorPage();
    else {
      readAdminLocation();
      render();
    }
    adminReady = true;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
