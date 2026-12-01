"""Cutting a long recording at its quiet moments.

A two-hour recording is transcribed a few minutes at a time: memory stays flat,
progress is real, and a cancel takes effect soon. Each cut falls where the sound
is quietest near the target length, so no word is split.
"""

from __future__ import annotations

import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .media import SAMPLE_RATE, read_samples

SEARCH_SECONDS = 30
FRAME_SECONDS = 0.02
QUIET_SECONDS = 0.4


@dataclass(frozen=True)
class Chunk:
    index: int
    start_frame: int
    frames: int

    @property
    def start_ms(self) -> int:
        return round(self.start_frame * 1000 / SAMPLE_RATE)


def quietest_offset(samples: np.ndarray) -> int:
    """The middle of the quietest stretch in ``samples``, as a sample offset."""
    frame = int(SAMPLE_RATE * FRAME_SECONDS)
    count = len(samples) // frame
    if count == 0:
        return len(samples)
    energy = np.square(samples[: count * frame].reshape(count, frame)).mean(axis=1)
    window = max(1, round(QUIET_SECONDS / FRAME_SECONDS))
    if count <= window:
        return int(np.argmin(energy)) * frame
    sums = np.convolve(energy, np.ones(window), mode="valid")
    return (int(np.argmin(sums)) + window // 2) * frame


def plan(path: Path, chunk_minutes: int) -> list[Chunk]:
    """The pieces of a normalised WAV, in order, covering every sample once."""
    with wave.open(str(path), "rb") as handle:
        total = handle.getnframes()
    target = chunk_minutes * 60 * SAMPLE_RATE
    search = min(SEARCH_SECONDS * SAMPLE_RATE, target // 2)
    chunks: list[Chunk] = []
    start = 0
    # A tail shorter than the search window joins the last piece instead of standing alone.
    while total - start > target + search:
        window_start = start + target - search
        cut = window_start + quietest_offset(read_samples(path, window_start, search))
        chunks.append(Chunk(len(chunks), start, cut - start))
        start = cut
    chunks.append(Chunk(len(chunks), start, total - start))
    return chunks
