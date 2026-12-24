'use client';
// The working tool under the first screen: test clips, the mic and a typed box, each with plain captions beside
// flagged captions and the tap card.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { marks, toWords, spellOut, type Flag, type Word } from '../lib/risk.ts';
import type { Facts, Recorded, RuleTally } from './facts.ts';
import { MIC_SECONDS, useMic, type MicNote } from './useMic.ts';

const START = 'Take 50 milligrams at 9:15, and you can skip breakfast.';
const STILL = 'The clips and the typed box still work.';
const MIC_NOTES: Record<MicNote, [string, string]> = {
  refused: ['Mic refused.', `The browser did not allow the mic, so nothing was heard. ${STILL}`],
  nomic: ['No mic.', `This browser has no mic it can use, so nothing was heard. ${STILL}`],
  notoken: ['No token.', `The server could not get a token from the speech service, so live captions are off. ${STILL}`],
  limit: ['Limit reached.', `Too many starts from this network. Try again in ten minutes. ${STILL}`],
  closed: ['Connection closed.', 'The speech service closed the connection. The mic is off.'],
  timeout: [`Stopped after ${MIC_SECONDS} seconds.`, 'The mic is off.'],
  hidden: ['Stopped.', 'The page was hidden, so the mic was turned off.'],
  stopped: ['Stopped.', 'The mic is off.'],
};
const widthEm = (s: string) => [...s].reduce((n, ch) => n + (ch === ' ' ? 0.16 : /[\d]/.test(ch) ? 0.62 : ch === ':' ? 0.3 : 0.58), 0);

// The card the speaker answers. With no sound-alike to offer, or when none is right, they type what they said.
function Card({ flag, onSay, onClose }: { flag: Flag; onSay: (said: string) => void; onClose: () => void }) {
  const [typing, setTyping] = useState(flag.options.length === 0);
  const [said, setSaid] = useState('');
  return (
    <div className="card" role="dialog" aria-modal="true" aria-label="Ask the speaker">
      <p className="box cardAsk">{flag.options.length ? 'Which one did you say?' : 'That part was not clear. What did you say?'}</p>
      {!typing && (
        <div className="cardButtons">
          {flag.options.map((o, i) => (
            <button key={o} autoFocus={i === 0} className="slab big" style={{ '--w': widthEm(spellOut(o)) } as CSSProperties} onClick={() => onSay(o)}>
              <span className="num">{spellOut(o)}</span>
            </button>
          ))}
        </div>
      )}
      {typing && (
        <form className="cardType" onSubmit={(e) => { e.preventDefault(); if (said.trim()) onSay(said.trim()); }}>
          <input autoFocus value={said} onChange={(e) => setSaid(e.target.value)} aria-label="What you said" autoComplete="off" enterKeyHint="done" />
          <button className="chip go">That is what I said</button>
        </form>
      )}
      <p className="row">
        {!typing && <button className="chip" onClick={() => setTyping(true)}>Something else</button>}
        <button className="chip" onClick={onClose}>Go back</button>
      </p>
    </div>
  );
}

