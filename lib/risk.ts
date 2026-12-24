// The rule tagger. It decides which caption words get a flag and which
// sound-alike is shown beside each one. No model call, no network.
import { SOUNDALIKE } from './soundalike.ts';

export type Word = { text: string; confidence?: number };
export type Kind = 'number' | 'time' | 'dose' | 'unit' | 'negation';
export type Flag = {
  index: number; // position in the word list
  span: number; // how many words it covers: 2 for "forty five", else 1
  kind: Kind;
  options: string[]; // what was heard first, then what it could have been
  unsure: boolean; // the speech service itself gave this word a low score
};

// Under this score a flagged word is shown as "unsure", and can / can't is flagged at all.
// Not measured yet: the spike prints the real scores so this can be set from data.
export const LOW_CONFIDENCE = 0.7;
export const MAX_OPTIONS = 3;

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export const WORD_VALUE = new Map<string, number>();
ONES.forEach((w, i) => WORD_VALUE.set(w, i));
TENS.forEach((w, i) => WORD_VALUE.set(w, (i + 2) * 10));
const VALUE_WORD = new Map<number, string>([...WORD_VALUE].map(([w, v]) => [v, w]));

export const UNIT_SHORT: Record<string, string> = {
  mg: 'milligrams', mcg: 'micrograms', g: 'grams', kg: 'kilograms', ml: 'milliliters', l: 'liters',
};
const CLOCK_WORDS = new Set(['am', 'pm', 'a.m', 'p.m', "o'clock", 'oclock']);

export function clean(text: string): string {
  return text.toLowerCase().replace(/’/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');
}

function unitOf(token: string): string | null {
  if (UNIT_SHORT[token]) return UNIT_SHORT[token];
  return SOUNDALIKE[token]?.group === 'unit' ? token : null;
}

// 15, 2.5 and 1,500 are all one number.
const DIGITS = /^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/;
const GLUED = /^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(mg|mcg|g|kg|ml)$/;
const valueOf = (token: string) => Number(token.replace(/,/g, ''));

function isNumber(token: string): boolean {
  return DIGITS.test(token) || WORD_VALUE.has(token) || token === 'hundred' || token === 'thousand';
}

// Numbers that sound like n, nearest first. Only whole words in the table have partners.
export function soundAlikeNumbers(n: number): number[] {
  const word = VALUE_WORD.get(n);
  if (!word) return [];
  return SOUNDALIKE[word].partners.map((p) => WORD_VALUE.get(p.word)!).filter((v) => v !== undefined);
}

function clockOptions(token: string): string[] | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(token);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const out = [token];
  for (const alt of soundAlikeNumbers(minute)) {
    if (alt < 60) out.push(`${hour}:${String(alt).padStart(2, '0')}`);
  }
  for (const alt of soundAlikeNumbers(hour)) {
    if (alt >= 1 && alt <= 12) out.push(`${alt}:${m[2]}`);
  }
  return out;
}

export function tag(words: Word[]): Flag[] {
  const tokens = words.map((w) => clean(w.text));
  const flags: Flag[] = [];
  const add = (index: number, kind: Kind, options: string[], span = 1) => {
    const scores = words.slice(index, index + span).map((w) => w.confidence).filter((c) => c !== undefined);
    flags.push({
      index,
      span,
      kind,
      options: [...new Set(options)].slice(0, MAX_OPTIONS),
      unsure: scores.some((c) => c < LOW_CONFIDENCE),
    });
  };
  // "forty five" is one number, 45. Its second word is handled with the first.
  const onesAfterTens = (i: number) => {
    const v = WORD_VALUE.get(tokens[i] ?? '');
    return TENS.includes(tokens[i - 1] ?? '') && v !== undefined && v >= 1 && v <= 9;
  };

  tokens.forEach((token, i) => {
    const next = tokens[i + 1] ?? '';
    const prev = tokens[i - 1] ?? '';
    const c = words[i].confidence;

    // 9:15
    const clock = clockOptions(token);
    if (clock) return add(i, 'time', clock);

    // 50mg written as one word
    const glued = GLUED.exec(token);
    if (glued) {
      return add(i, 'dose', [token, ...soundAlikeNumbers(valueOf(glued[1])).map((v) => `${v}${glued[2]}`)]);
    }

    if (onesAfterTens(i)) return;
    if (DIGITS.test(token) || WORD_VALUE.has(token)) {
      // "forty five" and "sixty six" are one number. Swapping half of it gives nonsense,
      // so it has no sound-alike and is flagged only as a dose or a time, with its whole value.
      const span = onesAfterTens(i + 1) ? 2 : 1;
      const after = tokens[i + span] ?? '';
      const n = span === 2 ? WORD_VALUE.get(token)! + WORD_VALUE.get(next)! : WORD_VALUE.get(token) ?? valueOf(token);
      const beforeUnit = unitOf(after) !== null;
      const beforeClock = CLOCK_WORDS.has(after);
      const partners = span === 2 ? [] : soundAlikeNumbers(n);
      if (partners.length === 0 && !beforeUnit && !beforeClock) return;
      const kind: Kind = beforeUnit ? 'dose' : beforeClock ? 'time' : 'number';
      // 2.5 and 1,500 are shown as they were written
      const shown = WORD_VALUE.has(token) || /^\d+$/.test(token) ? String(n) : token;
      return add(i, kind, [shown, ...partners.map(String)], span);
    }

    // milligrams / micrograms, only when it follows a number
    const unit = unitOf(token);
    if (unit && isNumber(prev)) {
      const partners = SOUNDALIKE[unit].partners.map((p) => p.word);
      if (partners.length) add(i, 'unit', [unit, ...partners]);
      return;
    }

    // can / can't is too common to flag every time. Only when the score is low.
    if (SOUNDALIKE[token]?.group === 'negation' && c !== undefined && c < LOW_CONFIDENCE) {
      add(i, 'negation', [token, ...SOUNDALIKE[token].partners.map((p) => p.word)]);
    }
  });
  return flags;
}

// Share of words that carry a flag, from 0 to 1.
export function flagShare(words: Word[]): number {
  return words.length === 0 ? 0 : tag(words).length / words.length;
}

// What the two big buttons show: 15 becomes "1 5" so it cannot be misheard again.
export function spellOut(option: string): string {
  return /^[\d:.,]+$/.test(option) ? option.split('').join(' ') : option;
}

export function toWords(text: string): Word[] {
  return text.split(/\s+/).filter(Boolean).map((t) => ({ text: t }));
}
