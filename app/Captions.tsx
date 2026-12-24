'use client';
// Captions as lines, with a card that opens on a marked word and turns the question round to the speaker.
// The lines and their answers live in lib/lines.ts. This file only draws them.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { around, BLANK, type Heard, type Line } from '../lib/lines.ts';
import { marks, spellOut, type Flag, type Word } from '../lib/risk.ts';

const widthEm = (s: string) => [...s].reduce((n, ch) => n + (ch === ' ' ? 0.16 : /[\d]/.test(ch) ? 0.62 : ch === ':' ? 0.3 : 0.58), 0);
const bare = (s: string) => s.replace(/[.,?!;:]+$/, '');
const text = (words: Word[]) => words.map((w) => w.text).join(' ');
const cache = new WeakMap<Word[], Flag[]>();
const marksOf = (line: Line) => cache.get(line.words) ?? (cache.set(line.words, marks(line.words)), cache.get(line.words)!);
const printedAt = (line: Line, m: Flag) => text(line.words.slice(m.index, m.index + m.span));

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ':', '0', '.'];
// "815" typed for a time is 8:15
const asTime = (s: string) => (/^(1[0-2]|[1-9])[0-5]\d$/.test(s) ? `${s.slice(0, -2)}:${s.slice(-2)}` : s);

export type Mode = 'clip' | 'typed' | 'live' | 'off'; // off: a live line, and the mic is not listening now

type CardProps = {
  line: Line; flag: Flag; mode: Mode;
  repeat: string; // what was heard since the card opened, on the lines after this one
  onSay: (said: string | null) => void; onAgain: () => void; onClose: () => void;
};

