'use client';
// The working tool under the first screen: test clips, the mic and a typed box. The captions themselves are in Captions.tsx.
import { useEffect, useMemo, useRef, useState } from 'react';
import { answer, freeze, fromWords, saidAgain } from '../lib/lines.ts';
import { PLAIN } from '../lib/ask.ts';
import { toWords, UNSURE, type Word } from '../lib/risk.ts';
import Captions, { type Mode } from './Captions.tsx';
import type { Facts, Recorded } from './facts.ts';
import Score from './Score.tsx';
import { MIC_SECONDS, useMic, WARN_SECONDS, type MicNote } from './useMic.ts';

const START = 'Go to room 15 at 9:50 and bring $18.';
const REPO = 'https://github.com/anudeep-bonagiri/fifteen-or-fifty';
const STILL = 'The clips and the typed box still work.';
const KEPT = 'Your lines and answers are still here.';
const MIC_NOTES: Record<MicNote, [string, string]> = {
  refused: ['Mic refused.', `The browser did not allow the mic, so nothing was heard. ${STILL}`],
  nomic: ['No mic.', `This browser has no mic it can use, so nothing was heard. ${STILL}`],
  notoken: ['No token.', `The server could not get a token from the speech service, so live captions are off. ${STILL}`],
  limit: ['Limit reached.', `Too much mic time from this network. Try again later. ${STILL}`],
  closed: ['Connection closed.', `The speech service closed the connection. The mic is off. ${KEPT}`],
  timeout: [`Stopped after ${MIC_SECONDS / 60} minutes.`, KEPT],
  hidden: ['Stopped.', `The page was hidden, so the mic was turned off. ${KEPT}`],
  stopped: ['Stopped.', `The mic is off. ${KEPT}`],
};
const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

