// Mints a short-lived Deepgram token so the key never reaches the browser.
// GET tells the page whether a key is set. POST mints a token.
export const dynamic = 'force-dynamic';

const key = () => (process.env.DEEPGRAM_API_KEY ?? '').trim();

export async function GET() {
  return Response.json({ connected: key() !== '' });
}

export async function POST() {
  if (!key()) return Response.json({ error: 'not connected' }, { status: 503 });
  const res = await fetch('https://api.deepgram.com/v1/auth/grant', {
    method: 'POST',
    headers: { Authorization: `Token ${key()}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) return Response.json({ error: 'the speech service refused the key' }, { status: 502 });
  const { access_token, expires_in } = await res.json();
  return Response.json({ access_token, expires_in });
}