function Card({ line, flag, mode, repeat, onSay, onAgain, onClose }: CardProps) {
  const noisy = flag.kind === 'line';
  const number = ['number', 'time', 'dose'].includes(flag.kind);
  const [step, setStep] = useState<'ask' | 'keys' | 'type'>('ask');
  const [typed, setTyped] = useState('');
  const box = useRef<HTMLDialogElement>(null);
  const printed = bare(printedAt(line, flag));
  const sign = /^[$£€]/.exec(printed)?.[0] ?? '';
  const answered = line.said[flag.index] !== undefined;

  useEffect(() => {
    const d = box.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  // Tab goes round inside the card and never to the page behind it.
  const keepInside = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const all = [...(box.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input') ?? [])];
    const edge = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement !== edge && all.includes(document.activeElement as HTMLElement)) return;
    e.preventDefault();
    (e.shiftKey ? all[all.length - 1] : all[0])?.focus();
  };
  const send = () => {
    const said = typed.trim();
    if (said) onSay(step === 'keys' ? sign + (flag.kind === 'time' ? asTime(said) : said) : said);
  };
  const shown = step === 'keys' ? (typed ? sign + typed : '') : typed;

  return (
    <dialog ref={box} className="card" aria-label="Ask the speaker" onKeyDown={keepInside} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      {noisy ? (
        <p className="box cardAsk again">Too noisy. Please say that again.</p>
      ) : (
        <>
          <p className="cardLine" aria-label={around(line, marksOf(line), flag).map((w) => (w === BLANK ? 'blank' : w)).join(' ')}>
            {around(line, marksOf(line), flag).map((w, i) => (
              <span key={i}>{w === BLANK ? <b className="blank">{shown || '\u00a0'}</b> : w} </span>
            ))}
          </p>
          <p className="box cardAsk">{flag.options.length > 1 && step === 'ask' ? 'Which one did you say?' : step === 'ask' ? `Did you say ${printed}?` : 'What did you say there?'}</p>
        </>
      )}

      {noisy && step === 'ask' && (
        <div className="cardAgain" aria-live="polite">
          {mode === 'live' && <p className="box on">{repeat ? <>Heard: <b>{repeat}</b></> : 'Listening.'}</p>}
          {mode === 'clip' && <p className="box">This is a recording, so nobody can say it again. With the mic on, the page keeps listening here and puts the repeat on a new line.</p>}
          {mode === 'off' && <p className="box">The mic is off. Go back and start it, or type it.</p>}
        </div>
      )}
      {!noisy && step === 'ask' && flag.options.length > 1 && (
        <div className="cardButtons">
          {flag.options.map((o, i) => (
            <button key={o} autoFocus={i === 0} className="slab big" style={{ '--w': widthEm(spellOut(o)) } as CSSProperties} aria-label={o} onClick={() => onSay(o)}>
              <span className="num">{spellOut(o)}</span>
            </button>
          ))}
        </div>
      )}
      {!noisy && step === 'ask' && flag.options.length <= 1 && (
        <div className="cardButtons">
          <button autoFocus className="slab say" onClick={() => onSay(flag.options[0] ?? printed)}>Yes, {printed}</button>
          <button className="slab say no" onClick={() => setStep(number ? 'keys' : 'type')}>No, I said something else</button>
        </div>
      )}
      {step === 'keys' && (
        <div className="keypad">
          {KEYS.map((k, i) => <button key={k} autoFocus={i === 0} className="key" onClick={() => setTyped(typed + k)}>{k}</button>)}
          <button className="key wide" onClick={() => setTyped(typed.slice(0, -1))}>Delete</button>
          <button className="key wide done" disabled={!typed} onClick={send}>Done</button>
        </div>
      )}
      {step === 'type' && (
        <form className="cardType" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="What you said" autoComplete="off" enterKeyHint="done" />
          <button className="chip go" disabled={!typed.trim()}>Done</button>
        </form>
      )}

      <p className="row">
        {noisy && mode === 'live' && step === 'ask' && <button className="chip go" autoFocus onClick={repeat ? onAgain : onClose}>{repeat ? 'Done' : 'Go back'}</button>}
        {!noisy && step === 'ask' && flag.options.length > 1 && <button className="chip" onClick={() => setStep(number ? 'keys' : 'type')}>Something else</button>}
        {step === 'keys' && <button className="chip" onClick={() => { setTyped(''); setStep('type'); }}>Letters</button>}
        {step === 'type' && !noisy && <button className="chip" onClick={() => { setTyped(''); setStep('keys'); }}>Numbers</button>}
        {noisy && step === 'ask' && <button className="chip" onClick={() => setStep('type')}>Type it instead</button>}
        {answered && <button className="chip" onClick={() => onSay(null)}>Undo this answer</button>}
        {!(noisy && mode === 'live' && step === 'ask' && !repeat) && <button className="chip" onClick={onClose}>Go back</button>}
      </p>
    </dialog>
  );
}

type Props = {
  heard: Heard; mode: Mode;
  freeze: (id: number) => void; answer: (id: number, at: number, said: string | null) => void; again: (id: number, yes: boolean) => void;
  soft?: ReactNode; interim?: string; // words the speech service may still change: shown soft, never flagged
};

export default function Captions({ heard, mode, freeze, answer, again, soft, interim = '' }: Props) {
  const [asking, setAsking] = useState<{ line: number; at: number } | null>(null);
  const leaving = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const settled = useRef<string | null>(null); // the word just answered, which takes the focus back from the card
  const end = useRef<HTMLDivElement>(null);
  const live = mode === 'live' || mode === 'off';
  const line = asking && heard.lines.find((l) => l.id === asking.line);
  const flag = line && marksOf(line).find((m) => m.index === asking.at);
  const all = heard.lines.flatMap((l) => marksOf(l).map((m) => ({ m, done: l.again || l.said[m.index] !== undefined })));

  // The card is a step in the browser's history, so the phone's Back button closes it and nothing else.
  const open = (l: Line, m: Flag, el: HTMLElement) => {
    freeze(l.id);
    opener.current = el;
    leaving.current = false;
    setAsking({ line: l.id, at: m.index });
    history.pushState({ ...history.state, card: true }, '');
  };
  const close = () => {
    if (leaving.current) return;
    leaving.current = true;
    history.back();
  };
  useEffect(() => {
    if (!asking) return;
    const onBack = () => {
      setAsking(null);
      if (!settled.current) opener.current?.focus({ preventScroll: true });
    };
    window.addEventListener('popstate', onBack);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onBack);
      document.body.style.overflow = '';
    };
  }, [asking]);
  // Live captions stay on the newest line, unless a card is open.
  useEffect(() => {
    if (live && !asking && end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [heard, interim, live, asking]);

  const draw = (l: Line) => {
    const found = marksOf(l);
    const inside = new Set(found.flatMap((f) => Array.from({ length: f.span - 1 }, (_, k) => f.index + k + 1)));
    return l.words.map((w, i) => {
      const m = found.find((f) => f.index === i);
      if (inside.has(i)) return null;
      if (!m) return <span key={i}>{w.text} </span>;
      const printed = printedAt(l, m);
      const tap = (e: { currentTarget: HTMLElement }) => open(l, m, e.currentTarget);
      const said = l.said[i];
      if (said !== undefined) {
        return (
          <span key={i}>
            <button
              className="okword" onClick={tap} aria-label={`${said}, confirmed by speaker. Tap to change or undo.`}
              ref={(el) => {
                if (!el || settled.current !== `${l.id}.${i}`) return;
                settled.current = null;
                setTimeout(() => el.focus({ preventScroll: true }), 60); // after the card has gone
              }}
            >
              {said} <small>✓ confirmed by speaker</small>
            </button>{' '}
          </span>
        );
      }
      if (l.again) return <span key={i}><s>{printed}</s> <button className="heard" onClick={() => again(l.id, false)}>said again below</button> </span>;
      if (!m.ask) return <span key={i}><button className="heard" onClick={tap} aria-label={`${printed}, scored high. Tap to ask the speaker anyway.`}>{printed}</button> </span>;
      return (
        <span key={i}>
          {m.kind === 'line' && <span className="noisy">{printed} </span>}
          <button className="flag" data-kind={m.kind} onClick={tap} aria-label={`${printed}, may be wrong. Tap to ask the speaker.`}>
            {m.kind === 'line' ? 'Too noisy. Say it again?' : `${m.options.length > 1 ? m.options.slice(0, 2).join(' / ') : bare(printed)}?`}
          </button>{' '}
        </span>
      );
    });
  };

  const flagged = (
    <section className="pane">
      {!live && <h3 className="box">Flagged captions</h3>}
      <div className="caption lines" data-live={live || undefined} ref={end}>
        {heard.lines.map((l, n) => <p key={l.id} data-line={l.id}>{draw(l)}{n === heard.lines.length - 1 && soft}</p>)}
        {heard.lines.length === 0 && soft && <p>{soft}</p>}
      </div>
      {all.length > 0 && (
        <p className="box tiny">
          {all.some((x) => x.m.ask) ? 'Tap an amber word to ask the speaker.' : 'No word scored low here.'}
          {all.some((x) => x.done) ? ' Tap a green one to change it.' : all.some((x) => !x.m.ask) ? ' A thin line scored high. You can still tap it.' : ''}
        </p>
      )}
    </section>
  );

  return (
    <>
      {live ? flagged : (
        <div className="split">
          <section className="pane">
            <h3 className="box">Plain captions</h3>
            <p className="caption plain">{heard.lines.map((l) => text(l.words)).join(' ')}</p>
          </section>
          {flagged}
        </div>
      )}
      {asking && line && flag && (
        <Card
          key={`${asking.line}.${asking.at}`} line={line} flag={flag} mode={mode}
          repeat={[...heard.lines.filter((l) => l.id > line.id).map((l) => text(l.words)), interim].filter(Boolean).join(' ')}
          onClose={close}
          onAgain={() => { again(line.id, true); close(); }}
          onSay={(said) => {
            settled.current = said === null ? null : `${line.id}.${flag.index}`;
            answer(line.id, flag.index, said);
            close();
          }}
        />
      )}
    </>
  );
}