// Plain captions beside flagged captions, and the card that opens on a marked word.
function Captions({ words, soft }: { words: Word[]; soft?: ReactNode }) {
  const [asking, setAsking] = useState<Flag | null>(null);
  // word position -> what the speaker tapped
  const [confirmed, setConfirmed] = useState<Record<number, string>>({});
  const opener = useRef<HTMLElement | null>(null);
  const fresh = useRef<number | null>(null); // the word just confirmed, which takes the focus back from the card
  const found = useMemo(() => marks(words), [words]);
  const markAt = useMemo(() => new Map(found.map((f) => [f.index, f])), [found]);
  // the other words of a two-word number or a noisy line are shown inside the mark of the first
  const covered = useMemo(() => new Set(found.flatMap((f) => Array.from({ length: f.span - 1 }, (_, k) => f.index + k + 1))), [found]);
  const flags = found.filter((f) => f.ask).length;

  const close = () => {
    setAsking(null);
    opener.current?.focus();
  };
  useEffect(() => {
    if (!asking) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [asking]);

  return (
    <>
      <div className="split">
        <section className="pane">
          <h3 className="box">Plain captions</h3>
          <p className="caption plain">
            {words.map((w, i) => (
              <span key={i}>{w.text} </span>
            ))}
            {soft}
          </p>
        </section>

        <section className="pane">
          <h3 className="box">Flagged captions</h3>
          <p className="caption">
            {words.map((w, i) => {
              const mark = markAt.get(i);
              if (covered.has(i)) return null;
              if (!mark) return <span key={i}>{w.text} </span>;
              const printed = words.slice(i, i + mark.span).map((x) => x.text).join(' ');
              if (confirmed[i] !== undefined) {
                return (
                  <span key={i}>
                    <span
                      className="okword"
                      tabIndex={-1}
                      ref={(el) => {
                        if (!el || fresh.current !== i) return;
                        fresh.current = null;
                        el.focus({ preventScroll: true });
                      }}
                    >
                      {confirmed[i]} <small>✓ confirmed by speaker</small>
                    </span>{' '}
                  </span>
                );
              }
              const open = (e: { currentTarget: HTMLElement }) => {
                opener.current = e.currentTarget;
                setAsking(mark);
              };
              if (!mark.ask) {
                return (
                  <span key={i}>
                    <button className="heard" onClick={open} aria-label={`${printed}, scored high. Tap to ask the speaker anyway.`}>{printed}</button>{' '}
                  </span>
                );
              }
              const label = mark.kind === 'line' ? 'Too noisy. Say it again?' : `${mark.options.length ? mark.options.slice(0, 2).join(' / ') : printed}?`;
              return (
                <span key={i}>
                  {mark.kind === 'line' && <span className="noisy">{printed} </span>}
                  <button className="flag" data-kind={mark.kind} onClick={open} aria-label={`${printed}, may be wrong. Tap to ask the speaker.`}>
                    {label}
                  </button>{' '}
                </span>
              );
            })}
            {soft}
          </p>
          {found.length > 0 && (
            <p className="box tiny">
              {flags > 0 ? 'Tap an amber word to ask the speaker.' : 'No word scored low here.'}
              {flags < found.length && ' A thin line scored high. You can still tap it.'}
            </p>
          )}
        </section>
      </div>

      {asking && (
        <Card
          flag={asking}
          onClose={close}
          onSay={(said) => {
            fresh.current = asking.index;
            setConfirmed({ ...confirmed, [asking.index]: said });
            setAsking(null);
          }}
        />
      )}
    </>
  );
}

const share = (n: number, of: number) => `${n} of ${of}`;

// How often the captions were wrong and how often each rule said so. Short on top, every count one press away.
function Score({ board }: { board: Facts['scoreboard'] }) {
  const test = board?.new;
  if (!board || !test) return null;
  const t = test.total;
  const { first, now } = t.rules;
  const line = (name: string, rule: RuleTally, of: { misheard: number; right: number; words: number }) => (
    <tr key={name}>
      <th scope="row">{name}</th><td>{share(rule.caught, of.misheard)}</td><td>{share(rule.rightFlagged, of.right)}</td><td>{Math.round((100 * rule.flaggedWords) / of.words)}%</td>
    </tr>
  );
  const heads = (what: string) => (
    <thead><tr><th scope="col">{what}</th><th scope="col">Misheard, flagged</th><th scope="col">Heard right, flagged too</th><th scope="col">Words marked</th></tr></thead>
  );
  const missed = test.mishearings.filter((m) => !m.now);
  const calm = Object.entries(test.levels).filter(([name]) => name !== 'loud').map(([, l]) => l);
  const sum = (of: (l: (typeof calm)[number]) => number) => calm.reduce((n, l) => n + of(l), 0);
  // The voices it treats best and worst.
  const voices = Object.values(test.byVoice);
  const heard = [...voices].sort((a, b) => a.misheard / a.items - b.misheard / b.items);
  const alarms = [...voices].sort((a, b) => a.rightFlagged / a.right - b.rightFlagged / b.right);
  const last = voices.length - 1;
  return (
    <section className="score" id="score">
      <h2 className="box head">How often is it wrong?</h2>
      <p className="box sum">
        On {t.clips} new clips the captions misheard <strong>{t.misheard}</strong> risky words. This rule flagged{' '}
        <strong>{now.caught}</strong> and missed <strong>{now.missed}</strong>. My first rule flagged {first.caught}.
      </p>
      <p className="box tiny">
        It also flagged {now.rightFlagged} of the {t.right} heard right. The first rule flagged {first.rightFlagged}. Voices and noise are synthetic.
      </p>
      <details className="more">
        <summary className="box tiny">The full test, and what it missed</summary>
        <div className="boardwrap">
          <table className="board">
            {heads('')}
            <tbody>
              {line('First rule, first 60 clips', board.first.total.rules.first, board.first.total)}
              {line('New rule, same clips, tuned on them', board.first.total.rules.now, board.first.total)}
              {line('First rule, 60 new clips', first, t)}
              {line('New rule, 60 new clips', now, t)}
            </tbody>
          </table>
        </div>
        <p className="box tiny">
          I wrote the new rule down, then made {test.sentences} new sentences with other voices, doses and times, sent them
          through Deepgram ({test.model}) once at three noise levels, and changed no limit after. Risky words are numbers,
          clock times, dose units, can and can't.
        </p>
        <div className="boardwrap">
          <table className="board">
            {heads('New rule, new clips')}
            <tbody>{Object.entries(test.levels).map(([name, l]) => line(`${name}, noise ${l.noiseDb} dB`, l.rules.now, l))}</tbody>
          </table>
        </div>
        <p className="box tiny">
          Before the run I set the bar: more caught than the first rule, fewer false alarms, at least half caught, and at
          most 30% of the right ones flagged. It met the first three. It flagged {Math.round((100 * now.rightFlagged) / t.right)}% of the right ones, so it failed the last.
        </p>
        <p className="box tiny">
          Most of the gain is in the loud clips. In the quiet and cafe clips it caught {sum((l) => l.rules.now.caught)} of{' '}
          {sum((l) => l.misheard)} and the first rule caught {sum((l) => l.rules.first.caught)}. {now.byLine} of the {now.caught} it caught sat in a line
          marked as too noisy, which is why it marks more words in all.
        </p>
        <p className="box tiny">
          It does not treat every voice the same. Of the {voices.length} voices, one had {share(heard[0].misheard, heard[0].items)} risky words misheard
          and another {share(heard[last].misheard, heard[last].items)}. False alarms ran from {share(alarms[0].rightFlagged, alarms[0].right)} right words to{' '}
          {share(alarms[last].rightFlagged, alarms[last].right)}. Real accents may differ more.
        </p>
        <p className="box tiny">The {missed.length} it missed:</p>
        <ul className="misses">
          {missed.map((m, i) => (
            <li key={i} className="box tiny">
              {m.level}, clip {m.clip}: said "{m.said}", caption printed {m.heard ? `"${m.heard}"` : 'nothing'}.
            </li>
          ))}
        </ul>
        <p className="box tiny">How a word is counted, and the plan written before the test, are at the top of scripts/scoreboard.mjs.</p>
      </details>
    </section>
  );
}

export default function Tool({ recorded, facts }: { recorded: Recorded | null; facts: Facts }) {
  const [connected, setConnected] = useState(false);
  // With no speech key the mic cannot work, so its section and its link are not shown. The page starts as "off" in layout.tsx.
  useEffect(() => { document.body.dataset.speech = connected ? 'on' : 'off'; }, [connected]);
  const [text, setText] = useState(START);
  const [typing, setTyping] = useState(false); // the typed box is open
  const [playing, setPlaying] = useState<{ id: string; run: number } | null>(null); // a second press plays it again, unanswered
  const mic = useMic();
  const [micRun, setMicRun] = useState(0); // which press of "Use my mic" is on show, 0 for none
  const player = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    fetch('/api/token')
      .then((r) => r.json())
      .then((d) => setConnected(Boolean(d.connected)))
      .catch(() => setConnected(false));
  }, []);

  const clip = recorded?.clips.find((c) => c.id === playing?.id) ?? null;
  const typedWords = useMemo(() => toWords(text), [text]);

  const playClip = (id: string) => {
    // a clip played into an open mic would caption itself
    mic.stop();
    setMicRun(0);
    setPlaying({ id, run: (playing?.run ?? 0) + 1 });
  };
  const useMyMic = () => {
    player.current?.pause();
    setPlaying(null);
    setMicRun(micRun + 1);
    void mic.start();
  };
  useEffect(() => {
    if (!playing || !player.current) return;
    player.current.currentTime = 0;
    void player.current.play().catch(() => {});
  }, [playing]);
  // "Play a test clip" on the first screen plays the one with a misheard time
  const playRef = useRef(playClip);
  playRef.current = playClip;
  useEffect(() => {
    const go = () => playRef.current(recorded?.clips[0]?.id ?? '');
    window.addEventListener('play-test-clip', go);
    return () => window.removeEventListener('play-test-clip', go);
  }, []);

  // Words the speech service may still change. Shown soft, never flagged.
  const soft = (
    <span className="soft">
      {mic.interim.map((w) => w.text).join(' ')}
      {mic.finals.length + mic.interim.length === 0 && 'Waiting for words.'}
    </span>
  );

  return (
    <main className="tool" id="tool">
      {recorded && recorded.clips.length > 0 && (
        <section id="clips">
          <h2 className="box head">Test clips</h2>
          <p className="box tiny">Press one. Recorded run, synthetic voices and cafe noise.</p>
          <p className="row">
            {recorded.clips.map((c) => (
              <button key={c.id} className="chip" aria-pressed={clip?.id === c.id} onClick={() => playClip(c.id)}>
                {c.name}
              </button>
            ))}
          </p>
          {clip && (
            <>
              <audio ref={player} controls preload="none" src={`/clips/${clip.id}.m4a`} />
              <p className="box said">The voice said: {clip.said}</p>
              <Captions key={playing?.run} words={clip.heard} />
            </>
          )}
        </section>
      )}

      <section id="mic">
        <h2 className="box head">Live captions</h2>
        <p className="row">
          {mic.state === 'off' ? (
            <button className="chip go" onClick={useMyMic} disabled={!connected}>Use my mic</button>
          ) : (
            <button className="chip go" onClick={() => mic.stop()}>Stop</button>
          )}
          {mic.state === 'asking' && <span className="box" role="status">Waiting for you to allow the mic.</span>}
          {mic.state === 'connecting' && <span className="box" role="status">Connecting to the speech service.</span>}
          {mic.state === 'listening' && (
            <span className="box on" data-mic="listening">
              <strong role="status">Listening.</strong> Stops by itself in {mic.left} s.
            </span>
          )}
        </p>
        {mic.state === 'off' && mic.note && (
          <p className="box" role="status" data-mic={mic.note}>
            <strong>{MIC_NOTES[mic.note][0]}</strong> {MIC_NOTES[mic.note][1]}
          </p>
        )}
        <p className="box tiny">
          The sound from your mic goes to Deepgram to be turned into words. This page keeps nothing. It stops by itself
          after {MIC_SECONDS} seconds.
        </p>
        {micRun > 0 && (mic.state === 'listening' || mic.finals.length > 0) && <Captions key={micRun} words={mic.finals} soft={soft} />}
      </section>

      <details className="more" onToggle={(e) => setTyping(e.currentTarget.open)}>
        <summary className="box">Type your own sentence</summary>
        <label htmlFor="typed" className="box tiny">Test tool: typed text, not speech.</label>
        <textarea id="typed" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
        {typing && <Captions key={text} words={typedWords} />}
      </details>

      <Score board={facts.scoreboard} />

      <details className="more">
        <summary className="box">How it works, limits and sources</summary>
        <p className="box tiny">
          For deaf and hard of hearing people. The page flags a word, asks the speaker and records the tap. A flag is a
          question, not a fix: a flagged word is right only after the speaker taps. It is not for clinical use.
        </p>
        <p className="box tiny">
          Deepgram hears the words and gives each one a score. Fixed rules read the scores. A number, time or dose unit is
          flagged under 0.95. A plain word is flagged under 0.85 where a number belongs, like after "room", and under 0.6
          anywhere. A line with too many low words is marked as too noisy. The second guess comes from a sound-alike table
          built from the CMU pronouncing dictionary.
        </p>
        <p className="box tiny">
          Typed text has no scores, so every number with a sound-alike is flagged there. Names are not flagged yet. Nothing
          you type is saved or sent. With the mic on, only final words are flagged, so a flag does not come and go.
        </p>
        <p className="box tiny">
          The table holds {facts.tableWords} words and {facts.pairs} sound-alike pairs. On a public-domain play of{' '}
          {facts.playWords.toLocaleString('en-US')} words it raises {facts.playFlags} flags. A play is not the same as live talk.
        </p>
        <p className="box tiny">
          The first screen is a made-up sentence, not speech. It asks about the three numbers the tagger flags. The tool
          also flags milligrams against kilograms. The time it shows is counted in your browser.
        </p>
        {recorded && (
          <p className="box tiny">
            The captions under the test clips are what the speech service sent back in the recorded run of {recorded.when}.
            The cafe sound and the voices are made with macOS voices. No real person is recorded.
          </p>
        )}
        <p className="box tiny">
          Sources:{' '}
          <a href="https://github.com/cmusphinx/cmudict" target="_blank" rel="noopener noreferrer">CMU pronouncing dictionary</a>.{' '}
          <a href="https://www.gutenberg.org/ebooks/844" target="_blank" rel="noopener noreferrer">The Importance of Being Earnest, Project Gutenberg</a>.{' '}
          Type: <a href="https://www.brailleinstitute.org/freefont/" target="_blank" rel="noopener noreferrer">Atkinson Hyperlegible, Braille Institute</a>, SIL Open Font License.
        </p>
      </details>

      <p className="box tiny">Educational prototype. Not a medical device.</p>
    </main>
  );
}
