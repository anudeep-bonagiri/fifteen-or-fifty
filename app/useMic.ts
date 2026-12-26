'use client';
// Live captions from the visitor's mic. The sound goes from the browser straight to Deepgram's listen socket,
// opened with a short-lived token from /api/token (the same call that passed in spike/spike.mjs).
// Each finished piece of sound also goes to a second listener, through /api/second, with the piece before it. The words
// never wait for it.
// Nothing is stored: the lines and answers live in this page's memory and go when it closes.
import { useCallback, useEffect, useRef, useState } from 'react';
import { windowFrom } from '../lib/ask.ts';
import { answer, check, freeze, hear, lastEnd, lose, nothing, saidAgain, settle, settledTo, type Heard } from '../lib/lines.ts';
import type { Word } from '../lib/risk.ts';
import { PAD, Tape } from '../lib/wav.ts';

export type MicState = 'off' | 'asking' | 'connecting' | 'listening';
// Why the mic is off, when it is off for a reason worth saying.
export type MicNote = 'refused' | 'nomic' | 'notoken' | 'limit' | 'closed' | 'timeout' | 'hidden' | 'stopped';
export const MIC_SECONDS = 300;
export const WARN_SECONDS = 30; // from here on the page offers to go on

// Runs on the audio thread. Turns mic sound into 16-bit samples and hands them over about ten times a second.
// Kept as text and loaded from memory, so it works wherever the page is served from.
const PCM_WORKLET = `
class Pcm extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(Math.round(sampleRate / 10)); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.buffer.slice(0)); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('pcm', Pcm);`;

