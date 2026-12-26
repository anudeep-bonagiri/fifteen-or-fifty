// The flag rule. It decides which caption words the page asks the speaker about.
// Plain code: no model call, no network. It reads each word and the score the speech service gave it.
//
// THE RULE: flag any word that scored under 0.85.
// A number of several words, like "eight fifty", takes its lowest score. When 3 or more words of a line, and at least
// a third of it, are under 0.6, the line gets one flag, too noisy, in place of the rest.
// With no score, as in typed text, a number is flagged when it has a sound-alike, stands before a unit or is a clock time.
//
// The sound-alike table never decides what is flagged by score. It only gives the other choices on the card.
// The two rules before this one are kept unchanged in lib/first-rule.ts and lib/second-rule.ts, to compare.
import { SOUNDALIKE } from './soundalike.ts';

export type Word = { text: string; confidence?: number; start?: number; end?: number };
export type Kind = 'number' | 'time' | 'dose' | 'unit' | 'negation' | 'unclear' | 'line' | 'missing' | 'gap' | 'lost';
export type Flag = {
  index: number; // position in the word list
  span: number; // how many words it covers: 2 for "forty five", the whole line for a noisy line
  kind: Kind;
  options: string[]; // what was heard first, then what it could have been. Empty when only the speaker knows.
  ask: boolean; // true: an amber flag. false: a thin line, not in doubt, still there to tap
  adds?: number; // a missing word has span 0: it stands before word `index` and puts this many words on the screen
};

export const UNSURE = 0.85;
export const NOISY = 0.6;
export const NOISY_COUNT = 3;
export const NOISY_SHARE = 1 / 3;
export const MAX_OPTIONS = 3;

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
export const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const WORD_VALUE = new Map<string, number>();
ONES.forEach((w, i) => WORD_VALUE.set(w, i));
TENS.forEach((w, i) => WORD_VALUE.set(w, (i + 2) * 10));
const VALUE_WORD = new Map<number, string>([...WORD_VALUE].map(([w, v]) => [v, w]));

export const UNIT_SHORT: Record<string, string> = {
  mg: 'milligrams', mcg: 'micrograms', g: 'grams', kg: 'kilograms', ml: 'milliliters', l: 'liters',
};
const CLOCK_WORDS = new Set(['am', 'pm', 'a.m', 'p.m', "o'clock", 'oclock']);
const set = (words: string) => new Set(words.split(' '));
// Words that a clock time follows.
const TIME_CUE = set('at by before after until till from around about since past');
// "room two fifteen" is 215, not a time.
const PLACE_CUE = set('room gate platform track bus route line flight floor level number page seat row aisle suite extension channel chapter exit lane');
// "five fifteen minute walks" is not a time.
const MEASURE = set('second seconds minute minutes hour hours day days week weeks month months year years dollar dollars cent cents degree degrees mile miles pound pounds');

export function clean(text: string): string {
  return text.toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

export function unitOf(token: string): string | null {
  if (UNIT_SHORT[token]) return UNIT_SHORT[token];
  return SOUNDALIKE[token]?.group === 'unit' ? token : null;
}

// 15, 2.5 and 1,500 are all one number.
export const DIGITS = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
export const GLUED = /^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(mg|mcg|g|kg|ml)$/;
export const valueOf = (token: string) => Number(token.replace(/,/g, ''));
export const SENTENCE_END = /[.?!]$/;
const small = (token = '') => WORD_VALUE.get(token) ?? (/^\d+$/.test(token) ? Number(token) : undefined);

// Numbers that sound like n, nearest first. Only whole words in the table have partners.
export function soundAlikeNumbers(n: number): number[] {
  const word = VALUE_WORD.get(n);
  if (!word) return [];
  return SOUNDALIKE[word].partners.map((p) => WORD_VALUE.get(p.word)!).filter((v) => v !== undefined);
}

export function clockOptions(token: string): string[] | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(token);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const out = [`${hour}:${m[2]}`]; // 09:15 is shown as 9:15
  for (const alt of soundAlikeNumbers(minute)) {
    if (alt < 60) out.push(`${hour}:${String(alt).padStart(2, '0')}`);
  }
  for (const alt of soundAlikeNumbers(hour)) {
    if (alt >= 1 && alt <= 12) out.push(`${alt}:${m[2]}`);
  }
  return out;
}

