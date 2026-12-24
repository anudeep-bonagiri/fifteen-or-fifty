'use client';
import { useEffect, useMemo, useState } from 'react';
import { tag, toWords, spellOut, type Flag } from '../lib/risk.ts';

const START = 'Take 50 milligrams at 9:15, and you can skip breakfast.';

export default function Page() {
  const [connected, setConnected] = useState<boolean | null>(null);
  const [text, setText] = useState(START);
  const [asking, setAsking] = useState<Flag | null>(null);
  // word position -> what the speaker tapped
  const [confirmed, setConfirmed] = useState<Record<number, string>>({});

  useEffect(() => {
    fetch('/api/token')
      .then((r) => r.json())
      .then((d) => setConnected(Boolean(d.connected)))
      .catch(() => setConnected(false));
  }, []);

  const words = useMemo(() => toWords(text), [text]);
  const flags = useMemo(() => tag(words), [words]);
  const flagAt = useMemo(() => new Map(flags.map((f) => [f.index, f])), [flags]);
  const share = words.length ? (flags.length / words.length) * 100 : 0;

  const change = (value: string) => {
    setText(value);
    setConfirmed({});
  };

  if (asking) {
    return (
      <main className="card" role="dialog" aria-label="Ask the speaker">
        <p className="cardAsk">Which one did you say?</p>
        <p className="cardHint">Tap it. No need to say it again.</p>
        <div className="cardButtons">
          {asking.options.map((o) => (
            <button
              key={o}
              className="big"
              onClick={() => {
                setConfirmed({ ...confirmed, [asking.index]: o });
                setAsking(null);
              }}
            >
              {spellOut(o)}
            </button>
          ))}
        </div>
        <button className="neither" onClick={() => setAsking(null)}>
          Neither. Go back.
        </button>
      </main>
    );
  }

  return (
    <main>
      <h1>Fifteen or Fifty</h1>
      <p className="lead">Captions that flag the risky numbers and let the speaker tap the right one.</p>

      <section className="status" aria-live="polite">
        {connected === null && <p>Checking the speech service.</p>}
        {connected === false && (
          <p>
            <strong>Not connected.</strong> The speech service has no key on this server, so live captions are off.
            Nothing on this page comes from speech yet.
          </p>
        )}
        {connected === true && (
          <p>
            <strong>Key found.</strong> Live captions are not wired to this page yet. Nothing on this page comes
            from speech yet.
          </p>
        )}
      </section>

      <section className="tryit">
        <label htmlFor="typed">
          <strong>Test tool: typed text, not speech.</strong> Type what a caption might print to see which words
          get a flag.
        </label>
        <textarea id="typed" rows={2} value={text} onChange={(e) => change(e.target.value)} />
      </section>

      <div className="split">
        <section className="pane">
          <h2>Plain captions</h2>
          <p className="caption">{words.map((w) => w.text).join(' ')}</p>
          <p className="note">Every word looks just as sure.</p>
        </section>

        <section className="pane">
          <h2>Fifteen or Fifty</h2>
          <p className="caption">
            {words.map((w, i) => {
              const flag = flagAt.get(i);
              if (!flag) return <span key={i}>{w.text} </span>;
              if (confirmed[i] !== undefined) {
                return (
                  <span key={i}>
                    <span className="ok">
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
                    onClick={() => setAsking(flag)}
                    aria-label={`${w.text}, could be ${flag.options.slice(1).join(' or ') || 'wrong'}. Tap to ask the speaker.`}
                  >
                    {label}
                  </button>{' '}
                </span>
              );
            })}
          </p>
          <p className="note">
            {flags.length} of {words.length} words flagged ({share.toFixed(0)}%). Tap an amber word, then hand the
            phone to the speaker.
          </p>
        </section>
      </div>

      <section className="score">
        <h2>Scoreboard</h2>
        <p>No results yet. The test on noisy clips has not been run, so there are no numbers to show.</p>
      </section>

      <footer>
        <p>
          Flags come from fixed rules and a sound-alike table built from the CMU pronouncing dictionary. A number is flagged when it has a sound-alike, comes before a dose unit, or is a clock time.
          Names are not flagged yet. Nothing you type is saved or sent.
        </p>
      </footer>
    </main>
  );
}
