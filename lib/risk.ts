// The rule tagger. It decides which caption words get a flag and which
// sound-alike is shown beside each one. No model call, no network.
import { SOUNDALIKE } from './soundalike.ts';

export type Word = { text: string; confidence?: number };
export type Kind = 'number' | 'time' | 'dose' | 'unit' | 'negation';
export type Flag = {
  index: number; // position in the word list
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
const WORD_VALUE = new Map<string, number>();
ONES.forEach((w, i) => WORD_VALUE.set(w, i));
TENS.forEach((w, i) => WORD_VALUE.set(w, (i + 2) * 10));
const VALUE_WORD = new Map<number, string>([...WORD_VALUE].map(([w, v]) => [v, w]));

const UNIT_SHORT: Record<string, string> = {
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

function isNumber(token: string): boolean {
  return /^\d+$/.test(token) || WORD_VALUE.has(token) || token === 'hundred' || token === 'thousand';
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
  const add = (index: number, kind: Kind, options: string[]) => {
    const c = words[index].confidence;
    flags.push({
      index,
      kind,
      options: [...new Set(options)].slice(0, MAX_OPTIONS),
      unsure: c !== undefined && c < LOW_CONFIDENCE,
    });
  };

  tokens.forEach((token, i) => {
    const next = tokens[i + 1] ?? '';
    const prev = tokens[i - 1] ?? '';
    const c = words[i].confidence;

    // 9:15
    const clock = clockOptions(token);
    if (clock) return add(i, 'time', clock);

    // 50mg written as one word
    const glued = /^(\d+)(mg|mcg|g|kg|ml)$/.exec(token);
    if (glued) {
      const n = Number(glued[1]);
      return add(i, 'dose', [token, ...soundAlikeNumbers(n).map((v) => `${v}${glued[2]}`)]);
    }

    if (/^\d+$/.test(token) || WORD_VALUE.has(token)) {
      const n = WORD_VALUE.get(token) ?? Number(token);
      const beforeUnit = unitOf(next) !== null;
      const beforeClock = CLOCK_WORDS.has(next);
      // "forty five" and "sixty six" are one number. Swapping half of it gives nonsense.
      const nextValue = WORD_VALUE.get(next);
      const prevValue = WORD_VALUE.get(prev);
      const startsCompound = TENS.includes(token) && nextValue !== undefined && nextValue >= 1 && nextValue <= 9;
      const endsCompound = TENS.includes(prev) && prevValue !== undefined && n >= 1 && n <= 9 && WORD_VALUE.has(token);
      const partners = startsCompound || endsCompound ? [] : soundAlikeNumbers(n);
      if (partners.length === 0 && !beforeUnit && !beforeClock) return;
      const kind: Kind = beforeUnit ? 'dose' : beforeClock ? 'time' : 'number';
      return add(i, kind, [String(n), ...partners.map(String)]);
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
  return /^[\d:]+$/.test(option) ? option.split('').join(' ') : option;
}

export function toWords(text: string): Word[] {
  return text.split(/\s+/).filter(Boolean).map((t) => ({ text: t }));
}
