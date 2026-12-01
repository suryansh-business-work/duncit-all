"""Failures with a stable code, so the Duncit server can decide what to do with each."""

from __future__ import annotations


class SpeechError(Exception):
    """One refused or failed request: an HTTP status, a machine code and a sentence."""

    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


class JobCancelled(Exception):
    """Raised inside a job when the person who asked for it cancelled it."""


def unauthorized() -> SpeechError:
    return SpeechError("UNAUTHORIZED", "The internal key is missing or wrong.", 401)


def not_configured() -> SpeechError:
    return SpeechError("NOT_CONFIGURED", "No internal key is configured, so nothing can be authorised.", 503)


def unsupported_media(detail: str) -> SpeechError:
    return SpeechError("UNSUPPORTED_MEDIA", detail, 415)


def too_large(limit_mb: int) -> SpeechError:
    return SpeechError("FILE_TOO_LARGE", f"The file is larger than {limit_mb} MB.", 413)


def too_long(limit_minutes: int) -> SpeechError:
    return SpeechError("DURATION_LIMIT", f"The recording is longer than {limit_minutes} minutes.", 422)


def queue_full() -> SpeechError:
    return SpeechError("QUEUE_FULL", "The transcription queue is full. Try again later.", 429)


def model_not_found(name: str) -> SpeechError:
    return SpeechError("UNKNOWN_MODEL", f"{name} is not a model this service offers.", 404)


def job_not_found() -> SpeechError:
    return SpeechError("JOB_NOT_FOUND", "That job is not known here. It may have been lost in a restart.", 404)
