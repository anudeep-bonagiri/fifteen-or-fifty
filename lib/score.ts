// Scores one test clip: what the script said against what the speech service heard.
// The counting rule is written at the top of scripts/scoreboard.mjs. This file only carries it out.
import { clean, UNIT_SHORT, WORD_VALUE, type Word } from './risk.ts';

export type Item = { kind: 'number' | 'time' | 'dose' | 'unit' | 'negation'; words: string };
export type Scored = {
  kind: Item['kind'];
  said: string;
  heard: string; // the caption words that stood in its place, '' when nothing did
  right: boolean;
  flagged: boolean; // a flag covers the caption words in its place
  besideHole: boolean; // nothing was printed for it, and a flag covers the spot where it is missing
  byLine: boolean; // the flag that covers it is the one on a whole noisy line
  offered: boolean; // misheard, and what was really said is one of the choices on the card
  score: number | null; // lowest speech score among those caption words
  asNumber: boolean; // a misheard item whose place in the caption holds some other number
};
type Tok = { tok: string; at: number }; // at: position of the word it came from

const small = (t: string) => WORD_VALUE.get(t);
const isTens = (t: string) => (small(t) ?? 0) >= 20;

// One spelling for each thing, so that "eight fifteen", "8:15" and "08:15" compare as equal.
export function canon(texts: string[]): Tok[] {
  const t = texts.map(clean);
  const out: Tok[] = [];
  for (let i = 0; i < t.length; i++) {
    const w = t[i];
    if (!w) continue;
    // "$4.50" for "four fifty" is a way of writing it: 4 and 50, like a clock time.
    const money = /^\W*\$(\d+)\.(\d\d)\W*$/.exec(texts[i]);
    if (money) { out.push({ tok: String(Number(money[1])), at: i }, { tok: String(Number(money[2])), at: i }); continue; }
    const clock = /^(\d{1,2}):(\d{2})$/.exec(w);
    if (clock) { out.push({ tok: String(Number(clock[1])), at: i }, { tok: String(Number(clock[2])), at: i }); continue; }
    const glued = /^([\d,.]*\d)(mg|mcg|g|kg|ml)$/.exec(w);
    if (glued) { out.push({ tok: String(Number(glued[1].replace(/,/g, ''))), at: i }, { tok: UNIT_SHORT[glued[2]], at: i }); continue; }
    if (/^[\d,]*\d(\.\d+)?$/.test(w)) { out.push({ tok: String(Number(w.replace(/,/g, ''))), at: i }); continue; }
    if (small(w) !== undefined) {
      const at = i;
      let n = small(w)!;
      const ones = small(t[i + 1] ?? '');
      if (isTens(w) && ones !== undefined && ones >= 1 && ones <= 9) { n += ones; i++; }
      let tok = String(n);
      const digit = small(t[i + 2] ?? '');
      if (t[i + 1] === 'point' && digit !== undefined && digit <= 9) { tok += `.${digit}`; i += 2; }
      out.push({ tok, at });
      continue;
    }
    out.push({ tok: UNIT_SHORT[w] ?? (w === 'cannot' ? "can't" : w), at: i });
  }
  return out;
}

