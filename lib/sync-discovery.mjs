import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const blogs = JSON.parse(readFileSync(join(root, "data", "blogs.json"), "utf8"));
const advisors = JSON.parse(readFileSync(join(root, "data", "advisors.json"), "utf8"));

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
    const text = String(paragraph).replace(/\s+/g, " ").trim();
    if (text) full.push(text);
    full.push("");
  }
  full.push("---");
  full.push("");
}

const fullPath = join(root, "llms-full.txt");
writeFileSync(fullPath, full.join("\n"));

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
