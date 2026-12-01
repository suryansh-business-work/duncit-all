"""Settings: what the container starts with, and what the Tech portal may change while it runs.

The environment only carries what has to exist before the Duncit server can talk
to the container (its first key and where its volumes are). Everything an
administrator tunes arrives through ``PUT /v1/config`` and is kept on the data
volume, so a restart comes back with the same settings.
"""

from __future__ import annotations

import json
import os
import threading
from dataclasses import asdict, dataclass, fields, replace
from pathlib import Path
from typing import Any

from .errors import SpeechError

DEVICES = ("cpu", "cuda", "auto")
COMPUTE_TYPES = ("int8", "int8_float16", "int8_float32", "float16", "float32", "default")

# (smallest, largest) an administrator may set. Numbers outside are refused, never clamped silently.
BOUNDS: dict[str, tuple[int, int]] = {
    "cpu_threads": (1, 64),
    "max_concurrent_jobs": (1, 8),
    "max_queue_size": (1, 1000),
    "max_file_size_mb": (1, 1024),
    "max_duration_minutes": (1, 600),
    "temp_retention_hours": (1, 168),
    "idle_unload_minutes": (0, 1440),
    "chunk_minutes": (1, 30),
    "cpu_pause_percent": (20, 100),
    "memory_pause_percent": (20, 100),
    "beam_size": (1, 10),
}


def _default_threads() -> int:
    """Half the machine's cores, at least one and at most four: the host runs production too."""
    return max(1, min(4, (os.cpu_count() or 2) // 2))


@dataclass(frozen=True)
class RuntimeConfig:
    """What an administrator may change without rebuilding the container."""

    # Measured on the production host: small misreads half of spoken Hindi, turbo under a third.
    model: str = "turbo"
    device: str = "cpu"
    compute_type: str = "int8"
    cpu_threads: int = 2
    max_concurrent_jobs: int = 1
    max_queue_size: int = 50
    max_file_size_mb: int = 100
    max_duration_minutes: int = 120
    vad_enabled: bool = True
    word_timestamps: bool = True
    diarization_enabled: bool = False
    denoise: bool = False
    beam_size: int = 5
    chunk_minutes: int = 5
    temp_retention_hours: int = 24
    idle_unload_minutes: int = 30
    cpu_pause_percent: int = 85
    memory_pause_percent: int = 90

    @property
    def engine_signature(self) -> tuple[str, str, int, int]:
        """What a loaded model depends on: when this changes it has to be loaded again."""
        return (self.device, self.compute_type, self.cpu_threads, self.max_concurrent_jobs)


_NAMES = tuple(f.name for f in fields(RuntimeConfig))
_DEFAULTS = RuntimeConfig()


def _refuse(message: str) -> SpeechError:
    return SpeechError("INVALID_CONFIG", message, 422)


def _check_number(name: str, value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or int(value) != value:
        raise _refuse(f"{name} must be a whole number.")
    low, high = BOUNDS[name]
    if not low <= value <= high:
        raise _refuse(f"{name} must be between {low} and {high}.")
    return int(value)


def _check(name: str, value: Any, model_names: tuple[str, ...]) -> Any:
    default = getattr(_DEFAULTS, name)
    if isinstance(default, bool):
        if not isinstance(value, bool):
            raise _refuse(f"{name} must be true or false.")
        return value
    if isinstance(default, int):
        return _check_number(name, value)
    allowed = {"model": model_names, "device": DEVICES, "compute_type": COMPUTE_TYPES}[name]
    if value not in allowed:
        raise _refuse(f"{name} must be one of {', '.join(allowed)}.")
    return value


def patched(config: RuntimeConfig, patch: dict[str, Any], model_names: tuple[str, ...]) -> RuntimeConfig:
    """``config`` with ``patch`` applied, every value checked; unknown names are refused."""
    unknown = sorted(set(patch) - set(_NAMES))
    if unknown:
        raise _refuse(f"Unknown settings: {', '.join(unknown)}.")
    return replace(config, **{name: _check(name, value, model_names) for name, value in patch.items()})


@dataclass(frozen=True)
class BootConfig:
    """What the container is started with."""

    data_dir: Path
    model_dir: Path
    bootstrap_key: str
    hf_token: str
    auto_download: bool

    @staticmethod
    def from_env(env: dict[str, str] | None = None) -> "BootConfig":
        source = dict(os.environ) if env is None else env
        return BootConfig(
            data_dir=Path(source.get("WHISPER_DATA_DIR", "/data")),
            model_dir=Path(source.get("WHISPER_MODEL_CACHE_DIR", "/models")),
            bootstrap_key=source.get("WHISPER_INTERNAL_API_KEY", "").strip(),
            hf_token=source.get("HF_TOKEN", "").strip(),
            auto_download=source.get("WHISPER_AUTO_DOWNLOAD", "true").strip().lower() != "false",
        )


class ConfigStore:
    """The live settings, kept on the data volume."""

    def __init__(self, path: Path, model_names: tuple[str, ...]) -> None:
        self._path = path
        self._model_names = model_names
        self._lock = threading.Lock()
        self._config = self._load()

    def _load(self) -> RuntimeConfig:
        config = RuntimeConfig(cpu_threads=_default_threads())
        try:
            stored = json.loads(self._path.read_text("utf-8"))
        except (OSError, ValueError):
            return config
        if not isinstance(stored, dict):
            return config
        # One value that no longer fits (a model since removed) must not lose the others.
        for name in [key for key in stored if key in _NAMES]:
            try:
                config = patched(config, {name: stored[name]}, self._model_names)
            except SpeechError:
                continue
        return config

    @property
    def current(self) -> RuntimeConfig:
        return self._config

    def update(self, patch: dict[str, Any]) -> RuntimeConfig:
        with self._lock:
            updated = patched(self._config, patch, self._model_names)
            self._path.parent.mkdir(parents=True, exist_ok=True)
            temporary = self._path.with_suffix(".tmp")
            temporary.write_text(json.dumps(asdict(updated)), "utf-8")
            temporary.replace(self._path)
            self._config = updated
            return updated