type NumberAt = { span: number; kind: Kind; options: string[]; known: boolean };
type Count = { n: number; span: number; alikes: number[] };

// "forty five" is 45. Swapping half of it gives nonsense, so it has no sound-alike.
function upTo99(t: string[], at: number): Count | null {
  const n = small(t[at]);
  if (n === undefined) return null;
  const ones = WORD_VALUE.get(t[at + 1] ?? '');
  return TENS.includes(t[at]) && ones !== undefined && ones >= 1 && ones <= 9
    ? { n: n + ones, span: 2, alikes: [] }
    : { n, span: 1, alikes: soundAlikeNumbers(n) };
}

// "five hundred" is 500, "two hundred and fifty" is 250 and sounds like 215.
function counted(t: string[], i: number): Count | null {
  const times = (by: number, c: Count): Count => ({ n: c.n * by, span: c.span + 1, alikes: c.alikes.map((v) => v * by) });
  const plus = (c: Count, limit: number, more: (at: number) => Count | null): Count => {
    const at = i + c.span + (t[i + c.span] === 'and' ? 1 : 0);
    const rest = WORD_VALUE.has(t[at] ?? '') ? more(at) : null;
    return rest && rest.n > 0 && rest.n < limit ? { n: c.n + rest.n, span: at + rest.span - i, alikes: rest.alikes.map((v) => c.n + v) } : c;
  };
  let c = upTo99(t, i) ?? (t[i] === 'hundred' || t[i] === 'thousand' ? { n: 1, span: 0, alikes: [] } : null);
  if (!c) return null;
  if (t[i + c.span] === 'hundred') c = plus(times(100, c), 100, (at) => upTo99(t, at));
  if (t[i + c.span] === 'thousand') c = plus(times(1000, c), 1000, (at) => (at > i ? counted(t, at) : null));
  return c;
}

// The number that starts at word i, with every word it takes up. "eight fifty" after "at" is one time, 8:50.
function numberAt(t: string[], i: number): NumberAt | null {
  const one = (span: number, kind: Kind, options: string[]) =>
    ({ span, kind, options, known: options.length > 1 || kind !== 'number' });
  const clock = clockOptions(t[i]);
  if (clock) return one(1, 'time', clock);
  const glued = GLUED.exec(t[i]); // 50mg written as one word
  if (glued) return one(1, 'dose', [t[i], ...soundAlikeNumbers(valueOf(glued[1])).map((v) => `${v}${glued[2]}`)]);

  const after = (span: number): Kind => {
    const next = t[i + span] ?? '';
    return unitOf(next) ? 'dose' : CLOCK_WORDS.has(next) ? 'time' : 'number';
  };
  // "two point five" is 2.5
  const tenth = WORD_VALUE.get(t[i + 2] ?? '');
  if (WORD_VALUE.has(t[i]) && t[i + 1] === 'point' && tenth !== undefined && tenth <= 9) {
    return one(3, after(3), [`${WORD_VALUE.get(t[i])}.${tenth}`]);
  }
  // "eight fifty": an hour and its minutes
  const hour = small(t[i]);
  const minutes = hour !== undefined && hour >= 1 && hour <= 12 ? upTo99(t, i + 1) : null;
  if (minutes && minutes.n >= 10 && minutes.n <= 59) {
    const span = 1 + minutes.span;
    const next = t[i + span] ?? '';
    if (TIME_CUE.has(t[i - 1] ?? '') || CLOCK_WORDS.has(next)) return one(span, 'time', clockOptions(`${hour}:${minutes.n}`)!);
    if (WORD_VALUE.has(t[i]) && !unitOf(next) && !MEASURE.has(next)) {
      const swaps = minutes.alikes.filter((v) => v >= 10);
      // "room two fifteen" is 215. Anywhere else it may be a time or a price, so the caption's own words are kept.
      if (PLACE_CUE.has(t[i - 1] ?? '')) return one(span, 'number', [minutes.n, ...swaps].map((v) => `${hour}${v}`));
      return one(span, 'number', [t.slice(i, i + span).join(' '), ...swaps.map((v) => `${t[i]} ${VALUE_WORD.get(v)}`)]);
    }
  }
  const c = counted(t, i);
  // 2.5 and 1,500 are shown as they were written.
  if (!c || (c.span === 1 && DIGITS.test(t[i]) && !/^\d+$/.test(t[i]))) return DIGITS.test(t[i]) ? one(1, after(1), [t[i]]) : null;
  return one(c.span, after(c.span), [c.n, ...c.alikes].map(String));
}

