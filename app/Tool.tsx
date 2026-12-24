'use client';
// The working tool under the first screen: test clips, the mic and a typed box, each with plain captions beside
// flagged captions and the tap card.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { tag, toWords, spellOut, type Flag, type Word } from '../lib/risk.ts';
import type { Facts, Recorded } from './facts.ts';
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

// Plain captions beside flagged captions, and the card that opens on an amber word.
function Captions({ words, soft }: { words: Word[]; soft?: ReactNode }) {
  const [asking, setAsking] = useState<Flag | null>(null);
  // word position -> what the speaker tapped
  const [confirmed, setConfirmed] = useState<Record<number, string>>({});
  const opener = useRef<HTMLElement | null>(null);
  const fresh = useRef<number | null>(null); // the word just confirmed, which takes the focus back from the card
  const flags = useMemo(() => tag(words), [words]);
  const flagAt = useMemo(() => new Map(flags.map((f) => [f.index, f])), [flags]);
  // the second word of a two-word number is shown inside the flag of the first
  const covered = useMemo(() => new Set(flags.flatMap((f) => (f.span > 1 ? [f.index + 1] : []))), [flags]);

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
              const flag = flagAt.get(i);
              if (covered.has(i)) return null;
              if (!flag) return <span key={i}>{w.text} </span>;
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
              const label = flag.options.length > 1 ? `${flag.options.slice(0, 2).join(' / ')}?` : `${flag.options[0]}?`;
              return (
                <span key={i}>
                  <button
                    className="flag"
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      setAsking(flag);
                    }}
                    aria-label={`${w.text}, could be ${flag.options.slice(1).join(' or ') || 'wrong'}. Tap to ask the speaker.`}
                  >
                    {label}
                  </button>{' '}
                </span>
              );
            })}
            {soft}
          </p>
          {flags.length > 0 && <p className="box tiny">{flags.length} of {words.length} words flagged. Tap an amber word to ask the speaker.</p>}
        </section>
      </div>

      {asking && (
        <div className="card" role="dialog" aria-modal="true" aria-label="Ask the speaker">
          <p className="box cardAsk">Which one did you say?</p>
          <div className="cardButtons">
            {asking.options.map((o, i) => (
              <button
                key={o}
                autoFocus={i === 0}
                className="slab big"
                style={{ '--w': widthEm(spellOut(o)) } as CSSProperties}
                onClick={() => {
                  fresh.current = asking.index;
                  setConfirmed({ ...confirmed, [asking.index]: o });
                  setAsking(null);
                }}
              >
                <span className="num">{spellOut(o)}</span>
              </button>
            ))}
          </div>
          <button className="chip" onClick={close}>
            Neither, go back
          </button>
        </div>
      )}
    </>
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
    const go = () => playRef.current('02');
    window.addEventListener('play-test-clip', go);
    return () => window.removeEventListener('play-test-clip', go);
  }, []);

  const sb = facts.scoreboard;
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
          <p className="box tiny">Recorded run. Synthetic voices and cafe noise.</p>
          <p className="row">
            {recorded.clips.map((c) => (
              <button key={c.id} className="chip" aria-pressed={clip?.id === c.id} onClick={() => playClip(c.id)}>
                Play clip {c.id}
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

      <section className="score" id="score">
        <h2 className="box head">Scoreboard</h2>
        {!sb ? (
          <p className="box">No results yet. The test on noisy clips has not been run, so there are no numbers to show.</p>
        ) : (
          <>
            <p className="box sum">
              {sb.total.clips} test clips, {sb.total.items} risky words. The captions misheard <strong>{sb.total.misheard}</strong>.
              My rules flagged <strong>{sb.total.caught}</strong> of those {sb.total.misheard} and missed{' '}
              <strong>{sb.total.missed}</strong>.
            </p>
            <p className="box tiny">
              The voices and the cafe noise are synthetic, so these counts say nothing yet about real rooms or real voices.
            </p>
            <details className="more">
              <summary className="box tiny">All {sb.mishearings.length} mishearings, flagged or not</summary>
              <div className="boardwrap">
                <table className="board">
                  <thead>
                    <tr><th scope="col">Noise</th><th scope="col">Risky words</th><th scope="col">Misheard</th><th scope="col">Flagged</th><th scope="col">Missed</th><th scope="col">Right, flagged too</th></tr>
                  </thead>
                  <tbody>
                    {Object.entries(sb.levels).map(([name, t]) => (
                      <tr key={name}>
                        <th scope="row">{name} <small>{t.noiseDb} dB</small></th><td>{t.items}</td><td>{t.misheard}</td><td>{t.caught}</td><td>{t.missed}</td><td>{t.rightFlagged} of {t.right}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="box tiny">
                {sb.total.lost} of the {sb.total.misheard} were dropped or printed as a plain word, and {sb.total.lostCaught} of
                those got a flag. A flag can only sit on a word the caption prints. {sb.total.asNumber} were printed as another
                number, and {sb.total.asNumberCaught} of those were flagged.
              </p>
              <ul className="misses">
                {sb.mishearings.map((m, i) => (
                  <li key={i} className="box tiny">
                    {m.level}, clip {m.clip}: said "{m.said}", caption printed "{m.heard || 'nothing'}".{' '}
                    <strong>{m.flagged ? 'Flagged.' : 'Not flagged.'}</strong>
                  </li>
                ))}
              </ul>
              <p className="box tiny">
                Each clip was sent once through Deepgram ({sb.model}) on {sb.when.slice(0, 10)}. Risky words are numbers,
                clock times, dose units, can and can't. The rules also flagged {sb.total.rightFlagged} of the {sb.total.right}{' '}
                that were heard right. {sb.total.flags} of {sb.total.words} caption words carried a flag
                ({((sb.total.flags / sb.total.words) * 100).toFixed(0)}%), because every test sentence is packed with numbers.
              </p>
              <p className="box tiny">
                The noise figure is the noise level against the voice. How a word is counted is written at the top of
                scripts/scoreboard.mjs.
              </p>
            </details>
          </>
        )}
      </section>

      <details className="more">
        <summary className="box">How it works, limits and sources</summary>
        <p className="box tiny">
          For deaf and hard of hearing people. The page flags a word, asks the speaker and records the tap. A flag is a
          question, not a fix: a flagged word is right only after the speaker taps. It is not for clinical use.
        </p>
        <p className="box tiny">
          Flags come from fixed rules and a sound-alike table built from the CMU pronouncing dictionary. A number is flagged when it has a sound-alike, comes before a dose unit, or is a clock time.
          Names are not flagged yet. Nothing you type is saved or sent. With the mic on, only final words are flagged, so a flag does not come and go.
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
            The captions under the test clips are what the speech service sent back in the recorded run of {recorded.when},{' '}
            {recorded.noise}. The cafe sound and the voices are made with macOS voices. No real person is recorded.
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
