from __future__ import annotations

import threading
from pathlib import Path

import pytest

from app import live
from app.config import ConfigStore
from app.engine import Engine
from app.errors import SpeechError
from app.live import MAX_BYTES, LiveTester, samples_of
from app.models import MODEL_NAMES, ModelLibrary
from app.options import JobOptions
from app.resources import Snapshot, container_limit_mb, memory_room_mb
from conftest import FakeWhisper, fake_download
from helpers import encoded, wait_until

SECOND = b"\x00\x10" * 16_000


def piece(client, name, body=SECOND, **options):
    return client.post(f"/v1/models/{name}/live", content=body, headers={"x-speech-options": encoded(options)})


class Rig:
    """A tester with a clock and a memory the test decides."""

    def __init__(self, tmp_path: Path, installed=("small", "tiny", "base")) -> None:
        self.now = 1000.0
        self.room = 100_000
        self.loads: list[str] = []
        self.whisper = FakeWhisper()
        self.library = ModelLibrary(tmp_path / "models", "", downloader=fake_download)
        for name in installed:
            self.library.fetch(name)
        self.configs = ConfigStore(tmp_path / "config.json", MODEL_NAMES)
        self.configs.update({"model": "small"})
        self.engine = Engine(self.library, loader=self._load, clock=lambda: self.now)
        self.tester = LiveTester(self.library, self.engine, self.configs, lambda: self.room, loader=self._load, clock=lambda: self.now)
        self.engine.before_load = self.tester.clear

    def _load(self, path, _config):
        self.loads.append(Path(path).name)
        return self.whisper

    def run(self, name, **options):
        return self.tester.run(name, SECOND, JobOptions(**options))

    def refused(self, name) -> str:
        with pytest.raises(SpeechError) as caught:
            self.run(name)
        return caught.value.code


@pytest.fixture
def rig(tmp_path):
    return Rig(tmp_path)


class TestOverHttp:
    def test_needs_the_key(self, client):
        assert client.post("/v1/models/small/live", content=SECOND, headers={"x-internal-key": "wrong"}).status_code == 401

    def test_answers_what_the_active_model_heard_and_keeps_nothing(self, client, services, whisper):
        answer = piece(client, "small", language="hinglish").json()
        assert [(line["start_ms"], line["end_ms"], line["text"]) for line in answer["segments"]] == [(0, 500, "Namaste ji"), (500, 1000, "booking confirm kar dijiye")]
        assert answer["segments"][0]["confidence"] == pytest.approx(0.8187, abs=0.001)
        assert (answer["model"], answer["language"], answer["language_probability"], answer["audio_ms"]) == ("small", "hi", 1.0, 1000)
        assert whisper.calls[0]["frames"] == 16_000
        assert whisper.calls[0]["initial_prompt"].startswith("Haan ji")
        assert list(services.jobs.inbox.iterdir()) == [] and list(services.jobs.results.iterdir()) == []

    def test_works_the_language_out_among_the_ones_duncit_speaks(self, client):
        answer = piece(client, "small", candidate_languages=["hi", "en"]).json()
        assert (answer["language"], answer["language_probability"]) == ("hi", 0.4)

    def test_refuses_what_it_cannot_read(self, client):
        assert piece(client, "tiny").json()["code"] == "MODEL_NOT_INSTALLED"
        assert piece(client, "huge").json()["code"] == "UNKNOWN_MODEL"
        for bad in (b"", SECOND[:100], SECOND + b"\x00"):
            assert (piece(client, "small", bad).status_code, piece(client, "small", bad).json()["code"]) == (422, "INVALID_AUDIO")
        assert piece(client, "small", b"\x00" * MAX_BYTES).status_code == 200
        assert (piece(client, "small", b"\x00" * (MAX_BYTES + 2)).status_code) == 413

    def test_removing_a_model_lets_go_of_it(self, client, services, monkeypatch):
        forgotten: list[str] = []
        monkeypatch.setattr(services.tester, "forget", forgotten.append)
        services.library.fetch("tiny")
        assert client.delete("/v1/models/tiny").json() == {"removed": True}
        assert forgotten == ["tiny"]

    def test_the_service_connects_real_work_and_the_sweep_to_it(self, services):
        assert services.engine.before_load == services.tester.clear
        assert services.jobs.on_sweep == services.tester.drop_idle
        assert isinstance(services._memory_room(), int)


class TestSamples:
    def test_is_between_minus_one_and_one(self):
        samples = samples_of(b"\x00\x80" * 3200 + b"\xff\x7f" * 3200)
        assert (samples[0], len(samples)) == (-1.0, 6400)
        assert samples[-1] == pytest.approx(1.0, abs=0.001)


