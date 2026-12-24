'use client';
// The first screen: the phone on the counter, turned round to face the speaker.
// Every pair and sound row comes from the real tagger and the CMU table (see facts.ts). Nothing here is speech.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { spellOut } from '../lib/risk.ts';
import type { Facts, Round, Rows } from './facts.ts';

type Box = { x: number; y: number; w: number; h: number; font: number };
type Flight = { value: string; from: Box; to: Box };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cls = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

// One swing of the phone: past the mark by `over` degrees, then back onto it.
const swing = (from: number, to: number, over: number): Keyframe[] => [
  { rotate: `${from}deg`, easing: 'cubic-bezier(.5,0,.25,1)' },
  { rotate: `${to + over}deg`, offset: 0.78, easing: 'cubic-bezier(.4,0,.4,1)' },
  { rotate: `${to}deg` },
];

// Rough width of a spelled-out number in ems, so the numerals can fill the slab.
const widthEm = (s: string) => [...s].reduce((n, ch) => n + (ch === ' ' ? 0.16 : ch === ':' ? 0.3 : 0.62), 0);

export function Tiles({ rows, col, label }: { rows: Rows; col?: boolean; label?: string }) {
  const say = (k: 'a' | 'b') => rows.cells.map((c) => c[k]).filter(Boolean).join(' ');
  const place = (i: number, j: number) => ({ '--i': i, '--j': j }) as CSSProperties;
  const extraA = rows.cells.some((c) => c.a && !c.b);
  const extraB = rows.cells.some((c) => c.b && !c.a);
  const n = rows.cells.length;
  // When the one extra sound is the last of the top word, the label takes the row above and the tall tile stands beside it.
  const head = !!label && !col && !extraB && rows.cells.every((c, k) => (k === n - 1 ? c.a && !c.b : c.a && c.b));
  const o = head ? 1 : 0;
  const grid = (
    <div
      className={cls('tiles', col && 'col', head && 'lead', !head && extraA && 'up', extraB && 'down')}
      role="img"
      aria-label={`${label ? `${label}. ` : ''}Sounds from the CMU dictionary. ${rows.a}: ${say('a')}. ${rows.b}: ${say('b')}. ${rows.apart} apart.`}
    >
      {head && <span className="thead" style={{ gridColumn: `1 / ${n + 1}`, gridRow: 1 }}>{label}</span>}
      <span className="tword" style={place(1, 1 + o)}>{rows.a}</span>
      <span className="tword" style={place(1, 2 + o)}>{rows.b}</span>
      {rows.cells.map((c, k) =>
        c.a && c.b ? (
          [
            <span key={`a${k}`} className={cls('t', !c.same && 'diff')} style={place(k + 2, 1 + o)}>{c.a}</span>,
            <span key={`b${k}`} className={cls('t', !c.same && 'diff')} style={place(k + 2, 2 + o)}>{c.b}</span>,
          ]
        ) : (
          [
            <span
              key={`x${k}`}
              className={cls('t diff tall', c.a ? 'up' : 'down')}
              style={head ? ({ '--i': k + 2, gridRow: '1 / 3' } as CSSProperties) : place(k + 2, c.a ? 1 : 2)}
            >
              {c.a ?? c.b}
            </span>,
            <span key={`o${k}`} className="t none" style={place(k + 2, (c.a ? 2 : 1) + o)} />,
          ]
        ),
      )}
    </div>
  );
  if (head || !label) return grid;
  return (
    <>
      {grid}
      <p className="box tiny same">{label}</p>
    </>
  );
}

