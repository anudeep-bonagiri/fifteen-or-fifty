'use client';
// The first screen: the phone on the counter, already turned round to face the speaker. Two slabs, one tap.
// The reader's caption, the sound rows, "Again" and the noise switch show only after the first tap.
// Every pair and sound row comes from the real tagger and the CMU table (see facts.ts). Nothing here is speech.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { spellOut } from '../lib/risk.ts';
import type { Round, Rows } from './facts.ts';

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

function Tiles({ rows, label }: { rows: Rows; label: string }) {
  const say = (k: 'a' | 'b') => rows.cells.map((c) => c[k]).filter(Boolean).join(' ');
  const place = (i: number, j: number) => ({ '--i': i, '--j': j }) as CSSProperties;
  const extraA = rows.cells.some((c) => c.a && !c.b);
  const extraB = rows.cells.some((c) => c.b && !c.a);
  const n = rows.cells.length;
  // When the one extra sound is the last of the top word, the label takes the row above and the tall tile stands beside it.
  const head = !extraB && rows.cells.every((c, k) => (k === n - 1 ? c.a && !c.b : c.a && c.b));
  const o = head ? 1 : 0;
  return (
    <>
      <div
        className={cls('tiles', head && 'lead', !head && extraA && 'up', extraB && 'down')}
        role="img"
        aria-label={`${label}. ${rows.a}: ${say('a')}. ${rows.b}: ${say('b')}.`}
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
      {!head && <p className="box tiny same">{label}</p>}
    </>
  );
}

