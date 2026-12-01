from __future__ import annotations

import json
import logging

import pytest
from fastapi.testclient import TestClient

from app.config import BootConfig
from app.engine import Engine
from app.logs import JsonFormatter, configure_logging
from app.main import Services, build, create_app
from app.options import JobOptions
from conftest import KEY, FakeWhisper
from helpers import encoded, wait_until


def submit(client: TestClient, audio, **options):
    return client.post("/v1/jobs", content=audio.read_bytes(), headers={"x-speech-options": encoded(options)})


def finished(client: TestClient, job_id: str) -> dict:
    wait_until(lambda: client.get(f"/v1/jobs/{job_id}").json()["state"] in ("COMPLETED", "FAILED", "CANCELLED"))
    return client.get(f"/v1/jobs/{job_id}").json()


class TestAccess:
    def test_only_the_probes_are_open(self, services):
        with TestClient(create_app(services)) as anonymous:
            assert anonymous.get("/health").json()["status"] == "ok"
            assert anonymous.get("/ready").status_code == 200
            for method, path in [("GET", "/v1/info"), ("GET", "/v1/metrics"), ("GET", "/v1/models"), ("GET", "/v1/jobs/x"), ("POST", "/v1/jobs"), ("PUT", "/v1/config"), ("POST", "/v1/keys/rotate"), ("DELETE", "/v1/models/tiny")]:
                answer = anonymous.request(method, path)
                assert (answer.status_code, answer.json()["code"]) == (401, "UNAUTHORIZED"), path

    def test_no_api_description_is_published(self, client):
        for path in ("/docs", "/redoc", "/openapi.json"):
            assert client.get(path).status_code == 404

    def test_not_ready_says_why(self, boot, library, tmp_path):
        empty = Services(boot, library=library, engine=Engine(library, loader=lambda *_a: FakeWhisper()))
        empty.configs.update({"model": "medium"})
        with TestClient(create_app(empty)) as made:
            assert made.get("/ready").json() == {"ready": False, "reason": "MODEL_NOT_INSTALLED"}
        keyless = Services(BootConfig(tmp_path / "d2", tmp_path / "m2", "", "", False))
        with TestClient(create_app(keyless)) as made:
            assert made.get("/ready").status_code == 503
            assert made.get("/v1/info").json()["code"] == "NOT_CONFIGURED"

    def test_the_default_model_is_fetched_on_the_first_start_only_when_allowed(self, tmp_path, library, boot):
        started: list[str] = []
        auto = Services(BootConfig(tmp_path / "a", tmp_path / "b", KEY, "", True), library=library)
        auto.library.start_download = started.append  # type: ignore[method-assign]
        auto.configs.update({"model": "medium"})
        auto.start()
        auto.jobs.stop(2)
        assert started == ["medium"]

    def test_rotating_the_key_needs_the_key(self, client):
        assert client.post("/v1/keys/rotate", json={"key": "short"}).json()["code"] == "WEAK_KEY"
        assert client.post("/v1/keys/rotate", json=[]).json()["code"] == "WEAK_KEY"
        assert client.post("/v1/keys/rotate", json={"key": "n" * 40}).json() == {"rotated": True}
        assert client.get("/v1/info", headers={"x-internal-key": "n" * 40}).status_code == 200


class TestSettings:
    def test_a_change_is_live_and_bad_ones_are_refused(self, client):
        assert client.put("/v1/config", json={"max_queue_size": 3}).json()["max_queue_size"] == 3
        assert client.get("/v1/info").json()["config"]["max_queue_size"] == 3
        for bad in ({"max_queue_size": 0}, {"nope": 1}, [1]):
            assert client.put("/v1/config", json=bad).json()["code"] == "INVALID_CONFIG"

    def test_the_info_never_carries_a_secret(self, client):
        assert KEY not in json.dumps(client.get("/v1/info").json()) + json.dumps(client.get("/v1/metrics").json())


