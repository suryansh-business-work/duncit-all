"""Reading a recording safely: what it is, how long it runs, and its sound as 16 kHz mono.

The file comes from a person, so FFmpeg is fenced in: it may open local files
only (a playlist that names an internal address would otherwise be fetched), and
only the containers below.
"""

from __future__ import annotations

import json
import subprocess
import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .errors import SpeechError, too_long, unsupported_media

SAMPLE_RATE = 16_000
PROBE_TIMEOUT = 30
# The demuxers FFmpeg may use. A file is refused when its own format is not one of them.
FORMATS = ("mp3", "wav", "mov", "mp4", "m4a", "3gp", "3g2", "mj2", "aac", "ogg", "matroska", "webm", "flac", "amr", "aiff", "caf", "w64", "asf")
ALLOWED_FORMATS = frozenset(FORMATS)
FENCE = ["-protocol_whitelist", "file", "-format_whitelist", ",".join(FORMATS)]


@dataclass(frozen=True)
class MediaInfo:
    duration_ms: int
    format_name: str
    codec: str
    channels: int
    sample_rate: int
    has_video: bool


def _run(command: list[str], timeout: float) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=False)
    except subprocess.TimeoutExpired as error:
        raise unsupported_media("The file could not be read in time.") from error
    except FileNotFoundError as error:
        raise SpeechError("FFMPEG_MISSING", "FFmpeg is not installed in this container.", 503) from error


def _number(value: object) -> float:
    try:
        return float(str(value))
    except ValueError:
        return 0.0


def probe(path: Path) -> MediaInfo:
    """What the file holds. Raises for anything that is not a supported recording with sound."""
    entries = "format=duration,format_name:stream=codec_type,codec_name,channels,sample_rate"
    done = _run(["ffprobe", "-v", "error", *FENCE, "-show_entries", entries, "-of", "json", str(path)], PROBE_TIMEOUT)
    if done.returncode != 0:
        raise unsupported_media("The file is damaged or is not a supported audio or video file.")
    try:
        data = json.loads(done.stdout or "{}")
    except ValueError as error:
        raise unsupported_media("The file could not be read.") from error
    details = data.get("format") or {}
    format_name = str(details.get("format_name", ""))
    if not ALLOWED_FORMATS.intersection(format_name.split(",")):
        raise unsupported_media(f"{format_name or 'This kind of file'} is not a supported recording.")
    streams = data.get("streams") or []
    audio = next((stream for stream in streams if stream.get("codec_type") == "audio"), None)
    if audio is None:
        raise unsupported_media("The file has no sound in it.")
    return MediaInfo(
        duration_ms=round(_number(details.get("duration")) * 1000),
        format_name=format_name,
        codec=str(audio.get("codec_name", "")),
        channels=int(_number(audio.get("channels")) or 1),
        sample_rate=int(_number(audio.get("sample_rate"))),
        has_video=any(stream.get("codec_type") == "video" for stream in streams),
    )


def normalize(source: Path, target: Path, *, denoise: bool, max_minutes: int) -> int:
    """The file's sound as 16 kHz mono PCM, levelled. Returns how long it runs, in milliseconds.

    Filters keep every sample in place, so a timestamp in the result is a
    timestamp in the original.
    """
    filters = ["highpass=f=70", *(["afftdn=nf=-25"] if denoise else []), "dynaudnorm=f=250:g=15"]
    limit_seconds = max_minutes * 60 + 1
    command = ["ffmpeg", "-nostdin", "-v", "error", "-y", *FENCE, "-i", str(source), "-map", "0:a:0", "-vn"]
    command += ["-t", str(limit_seconds), "-ac", "1", "-ar", str(SAMPLE_RATE), "-af", ",".join(filters)]
    command += ["-c:a", "pcm_s16le", "-threads", "1", str(target)]
    done = _run(command, timeout=120 + limit_seconds / 10)
    if done.returncode != 0 or not target.exists():
        raise unsupported_media("The sound in this file could not be decoded.")
    duration_ms = wav_duration_ms(target)
    if duration_ms <= 0:
        raise unsupported_media("The file has no sound in it.")
    if duration_ms > max_minutes * 60_000:
        raise too_long(max_minutes)
    return duration_ms


def wav_duration_ms(path: Path) -> int:
    with wave.open(str(path), "rb") as handle:
        return round(handle.getnframes() * 1000 / handle.getframerate())


def read_samples(path: Path, start_frame: int, frames: int) -> np.ndarray:
    """A slice of the normalised file as float32 in [-1, 1], without loading the rest."""
    with wave.open(str(path), "rb") as handle:
        handle.setpos(min(start_frame, handle.getnframes()))
        raw = handle.readframes(frames)
    return np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
