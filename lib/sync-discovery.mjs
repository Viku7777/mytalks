import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { contentToPlainText } from "./blog-content.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const blogs = JSON.parse(readFileSync(join(root, "data", "blogs.json"), "utf8"));
const advisors = JSON.parse(readFileSync(join(root, "data", "advisors.json"), "utf8"));
const pricing = JSON.parse(readFileSync(join(root, "data", "pricing.json"), "utf8"));
const testimonials = JSON.parse(readFileSync(join(root, "data", "testimonials.json"), "utf8"));
const faqs = JSON.parse(readFileSync(join(root, "data", "faqs.json"), "utf8"));

const pages = [
  ["/", "1.0", "weekly", "Home", "What MyTalk is and how to start"],
  ["/llms.txt", "0.4", "weekly", "llms.txt", "Short index of MyTalk for AI assistants, including every blog link"],
  ["/llms-full.txt", "0.4", "weekly", "llms-full.txt", "Full text of every MyTalk blog article"],
  ["/pages/about", "0.9", "weekly", "About", "Why MyTalk exists"],
  ["/pages/become-advisor", "0.7", "weekly", "Become an advisor", "Apply to listen on MyTalk"],
  ["/pages/blog", "0.8", "weekly", "Blog", "Articles about relationships, feelings, and everyday conversations"],
  ["/pages/book-session", "0.9", "weekly", "Book a session", "Choose a time and pay"],
  ["/pages/cancellation-policy", "0.5", "monthly", "Cancellation policy", "How to cancel a booking"],
  ["/pages/careers", "0.5", "monthly", "Careers", "Jobs at MyTalk"],
  ["/pages/code-of-conduct", "0.5", "monthly", "Code of conduct", "How people are expected to behave on MyTalk"],
  ["/pages/community-guidelines", "0.5", "monthly", "Community guidelines", "Rules for a respectful conversation"],
  ["/pages/contact", "0.7", "weekly", "Contact", "Email and WhatsApp"],
  ["/pages/cookie-policy", "0.5", "monthly", "Cookie policy", "How cookies are used"],
  ["/pages/disclaimer", "0.5", "monthly", "Disclaimer", "Limits of the service"],
  ["/pages/emergency", "0.7", "monthly", "Emergency notice", "MyTalk is not an emergency service"],
  ["/pages/faq", "0.7", "weekly", "FAQ", "Common questions"],
  ["/pages/find-advisor", "0.9", "weekly", "Find an advisor", "Choose a listener"],
  ["/pages/help-center", "0.6", "monthly", "Help center", "Help with booking, payment, and the account"],
  ["/pages/how-it-works", "0.8", "weekly", "How it works", "Booking steps"],
  ["/pages/pricing", "0.9", "weekly", "Pricing", "Session lengths and prices"],
  ["/pages/privacy", "0.6", "monthly", "Privacy policy", "How account, booking, and visit data is handled"],
  ["/pages/refund-policy", "0.5", "monthly", "Refund policy", "When a payment can be refunded"],
  ["/pages/register", "0.5", "monthly", "Create an account", "Sign up before paying for a session"],
  ["/pages/safety-policy", "0.6", "monthly", "Safety policy", "How to report a problem and stay safe"],
  ["/pages/services", "0.9", "weekly", "Services", "Topics people can talk about"],
  ["/pages/support", "0.6", "monthly", "Support", "Help with the site"],
  ["/pages/terms", "0.5", "monthly", "Terms", "Terms of use"],
  ["/pages/testimonials", "0.6", "monthly", "Testimonials", "What people say about MyTalk"],
];
const seen = new Set();

for (const post of blogs) {
  if (!post || !/^[a-z0-9-]{1,120}$/i.test(post.slug || "")) {
    throw new Error("Bad slug: " + (post && post.slug));
  }
  if (seen.has(post.slug)) throw new Error("Duplicate slug: " + post.slug);
  seen.add(post.slug);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date || "")) {
    throw new Error("Bad date for " + post.slug);
  }
}

function xml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const sitemapPath = join(root, "sitemap.xml");
const pageXml = pages
  .map(function (page) {
    return (
      "  <url><loc>" +
      xml("https://mytalk.in" + page[0]) +
      "</loc><changefreq>" +
      page[2] +
      "</changefreq><priority>" +
      page[1] +
      "</priority></url>"
    );
  })
  .join("\n");
