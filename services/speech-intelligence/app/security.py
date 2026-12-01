"""The shared key between the Duncit server and this service.

Only a SHA-256 of a key is ever written down. A rotation keeps the old key
working for a few minutes so requests already on their way still land.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import threading
import time
from collections.abc import Callable
from pathlib import Path

from .errors import SpeechError, not_configured, unauthorized

MIN_KEY_LENGTH = 32
GRACE_SECONDS = 300


def digest(key: str) -> str:
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


class KeyRing:
    def __init__(self, path: Path, bootstrap_key: str, clock: Callable[[], float] = time.time) -> None:
        self._path = path
        self._clock = clock
        self._lock = threading.Lock()
        self._current = ""
        self._previous = ""
        self._previous_until = 0.0
        self._load(bootstrap_key)

    def _load(self, bootstrap_key: str) -> None:
        try:
            stored = json.loads(self._path.read_text("utf-8"))
        except (OSError, ValueError):
            stored = {}
        if isinstance(stored, dict) and isinstance(stored.get("current"), str) and stored["current"]:
            self._current = stored["current"]
            self._previous = str(stored.get("previous", ""))
            self._previous_until = float(stored.get("previous_until", 0))
        elif bootstrap_key:
            self._current = digest(bootstrap_key)

    @property
    def configured(self) -> bool:
        return bool(self._current)

    def verify(self, key: str) -> None:
        """Raise unless ``key`` is the current one, or the previous one inside its grace period."""
        if not self._current:
            raise not_configured()
        given = digest(key or "")
        # Both compared every time, so the answer takes as long either way.
        is_current = hmac.compare_digest(given, self._current)
        is_previous = hmac.compare_digest(given, self._previous or "-" * len(given))
        if is_current or (is_previous and self._clock() < self._previous_until):
            return
        raise unauthorized()

    def rotate(self, new_key: str) -> None:
        if len(new_key) < MIN_KEY_LENGTH:
            raise SpeechError("WEAK_KEY", f"A key needs at least {MIN_KEY_LENGTH} characters.", 422)
        with self._lock:
            replacement = digest(new_key)
            if replacement == self._current:
                return
            self._previous = self._current
            self._previous_until = self._clock() + GRACE_SECONDS
            self._current = replacement
            self._path.parent.mkdir(parents=True, exist_ok=True)
            temporary = self._path.with_suffix(".tmp")
            temporary.write_text(
                json.dumps({"current": self._current, "previous": self._previous, "previous_until": self._previous_until}),
                "utf-8",
            )
            temporary.chmod(0o600)
            temporary.replace(self._path)
