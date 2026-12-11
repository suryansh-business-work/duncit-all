from __future__ import annotations

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import mixed
from app.config import RuntimeConfig
from app.engine import Detected, fallback_language, prompt_for
from app.mixed import Run, dominant, find_speech, language_runs, phrases_of, runs_of, transcribe_runs
from app.options import JobOptions
from conftest import FakeWhisper, make_audio
from helpers import encoded, wait_until

RATE = 16_000
HINDI = [("hi", 0.9), ("en", 0.1)]
ENGLISH = [("en", 0.85), ("hi", 0.15)]


def seconds(value: float) -> int:
    return round(value * RATE)


def by_level(audio) -> tuple[str, float, list[tuple[str, float]]]:
    """A pretend detector: quiet audio is "Hindi", louder audio is "English"."""
    ranking = HINDI if float(audio[0]) < 0.15 else ENGLISH
    return ranking[0][0], ranking[0][1], ranking


class TestPhrases:
    def test_speech_across_a_short_pause_is_one_phrase(self):
        speech = [(0, seconds(2)), (seconds(2.4), seconds(4)), (seconds(5), seconds(6))]
        assert phrases_of(speech, RATE) == [(0, seconds(4)), (seconds(5), seconds(6))]

    def test_a_phrase_never_grows_past_the_window(self):
        speech = [(0, seconds(20)), (seconds(20.2), seconds(30))]
        assert phrases_of(speech, RATE) == [(0, seconds(20)), (seconds(20.2), seconds(30))]

    def test_one_long_stretch_of_speech_is_cut_into_window_sized_phrases(self):
        assert phrases_of([(0, seconds(60))], RATE) == [(0, seconds(25)), (seconds(25), seconds(50)), (seconds(50), seconds(60))]

    def test_no_speech_is_no_phrase(self):
        assert phrases_of([], RATE) == []

    def test_silence_has_no_speech_in_it(self):
        assert find_speech(np.zeros(RATE * 2, dtype=np.float32)) == []


class TestRuns:
    def test_each_language_gets_its_own_stretch(self):
        phrases = [(0, seconds(3)), (seconds(4), seconds(7)), (seconds(8), seconds(11))]
        found = [Detected("hi", 0.9), Detected("hi", 0.8), Detected("en", 0.9)]
        assert runs_of(phrases, found, RATE, "hi") == [Run(0, seconds(7), "hi"), Run(seconds(8), seconds(11), "en")]

    def test_a_short_ok_inside_hindi_is_not_a_switch_to_english(self):
        phrases = [(0, seconds(3)), (seconds(4), seconds(4.5)), (seconds(5), seconds(8))]
        found = [Detected("hi", 0.9), Detected("en", 0.99), Detected("hi", 0.9)]
        assert runs_of(phrases, found, RATE, "en") == [Run(0, seconds(8), "hi")]

    def test_an_unclear_opening_takes_the_next_clear_language(self):
        phrases = [(0, seconds(3)), (seconds(4), seconds(7))]
        found = [Detected("hi", 0.3), Detected("en", 0.9)]
        assert runs_of(phrases, found, RATE, "hi") == [Run(0, seconds(7), "en")]

    def test_nothing_clear_at_all_falls_back(self):
        found = [Detected("en", 0.2)]
        assert runs_of([(0, seconds(1))], found, RATE, "hi") == [Run(0, seconds(1), "hi")]

    def test_the_fallback_is_hindi_when_duncit_works_in_it(self):
        assert fallback_language(("en", "hi")) == "hi"
        assert fallback_language(("ta",)) == "ta"
        assert fallback_language(()) == "en"


