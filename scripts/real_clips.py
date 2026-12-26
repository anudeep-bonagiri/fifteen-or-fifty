#!/usr/bin/env python3
"""The fourth set: real people, in real background noise. No sound goes into the repo, only what was said and what was heard.

Voices: EdAcc, the Edinburgh International Accents of English Corpus. Real conversations, written out by people,
        with each speaker's accent and first language labelled. CC BY-SA 4.0. 200 clips.
        SLURP. People saying short requests to a home assistant, close to a microphone or across a room. The words are
        CC BY 4.0, the sound CC BY-NC 4.0. 60 clips, all with a clock time, because people in EdAcc hardly ever say one.
        SLURP's test part only. It has no accent labels.
Noise:  DEMAND. Real recordings of a cafeteria, a restaurant, a street and a busy station. CC BY 4.0.

Run:  uv run --with pyarrow --with fsspec --with aiohttp --with requests --with numpy --with soundfile --with scipy \
          --with pyloudnorm scripts/real_clips.py pick     (writes clips/sentences-real.json, fetches the voices)
      ... scripts/real_clips.py mix                        (writes clips/out-real/<level>/<id>.wav, 16 kHz mono)
Everything downloaded and made stays in clips/out-real, which git ignores.

THE RULE FOR PICKING, written before any clip was fetched or sent. No clip is picked or dropped by hand.
1. A line is in the pool when it has 4 to 30 words and at least one risky item, and none of these:
   - a sound tag (<LAUGH>, <OVERLAP> and so on), or a participant code being read out;
   - an accent label of "Don't know";
   - numbers the counting code cannot read: hundred, thousand, million, billion, half, quarter past or to, point, "oh" for
     zero, or an ordinal like "twenty first";
   - the same risky word said again within three words, because then nobody can say what the right caption is.
2. A risky item is a number (a run of number words is one item, a lone "one" is not one, the same as on the page), a
   dose unit right after a number, or can, can't or cannot. "Percent" is not counted by itself: captions print it as %.
3. Five piles. From SLURP: numbers with am, pm or o'clock (60 clips). From EdAcc: numbers with a clock word, a price or a
   measure (55), can't or cannot (45), other numbers (65), can (35). A line goes in the first pile it fits, in that order.
4. In each pile the lines of each accent are shuffled with a fixed seed. The accents, also shuffled, take turns. A line is
   taken when its sound is 1.5 to 12 seconds long and its speaker has fewer than 4 clips so far. That goes on until the pile
   is full. SLURP has no speaker or accent label in the copy used, so there each sentence is taken at most once.
"""
import io, json, os, random, re, sys, time
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'clips/out-real')
SCRIPT = os.path.join(ROOT, 'clips/sentences-real.json')
EDACC, SLURP = 'edinburghcstr/edacc', 'marcel-gohsen/slurp'
SEED = 2026
PILES = [('clock', 60), ('measure', 55), ("can't", 45), ('number', 65), ('can', 35)]
LEVELS = {'quiet': -10, 'busy': -3, 'loud': 3}  # the noise against the voice, in dB. The same as the fresh computer clips
ROOMS = ['PCAFETER', 'PRESTO', 'STRAFFIC', 'PSTATION']
ROOM_NAMES = {'PCAFETER': 'cafeteria', 'PRESTO': 'restaurant', 'STRAFFIC': 'street', 'PSTATION': 'station'}

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split()
NUMBER = set(ONES + TENS)
ORDINAL = set('first second third fourth fifth sixth seventh eighth ninth'.split())
DOSE = set('milligram milligrams microgram micrograms gram grams kilogram kilograms milliliter milliliters liter liters unit units pill pills tablet tablets drop drops'.split())
MEASURE = DOSE | set('''percent dollar dollars pound pounds euro euros cent cents pence quid bucks second seconds minute minutes hour hours day days week weeks
month months year years degree degrees kilo kilos litre litres mile miles meter meters metre metres kilometer kilometers kilometre kilometres'''.split())
UNREADABLE = re.compile(r"\b(hundreds?|thousands?|millions?|billions?|half|point|quarters? (past|to))\b")
FILLER = {'uh', 'um', 'mm', 'er'}


def words_of(text):
    return re.findall(r"[a-z']+", text.lower().replace('’', "'"))


def items_of(w):
    """The risky items of a line, in order: (place, how many words, what it is)."""
    out, i = [], 0
    while i < len(w):
        if w[i] in NUMBER:
            j = i
            while j < len(w) and w[j] in NUMBER:
                j += 1
            if w[i:j] != ['one']:
                rest = w[j:j + 2]
                clock = rest[:1] in (["o'clock"], ['am'], ['pm']) or rest in (['a', 'm'], ['p', 'm'])
                out.append((i, j - i, 'time' if clock else 'number'))
                if rest[:1] and rest[0] in DOSE:
                    out.append((j, 1, 'unit'))
            i = j
            continue
        if w[i] in ('can', "can't", 'cannot'):
            out.append((i, 1, 'negation'))
        i += 1
    return out


