'use client';
// How often the captions were wrong, and how often each rule said so. Short on top, every count one press away.
import type { Board, Results, RuleName, Tally } from './facts.ts';

const share = (n: number, of: number) => `${n} of ${of}`;
const pct = (n: number, of: number) => Math.round((100 * n) / of);
const RULES: [RuleName, string][] = [['first', 'First rule: what the word is'], ['second', 'Second rule: six limits'], ['simple', 'One line: under 0.85'], ['two', 'Two listeners disagree']];
const SETS: ['first' | 'new' | 'fresh' | 'real', string][] = [
  ['first', 'Computer voices, first 60 clips. Used to tune the second rule and the two listeners.'],
  ['new', 'Computer voices, next 60. Used to pick 0.85 and to tune the two listeners.'],
  ['fresh', 'Computer voices, fresh 60. No rule was tuned on them.'],
  ['real', 'Real people in real noise, 780 clips. No rule was tuned on them.'],
];

function Table({ caption, rows }: { caption: string; rows: [string, Tally, RuleName][] }) {
  return (
    <div className="boardwrap">
      <table className="board">
        <caption>{caption}</caption>
        <thead><tr><th scope="col" /><th scope="col">Misheard, flagged</th><th scope="col">Heard right, flagged too</th><th scope="col">All words marked</th></tr></thead>
        <tbody>
          {rows.map(([name, t, r]) => (
            <tr key={name}>
              <th scope="row">{name}</th><td>{share(t.rules[r].caught, t.misheard)}</td><td>{share(t.rules[r].rightFlagged, t.right)}</td><td>{pct(t.rules[r].flaggedWords, t.words)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Score({ results }: { results: Results }) {
  const { fresh, real } = results.sets;
  const r = real.total;
  const language = real.by.firstLanguage;
  const byNoise = (levels: Board['levels']) => Object.entries(levels).flatMap(([name, l]): [string, Tally, RuleName][] => [[`${name}, one listener`, l, 'simple'], [`${name}, two listeners`, l, 'two']]);
  const t = fresh.total;
  const { simple: one, two } = t.rules;
  const missed = fresh.mishearings.filter((m) => !m.caught.two);
  const silent = missed.filter((m) => !m.heard).length;
  // "can't" printed as "can": mostly both listeners hear it the same wrong way.
  const swapped = fresh.mishearings.filter((m) => m.said === "can't" && m.heard.toLowerCase().replace(/\W/g, '') === 'can');
  const voices = Object.values(fresh.byVoice).sort((a, b) => a.misheard / a.items - b.misheard / b.items);
  const [best, worst] = [voices[0], voices[voices.length - 1]];
  return (
    <section className="score" id="score">
      <h2 className="box head">Does it work?</h2>
      <p className="box sum">
        On {r.clips} noisy clips of real people it flagged <strong>{share(r.rules.two.caught, r.misheard)}</strong> misheard words and{' '}
        <strong>{share(r.rules.two.rightFlagged, r.right)}</strong> right ones.
      </p>
      <p className="box tiny">
        One listener alone flagged {r.rules.simple.caught} and {r.rules.simple.rightFlagged}, so two listeners didn't pass my own test. They mark fewer words,{' '}
        {pct(r.rules.two.flaggedWords, r.words)}% against {pct(r.rules.simple.flaggedWords, r.words)}%, and had the right answer on a button {r.rules.two.offered} times against {r.rules.simple.offered}.
      </p>
      <p className="box tiny">
        On {t.clips} clips of computer voices in made-up noise it flagged {share(two.caught, t.misheard)} and {share(two.rightFlagged, t.right)}. One listener: {one.caught} and {one.rightFlagged}.
      </p>
      <details className="more">
        <summary className="box tiny">The full test, all four rules</summary>
        <p className="box tiny">
          I tried four ways to decide which words to ask about. From the second one on, I wrote down what would count as better before
          the run. The page uses the last one: two different speech models hear the same sound, and a word is in doubt when they disagree.
        </p>
        {[...SETS].reverse().map(([k, name]) => <Table key={k} caption={name} rows={RULES.map(([r, label]) => [label, results.sets[k].total, r])} />)}
        <p className="box tiny">Risky words are numbers, clock times, dose units, can and can't.</p>
        <Table
          caption="Real people, by noise and first language"
          rows={[...byNoise(real.levels), ['first language English, two listeners', language.English, 'two'], ['another first language, two listeners', language.another, 'two']]}
        />
        <Table caption="Computer voices, fresh clips, by noise" rows={byNoise(fresh.levels)} />
        <ul className="misses">
          <li className="box tiny">Real people: {r.nothing} of the {r.misheard} misheard words were never printed at all. Accents came out unevenly, and all of them are in docs/TEST_PLAN.md.</li>
          <li className="box tiny">Computer voices: {silent} of the {missed.length} it missed were never printed at all. In a hall that loud it does not work.</li>
          <li className="box tiny">Computer voices: "can't" was printed as "can" {swapped.length} times, and only {swapped.filter((m) => m.caught.two).length} were flagged. Mostly both listeners heard "can".</li>
          <li className="box tiny">One computer voice had {share(best.misheard, best.items)} risky words misheard and another {share(worst.misheard, worst.items)}.</li>
          <li className="box tiny">
            On the real clips Whisper answered in {(real.secondMs.median / 1000).toFixed(1)} seconds in the middle case, and the slowest took {Math.round(real.secondMs.worst / 60000)} minutes. After 6 seconds the page stops waiting and goes by the score. Whisper doubles the cost, to about one cent a minute.
          </li>
        </ul>
        <p className="box tiny">The plans written before each test are in docs/TEST_PLAN.md, and how a word is counted is at the top of scripts/scoreboard.mjs.</p>
      </details>
    </section>
  );
}
