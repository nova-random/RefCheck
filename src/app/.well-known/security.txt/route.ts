// /.well-known/security.txt (RFC 9116) — where to report a vulnerability. Renew Expires before it passes.
export function GET(request: Request) {
  const origen = new URL(request.url).origin;
  const texto = `Contact: https://github.com/nova-random/random/security/advisories/new
Expires: 2027-12-31T23:59:59Z
Preferred-Languages: en, es
Canonical: ${origen}/.well-known/security.txt
`;
  return new Response(texto, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