class TestModels:
    def test_download_activate_and_remove(self, client, services):
        assert client.post("/v1/models/tiny/activate").json()["code"] == "MODEL_NOT_INSTALLED"
        assert client.post("/v1/models/tiny/download").json() == {"started": True}
        wait_until(lambda: services.library.is_installed("tiny"))
        assert client.post("/v1/models/tiny/activate").json()["model"] == "tiny"
        assert client.delete("/v1/models/tiny").json()["code"] == "MODEL_IN_USE"
        assert client.delete("/v1/models/small").json() == {"removed": True}
        assert client.post("/v1/models/nope/download").status_code == 404

    def test_a_benchmark_measures_one_model_on_one_recording(self, client, audio, whisper):
        answer = client.post("/v1/models/small/benchmark", content=audio.read_bytes(), headers={"x-speech-options": encoded({"language": "hinglish"})}).json()
        assert answer["model"] == "small" and 1900 < answer["audio_ms"] < 2100
        assert answer["text"].startswith("Namaste ji") and answer["real_time_factor"] >= 0
        assert whisper.calls[0]["language"] == "hi"


class TestJobs:
    def test_a_recording_becomes_a_transcript(self, client, audio, services):
        made = submit(client, audio, language="auto", candidate_languages=["hi", "en"], client_job_id="c1")
        assert made.status_code == 202
        job = finished(client, made.json()["id"])
        assert (job["state"], job["progress"], job["language"]) == ("COMPLETED", 100, "hi")
        result = client.get(f"/v1/jobs/{job['id']}/result").json()
        assert result["text"] == "Namaste ji booking confirm kar dijiye"
        assert result["segments"][0]["words"] == [{"start_ms": 100, "end_ms": 400, "text": "namaste", "confidence": 0.9}]
        assert result["segments"][0]["speaker"] is None
        assert list(services.jobs.inbox.iterdir()) == []

    def test_a_request_sent_twice_is_one_job(self, client, audio, whisper):
        whisper.hold.clear()
        first = submit(client, audio, client_job_id="same").json()
        again = submit(client, audio, client_job_id="same").json()
        assert first["id"] == again["id"]
        whisper.hold.set()
        finished(client, first["id"])
        assert submit(client, audio, client_job_id="same").json()["state"] == "COMPLETED"

    def test_the_queue_has_an_end(self, client, audio, whisper):
        client.put("/v1/config", json={"max_queue_size": 1})
        whisper.hold.clear()
        running = submit(client, audio).json()["id"]
        assert whisper.entered.wait(10)
        waiting = submit(client, audio).json()["id"]
        refused = submit(client, audio)
        assert (refused.status_code, refused.json()["code"], refused.headers["retry-after"]) == (429, "QUEUE_FULL", "30")
        whisper.hold.set()
        assert finished(client, running)["state"] == finished(client, waiting)["state"] == "COMPLETED"

    def test_a_voice_message_does_not_wait_for_a_long_call(self, client, audio, whisper):
        whisper.hold.clear()
        submit(client, audio)
        assert whisper.entered.wait(10)
        voice = submit(client, audio, lane="interactive", language="en").json()["id"]
        wait_until(lambda: client.get(f"/v1/jobs/{voice}").json()["state"] == "TRANSCRIBING")
        assert client.get(f"/v1/jobs/{voice}/result").json()["code"] == "NOT_READY"
        whisper.hold.set()
        assert finished(client, voice)["state"] == "COMPLETED"

    def test_a_waiting_job_and_a_running_job_can_be_cancelled(self, client, audio, whisper, services):
        whisper.hold.clear()
        running = submit(client, audio).json()["id"]
        assert whisper.entered.wait(10)
        waiting = submit(client, audio).json()["id"]
        assert client.delete(f"/v1/jobs/{waiting}").json()["state"] == "CANCELLED"
        client.delete(f"/v1/jobs/{running}")
        whisper.hold.set()
        assert finished(client, running)["state"] == "CANCELLED"
        wait_until(lambda: list(services.jobs.inbox.iterdir()) == [])
        assert services.jobs.totals.cancelled == 2

    def test_limits_are_kept_and_nothing_is_left_behind(self, client, audio, services):
        client.put("/v1/config", json={"max_file_size_mb": 1})
        big = b"\0" * (1024 * 1024 + 1)
        assert client.post("/v1/jobs", content=big).json()["code"] == "FILE_TOO_LARGE"
        streamed = client.post("/v1/jobs", content=iter([big[: 700 * 1024]] * 2))
        assert streamed.json()["code"] == "FILE_TOO_LARGE"
        assert client.post("/v1/jobs", content=b"").json()["code"] == "EMPTY_FILE"
        assert client.post("/v1/jobs", content=b"x", headers={"x-speech-options": "%%%"}).json()["code"] == "INVALID_OPTIONS"
        assert list(services.jobs.inbox.iterdir()) == []

    def test_a_damaged_recording_fails_with_a_reason(self, client, tmp_path):
        bad = tmp_path / "bad.bin"
        bad.write_bytes(b"not a recording" * 50)
        job = finished(client, submit(client, bad).json()["id"])
        assert (job["state"], job["error_code"]) == ("FAILED", "UNSUPPORTED_MEDIA")

    @pytest.mark.parametrize(("failure", "code"), [(MemoryError(), "OUT_OF_MEMORY"), (RuntimeError("secret path"), "INTERNAL")])
    def test_a_crash_in_the_model_fails_the_job_and_the_next_one_runs(self, client, audio, whisper, failure, code):
        whisper.failure = failure
        job = finished(client, submit(client, audio).json()["id"])
        assert job["error_code"] == code and "secret path" not in job["error_message"]
        whisper.failure = None
        assert finished(client, submit(client, audio).json()["id"])["state"] == "COMPLETED"

    def test_a_job_from_before_a_restart_is_unknown(self, client):
        assert client.get("/v1/jobs/gone").json()["code"] == "JOB_NOT_FOUND"
        assert client.delete("/v1/jobs/gone").status_code == 404

    def test_a_model_that_cannot_translate_says_so(self, client, audio, services):
        answer = submit(client, audio, task="translate", model="turbo")
        assert (answer.status_code, answer.json()["code"]) == (422, "INVALID_OPTIONS")
        assert "cannot translate" in answer.json()["message"]
        assert list(services.jobs.inbox.iterdir()) == []

    def test_a_lost_result_is_reported_as_lost(self, client, audio, services):
        job = finished(client, submit(client, audio).json()["id"])
        (services.jobs.results / f"{job['id']}.json").unlink()
        assert client.get(f"/v1/jobs/{job['id']}/result").json()["code"] == "JOB_NOT_FOUND"

    def test_speakers_are_marked_unavailable_rather_than_guessed(self, client, audio):
        job = finished(client, submit(client, audio, diarize=True).json()["id"])
        result = client.get(f"/v1/jobs/{job['id']}/result").json()
        assert result["diarization"] in ("NOT_INSTALLED", "NO_TOKEN")
        assert all(segment["speaker"] is None for segment in result["segments"])

    def test_speakers_are_named_when_they_can_be(self, client, audio, services):
        from app.diarize import Diarizer

        span = type("Span", (), {"start": 0.0, "end": 5.0})
        pipeline = lambda _path: type("A", (), {"itertracks": lambda self, yield_label: [(span, 0, "A")]})()  # noqa: E731
        services.jobs._diarizer = Diarizer("t", installed=lambda: True, loader=lambda _t: pipeline)
        job = finished(client, submit(client, audio, diarize=True).json()["id"])
        result = client.get(f"/v1/jobs/{job['id']}/result").json()
        assert result["diarization"] == "DONE" and result["segments"][0]["speaker"] == "SPEAKER_1"

    def test_metrics_add_up(self, client, audio):
        finished(client, submit(client, audio, language="hi").json()["id"])
        metrics = client.get("/v1/metrics").json()
        assert metrics["totals"]["completed"] == 1 and metrics["totals"]["audio_ms"] > 1900
        assert metrics["real_time_factor"] is not None and metrics["resources"]["cpu_count"] >= 1


