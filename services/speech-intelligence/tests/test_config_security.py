from __future__ import annotations

import json

import pytest

from app.config import BootConfig, ConfigStore, RuntimeConfig, patched
from app.errors import SpeechError
from app.models import MODEL_NAMES
from app.options import JobOptions, parse_options
from app.security import GRACE_SECONDS, KeyRing
from conftest import KEY
from helpers import encoded


def refused(code: str, work) -> SpeechError:
    with pytest.raises(SpeechError) as caught:
        work()
    assert caught.value.code == code
    return caught.value


class TestConfig:
    def test_every_value_is_checked_before_any_is_applied(self):
        config = RuntimeConfig()
        updated = patched(config, {"model": "medium", "cpu_threads": 3.0, "vad_enabled": False}, MODEL_NAMES)
        assert (updated.model, updated.cpu_threads, updated.vad_enabled) == ("medium", 3, False)
        assert config.model == "turbo"

    @pytest.mark.parametrize(
        "patch",
        [
            {"model": "enormous"},
            {"device": "tpu"},
            {"cpu_threads": 0},
            {"cpu_threads": 2.5},
            {"cpu_threads": True},
            {"max_queue_size": "50"},
            {"vad_enabled": 1},
            {"max_duration_minutes": 601},
            {"secret_thing": 1},
        ],
    )
    def test_refuses_what_the_tech_portal_would_not_allow(self, patch):
        refused("INVALID_CONFIG", lambda: patched(RuntimeConfig(), patch, MODEL_NAMES))

    def test_settings_survive_a_restart_and_one_bad_value_does_not_lose_the_rest(self, tmp_path):
        path = tmp_path / "data" / "config.json"
        ConfigStore(path, MODEL_NAMES).update({"max_queue_size": 7, "model": "base"})
        stored = json.loads(path.read_text("utf-8"))
        path.write_text(json.dumps({**stored, "device": "gone", "unknown": 1}), "utf-8")
        current = ConfigStore(path, MODEL_NAMES).current
        assert (current.max_queue_size, current.model, current.device) == (7, "base", "cpu")

    @pytest.mark.parametrize("content", ["not json", "[]"])
    def test_a_damaged_file_falls_back_to_the_defaults(self, tmp_path, content):
        path = tmp_path / "config.json"
        path.write_text(content, "utf-8")
        assert ConfigStore(path, MODEL_NAMES).current.model == "turbo"

    def test_the_default_threads_leave_half_the_machine(self, tmp_path):
        assert 1 <= ConfigStore(tmp_path / "c.json", MODEL_NAMES).current.cpu_threads <= 4

    def test_the_container_reads_its_first_key_and_volumes_from_the_environment(self):
        boot = BootConfig.from_env({"WHISPER_DATA_DIR": "/d", "WHISPER_INTERNAL_API_KEY": " abc ", "WHISPER_AUTO_DOWNLOAD": "False"})
        assert (boot.bootstrap_key, boot.auto_download, boot.data_dir.name) == ("abc", False, "d")
        assert BootConfig.from_env({}).auto_download is True
        assert isinstance(BootConfig.from_env().hf_token, str)


class TestKeys:
    def ring(self, tmp_path, key=KEY, now=None):
        return KeyRing(tmp_path / "data" / "keys.json", key, clock=lambda: (now or [1000.0])[0])

    def test_only_the_right_key_passes(self, tmp_path):
        ring = self.ring(tmp_path)
        ring.verify(KEY)
        for wrong in ["", "x", KEY + "x"]:
            refused("UNAUTHORIZED", lambda given=wrong: ring.verify(given))

    def test_without_any_key_everything_is_refused(self, tmp_path):
        ring = self.ring(tmp_path, key="")
        assert ring.configured is False
        assert refused("NOT_CONFIGURED", lambda: ring.verify("")).status == 503

    def test_rotation_keeps_the_old_key_for_a_few_minutes_only(self, tmp_path):
        now = [1000.0]
        ring = self.ring(tmp_path, now=now)
        ring.rotate("n" * 40)
        ring.verify("n" * 40)
        ring.verify(KEY)
        now[0] += GRACE_SECONDS + 1
        refused("UNAUTHORIZED", lambda: ring.verify(KEY))
        ring.verify("n" * 40)

    def test_a_rotated_key_survives_a_restart_and_beats_the_first_one(self, tmp_path):
        self.ring(tmp_path).rotate("n" * 40)
        again = self.ring(tmp_path, now=[1000.0 + GRACE_SECONDS + 1])
        again.verify("n" * 40)
        refused("UNAUTHORIZED", lambda: again.verify(KEY))

    def test_the_key_itself_is_never_written_down(self, tmp_path):
        self.ring(tmp_path).rotate("n" * 40)
        content = (tmp_path / "data" / "keys.json").read_text("utf-8")
        assert "n" * 40 not in content and KEY not in content

    def test_a_short_key_is_refused_and_the_same_key_changes_nothing(self, tmp_path):
        ring = self.ring(tmp_path)
        refused("WEAK_KEY", lambda: ring.rotate("short"))
        ring.rotate(KEY)
        assert not (tmp_path / "data" / "keys.json").exists()


class TestOptions:
    def test_defaults_when_nothing_is_asked_for(self):
        assert parse_options("") == JobOptions()
        assert JobOptions().whisper_language is None

    def test_hinglish_is_hindi_to_whisper(self):
        assert parse_options(encoded({"language": "hinglish"})).whisper_language == "hi"
        assert parse_options(encoded({"language": "en"})).whisper_language == "en"

    def test_a_mixed_call_has_no_single_language_for_whisper(self):
        options = parse_options(encoded({"language": "mixed"}))
        assert (options.language, options.whisper_language) == ("mixed", None)

    def test_candidate_languages_come_through(self):
        assert parse_options(encoded({"candidate_languages": ["hi", "en"]})).candidate_languages == ("hi", "en")

    @pytest.mark.parametrize(
        "values",
        [
            {"language": "Hindi!"},
            {"language": 5},
            {"model": "enormous"},
            {"task": "delete"},
            {"lane": "vip"},
            {"prompt": "x" * 501},
            {"diarize": "yes"},
            {"candidate_languages": "hi"},
            {"candidate_languages": ["../etc"]},
            {"path": "/etc/passwd"},
        ],
    )
    def test_refuses_anything_else(self, values):
        refused("INVALID_OPTIONS", lambda: parse_options(encoded(values)))

    @pytest.mark.parametrize("header", ["%%%", "bm90IGpzb24=", "W10="])
    def test_refuses_a_header_it_cannot_read(self, header):
        refused("INVALID_OPTIONS", lambda: parse_options(header))
