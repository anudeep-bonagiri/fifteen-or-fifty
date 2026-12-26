// When the page asks the speaker. The fifth rule: it puts four signals together instead of trusting one.
// Plain functions: no page, no network. nova-3 writes the caption and scores each word. Whisper hears the same sound and is
// never told what nova-3 heard. Whisper only raises doubt. It never writes in the caption.
//
// THE RULE
// 1. A number, a clock time, a unit, or can / can't: ask when Whisper did not hear the same.
// 2. Any other word: ask when Whisper did not hear it AND nova-3 scored it under 0.8.
// 3. The caption has nothing where Whisper heard a number, a unit or a can't, or two or more other words: ask there.
// 4. Whisper heard no words at all: every line in that sound is in doubt, so ask to hear it again.
// 5. nova-3 showed words while listening and then dropped every one of them: say that words were lost.
// When 3 or more words of a line, and at least half of it, are doubted by point 2 with a score under 0.6, the line gets
// one flag: too noisy. When Whisper gives no answer in time, the one-line rule in lib/risk.ts stands in.
//
// The rule before this one is kept unchanged in lib/agree.ts, to compare. How this one was chosen and tested is plan 5
// in docs/TEST_PLAN.md.
import { asTime, bare, NOISY_COUNT, NOISY_SHARE, opposite, risky, tidy, UNBACKED, type Pair, type Token } from './agree.ts';
import { clean, marks, MAX_OPTIONS, SENTENCE_END, unitOf, WORD_VALUE, type Flag, type Kind, type Word } from './risk.ts';
import { canon, lineUp } from './score.ts';

export const PLAIN = 0.8;
export const EXTRA = 2; // this many plain words only Whisper heard, side by side, are worth a question

const ORDINAL = 'zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' ');

// One printed word as the parts a person says, so that "5AM", "5 a.m." and "05:00AM" are the same, "7-8" is 7 and 8,
// "70-year-old" starts with 70, and "19th" is "nineteenth".
export function parts(printed: string): string[] {
  const t = clean(printed);
  if (!t) return [];
  if (/[$£€]/.test(printed)) return [printed];
  const half = /^([ap])\.?m$/.exec(t);
  if (half) return [`${half[1]}m`];
  const clock = /^(\d{1,2})[:.](\d\d)-?([ap]\.?m)?$/.exec(t);
  if (clock && (clock[3] || t.includes(':'))) {
    return [clock[1], ...(clock[2] === '00' ? [] : [String(Number(clock[2]))]), ...(clock[3] ? [`${clock[3][0]}m`] : [])];
  }
  const glued = /^([\d,.]*\d)-?([ap]\.?m)$/.exec(t);
  if (glued) return [glued[1], `${glued[2][0]}m`];
  const nth = /^(\d+)(?:st|nd|rd|th)$/.exec(t);
  if (nth) return [ORDINAL[Number(nth[1])] ?? t];
  if (t.includes('-') && (/\d/.test(t) || t.split('-').some((x) => WORD_VALUE.has(x)))) return t.split('-').flatMap(parts);
  return [printed];
}

// The words of a reading as comparable pieces, each with the printed words it came from. A run of numbers is one piece.
export function pieces(words: Word[]): Token[] {
  const all = tidy(words).flatMap((w, at) => parts(w.text).map((text) => ({ text, at })));
  const got = canon(all.map((x) => x.text));
  const out: Token[] = [];
  got.forEach((g, k) => {
    const to = all[Math.max(g.at, (got[k + 1]?.at ?? all.length) - 1)].at;
    const number = /^\d/.test(g.tok);
    const last = out[out.length - 1];
    if (number && last?.number) { last.tok += g.tok; last.to = to; } else out.push({ tok: g.tok, from: all[g.at].at, to, number });
  });
  return out;
}

// Which finished pieces of sound Whisper hears when piece k is done: that piece, and the one before it when it is close by.
// More sound around a word makes the second reading better, so every piece is heard once at its end and once more with
// what came next. That costs no more than twice the sound. The page and the test both use this.
export const NEAR = 2; // seconds of silence between two pieces that still belong together
export const LONGEST = 13; // seconds. The server route takes at most 15
export function windowFrom(all: { start: number; seconds: number }[], k: number): number {
  const [now, before] = [all[k], all[k - 1]];
  return before && now.start - before.start - before.seconds <= NEAR && now.start + now.seconds - before.start <= LONGEST ? k - 1 : k;
}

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

// Point 5. It stands where the words were, and there is nothing to choose from: the speaker is asked to say it again.
export const lost = (index: number): Flag => ({ index, span: 0, kind: 'lost', options: [], ask: true, adds: 1 });

