"""Build the sound-alike table from the public CMU pronouncing dictionary.

Reads data/cmudict/cmudict.dict and writes lib/soundalike.ts.
Only numbers, dose units, clock words and negations are kept.
Two words are partners when the edit distance between their phoneme
strings, divided by the longer length, is at or under LIMIT, or when one
is the other with the ending cut off (eight, eighteen, eighty).
A negation is paired only with its own n't form (can, can't).

Run: python3 -I scripts/build_table.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DICT = ROOT / "data" / "cmudict" / "cmudict.dict"
OUT = ROOT / "lib" / "soundalike.ts"
LIMIT = 0.36

GROUPS = {
    "number": (
        "zero one two three four five six seven eight nine ten eleven twelve "
        "thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty "
        "thirty forty fifty sixty seventy eighty ninety hundred thousand"
    ).split(),
    "unit": (
        "milligram milligrams microgram micrograms gram grams kilogram kilograms "
        "milliliter milliliters millimeter millimeters liter liters unit units tablet tablets pill pills "
        "drop drops percent"
    ).split(),
    "clock": ["a.m.", "p.m."],
    "negation": (
        "can can't do don't does doesn't did didn't is isn't are aren't was wasn't "
        "were weren't should shouldn't could couldn't would wouldn't has hasn't "
        "have haven't"
    ).split(),
}

VOWELS = set("AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW".split())


def load(path):
    prons = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.split(" #")[0].strip()
        if not line:
            continue
        word, *phones = line.split()
        base = word.split("(")[0]
        phones = tuple(p.rstrip("012") for p in phones)
        prons.setdefault(base, []).append(phones)
    return prons


def cost(a, b):
    if a == b:
        return 0.0
    # swapping one vowel for another is a smaller change than vowel for consonant
    if a in VOWELS and b in VOWELS:
        return 0.6
    return 1.0


def distance(a, b):
    prev = [float(j) for j in range(len(b) + 1)]
    for i, pa in enumerate(a, 1):
        cur = [float(i)]
        for j, pb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost(pa, pb)))
        prev = cur
    return prev[-1] / max(len(a), len(b))


def negation_pair(a, b):
    # do / don't, and can / can't where the n is shared
    short, long = sorted((a, b), key=len)
    return long in (short + "n't", short + "'t")


def main():
    prons = load(DICT)
    table = {}
    missing = []
    for group, words in GROUPS.items():
        for w in words:
            if w not in prons:
                missing.append(w)
        words = [w for w in words if w in prons]
        for w in words:
            partners = []
            for other in words:
                if other == w:
                    continue
                # a plural is not a mishearing risk worth a flag
                if group == "unit" and w.endswith("s") != other.endswith("s"):
                    continue
                if group == "negation" and not negation_pair(w, other):
                    continue
                d = min(distance(a, b) for a in prons[w] for b in prons[other])
                clipped = any(
                    a[: len(b)] == b or b[: len(a)] == a
                    for a in prons[w]
                    for b in prons[other]
                )
                if d <= LIMIT or clipped or group == "negation":
                    partners.append({"word": other, "distance": round(d, 3)})
            partners.sort(key=lambda p: (p["distance"], p["word"]))
            table[w] = {"group": group, "partners": partners}
    if missing:
        print("not in the dictionary:", ", ".join(missing), file=sys.stderr)
        sys.exit(1)
    body = json.dumps(table, indent=1, sort_keys=True)
    OUT.write_text(
        "// Made by scripts/build_table.py from the CMU pronouncing dictionary. Do not edit by hand.\n"
        "export type Partner = { word: string; distance: number };\n"
        "export type Entry = { group: 'number' | 'unit' | 'clock' | 'negation'; partners: Partner[] };\n"
        f"export const LIMIT = {LIMIT};\n"
        f"export const SOUNDALIKE: Record<string, Entry> = {body};\n",
        encoding="utf-8",
    )
    pairs = sum(len(e["partners"]) for e in table.values()) // 2
    print(f"{len(table)} words, {pairs} partner pairs, limit {LIMIT}")
    for w in sorted(table):
        if table[w]["partners"]:
            print(f"  {w}: " + ", ".join(f"{p['word']} {p['distance']}" for p in table[w]["partners"]))


main()