const advisorXml = advisors
  .map(function (person) {
    const loc = "https://mytalk.in/pages/advisor-profile?id=" + person.id;
    return (
      "  <url><loc>" +
      xml(loc) +
      "</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>"
    );
  })
  .join("\n");
const blogXml = blogs
  .map(function (post) {
    const loc = "https://mytalk.in/pages/blog-details?slug=" + post.slug;
    return (
      "  <url><loc>" +
      xml(loc) +
      "</loc><lastmod>" +
      post.date +
      "</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>"
    );
  })
  .join("\n");

writeFileSync(
  sitemapPath,
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pageXml +
    "\n" +
    advisorXml +
    "\n" +
    blogXml +
    "\n</urlset>\n"
);

function oneLine(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/[\[\]]/g, "")
    .trim();
}

const links = blogs
  .map(function (post) {
    const url = "https://mytalk.in/pages/blog-details?slug=" + post.slug;
    return "- [" + oneLine(post.title) + "](" + url + "): " + oneLine(post.excerpt);
  })
  .join("\n");

const pageLinks = pages
  .map(function (page) {
    return "- [" + page[3] + "](https://mytalk.in" + page[0] + "): " + page[4];
  })
  .join("\n");
const listenerLinks = advisors
  .map(function (person) {
    const focus = (person.specialties || []).slice(0, 2).join(", ");
    return (
      "- [" +
      oneLine(person.name) +
      "](https://mytalk.in/pages/advisor-profile?id=" +
      person.id +
      "): " +
      oneLine(focus || "Listener on MyTalk")
    );
  })
  .join("\n");
const keySection =
  "## Key pages\n\n" +
  "Every public page, from the home page through the policies.\n\n" +
  pageLinks +
  "\n\n## Listeners\n\n" +
  listenerLinks +
  "\n\n";
const blogSection =
  "## Blog\n\n" +
  "Every public article is listed below, in the same order as the sitemap. The full text of every article is in [llms-full.txt](https://mytalk.in/llms-full.txt). robots.txt allows these articles and points crawlers at this file.\n\n" +
  links +
  "\n";

