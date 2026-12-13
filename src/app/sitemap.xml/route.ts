// /sitemap.xml — the pages anyone can open without an account. The rest of RefCheck is behind sign-in.
const PAGINAS = ["/", "/docs", "/about", "/contact", "/privacy", "/terms", "/login", "/llms.txt"];
// Bump on each release that changes these pages.
const PUBLICADO = "2026-12-13";

export function GET(request: Request) {
  const origen = new URL(request.url).origin;
  const urls = PAGINAS.map((p) => `  <url><loc>${origen}${p}</loc><lastmod>${PUBLICADO}</lastmod></url>`).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
