// The second listener. Another recogniser hears the same sound, and a word is in doubt when the two disagree.
// Plain functions: no page, no network. The caption stays the first listener's. The second one only raises doubt
// and offers its own reading as a choice.
//
// THE RULE. A word of the caption is in doubt when:
// 1. it is a number, a clock time, a unit, or can / can't, and the second listener did not hear the same, or
// 2. the second listener heard one of those where the caption has another word, or no word at all, or
// 3. it is any other word that the second listener did not hear and that scored under 0.6.
// When 3 or more words of a line, and at least half of it, are doubted by point 3, the line gets one flag: too noisy.
// When the second listener heard nothing, the one-line rule in lib/risk.ts is used instead.
import { canon, lineUp } from './score.ts';
import { clean, marks, MAX_OPTIONS, SENTENCE_END, tag, unitOf, type Flag, type Kind, type Word } from './risk.ts';
import { SOUNDALIKE } from './soundalike.ts';

export const UNBACKED = 0.6;
export const NOISY_COUNT = 3;
export const NOISY_SHARE = 1 / 2;

const ORDINAL: Record<string, string> = { '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth' };
const UNIT_NEXT = /^(mg|mcg|g|kg|ml|milli|micro|gram|kilo|liter|unit|percent)/;
// Recognisers spell the same sound in different ways. "9.30" is a time unless a unit follows it, and "1st" is "first".
export function tidy(words: Word[]): Word[] {
  return words.map((w, i) => {
    const t = clean(w.text);
    const time = /^(\d{1,2})\.(\d{2})$/.exec(t);
    if (time && !w.text.includes('$') && Number(time[1]) >= 1 && Number(time[1]) <= 12 && Number(time[2]) < 60 && !UNIT_NEXT.test(clean(words[i + 1]?.text ?? ''))) {
      return { ...w, text: `${time[1]}:${time[2]}` };
    }
    return ORDINAL[t] ? { ...w, text: ORDINAL[t] } : w;
  });
}

// from, to: the words it came from. A run of numbers is one piece, so "12 40", "12:40" and "1240" are the same.
export type Token = { tok: string; from: number; to: number; number: boolean };
export function pieces(words: Word[]): Token[] {
  const got = canon(words.map((w) => w.text));
  const out: Token[] = [];
  got.forEach((g, k) => {
    // canon says where a piece starts. It ends where the next one starts.
    const to = Math.max(g.at, (got[k + 1]?.at ?? words.length) - 1);
    const number = /^\d/.test(g.tok);
    const last = out[out.length - 1];
    if (number && last?.number) { last.tok += g.tok; last.to = to; } else out.push({ tok: g.tok, from: g.at, to, number });
  });
  return out;
}

export type Pair = { a: Token | null; b: Token | null };
// The two readings side by side, in order. A null is a word only one of them heard.
export function sideBySide(first: Word[], second: Word[]): Pair[] {
  const a = pieces(first);
  const b = pieces(second);
  const to = lineUp(a.map((x) => x.tok), b.map((x) => x.tok));
  const out: Pair[] = [];
  let j = 0;
  a.forEach((x, i) => {
    if (to[i] >= 0) { while (j < to[i]) out.push({ a: null, b: b[j++] }); j = to[i] + 1; }
    out.push({ a: x, b: to[i] >= 0 ? b[to[i]] : null });
  });
  while (j < b.length) out.push({ a: null, b: b[j++] });
  return out;
}

export const risky = (x: Token | null) => x !== null && (x.number || unitOf(x.tok) !== null || x.tok === 'can' || x.tok === "can't");
// is / isn't, and the like: one word apart in sound and the opposite in meaning
export const opposite = (x: string, y: string) => SOUNDALIKE[x]?.group === 'negation' && SOUNDALIKE[x].partners.some((p) => p.word === y);
export const bare = (words: Word[]) => words.map((w) => w.text).join(' ').replace(/[.,?!;:]+$/, '');
export const asTime = (s: string) => (/^(1[0-2]|[1-9])[0-5]\d$/.test(s) ? `${s.slice(0, -2)}:${s.slice(-2)}` : s);