export default function Scene({ sentence, rounds }: { sentence: string; rounds: Round[] }) {
  const words = sentence.split(' ');
  const roundOf = new Map(rounds.map((r, k) => [r.index, k]));
  // A line may only break before the word that leads into a flag, so a number keeps its unit and no line ends on "for".
  const phrases: number[][] = [];
  words.forEach((_, i) => {
    if (i === 0 || roundOf.has(i + 1)) phrases.push([]);
    phrases[phrases.length - 1].push(i);
  });

  const [round, setRound] = useState(0);
  const [view, setView] = useState<'reader' | 'speaker'>('speaker');
  const [phase, setPhase] = useState<'ask' | 'busy' | 'done'>('ask');
  const [picks, setPicks] = useState<string[]>([]);
  const [redo, setRedo] = useState<number | null>(null); // a green answer was tapped and is being asked again
  const [rowsOf, setRowsOf] = useState(0); // whose sound rows stand under the caption
  const [pressed, setPressed] = useState<number | null>(null);
  const [fallen, setFallen] = useState<number | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [sound, setSound] = useState(false);

  const scene = useRef<HTMLElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const cap = useRef<HTMLParagraphElement>(null);
  const flyer = useRef<HTMLDivElement>(null);
  const slabs = useRef<(HTMLButtonElement | null)[]>([]);
  const slots = useRef<(HTMLSpanElement | null)[]>([]);
  const againBtn = useRef<HTMLButtonElement>(null);
  const noise = useRef<HTMLAudioElement>(null);
  const voice = useRef<HTMLAudioElement>(null);
  const angle = useRef(180);
  const run = useRef(0);
  const still = useRef(false); // reduced motion: hard cuts, no swing
  const soundOn = useRef(false);
  const byKey = useRef(false); // the last tap came from the keyboard, so focus follows the question
  const t0 = useRef(0);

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
    if (soundOn.current) {
      void noise.current?.play();
      if (voice.current) {
        voice.current.currentTime = 0;
        void voice.current.play();
      }
    }
  };

  useEffect(() => {
    still.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    t0.current = performance.now();
    // Scrolling past the scene turns its noise off, so nothing plays with its switch out of sight.
    const seen = new IntersectionObserver(([e]) => !e.isIntersecting && setNoise(false));
    if (scene.current) seen.observe(scene.current);
    return () => {
      run.current++;
      seen.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!byKey.current) return;
    if (phase === 'ask') slabs.current[0]?.focus();
    if (phase === 'done') againBtn.current?.focus();
  }, [phase]);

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

  const pick = async (i: number, keyed: boolean) => {
    if (phase !== 'ask') return;
    const id = ++run.current;
    const value = rounds[round].options[i];
    const again = redo !== null;
    const last = again || round === rounds.length - 1;
    byKey.current = keyed;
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
      }
    }
    if (run.current !== id) return;
    setView('reader');
    turn(650, 3);
    if (!still.current) await sleep(660);
    if (run.current !== id) return;

    // The word goes green, and the room goes quiet.
    noise.current?.pause();
    voice.current?.pause();
    setPicks((p) => (again ? p.map((x, k) => (k === round ? value : x)) : [...p, value]));
    setRedo(null);
    setRowsOf(round);
    setFlight(null);
    setPressed(null);
    setFallen(null);
    if (last) {
      if (!again) setSeconds((performance.now() - t0.current) / 1000);
      setPhase('done');
      return;
    }
    await sleep(2300);
    if (run.current !== id) return;
    setRound(round + 1);
    toSpeaker();
  };

  const again = async () => {
    const id = ++run.current;
    setPicks([]);
    setRound(0);
    setPhase('busy');
    if (!still.current) await sleep(900);
    if (run.current !== id) return;
    t0.current = performance.now();
    toSpeaker();
  };

  const change = (k: number) => {
    run.current++;
    setRedo(k);
    setRound(k);
    toSpeaker();
  };

  const setNoise = (on: boolean) => {
    setSound(on);
    soundOn.current = on;
    if (on) void noise.current?.play();
    else {
      noise.current?.pause();
      voice.current?.pause();
    }
  };

  const [optA, optB] = rounds[round].options;
  // "room 15 or 50", so the speaker knows which number is meant
  const lead = words[rounds[round].index - 1] === 'room' ? 'room ' : '';
  const question = `Did you say ${lead}${optA} or ${optB}?`;
  const settled = picks.length > 0 ? rounds[rowsOf] : null;

  return (
    <section className="scene" ref={scene} data-phase={phase} data-view={view} data-more={phase === 'done' || sound || undefined} aria-label="Try it: you are the speaker">
      <p className="box brand">
        <b>Fifteen or Fifty</b> <span>For deaf people reading live captions</span>
      </p>
      <div className="turn" ref={wrap}>
        {/* The reader's side: the caption the speaker just answered. */}
        <div className="reader" aria-hidden={view === 'speaker'}>
          <p className="cap" ref={cap}>
            <span className="sample">Sample caption</span>
            {phrases.map((ph, n) => [
              n > 0 && ' ',
              <span key={n} className="ph">
                {ph.map((i, j) => {
                  const w = words[i];
                  const k = roundOf.get(i);
                  const gap = j > 0 && ' ';
                  if (k === undefined) return [gap, w];
                  const r = rounds[k];
                  const done = k < picks.length && redo !== k;
                  const open = !done && k === round && flight !== null;
                  return [
                    gap,
                    <span
                      key={i}
                      ref={(el) => {
                        slots.current[k] = el;
                      }}
                      className={cls('flagged', done && 'ok', open && 'open')}
                    >
                      <span className="label">{r.options[0]} / {r.options[1]}?</span>
                      {done && phase !== 'done' && <span className="value">{picks[k]}</span>}
                      {done && phase === 'done' && <button className="value" onClick={() => change(k)} aria-label={`${picks[k]}, confirmed by speaker. Tap to change it.`}>{picks[k]}</button>}
                      {done && <span className="tag">✓ confirmed by speaker</span>}
                    </span>,
                  ];
                })}
              </span>,
            ])}
          </p>
          <div className="under">
            {phase === 'done' && (
              <p className="box result" role="status">
                You settled {picks.length} words{seconds !== null && seconds < 60 && <> in <b>{seconds.toFixed(1)}</b> seconds</>}. Tap one to change it.
              </p>
            )}
            {settled?.rows && (
              <div className="sounds">
                <Tiles
                  rows={settled.rows}
                  label={`${settled.options.join(' / ')}: ${settled.rows.apart === 1 ? 'one sound' : `${settled.rows.apart} sounds`} apart\nCMU dictionary`}
                />
              </div>
            )}
          </div>
        </div>

        {/* The speaker's side: the card with two slabs. */}
        <div className="speaker" inert={view !== 'speaker' || phase !== 'ask'}>
          <div className="ask">
            <h1 className="box hook" style={{ '--q': question.length * 0.56 + 1.2 } as CSSProperties}>{question}</h1>
            <p className="box line">Show this to the speaker. They tap the one they said.</p>
          </div>
          <div className="slabs">
            {rounds[round].options.map((o, i) => (
              <button
                key={`${round}-${o}`}
                ref={(el) => {
                  slabs.current[i] = el;
                }}
                className={cls('slab', i === 0 ? 'first' : 'second', pressed === i && 'pressed', fallen === i && 'fallen', flight && pressed === i && 'gone')}
                style={{ '--w': widthEm(spellOut(o)) } as CSSProperties}
                onClick={(e) => pick(i, e.detail === 0)}
                aria-label={`I said ${o}`}
              >
                <span className="num">{spellOut(o)}</span>
              </button>
            ))}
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
        {phase === 'done' && <button className="chip" ref={againBtn} onClick={again}>Again</button>}
        {phase === 'done' && <a className="chip" href="#mic">Use my mic</a>}
        {(phase === 'done' || sound) && (
          <button className="chip" role="switch" aria-checked={sound} onClick={() => setNoise(!sound)}>
            Add noise
            <span className="track" aria-hidden="true"><span className="knob" /></span>
          </button>
        )}
      </p>
      <p className="sr" aria-live="polite">
        {picks.length === 0 ? '' : phase === 'ask' ? question : `${picks[picks.length - 1]}, confirmed by speaker.`}
      </p>
      <audio ref={noise} src={`/sound/cafe.m4a`} loop preload="none" />
      <audio ref={voice} src={`/sound/voice.m4a`} preload="none" />
    </section>
  );
}
