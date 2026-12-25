// The last sound from the mic, kept in memory for a moment so one finished piece can be cut out and heard again.
export const PAD = 0.3; // seconds of sound sent on each side, so a word at the edge is not cut in half

export class Tape {
  rate: number;
  chunks: { at: number; data: Int16Array }[] = []; // at: samples since the session began
  length = 0;
  constructor(rate: number) { this.rate = rate; }

  add(data: Int16Array, keep = 40): void {
    this.chunks.push({ at: this.length, data });
    this.length += data.length;
    while (this.chunks.length && this.length - this.chunks[0].at > keep * this.rate) this.chunks.shift();
  }

  // The sound between two moments, as a 16-bit mono WAV. from is where it really starts, which can be later than asked.
  cut(start: number, end: number): { wav: ArrayBuffer; from: number } {
    const first = Math.max(this.chunks[0]?.at ?? 0, Math.floor(Math.max(0, start) * this.rate));
    const last = Math.max(first, Math.min(this.length, Math.ceil(end * this.rate)));
    const out = new DataView(new ArrayBuffer(44 + (last - first) * 2));
    const text = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
    text(0, 'RIFF'); out.setUint32(4, 36 + (last - first) * 2, true); text(8, 'WAVEfmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
    out.setUint32(24, this.rate, true); out.setUint32(28, this.rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
    text(36, 'data'); out.setUint32(40, (last - first) * 2, true);
    for (const { at, data } of this.chunks) {
      for (let i = Math.max(0, first - at); i < data.length && at + i < last; i++) out.setInt16(44 + (at + i - first) * 2, data[i], true);
    }
    return { wav: out.buffer as ArrayBuffer, from: first / this.rate };
  }
}