type Session = { stream?: MediaStream; ctx?: AudioContext; ws?: WebSocket; timers: number[] };
// What the second listener heard between two moments, or null when it did not answer. Words in the padding belong to the
// sound on either side.
async function hearAgain(tape: Tape, start: number, end: number): Promise<Word[] | null> {
  const { wav, from } = tape.cut(start - PAD, end + PAD);
  try {
    const res = await fetch('/api/second', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const { words } = (await res.json()) as { words: { text: string; start: number; end: number }[] };
    return words.filter((w) => { const at = from + (w.start + w.end) / 2; return at >= start && at <= end; });
  } catch {
    return null;
  }
}

type DgWord = { word: string; punctuated_word?: string; confidence: number; start: number; end: number };

export function useMic() {
  const [state, setState] = useState<MicState>('off');
  const [note, setNote] = useState<MicNote | null>(null);
  const [heard, setHeard] = useState<Heard>(nothing);
  const [interim, setInterim] = useState<Word[]>([]);
  const [left, setLeft] = useState(MIC_SECONDS);
  const [second, setSecond] = useState(true); // the second listener answered the last time it was asked
  const [more, setMore] = useState<'no' | 'asking' | 'refused'>('no'); // asking the server for more time
  const live = useRef<Session | null>(null);
  const until = useRef(0); // when the mic turns itself off
  const now = useRef(heard); // the lines as they are, for the socket
  now.current = heard;

  // Releases the mic and closes the socket. Safe to call twice.
  const stop = useCallback((why: MicNote | null = 'stopped') => {
    const s = live.current;
    if (!s) return;
    live.current = null;
    s.timers.forEach((t) => window.clearTimeout(t));
    s.stream?.getTracks().forEach((t) => t.stop());
    void s.ctx?.close().catch(() => {});
    if (s.ws) {
      s.ws.onclose = s.ws.onerror = s.ws.onmessage = null;
      if (s.ws.readyState === WebSocket.OPEN) s.ws.send(JSON.stringify({ type: 'CloseStream' }));
      s.ws.close();
    }
    setInterim([]);
    setState('off');
    setNote(why);
  }, []);

  const start = useCallback(async () => {
    if (live.current) return;
    const s: Session = { timers: [] };
    live.current = s;
    const mine = () => live.current === s;
    setNote(null);
    setInterim([]);
    setLeft(MIC_SECONDS);
    setMore('no');
    // Lines and answers from before stay. Their sound is over, so nothing new can land in them.
    setHeard(settle);
    const base = lastEnd(now.current);
    setState('asking');

    if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) return stop('nomic');
    // Made inside the press, so the browser lets it run. 16 kHz is what the test clips used; a browser may pick its own rate.
    try {
      s.ctx = new AudioContext({ sampleRate: 16000 });
    } catch {
      s.ctx = new AudioContext();
    }
    try {
      s.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : '';
      return mine() ? stop(name === 'NotAllowedError' || name === 'SecurityError' ? 'refused' : 'nomic') : undefined;
    }
    if (!mine()) return s.stream.getTracks().forEach((t) => t.stop());
    setState('connecting');

    const tape = new Tape(s.ctx.sampleRate);
    const pieces: { start: number; seconds: number; words: Word[] }[] = []; // the finished ones that have words
    const answered: number[] = []; // for each piece the second listener has answered on: the first piece it heard then
    let drafted = false; // words were shown since the last finished piece
    const send = (sound: ArrayBuffer) => { s.ws?.send(sound); tape.add(new Int16Array(sound)); };
    // Sound heard while the socket is still opening is held for a few seconds, so the first words are not lost.
    const held: ArrayBuffer[] = [];
    try {
      const code = URL.createObjectURL(new Blob([PCM_WORKLET], { type: 'application/javascript' }));
      await s.ctx.audioWorklet.addModule(code).finally(() => URL.revokeObjectURL(code));
      if (!mine()) return;
      const node = new AudioWorkletNode(s.ctx, 'pcm');
      node.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
        if (s.ws?.readyState === WebSocket.OPEN) send(ev.data);
        else if (held.length < 50) held.push(ev.data);
      };
      s.ctx.createMediaStreamSource(s.stream).connect(node);
      void s.ctx.resume();
    } catch {
      return mine() ? stop('nomic') : undefined;
    }

    // The token lasts 30 seconds, so it is asked for only now, right before the socket opens.
    let token = '';
    try {
      const res = await fetch('/api/token', { method: 'POST' });
      if (!mine()) return;
      if (res.status === 429) return stop('limit');
      if (!res.ok) return stop('notoken');
      token = (await res.json()).access_token ?? '';
    } catch {
      return mine() ? stop('notoken') : undefined;
    }
    if (!mine()) return;
    if (!token) return stop('notoken');

    const url = 'wss://api.deepgram.com/v1/listen?model=nova-3&language=en&encoding=linear16'
      + `&sample_rate=${s.ctx.sampleRate}&interim_results=true&smart_format=true`;
    const ws = new WebSocket(url, ['bearer', token]);
    ws.binaryType = 'arraybuffer';
    s.ws = ws;
    ws.onopen = () => {
      if (!mine()) return;
      held.splice(0).forEach(send);
      setState('listening');
      until.current = Date.now() + MIC_SECONDS * 1000;
      const tick = () => {
        if (!mine()) return;
        const secs = Math.ceil((until.current - Date.now()) / 1000);
        if (secs <= 0) return stop('timeout');
        setLeft(secs);
        s.timers.push(window.setTimeout(tick, 250));
      };
      tick();
    };
    ws.onmessage = (ev) => {
      if (!mine() || typeof ev.data !== 'string') return;
      const msg = JSON.parse(ev.data);
      if (msg.type !== 'Results') return;
      const got: Word[] = ((msg.channel?.alternatives?.[0]?.words ?? []) as DgWord[])
        .map((w) => ({ text: w.punctuated_word ?? w.word, confidence: w.confidence, start: base + w.start, end: base + w.end }));
      // Only final words are kept and flagged, so a flag does not come and go.
      if (msg.is_final) {
        if (got.length) {
          setHeard((h) => hear(h, { start: base + (msg.start ?? 0), words: got }));
          // The words are on the page. Their marks come when the second listener has answered. It hears this piece together
          // with the one before it, so the marks on that one can still change.
          const k = pieces.push({ start: msg.start ?? 0, seconds: msg.duration ?? 0, words: got }) - 1;
          const from = windowFrom(pieces, k);
          const both = pieces.slice(from, k + 1).flatMap((p) => p.words);
          void hearAgain(tape, pieces[from].start, pieces[k].start + pieces[k].seconds).then((again) => {
            setSecond(again !== null);
            // An answer that comes in after a newer one only counts for the words the newer one did not cover.
            const late = answered[k + 1] === k;
            if (again) answered[k] = from;
            if (again) setHeard((h) => check(h, both, again, late ? both.length - got.length : both.length));
            else if (!late) setHeard((h) => check(h, got, null));
          });
        } else if (drafted) setHeard(lose);
        drafted = false;
        setInterim([]);
      } else {
        if (got.length) drafted = true;
        setInterim(got.filter((w) => (w.end ?? 0) > settledTo(now.current)));
      }
    };
    ws.onerror = () => mine() && stop('closed');
    ws.onclose = () => mine() && stop('closed');
  }, [stop]);

  useEffect(() => {
    const onHide = () => document.hidden && stop('hidden');
    const onLeave = () => stop('hidden');
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onLeave);
      stop(null);
    };
  }, [stop]);

  // Five more minutes on the same mic, with no gap in the captions. The server counts it like a new start,
  // so the limit per visitor holds.
  const goOn = useCallback(async () => {
    const s = live.current;
    if (!s) return;
    setMore('asking');
    const ok = await fetch('/api/token', { method: 'POST' }).then((r) => r.ok, () => false);
    if (live.current !== s) return;
    if (ok) until.current = Date.now() + MIC_SECONDS * 1000;
    setMore(ok ? 'no' : 'refused');
  }, []);

  return {
    state, note, heard, interim, left, more, second, start, stop, goOn,
    clear: useCallback(() => setHeard(nothing), []),
    freeze: useCallback((id: number) => setHeard((h) => freeze(h, id)), []),
    answer: useCallback((id: number, key: string, said: string | null) => setHeard((h) => answer(h, id, key, said)), []),
    again: useCallback((id: number, yes: boolean) => setHeard((h) => saidAgain(h, id, yes)), []),
  };
}
