"""Who spoke when. Optional: it needs the diarization image and a Hugging Face token.

Without both, the transcript comes back with no speakers and says so. A speaker
is never guessed from pauses or wording.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from importlib.util import find_spec
from pathlib import Path
from typing import Any

from .engine import Segment

PIPELINE = "pyannote/speaker-diarization-3.1"


@dataclass(frozen=True)
class Turn:
    start_ms: int
    end_ms: int
    speaker: str


def library_installed() -> bool:
    return find_spec("pyannote") is not None


def load_pipeline(token: str) -> Any:
    from pyannote.audio import Pipeline

    return Pipeline.from_pretrained(PIPELINE, use_auth_token=token)


class Diarizer:
    def __init__(
        self,
        token: str,
        installed: Callable[[], bool] = library_installed,
        loader: Callable[[str], Any] = load_pipeline,
    ) -> None:
        self._token = token
        self._installed = installed
        self._loader = loader
        self._pipeline: Any = None

    @property
    def unavailable_reason(self) -> str:
        """Why speakers cannot be told apart; empty when they can."""
        if not self._installed():
            return "NOT_INSTALLED"
        return "" if self._token else "NO_TOKEN"

    def turns(self, path: Path) -> list[Turn]:
        if self._pipeline is None:
            self._pipeline = self._loader(self._token)
        annotation = self._pipeline(str(path))
        turns = [
            Turn(round(span.start * 1000), round(span.end * 1000), str(label))
            for span, _track, label in annotation.itertracks(yield_label=True)
        ]
        return sorted(turns, key=lambda turn: turn.start_ms)


def speaker_at(turns: list[Turn], start_ms: int, end_ms: int) -> str | None:
    """Who spoke most of a stretch; None when nobody was heard in it."""
    heard: dict[str, int] = {}
    for turn in turns:
        overlap = min(end_ms, turn.end_ms) - max(start_ms, turn.start_ms)
        if overlap > 0:
            heard[turn.speaker] = heard.get(turn.speaker, 0) + overlap
    return max(heard, key=lambda speaker: heard[speaker]) if heard else None


def name_speakers(segments: list[Segment], turns: list[Turn]) -> None:
    """Put a label on each segment, numbered in the order people first speak."""
    labels: dict[str, str] = {}
    for segment in segments:
        raw = speaker_at(turns, segment.start_ms, segment.end_ms)
        if raw is None:
            continue
        labels.setdefault(raw, f"SPEAKER_{len(labels) + 1}")
        segment.speaker = labels[raw]
