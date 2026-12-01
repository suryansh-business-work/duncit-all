from __future__ import annotations

import subprocess
import wave
from pathlib import Path

import numpy as np
import pytest

from app import media
from app.chunking import plan, quietest_offset
from app.errors import SpeechError
from conftest import make_audio

RATE = media.SAMPLE_RATE


def write_wav(path: Path, samples: np.ndarray) -> Path:
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes((samples * 32767).astype("<i2").tobytes())
    return path


def code_of(work) -> str:
    with pytest.raises(SpeechError) as caught:
        work()
    return caught.value.code


class TestProbe:
    @pytest.mark.parametrize(
        ("name", "extra"),
        [
            ("a.wav", []),
            ("a.mp3", []),
            ("a.m4a", ["-c:a", "aac"]),
            ("a.aac", ["-c:a", "aac"]),
            ("a.ogg", ["-c:a", "libopus"]),
            ("a.flac", []),
            ("a.webm", ["-c:a", "libopus"]),
            ("a.mp4", ["-c:a", "aac"]),
        ],
    )
    def test_reads_every_supported_recording(self, tmp_path, name, extra):
        info = media.probe(make_audio(tmp_path / name, 2.0, extra))
        assert info.channels == 1
        assert info.has_video is False
        # A raw AAC stream only estimates its length.
        assert name == "a.aac" or 1900 <= info.duration_ms <= 2200

    def test_finds_the_sound_of_a_video(self, tmp_path):
        path = tmp_path / "clip.mp4"
        command = ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "color=c=red:s=64x64:d=1", "-f", "lavfi", "-i", "sine=duration=1"]
        subprocess.run([*command, "-c:v", "mpeg4", "-c:a", "aac", str(path)], check=True, timeout=60)
        assert media.probe(path).has_video is True

    def test_refuses_a_damaged_file(self, tmp_path):
        path = tmp_path / "bad.mp3"
        path.write_bytes(b"\x00\x01garbage" * 200)
        assert code_of(lambda: media.probe(path)) == "UNSUPPORTED_MEDIA"

    def test_refuses_a_picture_and_a_silent_video(self, tmp_path):
        picture = tmp_path / "p.png"
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "color=s=8x8:d=0.1", "-frames:v", "1", str(picture)], check=True, timeout=60)
        assert code_of(lambda: media.probe(picture)) == "UNSUPPORTED_MEDIA"
        silent = tmp_path / "s.mp4"
        subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "lavfi", "-i", "color=s=64x64:d=1", "-c:v", "mpeg4", str(silent)], check=True, timeout=60)
        assert code_of(lambda: media.probe(silent)) == "UNSUPPORTED_MEDIA"

    def test_a_playlist_that_names_an_internal_address_is_never_fetched(self, tmp_path):
        """The SSRF an uploaded .m3u8 or concat script would otherwise be."""
        for content in ["#EXTM3U\n#EXTINF:1,\nhttp://127.0.0.1:9/secret.ts\n#EXT-X-ENDLIST\n", "ffconcat version 1.0\nfile '/etc/passwd'\n"]:
            path = tmp_path / "voice.mp3"
            path.write_text(content, "utf-8")
            assert code_of(lambda: media.probe(path)) == "UNSUPPORTED_MEDIA"

    def test_says_so_when_ffmpeg_is_missing_or_hangs(self, tmp_path, monkeypatch):
        def missing(*_args, **_kwargs):
            raise FileNotFoundError

        monkeypatch.setattr(media.subprocess, "run", missing)
        assert code_of(lambda: media.probe(tmp_path / "a")) == "FFMPEG_MISSING"

        def hangs(*_args, **_kwargs):
            raise subprocess.TimeoutExpired("ffprobe", 1)

        monkeypatch.setattr(media.subprocess, "run", hangs)
        assert code_of(lambda: media.probe(tmp_path / "a")) == "UNSUPPORTED_MEDIA"

    @pytest.mark.parametrize("output", ["not json", '{"format":{"format_name":"hls"},"streams":[]}'])
    def test_refuses_an_answer_it_does_not_understand(self, tmp_path, monkeypatch, output):
        monkeypatch.setattr(media.subprocess, "run", lambda *_a, **_k: subprocess.CompletedProcess([], 0, output, ""))
        assert code_of(lambda: media.probe(tmp_path / "a")) == "UNSUPPORTED_MEDIA"


