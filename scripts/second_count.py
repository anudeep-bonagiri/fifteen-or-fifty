#!/usr/bin/env python3
"""Counts the sets of real people a second time, another way, to check scripts/scoreboard.mjs. It shares no counting code with it.
The scoreboard turns number words into digits. This turns every digit into the words a person would say ("05:30" is "five
thirty", "10AM" is "ten am", "1985" is "nineteen eighty five"), then lines the two texts up word by word with plain edit distance.
An item is right when every word of it stands in the caption, in its place. The flags come from the rules themselves, through node.
Run: python3 -I scripts/second_count.py          (the real set, plan 4)
     python3 -I scripts/second_count.py unseen   (the unseen set, plan 5)       Prints the totals, every item the two counts see differently, and how far the
     totals move when the lines are drawn again by chance (2,000 times)."""
import json, os, random, re, subprocess, sys
from collections import Counter

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
load = lambda p: json.load(open(os.path.join(ROOT, p)))
ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'x x twenty thirty forty fifty sixty seventy eighty ninety'.split()


def small(n):
    return [ONES[n]] if n < 20 else [TENS[n // 10]] + ([ONES[n % 10]] if n % 10 else [])


def readings(d):
    """The ways to say a run of digits, likeliest first."""
    n, out = int(d), []
    if n < 100 and not (len(d) == 2 and d[0] == '0'):
        out.append(small(n))
    if len(d) == 3 and d[1] != '0':
        out.append([ONES[int(d[0])]] + small(int(d[1:])))
    if len(d) == 4 and d[2] != '0' and d[0] != '0':
        out.append(small(int(d[:2])) + small(int(d[2:])))
    if len(d) == 4 and d[1:3] == '00' and d[0] == '2':
        out.append(['two', 'thousand'] + ([ONES[int(d[3])]] if d[3] != '0' else []))
    out.append([ONES[int(c)] for c in d])
    return out


def spoken(texts, truth):
    """The caption as spoken words, each with the place of the printed word it came from."""
    out, joined = [], ' '.join(truth)
    for at, raw in enumerate(texts):
        t = raw.lower().replace('’', "'")
        t = re.sub(r'\b([ap])\.?\s?m\b\.?', r'\1m', t)
        t = re.sub(r'(\d)([ap]m)\b', r'\1 \2', t).replace('%', ' percent').replace('cannot', "can't")
        t = re.sub(r"(\d+)(st|nd|rd|th|s)\b", r'\1\2', t)
        for part in re.findall(r"\d{1,2}:\d\d|\d+(?:st|nd|rd|th|s)\b|\d+(?:,\d{3})*|[a-z']+", t):
            part = part.strip("'")
            if re.fullmatch(r'\d{1,2}:\d\d', part):
                h, m = part.split(':')
                ws = small(int(h)) + (small(int(m)) if m != '00' and m[0] != '0' else [] if m == '00' else ['oh', ONES[int(m)]])
            elif re.fullmatch(r'[\d,]+', part):
                options = readings(part.replace(',', ''))
                ws = next((o for o in options if ' '.join(o) in joined), options[0])
            else:
                ws = [part] if part else []
            if out and ws == ['not'] and out[-1][0] == 'can':  # "can not"
                out[-1] = ("can't", out[-1][1])
                continue
            out += [(w, at) for w in ws]
    return out


def line_up(a, b):
    d = [[i + j if i == 0 or j == 0 else 0 for j in range(len(b) + 1)] for i in range(len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
    to, i, j = [None] * len(a), len(a), len(b)
    while i and j:
        if d[i][j] == d[i - 1][j - 1] + (a[i - 1] != b[j - 1]):
            i, j = i - 1, j - 1
            to[i] = j
        elif d[i][j] == d[i - 1][j] + 1:
            i -= 1
        else:
            j -= 1
    return to


def truth_of(text):
    t = re.sub(r"\b([ap]) m\b", r'\1m', text.lower().replace('’', "'")).replace('cannot', "can't")
    return re.findall(r"[a-z']+", t)


def judge(clip, words, flags):
    """For each item: is it right, and does a flag reach it."""
    said = truth_of(clip['text'])
    got = spoken([w['text'] for w in words], said)
    to = line_up(said, [w for w, _ in got])
    items, at = [], 0
    for item in clip['items']:
        want = truth_of(item['words'])
        while said[at:at + len(want)] != want:
            at += 1
        items.append((at, len(want)))
        at += len(want)
    places = [[to[k] for k in range(a, a + n) if to[k] is not None] for a, n in items]
    taken = {got[j][1] for p in places for j in p}
    out = []
    for (a, n), p in zip(items, places):
        right = len(p) == n and all(got[to[k]][0] == said[k] for k in range(a, a + n))
        if p:
            under = {got[j][1] for j in p}
            hit = any(f['span'] and f['index'] <= x < f['index'] + f['span'] for f in flags for x in under)
        else:
            left = max([got[j][1] for j in to[:a] if j is not None], default=-1)
            after = min([got[j][1] for j in to[a + n:] if j is not None], default=len(words))
            hit = any((f['span'] == 0 and left < f['index'] <= after) or
                      any(left <= x <= after and (x not in taken or f['kind'] == 'line') for x in range(f['index'], f['index'] + f['span'])) for f in flags)
        out.append((right, hit, ' '.join(got[j][0] for j in p)))
    return out


FLAGS = '''
import { readFileSync } from 'node:fs';
import { doubt } from './lib/agree.ts';
import { tag } from './lib/risk.ts';
const j = (p) => JSON.parse(readFileSync(p, 'utf8'));
const first = j('data/heard-real.json').clips;
const at = (m) => new Map(j(`data/second/${m}-real.json`).clips.map((c) => [c.level + ' ' + c.clip, c.words]));
const second = Object.fromEntries(MODELS.map((m) => [m, at(m)]));
console.log(JSON.stringify(first.map((c) => ({ simple: tag(c.words), ...Object.fromEntries(MODELS.map((m) => [m, doubt(c.words, second[m].get(c.level + ' ' + c.clip))])) }))));
'''
# The unseen set goes through the page's own code, piece by piece. Later answers replace earlier ones, as on the page.
PAGE = '''
import { readFileSync } from 'node:fs';
import { doubtMarks } from './lib/agree.ts';
import { askMarks } from './lib/ask.ts';
import { replay } from './lib/lines.ts';
import { tag } from './lib/risk.ts';
const j = (p) => JSON.parse(readFileSync(p, 'utf8')).clips;
const again = new Map(j('data/second/whisper-large-unseen.json').map((c) => [c.level + ' ' + c.clip, c.pieces]));
const page = (c, judge, lost) => {
  let at = 0, start = 0;
  const got = c.pieces.map((p) => ({ words: c.words.slice(at, (at += p.words)), lost: lost && !p.words && p.drafts > 0 }));
  return replay(got, again.get(c.level + ' ' + c.clip), judge).lines.flatMap((l) => {
    const out = l.marks.filter((m) => m.ask).map((m) => ({ ...m, index: m.index + start }));
    start += l.words.length;
    return out;
  });
};
console.log(JSON.stringify(j('data/heard-unseen.json').map((c) => ({ simple: tag(c.words), two: page(c, doubtMarks, false), five: page(c, askMarks, true) }))));
'''
MODELS = ['whisper-large', 'whisper-large-v3', 'parakeet-tdt-0.6b-v2', 'canary-1b-v2']


def main():
    name = sys.argv[1] if len(sys.argv) > 1 else 'real'
    # which: the rule whose items are compared with the scoreboard one by one. key: its name there
    which, key, rules, against = ('five', 'five', ['simple', 'two', 'five'], 'simple') if name == 'unseen' else ('whisper-large', 'two', ['simple'] + MODELS, None)
    clips = {c['id']: c for c in load(f'clips/sentences-{name}.json')['clips']}
    heard = load(f'data/heard-{name}.json')['clips']
    code = PAGE if name == 'unseen' else f'const MODELS = {json.dumps(MODELS)};' + FLAGS
    flags = json.loads(subprocess.run(['node', '--input-type=module', '-e', code], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    first = {(m['level'], m['clip'], m['item']): m for m in load('data/results.json')['sets'][name]['mishearings']}
    count = {r: Counter() for r in rules}
    per_clip, differ = {}, []
    for c, f in zip(heard, flags):
        for r in rules:
            for n, (right, hit, what) in enumerate(judge(clips[c['clip']], c['words'], f[r])):
                kind = ('right' if right else 'wrong') + (' flagged' if hit else '')
                for t in (count[r], count.setdefault((r, c['level']), Counter()), per_clip.setdefault((r, c['clip']), Counter())):
                    t[kind] += 1
                if r == which:
                    m = first.get((c['level'], c['clip'], n))
                    if right != (m is None) or (m and hit != bool(m['caught'][key])):
                        differ.append(f"{c['level']} {c['clip']} \"{clips[c['clip']]['items'][n]['words']}\": here {kind} ({what or 'nothing'}), "
                                      f"scoreboard {'right' if m is None else 'wrong' + (' flagged' if m['caught'][key] else '') + ' (' + (m['heard'] or 'nothing') + ')'}"
                                      f"\n      said:    {clips[c['clip']]['text']}\n      printed: {' '.join(w['text'] for w in c['words'])}")
    show = lambda t: f"misheard {t['wrong'] + t['wrong flagged']}, flagged {t['wrong flagged']}. right {t['right'] + t['right flagged']}, flagged too {t['right flagged']}"
    for r, t in count.items():
        print(r if isinstance(r, str) else ', '.join(r), '|', show(t))
    print(f'\n{len(differ)} items counted differently from the scoreboard:')
    print('\n'.join(differ))

    net = lambda t: 100 * t['wrong flagged'] / (t['wrong'] + t['wrong flagged']) - 100 * t['right flagged'] / (t['right'] + t['right flagged'])
    rng, ids, lead = random.Random(7), sorted(clips), {r: [] for r in rules if r != 'simple'}
    for _ in range(2000):
        draw = Counter(rng.choices(ids, k=len(ids)))
        total = {r: Counter() for r in rules}
        for r in rules:
            for i, k in draw.items():
                for kind, n in per_clip[(r, i)].items():
                    total[r][kind] += k * n
        for r in lead:
            lead[r].append(net(total[r]) - net(total[against or ('simple' if r == 'whisper-large' else 'whisper-large')]))
    for r, v in lead.items():
        v.sort()
        print(f"{r}: caught less false alarms is {net(count[r]):.1f}. Lead over {'the one-line rule' if against or r == 'whisper-large' else 'the page pair'}: {v[50]:.1f} to {v[1949]:.1f} in 95 of 100 draws")


main()
