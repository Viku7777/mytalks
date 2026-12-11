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
  const rendered = await fetch(dest.toString(), { headers: { accept: "text/html" } });
  const body = await rendered.arrayBuffer();
  const headers = new Headers(rendered.headers);
  const bytes = new Uint8Array(body);
  // fetch() may decode the function body and still leave Content-Encoding: br.
  // Chrome then reports ERR_CONTENT_DECODING_FAILED and the article never opens.
  // Only strip the header once the bytes are real HTML (or an empty redirect).
  if (bytes.length === 0 || bytes[0] === 0x3c) {
    headers.delete("content-encoding");
    headers.delete("content-length");
  }
  return new Response(body, {
    status: rendered.status,
    statusText: rendered.statusText,
    headers: headers,
  });
}
