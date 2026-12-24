'use client';
// The working tool under the first screen: plain captions beside flagged captions, with the tap card.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { tag, toWords, spellOut, type Flag } from '../lib/risk.ts';
import type { Facts, Recorded } from './facts.ts';
import { MIC_SECONDS, useMic, type MicNote } from './useMic.ts';

const START = 'Take 50 milligrams at 9:15, and you can skip breakfast.';
const STILL = 'The clips and the typed box below still work.';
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

export default function Tool({ recorded, facts }: { recorded: Recorded | null; facts: Facts }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [text, setText] = useState(START);
  const [clipId, setClipId] = useState<string | null>(null);
  const [asking, setAsking] = useState<Flag | null>(null);
  // word position -> what the speaker tapped
  const [confirmed, setConfirmed] = useState<Record<number, string>>({});
  const mic = useMic();
  const [fromMic, setFromMic] = useState(false);
  const player = useRef<HTMLAudioElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    fetch('/api/token')
      .then((r) => r.json())
      .then((d) => setConnected(Boolean(d.connected)))
      .catch(() => setConnected(false));
  }, []);

  const clip = recorded?.clips.find((c) => c.id === clipId) ?? null;
  const words = useMemo(() => (fromMic ? mic.finals : clip ? clip.heard : toWords(text)), [fromMic, mic.finals, clip, text]);
  const flags = useMemo(() => tag(words), [words]);
  const flagAt = useMemo(() => new Map(flags.map((f) => [f.index, f])), [flags]);
  // the second word of a two-word number is shown inside the flag of the first
  const covered = useMemo(() => new Set(flags.flatMap((f) => (f.span > 1 ? [f.index + 1] : []))), [flags]);
  const share = words.length ? (flags.length / words.length) * 100 : 0;

  const change = (value: string) => {
    mic.stop();
    setFromMic(false);
    setText(value);
    setClipId(null);
    setConfirmed({});
  };
  const playClip = (id: string) => {
    // a clip played into an open mic would caption itself
    mic.stop();
    setFromMic(false);
    setClipId(id);
    setConfirmed({});
  };
  const useMyMic = () => {
    player.current?.pause();
    setClipId(null);
    setConfirmed({});
    setFromMic(true);
    void mic.start();
  };
  useEffect(() => {
    if (clipId) void player.current?.play().catch(() => {});
  }, [clipId]);
  // "Play a test clip" on the first screen plays the one with a misheard time
  const playRef = useRef(playClip);
  playRef.current = playClip;
  useEffect(() => {
    const go = () => { playRef.current('02'); if (player.current) { player.current.currentTime = 0; void player.current.play().catch(() => {}); } };
    window.addEventListener('play-test-clip', go);
    return () => window.removeEventListener('play-test-clip', go);
  }, []);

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

  const sb = facts.scoreboard;
  // Words the speech service may still change. Shown soft, never flagged.
  const soft = fromMic && (
    <span className="soft">
      {mic.interim.map((w) => w.text).join(' ')}
      {words.length + mic.interim.length === 0 && (mic.state === 'off' ? 'No words were heard.' : 'Waiting for words.')}
    </span>
  );

  // The two caption panes. With the mic they sit right under the Stop button, so both stay in view on a phone.
  const captions = (
    <>
      <p className="box tiny" role="status">
        Showing:{' '}
        {fromMic
          ? mic.state === 'off' ? 'what the mic heard before it stopped' : 'live captions from your mic'
          : clip ? `clip ${clip.id}, from the recorded run` : 'the typed text'}.
      </p>
      <div className="split">
        <section className="pane">
          <h2 className="box head">Plain captions</h2>
          <p className="caption plain">
            {words.map((w, i) => (
              <span key={i} className="w">{w.text} </span>
            ))}
            {soft}
          </p>
          <p className="box tiny">Every word looks just as sure.</p>
        </section>

        <section className="pane">
          <h2 className="box head">Fifteen or Fifty</h2>
          <p className="caption">
            {words.map((w, i) => {
              const flag = flagAt.get(i);
              if (covered.has(i)) return null;
              if (!flag) return <span key={i} className="w">{w.text} </span>;
              if (confirmed[i] !== undefined) {
                return (
                  <span key={i} className="w">
                    <span className="okword">
                      {confirmed[i]} <small>✓ confirmed by speaker</small>
                    </span>{' '}
                  </span>
                );
              }
              const label = flag.options.length > 1 ? `${flag.options.slice(0, 2).join(' / ')}?` : `${flag.options[0]}?`;
              return (
                <span key={i} className="w">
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
          <p className="box tiny">
            {flags.length} of {words.length} words flagged ({share.toFixed(0)}%). Tap an amber word, then hand the
            phone to the speaker.
          </p>
        </section>
      </div>
    </>
  );

  return (
    <main className="tool" id="tool">
      <h2 className="box head">Fifteen or Fifty</h2>
      <p className="box">For deaf and hard of hearing people: captions that flag the risky numbers and let the speaker tap the right one.</p>

      <section id="mic">
        <h2 className="box head">Live captions</h2>
        <p className="row">
          {mic.state === 'off' ? (
            <button className="chip go" onClick={useMyMic} disabled={connected !== true}>Use my mic</button>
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
        {connected === null && <p className="box tiny">Checking the speech service.</p>}
        {connected === false && (
          <p className="box">
            <strong>Not connected.</strong> The speech service has no key on this server, so the mic is off. {STILL}
          </p>
        )}
        {mic.state === 'off' && mic.note && (
          <p className="box" role="status" data-mic={mic.note}>
            <strong>{MIC_NOTES[mic.note][0]}</strong> {MIC_NOTES[mic.note][1]}
          </p>
        )}
        <p className="box tiny">
          When you press it, the sound from your mic goes to Deepgram to be turned into words. This page keeps nothing.
          It stops by itself after {MIC_SECONDS} seconds.
        </p>
      </section>

      {fromMic && captions}

      <section id="clips">
        <h2 className="box head">Test clips</h2>
        {recorded && recorded.clips.length > 0 ? (
          <>
            <p className="box tiny">
              A replay, not live. Synthetic voices over synthetic cafe noise, no real person. The captions are what the
              speech service sent back in the recorded run of {recorded.when} ({recorded.noise}).
            </p>
            <p className="row">
              {recorded.clips.map((c) => (
                <button key={c.id} className="chip" aria-pressed={clipId === c.id} onClick={() => playClip(c.id)}>
                  Play clip {c.id}
                </button>
              ))}
            </p>
            {clip && (
              <div className="clipnow">
                <audio ref={player} controls preload="none" src={`/clips/${clip.id}.m4a`} />
                <p className="box tiny">The voice said: {clip.said}</p>
              </div>
            )}
            {clip && !fromMic && captions}
          </>
        ) : (
          <p className="box tiny">No recorded run yet, so there are no clips to replay.</p>
        )}
      </section>

      <section className="tryit">
        <label htmlFor="typed" className="box">
          <strong>Test tool: typed text, not speech.</strong> Type what a caption might print to see which words
          get a flag.
        </label>
        <textarea id="typed" rows={2} value={text} onChange={(e) => change(e.target.value)} />
      </section>

      {!fromMic && !clip && captions}

      <section className="score" id="score">
        <h2 className="box head">Scoreboard</h2>
        {!sb ? (
          <p className="box">No results yet. The test on noisy clips has not been run, so there are no numbers to show.</p>
        ) : (
          <>
            <p className="box">
              {sb.total.clips} test clips, each sent once through Deepgram ({sb.model}) on {sb.when.slice(0, 10)}. They hold{' '}
              {sb.total.items} risky words: numbers, clock times, dose units, can and can't. The captions misheard{' '}
              <strong>{sb.total.misheard}</strong>. My rules flagged <strong>{sb.total.caught}</strong> of those{' '}
              {sb.total.misheard} and missed <strong>{sb.total.missed}</strong>. They also flagged {sb.total.rightFlagged} of the{' '}
              {sb.total.right} that were heard right.
            </p>
            <p className="box">
              Where the misses are: {sb.total.lost} of the {sb.total.misheard} were dropped or printed as a plain word, and{' '}
              {sb.total.lostCaught} of those got a flag. A flag can only sit on a word the caption prints.{' '}
              {sb.total.asNumber} were printed as another number, and {sb.total.asNumberCaught} of those were flagged.
            </p>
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
            {sb.mishearings.length > 0 && (
              <details className="more">
                <summary className="box tiny">All {sb.mishearings.length} mishearings, flagged or not</summary>
                <ul className="misses">
                  {sb.mishearings.map((m, i) => (
                    <li key={i} className="box tiny">
                      {m.level}, clip {m.clip}: said "{m.said}", caption printed "{m.heard || 'nothing'}".{' '}
                      <strong>{m.flagged ? 'Flagged.' : 'Not flagged.'}</strong>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="box tiny">
              The voices and the cafe noise are synthetic, made with macOS voices. No real person is in the test, so these
              counts say nothing yet about real rooms or real voices. {sb.total.flags} of {sb.total.words} caption words
              carried a flag ({((sb.total.flags / sb.total.words) * 100).toFixed(0)}%), because every test sentence is packed with
              numbers. The noise figure is the noise level against the voice. A flag is a question, not a fix: a flagged
              word is right only after the speaker taps. How a word is counted is written at the top of
              scripts/scoreboard.mjs.
            </p>
          </>
        )}
      </section>

      <details className="more">
        <summary className="box">How the flags are chosen, limits and sources</summary>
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
          above also flags milligrams against kilograms. The time it shows is counted in your browser.
        </p>
        <p className="box tiny">
          This page flags a word, asks the speaker and records the tap. It is an educational prototype. It is not a medical device and is not for clinical use.
        </p>
        <p className="box tiny">
          Sources:{' '}
          <a href="https://github.com/cmusphinx/cmudict" target="_blank" rel="noopener noreferrer">CMU pronouncing dictionary</a>.{' '}
          <a href="https://www.gutenberg.org/ebooks/844" target="_blank" rel="noopener noreferrer">The Importance of Being Earnest, Project Gutenberg</a>.{' '}
          Type: <a href="https://www.brailleinstitute.org/freefont/" target="_blank" rel="noopener noreferrer">Atkinson Hyperlegible, Braille Institute</a>, SIL Open Font License.
          The cafe sound and the voices are synthetic, made with macOS voices.
        </p>
      </details>

      {asking && (
        <div className="card" role="dialog" aria-modal="true" aria-label="Ask the speaker">
          <p className="box cardAsk">Which one did you say?</p>
          <p className="box cardHint">Tap it. No need to say it again.</p>
          <div className="cardButtons">
            {asking.options.map((o, i) => (
              <button
                key={o}
                autoFocus={i === 0}
                className="slab big"
                style={{ '--w': widthEm(spellOut(o)) } as CSSProperties}
                onClick={() => {
                  setConfirmed({ ...confirmed, [asking.index]: o });
                  close();
                }}
              >
                <span className="num">{spellOut(o)}</span>
              </button>
            ))}
          </div>
          <button className="chip neither" onClick={close}>
            Neither. Go back.
          </button>
        </div>
      )}
    </main>
  );
}