def pile_of(row):
    """Which pile a line belongs to, or None when it is not in the pool."""
    text = row['text'].lower()
    w = words_of(text)
    if '<' in text or 'participant' in text or row['accent'] == "Don't know" or not 4 <= len(w) <= 30 or UNREADABLE.search(text):
        return None
    items = items_of(w)
    if not items:
        return None
    for at, n, _ in items:
        after, before = w[at + n: at + n + 1], w[at - 1: at] if at else []
        if w[at] in NUMBER:
            if after == ['oh'] or before == ['oh'] or (after and after[0] in ORDINAL and w[at + n - 1] in TENS):
                return None
            if before and len(before[0]) == 1 and before[0] not in 'ai':  # a code: "c nine"
                return None
        said = w[at:at + n]
        near = [x for x in w[at + n:] if x not in FILLER][:3 + n]
        if any(near[k:k + n] == said for k in range(4)):
            return None
    if row['set'] == 'slurp':
        return 'clock' if any(kind == 'time' for _, _, kind in items) else None
    for at, n, kind in items:
        if kind == 'time' or (w[at] in NUMBER and w[at + n: at + n + 1] and w[at + n] in MEASURE):
            return 'measure'
    kinds = {w[at] for at, _, _ in items}
    if kinds & {"can't", 'cannot'}:
        return "can't"
    return 'number' if kinds & NUMBER else 'can'


def table():
    """The text and the labels of every line, read from the sets' files without the sound."""
    saved = os.path.join(OUT, 'lines.json')
    if os.path.exists(saved):
        return json.load(open(saved))
    import fsspec, pyarrow.parquet as pq, requests
    rows, versions = [], {}
    for name, repo, columns, part in [('edacc', EDACC, ['speaker', 'text', 'accent', 'l1'], ''), ('slurp', SLURP, ['id', 'transcript'], 'data/test')]:
        api = requests.get(f'https://huggingface.co/api/datasets/{repo}', timeout=60).json()
        versions[name] = api['sha']
        seen = Counter()
        for f in sorted(s['rfilename'] for s in api['siblings'] if s['rfilename'].endswith('.parquet') and s['rfilename'].startswith(part)):
            split = os.path.basename(f).split('-')[0]
            with fsspec.open(f"https://huggingface.co/datasets/{repo}/resolve/{api['sha']}/{f}", block_size=2 ** 20) as h:
                for r in pq.ParquetFile(h).read(columns=columns).to_pylist():
                    if name == 'slurp':
                        r = {'speaker': None, 'text': r['transcript'], 'accent': 'SLURP, no label', 'l1': None}
                    rows.append({**r, 'set': name, 'split': split, 'row': seen[split]})
                    seen[split] += 1
    data = {'versions': versions, 'rows': rows}
    json.dump(data, open(saved, 'w'))
    return data


