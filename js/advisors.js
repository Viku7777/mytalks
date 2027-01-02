(function () {
  const esc = function (s) {
    return window.MyTalksData.escapeHtml(s);
  };

  function durationPrices(a) {
    var stored = (a && a.durationPrices) || {};
    var base = Number(a && (a.price30 || stored["30"] || stored[30] || a.price)) || 0;
    var tiers = [
      { minutes: 30, discount: 0 },
      { minutes: 45, discount: 0.05 },
      { minutes: 60, discount: 0.1 },
      { minutes: 90, discount: 0.15 },
      { minutes: 120, discount: 0.2 },
    ];
    return tiers.map(function (tier) {
      var saved = stored[String(tier.minutes)] != null ? stored[String(tier.minutes)] : stored[tier.minutes];
      var original =
        saved != null
          ? Number(saved)
          : Math.round(base * (tier.minutes / 30) * (1 - tier.discount));
      var info =
        window.MyTalksData && window.MyTalksData.pricedAmount
          ? window.MyTalksData.pricedAmount(original)
          : { original: original, price: original, percent: 0 };
      return {
        minutes: tier.minutes,
        original: info.original,
        price: info.price,
        discountPercent: info.percent,
      };
    });
  }

  function shownRank(a, index) {
    var rank = Number(a && a.rank);
    return rank > 0 ? rank : index + 1;
  }

  function advisorCard(a, base, index) {
    var rank = shownRank(a, index || 0);
    const tags = (a.specialties || [])
      .slice(0, 3)
      .map(function (t) {
        return '<span class="tag">' + esc(t) + "</span>";
      })
      .join("");
    return (
      '<article class="card advisor-card">' +
      '<div class="advisor-card__media">' +
      '<span class="advisor-card__rank">#' +
      rank +
      "</span>" +
      '<img class="advisor-card__photo" src="' +
      esc(a.photo) +
      '" alt="Portrait of ' +
      esc(a.name) +
      '" width="72" height="72" loading="' +
      (index < 2 ? "eager" : "lazy") +
      '" decoding="async" />' +
      "<div>" +
      "<h3>" +
      esc(a.name) +
      "</h3>" +
      '<p class="advisor-card__meta">' +
      esc((a.languages || []).join(", ")) +
      " · " +
      esc(a.experience) +
      " yrs</p>" +
      '<div class="rating"><span class="advisor-card__star" aria-hidden="true">★</span> ' +
      esc(a.rating) +
      " <span>(" +
      esc(a.reviewsCount) +
      ")</span></div>" +
      "</div></div>" +
      '<div class="advisor-card__tags">' +
      tags +
      "</div>" +
      '<div class="advisor-card__foot">' +
      '<div class="advisor-card__price">' +
      '<div class="price">' +
      (window.MyTalksData && window.MyTalksData.priceMarkup
        ? window.MyTalksData.priceMarkup((durationPrices(a)[0] || {}).original || a.price)
        : "₹" + esc((durationPrices(a)[0] || {}).price || a.price)) +
      "</div>" +
      '<span class="advisor-card__unit">30 min</span>' +
      "</div>" +
      '<div class="btn-group">' +
      '<a class="btn btn--ghost btn--sm" href="' +
      base +
      "/pages/advisor-profile?id=" +
      esc(a.id) +
      '">Profile</a>' +
      '<a class="btn btn--primary btn--sm" href="' +
      base +
      "/pages/book-session?advisor=" +
      esc(a.id) +
      '">Book</a>' +
      "</div></div></article>"
    );
  }

  async function initList() {
    const grid = document.querySelector("[data-advisors-grid]");
    if (!grid) return;
    const base = window.MyTalksBase || ".";
    let advisors = await window.MyTalksData.getAdvisors();

    const search = document.querySelector("[data-filter-search]");
    const gender = document.querySelector("[data-filter-gender]");
    const language = document.querySelector("[data-filter-language]");
    const specialty = document.querySelector("[data-filter-specialty]");
    const rating = document.querySelector("[data-filter-rating]");
    const statusEl = document.querySelector("[data-advisors-status]");
    const openBtn = document.querySelector("[data-filter-open]");
    const countEl = document.querySelector("[data-filter-count]");
    const params = new URLSearchParams(window.location.search);
    const wantedSpecialty = (params.get("specialty") || "").trim();

    if (wantedSpecialty && specialty) {
      var options = [];
      for (var i = 0; i < specialty.options.length; i += 1) {
        options.push(specialty.options[i].value);
      }
      if (options.indexOf(wantedSpecialty) !== -1) {
        specialty.value = wantedSpecialty;
      } else if (search && !search.value) {
        search.value = wantedSpecialty;
      }
    }


    function render() {
      let list = window.MyTalksData.sortAdvisors
        ? window.MyTalksData.sortAdvisors(advisors)
        : advisors.slice();
      const q = (search && search.value.trim().toLowerCase()) || "";
      if (q) {
        list = list.filter(function (a) {
          return (
            a.name.toLowerCase().includes(q) ||
            (a.specialties || []).join(" ").toLowerCase().includes(q) ||
            (a.languages || []).join(" ").toLowerCase().includes(q)
          );
        });
      }
      if (gender && gender.value) {
        list = list.filter(function (a) {
          return a.gender === gender.value;
        });
      }
      if (language && language.value) {
        list = list.filter(function (a) {
          return (a.languages || []).includes(language.value);
        });
      }
      if (specialty && specialty.value) {
        list = list.filter(function (a) {
          return (a.specialties || []).includes(specialty.value);
        });
      }
      if (rating && rating.value) {
        const min = parseFloat(rating.value);
        list = list.filter(function (a) {
          return a.rating >= min;
        });
      }
      grid.removeAttribute("aria-busy");
      if (statusEl) {
        statusEl.removeAttribute("aria-busy");
        statusEl.textContent =
          list.length +
          (list.length === 1 ? " listener on" : " listeners on");
      }
      grid.innerHTML = list.length
        ? list.map(function (a, index) {
            return advisorCard(a, base, index);
          }).join("")
        : '<p class="empty-state">Nobody matches that mix. Loosen a filter.</p>';
      syncFilterCount();
    }

    function activeFilterCount() {
      var n = 0;
      if (gender && gender.value) n += 1;
      if (language && language.value) n += 1;
      if (specialty && specialty.value) n += 1;
      if (rating && rating.value) n += 1;
      return n;
    }

    function syncFilterCount() {
      var n = activeFilterCount();
      if (countEl) {
        countEl.hidden = n < 1;
        countEl.textContent = String(n);
      }
      if (openBtn) {
        if (n) openBtn.setAttribute("data-active", "true");
        else openBtn.removeAttribute("data-active");
      }
    }

    function openFilterSheet() {
      var liveSheet = document.querySelector("[data-filter-sheet]");
      var liveBtn = document.querySelector("[data-filter-open]");
      if (!liveSheet) return;
      liveSheet.hidden = false;
      document.body.classList.add("filter-sheet-open");
      if (liveBtn) liveBtn.setAttribute("aria-expanded", "true");
      var panel = liveSheet.querySelector(".filter-sheet__panel");
      if (panel) {
        panel.setAttribute("tabindex", "-1");
        panel.focus();
      }
    }

    function closeFilterSheet() {
      var liveSheet = document.querySelector("[data-filter-sheet]");
      var liveBtn = document.querySelector("[data-filter-open]");
      if (!liveSheet) return;
      liveSheet.hidden = true;
      document.body.classList.remove("filter-sheet-open");
      if (liveBtn) {
        liveBtn.setAttribute("aria-expanded", "false");
        liveBtn.focus();
      }
    }

    document.addEventListener("click", function (event) {
      if (event.target.closest("[data-filter-open]")) {
        event.preventDefault();
        openFilterSheet();
        return;
      }
      if (event.target.closest("[data-filter-apply]") || event.target.closest("[data-filter-close]")) {
        closeFilterSheet();
        return;
      }
      if (event.target.closest("[data-filter-clear]")) {
        [gender, language, specialty, rating].forEach(function (el) {
          if (el) el.value = "";
        });
        render();
      }
    });
    document.addEventListener("keydown", function (event) {
      var liveSheet = document.querySelector("[data-filter-sheet]");
      if (event.key === "Escape" && liveSheet && !liveSheet.hidden) closeFilterSheet();
    });

    [search, gender, language, specialty, rating].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    });
    render();
    window.MyTalksData.getPricing().catch(function () {
      /* discount stays at last known value */
    });
    document.addEventListener("mytalks:advisors-updated", function (event) {
      if (!event.detail || !event.detail.length) return;
      advisors = event.detail;
      render();
    });
    document.addEventListener("mytalks:pricing-updated", render);
    if (window.MyTalksAnalytics) {
      window.MyTalksAnalytics.track("view_item_list", {
        item_list_id: "advisors",
        item_list_name: "Advisors",
      });
    }
    var searchTimer = null;
    function trackSearch() {
      var term = (search && search.value.trim()) || "";
      var filters = [];
      if (gender && gender.value) filters.push(gender.value);
      if (language && language.value) filters.push(language.value);
      if (specialty && specialty.value) filters.push(specialty.value);
      if (rating && rating.value) filters.push("rating " + rating.value);
      if (!term && !filters.length) return;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        if (!window.MyTalksAnalytics) return;
        window.MyTalksAnalytics.track("search", {
          search_term: (term || filters.join(", ")).slice(0, 80),
          content_type: "advisor",
        });
        if (window.MyTalksPixel) {
          window.MyTalksPixel.track("Search", {
            search_string: (term || filters.join(", ")).slice(0, 100),
            content_category: "advisor",
          });
        }
      }, 700);
    }
    [search, gender, language, specialty, rating].forEach(function (el) {
      if (!el) return;
      el.addEventListener("input", trackSearch);
      el.addEventListener("change", trackSearch);
    });
  }

  function setHeadMeta(attr, name, content) {
    if (!content) return;
    var el = document.querySelector("meta[" + attr + '="' + name + '"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }

  function applyAdvisorSeo(person) {
    var id = person.id || "";
    var url = "https://mytalk.in/pages/advisor-profile?id=" + encodeURIComponent(id);
    var focus = (person.specialties || []).slice(0, 2).join(" and ");
    var title = person.name + " — Private listener on MyTalk";
    var description =
      "Book a private session with " +
      person.name +
      (focus ? " for " + focus.toLowerCase() : "") +
      ". Confidential conversation by chat, voice, or video.";
    if (description.length > 158) description = description.slice(0, 155).trim() + "…";
    document.title = title;
    var canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.setAttribute("href", url);
    setHeadMeta("name", "description", description);
    setHeadMeta("property", "og:type", "profile");
    setHeadMeta("property", "og:title", title);
    setHeadMeta("property", "og:description", description);
    setHeadMeta("property", "og:url", url);
    var photo = String(person.photo || "");
    if (photo.charAt(0) === "/") photo = "https://mytalk.in" + photo.split("?")[0];
    if (photo) {
      setHeadMeta("property", "og:image", photo);
      setHeadMeta("name", "twitter:image", photo);
    }
    setHeadMeta("name", "twitter:title", title);
    setHeadMeta("name", "twitter:description", description);
    var script = document.getElementById("advisor-jsonld");
    if (!script) {
      script = document.createElement("script");
      script.type = "application/ld+json";
      script.id = "advisor-jsonld";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url: url,
      name: title,
      description: description,
      mainEntity: {
        "@type": "Person",
        name: person.name,
        description: person.bio || description,
        image: photo || undefined,
        worksFor: { "@type": "Organization", name: "MyTalk", url: "https://mytalk.in/" },
      },
    });
  }

  async function initProfile() {
    const root = document.querySelector("[data-advisor-profile]");
    if (!root) return;
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || "1";
    const a = await window.MyTalksData.getAdvisorById(id);
    const base = window.MyTalksBase || ".";
    if (!a) {
      root.innerHTML = '<p class="empty-state">Advisor not found.</p>';
      var robots = document.querySelector('meta[name="robots"]');
      if (!robots) {
        robots = document.createElement("meta");
        robots.setAttribute("name", "robots");
        document.head.appendChild(robots);
      }
      robots.setAttribute("content", "noindex, nofollow");
      return;
    }
    applyAdvisorSeo(a);
    if (window.MyTalksAnalytics) {
      window.MyTalksAnalytics.track("view_item", {
        item_id: String(a.id || id),
        item_name: a.name || "",
        item_category: "advisor",
      });
      if (window.MyTalksPixel) {
        window.MyTalksPixel.track("ViewContent", {
          content_ids: [String(a.id || id)],
          content_name: a.name || "Advisor",
          content_type: "product",
          content_category: "advisor",
          value: Number(a.price) || 0,
          currency: "INR",
        });
      }
    }
    var person = a;
    function paintProfile(next) {
      person = next;
      root.innerHTML = profileHtml(person, base);
    }

    paintProfile(a);
    window.MyTalksData.getPricing().catch(function () {
      /* discount stays at last known value */
    });
    document.addEventListener("mytalks:advisors-updated", function (event) {
      var next = (event.detail || []).find(function (item) {
        return String(item.id) === String(id);
      });
      if (next) {
        applyAdvisorSeo(next);
        paintProfile(next);
      }
    });
    document.addEventListener("mytalks:pricing-updated", function () {
      if (person) paintProfile(person);
    });
  }

  function dayCode(value) {
    var text = String(value || "").trim().toLowerCase();
    if (text.indexOf("thur") === 0) return "Thu";
    var key = text.slice(0, 3);
    var map = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };
    return map[key] || "";
  }

  function slotMinutes(slot) {
    var parts = String(slot || "").split(":");
    var hours = Number(parts[0]);
    var mins = Number(parts[1] || 0);
    if (!isFinite(hours) || !isFinite(mins)) return NaN;
    return hours * 60 + mins;
  }

  function prettyClock(value) {
    var mins = slotMinutes(value);
    if (!isFinite(mins)) return "";
    if (mins >= 24 * 60) return "midnight";
    var h = Math.floor(mins / 60) % 24;
    var m = mins % 60;
    var suffix = h >= 12 ? "PM" : "AM";
    var hour12 = h % 12 || 12;
    return hour12 + (m ? ":" + String(m).padStart(2, "0") : "") + " " + suffix;
  }

  function availabilityHtml(person) {
    var order = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var todayCode = order[new Date().getDay()];
    var selected = {};
    (person.availability || []).forEach(function (day) {
      var code = dayCode(day);
      if (code) selected[code] = true;
    });
    var listed = Object.keys(selected).length > 0;
    var cells = order
      .map(function (code) {
        var open = !listed || !!selected[code];
        var isToday = code === todayCode;
        return (
          '<span class="week-day' +
          (open ? " is-open" : "") +
          (isToday ? " is-today" : "") +
          '"><small>' +
          code +
          "</small><strong>" +
          (isToday ? "Today" : open ? "Open" : "Off") +
          "</strong></span>"
        );
      })
      .join("");
    var openMin = slotMinutes(person.hoursStart);
    var closeMin = slotMinutes(person.hoursEnd);
    var hours = "";
    if (person.hoursStart && person.hoursEnd && isFinite(openMin) && isFinite(closeMin)) {
      hours =
        openMin <= 0 && closeMin >= 24 * 60
          ? "Open all day"
          : "Open " + prettyClock(person.hoursStart) + " – " + prettyClock(person.hoursEnd);
    }
    var nowMins = new Date().getHours() * 60 + new Date().getMinutes();
    var withinHours =
      (!isFinite(openMin) || nowMins >= openMin) && (!isFinite(closeMin) || nowMins < closeMin);
    var todayOpen = !listed || !!selected[todayCode];
    var status =
      (todayOpen && withinHours
        ? "Available today"
        : todayOpen
          ? "Finished for today"
          : "Not scheduled today") + (hours ? " · " + hours : "");
    return (
      '<h2 class="mt-8">When they’re on</h2><div class="calendar-placeholder mt-4">' +
      '<p class="week-status">' +
      esc(status) +
      "</p>" +
      '<div class="week-days" aria-label="Weekly availability">' +
      cells +
      "</div></div>"
    );
  }

  function profileHtml(a, base) {
    var skills = (a.skills || [])
      .map(function (s) {
        return '<span class="tag">' + esc(s) + "</span>";
      })
      .join("");
    var specs = (a.specialties || [])
      .map(function (s) {
        return '<span class="tag">' + esc(s) + "</span>";
      })
      .join("");
    return (
      '<p class="profile-back"><a href="' +
      base +
      '/pages/find-advisor">← all listeners</a></p>' +
      '<div class="profile-layout">' +
      '<div class="profile-header">' +
      '<div class="profile-header__photo">' +
      '<span class="advisor-card__rank">#' +
      shownRank(a, 0) +
      "</span>" +
      '<img src="' +
      esc(a.photo) +
      '" alt="Portrait of ' +
      esc(a.name) +
      '" width="128" height="128" />' +
      "</div>" +
      "<div>" +
      '<p class="home-kicker">your listener</p>' +
      "<h1>" +
      esc(a.name) +
      "</h1>" +
      '<p class="profile-header__meta">' +
      esc((a.languages || []).join(", ")) +
      " · " +
      esc(a.experience) +
      " yrs</p>" +
      '<div class="rating"><span class="advisor-card__star" aria-hidden="true">★</span> ' +
      esc(a.rating) +
      " <span>(" +
      esc(a.reviewsCount) +
      ")</span></div>" +
      '<div class="advisor-card__tags">' +
      specs +
      "</div>" +
      "</div></div>" +
      '<aside class="card profile-sidebar">' +
      '<p class="profile-price__label">from</p>' +
      '<p class="profile-price"><span class="profile-price__amount">' +
      (function () {
        var thirty = durationPrices(a)[0] || {};
        var original = thirty.original || thirty.price || a.price30 || a.price;
        var info =
          window.MyTalksData && window.MyTalksData.pricedAmount
            ? window.MyTalksData.pricedAmount(original)
            : { original: original, price: original, percent: 0 };
        if (!info.percent) return "₹" + esc(info.original);
        return (
          "₹" +
          esc(info.price) +
          '</span><span class="profile-price__sale"><s class="price-was">₹' +
          esc(info.original) +
          '</s> <span class="price-off">' +
          esc(info.percent) +
          "% off</span>"
        );
      })() +
      '</span><span class="profile-price__unit">30 min · no lectures</span></p>' +
      '<a class="btn btn--primary btn--block profile-price__book" href="' +
      base +
      "/pages/book-session?advisor=" +
      esc(a.id) +
      '">Book this listener</a>' +
      '<ul class="profile-price__notes">' +
      "<li>Verified listener</li>" +
      "<li>Private 1:1</li>" +
      "</ul></aside>" +
      '<div class="profile-body"><h2>The vibe</h2><p class="mt-4">' +
      esc(a.bio) +
      "</p>" +
      '<h2 class="mt-8">Background</h2><p class="mt-4">' +
      esc(a.education) +
      "</p>" +
      '<h2 class="mt-8">Skills</h2><div class="advisor-card__tags mt-4">' +
      skills +
      "</div>" +
      availabilityHtml(a) +
      "</div></div>"
    );
  }

  async function initHomePreview() {
    const grid = document.querySelector("[data-home-advisors]");
    if (!grid) return;
    const base = window.MyTalksBase || ".";
    let advisors = await window.MyTalksData.getAdvisors();
    function renderHome() {
      var ranked = window.MyTalksData.sortAdvisors
        ? window.MyTalksData.sortAdvisors(advisors)
        : advisors;
      grid.innerHTML = ranked
        .slice(0, 3)
        .map(function (a, index) {
          return advisorCard(a, base, index);
        })
        .join("");
    }
    renderHome();
    grid.removeAttribute("aria-busy");
    window.MyTalksData.getPricing().catch(function () {
      /* discount stays at last known value */
    });
    document.addEventListener("mytalks:advisors-updated", function (event) {
      if (!event.detail || !event.detail.length) return;
      advisors = event.detail;
      renderHome();
    });
    document.addEventListener("mytalks:pricing-updated", renderHome);
  }

  async function initTestimonials() {
    const grid = document.querySelector("[data-testimonials]");
    if (!grid) return;
    const list = await window.MyTalksData.getTestimonials();
    const limit = parseInt(grid.getAttribute("data-limit") || "0", 10);
    const items = limit ? list.slice(0, limit) : list;
    grid.innerHTML = items
      .map(function (t) {
        var rating =
          t.rating != null
            ? '<div class="rating" aria-label="Rated ' +
              esc(t.rating) +
              ' out of 5"><i class="fa-solid fa-star" aria-hidden="true"></i> ' +
              esc(t.rating) +
              "</div>"
            : "";
        return (
          '<article class="card testimonial">' +
          '<p class="testimonial__quote">“' +
          esc(t.quote) +
          '”</p>' +
          '<div class="testimonial__author">' +
          '<img src="' +
          esc(t.photo) +
          '" alt="' +
          esc(t.name) +
          '" width="48" height="48" loading="lazy" />' +
          "<div><strong>" +
          esc(t.name) +
          "</strong><span>" +
          esc(t.role) +
          "</span>" +
          rating +
          "</div></div></article>"
        );
      })
      .join("");
  }

  var TOPIC_HOOKS = {
    "Relationship Guidance": {
      kicker: "relationship",
      icon: "❤️",
      punch: "Pyaar mein problem hai ya problem hi pyaar hai?",
      line: "Teri galti, uski galti ya dono ka combined project? Bina side liye sunenge. Haan, sach thoda kadwa ho sakta hai.",
    },
    "Breakup Support": {
      kicker: "breakup",
      icon: "💔",
      punch: "Move on bolna easy hai, bhai. Karke dikhao pehle.",
      line: "Instagram pe unfollow kar diya, dil se kaise karein? Jo yaad aa raha hai, bol de. Yahan move on ka lecture nahi milega.",
    },
    "Family Problems": {
      kicker: "family",
      icon: "🏠",
      punch: "Ghar wale samajhte nahi, aur tu samjha-samjha ke thak gaya?",
      line: "Mummy ki side nahi, papa ki side nahi. Yahan koi family court nahi lagega. Jo dil mein daba rakha hai, bol de.",
    },
    "Marriage Discussions": {
      kicker: "marriage",
      icon: "💍",
      punch: "Shaadi hui hai ya lifetime adjustment package mila hai?",
      line: "Har baat pe adjust karna zaroori nahi. Partner ho, in-laws ho ya expectations ka circus — bina filter bol.",
    },
    "Career Stress": {
      kicker: "career",
      icon: "💻",
      punch: "Salary aa rahi hai, par sukoon notice period pe hai?",
      line: "Monday blues se lekar Sunday ke Slack tak, sab bol. Yahan hustle culture ka pravachan nahi milega.",
    },
    Loneliness: {
      kicker: "loneliness",
      icon: "🫠",
      punch: "Online sab hain, par baat karne wala koi nahi?",
      line: "Story pe views hazaar, par haal poochhne wala ek bhi nahi? Koi judge nahi karega. Aaj jo mann mein hai, sab bol de.",
    },
    "Dating Advice": {
      kicker: "dating",
      icon: "💌",
      punch: "Committed nahi, single bhi nahi. Bhai, chal kya raha hai?",
      line: "Situationship, mixed signals ya talking stage ka never-ending season? Label ki tension chhod. Pehle poori story suna.",
    },
    "General Conversation": {
      kicker: "just talk",
      icon: "🗣️",
      punch: "Kuch hua nahi, bas dimaag mein 47 tabs khule hain?",
      line: "Na topic chahiye, na reason. Bakwaas karni hai, rant karna hai ya bas mann halka? Bol, hum sun rahe hain.",
    },
  };

  function initTopicHook() {
    var root = document.querySelector("[data-topic-hook]");
    if (!root) return;
    var params = new URLSearchParams(window.location.search);
    if (params.get("from") !== "checkin") return;
    var specialty = (params.get("specialty") || "").trim();
    var hook = TOPIC_HOOKS[specialty];
    if (!hook) return;

    var icon = root.querySelector("[data-hook-icon]");
    var kicker = root.querySelector("[data-hook-kicker]");
    var punch = root.querySelector("[data-hook-punch]");
    var line = root.querySelector("[data-hook-line]");
    if (icon) {
      icon.textContent = hook.icon || "";
      icon.hidden = !hook.icon;
    }
    if (kicker) kicker.textContent = hook.kicker;
    if (punch) punch.textContent = hook.punch;
    if (line) line.textContent = hook.line;

    function trackHook(eventName) {
      if (!window.MyTalksVisit) return;
      window.MyTalksVisit.track(eventName, {
        screen: "find-advisor",
        target: specialty,
        label: hook.kicker || specialty,
      });
    }

    function closeHook() {
      root.hidden = true;
      root.classList.remove("is-open");
      document.body.classList.remove("topic-hook-open");
      params.delete("from");
      var next = params.toString();
      var path = window.location.pathname + (next ? "?" + next : "");
      if (window.history && window.history.replaceState) {
        window.history.replaceState({}, "", path);
      }
    }

    root.addEventListener("click", function (event) {
      if (!event.target.closest("[data-hook-close]")) return;
      if (event.target.closest(".topic-hook__go")) trackHook("topic_hook_ok");
      closeHook();
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && root.classList.contains("is-open")) closeHook();
    });

    root.removeAttribute("hidden");
    root.hidden = false;
    root.classList.add("is-open");
    document.body.classList.add("topic-hook-open");
    trackHook("topic_picked");
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!window.MyTalksData) return;
    initList();
    initProfile();
    initHomePreview();
    initTestimonials();
    initTopicHook();
  });
})();
