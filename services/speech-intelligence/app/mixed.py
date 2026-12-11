"""One call, more than one language: the language is worked out phrase by phrase.

A sales call in India moves between Hindi and English, speaker by speaker and
inside one sentence. Read with one language for the whole recording, the other
one comes out wrong: English answers forced into Hindi are written in
Devanagari, and Hindi forced into English is translated instead of written
down. Here the speech is cut into phrases at its pauses, each phrase's language
is judged on its own, and every stretch of one language is transcribed in it.
A Hindi stretch is primed the Hinglish way (engine.prompt_for), so the English
words people drop into Hindi stay English.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from typing import Any

import numpy as np

from .config import RuntimeConfig
from .engine import Detected, Segment, detect_language, transcribe_samples
from .options import JobOptions

# Speech closer together than this is one phrase.
PHRASE_GAP_SECONDS = 0.6
# Whisper judges language on at most 30 seconds; a phrase never runs past it.
MAX_PHRASE_SECONDS = 25
# A shorter phrase ("haan", "ok", "ji") is too little to judge: it takes its neighbours' language.
SURE_SECONDS = 1.5
SURE_PROBABILITY = 0.5

SpeechFinder = Callable[[np.ndarray], list[tuple[int, int]]]


@dataclass(frozen=True)
class Run:
    """A stretch of the audio in one language, as sample offsets."""

    start: int
    end: int
    language: str


def find_speech(samples: np.ndarray) -> list[tuple[int, int]]:
    """Where someone is speaking, as sample offsets: the silence detector Whisper itself uses."""
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    found = get_speech_timestamps(samples, VadOptions(min_silence_duration_ms=300, speech_pad_ms=100))
    return [(int(item["start"]), int(item["end"])) for item in found]


def phrases_of(speech: list[tuple[int, int]], sample_rate: int) -> list[tuple[int, int]]:
    """Speech joined across short pauses, cut so that no phrase is longer than MAX_PHRASE_SECONDS."""
    gap = PHRASE_GAP_SECONDS * sample_rate
    longest = MAX_PHRASE_SECONDS * sample_rate
    joined: list[list[int]] = []
    for start, end in speech:
        if joined and start - joined[-1][1] <= gap and end - joined[-1][0] <= longest:
            joined[-1][1] = end
        else:
            joined.append([start, end])
    phrases: list[tuple[int, int]] = []
    for start, end in joined:
        while end - start > longest:
            phrases.append((start, start + longest))
            start += longest
        phrases.append((start, end))
    return phrases


def _sure(phrase: tuple[int, int], found: Detected, sample_rate: int) -> bool:
    return phrase[1] - phrase[0] >= SURE_SECONDS * sample_rate and found.probability >= SURE_PROBABILITY


def runs_of(phrases: list[tuple[int, int]], found: list[Detected], sample_rate: int, fallback: str) -> list[Run]:
    """The phrases grouped into stretches of one language.

    A phrase too short or too unclear to judge takes the language of the phrase
    before it, else of the next one that is clear, else ``fallback``: a lone
    "ok" in a Hindi conversation is not a switch to English.
    """
    sure = [found_.language if _sure(phrase, found_, sample_rate) else None for phrase, found_ in zip(phrases, found)]
    runs: list[Run] = []
    previous: str | None = None
    for index, (phrase, language) in enumerate(zip(phrases, sure)):
        chosen = language or previous or next((later for later in sure[index + 1 :] if later), None) or fallback
        previous = chosen
        if runs and runs[-1].language == chosen:
            runs[-1] = Run(runs[-1].start, phrase[1], chosen)
        else:
            runs.append(Run(phrase[0], phrase[1], chosen))
    return runs


def language_runs(
    model: Any,
    samples: np.ndarray,
    *,
    candidates: tuple[str, ...],
    sample_rate: int,
    fallback: str,
    speech_finder: SpeechFinder | None = None,
) -> list[Run]:
    """Where each language is spoken in this piece of the recording."""
    phrases = phrases_of((speech_finder or find_speech)(samples), sample_rate)
    found = [detect_language(model, [samples[start:end]], candidates) for start, end in phrases]
    return runs_of(phrases, found, sample_rate, fallback)


def transcribe_runs(
    model: Any,
    samples: np.ndarray,
    runs: list[Run],
    *,
    options: JobOptions,
    config: RuntimeConfig,
    offset_ms: int,
    sample_rate: int,
) -> Iterable[Segment]:
    """Every stretch transcribed in its own language, on the recording's own clock."""
    for run in runs:
        start_ms = offset_ms + round(run.start * 1000 / sample_rate)
        yield from transcribe_samples(model, samples[run.start : run.end], language=run.language, options=options, config=config, offset_ms=start_ms)


def dominant(spoken: dict[str, int], fallback: str) -> Detected:
    """The language most of the call was in, with its share of the speech."""
    total = sum(spoken.values())
    if total <= 0:
        return Detected(fallback, 0.0)
    best = max(spoken, key=lambda language: spoken[language])
    return Detected(best, round(spoken[best] / total, 4))