const llmsPath = join(root, "llms.txt");
let llms = readFileSync(llmsPath, "utf8");
llms = llms.replace(/\n## Key pages\n[\s\S]*?(?=\n## Blog\n)/, "\n" + keySection);
if (!llms.includes("\n## Blog\n")) throw new Error("llms.txt is missing the Blog section");
llms = llms.replace(/\n## Blog\n[\s\S]*$/, "\n" + blogSection);
writeFileSync(llmsPath, llms.endsWith("\n") ? llms : llms + "\n");

const full = [
  "# MyTalk blog",
  "",
  "> Full text of every public article on https://mytalk.in. MyTalk is a non-clinical listening service. It is not therapy, not a clinic, and not an emergency service. Sessions start from ₹499 for 30 minutes. If someone is in danger, the emergency page is https://mytalk.in/pages/emergency.",
  "",
  "Index with one link per article: https://mytalk.in/llms.txt",
  "",
];

for (const post of blogs) {
  const url = "https://mytalk.in/pages/blog-details?slug=" + post.slug;
  full.push("# " + oneLine(post.title));
  full.push("");
  full.push("URL: " + url);
  full.push("Published: " + post.date);
  full.push("Category: " + oneLine(post.category));
  full.push("");
  if (post.excerpt) full.push(oneLine(post.excerpt));
  full.push("");
  for (const paragraph of post.content || []) {
    const text = contentToPlainText(paragraph).replace(/\s+/g, " ").trim();
    if (text) full.push(text);
    full.push("");
  }
  full.push("---");
  full.push("");
}

const fullPath = join(root, "llms-full.txt");
writeFileSync(fullPath, full.join("\n"));

function replaceMarked(file, marker, html) {
  const source = readFileSync(file, "utf8");
  const start = "<!-- " + marker + ":start -->";
  const end = "<!-- " + marker + ":end -->";
  const at = source.indexOf(start);
  const to = source.indexOf(end);
  if (at < 0 || to < at) throw new Error("Missing " + marker + " in " + file);
  const next = source.slice(0, at + start.length) + "\n" + html + "\n          " + source.slice(to);
  writeFileSync(file, next);
}

const linkMap = {
  home: "/",
  about: "/pages/about",
  how: "/pages/how-it-works",
  services: "/pages/services",
  advisors: "/pages/find-advisor",
  pricing: "/pages/pricing",
  testimonials: "/pages/testimonials",
  blog: "/pages/blog",
  faq: "/pages/faq",
  contact: "/pages/contact",
  book: "/pages/book-session",
  login: "/pages/login",
  register: "/pages/register",
  dashboard: "/pages/dashboard",
  admin: "/pages/admin",
  help: "/pages/help-center",
  support: "/pages/support",
  careers: "/pages/careers",
  become: "/pages/become-advisor",
  privacy: "/pages/privacy",
  terms: "/pages/terms",
  cookie: "/pages/cookie-policy",
  refund: "/pages/refund-policy",
  cancellation: "/pages/cancellation-policy",
  disclaimer: "/pages/disclaimer",
  community: "/pages/community-guidelines",
  conduct: "/pages/code-of-conduct",
  safety: "/pages/safety-policy",
  emergency: "/pages/emergency",
};

function chromeHtml(fileName) {
  let html = readFileSync(join(root, "partials", fileName), "utf8");
  html = html.replace(/<a\b[^>]*>/g, function (tag) {
    const key = (tag.match(/data-link="([^"]+)"/) || [])[1];
    if (!key || !linkMap[key]) return tag;
    if (/href="/.test(tag)) return tag.replace(/href="[^"]*"/, 'href="' + linkMap[key] + '"');
    return tag.replace("<a", '<a href="' + linkMap[key] + '"');
  });
  html = html.replace(/<img\b[^>]*data-brand="([^"]+)"[^>]*>/g, function (tag, file) {
    const src = 'src="/assets/brand/' + file + '"';
    if (/src="/.test(tag)) return tag.replace(/src="[^"]*"/, src);
    return tag.replace("<img", "<img " + src);
  });
  return html.trim();
}

function injectChrome(file, id, marker, inner) {
  const source = readFileSync(file, "utf8");
  const start = "<!-- " + marker + ":start -->";
  const end = "<!-- " + marker + ":end -->";
  const block = '<div id="' + id + '">' + start + "\n" + inner + "\n" + end + "</div>";
  const marked = new RegExp('<div id="' + id + '">' + start + "[\\s\\S]*?" + end + "</div>");
  if (marked.test(source)) {
    writeFileSync(file, source.replace(marked, block));
    return;
  }
  const empty = '<div id="' + id + '"></div>';
  if (!source.includes(empty)) throw new Error("Missing " + id + " in " + file);
  writeFileSync(file, source.replace(empty, block));
}

const ranked = advisors.slice().sort(function (a, b) {
  return (Number(a.rank) || 99) - (Number(b.rank) || 99);
});
const advisorList = ranked
  .map(function (person, index) {
    const rank = Number(person.rank) > 0 ? Number(person.rank) : index + 1;
    const tags = (person.specialties || [])
      .slice(0, 3)
      .map(function (tag) {
        return '<span class="tag">' + xml(tag) + "</span>";
      })
      .join("");
    return (
      '<article class="card advisor-card"><h3>' +
      xml(person.name) +
      "</h3><p>" +
      xml((person.languages || []).join(", ")) +
      " · " +
      xml(person.experience) +
      ' yrs experience · rank ' +
      rank +
      "</p>" +
      '<div class="advisor-card__tags">' +
      tags +
      "</div><p>" +
      xml(person.bio || "") +
      '</p><p class="price">₹' +
      xml(person.price || 499) +
      ' <small>for 30 min</small></p><p><a href="/pages/advisor-profile?id=' +
      xml(person.id) +
      '">Profile</a> · <a href="/pages/book-session?advisor=' +
      xml(person.id) +
      '">Book</a></p></article>'
    );
  })
  .join("\n");
const blogList = blogs
  .map(function (post) {
    return (
      '<a class="card blog-card" href="/pages/blog-details?slug=' +
      xml(post.slug) +
      '"><div class="blog-card__meta"><span class="tag">' +
      xml(post.category) +
      "</span><span>" +
      xml(post.date) +
      "</span></div><h3>" +
      xml(post.title) +
      "</h3><p>" +
      xml(post.excerpt || "") +
      "</p></a>"
    );
  })
  .join("\n");
replaceMarked(join(root, "pages", "find-advisor.html"), "crawler-list", advisorList);
replaceMarked(join(root, "pages", "blog.html"), "crawler-list", blogList);
replaceMarked(join(root, "index.html"), "crawler-home-advisors", ranked.slice(0, 3).map(function (person, index) {
  return advisorList.split("\n")[index];
}).join("\n"));

function storyCard(item) {
  return (
    '<article class="card testimonial"><p class="testimonial__quote">“' +
    xml(item.quote) +
    '”</p><div class="testimonial__author"><div><strong>' +
    xml(item.name) +
    "</strong><span>" +
    xml(item.role) +
    "</span></div></div></article>"
  );
}
replaceMarked(
  join(root, "pages", "testimonials.html"),
  "crawler-stories",
  testimonials.map(storyCard).join("\n")
);
replaceMarked(
  join(root, "index.html"),
  "crawler-home-stories",
  testimonials.slice(0, 3).map(storyCard).join("\n")
);
replaceMarked(
  join(root, "index.html"),
  "crawler-home-faq",
  faqs
    .slice(0, 6)
    .map(function (item) {
      return "<article><h3>" + xml(item.question) + "</h3><p>" + xml(item.answer) + "</p></article>";
    })
    .join("\n")
);

const pricingList = (pricing.plans || [])
  .map(function (plan) {
    const price = plan.price === null ? "Custom" : plan.price === 0 ? "Free" : "₹" + plan.price;
    const features = (plan.features || [])
      .map(function (feature) {
        return "<li>" + xml(feature) + "</li>";
      })
      .join("");
    const href = plan.id === "corporate" ? "/pages/contact" : "/pages/book-session?duration=" + encodeURIComponent(plan.id);
    const label = plan.id === "corporate" ? "Contact sales" : "Get started";
    return (
      '<article class="card pricing-card' +
      (plan.featured ? " pricing-card--featured" : "") +
      '"><h3>' +
      xml(plan.name) +
      '</h3><div class="price">' +
      xml(price) +
      " <small>/" +
      xml(plan.duration) +
      "</small></div><ul>" +
      features +
      '</ul><a class="btn ' +
      (plan.featured ? "btn--primary" : "btn--secondary") +
      '" href="' +
      href +
      '">' +
      label +
      "</a></article>"
    );
  })
  .join("\n");
replaceMarked(join(root, "pages", "pricing.html"), "crawler-pricing", pricingList);
replaceMarked(
  join(root, "pages", "pricing.html"),
  "crawler-payments",
  (pricing.paymentMethods || [])
    .map(function (method) {
      return "<span>" + xml(method) + "</span>";
    })
    .join("\n")
);

const bookingOptions = ['<option value="">Choose a listener</option>']
  .concat(
    ranked.map(function (person) {
      return '<option value="' + xml(person.id) + '">' + xml(person.name) + "</option>";
    })
  )
  .join("\n");
replaceMarked(join(root, "pages", "book-session.html"), "crawler-booking-advisors", bookingOptions);
replaceMarked(
  join(root, "pages", "book-session.html"),
  "crawler-durations",
  (pricing.plans || [])
    .map(function (plan) {
      return (
        '<label class="duration-option"><input type="radio" name="duration" value="' +
        xml(plan.id) +
        '" /> <span class="duration-option__mins">' +
        xml(plan.duration) +
        '</span> <span class="duration-option__price">₹' +
        xml(plan.price) +
        "</span></label>"
      );
    })
    .join("\n")
);

const headerChrome = chromeHtml("header.html");
const footerChrome = chromeHtml("footer.html");
const privatePages = new Set([
  "admin.html",
  "admin-user.html",
  "admin-advisor.html",
  "dashboard.html",
  "login.html",
  "google-callback.html",
]);
const htmlFiles = [join(root, "index.html")];
for (const name of readdirSync(join(root, "pages"))) {
  if (name.endsWith(".html") && !privatePages.has(name)) htmlFiles.push(join(root, "pages", name));
}
for (const file of htmlFiles) {
  injectChrome(file, "header-root", "crawler-header", headerChrome);
  injectChrome(file, "footer-root", "crawler-footer", footerChrome);
}

const today = blogs.filter(function (post) {
  return post.date === "2026-12-12" || post.date === "2026-12-11";
});
console.log(
  JSON.stringify({
    blogs: blogs.length,
    sitemapBlogUrls: blogXml.split("\n").length,
    todayOrNight: today.length,
    llmsLinks: links.split("\n").length,
    fullBytes: Buffer.byteLength(full.join("\n")),
  })
);
