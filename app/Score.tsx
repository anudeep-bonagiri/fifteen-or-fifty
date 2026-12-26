'use client';
// How often the captions were wrong, and how often each rule said so. Short on top, every count one press away.
import type { Board, Results, RuleName, Tally } from './facts.ts';

const share = (n: number, of: number) => `${n} of ${of}`;
const pct = (n: number, of: number) => Math.round((100 * n) / of);
const RULES: [RuleName, string][] = [
  ['first', 'First rule: what the word is'], ['second', 'Second rule: six limits'], ['simple', 'One line: under 0.85'],
  ['two', 'Fourth rule: two listeners disagree'], ['five', 'Fifth rule: four signals. The page uses this'],
];
type SetName = 'first' | 'new' | 'fresh' | 'real' | 'unseen';
const SETS: [SetName, string][] = [
  ['unseen', 'New people in new rooms, 900 clips. No rule was tuned on them.'],
  ['real', 'Real people in real noise, 780 clips. Used to make the fifth rule. No other rule was tuned on them.'],
  ['fresh', 'Computer voices, fresh 60. Used to make the fifth rule. No other rule was tuned on them.'],
  ['new', 'Computer voices, next 60. Used to pick 0.85 and to tune the last two rules.'],
  ['first', 'Computer voices, first 60 clips. Used to tune the second rule and the last two.'],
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
  const { fresh, real, unseen } = results.sets;
  const u = unseen.total;
  const { simple: line, five } = u.rules;
  const still = results.still['unseen-still'];
  const language = real.by.firstLanguage;
  const against = (groups: [string, Tally][]) => groups.flatMap(([name, t]): [string, Tally, RuleName][] => [[`${name}, one line`, t, 'simple'], [`${name}, the page`, t, 'five']]);
  const byNoise = (levels: Board['levels']) => against(Object.entries(levels));
  const t = fresh.total;
  const { simple: one, two } = t.rules;
  const missed = unseen.total.misheard - five.caught;
  // "can't" printed as "can": mostly both listeners hear it the same wrong way.
  const swapped = fresh.mishearings.filter((m) => m.said === "can't" && m.heard.toLowerCase().replace(/\W/g, '') === 'can');
  return (
    <section className="score" id="score">
      <h2 className="box head">Does it work?</h2>
      <p className="box sum">
        On {u.clips} noisy clips of real people it was never tuned on, it flagged <strong>{share(five.caught, u.misheard)}</strong> misheard words and{' '}
        <strong>{share(five.rightFlagged, u.right)}</strong> right ones.
      </p>
      <p className="box tiny">
        The simple rule, any word with a low score, flagged {line.caught} and {line.rightFlagged}. I wrote down the pass mark before the run, and this one passed.
        It marks {pct(five.flaggedWords, u.words)}% of all words against {pct(line.flaggedWords, u.words)}%, and had the right answer on a button {five.offered} times against {line.offered}.
      </p>
      <p className="box tiny">
        An earlier test, with an earlier rule: {t.clips} clips of computer voices in a very loud hall. It flagged {share(two.caught, t.misheard)} misheard words, and bugged people about right words {two.rightFlagged} times
        instead of {one.rightFlagged}. The right answer was on a button {two.offered} times instead of {one.offered}.
      </p>
      <details className="more">
        <summary className="box tiny">The full test, all five rules</summary>
        <p className="box tiny">
          I tried five ways to decide which words to ask about. From the second one on, I wrote down what would count as better before
          the run. The page uses the last one.
        </p>
        {SETS.map(([k, name]) => <Table key={k} caption={name} rows={RULES.map(([r, label]) => [label, results.sets[k].total, r])} />)}
        <p className="box tiny">Risky words are numbers, clock times, dose units, can and can't.</p>
        <Table caption="New people in new rooms, by noise" rows={byNoise(unseen.levels)} />
        <Table caption="New people in new rooms, by where the voices are from" rows={against([['Meetings, AMI', unseen.by.source.ami], ['Accents, EdAcc', unseen.by.source.edacc], ['Requests with a time, SLURP', unseen.by.source.slurp]])} />
        <Table caption="The 780 clips before, by first language" rows={against([['English', language.English], ['Another language', language.another]])} />
        <ul className="misses">
          <li className="box tiny">It still missed {missed} of {u.misheard}. {u.nothing} of the {u.misheard} were never printed at all. On the lines with labelled accents the simple rule caught more, {unseen.by.source.edacc.rules.simple.caught} against {unseen.by.source.edacc.rules.five.caught}.</li>
          <li className="box tiny">With nobody speaking to the mic, it still asked in {still.five} of {still.clips} five-second clips of a noisy room, mostly because people talk in the background. The simple rule asked in {still.simple}.</li>
          <li className="box tiny">Computer voices: "can't" was printed as "can" {swapped.length} times, and only {swapped.filter((m) => m.caught.five).length} were flagged. Mostly both listeners heard "can".</li>
          <li className="box tiny">Accents came out unevenly, and all of them are in docs/TEST_PLAN.md.</li>
          <li className="box tiny">
            Whisper answered in {(unseen.secondMs.median / 1000).toFixed(1)} seconds in the middle case, and the slowest took {Math.round(unseen.secondMs.worst / 1000)}. After 6 seconds the page stops waiting and goes by the score.
          </li>
        </ul>
        <p className="box tiny">The plans written before each test are in docs/TEST_PLAN.md, and how a word is counted is at the top of scripts/scoreboard.mjs.</p>
      </details>
    </section>
  );
}
