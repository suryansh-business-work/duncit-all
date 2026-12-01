"""Small helpers the suites share."""

from __future__ import annotations

import base64
import json
import time
from collections.abc import Callable
from typing import Any


def encoded(options: dict[str, Any]) -> str:
    """Options as the request header carries them."""
    return base64.b64encode(json.dumps(options).encode()).decode()


def wait_until(condition: Callable[[], bool], seconds: float = 15.0) -> None:
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        if condition():
            return
        time.sleep(0.02)
    raise AssertionError("the condition never became true")
