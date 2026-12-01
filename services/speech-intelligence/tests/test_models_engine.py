from __future__ import annotations

import sys
import types
from pathlib import Path

import numpy as np
import pytest

from app import models, resources
from app.config import RuntimeConfig
from app.diarize import Diarizer, Turn, load_pipeline, name_speakers, speaker_at
from app.engine import Engine, Segment, detect_language, detection_windows, load_whisper, prompt_for, to_segment, transcribe_samples
from app.errors import SpeechError
from app.models import ModelLibrary, download_from_hub, spec_of
from app.options import JobOptions
from conftest import FakeSegment, FakeWhisper, FakeWord, fake_download
from helpers import wait_until


def code_of(work) -> str:
    with pytest.raises(SpeechError) as caught:
        work()
    return caught.value.code


class TestLibrary:
    def test_nothing_is_there_until_it_is_asked_for(self, tmp_path):
        rows = ModelLibrary(tmp_path / "models", "", downloader=fake_download).describe("small", None)
        assert [row["name"] for row in rows] == ["tiny", "base", "small", "medium", "large-v3", "turbo"]
        assert not any(row["installed"] for row in rows)

    def test_downloads_in_the_background_once(self, tmp_path):
        library = ModelLibrary(tmp_path / "models", "", downloader=fake_download)
        assert library.start_download("tiny") is True
        wait_until(lambda: library.is_installed("tiny"))
        assert library.start_download("tiny") is False
        assert not (tmp_path / "models" / "tiny.part").exists()

    def test_a_failed_download_leaves_no_half_model_and_hides_the_token(self, tmp_path):
        def fails(_spec, target: Path, token: str) -> None:
            target.mkdir(parents=True)
            (target / "model.bin.part").write_bytes(b"x")
            raise RuntimeError(f"https://hub?token={token}")

        library = ModelLibrary(tmp_path, "hf_secret", downloader=fails)
        library.fetch("base")
        row = next(row for row in library.describe("small", None) if row["name"] == "base")
        assert row["installed"] is False
        assert "RuntimeError" in str(row["error"]) and "hf_secret" not in str(row["error"])
        assert list(tmp_path.iterdir()) == []

    def test_a_download_without_the_model_file_is_a_failure(self, tmp_path):
        library = ModelLibrary(tmp_path, "", downloader=lambda _s, target, _t: target.mkdir(parents=True))
        library.fetch("base")
        assert library.is_installed("base") is False

    def test_refuses_when_the_disk_is_short(self, tmp_path, monkeypatch):
        monkeypatch.setattr(models.shutil, "disk_usage", lambda _p: types.SimpleNamespace(free=10))
        assert code_of(lambda: ModelLibrary(tmp_path, "", downloader=fake_download).start_download("large-v3")) == "NO_SPACE"

    def test_removes_only_what_is_not_in_use(self, tmp_path):
        library = ModelLibrary(tmp_path, "", downloader=fake_download)
        library.fetch("tiny")
        assert code_of(lambda: library.remove("tiny", "tiny")) == "MODEL_IN_USE"
        library._downloading.add("tiny")
        assert code_of(lambda: library.remove("tiny", "small")) == "MODEL_DOWNLOADING"
        library._downloading.clear()
        library.remove("tiny", "small")
        assert library.is_installed("tiny") is False

    def test_an_unknown_model_is_refused(self):
        assert code_of(lambda: spec_of("../../etc")) == "UNKNOWN_MODEL"

    def test_the_hub_is_asked_for_the_model_files_only(self, tmp_path, monkeypatch):
        seen: dict = {}
        monkeypatch.setitem(sys.modules, "huggingface_hub", types.SimpleNamespace(snapshot_download=lambda repo, **kwargs: seen.update(repo=repo, **kwargs)))
        download_from_hub(spec_of("tiny"), tmp_path, "")
        assert seen["repo"] == "Systran/faster-whisper-tiny"
        assert seen["token"] is None and "model.bin" in seen["allow_patterns"]


def test_the_image_keeps_the_hub_cache_on_a_volume_its_own_user_can_write():
    """Without this the non-root container cannot download any model."""
    dockerfile = (Path(__file__).resolve().parent.parent / "Dockerfile").read_text("utf-8")
    assert "HF_HOME=/data/hf" in dockerfile and "chown -R speech /data /models" in dockerfile