// The amber flags, from both readings.
export function doubt(first: Word[], heard: Word[]): Flag[] {
  if (!heard.length || !first.length) return tag(first);
  const second = tidy(heard);
  const pairs = sideBySide(first, second);
  const mine = marks(first);
  const theirs = marks(second);
  // How a piece is shown on a button: 8:50 for "eight fifty", $13 with its sign, a plain word as it was printed.
  const show = (words: Word[], found: Flag[], x: Token) => {
    if (!x.number && unitOf(x.tok)) return x.tok;
    const m = found.find((f) => f.index === x.from && f.span === x.to - x.from + 1);
    return m?.options[0] ?? bare(words.slice(x.from, x.to + 1));
  };
  const lowest = (x: Token) => Math.min(...first.slice(x.from, x.to + 1).map((w) => w.confidence ?? 0));

  let out: Flag[] = [];
  const unbacked = new Set<number>(); // caption words doubted by point 3
  let at = 0; // where a word only the second listener heard would stand
  for (let k = 0; k < pairs.length; k++) {
    const { a, b } = pairs[k];
    if (!a) {
      // Everything only the second listener heard here, cut down to the part that matters.
      let end = k;
      while (pairs[end + 1] && !pairs[end + 1].a) end++;
      const run = pairs.slice(k, end + 1).map((p) => p.b!).filter(risky);
      k = end;
      if (!run.length) continue;
      const span = [run[0].from, run[run.length - 1].to];
      out.push({ index: at, span: 0, kind: 'missing', options: [run.length === 1 ? show(second, theirs, run[0]) : bare(second.slice(span[0], span[1] + 1))], ask: true, adds: span[1] - span[0] + 1 });
      continue;
    }
    at = a.to + 1;
    if (b?.tok === a.tok) continue;
    const span = a.to - a.from + 1;
    if (risky(a) || risky(b) || (b && opposite(a.tok, b.tok))) {
      const m = mine.find((f) => f.index === a.from);
      const kind: Kind = m?.kind ?? (a.number ? 'number' : unitOf(a.tok) ? 'unit' : risky(a) || (b && opposite(a.tok, b.tok)) ? 'negation' : 'unclear');
      const other = b && (risky(b) || !risky(a)) ? show(second, theirs, b) : null;
      const options = [show(first, mine, a), ...(other ? [kind === 'time' ? asTime(other) : other] : []), ...(m?.options.slice(1) ?? [])];
      out.push({ index: a.from, span, kind, options: [...new Set(options)].slice(0, MAX_OPTIONS), ask: true });
    } else if (lowest(a) < UNBACKED) {
      for (let i = a.from; i <= a.to; i++) if ((first[i].confidence ?? 0) < UNBACKED) unbacked.add(i);
      const last = out[out.length - 1];
      const other = b ? bare(second.slice(b.from, b.to + 1)) : '';
      // Unclear words side by side are one question.
      if (last?.kind === 'unclear' && last.index + last.span === a.from && !SENTENCE_END.test(first[a.from - 1].text) && unbacked.has(a.from - 1)) {
        last.span += span;
        const heardSo = [last.options[1], other].filter(Boolean).join(' ');
        last.options = [bare(first.slice(last.index, last.index + last.span)), ...(heardSo ? [heardSo] : [])];
      } else out.push({ index: a.from, span, kind: 'unclear', options: [show(first, mine, a), ...(other ? [other] : [])], ask: true });
    }
  }

  // One flag for a line that is mostly noise, with the second reading of the whole line as its one choice.
  let from = 0;
  first.forEach((w, i) => {
    if (i < first.length - 1 && !SENTENCE_END.test(w.text)) return;
    const start = from;
    const span = i + 1 - start;
    const low = Array.from({ length: span }, (_, k) => start + k).filter((x) => unbacked.has(x)).length;
    if (low >= NOISY_COUNT && low >= span * NOISY_SHARE) {
      const inside = pairs.filter((p) => p.a && p.b && p.a.from >= start && p.a.to <= i).map((p) => p.b!);
      const line = inside.length ? bare(second.slice(inside[0].from, inside[inside.length - 1].to + 1)) : '';
      out = out.filter((f) => f.index < start || f.index > i);
      out.push({ index: start, span, kind: 'line', options: line ? [line] : [], ask: true });
    }
    from = i + 1;
  });
  return out.sort((x, y) => x.index - y.index || x.span - y.span);
}

// The amber flags, and a thin line under every other number and unit.
export function doubtMarks(first: Word[], heard: Word[]): Flag[] {
  const amber = doubt(first, heard);
  const taken = (m: Flag) => amber.some((f) => f.index < m.index + m.span && m.index < f.index + f.span);
  const thin = marks(first).filter((m) => m.kind !== 'line' && m.kind !== 'unclear' && m.options.length > 0 && !taken(m)).map((m) => ({ ...m, ask: false }));
  return [...amber, ...thin].sort((x, y) => x.index - y.index || x.span - y.span);
}