// Captions of words that are all there from the start: a saved clip, with what the second listener heard, or typed text.
function Fixed({ words, second = null, mode }: { words: Word[]; second?: Word[] | null; mode: Mode }) {
  const [heard, set] = useState(() => fromWords(words, second));
  return (
    <Captions
      heard={heard} mode={mode}
      freeze={(id) => set((h) => freeze(h, id))}
      answer={(id, key, said) => set((h) => answer(h, id, key, said))}
      again={(id, yes) => set((h) => saidAgain(h, id, yes))}
    />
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
    setPlaying({ id, run: (playing?.run ?? 0) + 1 });
  };
  const useMyMic = () => {
    player.current?.pause();
    setPlaying(null);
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
  const interim = mic.interim.map((w) => w.text).join(' ');
  const lines = mic.heard.lines.length;
  const test = facts.results.sets.unseen.total;
  const soft = mic.state === 'listening' && <span className="soft">{interim || (lines === 0 && 'Waiting for words.')}</span>;

  return (
    <main className="tool" id="tool">
      <p className="box">
        For deaf and hard of hearing people reading captions at a desk, a gate or a till. The person who said the number
        confirms it, so nobody has to hear it. On {test.clips} noisy clips of real people it caught {test.rules.five.caught} of{' '}
        {test.misheard} misheard words. A simple cutoff caught {test.rules.simple.caught}, and asked about more right ones.{' '}
        <a href="#score">See the test</a>. <a href={REPO} target="_blank" rel="noopener noreferrer">Code on GitHub</a>
      </p>

      {recorded && recorded.clips.length > 0 && (
        <section id="clips">
          <h2 className="box head">Test clips</h2>
          <p className="box tiny">Press one. Saved runs, computer voices and made-up noise.</p>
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
              {clip.note && <p className="box tiny">{clip.note}</p>}
              <Fixed key={playing?.run} words={clip.heard} second={clip.second} mode="clip" />
            </>
          )}
        </section>
      )}

      <section id="mic">
        <h2 className="box head">Live captions</h2>
        <p className="row">
          {mic.state === 'off' ? (
            <button className="chip go" onClick={useMyMic} disabled={!connected}>{lines > 0 ? 'Go on listening' : 'Use my mic'}</button>
          ) : (
            <button className="chip go" onClick={() => mic.stop()}>Stop</button>
          )}
          {mic.state === 'off' && lines > 0 && <button className="chip" onClick={mic.clear}>Clear it all</button>}
          {mic.state === 'asking' && <span className="box" role="status">Waiting for you to allow the mic.</span>}
          {mic.state === 'connecting' && <span className="box" role="status">Connecting to the speech service.</span>}
          {mic.state === 'listening' && (
            <span className="box on" data-mic="listening">
              <strong role="status">Listening.</strong> Stops by itself in {clock(mic.left)}.
            </span>
          )}
          {mic.state === 'listening' && mic.left <= WARN_SECONDS && mic.more !== 'refused' && (
            <button className="chip go" onClick={() => void mic.goOn()} disabled={mic.more === 'asking'}>Keep listening</button>
          )}
          {mic.state === 'listening' && mic.more === 'refused' && <span className="box" role="status">No more time from this network for now.</span>}
        </p>
        {mic.state === 'off' && mic.note && (
          <p className="box" role="status" data-mic={mic.note}>
            <strong>{MIC_NOTES[mic.note][0]}</strong> {MIC_NOTES[mic.note][1]}
          </p>
        )}
        <p className="box tiny">
          The sound from your mic goes to Deepgram, where two different models listen to it. Words show at once and turn amber
          about a second later. This page saves nothing. Ask the other person first.
        </p>
        {mic.state === 'listening' && !mic.second && <p className="box tiny">The second listener is not answering, so words are flagged by their score alone.</p>}
        {(mic.state === 'listening' || lines > 0) && (
          <Captions
            heard={mic.heard} mode={mic.state === 'listening' ? 'live' : 'off'} soft={soft} interim={interim}
            freeze={mic.freeze} answer={mic.answer} again={mic.again}
          />
        )}
      </section>

      <details className="more" onToggle={(e) => setTyping(e.currentTarget.open)}>
        <summary className="box">Type your own sentence</summary>
        <label htmlFor="typed" className="box tiny">Test tool: typed text, not speech.</label>
        <textarea id="typed" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
        {typing && <Fixed key={text} words={typedWords} mode="typed" />}
      </details>

      <Score results={facts.results} />

      <details className="more">
        <summary className="box">How it works, limits and sources</summary>
        <p className="box tiny">
          For deaf and hard of hearing people. The page flags a word, asks the speaker and records the tap. A flag is a
          question, not a fix: a flagged word is right only after the speaker taps. It is not for clinical use.
        </p>
        <p className="box tiny">
          Two speech models hear the same sound: Deepgram nova-3 writes the caption, and Whisper large listens again. A number, a
          time, a unit, or a can or can't is flagged when the two disagree. Any other word is flagged when Whisper did not hear it
          and nova-3 scored it under {PLAIN}. The page also asks when Whisper heard more than the caption shows, when Whisper heard
          no words at all, and when nova-3 showed words and then dropped them. The card offers both readings, then a sound-alike.
        </p>
        <p className="box tiny">
          Whisper sometimes makes up words when nobody speaks, so it never writes in the caption. If it does not answer, any word
          that scored under {UNSURE} is flagged. Typed text has no sound, so every number with a sound-alike is flagged there. Nothing
          you type is saved or sent. Names are not flagged yet.
        </p>
        <p className="box tiny">
          The table holds {facts.tableWords} words. Compared sound by sound, they make {facts.pairs.number} number pairs like fifteen and
          fifty, {facts.pairs.unit} pairs of units, and {facts.pairs.negation} pairs like can and can't. On a public-domain play of{' '}
          {facts.playWords.toLocaleString('en-US')} words it raises {facts.playFlags} flags. A play is not the same as live talk.
        </p>
        <p className="box tiny">
          The first screen is a made-up sentence, not speech. It asks about the three numbers the typed-text rule flags.
          The time it shows is counted in your browser.
        </p>
        {recorded && (
          <p className="box tiny">
            The captions under the test clips are what the two speech models sent back in the saved runs of {recorded.when}.
            The noise and the voices are made with macOS voices. No real person is recorded.
          </p>
        )}
        <p className="box tiny">
          Sources:{' '}
          <a href="https://github.com/cmusphinx/cmudict" target="_blank" rel="noopener noreferrer">CMU pronouncing dictionary</a>.{' '}
          <a href="https://www.gutenberg.org/ebooks/844" target="_blank" rel="noopener noreferrer">The Importance of Being Earnest, Project Gutenberg</a>.{' '}
          Test only: real voices from <a href="https://groups.inf.ed.ac.uk/edacc/" target="_blank" rel="noopener noreferrer">EdAcc</a>, CC BY-SA 4.0, and{' '}
          <a href="https://github.com/pswietojanski/slurp" target="_blank" rel="noopener noreferrer">SLURP</a>, CC BY-NC 4.0. And from{' '}
          <a href="https://groups.inf.ed.ac.uk/ami/corpus/" target="_blank" rel="noopener noreferrer">AMI</a>, CC BY 4.0. Real noise from{' '}
          <a href="https://zenodo.org/records/1227121" target="_blank" rel="noopener noreferrer">DEMAND</a>, CC BY 4.0.{' '}
          Type: <a href="https://www.brailleinstitute.org/freefont/" target="_blank" rel="noopener noreferrer">Atkinson Hyperlegible, Braille Institute</a>, SIL Open Font License.
        </p>
      </details>

      <p className="box tiny">Educational prototype. Not a medical device.</p>
    </main>
  );
}
