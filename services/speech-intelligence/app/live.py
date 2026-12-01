"""Live testing: one model listening to somebody speak, in short pieces.

The Tech portal sends the last few seconds of the microphone again and again and
shows what comes back. Nothing is written to disk: the sound lives for one request.

The active model is asked through the engine every recording uses, so nothing is
loaded twice. Any other model is held here, beside it, for as long as somebody is
testing. One piece is read at a time, so a test never takes more of the machine
than one recording does and every model is timed alone.
"""

from __future__ import annotations

import gc
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any

import numpy as np

from .config import ConfigStore, RuntimeConfig
from .engine import Engine, detect_language, load_whisper, transcribe_samples
from .errors import SpeechError
from .media import SAMPLE_RATE
from .models import ModelLibrary, spec_of
from .options import JobOptions

BYTES_PER_SAMPLE = 2
MAX_SECONDS = 30
MAX_BYTES = MAX_SECONDS * SAMPLE_RATE * BYTES_PER_SAMPLE
# A piece shorter than this holds no word.
MIN_BYTES = SAMPLE_RATE * BYTES_PER_SAMPLE // 5
MAX_WAITING = 12
# A model heard from this recently belongs to a test that is still going on.
BUSY_SECONDS = 8.0
IDLE_SECONDS = 120.0


@dataclass
class Held:
    model: Any
    signature: tuple[Any, ...]
    used_at: float


def samples_of(raw: bytes) -> np.ndarray:
    """16 kHz mono signed 16-bit sound, as the model takes it."""
    if len(raw) < MIN_BYTES or len(raw) % BYTES_PER_SAMPLE:
        raise SpeechError("INVALID_AUDIO", "Send at least 0.2 seconds of 16-bit 16 kHz mono sound.", 422)
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0


def _busy() -> SpeechError:
    return SpeechError("TEST_BUSY", "Another model is being tested. This one starts when it is done.", 429)


class LiveTester:
    def __init__(
        self,
        library: ModelLibrary,
        engine: Engine,
        configs: ConfigStore,
        memory_room_mb: Callable[[], int],
        loader: Callable[[str, RuntimeConfig], Any] = load_whisper,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._library = library
        self._engine = engine
        self._configs = configs
        self._room = memory_room_mb
        self._loader = loader
        self._clock = clock
        # Never held while the engine is asked for a model: the engine takes it to make room.
        self._lock = threading.Lock()
        self._count_lock = threading.Lock()
        self._waiting = 0
        self._held: dict[str, Held] = {}

    @property
    def held(self) -> list[str]:
        return sorted(self._held)

    def run(self, name: str, raw: bytes, options: JobOptions) -> dict[str, Any]:
        """What ``name`` hears in one piece, and how long it took."""
        spec_of(name)
        if not self._library.is_installed(name):
            raise SpeechError("MODEL_NOT_INSTALLED", f"Download the {name} model first.", 409)
        samples = samples_of(raw)
        config = self._configs.current
        with self._turn():
            if name == config.model:
                return self._run_active(name, samples, options, config)
            return self._run_held(name, samples, options, config)

    def _run_active(self, name: str, samples: np.ndarray, options: JobOptions, config: RuntimeConfig) -> dict[str, Any]:
        started = self._clock()
        model = self._engine.acquire(name, config)
        load_ms = self._since(started)
        try:
            with self._lock:
                return self._read(name, model, samples, options, config, load_ms)
        finally:
            self._engine.release()

    def _run_held(self, name: str, samples: np.ndarray, options: JobOptions, config: RuntimeConfig) -> dict[str, Any]:
        with self._lock:
            started = self._clock()
            held = self._load(name, config)
            load_ms = self._since(started)
            try:
                return self._read(name, held.model, samples, options, config, load_ms)
            finally:
                held.used_at = self._clock()

    @contextmanager
    def _turn(self) -> Iterator[None]:
        with self._count_lock:
            if self._waiting >= MAX_WAITING:
                raise _busy()
            self._waiting += 1
        try:
            yield
        finally:
            with self._count_lock:
                self._waiting -= 1

    def _since(self, started: float) -> int:
        return round((self._clock() - started) * 1000)

    def _read(self, name: str, model: Any, samples: np.ndarray, options: JobOptions, config: RuntimeConfig, load_ms: int) -> dict[str, Any]:
        started = self._clock()
        language, probability = options.whisper_language, 1.0
        if language is None:
            found = detect_language(model, [samples], options.candidate_languages)
            language, probability = found.language, found.probability
        segments = list(transcribe_samples(model, samples, language=language, options=options, config=config, offset_ms=0))
        return {
            "model": name,
            "language": language,
            "language_probability": probability,
            "audio_ms": round(len(samples) * 1000 / SAMPLE_RATE),
            "load_ms": load_ms,
            "run_ms": self._since(started),
            "segments": [
                {"start_ms": segment.start_ms, "end_ms": segment.end_ms, "text": segment.text, "confidence": segment.confidence}
                for segment in segments
            ],
        }

    def _load(self, name: str, config: RuntimeConfig) -> Held:
        held = self._held.get(name)
        if held is not None and held.signature == config.engine_signature:
            return held
        self._drop(name)
        self._make_room(name, config)
        fresh = Held(self._loader(str(self._library.path_of(name)), config), config.engine_signature, self._clock())
        self._held[name] = fresh
        return fresh

    def _make_room(self, name: str, config: RuntimeConfig) -> None:
        """Room for ``name`` and for the active model, which must always be able to load."""
        needed = spec_of(name).ram_mb
        if self._engine.loaded != config.model:
            needed += spec_of(config.model).ram_mb
        while self._room() < needed:
            if not self._held:
                raise SpeechError("OUT_OF_MEMORY", f"There is not enough free memory to test the {name} model beside the active one.", 503)
            oldest = min(self._held, key=lambda other: self._held[other].used_at)
            if self._clock() - self._held[oldest].used_at < BUSY_SECONDS:
                raise _busy()
            self._drop(oldest)

    def _drop(self, name: str) -> None:
        if self._held.pop(name, None) is not None:
            gc.collect()

    def forget(self, name: str) -> None:
        """Let go of ``name``: its files are about to go."""
        with self._lock:
            self._drop(name)

    def clear(self) -> None:
        """Let go of everything: the engine is about to load a model for real work."""
        with self._lock:
            for name in list(self._held):
                self._drop(name)

    def drop_idle(self) -> None:
        """Let go of models nobody has tested for a while."""
        with self._lock:
            for name in [other for other, held in self._held.items() if self._clock() - held.used_at >= IDLE_SECONDS]:
                self._drop(name)
