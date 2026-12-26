(function () {
  var motionEnabled =
    !window.matchMedia ||
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function initReveal() {
    if (!motionEnabled) {
      document.querySelectorAll(".reveal").forEach(function (el) {
        el.classList.add("is-visible");
      });
      return;
    }

    autoMarkReveals();

    var els = document.querySelectorAll(".reveal");
    if (!els.length) return;

    if (!("IntersectionObserver" in window)) {
      els.forEach(function (el) {
        el.classList.add("is-visible");
      });
      return;
    }

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.14, rootMargin: "0px 0px -8% 0px" }
    );

    requestAnimationFrame(function () {
      els.forEach(function (el) {
        io.observe(el);
      });
    });
  }

  function autoMarkReveals() {
    var groups = [
      { selector: ".section__header", variant: "" },
      { selector: ".trust-bar__list li", variant: "" },
      { selector: ".home-modes__list li", variant: "" },
      { selector: ".home-stage__copy", variant: "" },
      { selector: ".home-stage__panel", variant: "reveal--scale" },
      { selector: ".topic-bento li", variant: "" },
      { selector: ".steps__item", variant: "" },
      { selector: ".home-split__intro", variant: "" },
      { selector: ".topic-list li", variant: "" },
      { selector: ".reason-grid article", variant: "" },
      { selector: ".home-faq__intro", variant: "" },
      { selector: ".step-card", variant: "" },
      { selector: ".service-tile", variant: "" },
      { selector: ".why-card", variant: "" },
      { selector: "[data-home-advisors] .advisor-card", variant: "" },
      { selector: "[data-testimonials] .testimonial", variant: "" },
      { selector: "[data-advisors-grid] .advisor-card", variant: "" },
      { selector: "[data-pricing-grid] .pricing-card", variant: "" },
      { selector: ".cta-band__inner", variant: "reveal--scale" },
      { selector: ".faq-preview .accordion-item", variant: "" },
      { selector: ".page-hero .container", variant: "" },
    ];

    groups.forEach(function (group) {
      document.querySelectorAll(group.selector).forEach(function (el, i) {
        if (el.classList.contains("reveal")) return;
        el.classList.add("reveal");
        if (group.variant) el.classList.add(group.variant);
        el.style.setProperty("--reveal-delay", Math.min(i * 0.07, 0.42) + "s");
      });
    });
  }

  function observeDynamic(root) {
    if (!root || !motionEnabled) return;
    var cards = root.querySelectorAll(
      ".advisor-card, .testimonial, .pricing-card, .service-tile, .accordion-item"
    );
    if (!cards.length) return;

    if (!("IntersectionObserver" in window)) {
      cards.forEach(function (el) {
        el.classList.add("reveal", "is-visible");
      });
      return;
    }

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );

    cards.forEach(function (el, i) {
      el.classList.add("reveal");
      el.style.setProperty("--reveal-delay", Math.min(i * 0.07, 0.42) + "s");
    });
    requestAnimationFrame(function () {
      cards.forEach(function (el) {
        io.observe(el);
      });
    });
  }

  function initHeroParallax() {
    if (!motionEnabled) return;
    var media = document.querySelector(".home-hero__media img");
    var hero = document.querySelector(".home-hero");
    if (!media || !hero) return;
    var narrow = window.matchMedia && window.matchMedia("(max-width: 899px)").matches;
    if (narrow) return;

    var ticking = false;
    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
          var rect = hero.getBoundingClientRect();
          if (rect.bottom > 0 && rect.top < window.innerHeight) {
            var progress = Math.min(Math.max(-rect.top / rect.height, 0), 1);
            media.style.transform = "scale(" + (1 + progress * 0.06) + ") translateY(" + progress * 24 + "px)";
          }
          ticking = false;
        });
      },
      { passive: true }
    );
  }

  function initAccordion() {
    document.querySelectorAll(".accordion-trigger").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var item = btn.closest(".accordion-item");
        var open = item.classList.contains("is-open");
        var group = item.parentElement;
        if (group) {
          group.querySelectorAll(".accordion-item.is-open").forEach(function (other) {
            if (other !== item) {
              other.classList.remove("is-open");
              var t = other.querySelector(".accordion-trigger");
              if (t) t.setAttribute("aria-expanded", "false");
            }
          });
        }
        item.classList.toggle("is-open", !open);
        btn.setAttribute("aria-expanded", !open ? "true" : "false");
      });
    });
  }

  function showToast(message, type) {
    var host = document.querySelector(".toast-container");
    if (!host) {
      host = document.createElement("div");
      host.className = "toast-container";
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    var toast = document.createElement("div");
    toast.className = "toast" + (type === "error" ? " toast--error" : "");
    toast.textContent = message;
    host.appendChild(toast);
    setTimeout(function () {
      toast.remove();
    }, 3500);
  }

  window.MyTalksUI = {
    showToast: showToast,
    observeDynamic: observeDynamic,
  };

  function initNewsletter() {
    document.querySelectorAll("[data-newsletter-form]").forEach(function (form) {
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var email = form.querySelector('input[type="email"]');
        if (!email || !email.value) return;
        if (window.MyTalksAnalytics) {
          window.MyTalksAnalytics.track("generate_lead", {
            form_name: "newsletter",
            page_path: location.pathname,
          });
        }
        showToast("Thanks for subscribing! We'll be in touch.");
        form.reset();
      });
    });
  }

  function initYear() {
    document.querySelectorAll("[data-year]").forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  function initHomeStage() {
    var root = document.querySelector("[data-home-stage]");
    var hero = document.querySelector("[data-home-hero]");
    if (!root && !hero) return;

    var modes = ["chat", "voice", "video"];
    var labels = {
      chat: "Book a chat session",
      voice: "Book a voice session",
      video: "Book a video session",
    };
    var titles = {
      chat: "Chat support",
      voice: "Voice support",
      video: "Video support",
    };
    var texts = {
      chat: "Type it out when a call feels like too much. Private, one to one.",
      voice: "Talk it through without being on camera. Same privacy. Same care.",
      video: "A face-to-face hour when you want to be seen, not just heard.",
    };
    var stageTitle = root ? root.querySelector("[data-stage-title]") : null;
    var stageText = root ? root.querySelector("[data-stage-text]") : null;
    var index = 0;
    var timer = null;
    var resumeTimer = null;
    var paused = false;
    var tabs = root ? root.querySelectorAll("[data-stage]") : [];
    var scenes = root ? root.querySelectorAll("[data-scene]") : [];
    var book = root ? root.querySelector("[data-stage-book]") : null;
    var floats = hero ? hero.querySelectorAll("[data-float]") : [];
    var ways = hero ? hero.querySelectorAll("[data-way]") : [];

    function setMode(mode) {
      var next = modes.indexOf(mode);
      index = next < 0 ? 0 : next;
      mode = modes[index];

      tabs.forEach(function (tab) {
        var on = tab.getAttribute("data-stage") === mode;
        tab.setAttribute("aria-selected", on ? "true" : "false");
      });

      scenes.forEach(function (scene) {
        var on = scene.getAttribute("data-scene") === mode;
        scene.classList.toggle("is-active", on);
        if (on) scene.removeAttribute("hidden");
        else scene.setAttribute("hidden", "");
      });

      floats.forEach(function (el) {
        el.classList.toggle("is-active", el.getAttribute("data-float") === mode);
      });

      ways.forEach(function (el) {
        el.classList.toggle("is-active", el.getAttribute("data-way") === mode);
      });

      if (book) {
        book.setAttribute("href", "/pages/book-session?mode=" + mode);
        book.textContent = labels[mode] || "Book a Session";
      }
      if (stageTitle) stageTitle.textContent = titles[mode] || "";
      if (stageText) stageText.textContent = texts[mode] || "";
    }

    function stop() {
      if (timer) window.clearInterval(timer);
      timer = null;
    }

    function start() {
      if (!motionEnabled || paused) return;
      stop();
      timer = window.setInterval(function () {
        setMode(modes[(index + 1) % modes.length]);
      }, 5000);
    }

    function pauseFromUser() {
      paused = true;
      stop();
      if (resumeTimer) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(function () {
        paused = false;
        start();
      }, 8000);
    }

    setMode("chat");

    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        setMode(tab.getAttribute("data-stage"));
        pauseFromUser();
      });
    });

    ways.forEach(function (el) {
      el.addEventListener("mouseenter", function () {
        setMode(el.getAttribute("data-way"));
        pauseFromUser();
      });
      el.addEventListener("focus", function () {
        setMode(el.getAttribute("data-way"));
        pauseFromUser();
      });
    });

    if (root) {
      root.addEventListener("mouseenter", stop);
      root.addEventListener("mouseleave", function () {
        if (!paused) start();
      });
    }

    start();
  }

  function initHomeBookDock() {
    var dock = document.querySelector("[data-home-book-dock]");
    if (!dock) return;
    var cta = document.querySelector(".cta-band");
    var ctaVisible = false;
    var ticking = false;

    function update() {
      var show = window.scrollY > 88 && !ctaVisible;
      dock.classList.toggle("is-visible", show);
      dock.setAttribute("aria-hidden", show ? "false" : "true");
      if (show) dock.removeAttribute("tabindex");
      else dock.setAttribute("tabindex", "-1");
      document.body.classList.toggle("has-home-book-dock", show);
      ticking = false;
    }

    if (cta && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(
        function (entries) {
          ctaVisible = !!(entries[0] && entries[0].isIntersecting);
          update();
        },
        { threshold: 0.25 }
      );
      io.observe(cta);
    }

    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(update);
      },
      { passive: true }
    );
    update();
  }

  function initTopicAsk() {
    var root = document.querySelector("[data-topic-ask]");
    if (!root || !document.body.classList.contains("page-home")) return;

    var lastFocus = null;

    function trackAsk(eventName, topic) {
      if (!window.MyTalksVisit) return;
      window.MyTalksVisit.track(eventName, {
        screen: "home",
        target: topic || "",
        label: "Kis topic se related advisor chahiye?",
      });
    }

    function goAdvisors(topic) {
      window.location.href =
        "/pages/find-advisor?specialty=" +
        encodeURIComponent(topic) +
        "&from=checkin";
    }

    function closeAsk() {
      if (!root.classList.contains("is-open")) return;
      trackAsk("topic_sheet_close");
      root.hidden = true;
      root.classList.remove("is-open");
      document.body.classList.remove("topic-ask-open");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    function openAsk() {
      if (root.classList.contains("is-open")) return;
      lastFocus = document.activeElement;
      root.removeAttribute("hidden");
      root.hidden = false;
      root.classList.add("is-open");
      document.body.classList.add("topic-ask-open");
      trackAsk("topic_sheet_open");
      var first = root.querySelector("[data-topic]");
      if (first) first.focus();
    }

    root.querySelectorAll("[data-topic]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var topic = btn.getAttribute("data-topic") || "";
        root.querySelectorAll("[data-topic]").forEach(function (el) {
          el.classList.toggle("is-picked", el === btn);
        });
        trackAsk("topic_picked", topic);
        window.setTimeout(function () {
          goAdvisors(topic);
        }, 50);
      });
    });

    root.addEventListener("click", function (event) {
      if (event.target === root || event.target.closest("[data-ask-close]")) closeAsk();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && root.classList.contains("is-open")) closeAsk();
    });

    window.setTimeout(function () {
      if (!document.body.classList.contains("page-home")) return;
      openAsk();
    }, 3000);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initReveal();
    initHeroParallax();
    initAccordion();
    initNewsletter();
    initYear();
    initHomeBookDock();
    initHomeStage();
    initTopicAsk();
  });

  document.addEventListener("mytalks:layout-ready", function () {
    initNewsletter();
    initYear();
  });

  // Re-bind animations when dynamic lists inject content
  var observer = new MutationObserver(function (mutations) {
    mutations.forEach(function (m) {
      if (m.addedNodes && m.addedNodes.length) {
        observeDynamic(m.target);
      }
    });
  });

  document.addEventListener("DOMContentLoaded", function () {
    ["[data-home-advisors]", "[data-testimonials]", "[data-advisors-grid]", "[data-pricing-grid]", "[data-faq-preview]", "[data-services-grid]"].forEach(
      function (sel) {
        var node = document.querySelector(sel);
        if (node) observer.observe(node, { childList: true });
      }
    );
  });
})();
