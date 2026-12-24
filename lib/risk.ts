// The flag rule. It decides which caption words the page asks the speaker about.
// Plain code: no model call, no network. It reads each word and the score the speech service gave it.
//
// THE RULE, one sentence each (measured in data/results.json, reasons in the README):
// 1. A number, a clock time or a dose unit is flagged when its score is under 0.95.
// 2. At 0.95 or more it gets a thin line, not a flag, and can still be tapped.
// 3. A plain word under 0.85 is flagged when it stands where a number belongs: after "at" or "room", or before "hours".
// 4. Any other word is flagged when its score is under 0.6, because nobody can tell what was said there.
// 5. can and can't are flagged under 0.7.
// 6. When 3 or more words of a line, and at least a third of it, are under 0.6, the whole line is flagged as too noisy.
// With no score, as in typed text, a number is flagged when it has a sound-alike, stands before a unit or is a clock time.
//
// The rule before this one is kept unchanged in lib/first-rule.ts, so the two can be compared on the same words.
import { SOUNDALIKE } from './soundalike.ts';

export type Word = { text: string; confidence?: number; start?: number; end?: number };
export type Kind = 'number' | 'time' | 'dose' | 'unit' | 'negation' | 'unclear' | 'line';
export type Flag = {
  index: number; // position in the word list
  span: number; // how many words it covers: 2 for "forty five", the whole line for a noisy line
  kind: Kind;
  options: string[]; // what was heard first, then what it could have been. Empty when only the speaker knows.
  ask: boolean; // true: an amber flag. false: a thin line, heard with a high score, still there to tap
};

export const SURE = 0.95;
export const NUMBER_EXPECTED = 0.85;
export const NEGATION = 0.7;
export const UNCLEAR = 0.6;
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
// Words that a number follows straight away, like "room 80".
const PLACE_CUE = set('room gate platform track bus route line flight floor level number page seat row aisle suite extension channel chapter exit lane');
// Words that a number follows, sometimes after another word: "at about nine".
const NUMBER_CUE = new Set([...TIME_CUE, ...PLACE_CUE, ...set('take give inject every')]);
// Words that a number stands before.
const MEASURE = set(
  'second seconds minute minutes hour hours day days week weeks month months year years dollar dollars cent cents percent degree degrees mile miles pound pounds ounce ounces cup cups times',
);

