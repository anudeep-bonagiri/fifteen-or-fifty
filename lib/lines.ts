// The captions as lines, with the speaker's answers in them. Plain functions, no page and no network.
//
// Words come in as finished pieces of sound, each with its start and end. A line runs to a full stop.
// The moment the speaker is asked about a line, that line is frozen: its words can no longer change, and anything
// heard later starts a new line. So an answer can never cover words it was not about, and never comes loose.
import type { Flag, Word } from './risk.ts';

export type Line = {
  id: number;
  words: Word[];
  said: Record<number, string>; // word position of a mark -> what the speaker said
  frozen: boolean; // a card was opened on it, or the mic session it came from is over
  open: boolean; // the next words still belong to it
  again: boolean; // too noisy, and the speaker has said it again on a later line
};
export type Heard = { lines: Line[]; next: number };
export type Piece = { start: number; words: Word[] };

export const nothing: Heard = { lines: [], next: 1 };
const ENDS = /[.?!]$/;
const middle = (w: Word) => ((w.start ?? 0) + (w.end ?? 0)) / 2;
const endOf = (line: Line) => line.words[line.words.length - 1]?.end ?? 0;
const change = (h: Heard, id: number, to: (line: Line) => Line): Heard => ({ ...h, lines: h.lines.map((l) => (l.id === id ? to(l) : l)) });

// The sound up to here has been asked about and is settled.
export const settledTo = (h: Heard) => Math.max(0, ...h.lines.filter((l) => l.frozen).map(endOf));
export const lastEnd = (h: Heard) => Math.max(0, ...h.lines.map(endOf));

function add(h: Heard, words: Word[]): Heard {
  const lines = [...h.lines];
  let next = h.next;
  for (const w of words) {
    let last = lines[lines.length - 1];
    if (!last || !last.open || last.frozen) lines.push((last = { id: next++, words: [], said: {}, frozen: false, open: true, again: false }));
    lines[lines.length - 1] = { ...last, words: [...last.words, w], open: !ENDS.test(w.text) };
  }
  return { lines, next };
}

// A finished piece of sound. When it goes over sound already shown, it replaces the words there,
// except in a frozen line: those stay, and only what comes after them is new.
export function hear(h: Heard, piece: Piece): Heard {
  const settled = settledTo(h);
  const fresh = piece.words.filter((w) => middle(w) >= settled);
  const from = Math.max(piece.start, settled);
  const kept = h.lines
    .map((l) => {
      if (l.frozen || endOf(l) <= from) return l;
      const words = l.words.filter((w) => middle(w) < from);
      return words.length === l.words.length ? l : { ...l, words, open: !ENDS.test(words[words.length - 1]?.text ?? '') };
    })
    .filter((l) => l.words.length > 0);
  return add({ lines: kept, next: h.next }, fresh);
}

// Words with no timings, from a saved clip or the typed box.
export const fromWords = (words: Word[]): Heard => add(nothing, words);

// A card is open on this line.
export const freeze = (h: Heard, id: number): Heard => change(h, id, (l) => (l.frozen ? l : { ...l, frozen: true }));
// What the speaker said, or null to take the answer back.
export function answer(h: Heard, id: number, at: number, said: string | null): Heard {
  return change(h, id, (l) => {
    const { [at]: _, ...rest } = l.said;
    return { ...l, frozen: true, said: said === null ? rest : { ...l.said, [at]: said } };
  });
}
export const saidAgain = (h: Heard, id: number, again: boolean): Heard => change(h, id, (l) => ({ ...l, frozen: true, again }));
// The mic is starting again. Everything on the page stays, and the clock of the new session starts after it.
export const settle = (h: Heard): Heard => ({ ...h, lines: h.lines.map((l) => ({ ...l, frozen: true })) });

export const BLANK = '\u0000';
// The words around the one in question, with a blank in its place: "from day? ___ and you". Another word in doubt keeps
// its question mark, and a number in doubt shows as "?" alone, so the card never hands the speaker a wrong number.
// An answered word shows its answer.
export function around(line: Line, marks: Flag[], at: Flag, reach = 4): string[] {
  const out: string[] = [];
  let here = 0;
  for (let i = 0; i < line.words.length; i++) {
    const m = marks.find((f) => f.index === i);
    if (m && m.index === at.index) { here = out.length; out.push(BLANK); }
    else if (m && line.said[i] !== undefined) out.push(line.said[i]);
    else if (m?.ask) out.push(m.options.length ? '?' : `${line.words.slice(i, i + m.span).map((w) => w.text).join(' ').replace(/[.,?!;:]+$/, '')}?`);
    else { out.push(line.words[i].text); continue; }
    i += m.span - 1;
  }
  const from = Math.max(0, here - reach);
  const to = Math.min(out.length, here + reach + 1);
  return [...(from > 0 ? ['...'] : []), ...out.slice(from, to), ...(to < out.length ? ['...'] : [])];
}
