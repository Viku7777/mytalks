(function () {
  const esc = function (s) {
    return window.MyTalksData.escapeHtml(s);
  };

  async function init() {
    const listEl = document.querySelector("[data-faq-list]");
    if (!listEl || !window.MyTalksData) return;
    const faqs = await window.MyTalksData.getFaqs();
    const search = document.querySelector("[data-faq-search]");
    const cats = document.querySelector("[data-faq-categories]");
    const openBtn = document.querySelector("[data-filter-open]");
    const countEl = document.querySelector("[data-filter-count]");
    let activeCat = "";

    const categories = Array.from(
      new Set(
        faqs.map(function (f) {
          return f.category;
        })
      )
    );

    function paintCats() {
      if (!cats) return;
      cats.innerHTML =
        '<button type="button" class="faq-cat' +
        (!activeCat ? " is-active" : "") +
        '" data-cat="">All</button>' +
        categories
          .map(function (c) {
            return (
              '<button type="button" class="faq-cat' +
              (c === activeCat ? " is-active" : "") +
              '" data-cat="' +
              esc(c) +
              '">' +
              esc(c) +
              "</button>"
            );
          })
          .join("");
    }

    function syncFilterBtn() {
      if (!openBtn) return;
      if (activeCat) {
        openBtn.setAttribute("data-active", "true");
        if (countEl) {
          countEl.hidden = false;
          countEl.textContent = "1";
        }
      } else {
        openBtn.removeAttribute("data-active");
        if (countEl) countEl.hidden = true;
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

    function render() {
      const q = (search && search.value.trim().toLowerCase()) || "";
      const items = faqs.filter(function (f) {
        const catOk = !activeCat || f.category === activeCat;
        const text = (f.question + " " + f.answer).toLowerCase();
        return catOk && (!q || text.includes(q));
      });
      listEl.innerHTML = items.length
        ? items
            .map(function (f, i) {
              return (
                '<div class="accordion-item' +
                (i === 0 ? " is-open" : "") +
                '">' +
                '<button class="accordion-trigger" type="button" aria-expanded="' +
                (i === 0 ? "true" : "false") +
                '">' +
                esc(f.question) +
                ' <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button>' +
                '<div class="accordion-panel"><p>' +
                esc(f.answer) +
                '</p><p class="mt-4"><span class="tag">' +
                esc(f.category) +
                "</span></p></div></div>"
              );
            })
            .join("")
        : '<p class="empty-state">Nothing in this lane.</p>';

      listEl.querySelectorAll(".accordion-trigger").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const item = btn.closest(".accordion-item");
          const open = item.classList.contains("is-open");
          listEl.querySelectorAll(".accordion-item").forEach(function (other) {
            other.classList.remove("is-open");
            const t = other.querySelector(".accordion-trigger");
            if (t) t.setAttribute("aria-expanded", "false");
          });
          if (!open) {
            item.classList.add("is-open");
            btn.setAttribute("aria-expanded", "true");
            if (window.MyTalksAnalytics) {
              window.MyTalksAnalytics.track("select_content", {
                content_type: "faq",
                item_name: (btn.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80),
              });
            }
          }
        });
      });
      paintCats();
      syncFilterBtn();
    }

    document.addEventListener("click", function (event) {
      if (event.target.closest("[data-filter-open]")) {
        event.preventDefault();
        openFilterSheet();
        return;
      }
      if (event.target.closest("[data-filter-close]")) {
        closeFilterSheet();
        return;
      }
      const catBtn = event.target.closest("[data-faq-categories] [data-cat]");
      if (catBtn) {
        activeCat = catBtn.getAttribute("data-cat") || "";
        render();
        closeFilterSheet();
      }
    });
    document.addEventListener("keydown", function (event) {
      var liveSheet = document.querySelector("[data-filter-sheet]");
      if (event.key === "Escape" && liveSheet && !liveSheet.hidden) closeFilterSheet();
    });

    if (search) search.addEventListener("input", render);
    render();

    const ld = {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map(function (f) {
        return {
          "@type": "Question",
          name: f.question,
          acceptedAnswer: { "@type": "Answer", text: f.answer },
        };
      }),
    };
    let script = document.getElementById("faq-jsonld");
    if (!script) {
      script = document.createElement("script");
      script.type = "application/ld+json";
      script.id = "faq-jsonld";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(ld);
  }

  async function initPreview() {
    const listEl = document.querySelector("[data-faq-preview]");
    if (!listEl || !window.MyTalksData) return;
    const faqs = (await window.MyTalksData.getFaqs()).slice(0, 6);
    listEl.setAttribute("data-accordion-single", "");
    listEl.innerHTML = faqs
      .map(function (f, i) {
        return (
          '<div class="accordion-item' +
          (i === 0 ? " is-open" : "") +
          '">' +
          '<button class="accordion-trigger" type="button" aria-expanded="' +
          (i === 0 ? "true" : "false") +
          '">' +
          esc(f.question) +
          ' <i class="fa-solid fa-chevron-down"></i></button>' +
          '<div class="accordion-panel"><p>' +
          esc(f.answer) +
          "</p></div></div>"
        );
      })
      .join("");
    // re-bind via main accordion if already initialized; otherwise manual
    listEl.querySelectorAll(".accordion-trigger").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const item = btn.closest(".accordion-item");
        const open = item.classList.contains("is-open");
        listEl.querySelectorAll(".accordion-item.is-open").forEach(function (o) {
          o.classList.remove("is-open");
        });
        if (!open) item.classList.add("is-open");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    init();
    initPreview();
  });
})();
