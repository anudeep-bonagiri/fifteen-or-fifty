// The captions as lines, with the speaker's answers in them. Plain functions, no page and no network.
//
// Words come in as finished pieces of sound, each with its start and end. A line runs to a full stop.
// The moment the speaker is asked about a line, that line is frozen: its words can no longer change, and anything
// heard later starts a new line. So an answer can never cover words it was not about, and never comes loose.
//
// Words are shown the moment they are heard, with no marks. The marks come with check(), when the second listener has
// answered for that piece of sound, or when it has failed to. They never move or remove a word. A mark can still change
// once, when the second listener hears the same sound again together with what came next, but not on a frozen line.
import { askMarks, lost } from './ask.ts';
import { marks, type Flag, type Word } from './risk.ts';

export type Line = {
  id: number;
  words: Word[];
  marks: Flag[]; // what is in doubt, and the numbers that can be tapped anyway
  said: Record<string, string>; // key of a mark -> what the speaker said
  frozen: boolean; // a card was opened on it, or the mic session it came from is over
  open: boolean; // the next words still belong to it
  again: boolean; // too noisy, and the speaker has said it again on a later line
};
export type Heard = { lines: Line[]; next: number };
export type Piece = { start: number; words: Word[] };

export const nothing: Heard = { lines: [], next: 1 };
const ENDS = /[.?!]$/;
// A word only the second listener heard stands in front of a printed word, so the two need different names.
export const keyOf = (m: Flag) => (m.span ? `${m.index}` : `+${m.index}`);
export const NOTHING = 'nothing there';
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
    if (!last || !last.open || last.frozen) lines.push((last = { id: next++, words: [], marks: [], said: {}, frozen: false, open: true, again: false }));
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
      return words.length === l.words.length ? l : { ...l, words, marks: l.marks.filter((m) => m.index + m.span <= words.length), open: !ENDS.test(words[words.length - 1]?.text ?? '') };
    })
    .filter((l) => l.words.length > 0 || l.marks.some((m) => m.kind === 'lost'));
  return add({ lines: kept, next: h.next }, fresh);
}

// The first listener showed words while it was listening and then dropped every one of them. The place gets one mark,
// however often that happens in a row.
export function lose(h: Heard): Heard {
  const last = h.lines[h.lines.length - 1];
  if (!last || !last.open || last.frozen) {
    if (last && !last.frozen && !last.words.length) return h;
    return { lines: [...h.lines, { id: h.next, words: [], marks: [lost(0)], said: {}, frozen: false, open: false, again: false }], next: h.next + 1 };
  }
  const mark = lost(last.words.length);
  return last.marks.some((m) => keyOf(m) === keyOf(mark)) ? h : change(h, last.id, (l) => ({ ...l, marks: [...l.marks, mark] }));
}

// The marks for words that are already on the page. second: what the second listener heard in the same sound,
// or null when there is no second listener, and then the one-line rule in lib/risk.ts decides.
// upTo: how many of the words get marks. The ones after that were already judged by a newer answer.
// judge: the rule. The scoreboard puts an older one here, to compare.
export type Judge = (first: Word[], second: Word[]) => Flag[];
export function check(h: Heard, words: Word[], second: Word[] | null, upTo = words.length, judge: Judge = askMarks): Heard {
  const found = (second ? judge(words, second) : marks(words)).filter((m) => m.index < upTo || upTo === words.length);
  const judged = new Set(words.slice(0, upTo));
  return {
    ...h,
    lines: h.lines.map((l) => {
      // On a line nobody was asked about, older marks on these words make way.
      const under = (m: Flag) => (m.span ? l.words.slice(m.index, m.index + m.span) : [l.words[Math.min(m.index, l.words.length - 1)]]);
      const old = l.frozen ? l.marks : l.marks.filter((m) => m.kind === 'lost' || !under(m).every((w) => judged.has(w)));
      const extra: Flag[] = [];
      for (const m of found) {
        // The word it stands on, or stands before. After the last word it hangs on to that one.
        const last = m.span === 0 && m.index === words.length;
        const at = l.words.indexOf(words[last ? m.index - 1 : m.index]) + (last ? 1 : 0);
        if (at < (last ? 1 : 0)) continue;
        const span = Math.min(m.span, l.words.length - at);
        const clash = old.some((x) => keyOf(x) === keyOf({ ...m, index: at }) || (x.index < at + span && at < x.index + x.span));
        if (!clash) extra.push({ ...m, index: at, span });
      }
      return extra.length || old.length < l.marks.length ? { ...l, marks: [...old, ...extra].sort((a, b) => a.index - b.index || a.span - b.span) } : l;
    }),
  };
}