class TestEngine:
    def engine(self, tmp_path, loads: list, now: list[float] | None = None):
        library = ModelLibrary(tmp_path, "", downloader=fake_download)
        library.fetch("small")
        library.fetch("tiny")

        def loader(path: str, config: RuntimeConfig):
            loads.append((Path(path).name, config.cpu_threads))
            return FakeWhisper()

        return Engine(library, loader=loader, clock=lambda: (now or [0.0])[0])

    def test_loads_on_first_use_and_keeps_it(self, tmp_path):
        loads: list = []
        engine = self.engine(tmp_path, loads)
        assert engine.loaded is None
        first = engine.acquire("small", RuntimeConfig())
        assert engine.acquire("small", RuntimeConfig()) is first
        assert loads == [("small", 2)] and engine.loaded == "small"

    def test_loads_again_when_the_model_or_the_machine_settings_change(self, tmp_path):
        loads: list = []
        engine = self.engine(tmp_path, loads)
        engine.acquire("small", RuntimeConfig())
        engine.acquire("tiny", RuntimeConfig())
        engine.acquire("tiny", RuntimeConfig(cpu_threads=4))
        assert loads == [("small", 2), ("tiny", 2), ("tiny", 4)]

    def test_a_model_that_is_not_downloaded_is_refused(self, tmp_path):
        assert code_of(lambda: self.engine(tmp_path, []).acquire("medium", RuntimeConfig())) == "MODEL_NOT_INSTALLED"

    def test_is_unloaded_only_when_idle_long_enough(self, tmp_path):
        now = [0.0]
        engine = self.engine(tmp_path, [], now)
        engine.acquire("small", RuntimeConfig())
        now[0] = 4000
        assert engine.unload_if_idle(30) is False
        engine.release()
        assert engine.unload_if_idle(0) is False
        now[0] += 30 * 60
        assert engine.unload_if_idle(30) is True
        assert engine.loaded is None and engine.unload_if_idle(30) is False

    def test_forgets_a_model_whose_files_are_going(self, tmp_path):
        engine = self.engine(tmp_path, [])
        engine.acquire("small", RuntimeConfig())
        engine.forget("tiny")
        assert engine.loaded == "small"
        engine.forget("small")
        assert engine.loaded is None

    def test_the_library_gets_a_worker_for_every_lane(self, monkeypatch):
        seen: dict = {}
        quiet: list = []
        monkeypatch.setitem(sys.modules, "onnxruntime", types.SimpleNamespace(disable_telemetry_events=lambda: quiet.append(True)))
        monkeypatch.setitem(sys.modules, "faster_whisper", types.SimpleNamespace(WhisperModel=lambda path, **kwargs: seen.update(path=path, **kwargs)))
        load_whisper("/models/small", RuntimeConfig(max_concurrent_jobs=2))
        assert quiet == [True]
        assert seen["num_workers"] == 3 and seen["compute_type"] == "int8"


class TestLanguage:
    def test_a_hindi_call_is_not_read_as_urdu(self):
        whisper = FakeWhisper()
        windows = [np.zeros(10)] * 2
        assert detect_language(whisper, windows, ()).language == "ur"
        assert detect_language(whisper, windows, ("hi", "en")).language == "hi"

    def test_evidence_is_added_up_across_the_recording(self):
        whisper = FakeWhisper()
        rankings = iter([[("en", 0.9), ("hi", 0.1)], [("hi", 0.8), ("en", 0.2)], [("hi", 0.9), ("en", 0.1)]])
        whisper.detect_language = lambda audio: ("", 0, next(rankings))  # type: ignore[method-assign]
        found = detect_language(whisper, [np.zeros(1)] * 3, ("hi", "en"))
        assert (found.language, round(found.probability, 2)) == ("hi", 0.6)

    @pytest.mark.parametrize(("candidates", "expected"), [(("hi", "en"), "hi"), (("ta",), "ta")])
    def test_falls_back_to_a_language_it_was_given(self, candidates, expected):
        whisper = FakeWhisper()
        whisper.ranking = [("ja", 0.9)]
        assert detect_language(whisper, [np.zeros(1)], candidates).language == expected

    def test_without_any_evidence_it_is_english(self):
        assert detect_language(FakeWhisper(), [], ()).language == "en"

    def test_listens_to_the_beginning_middle_and_end(self):
        assert detection_windows(100, 16_000) == [(0, 100)]
        windows = detection_windows(16_000 * 300, 16_000)
        assert windows == [(0, 480_000), (2_160_000, 480_000), (4_320_000, 480_000)]


class TestSegments:
    def test_times_are_on_the_recordings_own_clock(self):
        raw = FakeSegment(1.0, 2.5, "  Haan ji ", [FakeWord(1.0, 1.4, " Haan", 0.91), FakeWord(1.4, 1.4, " ")])
        segment = to_segment(raw, 60_000)
        assert (segment.start_ms, segment.end_ms, segment.text) == (61_000, 62_500, "Haan ji")
        assert [(w.start_ms, w.text, w.confidence) for w in segment.words] == [(61_000, "Haan", 0.91)]
        assert 0.8 < segment.confidence < 0.83

    def test_a_segment_without_words_is_fine(self):
        raw = FakeSegment(0.0, 1.0, "x")
        raw.words = None  # type: ignore[assignment]
        assert to_segment(raw, 0).words == []

    def test_hinglish_is_asked_for_in_latin_script_and_other_languages_are_not(self):
        assert "Haan ji" in (prompt_for(JobOptions(language="hinglish", prompt="Duncit pods")) or "")
        assert prompt_for(JobOptions(prompt=" Duncit ")) == "Duncit"
        assert prompt_for(JobOptions()) is None

    def test_blank_lines_are_dropped_and_options_reach_the_model(self):
        whisper = FakeWhisper()
        options = JobOptions(language="hi", task="transcribe", word_timestamps=False, vad=False)
        found = list(transcribe_samples(whisper, np.zeros(16_000), language="hi", options=options, config=RuntimeConfig(beam_size=3), offset_ms=0))
        assert [segment.text for segment in found] == ["Namaste ji", "booking confirm kar dijiye"]
        call = whisper.calls[0]
        assert call["beam_size"] == 3 and call["vad_parameters"] is None and call["word_timestamps"] is False
        assert call["condition_on_previous_text"] is False