// Every word worth a mark, in order. ask: true is an amber flag, ask: false a thin line.
export function marks(words: Word[]): Flag[] {
  const t = words.map((w) => clean(w.text));
  const lowest = (index: number, span: number) => {
    const scores = words.slice(index, index + span).map((w) => w.confidence).filter((c) => c !== undefined);
    return scores.length ? Math.min(...scores) : undefined;
  };
  const out: Flag[] = [];
  const add = (index: number, span: number, kind: Kind, options: string[], ask: boolean) =>
    out.push({ index, span, kind, options: [...new Set(options)].slice(0, MAX_OPTIONS), ask });
  // Two unclear words in a row are one flag, unless a sentence ended between them.
  const unclear = (index: number) => {
    const last = out[out.length - 1];
    if (last?.kind === 'unclear' && last.index + last.span === index && !SENTENCE_END.test(words[index - 1].text)) last.span++;
    else add(index, 1, 'unclear', [], true);
  };

  let numberEnds = -1; // the word right after the last number
  for (let i = 0; i < words.length; i++) {
    if (!t[i]) continue;
    const n = numberAt(t, i);
    // A lone "one" is a word: "one of them".
    if (n && !(t[i] === 'one' && n.span === 1 && n.kind === 'number')) {
      const score = lowest(i, n.span);
      const ask = score === undefined ? n.known : score < UNSURE;
      const sign = /^[$£€]/.exec(words[i].text)?.[0] ?? ''; // "$15" could be "$50"
      if (ask || n.known) add(i, n.span, n.kind, n.options.map((o) => sign + o), ask);
      i += n.span - 1;
      numberEnds = i + 1;
      continue;
    }
    const c = words[i].confidence;
    const low = c !== undefined && c < UNSURE;
    const unit = unitOf(t[i]);
    const word = unit ?? t[i];
    const pair = unit || SOUNDALIKE[word]?.group === 'negation' ? SOUNDALIKE[word].partners.map((p) => p.word) : [];
    if (pair.length && (low || (unit && i === numberEnds))) add(i, 1, unit ? 'unit' : 'negation', [word, ...pair], low || c === undefined);
    else if (low) unclear(i);
  }
  return noisyLines(words, out);
}

// A line runs to a full stop. When too much of it scored low, one flag on the whole line takes the place of the rest.
function noisyLines(words: Word[], found: Flag[]): Flag[] {
  let out = found;
  let from = 0;
  words.forEach((w, i) => {
    if (i < words.length - 1 && !SENTENCE_END.test(w.text)) return;
    const span = i + 1 - from;
    const low = words.slice(from, i + 1).filter((x) => x.confidence !== undefined && x.confidence < NOISY).length;
    if (low >= NOISY_COUNT && low >= span * NOISY_SHARE) {
      const start = from;
      out = out.filter((f) => f.index < start || f.index > i);
      out.push({ index: start, span, kind: 'line', options: [], ask: true });
    }
    from = i + 1;
  });
  return out.sort((a, b) => a.index - b.index);
}

// The amber flags alone.
export function tag(words: Word[]): Flag[] {
  return marks(words).filter((f) => f.ask);
}

// Share of words that carry a flag, from 0 to 1.
export function flagShare(words: Word[]): number {
  return words.length === 0 ? 0 : tag(words).reduce((n, f) => n + f.span, 0) / words.length;
}

// What the big buttons show: 15 becomes "1 5" so it cannot be misheard again.
export function spellOut(option: string): string {
  return /^[$£€]?[\d:.,]+$/.test(option) ? option.split('').join(' ') : option;
}

export function toWords(text: string): Word[] {
  return text.split(/\s+/).filter(Boolean).map((t) => ({ text: t }));
}
