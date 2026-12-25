#!/usr/bin/env python3
"""Three open speech models hear the clips of the real set, on a GPU. Writes data/second/<model>-real.json, the same shape as the others.
None of them is told what nova-3 heard. Level "plain" is the clip with no noise added.
Run on the GPU machine: python open_listeners.py <folder with quiet/ busy/ loud/ plain/> <folder to write to>
Needs torch, transformers and nemo_toolkit[asr]. Each model runs with its own default settings, English in, English out."""
import gc, glob, json, os, sys, time
import torch

clips, out = sys.argv[1], sys.argv[2]
files = sorted(glob.glob(f'{clips}/*/*.wav'))
print(len(files), 'clips', flush=True)
torch.cuda.set_per_process_memory_fraction(min(1.0, 14e9 / torch.cuda.mem_get_info()[1]))  # the machine is shared
os.makedirs(out, exist_ok=True)


def whisper():
    from transformers import pipeline
    asr = pipeline('automatic-speech-recognition', 'openai/whisper-large-v3', dtype=torch.float16, device='cuda')
    got = asr(list(files), batch_size=4, generate_kwargs={'language': 'english', 'task': 'transcribe', 'max_new_tokens': 200})
    return [g['text'] for g in got]


def nemo(name, **how):
    from nemo.collections.asr.models import ASRModel
    asr = ASRModel.from_pretrained(name).cuda().eval()
    return [h.text for h in asr.transcribe(files, batch_size=4, **how)]


MODELS = {
    'whisper-large-v3': ('openai/whisper-large-v3', whisper),
    'parakeet-tdt-0.6b-v2': ('nvidia/parakeet-tdt-0.6b-v2', lambda: nemo('nvidia/parakeet-tdt-0.6b-v2')),
    'canary-1b-v2': ('nvidia/canary-1b-v2', lambda: nemo('nvidia/canary-1b-v2', source_lang='en', target_lang='en')),
}
for name, (full, run) in MODELS.items():
    if os.path.exists(f'{out}/{name}-real.json'):
        continue  # each model hears the clips once
    t0 = time.time()
    said = run()
    rows = [{'level': f.split('/')[-2], 'clip': os.path.basename(f)[:-4], 'words': [{'text': w} for w in t.split()]} for f, t in zip(files, said)]
    head = {'when': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'model': full}
    with open(f'{out}/{name}-real.json', 'w') as f:
        f.write(json.dumps(head)[:-1] + ',"clips":[\n' + ',\n'.join(json.dumps(r) for r in rows) + '\n]}\n')
    print(name, len(rows), 'clips', round(time.time() - t0), 's, peak', round(torch.cuda.max_memory_allocated() / 1e9, 1), 'GB', flush=True)
    gc.collect()
    torch.cuda.empty_cache()
