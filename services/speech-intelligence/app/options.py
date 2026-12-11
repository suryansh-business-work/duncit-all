"""What one transcription was asked for."""

from __future__ import annotations

import base64
import binascii
import json
import re
from dataclasses import dataclass

from .errors import SpeechError
from .models import MODEL_NAMES

HINGLISH = "hinglish"
AUTO = "auto"
# Worked out phrase by phrase: one call where people switch between Hindi and English.
MIXED = "mixed"
LANES = ("batch", "interactive")
TASKS = ("transcribe", "translate")
LANGUAGE = re.compile(r"^[a-z]{2,3}$")
MAX_PROMPT = 500


def _refuse(message: str) -> SpeechError:
    return SpeechError("INVALID_OPTIONS", message, 422)


@dataclass(frozen=True)
class JobOptions:
    client_job_id: str = ""
    model: str = ""
    language: str = AUTO
    task: str = "transcribe"
    word_timestamps: bool = True
    vad: bool = True
    diarize: bool = False
    denoise: bool = False
    lane: str = "batch"
    prompt: str = ""
    candidate_languages: tuple[str, ...] = ()

    @property
    def whisper_language(self) -> str | None:
        """The code Whisper takes; None when the language has to be worked out."""
        if self.language == HINGLISH:
            return "hi"
        return None if self.language in (AUTO, MIXED) else self.language


_TEXT = ("client_job_id", "model", "language", "task", "lane", "prompt")
_FLAGS = ("word_timestamps", "vad", "diarize", "denoise")


def _is_language(value: object) -> bool:
    return isinstance(value, str) and bool(LANGUAGE.match(value))


def _checked(values: dict[str, object]) -> JobOptions:
    for name in _TEXT:
        if name in values and not isinstance(values[name], str):
            raise _refuse(f"{name} must be text.")
    for name in _FLAGS:
        if name in values and not isinstance(values[name], bool):
            raise _refuse(f"{name} must be true or false.")
    languages = values.pop("candidate_languages", ())
    if not isinstance(languages, (list, tuple)) or not all(_is_language(item) for item in languages):
        raise _refuse("candidate_languages must be a list of language codes.")
    options = JobOptions(**values, candidate_languages=tuple(languages))  # type: ignore[arg-type]
    if options.model and options.model not in MODEL_NAMES:
        raise _refuse(f"model must be one of {', '.join(MODEL_NAMES)}.")
    if options.language not in (AUTO, HINGLISH, MIXED) and not _is_language(options.language):
        raise _refuse("language must be auto, mixed, hinglish or a language code such as hi or en.")
    if options.task not in TASKS:
        raise _refuse(f"task must be one of {', '.join(TASKS)}.")
    if options.lane not in LANES:
        raise _refuse(f"lane must be one of {', '.join(LANES)}.")
    if len(options.prompt) > MAX_PROMPT:
        raise _refuse(f"prompt is at most {MAX_PROMPT} characters.")
    return options


def parse_options(header: str) -> JobOptions:
    """The options of a request: base64 of a JSON object, so any text survives an HTTP header."""
    if not header:
        return JobOptions()
    try:
        values = json.loads(base64.b64decode(header, validate=True))
    except (binascii.Error, ValueError) as error:
        raise _refuse("The options could not be read.") from error
    if not isinstance(values, dict):
        raise _refuse("The options must be an object.")
    unknown = sorted(set(values) - set(JobOptions.__dataclass_fields__))
    if unknown:
        raise _refuse(f"Unknown options: {', '.join(unknown)}.")
    return _checked(values)
