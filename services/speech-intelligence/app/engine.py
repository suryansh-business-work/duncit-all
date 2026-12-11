"""Faster-Whisper, loaded only when there is something to transcribe.

One model is kept in memory. It is loaded on the first job that needs it, again
when an administrator switches model, device or threads, and dropped after the
configured idle time.
"""

from __future__ import annotations

import gc
import math
import threading
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any

import numpy as np

from .config import RuntimeConfig
from .errors import SpeechError
from .models import ModelLibrary
from .options import HINGLISH, MIXED, JobOptions

DETECT_WINDOWS = 3
DETECT_SECONDS = 30
# Whisper follows the script of what it was shown: with this in front, Hindi mixed
# with English comes out as people type it, instead of English words in Devanagari.
HINGLISH_PROMPT = "Haan ji, main aapko app ke baare mein bata raha hoon. Meeting kal 5 baje hai, please booking confirm kar dijiye."


@dataclass(frozen=True)
class Word:
    start_ms: int
    end_ms: int
    text: str
    confidence: float


@dataclass
class Segment:
    start_ms: int
    end_ms: int
    text: str
    confidence: float
    words: list[Word] = field(default_factory=list)
    speaker: str | None = None


@dataclass(frozen=True)
class Detected:
    language: str
    probability: float


def load_whisper(path: str, config: RuntimeConfig) -> Any:
    """Imported here so everything else runs, and is tested, without the library."""
    import onnxruntime
    from faster_whisper import WhisperModel

    # The silence detector runs on it, and nothing here reports to anybody.
    onnxruntime.disable_telemetry_events()

    return WhisperModel(
        path,
        device=config.device,
        compute_type=config.compute_type,
        cpu_threads=config.cpu_threads,
        # One worker per batch job, and one so a voice message never waits for a long call.
        num_workers=config.max_concurrent_jobs + 1,
    )


def _ms(seconds: float) -> int:
    return max(0, round(seconds * 1000))


def _confidence(average_logprob: float) -> float:
    return round(min(1.0, math.exp(min(0.0, average_logprob))), 4)


def to_segment(raw: Any, offset_ms: int) -> Segment:
    words = [
        Word(offset_ms + _ms(word.start), offset_ms + _ms(word.end), word.word.strip(), round(float(word.probability), 4))
        for word in (raw.words or [])
        if word.word.strip()
    ]
    return Segment(
        start_ms=offset_ms + _ms(raw.start),
        end_ms=offset_ms + _ms(raw.end),
        text=raw.text.strip(),
        confidence=_confidence(float(raw.avg_logprob)),
        words=words,
    )


def detection_windows(total_frames: int, sample_rate: int) -> list[tuple[int, int]]:
    """(start, length) of the stretches language is judged on: the beginning, middle and end."""
    length = DETECT_SECONDS * sample_rate
    if total_frames <= length:
        return [(0, total_frames)]
    last = total_frames - length
    return [(round(last * index / (DETECT_WINDOWS - 1)), length) for index in range(DETECT_WINDOWS)]


class Engine:
    def __init__(
        self,
        library: ModelLibrary,
        loader: Callable[[str, RuntimeConfig], Any] = load_whisper,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._library = library
        self._loader = loader
        self._clock = clock
        self._lock = threading.Lock()
        self._model: Any = None
        self._key: tuple[Any, ...] | None = None
        self._name: str | None = None
        self._used_at = 0.0
        self._in_use = 0
        # Called before a model is loaded, so whatever else holds memory can let go of it.
        self.before_load: Callable[[], None] = lambda: None

    @property
    def loaded(self) -> str | None:
        return self._name

    def acquire(self, name: str, config: RuntimeConfig) -> Any:
        """The model, loaded if it is not. Every ``acquire`` is paired with one ``release``."""
        with self._lock:
            key = (name, *config.engine_signature)
            if self._key != key:
                if not self._library.is_installed(name):
                    raise SpeechError("MODEL_NOT_INSTALLED", f"The {name} model is not downloaded.", 409)
                self._drop()
                self.before_load()
                self._model = self._loader(str(self._library.path_of(name)), config)
                self._key, self._name = key, name
            self._in_use += 1
            self._used_at = self._clock()
            return self._model

    def release(self) -> None:
        with self._lock:
            self._in_use = max(0, self._in_use - 1)
            self._used_at = self._clock()

    def _drop(self) -> None:
        self._model, self._key, self._name = None, None, None
        gc.collect()

    def unload_if_idle(self, idle_minutes: int) -> bool:
        """Free the model's memory after ``idle_minutes`` without work; 0 keeps it loaded."""
        with self._lock:
            idle = self._clock() - self._used_at
            if idle_minutes <= 0 or self._model is None or self._in_use or idle < idle_minutes * 60:
                return False
            self._drop()
            return True

    def forget(self, name: str) -> None:
        """Drop the model if it is ``name``: its files are about to go."""
        with self._lock:
            if self._name == name:
                self._drop()


def fallback_language(candidates: tuple[str, ...]) -> str:
    """The language assumed when there is no evidence: Hindi when Duncit works in it."""
    return "hi" if "hi" in candidates else next(iter(candidates), "en")


def detect_language(model: Any, windows: Iterable[np.ndarray], candidates: tuple[str, ...]) -> Detected:
    """The language with the most evidence across the windows, among ``candidates`` when given.

    Spoken Hindi and Urdu sound alike to the model, and an Urdu guess comes out
    in Arabic script; limiting the answer to the languages Duncit works in is
    what keeps a Hindi call readable.
    """
    totals: dict[str, float] = {}
    for samples in windows:
        _language, _probability, ranking = model.detect_language(audio=samples)
        for language, probability in ranking:
            totals[language] = totals.get(language, 0.0) + float(probability)
    allowed = {language: score for language, score in totals.items() if not candidates or language in candidates}
    if not allowed:
        return Detected(fallback_language(candidates), 0.0)
    best = max(allowed, key=lambda language: allowed[language])
    total = sum(totals.values()) or 1.0
    return Detected(best, round(allowed[best] / total, 4))


def prompt_for(options: JobOptions, language: str | None = None) -> str | None:
    """The text Whisper is primed with. A Hindi stretch of a mixed call is written the
    Hinglish way too: it is the one script in which the English words of that stretch
    stay English."""
    hint = options.prompt.strip()
    hinglish = options.language == HINGLISH or (options.language == MIXED and language == "hi")
    parts = [HINGLISH_PROMPT if hinglish else "", hint]
    joined = " ".join(part for part in parts if part)
    return joined or None


def transcribe_samples(model: Any, samples: np.ndarray, *, language: str, options: JobOptions, config: RuntimeConfig, offset_ms: int) -> Iterable[Segment]:
    """Segments of one piece of a recording, as they are found, on the recording's own clock."""
    found, _info = model.transcribe(
        samples,
        language=language,
        task=options.task,
        beam_size=config.beam_size,
        vad_filter=options.vad,
        vad_parameters={"min_silence_duration_ms": 500, "speech_pad_ms": 200} if options.vad else None,
        word_timestamps=options.word_timestamps or options.diarize,
        # A line carried forward is how one misheard phrase becomes ten repeats of it.
        condition_on_previous_text=False,
        initial_prompt=prompt_for(options, language),
        hallucination_silence_threshold=2.0 if options.word_timestamps else None,
    )
    for raw in found:
        segment = to_segment(raw, offset_ms)
        if segment.text:
            yield segment
