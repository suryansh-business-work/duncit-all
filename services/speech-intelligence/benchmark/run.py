"""Measure a model on a manifest: speed (real-time factor), memory and error rates, per language.

    python benchmark/run.py <manifest.tsv> <model> <threads> [mode]

``mode`` is how the language is chosen: ``known`` (told), ``auto`` (worked out
among Hindi and English, as production does) or ``hinglish``.
"""

from __future__ import annotations

import csv
import json
import resource
import sys
import tempfile
import time
import unicodedata
from collections import defaultdict
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

sys.path.insert(0, __file__.rsplit("/", 2)[0])

from app import media  # noqa: E402
from app.engine import HINGLISH_PROMPT, detect_language, detection_windows  # noqa: E402


def words_of(text: str) -> list[str]:
    """Lower case, no punctuation, marks kept (a Devanagari vowel sign is a mark)."""
    kept = "".join(ch if unicodedata.category(ch)[0] in "LMN" else " " for ch in unicodedata.normalize("NFKC", text.lower()))
    return kept.split()


def distance(reference: list[str], found: list[str]) -> int:
    row = list(range(len(found) + 1))
    for i, expected in enumerate(reference, 1):
        previous, row[0] = row[0], i
        for j, actual in enumerate(found, 1):
            previous, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, previous + (expected != actual))
    return row[-1]


def main() -> None:
    manifest, name, threads = sys.argv[1], sys.argv[2], int(sys.argv[3])
    mode = sys.argv[4] if len(sys.argv) > 4 else "known"
    with open(manifest, encoding="utf-8") as handle:
        rows = list(csv.reader(handle, delimiter="\t"))
    began = time.monotonic()
    model = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=threads, num_workers=1, download_root="/models")
    load_seconds = time.monotonic() - began
    stats: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    samples_out: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for label, path, reference in rows:
        started = time.monotonic()
        work = Path(tempfile.gettempdir()) / "bench.wav"
        media.normalize(Path(path), work, denoise=False, max_minutes=10)
        audio = media.read_samples(work, 0, 16_000 * 600)
        language: str | None = "en" if label == "en" else "hi"
        if mode == "auto":
            windows = (np.asarray(audio[start : start + length]) for start, length in detection_windows(len(audio), 16_000))
            language = detect_language(model, windows, ("hi", "en")).language
        prompt = HINGLISH_PROMPT if mode == "hinglish" and label != "en" else None
        segments, _info = model.transcribe(
            audio, language=language, beam_size=5, vad_filter=True, word_timestamps=True, condition_on_previous_text=False, initial_prompt=prompt
        )
        text = " ".join(segment.text.strip() for segment in segments)
        stat = stats[label]
        stat["seconds"] += len(audio) / 16_000
        stat["run"] += time.monotonic() - started
        wanted, got = words_of(reference), words_of(text)
        stat["words"] += len(wanted)
        stat["word_errors"] += distance(wanted, got)
        stat["chars"] += len("".join(wanted))
        stat["char_errors"] += distance(list("".join(wanted)), list("".join(got)))
        stat["clips"] += 1
        stat["right_language"] += language == ("en" if label == "en" else "hi")
        if len(samples_out[label]) < 2:
            samples_out[label].append((reference, text))
    report = {
        "model": name,
        "threads": threads,
        "mode": mode,
        "load_seconds": round(load_seconds, 1),
        "peak_memory_mb": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024),
        "languages": {
            label: {
                "clips": int(stat["clips"]),
                "audio_seconds": round(stat["seconds"]),
                "real_time_factor": round(stat["run"] / stat["seconds"], 3),
                "wer_percent": round(100 * stat["word_errors"] / stat["words"], 1),
                "cer_percent": round(100 * stat["char_errors"] / stat["chars"], 1),
                "language_right_percent": round(100 * stat["right_language"] / stat["clips"]),
            }
            for label, stat in stats.items()
        },
        "samples": samples_out,
    }
    print(json.dumps(report, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