class TestMachine:
    def test_recordings_wait_while_the_machine_is_busy_and_voice_does_not(self, services, client, audio):
        busy = ["CPU"]
        services.jobs._pressure = lambda _config: busy[0]
        waiting = submit(client, audio).json()["id"]
        wait_until(lambda: services.jobs.deferred == "CPU")
        assert client.get(f"/v1/jobs/{waiting}").json()["state"] == "QUEUED"
        assert finished(client, submit(client, audio, lane="interactive").json()["id"])["state"] == "COMPLETED"
        assert [event["reason"] for event in client.get("/v1/metrics").json()["events"]] == ["CPU"]
        busy[0] = ""
        assert finished(client, waiting)["state"] == "COMPLETED"

    def test_the_default_measure_is_the_machine_itself(self, boot, library):
        real = Services(boot, library=library)
        assert real.jobs._pressure(real.configs.current) in ("", "CPU", "MEMORY")

    def test_more_workers_start_and_spare_ones_retire(self, services):
        services.start()
        services.configs.update({"max_concurrent_jobs": 2})
        services.jobs.ensure_workers()
        names = lambda: {t.name for t in services.jobs._threads if t.is_alive()}  # noqa: E731
        assert {"batch-0", "batch-1", "interactive-0"} <= names()
        services.configs.update({"max_concurrent_jobs": 1})
        wait_until(lambda: "batch-1" not in names())

    def test_a_restart_clears_what_the_last_process_left(self, services):
        (services.jobs.inbox / "leftover").write_bytes(b"x")
        services.start()
        assert list(services.jobs.inbox.iterdir()) == []

    def test_stopping_cancels_what_runs_and_takes_no_more(self, services, client, audio, whisper):
        whisper.hold.clear()
        running = submit(client, audio).json()["id"]
        assert whisper.entered.wait(10)
        whisper.hold.set()
        services.jobs.stop(5)
        assert services.jobs.get(running).state in ("CANCELLED", "COMPLETED")
        assert submit(client, audio).json()["code"] == "QUEUE_FULL"

    def test_finished_jobs_are_forgotten_after_the_retention_period(self, services, client, audio):
        job = finished(client, submit(client, audio).json()["id"])
        (services.jobs.results / "orphan.json").write_text("{}", "utf-8")
        assert services.jobs.purge() == 0
        assert not (services.jobs.results / "orphan.json").exists()
        services.jobs.get(job["id"]).finished_at -= 25 * 3600
        assert services.jobs.purge() == 1
        assert client.get(f"/v1/jobs/{job['id']}").status_code == 404

    def test_the_queue_can_fill_between_the_check_and_the_upload(self, services, client, audio):
        services.jobs.ensure_room = lambda _lane: None  # type: ignore[method-assign]

        def full(_source, _options: JobOptions):
            from app.errors import queue_full

            raise queue_full()

        services.jobs.submit = full  # type: ignore[method-assign]
        assert submit(client, audio).json()["code"] == "QUEUE_FULL"
        assert list(services.jobs.inbox.iterdir()) == []


class TestLogs:
    def test_a_line_carries_ids_and_codes_and_nothing_else(self):
        record = logging.LogRecord("speech", logging.INFO, "f", 1, "job finished", None, None)
        record.job_id, record.transcript = "j1", "private words"
        line = json.loads(JsonFormatter().format(record))
        assert line["job_id"] == "j1" and "private words" not in json.dumps(line)

    def test_an_exception_is_named_not_quoted(self):
        try:
            raise ValueError("private words")
        except ValueError:
            import sys

            record = logging.LogRecord("speech", logging.ERROR, "f", 1, "job failed", None, sys.exc_info())
        line = json.loads(JsonFormatter().format(record))
        assert line["error"] == "ValueError" and "private words" not in json.dumps(line)

    def test_build_reads_the_environment(self, monkeypatch, tmp_path):
        monkeypatch.setenv("WHISPER_DATA_DIR", str(tmp_path / "d"))
        monkeypatch.setenv("WHISPER_MODEL_CACHE_DIR", str(tmp_path / "m"))
        handlers = logging.getLogger().handlers
        try:
            assert build().title == "Duncit Speech Intelligence"
            configure_logging()
            assert len(logging.getLogger().handlers) == 1
        finally:
            logging.getLogger().handlers = handlers
