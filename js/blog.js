(function () {
  const esc = function (s) {
    return window.MyTalksData.escapeHtml(s);
  };

  async function initList() {
    const grid = document.querySelector("[data-blog-grid]");
    if (!grid) return;
    const base = window.MyTalksBase || ".";
    const posts = await window.MyTalksData.getBlogs();
    const filter = document.querySelector("[data-blog-filter]");
    const pager = document.querySelector("[data-blog-pager]");
    const prevBtn = document.querySelector("[data-blog-prev]");
    const nextBtn = document.querySelector("[data-blog-next]");
    const pageStatus = document.querySelector("[data-blog-page-status]");
    const pageSize = 20;
    let page = 1;
    const initialPage = Number(new URLSearchParams(window.location.search).get("page"));
    if (initialPage > 1) page = initialPage;

    function filteredPosts() {
      const cat = filter ? filter.value : "";
      return cat
        ? posts.filter(function (p) {
            return p.category === cat;
          })
        : posts;
    }

    function syncPageUrl() {
      const url = new URL(window.location.href);
      if (page <= 1) url.searchParams.delete("page");
      else url.searchParams.set("page", String(page));
      history.replaceState(null, "", url);
    }

    function render(scrollToList) {
      const list = filteredPosts();
      const pages = Math.max(1, Math.ceil(list.length / pageSize));
      if (page > pages) page = pages;
      if (page < 1) page = 1;
      const start = (page - 1) * pageSize;
      const visible = list.slice(start, start + pageSize);
      grid.innerHTML = visible.length
        ? visible
            .map(function (p) {
              return (
                '<a class="card blog-card" href="' +
                base +
                "/pages/blog-details?slug=" +
                esc(p.slug) +
                '">' +
                '<img class="blog-card__image" src="' +
                esc(p.image) +
                '" alt="' +
                esc(p.imageAlt || p.title) +
                '" width="640" height="400" loading="lazy" />' +
                '<div class="blog-card__meta"><span class="tag">' +
                esc(p.category) +
                "</span><span>" +
                esc(p.date) +
                "</span><span>" +
                esc(p.readingTime) +
                " min read</span></div>" +
                "<h3>" +
                esc(p.title) +
                "</h3>" +
                "<p>" +
                esc(p.excerpt) +
                "</p></a>"
              );
            })
            .join("")
        : '<p class="empty-state">No articles in this category.</p>';

      if (pager) {
        pager.hidden = pages <= 1;
        if (pageStatus) pageStatus.textContent = "Page " + page + " of " + pages;
        if (prevBtn) prevBtn.disabled = page <= 1;
        if (nextBtn) nextBtn.disabled = page >= pages;
      }
      syncPageUrl();
      if (scrollToList && filter) {
        filter.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    if (prevBtn) {
      prevBtn.addEventListener("click", function () {
        if (page <= 1) return;
        page -= 1;
        render(true);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", function () {
        const pages = Math.ceil(filteredPosts().length / pageSize);
        if (page >= pages) return;
        page += 1;
        render(true);
      });
    }

    if (filter) {
      filter.addEventListener("change", function () {
        page = 1;
        render(false);
        if (filter.value && window.MyTalksAnalytics) {
          window.MyTalksAnalytics.track("search", {
            search_term: filter.value,
            content_type: "blog",
          });
          if (window.MyTalksPixel) {
            window.MyTalksPixel.track("Search", {
              search_string: filter.value,
              content_category: "blog",
            });
          }
        }
      });
    }
    render();
    const origin = "https://mytalk.in";
    upsertJsonLd("blog-list-jsonld", {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: "MyTalk Blog",
      description:
        "Relationship advice, dating tips, mental wellness, and communication guides from MyTalk.",
      url: origin + "/pages/blog",
      blogPost: posts.map(function (p) {
        return {
          "@type": "BlogPosting",
          headline: p.title,
          description: p.excerpt,
          datePublished: p.date,
          url: origin + "/pages/blog-details?slug=" + p.slug,
          author: { "@type": "Person", name: p.author },
        };
      }),
    });
  }

  function setMeta(attr, name, content) {
    let el = document.querySelector("meta[" + attr + '="' + name + '"]');
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  }

  function upsertJsonLd(id, data) {
    let el = document.getElementById(id);
    if (!el) {
      el = document.createElement("script");
      el.type = "application/ld+json";
      el.id = id;
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(data);
  }

  function formatRichText(text, base) {
    if (text && typeof text === "object") return "";
    const raw = String(text == null ? "" : text);
    const re = /\[([^\]]+)\]\(([^)]+)\)/g;
    let out = "";
    let last = 0;
    let match;
    while ((match = re.exec(raw))) {
      out += esc(raw.slice(last, match.index));
      const label = esc(match[1]);
      const target = String(match[2] || "").trim();
      let href = "";
      if (/^https:\/\//i.test(target) || /^\/pages\/[a-z0-9/?=_-]{1,180}$/i.test(target)) {
        href = target;
      } else if (/^[a-z0-9-]{1,120}$/i.test(target)) {
        href = (base || ".") + "/pages/blog-details?slug=" + encodeURIComponent(target);
      }
      if (href) {
        const external = /^https:\/\//i.test(href);
        out +=
          '<a href="' +
          esc(href) +
          '"' +
          (external ? ' target="_blank" rel="noopener noreferrer"' : "") +
          ">" +
          label +
          "</a>";
      } else {
        out += esc(match[0]);
      }
      last = match.index + match[0].length;
    }
    out += esc(raw.slice(last));
    return out;
  }

  function renderContentItem(item, base) {
    if (typeof item === "string") {
      return "<p>" + formatRichText(item, base) + "</p>";
    }
    if (!item || typeof item !== "object") return "";
    if (item.h2) return "<h2>" + formatRichText(item.h2, base) + "</h2>";
    if (item.h3) return "<h3>" + formatRichText(item.h3, base) + "</h3>";
    if (Array.isArray(item.ul) && item.ul.length) {
      return (
        "<ul>" +
        item.ul
          .map(function (li) {
            return "<li>" + formatRichText(li, base) + "</li>";
          })
          .join("") +
        "</ul>"
      );
    }
    if (item.table && Array.isArray(item.table.headers) && Array.isArray(item.table.rows)) {
      var head =
        "<thead><tr>" +
        item.table.headers
          .map(function (cell) {
            return "<th>" + formatRichText(cell, base) + "</th>";
          })
          .join("") +
        "</tr></thead>";
      var body =
        "<tbody>" +
        item.table.rows
          .map(function (row) {
            return (
              "<tr>" +
              (row || [])
                .map(function (cell) {
                  return "<td>" + formatRichText(cell, base) + "</td>";
                })
                .join("") +
              "</tr>"
            );
          })
          .join("") +
        "</tbody>";
      return '<div class="blog-table-wrap"><table class="blog-table">' + head + body + "</table></div>";
    }
    return "";
  }

  function applyArticleSeo(post) {
    const url =
      "https://mytalk.in/pages/blog-details?slug=" +
      encodeURIComponent(post.slug);
    const title = post.title + " | MyTalk Blog";
    const descText = post.excerpt || "";
    let canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.setAttribute("rel", "canonical");
      document.head.appendChild(canonical);
    }
    canonical.setAttribute("href", url);
    setMeta("name", "description", descText);
    setMeta("name", "keywords", post.category + ", MyTalk, relationship advice, emotional support");
    setMeta("property", "og:type", "article");
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", descText);
    setMeta("property", "og:url", url);
    setMeta("property", "og:image", post.image || "");
    setMeta("property", "article:published_time", post.date || "");
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", descText);
    setMeta("name", "twitter:image", post.image || "");
    upsertJsonLd("blog-article-jsonld", {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: post.title,
      description: descText,
      image: post.image || "",
      datePublished: post.date || "",
      author: { "@type": "Person", name: post.author || "MyTalk Editorial" },
      publisher: {
        "@type": "Organization",
        name: "MyTalk",
        url: "https://mytalk.in",
        logo: {
          "@type": "ImageObject",
          url: "https://mytalk.in/assets/brand/logo-full-hd.png",
        },
      },
      mainEntityOfPage: url,
      articleSection: post.category || "",
      keywords:
        post.category +
        ", MyTalk, relationship advice, emotional support, communication",
    });
    if (Array.isArray(post.faqs) && post.faqs.length) {
      upsertJsonLd("blog-faq-jsonld", {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: post.faqs.map(function (item) {
          return {
            "@type": "Question",
            name: item.q || "",
            acceptedAnswer: {
              "@type": "Answer",
              text: item.a || "",
            },
          };
        }),
      });
    }
  }

  async function initDetails() {
    const root = document.querySelector("[data-blog-details]");
    if (!root) return;
    const slug = new URLSearchParams(window.location.search).get("slug");
    const post = slug
      ? await window.MyTalksData.getBlogBySlug(slug)
      : (await window.MyTalksData.getBlogs())[0];
    if (!post) {
      root.innerHTML = '<p class="empty-state">Article not found.</p>';
      return;
    }
    document.title = post.title + " | MyTalk Blog";
    applyArticleSeo(post);
    if (window.MyTalksAnalytics) {
      window.MyTalksAnalytics.track("view_item", {
        item_id: post.slug || "",
        item_name: post.title || "",
        item_category: "blog",
      });
    }

    const base = window.MyTalksBase || ".";
    const body = (post.content || [])
      .map(function (p) {
        return renderContentItem(p, base);
      })
      .join("");
    const faqsHtml =
      Array.isArray(post.faqs) && post.faqs.length
        ? "<h2>FAQs</h2><div class=\"blog-faq\">" +
          post.faqs
            .map(function (item) {
              return (
                "<details class=\"blog-faq__item\"><summary>" +
                formatRichText(item.q || "", base) +
                "</summary><p>" +
                formatRichText(item.a || "", base) +
                "</p></details>"
              );
            })
            .join("") +
          "</div>"
        : "";
    const refsHtml =
      Array.isArray(post.references) && post.references.length
        ? "<h2>References</h2><ul class=\"blog-refs\">" +
          post.references
            .map(function (ref) {
              const label = formatRichText(ref.label || ref.url || "", base);
              const url = String(ref.url || "");
              if (/^https:\/\//i.test(url)) {
                return (
                  "<li><a href=\"" +
                  esc(url) +
                  '" target="_blank" rel="noopener noreferrer">' +
                  label +
                  "</a></li>"
                );
              }
              return "<li>" + label + "</li>";
            })
            .join("") +
          "</ul>"
        : "";

    const allPosts = await window.MyTalksData.getBlogs();
    const related = allPosts
      .filter(function (p) {
        return p.slug !== post.slug && p.category === post.category;
      })
      .concat(
        allPosts.filter(function (p) {
          return p.slug !== post.slug && p.category !== post.category;
        })
      )
      .slice(0, 3);

    root.innerHTML =
      '<p class="profile-back"><a href="' +
      base +
      '/pages/blog">← all blogs</a></p>' +
      '<img class="blog-detail__hero" src="' +
      esc(post.image) +
      '" alt="' +
      esc(post.imageAlt || post.title) +
      '" width="1200" height="514" />' +
      "<h1>" +
      esc(post.title) +
      "</h1>" +
      '<div class="blog-detail__meta"><span>By ' +
      esc(post.author) +
      "</span><span>" +
      esc(post.date) +
      "</span><span>" +
      esc(post.readingTime) +
      " min read</span><span class=\"tag\">" +
      esc(post.category) +
      "</span></div>" +
      '<div class="prose">' +
      body +
      faqsHtml +
      refsHtml +
      "</div>" +
      '<div class="share-buttons">' +
      '<button type="button" class="btn btn--ghost btn--sm" data-share="copy"><i class="fa-solid fa-link"></i> Copy link</button>' +
      '<a class="btn btn--ghost btn--sm" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=' +
      encodeURIComponent(post.title) +
      '"><i class="fa-brands fa-x-twitter"></i> Share</a>' +
      "</div>" +
      '<h2 class="mt-8">More like this</h2><div class="grid-3 mt-6" data-blog-grid>' +
      related
        .map(function (p) {
          return (
            '<a class="card blog-card" href="' +
            base +
            "/pages/blog-details?slug=" +
            esc(p.slug) +
            '"><strong>' +
            esc(p.title) +
            "</strong><p class=\"hint mt-4\">" +
            esc(p.category) +
            "</p></a>"
          );
        })
        .join("") +
      "</div>" +
      '<div class="blog-book card">' +
      '<p class="home-kicker">say it out loud</p>' +
      "<h2>Need a listener?</h2>" +
      '<p class="mt-4 mb-4">Vibe match hui toh book. Overthink mat.</p>' +
      '<a class="btn btn--primary" href="' +
      base +
      '/pages/find-advisor">Pick a listener</a></div>';

    root.querySelector("[data-share=copy]").addEventListener("click", function () {
      navigator.clipboard.writeText(window.location.href).then(function () {
        window.MyTalksUI.showToast("Link copied.");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!window.MyTalksData) return;
    initList();
    initDetails();
  });
})();