class TestNormalize:
    def test_makes_16k_mono_and_keeps_the_length(self, tmp_path):
        source = make_audio(tmp_path / "s.ogg", 3.0, ["-ac", "2", "-ar", "48000", "-c:a", "libopus"])
        target = tmp_path / "out.wav"
        duration = media.normalize(source, target, denoise=True, max_minutes=5)
        assert 2900 <= duration <= 3100
        with wave.open(str(target), "rb") as handle:
            assert (handle.getframerate(), handle.getnchannels()) == (RATE, 1)

    def test_refuses_a_recording_over_the_limit(self, tmp_path):
        source = make_audio(tmp_path / "long.wav", 62.0)
        assert code_of(lambda: media.normalize(source, tmp_path / "o.wav", denoise=False, max_minutes=1)) == "DURATION_LIMIT"

    def test_refuses_sound_it_cannot_decode(self, tmp_path):
        bad = tmp_path / "bad.wav"
        bad.write_bytes(b"RIFF\x00\x00\x00\x00WAVE")
        assert code_of(lambda: media.normalize(bad, tmp_path / "o.wav", denoise=False, max_minutes=1)) == "UNSUPPORTED_MEDIA"

    def test_refuses_a_file_whose_sound_is_empty(self, tmp_path, monkeypatch):
        source = make_audio(tmp_path / "s.wav", 1.0)
        monkeypatch.setattr(media, "wav_duration_ms", lambda _path: 0)
        assert code_of(lambda: media.normalize(source, tmp_path / "o.wav", denoise=False, max_minutes=1)) == "UNSUPPORTED_MEDIA"

    def test_reads_one_slice_without_the_rest(self, tmp_path):
        ramp = np.linspace(-0.5, 0.5, RATE, dtype=np.float32)
        path = write_wav(tmp_path / "ramp.wav", ramp)
        part = media.read_samples(path, RATE // 2, 100)
        assert len(part) == 100
        assert np.allclose(part, ramp[RATE // 2 : RATE // 2 + 100], atol=1e-3)
        assert len(media.read_samples(path, RATE * 5, 10)) == 0


class TestChunks:
    def test_a_short_recording_is_one_piece(self, tmp_path):
        path = write_wav(tmp_path / "short.wav", np.zeros(RATE * 5, dtype=np.float32))
        assert [(c.index, c.start_frame, c.frames) for c in plan(path, 5)] == [(0, 0, RATE * 5)]

    def test_cuts_at_the_silence_and_loses_nothing(self, tmp_path):
        rng = np.random.default_rng(7)
        samples = rng.uniform(-0.4, 0.4, RATE * 150).astype(np.float32)
        # A one-second pause twelve seconds before the one-minute mark.
        samples[RATE * 48 : RATE * 49] = 0
        chunks = plan(write_wav(tmp_path / "long.wav", samples), 1)
        assert 47.9 < chunks[0].frames / RATE < 49.1
        assert chunks[1].start_ms == round(chunks[0].frames * 1000 / RATE)
        assert sum(c.frames for c in chunks) == len(samples)
        assert [c.start_frame for c in chunks] == [sum(c.frames for c in chunks[:i]) for i in range(len(chunks))]

    def test_a_short_tail_joins_the_last_piece(self, tmp_path):
        path = write_wav(tmp_path / "tail.wav", np.zeros(RATE * 80, dtype=np.float32))
        assert len(plan(path, 1)) == 1

    def test_quietest_offset_handles_tiny_input(self):
        assert quietest_offset(np.zeros(10, dtype=np.float32)) == 10
        assert quietest_offset(np.array([0.5] * 320 + [0.0] * 320, dtype=np.float32)) == 320
