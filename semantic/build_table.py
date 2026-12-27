"""Builds the word tables Bit uses to recognise meaning (public/vectors).

Source: ConceptNet Numberbatch 19.08 (CC BY-SA 4.0), 9.1 million rows, 300 dimensions.
Result: one table per language with the most frequent words, 64 dimensions, one byte each.

    python semantic/build_table.py numberbatch-19.08.txt.gz

See semantic/README.md for the choices behind the numbers.
"""

from __future__ import annotations

import argparse
import gzip
import json
import math
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

import numpy as np
from wordfreq import top_n_list, zipf_frequency

LANGS = ["pt", "en", "es", "it", "fr"]
ROOT = Path(__file__).resolve().parent.parent
WORD = re.compile(r"[^\W\d_]+(?:-[^\W\d_]+)*")

# Verb endings that send an inflected form back to its infinitive when the inflected
# form has no vector of its own ("recebeu" -> "receber").
ENDINGS = {
    "pt": "ou ei aram ava avam ando ado ada ados adas a am o amos arei ara arao aria e em eu eram ia iam endo ido ida idos idas iu iram indo i er ir ar isse esse asse ie".split(),
    "es": "o e aron aba aban ando ado ada ados adas a an amos are ara aran aria en io ieron ia ian iendo ido ida idos idas i iera iste aste".split(),
    "it": "o ai arono ava avano ando ato ata ati ate a ano iamo era eranno erebbe e ono eva evano endo uto uta uti ute ito ita iti ite i isce iscono".split(),
    "fr": "e es ent ait aient ant a ai erent era eront erait ee ees i is it ie issent issait u ue us ues ons ez".split(),
}
INFINITIVES = {"pt": ["ar", "er", "ir"], "es": ["ar", "er", "ir"], "it": ["are", "ere", "ire"], "fr": ["er", "ir", "re", "oir"]}