// The amber flags, from both readings.
export function ask(first: Word[], heard: Word[]): Flag[] {
  if (!first.length) return [];
  const lines: [number, number][] = [];
  first.forEach((w, i) => { if (i === first.length - 1 || SENTENCE_END.test(w.text)) lines.push([lines.length ? lines[lines.length - 1][1] + 1 : 0, i]); });
  const whole = ([from, to]: [number, number], options: string[]): Flag => ({ index: from, span: to - from + 1, kind: 'line', options, ask: true });
  if (!heard.length) return lines.map((l) => whole(l, []));

  const second = tidy(heard);
  const pairs = sideBySide(first, second);
  const mine = marks(first);
  const theirs = marks(second);
  const said = (from: Token, to = from) => bare(second.slice(from.from, to.to + 1));
  // How a piece is shown on a button: 8:50 for "eight fifty", $13 with its sign, a plain word as it was printed.
  const show = (words: Word[], found: Flag[], x: Token) => {
    if (!x.number && unitOf(x.tok)) return x.tok;
    const m = found.find((f) => f.index === x.from && f.span === x.to - x.from + 1);
    return m?.options[0] ?? bare(words.slice(x.from, x.to + 1));
  };
  const lowest = (x: Token) => Math.min(...first.slice(x.from, x.to + 1).map((w) => w.confidence ?? 0));

  let out: Flag[] = [];
  const plain = new Set<number>(); // caption words doubted by point 2
  const faint = new Set<number>(); // those of them that scored very low
  let at = 0; // where a word only the second listener heard would stand
  for (let k = 0; k < pairs.length; k++) {
    const { a, b } = pairs[k];
    if (!a) {
      let end = k;
      while (pairs[end + 1] && !pairs[end + 1].a) end++;
      const all = pairs.slice(k, end + 1).map((p) => p.b!);
      const run = all.filter(risky);
      k = end;
      if (run.length) {
        const [from, to] = [run[0], run[run.length - 1]];
        out.push({ index: at, span: 0, kind: 'missing', options: [run.length === 1 ? show(second, theirs, from) : said(from, to)], ask: true, adds: to.to - from.from + 1 });
      } else if (all.length >= EXTRA) out.push({ index: at, span: 0, kind: 'gap', options: [said(all[0], all[all.length - 1])], ask: true, adds: 1 });
      continue;
    }
    at = a.to + 1;
    if (b?.tok === a.tok) continue;
    const span = a.to - a.from + 1;
    const flips = b !== null && opposite(a.tok, b.tok);
    if (risky(a) || risky(b) || flips) {
      const m = mine.find((f) => f.index === a.from);
      const kind: Kind = m?.kind ?? (a.number ? 'number' : unitOf(a.tok) ? 'unit' : risky(a) || flips ? 'negation' : 'unclear');
      const other = b && (risky(b) || !risky(a)) ? show(second, theirs, b) : null;
      const options = [show(first, mine, a), ...(other ? [kind === 'time' ? asTime(other) : other] : []), ...(m?.options.slice(1) ?? [])];
      out.push({ index: a.from, span, kind, options: [...new Set(options)].slice(0, MAX_OPTIONS), ask: true });
    } else if (lowest(a) < PLAIN) {
      for (let i = a.from; i <= a.to; i++) { plain.add(i); if ((first[i].confidence ?? 0) < UNBACKED) faint.add(i); }
      const last = out[out.length - 1];
      const other = b ? said(b) : '';
      // Unclear words side by side are one question.
      if (last?.kind === 'unclear' && last.index + last.span === a.from && plain.has(a.from - 1) && !SENTENCE_END.test(first[a.from - 1].text)) {
        last.span += span;
        const heardSo = [last.options[1], other].filter(Boolean).join(' ');
        last.options = [bare(first.slice(last.index, last.index + last.span)), ...(heardSo ? [heardSo] : [])];
      } else out.push({ index: a.from, span, kind: 'unclear', options: [show(first, mine, a), ...(other ? [other] : [])], ask: true });
    }
  }

  // One flag for a line that is mostly noise, with the second reading of the whole line as its one choice.
  for (const [from, to] of lines) {
    const low = [...faint].filter((i) => i >= from && i <= to).length;
    if (low < NOISY_COUNT || low < (to - from + 1) * NOISY_SHARE) continue;
    const inside = pairs.filter((p) => p.a && p.b && p.a.from >= from && p.a.to <= to).map((p) => p.b!);
    out = out.filter((f) => f.index < from || f.index > to);
    out.push(whole([from, to], inside.length ? [said(inside[0], inside[inside.length - 1])] : []));
  }
  return out.sort((x, y) => x.index - y.index || x.span - y.span);
}

// The amber flags, and a thin line under every other number and unit.
export function askMarks(first: Word[], heard: Word[]): Flag[] {
  const amber = ask(first, heard);
  const taken = (m: Flag) => amber.some((f) => f.index < m.index + m.span && m.index < f.index + f.span);
  const thin = marks(first).filter((m) => m.kind !== 'line' && m.kind !== 'unclear' && m.options.length > 0 && !taken(m)).map((m) => ({ ...m, ask: false }));
  return [...amber, ...thin].sort((x, y) => x.index - y.index || x.span - y.span);
}
