/**
 * Serves one HTML document per article or advisor URL.
 * The canonical tag matches that URL, so Google does not treat it as a copy of the empty template.
 */
const fs = require("fs");
const path = require("path");

const BLOG_TEMPLATE = path.join(__dirname, "..", "pages", "blog-details.html");
const ADVISOR_TEMPLATE = path.join(__dirname, "..", "pages", "advisor-profile.html");

function pageFile(page) {
  if (String(page).indexOf("advisor-profile") !== -1) return ADVISOR_TEMPLATE;
  return BLOG_TEMPLATE;
}

module.exports = async function handler(req, res) {
  const requestUrl = new URL(req.url || "/", "https://mytalk.in");
  const page = requestUrl.searchParams.get("page") || "";
  const search = new URLSearchParams();
  const slug = requestUrl.searchParams.get("slug");
  const id = requestUrl.searchParams.get("id");
  if (slug) search.set("slug", slug);
  if (id) search.set("id", id);

  const canonical = await import("../lib/page-canonical.mjs");
  const prerender = await import("../lib/prerender-pages.mjs");

  if (!canonical.isProfileOrArticle(page) || !canonical.canonicalHref(page, search)) {
    const dest = page.indexOf("advisor-profile") !== -1 ? "/pages/find-advisor" : "/pages/blog";
    res.statusCode = 301;
    res.setHeader("Location", dest);
    res.setHeader("Cache-Control", "no-store");
    return res.end();
  }

  const href = canonical.canonicalHref(page, search);
  const raw = fs.readFileSync(pageFile(page), "utf8");
  const rendered = prerender.prerenderDocument(raw, page, search);
  if (!rendered.found || !href) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    return res.end(canonical.noindexShellHtml(rendered.html || raw));
  }

  const body = canonical.rewritePageHtml(rendered.html, href).html;
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.setHeader("Link", "<" + href + '>; rel="canonical"');
  res.end(body);
};
