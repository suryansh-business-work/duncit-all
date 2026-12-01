"""The Whisper models: which exist, which are on the volume, and fetching or removing one.

Nothing is downloaded unless asked for, except the default model on first start.
A download lands in a ``.part`` folder and is renamed when complete, so a model
folder is always a whole model.
"""

from __future__ import annotations

import shutil
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path

from .errors import SpeechError, model_not_found

MEGABYTE = 1024 * 1024


@dataclass(frozen=True)
class ModelSpec:
    name: str
    repo: str
    download_mb: int
    ram_mb: int
    gpu_mb: int
    can_translate: bool


CATALOGUE: tuple[ModelSpec, ...] = (
    ModelSpec("tiny", "Systran/faster-whisper-tiny", 78, 400, 500, True),
    ModelSpec("base", "Systran/faster-whisper-base", 148, 500, 600, True),
    ModelSpec("small", "Systran/faster-whisper-small", 486, 1100, 1300, True),
    ModelSpec("medium", "Systran/faster-whisper-medium", 1530, 2300, 2600, True),
    ModelSpec("large-v3", "Systran/faster-whisper-large-v3", 3090, 4200, 4500, True),
    ModelSpec("turbo", "mobiuslabsgmbh/faster-whisper-large-v3-turbo", 1620, 2400, 2700, False),
)
MODEL_NAMES: tuple[str, ...] = tuple(spec.name for spec in CATALOGUE)
_BY_NAME = {spec.name: spec for spec in CATALOGUE}

Downloader = Callable[[ModelSpec, Path, str], None]


def spec_of(name: str) -> ModelSpec:
    spec = _BY_NAME.get(name)
    if spec is None:
        raise model_not_found(name)
    return spec


def download_from_hub(spec: ModelSpec, target: Path, token: str) -> None:
    """Fetch one model from Hugging Face. Imported here so tests never need the library."""
    from huggingface_hub import snapshot_download

    snapshot_download(
        spec.repo,
        local_dir=str(target),
        token=token or None,
        allow_patterns=["config.json", "preprocessor_config.json", "model.bin", "tokenizer.json", "vocabulary.*"],
    )


def folder_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    return sum(entry.stat().st_size for entry in path.rglob("*") if entry.is_file())


class ModelLibrary:
    def __init__(self, root: Path, hf_token: str, downloader: Downloader = download_from_hub) -> None:
        self._root = root
        self._token = hf_token
        self._download = downloader
        self._lock = threading.Lock()
        self._downloading: set[str] = set()
        self._errors: dict[str, str] = {}

    def path_of(self, name: str) -> Path:
        return self._root / spec_of(name).name

    def is_installed(self, name: str) -> bool:
        return (self.path_of(name) / "model.bin").exists()

    def is_downloading(self, name: str) -> bool:
        return name in self._downloading

    def describe(self, active: str, loaded: str | None) -> list[dict[str, object]]:
        rows: list[dict[str, object]] = []
        for spec in CATALOGUE:
            downloading = self.is_downloading(spec.name)
            folder = self._root / f"{spec.name}.part" if downloading else self.path_of(spec.name)
            rows.append(
                {
                    "name": spec.name,
                    "installed": self.is_installed(spec.name),
                    "downloading": downloading,
                    "disk_mb": round(folder_bytes(folder) / MEGABYTE),
                    "download_mb": spec.download_mb,
                    "ram_mb": spec.ram_mb,
                    "gpu_mb": spec.gpu_mb,
                    "can_translate": spec.can_translate,
                    "active": spec.name == active,
                    "loaded": spec.name == loaded,
                    "error": self._errors.get(spec.name, ""),
                }
            )
        return rows

    def start_download(self, name: str) -> bool:
        """Begin fetching a model in the background. False when it is here already or on its way."""
        spec = spec_of(name)
        with self._lock:
            if self.is_installed(name) or self.is_downloading(name):
                return False
            self._root.mkdir(parents=True, exist_ok=True)
            # Room for the model and as much again: the volume is shared with the host.
            if shutil.disk_usage(self._root).free / MEGABYTE < spec.download_mb * 2:
                raise SpeechError("NO_SPACE", "There is not enough disk space for this model.", 507)
            self._downloading.add(name)
            self._errors.pop(name, None)
        threading.Thread(target=self.fetch, args=(name,), daemon=True, name=f"download-{name}").start()
        return True

    def fetch(self, name: str) -> None:
        """Fetch a model now, in this thread. A failure is kept for the model's row."""
        spec = spec_of(name)
        part = self._root / f"{name}.part"
        try:
            self._root.mkdir(parents=True, exist_ok=True)
            self._download(spec, part, self._token)
            if not (part / "model.bin").exists():
                raise FileNotFoundError("the download has no model.bin")
            shutil.rmtree(self.path_of(name), ignore_errors=True)
            part.replace(self.path_of(name))
        except Exception as error:  # any failure is reported on the model's row
            # The class, not the text: a hub error can carry the token in its URL.
            self._errors[name] = f"The download failed ({type(error).__name__})."
            shutil.rmtree(part, ignore_errors=True)
        finally:
            self._downloading.discard(name)

    def remove(self, name: str, active: str) -> None:
        path = self.path_of(name)
        if name == active:
            raise SpeechError("MODEL_IN_USE", "The active model cannot be removed. Switch to another one first.", 409)
        if self.is_downloading(name):
            raise SpeechError("MODEL_DOWNLOADING", "Wait until the download finishes.", 409)
        shutil.rmtree(path, ignore_errors=True)
        self._errors.pop(name, None)