export default function Scene({ sentence, rounds, facts }: { sentence: string; rounds: Round[]; facts: Facts }) {
  const words = sentence.split(' ');
  const roundOf = new Map(rounds.map((r, k) => [r.index, k]));
  // A line may only break before the word that leads into a flag, so a number keeps its unit and no line ends on "for".
  const phrases: number[][] = [];
  words.forEach((_, i) => {
    if (i === 0 || roundOf.has(i + 1)) phrases.push([]);
    phrases[phrases.length - 1].push(i);
  });

  const [typed, setTyped] = useState(0);
  const [round, setRound] = useState(0);
  const [view, setView] = useState<'reader' | 'speaker'>('reader');
  const [phase, setPhase] = useState<'intro' | 'ask' | 'busy' | 'done'>('intro');
  const [picks, setPicks] = useState<string[]>([]);
  const [pressed, setPressed] = useState<number | null>(null);
  const [fallen, setFallen] = useState<number | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [sound, setSound] = useState(false);

  const wrap = useRef<HTMLDivElement>(null);
  const cap = useRef<HTMLParagraphElement>(null);
  const flyer = useRef<HTMLDivElement>(null);
  const slabs = useRef<(HTMLButtonElement | null)[]>([]);
  const slots = useRef<(HTMLSpanElement | null)[]>([]);
  const noise = useRef<HTMLAudioElement>(null);
  const voice = useRef<HTMLAudioElement>(null);
  const angle = useRef(0);
  const run = useRef(0);
  const still = useRef(false); // reduced motion: hard cuts, no swing
  const soundOn = useRef(false);
  const t0 = useRef<number | null>(null);

  const turn = (ms: number, over: number) => {
    const el = wrap.current;
    if (!el) return;
    const from = angle.current;
    angle.current = from + 180;
    el.style.rotate = `${angle.current % 360}deg`;
    if (!still.current) el.animate(swing(from, from + 180, over), { duration: ms });
  };

  const toSpeaker = () => {
    setView('speaker');
    setPhase('ask');
    if (angle.current % 360 === 0) turn(900, 5);
    if (t0.current === null) t0.current = performance.now();
    if (soundOn.current) {
      void noise.current?.play();
      if (voice.current) {
        voice.current.currentTime = 0;
        void voice.current.play();
      }
    }
  };

  // Beat 1: the caption types itself, waits, and the phone is turned round.
  const intro = async () => {
    const id = ++run.current;
    if (still.current) {
      setTyped(words.length);
      toSpeaker();
      return;
    }
    await sleep(150);
    for (let i = 1; i <= words.length; i++) {
      if (run.current !== id) return;
      setTyped(i);
      await sleep(110);
    }
    await sleep(1600);
    if (run.current === id) toSpeaker();
  };

  useEffect(() => {
    still.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    void intro();
    return () => {
      run.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Room at the far edge for the reader's caption line, which shrinks there after the turn.
  useEffect(() => {
    const el = cap.current;
    if (!el || !wrap.current) return;
    const set = () => {
      wrap.current?.style.setProperty('--caph', `${el.offsetHeight}px`);
      wrap.current?.style.setProperty('--capb', `${el.offsetTop + el.offsetHeight}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    return () => ro.disconnect();
  }, []);

  // While it waits, the phone is nudged across the counter every five seconds.
  useEffect(() => {
    if (phase !== 'ask') return;
    const el = wrap.current;
    const timer = setInterval(() => {
      if (still.current || !el || document.hidden) return;
      const a = angle.current;
      el.animate(
        [{ rotate: `${a}deg` }, { rotate: `${a + 2}deg`, offset: 0.3, easing: 'cubic-bezier(.3,0,.3,1)' }, { rotate: `${a}deg` }],
        { duration: 800, easing: 'cubic-bezier(.2,.8,.3,1)' },
      );
    }, 5000);
    return () => clearInterval(timer);
  }, [phase, round]);

  // The chosen number stays upright on screen while the scene turns under it, and shrinks into its slot.
  useLayoutEffect(() => {
    const el = flyer.current;
    if (!flight || !el) return;
    const { from, to } = flight;
    const opts: KeyframeAnimationOptions = { duration: 650, fill: 'forwards' };
    const glide = { ...opts, easing: 'cubic-bezier(.55,0,.2,1)' };
    el.animate(swing(180, 0, 3), opts);
    el.animate([{ translate: `${from.x}px ${from.y}px` }, { translate: `${to.x}px ${to.y}px` }], glide);
    el.querySelector('.flybg')?.animate([{ scale: '1 1' }, { scale: `${to.w / from.w} ${to.h / from.h}` }], glide);
    el.querySelector('.flynum')?.animate([{ scale: '1' }, { scale: `${to.font / from.font}` }], glide);
  }, [flight]);

  const pick = async (i: number) => {
    if (phase !== 'ask') return;
    const id = ++run.current;
    const value = rounds[round].options[i];
    const last = round === rounds.length - 1;
    setPhase('busy');
    wrap.current?.getAnimations().forEach((a) => a.cancel());

    if (!still.current) {
      setPressed(i);
      await sleep(90);
      setFallen(1 - i);
      await sleep(400);
      const w = wrap.current;
      const slab = slabs.current[i];
      const slot = slots.current[round];
      const c = cap.current;
      if (w && slab && slot && c && run.current === id) {
        const wr = w.getBoundingClientRect();
        const sr = slab.getBoundingClientRect();
        const num = slab.querySelector('.num');
        setFlight({
          value,
          from: {
            x: wr.right - (sr.left + sr.width / 2),
            y: wr.bottom - (sr.top + sr.height / 2),
            w: sr.width,
            h: sr.height,
            font: num ? Number.parseFloat(getComputedStyle(num).fontSize) : 100,
          },
          to: {
            x: c.offsetLeft + slot.offsetLeft + slot.offsetWidth / 2,
            y: c.offsetTop + slot.offsetTop + slot.offsetHeight / 2,
            w: slot.offsetWidth,
            h: slot.offsetHeight,
            font: Number.parseFloat(getComputedStyle(slot).fontSize),
          },
        });
        setView('reader');
        turn(650, 3);
        await sleep(660);
      }
    }
    if (run.current !== id) return;

    // The word goes green, and the room goes quiet.
    noise.current?.pause();
    voice.current?.pause();
    setPicks((p) => [...p, value]);
    setFlight(null);
    setPressed(null);
    setFallen(null);
    if (last) {
      if (t0.current !== null) setSeconds((performance.now() - t0.current) / 1000);
      if (still.current) {
        setView('reader');
        turn(0, 0);
      }
      setPhase('done');
      return;
    }
    if (still.current) {
      setRound(round + 1);
      setPhase('ask');
      return;
    }
    await sleep(1000);
    if (run.current !== id) return;
    setRound(round + 1);
    await sleep(1300);
    if (run.current === id) toSpeaker();
  };

  const again = async () => {
    const id = ++run.current;
    t0.current = null;
    setPicks([]);
    setRound(0);
    setSeconds(null);
    setPhase('intro');
    if (!still.current) await sleep(900);
    if (run.current === id) toSpeaker();
  };

  const skipIntro = () => {
    if (phase !== 'intro' || picks.length) return;
    run.current++;
    setTyped(words.length);
    toSpeaker();
  };

  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    soundOn.current = on;
    if (on && phase === 'ask') void noise.current?.play();
    if (!on) {
      noise.current?.pause();
      voice.current?.pause();
    }
  };

  const now = rounds[Math.min(round, rounds.length - 1)];
  const asking = view === 'speaker' || phase === 'busy';
  const [optA, optB] = now.options;

  return (
    <section className="scene" data-view={view} data-phase={phase} onPointerDown={skipIntro} aria-label="Try it: you are the speaker">
      <div className="turn" ref={wrap}>
        {/* The reader's side. It reads upright before the turn and upside down on the far edge after it. */}
        <div className="reader">
          <div className="top" aria-hidden={view === 'speaker'}>
            <p className="box name">Fifteen or Fifty</p>
            <p className="box claim">Captions that flag risky numbers. The reader turns the phone. The speaker taps.</p>
          </div>
          <p className="cap" ref={cap} aria-hidden={view === 'speaker'}>
            <span className="sample">Sample caption. Typed, not speech.</span>
            {phrases.map((ph, n) => [
              n > 0 && ' ',
              <span key={n} className="ph">
                {ph.map((i, j) => {
                  const w = words[i];
                  const k = roundOf.get(i);
                  const shown = i < typed || phase !== 'intro' || picks.length > 0;
                  const caret = phase === 'intro' && picks.length === 0 && i === typed - 1 && typed < words.length && <span className="caret" />;
                  const gap = j > 0 && ' ';
                  if (k === undefined) return [gap, <span key={i} className={cls('w', !shown && 'wait')}>{w}{caret}</span>];
                  const r = rounds[k];
                  const done = k < picks.length;
                  const open = !done && k === round && asking;
                  return [
                    gap,
                    <span key={i} className={cls('w', !shown && 'wait')}>
                      <span
                        ref={(el) => {
                          slots.current[k] = el;
                        }}
                        className={cls('flagged', done && 'ok', open && 'open')}
                      >
                        <span className="label">{r.options[0]} / {r.options[1]}?</span>
                        {done && <span className="value">{picks[k]}</span>}
                        {done && <span className="tag">✓ confirmed by speaker</span>}
                      </span>
                      {caret}
                    </span>,
                  ];
                })}
              </span>,
            ])}
          </p>
          <div className="under">
            {phase !== 'done' && now.rows && (
              <div className={cls('sounds', (typed <= now.index && phase === 'intro') && 'wait')}>
                <Tiles rows={now.rows} label={`${optA} / ${optB}: ${now.rows.apart === 1 ? 'one sound' : `${now.rows.apart} sounds`} apart\nCMU dictionary`} />
              </div>
            )}
            {phase !== 'done' && (
              <p className={cls('box next', (typed <= now.index && phase === 'intro') && 'wait')}>
                {picks.length > round ? `${picks[round]}. Confirmed by speaker.` : `${optA} or ${optB}? Not guessing. The speaker taps one.`}
              </p>
            )}
            {phase === 'done' && (
              <div className="payoff">
                <p className="box result" role="status">
                  You settled {picks.length} words{seconds !== null && <> in <b>{seconds.toFixed(1)}</b> seconds</>}. Nobody had to say it twice.
                </p>
                <p className="box tiny">
                  {facts.pairs} sound-alike pairs. {facts.playFlags} flags in {facts.playWords.toLocaleString('en-US')} words of a play.{' '}
                  {facts.scoreboard
                    ? `${facts.scoreboard.total.clips} synthetic test clips: ${facts.scoreboard.total.misheard} risky words misheard, ${facts.scoreboard.total.caught} flagged, ${facts.scoreboard.total.missed} missed.`
                    : 'Scoreboard: no results yet.'}
                </p>
                <p className="acts">
                  <button className="chip" onClick={again}>Again</button>
                  <a className="chip" href="#typed">Type your own sentence</a>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* The speaker's side: the card with two slabs. */}
        <div className="speaker" inert={view !== 'speaker' || phase !== 'ask'}>
          <div className="ask">
            <h1 className="box hook">
              Did you say<span className="sr"> {optA} or {optB}?</span>
            </h1>
            <p className="box line">I am deaf. My captions flag the numbers they may have misheard. Tap the one you said.</p>
          </div>
          <div className="slabs">
            {now.options.map((o, i) => (
              <button
                key={`${round}-${o}`}
                ref={(el) => {
                  slabs.current[i] = el;
                }}
                className={cls('slab', i === 0 ? 'first' : 'second', pressed === i && 'pressed', fallen === i && 'fallen', flight && pressed === i && 'gone')}
                style={{ '--w': widthEm(spellOut(o)) } as CSSProperties}
                onClick={() => pick(i)}
                aria-label={`I said ${o}`}
              >
                <span className="num">{spellOut(o)}</span>
              </button>
            ))}
            {now.rows && (
              <div className="gutter">
                <Tiles rows={now.rows} />
                <Tiles rows={now.rows} col />
              </div>
            )}
          </div>
        </div>

        {flight && (
          <div className="flyer" ref={flyer} aria-hidden="true">
            <span className="flybg" style={{ width: flight.from.w, height: flight.from.h }} />
            <span className="flynum" style={{ fontSize: flight.from.font }}>{spellOut(flight.value)}</span>
          </div>
        )}
      </div>

      <p className="strip">
        <a className="chip main" href="#clips" onClick={() => window.dispatchEvent(new Event('play-test-clip'))}>Play a test clip</a>
        <a className="chip" href="#mic">Use my mic</a>
        <button className="chip" role="switch" aria-checked={sound} onClick={toggleSound}>
          Add noise
          <span className="track" aria-hidden="true"><span className="knob" /></span>
          {sound ? 'on' : 'off'}
        </button>
      </p>
      <p className="sr" aria-live="polite">
        {phase === 'ask' ? `Did you say ${optA} or ${optB}? Choose one.` : phase === 'done' ? 'All three words confirmed by speaker.' : ''}
      </p>
      <audio ref={noise} src={`/sound/cafe.m4a`} loop preload="none" />
      <audio ref={voice} src={`/sound/voice.m4a`} preload="none" />
    </section>
  );
}