class TestDiarization:
    def test_is_unavailable_without_the_image_or_the_token(self):
        assert Diarizer("token", installed=lambda: False).unavailable_reason == "NOT_INSTALLED"
        assert Diarizer("", installed=lambda: True).unavailable_reason == "NO_TOKEN"
        assert Diarizer("token", installed=lambda: True).unavailable_reason == ""
        assert Diarizer("token").unavailable_reason in ("NOT_INSTALLED", "")

    def test_turns_are_read_once_loaded_and_in_order(self, tmp_path):
        span = lambda start, end: types.SimpleNamespace(start=start, end=end)  # noqa: E731
        tracks = [(span(2, 3), 0, "B"), (span(0, 1.5), 0, "A")]
        pipeline = lambda _path: types.SimpleNamespace(itertracks=lambda yield_label: tracks)  # noqa: E731
        loads: list = []
        diarizer = Diarizer("t", installed=lambda: True, loader=lambda token: loads.append(token) or pipeline)
        assert diarizer.turns(tmp_path) == [Turn(0, 1500, "A"), Turn(2000, 3000, "B")]
        diarizer.turns(tmp_path)
        assert loads == ["t"]

    def test_the_pipeline_is_loaded_with_the_token(self, monkeypatch):
        seen: list = []
        fake = types.SimpleNamespace(from_pretrained=lambda name, use_auth_token: seen.append((name, use_auth_token)))
        monkeypatch.setitem(sys.modules, "pyannote", types.ModuleType("pyannote"))
        monkeypatch.setitem(sys.modules, "pyannote.audio", types.SimpleNamespace(Pipeline=fake))
        load_pipeline("tok")
        assert seen == [("pyannote/speaker-diarization-3.1", "tok")]

    def test_a_line_belongs_to_whoever_spoke_most_of_it(self):
        turns = [Turn(0, 1000, "B"), Turn(1000, 4000, "A")]
        assert speaker_at(turns, 500, 2000) == "A"
        assert speaker_at(turns, 5000, 6000) is None
        segments = [Segment(0, 900, "x", 1), Segment(1000, 3000, "y", 1), Segment(9000, 9500, "z", 1)]
        name_speakers(segments, turns)
        assert [segment.speaker for segment in segments] == ["SPEAKER_1", "SPEAKER_2", None]


class TestResources:
    def test_measures_this_machine(self, tmp_path):
        state = resources.snapshot(tmp_path)
        assert state.cpu_count >= 1 and state.memory_available_mb > 0 and state.disk_free_mb > 0

    def test_batch_work_waits_for_memory_first_then_processor(self):
        base = dict(cpu_count=8, memory_available_mb=1, process_memory_mb=1, disk_free_mb=1, disk_percent=1.0)
        config = RuntimeConfig(cpu_pause_percent=80, memory_pause_percent=90)
        assert resources.pressure_of(resources.Snapshot(cpu_percent=10, memory_percent=95, **base), config) == "MEMORY"
        assert resources.pressure_of(resources.Snapshot(cpu_percent=80, memory_percent=50, **base), config) == "CPU"
        assert resources.pressure_of(resources.Snapshot(cpu_percent=79, memory_percent=89, **base), config) == ""

    def test_reads_gpus_and_ignores_what_it_cannot(self, monkeypatch):
        parsed = resources.parse_gpus("RTX 4090, 12, 2048, 24564\nbroken\nX, a, b, c\n")
        assert [(gpu.name, gpu.memory_total_mb) for gpu in parsed] == [("RTX 4090", 24564)]
        monkeypatch.setattr(resources.shutil, "which", lambda _n: None)
        assert resources.read_gpus() == []
        monkeypatch.setattr(resources.shutil, "which", lambda _n: "/usr/bin/nvidia-smi")
        monkeypatch.setattr(resources.subprocess, "run", lambda *_a, **_k: types.SimpleNamespace(returncode=0, stdout="T4, 1, 2, 3\n"))
        assert resources.read_gpus()[0].name == "T4"
        monkeypatch.setattr(resources.subprocess, "run", lambda *_a, **_k: types.SimpleNamespace(returncode=1, stdout=""))
        assert resources.read_gpus() == []

        def broken(*_a, **_k):
            raise OSError

        monkeypatch.setattr(resources.subprocess, "run", broken)
        assert resources.read_gpus() == []
