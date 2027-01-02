/**
 * Shared article body rendering for headings, lists, links, FAQs, and references.
 * Used by the server prerender so crawlers and first paint never stringify objects.
 */

export function escapeHtml(value) {
  if (value && typeof value === "object") return "";
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatRichText(text, base) {
  if (text && typeof text === "object") return "";
  const raw = String(text == null ? "" : text);
  const re = /\[([^\]]+)\]\(([^)]+)\)/g;
  let out = "";
  let last = 0;
  let match;
  while ((match = re.exec(raw))) {
    out += escapeHtml(raw.slice(last, match.index));
    const label = escapeHtml(match[1]);
    const target = String(match[2] || "").trim();
    let href = "";
    if (/^https:\/\//i.test(target) || /^\/pages\/[a-z0-9/?=_-]{1,180}$/i.test(target)) {
      href = target;
    } else if (/^[a-z0-9-]{1,120}$/i.test(target)) {
      const prefix = base == null || base === "." ? "" : String(base);
      href = prefix + "/pages/blog-details?slug=" + encodeURIComponent(target);
    }
    if (href) {
      const external = /^https:\/\//i.test(href);
      out +=
        '<a href="' +
        escapeHtml(href) +
        '"' +
        (external ? ' target="_blank" rel="noopener noreferrer"' : "") +
        ">" +
        label +
        "</a>";
    } else {
      out += escapeHtml(match[0]);
    }
    last = match.index + match[0].length;
  }
  out += escapeHtml(raw.slice(last));
  return out;
}

export function renderContentItem(item, base) {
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

export function renderFaqs(post, base) {
  if (!Array.isArray(post.faqs) || !post.faqs.length) return "";
  return (
    "<h2>FAQs</h2><div class=\"blog-faq\">" +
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
  );
}

export function renderReferences(post, base) {
  if (!Array.isArray(post.references) || !post.references.length) return "";
  return (
    "<h2>References</h2><ul class=\"blog-refs\">" +
    post.references
      .map(function (ref) {
        const label = formatRichText(ref.label || ref.url || "", base);
        const url = String(ref.url || "");
        if (/^https:\/\//i.test(url)) {
          return (
            "<li><a href=\"" +
            escapeHtml(url) +
            '" target="_blank" rel="noopener noreferrer">' +
            label +
            "</a></li>"
          );
        }
        return "<li>" + label + "</li>";
      })
      .join("") +
    "</ul>"
  );
}

export function renderArticleProse(post, base) {
  const body = (post.content || [])
    .map(function (item) {
      return renderContentItem(item, base);
    })
    .join("");
  return body + renderFaqs(post, base) + renderReferences(post, base);
}

export function contentToPlainText(item) {
  if (typeof item === "string") return item;
  if (!item || typeof item !== "object") return "";
  if (item.h2) return item.h2;
  if (item.h3) return item.h3;
  if (Array.isArray(item.ul)) return item.ul.join(" ");
  if (item.table && Array.isArray(item.table.headers) && Array.isArray(item.table.rows)) {
    var lines = [(item.table.headers || []).join(" | ")];
    (item.table.rows || []).forEach(function (row) {
      lines.push((row || []).join(" | "));
    });
    return lines.join(". ");
  }
  return "";
}
