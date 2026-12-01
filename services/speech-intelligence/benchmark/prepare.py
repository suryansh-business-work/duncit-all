"""Build a small test set from public recordings: Hindi and English (FLEURS), Hinglish (OpenSLR 104).

    python benchmark/prepare.py <work dir> [clips per language]

Writes ``manifest.tsv`` (language, wav path, reference text). Only public,
openly licensed test recordings: never a call or a message of a real person.
"""

from __future__ import annotations

import csv
import subprocess
import sys
import tarfile
import urllib.request
from pathlib import Path
from zlib import crc32

FLEURS = "https://huggingface.co/datasets/google/fleurs/resolve/main/data"
MUCS = "https://www.openslr.org/resources/104/Hindi-English_test.tar.gz"
MIN_SECONDS, MAX_SECONDS = 3.0, 25.0


def fetch(url: str, target: Path) -> Path:
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        print("fetching", url, flush=True)
        partial = target.with_suffix(".part")
        urllib.request.urlretrieve(url, partial)  # noqa: S310 - the two public hosts above
        partial.rename(target)
    return target


def fleurs(root: Path, code: str, label: str, clips: int) -> list[list[str]]:
    table = fetch(f"{FLEURS}/{code}/test.tsv", root / code / "test.tsv")
    archive = fetch(f"{FLEURS}/{code}/audio/test.tar.gz", root / code / "test.tar.gz")
    with table.open(encoding="utf-8") as handle:
        rows = list(csv.reader(handle, delimiter="\t", quoting=csv.QUOTE_NONE))
    chosen: dict[str, str] = {}
    for row in rows:
        # id, file, raw text, normalised text, characters, samples, gender
        if len(row) >= 6 and row[5].isdigit() and MIN_SECONDS * 16_000 <= int(row[5]) <= MAX_SECONDS * 16_000:
            chosen.setdefault(row[1], row[3])
        if len(chosen) == clips:
            break
    out: list[list[str]] = []
    with tarfile.open(archive) as tar:
        for member in tar:
            name = Path(member.name).name
            if name in chosen and member.isfile():
                target = root / code / name
                source = tar.extractfile(member)
                if source is None:
                    continue
                target.write_bytes(source.read())
                out.append([label, str(target), chosen[name]])
    return out


def mucs(root: Path, clips: int) -> list[list[str]]:
    archive = fetch(MUCS, root / "mucs" / "test.tar.gz")
    with tarfile.open(archive) as tar:
        tar.extractall(root / "mucs", filter="data")
    text_file = next((root / "mucs").rglob("transcripts/text"))
    folder = text_file.parent
    texts = dict(line.split(maxsplit=1) for line in text_file.read_text("utf-8").splitlines() if " " in line)
    waves = {path.stem: path for path in (root / "mucs").rglob("*.wav")}
    out: list[list[str]] = []
    for line in (folder / "segments").read_text("utf-8").splitlines():
        utterance, recording, start, end = line.split()[:4]
        seconds = float(end) - float(start)
        source = waves.get(recording)
        if source is None or utterance not in texts or not MIN_SECONDS <= seconds <= MAX_SECONDS:
            continue
        # One from every few, so more than one speaker is heard.
        if crc32(utterance.encode()) % 7:
            continue
        target = root / "mucs" / "cut" / f"{utterance}.wav"
        target.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["ffmpeg", "-nostdin", "-v", "error", "-y", "-ss", start, "-t", str(seconds), "-i", str(source), "-ac", "1", "-ar", "16000", str(target)],
            check=True,
        )
        out.append(["hinglish", str(target), texts[utterance]])
        if len(out) == clips:
            break
    return out


def main() -> None:
    root = Path(sys.argv[1])
    clips = int(sys.argv[2]) if len(sys.argv) > 2 else 40
    rows = fleurs(root, "hi_in", "hi", clips) + fleurs(root, "en_us", "en", clips)
    try:
        rows += mucs(root, clips)
    except Exception as error:  # noqa: BLE001 - Hindi and English are still worth measuring
        print("Hinglish set unavailable:", error, flush=True)
    with (root / "manifest.tsv").open("w", encoding="utf-8", newline="") as handle:
        csv.writer(handle, delimiter="\t").writerows(rows)
    print(len(rows), "clips", flush=True)


if __name__ == "__main__":
    main()