// Edit-distance line-up. For each said token: the heard token in its place, or -1 when it was dropped.
// Putting a number in the place of a plain word costs as much as dropping one and adding the other,
// so a number in the caption lines up with a number in the script when there is one.
const cost = (a: string, b: string) => (a === b ? 0 : /^\d/.test(a) !== /^\d/.test(b) ? 2 : 1);
export function lineUp(said: string[], heard: string[]): number[] {
  const d = Array.from({ length: said.length + 1 }, (_, i) => Array.from({ length: heard.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= said.length; i++)
    for (let j = 1; j <= heard.length; j++)
      d[i][j] = Math.min(d[i - 1][j - 1] + cost(said[i - 1], heard[j - 1]), d[i - 1][j] + 1, d[i][j - 1] + 1);
  const to = new Array<number>(said.length).fill(-1);
  let i = said.length;
  let j = heard.length;
  while (i > 0 && j > 0) {
    if (d[i][j] === d[i - 1][j - 1] + cost(said[i - 1], heard[j - 1])) { to[i - 1] = j - 1; i--; j--; }
    else if (d[i][j] === d[i - 1][j] + 1) i--;
    else j--;
  }
  return to;
}

// A mark with span 0 stands before word `index`: the second listener heard something the caption does not print.
// `adds` is how many words it puts on the screen, and they count as marked words.
type Mark = { index: number; span: number; kind?: string; options?: string[]; adds?: number };
export type ClipScore = {
  items: Scored[];
  words: number; // caption words
  flags: number;
  flaggedWords: number;
  falseFlags: number; // flags where every word under them was heard right and nothing is missing beside them
};

// flags: what a rule marked on the caption words. Both rules are scored by this one function.
export function scoreClip(text: string, items: Item[], heard: Word[], flags: Mark[]): ClipScore {
  const said = canon(text.split(/\s+/));
  const got = canon(heard.map((w) => w.text));
  const to = lineUp(said.map((s) => s.tok), got.map((g) => g.tok));
  const cover = new Map<number, Mark>();
  for (const f of flags) for (let k = 0; k < f.span; k++) cover.set(f.index + k, f);
  const wordOf = (j: number) => got[j].at;

  // Where each item stands in the script and in the caption.
  let from = 0;
  const spots = items.map((item) => {
    const want = canon(item.words.split(/\s+/)).map((x) => x.tok);
    let a = -1;
    for (let s = from; s + want.length <= said.length && a < 0; s++) if (want.every((tok, k) => said[s + k].tok === tok)) a = s;
    if (a < 0) throw new Error(`"${item.words}" is not in "${text}"`);
    from = a + want.length;
    const places = want.map((_, k) => to[a + k]).filter((j) => j >= 0);
    return { item, want, a, places, at: [...new Set(places.map(wordOf))] };
  });
  const owned = new Set(spots.flatMap((s) => s.at));

  // The caption words around a hole: any extra words printed there, and the word on each side unless it is another item's.
  const around = (a: number, len: number): number[] => {
    let left = -1;
    let right = got.length;
    for (let i = 0; i < a; i++) if (to[i] >= 0) left = to[i];
    for (let i = to.length - 1; i >= a + len; i--) if (to[i] >= 0) right = to[i];
    const out = [];
    for (let j = Math.max(0, left); j <= Math.min(got.length - 1, right); j++) out.push(wordOf(j));
    return [...new Set(out)].filter((x) => !owned.has(x) || cover.get(x)?.kind === 'line');
  };

  // The marks that stand in a hole: after the last printed word before it, and not after the first one behind it.
  const inHole = (a: number, len: number): Mark[] => {
    let left = -1;
    let right = heard.length;
    for (let i = 0; i < a; i++) if (to[i] >= 0) left = wordOf(to[i]);
    for (let i = to.length - 1; i >= a + len; i--) if (to[i] >= 0) right = wordOf(to[i]);
    return flags.filter((f) => f.span === 0 && f.index > left && f.index <= right);
  };

  const scored = spots.map(({ item, want, a, places, at }) => {
    const scores = at.map((x) => heard[x].confidence).filter((c) => c !== undefined);
    // "right" is compared joined, so that "930" for "nine thirty" is a way of writing it and not a mishearing.
    const right = places.map((j) => got[j].tok).join('') === want.join('');
    const onWords = (at.length ? at : around(a, want.length)).map((x) => cover.get(x)).filter((f) => f !== undefined);
    const hits = at.length ? onWords : [...onWords, ...inHole(a, want.length)];
    return {
      kind: item.kind,
      said: item.words,
      heard: at.map((x) => heard[x].text).join(' '),
      right,
      flagged: at.length > 0 && hits.length > 0,
      besideHole: at.length === 0 && hits.length > 0,
      byLine: hits.length > 0 && hits.every((f) => f.kind === 'line'),
      offered: !right && hits.some((f) => f.options?.some((o) => canon(o.split(' ')).map((x) => x.tok).join('') === want.join(''))),
      score: scores.length ? Math.min(...scores) : null,
      asNumber: !right && places.some((j) => /^\d/.test(got[j].tok)),
    };
  });

  // A flag is false when it covers only words that were heard right and no item is missing beside it.
  const wrongWord = new Set<number>();
  got.forEach((g, j) => { const i = to.indexOf(j); if (i < 0 || said[i].tok !== g.tok) wrongWord.add(g.at); });
  spots.forEach((s, k) => {
    if (scored[k].right) s.at.forEach((x) => wrongWord.delete(x)); // "930" for "nine thirty"
    else if (!s.at.length) around(s.a, s.want.length).forEach((x) => wrongWord.add(x));
    else s.at.forEach((x) => wrongWord.add(x));
  });
  const holes = new Set(said.flatMap((_, i) => (to[i] < 0 ? inHole(i, 1) : [])));
  const falseFlags = flags.filter((f) => (f.span === 0 ? !holes.has(f) : !Array.from({ length: f.span }, (_, k) => f.index + k).some((x) => wrongWord.has(x)))).length;
  const added = flags.reduce((n, f) => n + (f.adds ?? 0), 0);
  return { items: scored, words: heard.length + added, flags: flags.length, flaggedWords: cover.size + added, falseFlags };
}
