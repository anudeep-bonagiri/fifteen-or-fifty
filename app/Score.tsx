'use client';
// How often the captions were wrong, and how often each rule said so. Short on top, every count one press away.
import type { Board, Results, RuleName, Tally } from './facts.ts';

const share = (n: number, of: number) => `${n} of ${of}`;
const pct = (n: number, of: number) => Math.round((100 * n) / of);
const RULES: [RuleName, string][] = [['first', 'First rule: what the word is'], ['second', 'Second rule: six limits'], ['simple', 'One line: under 0.85'], ['two', 'Two listeners disagree']];
const SETS: ['first' | 'new' | 'fresh', string][] = [
  ['first', 'First 60 clips. Used to tune the second rule and the two listeners.'],
  ['new', 'Next 60. Used to pick 0.85 and to tune the two listeners.'],
  ['fresh', 'Fresh 60. No rule was tuned on them.'],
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
  const { fresh } = results.sets;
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
        On {t.clips} fresh, noisy clips it flagged <strong>{share(two.caught, t.misheard)}</strong> misheard words and{' '}
        <strong>{share(two.rightFlagged, t.right)}</strong> right ones. With one listener it was {one.caught} and {one.rightFlagged}.
      </p>
      <p className="box tiny">
        What was really said was on a button {two.offered} times, up from {one.offered}. It still misses {two.missed}. Computer voices, made-up noise.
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
          caption="Fresh clips, by noise"
          rows={Object.entries(fresh.levels).flatMap(([name, l]): [string, Tally, RuleName][] => [[`${name}, one listener`, l, 'simple'], [`${name}, two listeners`, l, 'two']])}
        />
        <ul className="misses">
          <li className="box tiny">{silent} of the {missed.length} it missed were never printed at all. In a hall that loud it does not work.</li>
          <li className="box tiny">"Can't" was printed as "can" {swapped.length} times, and only {swapped.filter((m) => m.caught.two).length} were flagged. Mostly both listeners heard "can".</li>
          <li className="box tiny">One voice had {share(best.misheard, best.items)} risky words misheard and another {share(worst.misheard, worst.items)}. Real accents may differ as much.</li>
          <li className="box tiny">
            Whisper answered in {(fresh.secondMs.median / 1000).toFixed(1)} seconds in the middle case and {(fresh.secondMs.worst / 1000).toFixed(1)} at worst. It doubles the cost, to about one cent a minute.
          </li>
        </ul>
        <p className="box tiny">The plans written before each test are in docs/TEST_PLAN.md, and how a word is counted is at the top of scripts/scoreboard.mjs.</p>
      </details>
    </section>
  );
}
