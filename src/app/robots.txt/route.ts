// /robots.txt — crawl rules and the AI policy: search and agents acting for a user may read the site,
// training crawlers may not. Served as a route (not app/robots.ts) because Content-Signal isn't in MetadataRoute.Robots.
export function GET(request: Request) {
  const origen = new URL(request.url).origin;
  const texto = `User-agent: OAI-SearchBot
User-agent: Claude-SearchBot
User-agent: PerplexityBot
User-agent: ChatGPT-User
User-agent: Claude-User
User-agent: Perplexity-User
Allow: /

User-agent: GPTBot
User-agent: ClaudeBot
User-agent: Google-Extended
Disallow: /

User-agent: *
Content-Signal: search=yes, ai-input=yes, ai-train=no
Allow: /

Sitemap: ${origen}/sitemap.xml
`;
  return new Response(texto, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