export function clean(text: string): string {
  return text.toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

function unitOf(token: string): string | null {
  if (UNIT_SHORT[token]) return UNIT_SHORT[token];
  return SOUNDALIKE[token]?.group === 'unit' ? token : null;
}

// 15, 2.5 and 1,500 are all one number.
export const DIGITS = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
export const GLUED = /^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(mg|mcg|g|kg|ml)$/;
export const valueOf = (token: string) => Number(token.replace(/,/g, ''));
const SENTENCE_END = /[.?!]$/;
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

// The number that starts at word i, with every word it takes up. "eight fifty" after "at" is one time, 8:50.
function numberAt(t: string[], i: number): NumberAt | null {
  const one = (span: number, kind: Kind, options: string[]) =>
    ({ span, kind, options, known: options.length > 1 || kind !== 'number' });
  const clock = clockOptions(t[i]);
  if (clock) return one(1, 'time', clock);
  const glued = GLUED.exec(t[i]); // 50mg written as one word
  if (glued) return one(1, 'dose', [t[i], ...soundAlikeNumbers(valueOf(glued[1])).map((v) => `${v}${glued[2]}`)]);
  if (!DIGITS.test(t[i]) && !WORD_VALUE.has(t[i])) return null;

  const after = (span: number): Kind => {
    const next = t[i + span] ?? '';
    return unitOf(next) ? 'dose' : CLOCK_WORDS.has(next) ? 'time' : 'number';
  };
  // "forty five" is 45
  const upTo99 = (at: number): [number, number] | null => {
    const v = small(t[at]);
    if (v === undefined) return null;
    const ones = WORD_VALUE.get(t[at + 1] ?? '');
    return TENS.includes(t[at]) && ones !== undefined && ones >= 1 && ones <= 9 ? [v + ones, 2] : [v, 1];
  };
  // "two point five" is 2.5
  const tenth = WORD_VALUE.get(t[i + 2] ?? '');
  if (WORD_VALUE.has(t[i]) && t[i + 1] === 'point' && tenth !== undefined && tenth <= 9) {
    return one(3, after(3), [`${WORD_VALUE.get(t[i])}.${tenth}`]);
  }
  // "eight fifty": an hour and its minutes
  const hour = small(t[i])!;
  const minutes = hour >= 1 && hour <= 12 ? upTo99(i + 1) : null;
  if (minutes && minutes[0] >= 10 && minutes[0] <= 59) {
    const span = 1 + minutes[1];
    const next = t[i + span] ?? '';
    if (TIME_CUE.has(t[i - 1] ?? '') || CLOCK_WORDS.has(next)) return one(span, 'time', clockOptions(`${hour}:${minutes[0]}`)!);
    // "room two fifteen" is 215
    if (WORD_VALUE.has(t[i]) && !unitOf(next) && !MEASURE.has(next)) {
      return one(span, 'number', [minutes[0], ...soundAlikeNumbers(minutes[0]).filter((v) => v >= 10)].map((v) => `${hour}${v}`));
    }
  }
  const [n, span] = upTo99(i) ?? [valueOf(t[i]), 1];
  // 2.5 and 1,500 are shown as they were written. Swapping half of 45 gives nonsense, so it has no sound-alike.
  const shown = WORD_VALUE.has(t[i]) || /^\d+$/.test(t[i]) ? String(n) : t[i];
  return one(span, after(span), [shown, ...(span === 2 ? [] : soundAlikeNumbers(n).map(String))]);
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

  for (let i = 0; i < words.length; i++) {
    const n = numberAt(t, i);
    if (n) {
      const score = lowest(i, n.span);
      // A lone "one" is mostly not a number: "one of them".
      const lone = t[i] === 'one' && n.span === 1 && n.kind === 'number' && !NUMBER_CUE.has(t[i - 1] ?? '') && !MEASURE.has(t[i + 1] ?? '');
      const low = score !== undefined && score < SURE && !lone;
      if (low || n.known) add(i, n.span, n.kind, n.options, score === undefined || low);
      i += n.span - 1;
      const unit = unitOf(t[i + 1] ?? '');
      if (unit) {
        i++;
        const partners = SOUNDALIKE[unit].partners.map((p) => p.word);
        const c = words[i].confidence;
        if (partners.length || (c !== undefined && c < SURE)) add(i, 1, 'unit', [unit, ...partners], c === undefined || c < SURE);
      }
      continue;
    }
    const c = words[i].confidence;
    if (c === undefined || !t[i]) continue;
    if (SOUNDALIKE[t[i]]?.group === 'negation' && c < NEGATION && c >= UNCLEAR) {
      add(i, 1, 'negation', [t[i], ...SOUNDALIKE[t[i]].partners.map((p) => p.word)], true);
      continue;
    }
    const beforeMeasure = MEASURE.has(t[i + 1] ?? '') || unitOf(t[i + 1] ?? '') !== null;
    const before = t[i - 1] ?? '';
    const numberBelongs = PLACE_CUE.has(before) || (NUMBER_CUE.has(before) && !(i + 1 < t.length && numberAt(t, i + 1))) || beforeMeasure;
    if (c < UNCLEAR || (numberBelongs && c < NUMBER_EXPECTED)) unclear(i);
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
    const low = words.slice(from, i + 1).filter((x) => x.confidence !== undefined && x.confidence < UNCLEAR).length;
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
  return /^[\d:.,]+$/.test(option) ? option.split('').join(' ') : option;
}

export function toWords(text: string): Word[] {
  return text.split(/\s+/).filter(Boolean).map((t) => ({ text: t }));
}
