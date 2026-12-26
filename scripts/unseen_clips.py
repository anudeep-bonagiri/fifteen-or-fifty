#!/usr/bin/env python3
"""The fifth set: people and rooms that no rule here has ever seen. No sound goes into the repo.

Voices: EdAcc (CC BY-SA 4.0), only speakers who are not in the fourth set. With accent labels.
        SLURP (words CC BY 4.0, sound CC BY-NC 4.0), only speakers who are not in the fourth set. All with a clock time.
        AMI Meeting Corpus (CC BY 4.0), not used here before. People talking in real meetings, each with a headset mic.
        EdAcc has few speakers left, so AMI gives the most lines. Neither AMI nor SLURP has accent labels here.
Noise:  DEMAND (CC BY 4.0), four recordings not used before: a cafe terrace, a town square, a metro and a bus.

Run:  uv run --with pyarrow --with fsspec --with aiohttp --with requests --with numpy --with soundfile --with scipy \\
          --with pyloudnorm scripts/unseen_clips.py pick     (writes clips/sentences-unseen.json, fetches the voices)
      ... scripts/unseen_clips.py mix                        (writes clips/out-unseen/<level>/<id>.wav, 16 kHz mono)
      ... scripts/unseen_clips.py still                      (rooms with nobody speaking to the mic: clips/out-still from
                                                              the fourth set's rooms, clips/out-unseen-still from these)

THE RULE FOR PICKING, written before any clip was fetched or sent. No clip is picked or dropped by hand.
1. The pool, the risky items and the piles are those of scripts/real_clips.py, points 1 to 3. No sentence of the fourth set.
2. No speaker of the fourth set. EdAcc names its speakers. For SLURP the speaker of each recording is in its metadata.json.
3. SLURP: 60 lines with a clock time, at most 2 from one speaker. EdAcc: up to 60 lines, at most 4 from one speaker,
   can't, measure and number lines before can lines. AMI, its test and validation parts: 65 lines with a measure, 45 with
   can't or cannot, 45 with another number, 25 with can, at most 8 from one speaker.
4. Speakers are shuffled with a fixed seed and take turns, and so are the lines of each one. A line is taken when its
   sound is 1.5 to 12 seconds long. What EdAcc can not fill is added to AMI's lines with a measure, to make 300.
"""
import importlib.util, json, os, random, sys
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
spec = importlib.util.spec_from_file_location('real_clips', os.path.join(ROOT, 'scripts/real_clips.py'))
real = importlib.util.module_from_spec(spec)
spec.loader.exec_module(real)

OUT = os.path.join(ROOT, 'clips/out-unseen')
AMI = 'edinburghcstr/ami'
REPO = {'edacc': real.EDACC, 'slurp': real.SLURP, 'ami': AMI}
SLURP_META = 'https://raw.githubusercontent.com/pswietojanski/slurp/master/dataset/slurp/metadata.json'
SEED = 2028
TOTAL = 300
ROOMS = {'SCAFE': 'cafe terrace', 'SPSQUARE': 'town square', 'TMETRO': 'metro', 'TBUS': 'bus'}


def table():
    """The words and the speaker of every SLURP line and of AMI's test and validation parts. EdAcc's are saved already."""
    saved = os.path.join(OUT, 'lines.json')
    if os.path.exists(saved):
        return json.load(open(saved))
    import fsspec, pyarrow.parquet as pq, requests, time
    said_by = {f: r['usrid'] for v in requests.get(SLURP_META, timeout=120).json().values() for f, r in v['recordings'].items()}
    rows, versions = [], {}
    for name, columns, parts in [('slurp', ['transcript', 'audio.path'], ['data/']), ('ami', ['text', 'speaker_id', 'begin_time', 'end_time'], ['ihm/test', 'ihm/validation'])]:
        api = requests.get(f'https://huggingface.co/api/datasets/{REPO[name]}', timeout=60).json()
        versions[name] = api['sha']
        seen = Counter()
        for f in sorted(s['rfilename'] for s in api['siblings'] if s['rfilename'].endswith('.parquet') and s['rfilename'].startswith(tuple(parts))):
            split = os.path.basename(f).split('-')[0]
            for tries in range(6):
                try:
                    with fsspec.open(f"https://huggingface.co/datasets/{REPO[name]}/resolve/{api['sha']}/{f}", block_size=2 ** 20) as h:
                        got = pq.ParquetFile(h).read(columns=columns).to_pylist()
                    break
                except Exception:
                    if tries == 5:
                        raise
                    time.sleep(10 * 2 ** tries)
            for r in got:
                if name == 'slurp':
                    r = {'text': r['transcript'], 'speaker': said_by[r['audio']['path']], 'file': r['audio']['path']}
                else:
                    r = {'text': r['text'], 'speaker': r['speaker_id'], 'long': round(r['end_time'] - r['begin_time'], 2)}
                rows.append({**r, 'set': name, 'split': split, 'row': seen[split]})
                seen[split] += 1
    data = {'versions': versions, 'rows': rows}
    os.makedirs(OUT, exist_ok=True)
    json.dump(data, open(saved, 'w'))
    return data


