import type { APIRoute } from 'astro';
import { getEntry } from 'astro:content';

const MASK = 'laion-nonprofit-verification-v1';

function maskPayload(raw: string): string {
  const bytes = new TextEncoder().encode(raw);
  const key = new TextEncoder().encode(MASK);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ^ key[i % key.length]);
  }
  return btoa(binary);
}

export const GET: APIRoute = async () => {
  const page = await getEntry('pages', 'donations');
  if (!page) {
    return new Response(JSON.stringify({ error: 'Missing donations content' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  const { name, iban, bic, bank, qrImage } = page.data;
  const displayIban = iban?.replace(/(.{4})(?=.)/g, '$1 ');
  const payload = JSON.stringify({
    name: name ?? 'LAION e.V.',
    iban: displayIban ?? '',
    bic: bic ?? '',
    bank: bank ?? '',
    qrImage: qrImage ?? '',
  });
  return new Response(JSON.stringify({ v: 1, d: maskPayload(payload) }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