class TestModels:
    def test_the_active_one_is_the_engine_s_own_and_is_not_loaded_twice(self, rig):
        rig.run("small")
        rig.run("small")
        assert (rig.loads, rig.engine.loaded, rig.tester.held) == (["small"], "small", [])
        assert rig.engine._in_use == 0

    def test_another_is_held_beside_it_and_loaded_once(self, rig):
        rig.run("small")
        first = rig.run("tiny")
        rig.run("tiny")
        rig.run("base")
        assert rig.loads == ["small", "tiny", "base"]
        assert (rig.tester.held, rig.engine.loaded, first["model"]) == (["base", "tiny"], "small", "tiny")

    def test_is_loaded_again_when_its_settings_change(self, rig):
        rig.run("tiny")
        rig.configs.update({"cpu_threads": rig.configs.current.cpu_threads + 1})
        rig.run("tiny")
        assert rig.loads == ["tiny", "tiny"]

    def test_gives_way_when_real_work_loads_a_model(self, rig):
        rig.run("tiny")
        rig.engine.acquire("small", rig.configs.current)
        assert rig.tester.held == []

    def test_is_dropped_when_nobody_tests_it_any_more(self, rig):
        rig.run("tiny")
        rig.now += live.IDLE_SECONDS - 1
        rig.tester.drop_idle()
        assert rig.tester.held == ["tiny"]
        rig.now += 1
        rig.tester.drop_idle()
        assert rig.tester.held == []

    def test_can_be_forgotten(self, rig):
        rig.run("tiny")
        rig.tester.forget("base")
        assert rig.tester.held == ["tiny"]
        rig.tester.forget("tiny")
        assert rig.tester.held == []

    def test_a_failure_leaves_it_usable(self, rig):
        rig.whisper.failure = RuntimeError("boom")
        for name in ("small", "tiny"):
            with pytest.raises(RuntimeError):
                rig.run(name)
        rig.whisper.failure = None
        assert rig.run("tiny")["segments"] and rig.run("small")["segments"]
        assert rig.engine._in_use == 0


class TestMemory:
    def test_room_for_the_active_model_is_kept_while_it_is_not_loaded(self, rig):
        rig.room = 1200  # tiny alone needs 400, with small 1500
        assert rig.refused("tiny") == "OUT_OF_MEMORY"
        rig.run("small")
        assert rig.run("tiny")["model"] == "tiny"

    def test_a_model_in_a_test_still_going_on_is_not_taken_away(self, rig):
        rig.run("small")
        rig.run("tiny")
        rig.room = 100
        assert rig.refused("base") == "TEST_BUSY"
        assert rig.tester.held == ["tiny"]

    def test_one_that_is_not_gives_its_room_and_the_next_is_refused_only_if_that_is_not_enough(self, rig):
        rig.run("small")
        rig.run("tiny")
        rig.now += live.BUSY_SECONDS
        rig.room = 100
        assert rig.refused("base") == "OUT_OF_MEMORY"
        assert rig.tester.held == []

    def test_only_so_many_wait(self, rig, monkeypatch):
        monkeypatch.setattr(live, "MAX_WAITING", 1)
        rig.whisper.hold.clear()
        thread = threading.Thread(target=rig.run, args=("small",))
        thread.start()
        wait_until(rig.whisper.entered.is_set)
        assert rig.refused("small") == "TEST_BUSY"
        rig.whisper.hold.set()
        thread.join(10)
        assert rig.run("small")["model"] == "small"

    def test_one_piece_is_read_at_a_time(self, rig):
        rig.whisper.hold.clear()
        threads = [threading.Thread(target=rig.run, args=(name,)) for name in ("small", "tiny")]
        threads[0].start()
        wait_until(rig.whisper.entered.is_set)
        threads[1].start()
        wait_until(lambda: rig.tester._waiting == 2)
        assert len(rig.whisper.calls) == 1
        rig.whisper.hold.set()
        for thread in threads:
            thread.join(10)
        assert len(rig.whisper.calls) == 2

    def test_real_work_loading_while_a_test_reads_waits_for_it_and_never_locks_up(self, rig):
        rig.whisper.hold.clear()
        test = threading.Thread(target=rig.run, args=("tiny",))
        test.start()
        wait_until(rig.whisper.entered.is_set)
        work = threading.Thread(target=rig.engine.acquire, args=("small", rig.configs.current))
        work.start()
        # A second test of the active model now waits for the engine, holding nothing the engine needs.
        second = threading.Thread(target=rig.run, args=("small",))
        second.start()
        rig.whisper.hold.set()
        for thread in (test, work, second):
            thread.join(10)
            assert not thread.is_alive()
        assert (rig.engine.loaded, rig.tester.held) == ("small", [])


class TestRoom:
    def test_the_container_s_limit_is_read_when_there_is_one(self, tmp_path):
        limit = tmp_path / "memory.max"
        assert container_limit_mb(limit) is None
        limit.write_text("max\n")
        assert container_limit_mb(limit) is None
        limit.write_text(f"{8 * 1024 * 1024 * 1024}\n")
        assert container_limit_mb(limit) == 8192

    def test_the_tighter_of_host_and_container_decides(self):
        state = Snapshot(1, 8, 40, 10_048, 2000, 1, 1)
        assert memory_room_mb(state, None) == 8000
        assert memory_room_mb(state, 8192) == 8192 - 512 - 2000
        assert memory_room_mb(state, 100_000) == 8000