def fold(word: str) -> str:
    text = unicodedata.normalize("NFD", word.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return text.replace("\u2019", "'").replace("ß", "ss").replace("œ", "oe").replace("æ", "ae")


def base_words() -> dict[str, set[str]]:
    """Words used in the published bases: they must be in the table even if they are rare."""
    words: dict[str, set[str]] = defaultdict(set)

    def visit(node: object) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                if key in LANGS:
                    for text in value if isinstance(value, list) else [value]:
                        if isinstance(text, str):
                            words[key].update(w.lower() for w in WORD.findall(text))
                else:
                    visit(value)
        elif isinstance(node, list):
            for item in node:
                visit(item)

    for path in sorted((ROOT / "bases").glob("*.json")):
        visit(json.loads(path.read_text("utf-8")))
    return words


def supplement() -> list[tuple[str, str, list[str]]]:
    rows = []
    for line in (ROOT / "semantic" / "suplemento.tsv").read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            lang, word, parts = line.split("\t")
            rows.append((lang, word, parts.split()))
    return rows


def wanted(per_lang: int) -> dict[str, dict[str, float]]:
    out: dict[str, dict[str, float]] = {}
    extra = base_words()
    for lang in LANGS:
        words = {w: zipf_frequency(w, lang) for w in top_n_list(lang, per_lang * 2) if WORD.fullmatch(w)}
        for w in extra[lang]:
            words.setdefault(w, zipf_frequency(w, lang))
        for l, w, _ in supplement():
            if l == lang:
                words.setdefault(w, max(2.5, zipf_frequency(w, lang)))
        out[lang] = words
    return out


def read_vectors(path: Path, need: set[tuple[str, str]]) -> dict[tuple[str, str], np.ndarray]:
    prefixes = tuple(f"/c/{lang}/".encode() for lang in LANGS)
    found: dict[tuple[str, str], np.ndarray] = {}
    with gzip.open(path, "rb") as file:
        file.readline()
        for line in file:
            if not line.startswith(prefixes):
                continue
            key, rest = line.split(b" ", 1)
            name = key.decode()
            pair = (name[3:5], name[6:])
            if pair in need:
                vector = np.array(rest.split(), dtype=np.float32)
                found[pair] = vector / (np.linalg.norm(vector) or 1)
    return found


def infinitives(word: str, lang: str) -> list[str]:
    out = []
    for ending in sorted(ENDINGS.get(lang, []), key=len, reverse=True):
        if word.endswith(ending) and len(word) - len(ending) >= 2:
            out += [word[: -len(ending)] + inf for inf in INFINITIVES[lang]]
    return out


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("numberbatch", type=Path)
    cli.add_argument("--words", type=int, default=20_000, help="words per language")
    cli.add_argument("--dims", type=int, default=64)
    cli.add_argument("--out", type=Path, default=ROOT / "public" / "vectors")
    args = cli.parse_args()

    words = wanted(args.words)
    extras = supplement()
    need = {(lang, w) for lang in LANGS for w in words[lang]} | {("en", w) for lang in LANGS for w in words[lang]}
    for lang in LANGS:
        need |= {(lang, inf) for w in words[lang] for inf in infinitives(w, lang)}
    for lang, _, parts in extras:
        need |= {tuple(p.split(":")) if ":" in p else (lang, p) for p in parts}
    vectors = read_vectors(args.numberbatch, need)

    full: dict[str, dict[str, np.ndarray]] = {}
    stats: dict[str, dict[str, float]] = {}
    for lang in LANGS:
        table: dict[str, np.ndarray] = {}
        freq: dict[str, float] = defaultdict(float)
        how = {"own": 0, "infinitive": 0, "english": 0, "missing": 0}
        for w in sorted(words[lang], key=lambda w: -words[lang][w]):
            key = fold(w)
            freq[key] += 10 ** words[lang][w]
            if key in table:
                continue
            guess = next((vectors[(lang, i)] for i in infinitives(w, lang) if (lang, i) in vectors), None)
            if (lang, w) in vectors:
                table[key], source = vectors[(lang, w)], "own"
            elif guess is not None:
                table[key], source = guess, "infinitive"
            elif ("en", w) in vectors:
                table[key], source = vectors[("en", w)], "english"
            else:
                source = "missing"
            how[source] += 1
        for l, w, parts in extras:
            if l == lang:
                parts_found = [vectors[k] for p in parts if (k := tuple(p.split(":")) if ":" in p else (lang, p)) in vectors]
                if not parts_found:
                    raise SystemExit(f"suplemento: nenhuma palavra de apoio encontrada para {lang}:{w}")
                mean = np.mean(parts_found, axis=0)
                table[fold(w)] = mean / np.linalg.norm(mean)
        rare = {fold(w) for w in base_words()[lang]} | {fold(w) for l, w, _ in extras if l == lang}
        order = sorted(table, key=lambda k: (k not in rare, -freq[k]))[: args.words]
        full[lang] = {k: table[k] for k in sorted(order)}
        stats[lang] = {**how, "zipf": {k: math.log10(freq[k]) if freq[k] > 0 else 2.5 for k in order}}

    matrix = np.stack([v for lang in LANGS for v in full[lang].values()])
    _, axes = np.linalg.eigh(matrix.T @ matrix / len(matrix))
    axes = axes[:, ::-1][:, : args.dims]
    small = matrix @ axes
    small /= np.linalg.norm(small, axis=1, keepdims=True)
    scale = 127 / np.abs(small).max()

    args.out.mkdir(parents=True, exist_ok=True)
    report = {}
    for lang in LANGS:
        rows: dict[bytes, int] = {}
        lines, previous = [], 0
        for word, vector in full[lang].items():
            v = vector @ axes
            data = np.round(v / np.linalg.norm(v) * scale).astype(np.int8).tobytes()
            row = rows.setdefault(data, len(rows))
            zipf = stats[lang]["zipf"][word]
            lines.append(f"{word}\t{row - previous}\t{round(min(8, max(0, zipf)) * 10)}")
            previous = row
        text = "\n".join(lines) + "\n"
        (args.out / f"{lang}.txt").write_text(text, "utf-8")
        (args.out / f"{lang}.bin").write_bytes(b"".join(rows))
        report[lang] = {k: v for k, v in stats[lang].items() if k != "zipf"} | {
            "words": len(lines),
            "rows": len(rows),
            "bytes": len(b"".join(rows)) + len(gzip.compress(text.encode())),
        }
    (args.out / "meta.json").write_text(json.dumps({"dims": args.dims, "source": "ConceptNet Numberbatch 19.08", "license": "CC BY-SA 4.0", "langs": report}, indent=2) + "\n", "utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
