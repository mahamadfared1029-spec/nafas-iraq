const DEFAULT_ALLOWED_ORIGINS = [
  'https://mahamadfared1029-spec.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function getAllowedOrigins(): Set<string> {
  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  const envOrigins = Deno.env.get('ALLOWED_ORIGINS') || '';
  for (const raw of envOrigins.split(',')) {
    const trimmed = raw.trim().replace(/\/+$/, '');
    if (trimmed) {
      allowed.add(trimmed);
    }
  }
  return allowed;
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = (req.headers.get('Origin') || '').trim().replace(/\/+$/, '');
  const allowed = getAllowedOrigins();
  const allowOrigin = origin && allowed.has(origin) ? origin : DEFAULT_ALLOWED_ORIGINS[0];

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-worker-secret',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Vary': 'Origin',
  };
}
