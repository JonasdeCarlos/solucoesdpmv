import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { requireInternalUser } from './internalAuth.ts';

Deno.test('Ponto-only session can use OCR but not other internal AI functions', async () => {
  const previousFetch = globalThis.fetch;
  const previousUrl = Deno.env.get('SUPABASE_URL');
  const previousKey = Deno.env.get('SUPABASE_ANON_KEY');
  Deno.env.set('SUPABASE_URL', 'http://localhost:54321');
  Deno.env.set('SUPABASE_ANON_KEY', 'test-key');
  globalThis.fetch = async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const body = url.pathname.includes('/auth/v1/user')
      ? { id: '11111111-1111-1111-1111-111111111111', aud: 'authenticated' }
      : (url.searchParams.get('role')?.includes('ponto') ? [{ role: 'ponto' }] : []);
    return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const req = new Request('http://localhost', { headers: { Authorization: 'Bearer test-session' } });
    assertEquals(await requireInternalUser(req, {}, 'ponto'), null);
    assertEquals((await requireInternalUser(req, {}))?.status, 403);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) Deno.env.delete('SUPABASE_URL'); else Deno.env.set('SUPABASE_URL', previousUrl);
    if (previousKey === undefined) Deno.env.delete('SUPABASE_ANON_KEY'); else Deno.env.set('SUPABASE_ANON_KEY', previousKey);
  }
});