def fetch(row):
    """One line's sound, 16 kHz mono, kept on disk."""
    import io, time
    import numpy as np, requests, soundfile as sf
    from scipy.signal import resample_poly
    path = os.path.join(OUT, 'voices', f"{row['set']}-{row['split']}-{row['row']}.wav")
    if not os.path.exists(path):
        for tries in range(8):
            try:
                r = requests.get('https://datasets-server.huggingface.co/rows', timeout=60, params={
                    'dataset': REPO[row['set']], 'config': 'ihm' if row['set'] == 'ami' else 'default', 'split': row['split'], 'offset': row['row'], 'length': 1})
                r.raise_for_status()
                got = r.json()['rows'][0]['row']
                assert row['text'] == (got.get('text') or got.get('transcript'))
                assert row['set'] == 'slurp' or row['speaker'] in (got.get('speaker'), got.get('speaker_id'))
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
    return sf.read(path, dtype='float32')[0]


def pick():
    before = json.load(open(real.SCRIPT))['clips']
    texts = {c['text'] for c in before}
    new = table()
    # Who spoke in the fourth set. Its SLURP lines are known by their row, and SLURP's own list says who that was.
    at = {(r['split'], r['row']): r['speaker'] for r in new['rows'] if r['set'] == 'slurp'}
    known = {c['speaker'] for c in before if c['speaker']} | {at[(c['source'].split('/')[1], int(c['source'].split('/')[2]))] for c in before if c['source'].startswith('slurp')}
    rows = [r for r in json.load(open(os.path.join(real.OUT, 'lines.json')))['rows'] if r['set'] == 'edacc']
    rows += [{**r, 'accent': f"{r['set'].upper()}, no label", 'l1': None} for r in new['rows']]
    pool = defaultdict(list)
    for r in rows:
        pile = real.pile_of(r)
        if pile and r['speaker'] not in known and r['text'].lower() not in texts and 1.5 <= r.get('long', 5) <= 12:
            pool[(r['set'], pile)].append(r)
    print('in the pool:', {f'{a} {b}': (len(v), len({r['speaker'] for r in v})) for (a, b), v in pool.items()})
    if '--pool' in sys.argv:
        return

    rng = random.Random(SEED)
    each, taken, clips = Counter(), set(), []

    def take(name, pile, want, most):
        lines = defaultdict(list)
        for r in pool[(name, pile)]:
            lines[r['speaker']].append(r)
        people = sorted(lines)
        rng.shuffle(people)
        for p in people:
            rng.shuffle(lines[p])
        have = 0
        while have < want and any(lines.values()):
            for p in people:
                while lines[p] and have < want:
                    r = lines[p].pop()
                    if each[p] >= most or r['text'].lower() in taken or not 1.5 <= len(fetch(r)) / 16000 <= 12:
                        continue
                    each[p] += 1
                    taken.add(r['text'].lower())
                    have += 1
                    w = real.words_of(r['text'])
                    clips.append({
                        'id': f'u{len(clips) + 1:03d}', 'voice': r['accent'], 'speaker': p, 'l1': r['l1'], 'pile': pile,
                        'source': f"{name}/{r['split']}/{r['row']}", 'seconds': round(len(fetch(r)) / 16000, 2),
                        'noise': list(ROOMS.values())[len(clips) % 4], 'from': round(rng.uniform(0, 280), 2), 'text': r['text'].lower(),
                        'items': [{'kind': k, 'words': ' '.join(w[a:a + n])} for a, n, k in real.items_of(w)],
                    })
                    break
        print(name, pile, have, flush=True)
        return have

    take('slurp', 'clock', 60, 2)
    left = 60
    for pile in ["can't", 'measure', 'number', 'can']:
        left -= take('edacc', pile, left, 4)
    for pile, want in [('measure', 65 + left), ("can't", 45), ('number', 45), ('can', 25)]:
        take('ami', pile, want, 8)
    assert len(clips) == TOTAL and not {c['speaker'] for c in clips} & known
    head = {
        'note': 'Real people talking, none of whom are in sentences-real.json. From EdAcc (Edinburgh International Accents of English Corpus), CC BY-SA 4.0, https://groups.inf.ed.ac.uk/edacc/, '
                'SLURP, words CC BY 4.0, sound CC BY-NC 4.0, https://github.com/pswietojanski/slurp, and the AMI Meeting Corpus, CC BY 4.0, https://groups.inf.ed.ac.uk/ami/corpus/. '
                'The words, labels and speaker codes are theirs, and this file is shared under CC BY-SA 4.0. Picked by the rule at the top of scripts/unseen_clips.py. The sound is not in this repo.',
        'noiseNote': 'Real background sound from DEMAND, CC BY 4.0, https://zenodo.org/records/1227121. "from" is the second the piece starts at.',
        'versions': {'edacc': json.load(open(os.path.join(real.OUT, 'lines.json')))['versions']['edacc'], **new['versions']}, 'seed': SEED, 'levels': real.LEVELS,
    }
    with open(os.path.join(ROOT, 'clips/sentences-unseen.json'), 'w') as f:
        f.write(json.dumps(head)[:-1] + ', "clips": [\n' + ',\n'.join(json.dumps(c) for c in clips) + '\n]}\n')
    secs = sum(c['seconds'] + 0.6 for c in clips)
    print(f"{len(clips)} clips, {len({c['speaker'] for c in clips})} speakers, {sum(len(c['items']) for c in clips)} risky items, {secs / 60:.1f} minutes, {3 * secs / 60:.1f} at three levels")


