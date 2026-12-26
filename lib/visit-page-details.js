/**
 * Resolve a visit path to the blog article or advisor that was opened.
 */
const blogs = require("../data/blogs.json");
const advisors = require("../data/advisors.json");

const blogsBySlug = Object.create(null);
(Array.isArray(blogs) ? blogs : []).forEach(function (post) {
  if (post && post.slug) blogsBySlug[String(post.slug)] = post;
});

const advisorsById = Object.create(null);
(Array.isArray(advisors) ? advisors : []).forEach(function (person) {
  if (person && person.id) advisorsById[String(person.id)] = person;
});

function safeDecode(value) {
  try {
    return decodeURIComponent(String(value || "").replace(/\+/g, " "));
  } catch (err) {
    return String(value || "");
  }
}

function cleanId(value) {
  var id = String(value || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{1,120}$/.test(id)) return "";
  return id;
}

function parseVisitPath(path) {
  var raw = String(path || "");
  var q = raw.indexOf("?");
  var pathname = (q < 0 ? raw : raw.slice(0, q)).replace(/\/+$/, "") || "/";
  var search = q < 0 ? "" : raw.slice(q + 1);
  var params = {};
  search.split("&").forEach(function (part) {
    if (!part) return;
    var eq = part.indexOf("=");
    var key = safeDecode(eq < 0 ? part : part.slice(0, eq));
    var value = safeDecode(eq < 0 ? "" : part.slice(eq + 1));
    if (key) params[key] = value;
  });
  return { pathname: pathname, params: params };
}

function siteUrl(path) {
  return "https://mytalk.in" + path;
}

var UTM_LABELS = {
  utm_source: "UTM source",
  utm_medium: "UTM medium",
  utm_campaign: "UTM campaign",
  utm_term: "UTM term",
  utm_content: "UTM content",
  utm_id: "UTM id",
};

function clipUtm(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function resolveUtm(path) {
  var params = parseVisitPath(path).params;
  var utm = {};
  Object.keys(params).forEach(function (key) {
    var name = String(key || "").toLowerCase();
    if (name.indexOf("utm_") !== 0) return;
    var value = clipUtm(params[key]);
    if (value) utm[name] = value;
  });
  return utm;
}

function utmLines(path) {
  var utm = resolveUtm(path);
  var order = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];
  var seen = {};
  var lines = [];
  order.forEach(function (key) {
    if (!utm[key]) return;
    seen[key] = true;
    lines.push(UTM_LABELS[key] + ": " + utm[key]);
  });
  Object.keys(utm)
    .sort()
    .forEach(function (key) {
      if (seen[key]) return;
      lines.push("UTM " + key.replace(/^utm_/, "") + ": " + utm[key]);
    });
  return lines;
}

function hasUtm(path) {
  return utmLines(path).length > 0;
}

function resolveVisitDetails(path, page) {
  var parsed = parseVisitPath(path);
  var pathname = parsed.pathname;
  var pageName = String(page || "").toLowerCase();
  var isBlog =
    pageName === "blog-details" ||
    /\/pages\/blog-details$/.test(pathname);
  var isAdvisor =
    pageName === "advisor-profile" ||
    /\/pages\/advisor-profile$/.test(pathname);

  if (isBlog) {
    var slug = cleanId(parsed.params.slug);
    var post = slug ? blogsBySlug[slug] : null;
    if (!post) {
      return {
        kind: "blog",
        slug: slug || "",
        title: slug ? "Unknown article (" + slug + ")" : "Blog article (no slug)",
        category: "",
        date: "",
        excerpt: "",
        url: siteUrl(pathname + (slug ? "?slug=" + slug : "")),
      };
    }
    return {
      kind: "blog",
      slug: post.slug,
      title: String(post.title || post.slug),
      category: String(post.category || ""),
      date: String(post.date || ""),
      excerpt: String(post.excerpt || "").replace(/\s+/g, " ").trim().slice(0, 280),
      url: siteUrl("/pages/blog-details?slug=" + post.slug),
    };
  }

  if (isAdvisor) {
    var id = cleanId(parsed.params.id);
    var person = id ? advisorsById[id] : null;
    if (!person) {
      return {
        kind: "advisor",
        id: id || "",
        name: id ? "Unknown advisor (" + id + ")" : "Advisor profile (no id)",
        specialties: "",
        languages: "",
        price: "",
        bio: "",
        url: siteUrl(pathname + (id ? "?id=" + id : "")),
      };
    }
    return {
      kind: "advisor",
      id: person.id,
      name: String(person.name || person.id),
      specialties: (person.specialties || []).slice(0, 3).join(", "),
      languages: (person.languages || []).join(", "),
      price: person.price != null ? String(person.price) : "",
      bio: String(person.bio || "").replace(/\s+/g, " ").trim().slice(0, 220),
      url: siteUrl("/pages/advisor-profile?id=" + person.id),
    };
  }

  return null;
}

function visitDetailLines(details) {
  if (!details) return [];
  if (details.kind === "blog") {
    return [
      "Opened: Blog article",
      details.title ? "Title: " + details.title : "",
      details.slug ? "Slug: " + details.slug : "",
      details.category ? "Category: " + details.category : "",
      details.date ? "Published: " + details.date : "",
      details.excerpt ? "Excerpt: " + details.excerpt : "",
      details.url ? "URL: " + details.url : "",
    ];
  }
  if (details.kind === "advisor") {
    return [
      "Opened: Advisor profile",
      details.name ? "Advisor: " + details.name : "",
      details.id ? "Advisor ID: " + details.id : "",
      details.specialties ? "Focus: " + details.specialties : "",
      details.languages ? "Languages: " + details.languages : "",
      details.price ? "From: ₹" + details.price : "",
      details.bio ? "About: " + details.bio : "",
      details.url ? "URL: " + details.url : "",
    ];
  }
  return [];
}

function visitQueryLines(path) {
  var params = parseVisitPath(path).params;
  var lines = [];
  if (params.specialty) lines.push("Topic: " + params.specialty);
  if (params.from) lines.push("From: " + params.from);
  return lines;
}

function visitSpecialty(path) {
  return String(parseVisitPath(path).params.specialty || "").trim();
}

function visitNoticeSubject(prefix, details, path) {
  if (details && details.kind === "advisor" && details.name) {
    return prefix + " — " + details.name;
  }
  if (details && details.kind === "blog" && details.title) {
    return prefix + " — " + String(details.title).slice(0, 70);
  }
  var source = resolveUtm(path).utm_source;
  if (source) return prefix + " — " + source;
  return prefix;
}

module.exports = {
  resolveVisitDetails: resolveVisitDetails,
  visitDetailLines: visitDetailLines,
  visitNoticeSubject: visitNoticeSubject,
  resolveUtm: resolveUtm,
  utmLines: utmLines,
  hasUtm: hasUtm,
  visitQueryLines: visitQueryLines,
  visitSpecialty: visitSpecialty,
};
