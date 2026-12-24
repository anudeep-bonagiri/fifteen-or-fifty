'use client';
// How often the captions were wrong, and how often each rule said so. Short on top, every count one press away.
import type { Board, Results, RuleName, Tally } from './facts.ts';

const share = (n: number, of: number) => `${n} of ${of}`;
const pct = (n: number, of: number) => Math.round((100 * n) / of);
const RULES: [RuleName, string][] = [['first', 'First rule: what the word is'], ['second', 'Second rule: six limits'], ['simple', 'One line: under 0.85']];
const SETS: ['first' | 'new' | 'fresh', string][] = [
  ['first', 'First 60 clips. The second rule was tuned on them.'],
  ['new', 'Next 60. The 0.85 was picked after seeing them.'],
  ['fresh', 'Fresh 60. No rule had seen them.'],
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
  const { first, fresh, new: second } = results.sets;
  const t = fresh.total;
  const now = t.rules.simple;
  const missed = fresh.mishearings.filter((m) => !m.caught.simple);
  const silent = missed.filter((m) => !m.heard).length;
  // "can't" printed as "can": the score is mostly high, so no rule that reads the score can see it.
  const swapped = fresh.mishearings.filter((m) => m.said === "can't" && m.heard.toLowerCase().replace(/\W/g, '') === 'can');
  const voices = Object.values(fresh.byVoice).sort((a, b) => a.misheard / a.items - b.misheard / b.items);
  const [best, worst] = [voices[0], voices[voices.length - 1]];
  return (
    <section className="score" id="score">
      <h2 className="box head">How often is it wrong?</h2>
      <p className="box sum">
        In an echoing hall the captions misheard <strong>{t.misheard}</strong> of {t.items} risky words. This page flagged{' '}
        <strong>{now.caught}</strong> of those and missed <strong>{now.missed}</strong>.
      </p>
      <p className="box tiny">
        It also flagged {now.rightFlagged} of the {t.right} heard right, and marked {pct(now.flaggedWords, t.words)}% of all words. {t.clips} clips, computer voices, made-up noise.
      </p>
      <details className="more">
        <summary className="box tiny">A one-line rule beat mine. The full test.</summary>
        <p className="box tiny">
          I had a rule with six limits. A review pointed out that one line, "flag any word under 0.85", might beat it. So I wrote
          down both rules and what would count as better, made {fresh.sentences} new sentences, and sent them through Deepgram ({fresh.model})
          once at three noise levels. The one line won, so the page uses it.
        </p>
        {[...SETS].reverse().map(([k, name]) => <Table key={k} caption={name} rows={RULES.map(([r, label]) => [label, results.sets[k].total, r])} />)}
        <p className="box tiny">
          Risky words are numbers, clock times, dose units, can and can't. The better rule is the one with the higher share of
          misheard words flagged, less the share of right ones flagged.
        </p>
        <Table caption="The rule on this page, on the fresh clips" rows={Object.entries(fresh.levels).map(([name, l]) => [`${name}, noise ${l.noiseDb > 0 ? '+' : ''}${l.noiseDb} dB`, l, 'simple'])} />
        <ul className="misses">
          <li className="box tiny">{silent} of the {missed.length} it missed were never printed at all, so there was nothing to flag.</li>
          <li className="box tiny">"Can't" was printed as "can" {swapped.length} times, and only {swapped.filter((m) => m.caught.simple).length} were flagged. The rest scored high.</li>
          <li className="box tiny">
            The word that was really said is rarely on a button: {now.offered} of {t.misheard} here, {second.total.rules.simple.offered} of {second.total.misheard} and{' '}
            {first.total.rules.simple.offered} of {first.total.misheard} in the first two sets. So the card also takes "something else".
          </li>
          <li className="box tiny">One voice had {share(best.misheard, best.items)} risky words misheard and another {share(worst.misheard, worst.items)}. Real accents may differ as much.</li>
        </ul>
        <p className="box tiny">The plans written before each test are in docs/TEST_PLAN.md, and how a word is counted is at the top of scripts/scoreboard.mjs.</p>
      </details>
    </section>
  );
}
