/**
 * Article and advisor URLs must be answered before the static template.
 * The template's canonical omits the slug, which makes Google treat every article as a copy.
 */
export const config = {
  matcher: ["/pages/blog-details", "/pages/advisor-profile"],
};

export default async function middleware(request) {
  const incoming = new URL(request.url);
  const dest = new URL("/api/render-page", request.url);
  incoming.searchParams.forEach(function (value, key) {
    dest.searchParams.append(key, value);
  });
  dest.searchParams.set("page", incoming.pathname);
  return fetch(dest.toString(), { headers: { accept: "text/html" } });
}
