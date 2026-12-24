'use client';
// The working tool under the first screen: plain captions beside flagged captions, with the tap card.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { tag, toWords, spellOut, type Flag } from '../lib/risk.ts';
import type { Facts, Recorded } from './facts.ts';

const START = 'Take 50 milligrams at 9:15, and you can skip breakfast.';
const widthEm = (s: string) => [...s].reduce((n, ch) => n + (ch === ' ' ? 0.16 : /[\d]/.test(ch) ? 0.62 : ch === ':' ? 0.3 : 0.58), 0);

export default function Tool({ recorded, facts }: { recorded: Recorded | null; facts: Facts }) {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [text, setText] = useState(START);
  const [clipId, setClipId] = useState<string | null>(null);
  const [asking, setAsking] = useState<Flag | null>(null);
  // word position -> what the speaker tapped
  const [confirmed, setConfirmed] = useState<Record<number, string>>({});
  const player = useRef<HTMLAudioElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    fetch('/api/token')
      .then((r) => r.json())
      .then((d) => setConnected(Boolean(d.connected)))
      .catch(() => setConnected(false));
  }, []);

  const clip = recorded?.clips.find((c) => c.id === clipId) ?? null;
  const words = useMemo(() => (clip ? clip.heard : toWords(text)), [clip, text]);
  const flags = useMemo(() => tag(words), [words]);
  const flagAt = useMemo(() => new Map(flags.map((f) => [f.index, f])), [flags]);
  // the second word of a two-word number is shown inside the flag of the first
  const covered = useMemo(() => new Set(flags.flatMap((f) => (f.span > 1 ? [f.index + 1] : []))), [flags]);
  const share = words.length ? (flags.length / words.length) * 100 : 0;

  const change = (value: string) => {
    setText(value);
    setClipId(null);
    setConfirmed({});
  };
  const playClip = (id: string) => {
    setClipId(id);
    setConfirmed({});
  };
  useEffect(() => {
    if (clipId) void player.current?.play().catch(() => {});
  }, [clipId]);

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
    <main className="tool" id="tool">
      <h2 className="box head">Fifteen or Fifty</h2>
      <p className="box">For deaf and hard of hearing people: captions that flag the risky numbers and let the speaker tap the right one.</p>

      <section className="status" aria-live="polite">
        {connected === null && <p className="box">Checking the speech service.</p>}
        {connected === false && (
          <p className="box">
            <strong>Not connected.</strong> The speech service has no key on this server, so live captions are off.
            Nothing on this page comes from speech yet.
          </p>
        )}
        {connected === true && (
          <p className="box">
            <strong>Key found.</strong> Live captions are not wired to this page yet. Nothing on this page comes
            from speech yet.
          </p>
        )}
      </section>

      <section id="mic" className="row">
        <button className="chip" disabled>Use my mic</button>
        <p className="box tiny">The mic is off until live captions are wired to this page.</p>
      </section>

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

      <p className="box tiny" role="status">
        Showing: {clip ? `clip ${clip.id}, from the recorded run` : 'the typed text'}.
      </p>
      <div className="split">
        <section className="pane">
          <h2 className="box head">Plain captions</h2>
          <p className="caption plain">
            {words.map((w, i) => (
              <span key={i} className="w">{w.text} </span>
            ))}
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
          </p>
          <p className="box tiny">
            {flags.length} of {words.length} words flagged ({share.toFixed(0)}%). Tap an amber word, then hand the
            phone to the speaker.
          </p>
        </section>
      </div>

      <section className="score">
        <h2 className="box head">Scoreboard</h2>
        <p className="box">No results yet. The test on noisy clips has not been run, so there are no numbers to show.</p>
      </section>

      <details className="more">
        <summary className="box">How the flags are chosen, limits and sources</summary>
        <p className="box tiny">
          Flags come from fixed rules and a sound-alike table built from the CMU pronouncing dictionary. A number is flagged when it has a sound-alike, comes before a dose unit, or is a clock time.
          Names are not flagged yet. Nothing you type is saved or sent.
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
          This page flags a word, asks the speaker and records the tap. It is not a medical device and is not for clinical use.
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
