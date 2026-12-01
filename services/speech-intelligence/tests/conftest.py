"""A service with a pretend Whisper: everything around the model is real, FFmpeg included."""

from __future__ import annotations

import subprocess
import sys
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import BootConfig  # noqa: E402
from app.engine import Engine  # noqa: E402
from app.main import Services, create_app  # noqa: E402
from app.models import ModelLibrary, ModelSpec  # noqa: E402

KEY = "k" * 40


@dataclass
class FakeWord:
    start: float
    end: float
    word: str
    probability: float = 0.9


@dataclass
class FakeSegment:
    start: float
    end: float
    text: str
    words: list[FakeWord] = field(default_factory=list)
    avg_logprob: float = -0.2


class FakeWhisper:
    """Answers one fixed line per piece, and remembers how it was called."""

    def __init__(self) -> None:
        self.calls: list[dict[str, Any]] = []
        self.ranking: list[tuple[str, float]] = [("ur", 0.5), ("hi", 0.4), ("en", 0.1)]
        self.hold = threading.Event()
        self.hold.set()
        self.entered = threading.Event()
        self.failure: Exception | None = None

    def detect_language(self, audio: Any) -> tuple[str, float, list[tuple[str, float]]]:
        return self.ranking[0][0], self.ranking[0][1], self.ranking

    def transcribe(self, samples: Any, **options: Any):
        self.calls.append({"frames": len(samples), **options})
        if self.failure is not None:
            raise self.failure
        seconds = len(samples) / 16_000

        def lines():
            self.entered.set()
            self.hold.wait(10)
            words = [FakeWord(0.1, 0.4, " namaste"), FakeWord(0.4, 0.5, " ")] if options.get("word_timestamps") else []
            yield FakeSegment(0.0, seconds / 2, " Namaste ji ", words)
            yield FakeSegment(seconds / 2, seconds / 2, "   ")
            yield FakeSegment(seconds / 2, seconds, "booking confirm kar dijiye")

        return lines(), None


def fake_download(spec: ModelSpec, target: Path, _token: str) -> None:
    target.mkdir(parents=True, exist_ok=True)
    (target / "model.bin").write_bytes(b"x" * 1024)


def make_audio(path: Path, seconds: float = 2.0, extra: list[str] | None = None) -> Path:
    command = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}", *(extra or []), str(path)]
    subprocess.run(command, check=True, timeout=60)
    return path


@pytest.fixture
def whisper() -> FakeWhisper:
    return FakeWhisper()


@pytest.fixture
def boot(tmp_path: Path) -> BootConfig:
    return BootConfig(data_dir=tmp_path / "data", model_dir=tmp_path / "models", bootstrap_key=KEY, hf_token="", auto_download=False)


@pytest.fixture
def library(boot: BootConfig) -> ModelLibrary:
    library = ModelLibrary(boot.model_dir, "", downloader=fake_download)
    library.fetch("small")
    return library


@pytest.fixture
def services(boot: BootConfig, library: ModelLibrary, whisper: FakeWhisper):
    built = Services(boot, library=library, engine=Engine(library, loader=lambda _path, _config: whisper), pressure=lambda _config: "")
    built.configs.update({"model": "small"})
    yield built
    whisper.hold.set()
    built.jobs.stop(5)


@pytest.fixture
def client(services: Services):
    from fastapi.testclient import TestClient

    with TestClient(create_app(services)) as made:
        made.headers.update({"x-internal-key": KEY})
        yield made


@pytest.fixture
def audio(tmp_path: Path) -> Path:
    return make_audio(tmp_path / "voice.wav")