def fetch(row):
    """One line's sound, 16 kHz mono. Kept on disk, so a second run gives the same files."""
    import numpy as np, requests, soundfile as sf
    from scipy.signal import resample_poly
    path = os.path.join(OUT, 'voices', f"{row['set']}-{row['split']}-{row['row']}.wav")
    if not os.path.exists(path):
        for tries in range(8):
            try:
                r = requests.get('https://datasets-server.huggingface.co/rows', timeout=60,
                                 params={'dataset': {'edacc': EDACC, 'slurp': SLURP}[row['set']], 'config': 'default', 'split': row['split'], 'offset': row['row'], 'length': 1})
                r.raise_for_status()
                got = r.json()['rows'][0]['row']
                assert row['text'] in (got.get('text'), got.get('transcript')) and got.get('speaker') == row['speaker']
                sound = requests.get(got['audio'][0]['src'], timeout=60)
                sound.raise_for_status()
                break
            except (requests.RequestException, KeyError) as e:
                if tries == 7:
                    raise
                time.sleep(3 * 2 ** tries if '429' in str(e) else 3)
        x, rate = sf.read(io.BytesIO(sound.content), dtype='float32', always_2d=True)
        x = x.mean(axis=1)
        if rate != 16000:
            g = int(np.gcd(rate, 16000))
            x = resample_poly(x, 16000 // g, rate // g).astype('float32')
        os.makedirs(os.path.dirname(path), exist_ok=True)
        sf.write(path, x, 16000, subtype='FLOAT')
    x, _ = sf.read(path, dtype='float32')
    return x


def pick():
    os.makedirs(OUT, exist_ok=True)
    data = table()
    piles = defaultdict(lambda: defaultdict(list))
    for r in data['rows']:
        p = pile_of(r)
        if p:
            piles[p][r['accent']].append(r)
    print('in the pool:', {p: sum(map(len, piles[p].values())) for p, _ in PILES})
    if '--pool' in sys.argv:
        return
    rng = random.Random(SEED)
    speakers, taken, clips = Counter(), set(), []
    for pile, want in PILES:
        accents = sorted(piles[pile])
        rng.shuffle(accents)
        for a in accents:
            rng.shuffle(piles[pile][a])
        have = 0
        while have < want and any(piles[pile].values()):
            for a in accents:
                while piles[pile][a] and have < want:
                    r = piles[pile][a].pop()
                    if (r['speaker'] and speakers[r['speaker']] >= 4) or r['text'] in taken or not 1.5 <= len(fetch(r)) / 16000 <= 12:
                        continue
                    speakers[r['speaker']] += 1
                    taken.add(r['text'])
                    have += 1
                    w = words_of(r['text'])
                    room = ROOMS[len(clips) % len(ROOMS)]
                    clips.append({
                        'id': f'r{len(clips) + 1:03d}', 'voice': r['accent'], 'speaker': r['speaker'], 'l1': r['l1'], 'pile': pile,
                        'source': f"{r['set']}/{r['split']}/{r['row']}", 'seconds': round(len(fetch(r)) / 16000, 2),
                        'noise': ROOM_NAMES[room], 'from': round(rng.uniform(0, 280), 2),
                        'text': r['text'].lower(), 'items': [{'kind': k, 'words': ' '.join(w[at:at + n])} for at, n, k in items_of(w)],
                    })
                    break
        print(pile, have, flush=True)
    head = {
        'note': 'Real people talking. 200 lines are from EdAcc (Edinburgh International Accents of English Corpus), CC BY-SA 4.0, https://groups.inf.ed.ac.uk/edacc/, '
                'and 60 from SLURP, words CC BY 4.0, sound CC BY-NC 4.0, https://github.com/pswietojanski/slurp. The words, the accent and first language labels and the '
                'speaker codes are theirs, and this file is shared under CC BY-SA 4.0. Picked by the rule at the top of scripts/real_clips.py. '
                '"voice" is the accent label. The sound is not in this repo.',
        'noiseNote': 'Real background sound from DEMAND, CC BY 4.0, https://zenodo.org/records/1227121. "from" is the second the piece starts at.',
        'versions': data['versions'], 'seed': SEED, 'levels': LEVELS,
    }
    with open(SCRIPT, 'w') as f:
        f.write(json.dumps(head)[:-1] + ', "clips": [\n' + ',\n'.join(json.dumps(c) for c in clips) + '\n]}\n')
    secs = sum(c['seconds'] + 0.6 for c in clips)
    print(f"{len(clips)} clips, {len({c['speaker'] for c in clips} - {None})} labelled speakers, {len({c['voice'] for c in clips if c['l1']})} accents, "
          f"{sum(len(c['items']) for c in clips)} risky items, {secs / 60:.1f} minutes, {3 * secs / 60:.1f} at three levels")


def mix():
    """Voice and noise are each brought to -20 LUFS, then the noise is moved by the level. The noise runs on 0.6 s after the voice."""
    import numpy as np, pyloudnorm, soundfile as sf
    meter = pyloudnorm.Meter(16000)
    rooms = {ROOM_NAMES[r]: sf.read(os.path.join(OUT, 'demand', r, 'ch01.wav'), dtype='float32')[0] for r in ROOMS}
    script = json.load(open(SCRIPT))
    level = lambda x: x * 10 ** ((-20 - meter.integrated_loudness(x)) / 20)
    for c in script['clips']:
        voice = sf.read(os.path.join(OUT, 'voices', c['source'].replace('/', '-') + '.wav'), dtype='float32')[0]
        voice = np.concatenate([level(voice), np.zeros(9600, 'float32')])
        at = int(c['from'] * 16000)
        noise = level(rooms[c['noise']][at:at + len(voice)])
        assert len(noise) == len(voice) and np.isfinite(voice).all() and np.isfinite(noise).all(), c['id']
        for name, db in {'plain': None, **script['levels']}.items():
            x = voice if db is None else voice + noise * 10 ** (db / 20)
            x = x * min(1, 0.95 / float(np.abs(x).max()))
            path = os.path.join(OUT, name, f"{c['id']}.wav")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            sf.write(path, x, 16000, subtype='PCM_16')
    print(f"made {len(script['clips'])} clips at {len(script['levels'])} levels, and one copy with no noise added")


if __name__ == '__main__':
    {'pick': pick, 'mix': mix}[sys.argv[1]]()