// Words that are all there from the start: a saved clip, with what the second listener heard, or typed text.
export const fromWords = (words: Word[], second: Word[] | null = null): Heard => check(add(nothing, words), words, second);

// A whole recording, the way the page takes it in: piece by piece, each one followed by the second listener's answer to it.
// The scoreboard runs this, so what it counts is what the page would show. again: one answer for each piece that has words.
export function replay(got: { words: Word[]; lost: boolean }[], again: { from: number; words: Word[] | null }[], judge: Judge = askMarks): Heard {
  let h = nothing;
  const kept: Word[][] = [];
  for (const p of got) {
    if (p.words.length) {
      h = hear(h, { start: p.words[0].start ?? 0, words: p.words });
      kept.push(p.words);
      const answer = again[kept.length - 1];
      const words = answer.words ? kept.slice(answer.from).flat() : p.words;
      h = check(h, words, answer.words, words.length, judge);
    } else if (p.lost) h = lose(h);
  }
  return h;
}

// A card is open on this line. Whatever is said from now on starts a new line, also when a later line was still open.
export const freeze = (h: Heard, id: number): Heard => ({ ...h, lines: h.lines.map((l) => ({ ...l, open: false, frozen: l.frozen || l.id === id })) });
// What the speaker said, or null to take the answer back.
export function answer(h: Heard, id: number, key: string, said: string | null): Heard {
  return change(h, id, (l) => {
    const { [key]: _, ...rest } = l.said;
    return { ...l, frozen: true, said: said === null ? rest : { ...l.said, [key]: said } };
  });
}
export const saidAgain = (h: Heard, id: number, again: boolean): Heard => change(h, id, (l) => ({ ...l, frozen: true, again }));
// The mic is starting again. Everything on the page stays, and the clock of the new session starts after it.
export const settle = (h: Heard): Heard => ({ ...h, lines: h.lines.map((l) => ({ ...l, frozen: true })) });

export const BLANK = '\u0000';
// The words around the one in question, with a blank in its place: "from day? ___ and you". Another word in doubt keeps
// its question mark, and a number in doubt shows as "?" alone, so the card never hands the speaker a wrong number.
// An answered word shows its answer.
export function around(line: Line, at: Flag, reach = 4): string[] {
  const out: string[] = [];
  let here = 0;
  for (let i = 0; i <= line.words.length; i++) {
    for (const m of line.marks.filter((f) => f.index === i && f.span === 0)) {
      const said = line.said[keyOf(m)];
      if (keyOf(m) === keyOf(at)) { here = out.length; out.push(BLANK); } else if (said && said !== NOTHING) out.push(said);
    }
    if (i === line.words.length) break;
    const m = line.marks.find((f) => f.index === i && f.span > 0);
    if (!m) { out.push(line.words[i].text); continue; }
    const printed = line.words.slice(i, i + m.span).map((w) => w.text).join(' ');
    if (keyOf(m) === keyOf(at)) { here = out.length; out.push(BLANK); }
    else if (line.said[keyOf(m)] !== undefined) out.push(line.said[keyOf(m)]);
    else if (m.ask) out.push(['number', 'time', 'dose'].includes(m.kind) ? '?' : `${printed.replace(/[.,?!;:]+$/, '')}?`);
    else out.push(printed);
    i += m.span - 1;
  }
  const from = Math.max(0, here - reach);
  const to = Math.min(out.length, here + reach + 1);
  return [...(from > 0 ? ['...'] : []), ...out.slice(from, to), ...(to < out.length ? ['...'] : [])];
}
