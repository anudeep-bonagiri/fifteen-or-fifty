// Server only. Everything the page shows as a number or a sound row is read here from files in the repo:
// the CMU dictionary, the sound-alike table, the play used by the flag budget test, and docs/PROOF.md.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { SOUNDALIKE } from '../lib/soundalike.ts';
import { tag, toWords, type Word } from '../lib/risk.ts';

const root = process.cwd();
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

const NAMES: Record<number, string> = {
  8: 'eight', 9: 'nine', 13: 'thirteen', 14: 'fourteen', 15: 'fifteen', 16: 'sixteen', 17: 'seventeen',
  18: 'eighteen', 19: 'nineteen', 30: 'thirty', 40: 'forty', 50: 'fifty', 60: 'sixty', 70: 'seventy',
  80: 'eighty', 90: 'ninety',
};
const VOWELS = new Set('AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW'.split(' '));

export type Cell = { a: string | null; b: string | null; same: boolean };
export type Rows = { a: string; b: string; cells: Cell[]; apart: number };

// Same costs as scripts/build_table.py, with the path kept so the two rows can be lined up.
function align(a: string[], b: string[]): { cost: number; cells: Cell[] } {
  const cost = (x: string, y: string) => (x === y ? 0 : VOWELS.has(x) && VOWELS.has(y) ? 0.6 : 1);
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost(a[i - 1], b[j - 1]));
  const cells: Cell[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + cost(a[i - 1], b[j - 1])) {
      cells.unshift({ a: a[i - 1], b: b[j - 1], same: a[i - 1] === b[j - 1] });
      i--; j--;
    } else if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      cells.unshift({ a: a[i - 1], b: null, same: false });
      i--;
    } else {
      cells.unshift({ a: null, b: b[j - 1], same: false });
      j--;
    }
  }
  return { cost: d[a.length][b.length], cells };
}

let dict: Map<string, string[][]> | null = null;
function sounds(word: string): string[][] {
  if (!dict) {
    dict = new Map();
    const wanted = new Set(Object.values(NAMES));
    for (const line of read('data/cmudict/cmudict.dict').split('\n')) {
      const [head, ...phones] = line.split(' #')[0].trim().split(/\s+/);
      const base = head.split('(')[0];
      if (!wanted.has(base)) continue;
      dict.set(base, [...(dict.get(base) ?? []), phones.map((p) => p.replace(/[012]$/, ''))]);
    }
  }
  return dict.get(word) ?? [];
}

// The CMU rows for two number words, lined up, taking the closest pair of pronunciations.
export function soundRows(a: string, b: string): Rows | null {
  let best: { cost: number; cells: Cell[] } | null = null;
  for (const pa of sounds(a)) for (const pb of sounds(b)) {
    const got = align(pa, pb);
    if (!best || got.cost < best.cost) best = got;
  }
  return best && { a, b, cells: best.cells, apart: best.cells.filter((c) => !c.same).length };
}

// "9:15" and "9:50" differ in the minutes, so the rows are fifteen over fifty.
function differingWords(x: string, y: string): [string, string] | null {
  const px = x.split(':').map(Number);
  const py = y.split(':').map(Number);
  for (let k = 0; k < px.length; k++) if (px[k] !== py[k]) return NAMES[px[k]] && NAMES[py[k]] ? [NAMES[px[k]], NAMES[py[k]]] : null;
  return null;
}

export type Round = { index: number; options: [string, string]; rows: Rows | null };

// The scene asks about the numbers and times the real tagger flags in this sentence.
export const SCENE_SENTENCE = 'take 15 milligrams at 9:15 for 18 days';
export function sceneRounds(): Round[] {
  return tag(toWords(SCENE_SENTENCE))
    .filter((f) => f.kind !== 'unit' && f.options.length > 1)
    .map((f) => {
      const options: [string, string] = [f.options[0], f.options[1]];
      const w = differingWords(options[0], options[1]);
      return { index: f.index, options, rows: w && soundRows(w[0], w[1]) };
    });
}

// One row of the scoreboard, as scripts/scoreboard.mjs counts it. The counting rule is at the top of that script.
export type Tally = { clips: number; items: number; misheard: number; caught: number; missed: number; right: number; rightFlagged: number; otherFlags: number; words: number; flags: number; asNumber: number; asNumberCaught: number; lost: number; lostCaught: number };
export type Mishearing = { level: string; clip: string; kind: string; said: string; heard: string; flagged: boolean; score: number | null };
export type Scoreboard = {
  when: string;
  model: string;
  sentences: number;
  levels: Record<string, Tally & { noiseDb: number }>;
  total: Tally;
  byKind: Record<string, { items: number; misheard: number; caught: number; missed: number; rightFlagged: number }>;
  mishearings: Mishearing[];
};
export type Facts = { tableWords: number; pairs: number; playWords: number; playFlags: number; scoreboard: Scoreboard | null };
export function facts(): Facts {
  const entries = Object.values(SOUNDALIKE);
  const raw = read('data/talk/earnest.txt');
  const words = toWords(raw.slice(raw.indexOf('*** START'), raw.indexOf('*** END')));
  // Written by `npm run scoreboard`. With no file the page says there are no results.
  const scoreboard = existsSync(path.join(root, 'data/results.json')) ? (JSON.parse(read('data/results.json')) as Scoreboard) : null;
  return {
    tableWords: entries.length,
    pairs: entries.reduce((n, e) => n + e.partners.length, 0) / 2,
    playWords: words.length,
    playFlags: tag(words).length,
    scoreboard,
  };
}

export type Clip = { id: string; said: string; heard: Word[] };
export type Recorded = { when: string; noise: string; clips: Clip[] };

// The newest passing spike run in docs/PROOF.md: what each synthetic clip said, what came back, and each word's score.
export function recorded(ids: string[]): Recorded | null {
  if (!existsSync(path.join(root, 'docs/PROOF.md'))) return null;
  const runs = read('docs/PROOF.md').split(/^## /m).filter((r) => /^\S+ \S+ PASS command: `npm run -s spike`/.test(r));
  const run = runs[runs.length - 1];
  if (!run) return null;
  const clips: Clip[] = [];
  const re = /^Clip (\d+) said:\s+(.+)\n\s+heard:\s+.+\n\s+(.+=\d\.\d\d.*)$/gm;
  for (let m = re.exec(run); m; m = re.exec(run)) {
    if (!ids.includes(m[1])) continue;
    const heard = m[3].trim().split(/\s+/).map((t) => {
      const at = t.lastIndexOf('=');
      return { text: t.slice(0, at), confidence: Number.parseFloat(t.slice(at + 1)) };
    });
    clips.push({ id: m[1], said: m[2].trim(), heard });
  }
  clips.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  return { when: run.slice(0, 16), noise: /Noise level: ([^.]+)\./.exec(run)?.[1] ?? '', clips };
}
