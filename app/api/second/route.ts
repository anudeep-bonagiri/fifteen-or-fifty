// The second listener. The page sends one finished piece of sound with the one before it, as a WAV, and gets back what
// Whisper large heard in it.
// The key stays here, and nothing is kept.
import { makeLimiter, overLimit } from '../../../lib/limit';

export const dynamic = 'force-dynamic';
export const maxDuration = 10;
const MAX_BYTES = 1_500_000; // 15 seconds at 48 kHz, 16-bit
const soon = makeLimiter(150);
const today = makeLimiter(600, 24 * 60 * 60 * 1000);
const allowed = (who: string) => soon(who) && today(who);

export async function POST(req: Request) {
  const key = (process.env.DEEPGRAM_API_KEY ?? '').trim();
  if (!key) return Response.json({ error: 'not connected' }, { status: 503 });
  if (overLimit(allowed, req)) return Response.json({ error: 'too many pieces from this network, try again later' }, { status: 429 });
  const sound = await req.arrayBuffer();
  if (sound.byteLength < 100 || sound.byteLength > MAX_BYTES) return Response.json({ error: 'one piece is at most 15 seconds' }, { status: 413 });
  try {
    const res = await fetch('https://api.deepgram.com/v1/listen?model=whisper-large&language=en&smart_format=true', {
      method: 'POST',
      headers: { Authorization: `Token ${key}`, 'Content-Type': 'audio/wav' },
      body: sound,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return Response.json({ error: 'the second listener did not answer' }, { status: 502 });
    const words = (await res.json()).results?.channels?.[0]?.alternatives?.[0]?.words ?? [];
    return Response.json({ words: words.map((w: { word: string; punctuated_word?: string; start: number; end: number }) => ({ text: w.punctuated_word ?? w.word, start: w.start, end: w.end })) });
  } catch {
    return Response.json({ error: 'the second listener took too long' }, { status: 504 });
  }
}