class TestMixedTranscription:
    def test_each_phrase_is_judged_among_the_candidates_only(self):
        whisper = FakeWhisper()
        whisper.detect_language = by_level  # type: ignore[method-assign]
        samples = np.concatenate([np.full(seconds(3), 0.1), np.zeros(seconds(1)), np.full(seconds(3), 0.2)]).astype(np.float32)
        speech = [(0, seconds(3)), (seconds(4), seconds(7))]
        runs = language_runs(whisper, samples, candidates=("hi", "en"), sample_rate=RATE, fallback="hi", speech_finder=lambda _s: speech)
        assert runs == [Run(0, seconds(3), "hi"), Run(seconds(4), seconds(7), "en")]

    def test_urdu_is_never_the_answer_for_a_hindi_phrase(self):
        samples = np.full(seconds(3), 0.1, dtype=np.float32)
        runs = language_runs(FakeWhisper(), samples, candidates=("hi", "en"), sample_rate=RATE, fallback="en", speech_finder=lambda _s: [(0, seconds(3))])
        # The pretend model ranks Urdu first (0.5) and Hindi at 0.4: below SURE_PROBABILITY, so the fallback holds.
        assert runs == [Run(0, seconds(3), "en")]

    def test_every_stretch_is_transcribed_in_its_language_on_the_recordings_clock(self):
        whisper = FakeWhisper()
        samples = np.zeros(seconds(8), dtype=np.float32)
        runs = [Run(0, seconds(3), "hi"), Run(seconds(4), seconds(8), "en")]
        options = JobOptions(language="mixed", prompt="Duncit pods")
        found = list(transcribe_runs(whisper, samples, runs, options=options, config=RuntimeConfig(), offset_ms=60_000, sample_rate=RATE))
        assert [call["language"] for call in whisper.calls] == ["hi", "en"]
        assert [call["frames"] for call in whisper.calls] == [seconds(3), seconds(4)]
        assert "Haan ji" in whisper.calls[0]["initial_prompt"] and "Duncit pods" in whisper.calls[0]["initial_prompt"]
        assert whisper.calls[1]["initial_prompt"] == "Duncit pods"
        assert [segment.start_ms for segment in found] == [60_000, 61_500, 64_000, 66_000]

    def test_only_a_hindi_stretch_of_a_mixed_call_is_written_the_hinglish_way(self):
        assert "Haan ji" in (prompt_for(JobOptions(language="mixed"), "hi") or "")
        assert prompt_for(JobOptions(language="mixed"), "en") is None
        assert prompt_for(JobOptions(language="auto"), "hi") is None

    def test_the_call_is_reported_in_the_language_most_of_it_was_in(self):
        assert dominant({"hi": 300, "en": 100}, "en") == Detected("hi", 0.75)
        assert dominant({}, "hi") == Detected("hi", 0.0)


class TestMixedJob:
    @pytest.fixture
    def long_audio(self, tmp_path):
        return make_audio(tmp_path / "call.wav", seconds=4.0)

    def test_a_call_in_english_then_hindi_comes_back_in_both(self, client: TestClient, services, whisper, long_audio, monkeypatch):
        # English for 1.75 s, a pause, then Hindi for 1.5 s.
        monkeypatch.setattr(mixed, "find_speech", lambda _samples: [(0, 28_000), (40_000, 64_000)])
        rankings = iter([ENGLISH, HINDI])
        whisper.detect_language = lambda audio: ("", 0, next(rankings))  # type: ignore[method-assign]
        made = client.post("/v1/jobs", content=long_audio.read_bytes(), headers={"x-speech-options": encoded({"language": "mixed", "candidate_languages": ["hi", "en"]})})
        job_id = made.json()["id"]
        wait_until(lambda: client.get(f"/v1/jobs/{job_id}").json()["state"] in ("COMPLETED", "FAILED"))
        job = client.get(f"/v1/jobs/{job_id}").json()
        assert (job["state"], job["language"]) == ("COMPLETED", "en")
        assert [call["language"] for call in whisper.calls] == ["en", "hi"]
        assert "Haan ji" in whisper.calls[1]["initial_prompt"]
        result = client.get(f"/v1/jobs/{job_id}/result").json()
        assert result["language_probability"] == round(28_000 / 52_000, 4)
        assert result["segments"][2]["start_ms"] == 2500

    def test_a_silent_recording_finishes_with_no_lines(self, client: TestClient, whisper, long_audio, monkeypatch):
        monkeypatch.setattr(mixed, "find_speech", lambda _samples: [])
        made = client.post("/v1/jobs", content=long_audio.read_bytes(), headers={"x-speech-options": encoded({"language": "mixed", "candidate_languages": ["en", "hi"]})})
        job_id = made.json()["id"]
        wait_until(lambda: client.get(f"/v1/jobs/{job_id}").json()["state"] in ("COMPLETED", "FAILED"))
        result = client.get(f"/v1/jobs/{job_id}/result").json()
        assert (result["language"], result["language_probability"], result["text"]) == ("hi", 0.0, "")
        assert whisper.calls == []