def room(folder, name):
    import soundfile as sf
    from scipy.signal import resample_poly
    x, rate = sf.read(os.path.join(folder, name, 'ch01.wav'), dtype='float32')
    return x if rate == 16000 else resample_poly(x, 16000, rate).astype('float32')


def mix():
    """The same as mix() in scripts/real_clips.py: both at -20 LUFS, then the noise is moved by the level."""
    import numpy as np, pyloudnorm, soundfile as sf
    meter = pyloudnorm.Meter(16000)
    level = lambda x: x * 10 ** ((-20 - meter.integrated_loudness(x)) / 20)
    rooms = {said: room(os.path.join(OUT, 'demand'), r) for r, said in ROOMS.items()}
    script = json.load(open(os.path.join(ROOT, 'clips/sentences-unseen.json')))
    for c in script['clips']:
        voice = sf.read(os.path.join(OUT, 'voices', c['source'].replace('/', '-') + '.wav'), dtype='float32')[0]
        voice = np.concatenate([level(voice), np.zeros(9600, 'float32')])
        at = int(c['from'] * 16000)
        noise = level(rooms[c['noise']][at:at + len(voice)])
        assert len(noise) == len(voice) and np.isfinite(voice).all() and np.isfinite(noise).all(), c['id']
        for name, db in script['levels'].items():
            x = voice + noise * 10 ** (db / 20)
            path = os.path.join(OUT, name, f"{c['id']}.wav")
            os.makedirs(os.path.dirname(path), exist_ok=True)
            sf.write(path, x * min(1, 0.95 / float(np.abs(x).max())), 16000, subtype='PCM_16')
    print(f"made {len(script['clips'])} clips at {len(script['levels'])} levels")


def still(name, folder, rooms, seed):
    """Twenty pieces of noise, five seconds each, the rooms taking turns, at the same three levels."""
    import numpy as np, pyloudnorm, soundfile as sf
    meter = pyloudnorm.Meter(16000)
    rng = random.Random(seed)
    clips, sound = [], {r: room(folder, r) for r in sorted(rooms)}
    for n in range(20):
        r = sorted(rooms)[n % len(rooms)]
        clips.append({'id': f'n{n + 1:02d}', 'voice': 'nobody', 'noise': rooms[r], 'from': round(rng.uniform(0, 280), 2), 'text': '', 'items': []})
        x = sound[r][int(clips[-1]['from'] * 16000):][:80000]
        x = x * 10 ** ((-20 - meter.integrated_loudness(x)) / 20)
        for level, db in real.LEVELS.items():
            y = x * 10 ** (db / 20)
            path = os.path.join(ROOT, f'clips/out-{name}', level, clips[-1]['id'] + '.wav')
            os.makedirs(os.path.dirname(path), exist_ok=True)
            sf.write(path, y * min(1, 0.95 / float(np.abs(y).max())), 16000, subtype='PCM_16')
    head = {'note': 'Nobody speaks to the mic in these. Real background sound from DEMAND, CC BY 4.0, https://zenodo.org/records/1227121. "from" is the second the piece starts at.',
            'seed': seed, 'levels': real.LEVELS}
    with open(os.path.join(ROOT, f'clips/sentences-{name}.json'), 'w') as f:
        f.write(json.dumps(head)[:-1] + ', "clips": [\n' + ',\n'.join(json.dumps(c) for c in clips) + '\n]}\n')
    print(f'{name}: {len(clips)} pieces of noise at {len(real.LEVELS)} levels')


if __name__ == '__main__':
    if sys.argv[1] == 'still':
        still('still', os.path.join(real.OUT, 'demand'), real.ROOM_NAMES, 2027)
        still('unseen-still', os.path.join(OUT, 'demand'), ROOMS, 2028)
    else:
        {'pick': pick, 'mix': mix}[sys.argv[1]]()
