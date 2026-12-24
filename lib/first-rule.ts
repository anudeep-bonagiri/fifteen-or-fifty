// The first flag rule, kept as it was on 2026-12-24 so the rule in lib/risk.ts can be compared with it.
// It flags a number by what it is, not by its score: any number with a sound-alike, before a unit, or a clock time.
// The page does not use it. Only scripts/scoreboard.mjs does.
import { SOUNDALIKE } from './soundalike.ts';
import { clean, DIGITS, GLUED, soundAlikeNumbers, TENS, UNIT_SHORT, valueOf, WORD_VALUE, type Word } from './risk.ts';

const LOW = 0.7;
const CLOCK_WORDS = new Set(['am', 'pm', 'a.m', 'p.m', "o'clock", 'oclock']);
// These words joined the table after this rule, so it must not see them.
const LATER = new Set(['millimeter', 'millimeters']);
const partnersOf = (word: string) => SOUNDALIKE[word].partners.filter((p) => !LATER.has(p.word));

function unitOf(token: string): string | null {
  if (UNIT_SHORT[token]) return UNIT_SHORT[token];
  return SOUNDALIKE[token]?.group === 'unit' && !LATER.has(token) ? token : null;
}
const isNumber = (token: string) => DIGITS.test(token) || WORD_VALUE.has(token) || token === 'hundred' || token === 'thousand';

export function firstRule(words: Word[]): { index: number; span: number }[] {
  const tokens = words.map((w) => clean(w.text));
  const flags: { index: number; span: number }[] = [];
  const add = (index: number, span = 1) => { flags.push({ index, span }); };
  const onesAfterTens = (i: number) => {
    const v = WORD_VALUE.get(tokens[i] ?? '');
    return TENS.includes(tokens[i - 1] ?? '') && v !== undefined && v >= 1 && v <= 9;
  };
  tokens.forEach((token, i) => {
    if (/^\d{1,2}:\d{2}$/.test(token) || GLUED.test(token)) return add(i);
    if (onesAfterTens(i)) return;
    if (DIGITS.test(token) || WORD_VALUE.has(token)) {
      const span = onesAfterTens(i + 1) ? 2 : 1;
      const after = tokens[i + span] ?? '';
      const partners = span === 2 ? [] : soundAlikeNumbers(WORD_VALUE.get(token) ?? valueOf(token));
      if (partners.length || unitOf(after) !== null || CLOCK_WORDS.has(after)) add(i, span);
      return;
    }
    const unit = unitOf(token);
    if (unit && isNumber(tokens[i - 1] ?? '')) {
      if (partnersOf(unit).length) add(i);
      return;
    }
    const c = words[i].confidence;
    if (SOUNDALIKE[token]?.group === 'negation' && c !== undefined && c < LOW) add(i);
  });
  return flags;
}
