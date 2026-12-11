"""The work itself: a bounded queue, a worker per lane, and one job run from file to transcript.

Two lanes. ``batch`` takes recordings, one at a time by default, and waits while
the machine is busy with something else. ``interactive`` takes a person's voice
message, runs beside the batch lane and never waits for the machine.

Jobs live in memory and on the data volume for the retention period. The Duncit
server owns the durable record: a job lost in a restart is simply sent again.
"""

from __future__ import annotations

import json
import logging
import threading
import time
import uuid
from collections import deque
from collections.abc import Callable, Iterable
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from . import media
from .chunking import plan
from .config import ConfigStore, RuntimeConfig
from .diarize import Diarizer, name_speakers
from .engine import Engine, Segment, detect_language, detection_windows, fallback_language, transcribe_samples
from .errors import JobCancelled, SpeechError, job_not_found, queue_full
from .mixed import dominant, language_runs, transcribe_runs
from .models import spec_of
from .options import MIXED, JobOptions
from .resources import pressure_of, snapshot

logger = logging.getLogger("speech.jobs")

ACTIVE = ("QUEUED", "PREPROCESSING", "TRANSCRIBING", "DIARIZING")
PRESSURE_POLL_SECONDS = 5.0
MAX_EVENTS = 50
MAX_INTERACTIVE_QUEUE = 20


@dataclass
class Job:
    id: str
    options: JobOptions
    source: Path
    model: str
    created_at: float
    state: str = "QUEUED"
    progress: int = 0
    error_code: str = ""
    error_message: str = ""
    detected_language: str = ""
    language_probability: float = 0.0
    audio_ms: int = 0
    queue_ms: int = 0
    processing_ms: int = 0
    finished_at: float = 0.0
    diarization: str = ""
    cancel: threading.Event = field(default_factory=threading.Event)

    def check(self) -> None:
        if self.cancel.is_set():
            raise JobCancelled


@dataclass
class Totals:
    completed: int = 0
    failed: int = 0
    cancelled: int = 0
    audio_ms: int = 0
    processing_ms: int = 0
    queue_ms: int = 0


class JobManager:
    def __init__(
        self,
        data_dir: Path,
        configs: ConfigStore,
        engine: Engine,
        diarizer: Diarizer,
        *,
        clock: Callable[[], float] = time.time,
        pressure: Callable[[RuntimeConfig], str] | None = None,
    ) -> None:
        self._data_dir = data_dir
        self._configs = configs
        self._engine = engine
        self._diarizer = diarizer
        self._clock = clock
        self._pressure = pressure or (lambda config: pressure_of(snapshot(data_dir), config))
        self._jobs: dict[str, Job] = {}
        self._queues: dict[str, deque[Job]] = {"batch": deque(), "interactive": deque()}
        self._condition = threading.Condition()
        self._threads: list[threading.Thread] = []
        self._stopping = threading.Event()
        self._running: set[str] = set()
        self.totals = Totals()
        self.events: deque[dict[str, Any]] = deque(maxlen=MAX_EVENTS)
        self.deferred = ""
        # Called every minute, for whoever else holds something idle.
        self.on_sweep: Callable[[], None] = lambda: None
        for folder in (self.inbox, self.results):
            folder.mkdir(parents=True, exist_ok=True)

    @property
    def inbox(self) -> Path:
        return self._data_dir / "inbox"

    @property
    def results(self) -> Path:
        return self._data_dir / "results"

    # --- lifecycle -------------------------------------------------------

    def start(self) -> None:
        # A file left in the inbox belongs to a job the last process lost.
        for leftover in self.inbox.iterdir():
            leftover.unlink(missing_ok=True)
        self.ensure_workers()
        janitor = threading.Thread(target=self._janitor, daemon=True, name="janitor")
        janitor.start()

    def ensure_workers(self) -> None:
        """As many batch workers as configured, and one interactive worker. Extra workers retire by themselves."""
        alive = {thread.name for thread in self._threads if thread.is_alive()}
        wanted = [f"batch-{index}" for index in range(self._configs.current.max_concurrent_jobs)] + ["interactive-0"]
        for name in wanted:
            if name not in alive:
                thread = threading.Thread(target=self._work, args=(name,), daemon=True, name=name)
                thread.start()
                self._threads.append(thread)

    def stop(self, timeout: float) -> None:
        """Take no more work, cancel what runs, and wait a little for it to notice."""
        self._stopping.set()
        for job in list(self._jobs.values()):
            if job.state in ACTIVE:
                job.cancel.set()
        with self._condition:
            self._condition.notify_all()
        deadline = time.monotonic() + timeout
        for thread in self._threads:
            thread.join(max(0.0, deadline - time.monotonic()))

    # --- requests --------------------------------------------------------

    def existing(self, client_job_id: str) -> Job | None:
        """A job already accepted under this id, so a request sent twice is one job."""
        if not client_job_id:
            return None
        return next((job for job in self._jobs.values() if job.options.client_job_id == client_job_id and job.state in (*ACTIVE, "COMPLETED")), None)

    def ensure_room(self, lane: str) -> None:
        limit = MAX_INTERACTIVE_QUEUE if lane == "interactive" else self._configs.current.max_queue_size
        if self._stopping.is_set() or len(self._queues[lane]) >= limit:
            raise queue_full()

    def new_path(self) -> Path:
        return self.inbox / uuid.uuid4().hex

    def submit(self, source: Path, options: JobOptions) -> Job:
        model = options.model or self._configs.current.model
        if options.task == "translate" and not spec_of(model).can_translate:
            raise SpeechError("INVALID_OPTIONS", f"The {model} model cannot translate. Choose another one.", 422)
        job = Job(id=uuid.uuid4().hex, options=options, source=source, model=model, created_at=self._clock())
        with self._condition:
            self.ensure_room(options.lane)
            self._jobs[job.id] = job
            self._queues[options.lane].append(job)
            self._condition.notify_all()
        return job

    def get(self, job_id: str) -> Job:
        job = self._jobs.get(job_id)
        if job is None:
            raise job_not_found()
        return job

    def result(self, job_id: str) -> dict[str, Any]:
        job = self.get(job_id)
        if job.state != "COMPLETED":
            raise SpeechError("NOT_READY", f"The job is {job.state}.", 409)
        try:
            return json.loads((self.results / f"{job_id}.json").read_text("utf-8"))
        except (OSError, ValueError) as error:
            raise job_not_found() from error

    def cancel(self, job_id: str) -> Job:
        job = self.get(job_id)
        job.cancel.set()
        with self._condition:
            queue = self._queues[job.options.lane]
            if job in queue:
                queue.remove(job)
                self._finish(job, "CANCELLED")
        return job

    def queue_length(self, lane: str) -> int:
        return len(self._queues[lane])

    @property
    def running(self) -> int:
        return len(self._running)

    # --- workers ---------------------------------------------------------

    def _retired(self, name: str) -> bool:
        lane, index = name.split("-")
        return lane == "batch" and int(index) >= self._configs.current.max_concurrent_jobs

    def _wait_for_work(self, lane: str) -> bool:
        with self._condition:
            if not self._queues[lane]:
                self._condition.wait(1.0)
            return bool(self._queues[lane])

    def _take(self, lane: str) -> Job | None:
        with self._condition:
            return self._queues[lane].popleft() if self._queues[lane] and not self._stopping.is_set() else None

    def _has_room(self, lane: str) -> bool:
        """Whether batch work may start now; notes each time the machine said no."""
        if lane == "interactive":
            return True
        reason = self._pressure(self._configs.current)
        if reason and reason != self.deferred:
            self.events.append({"at": self._clock(), "reason": reason})
            logger.warning("deferred", extra={"reason": reason})
        self.deferred = reason
        return not reason

    def _work(self, name: str) -> None:
        lane = name.split("-")[0]
        while not self._stopping.is_set() and not self._retired(name):
            # The machine is asked once there is work, not before: it may have got busy in between.
            if not self._wait_for_work(lane):
                continue
            if not self._has_room(lane):
                self._stopping.wait(PRESSURE_POLL_SECONDS)
                continue
            job = self._take(lane)
            if job is not None:
                self.run(job)

    def run(self, job: Job) -> None:
        """One job, start to finish. Never raises: the outcome is on the job."""
        started = self._clock()
        job.queue_ms = round((started - job.created_at) * 1000)
        self._running.add(job.id)
        work = job.source.with_suffix(".wav")
        try:
            self._run(job, work)
            job.processing_ms = round((self._clock() - started) * 1000)
            self._finish(job, "COMPLETED")
        except JobCancelled:
            self._finish(job, "CANCELLED")
        except SpeechError as error:
            self._finish(job, "FAILED", error.code, error.message)
        except MemoryError:
            self._finish(job, "FAILED", "OUT_OF_MEMORY", "There was not enough memory for this model.")
        except Exception as error:  # the worker must outlive any one recording
            logger.exception("job failed", extra={"job_id": job.id})
            self._finish(job, "FAILED", "INTERNAL", f"Transcription failed ({type(error).__name__}).")
        finally:
            self._running.discard(job.id)
            job.source.unlink(missing_ok=True)
            work.unlink(missing_ok=True)

    def _run(self, job: Job, work: Path) -> None:
        config = self._configs.current
        job.check()
        job.state = "PREPROCESSING"
        media.probe(job.source)
        job.audio_ms = media.normalize(job.source, work, denoise=job.options.denoise or config.denoise, max_minutes=config.max_duration_minutes)
        job.check()
        job.state = "TRANSCRIBING"
        model = self._engine.acquire(job.model, config)
        try:
            segments = self._transcribe(job, model, work, config)
        finally:
            self._engine.release()
        if job.options.diarize:
            self._diarize(job, work, segments)
        self._save(job, segments)

    def _keep(self, job: Job, segments: list[Segment], found: Iterable[Segment]) -> None:
        for segment in found:
            job.check()
            segments.append(segment)
            job.progress = min(99, round(segment.end_ms * 100 / max(1, job.audio_ms)))
        job.check()

    def _transcribe_mixed(self, job: Job, model: Any, work: Path, config: RuntimeConfig) -> list[Segment]:
        """Language phrase by phrase (mixed.py); the job reports the one most of the call was in."""
        candidates = job.options.candidate_languages
        fallback = fallback_language(candidates)
        spoken: dict[str, int] = {}
        segments: list[Segment] = []
        for chunk in plan(work, config.chunk_minutes):
            samples = media.read_samples(work, chunk.start_frame, chunk.frames)
            runs = language_runs(model, samples, candidates=candidates, sample_rate=media.SAMPLE_RATE, fallback=fallback)
            for run in runs:
                spoken[run.language] = spoken.get(run.language, 0) + run.end - run.start
            # The next piece carries on in the language this one ended in.
            fallback = runs[-1].language if runs else fallback
            found = transcribe_runs(model, samples, runs, options=job.options, config=config, offset_ms=chunk.start_ms, sample_rate=media.SAMPLE_RATE)
            self._keep(job, segments, found)
        detected = dominant(spoken, fallback)
        job.detected_language, job.language_probability = detected.language, detected.probability
        return segments

    def _transcribe(self, job: Job, model: Any, work: Path, config: RuntimeConfig) -> list[Segment]:
        if job.options.language == MIXED:
            return self._transcribe_mixed(job, model, work, config)
        total_frames = round(job.audio_ms * media.SAMPLE_RATE / 1000)
        language = job.options.whisper_language
        if language is None:
            windows = (media.read_samples(work, start, length) for start, length in detection_windows(total_frames, media.SAMPLE_RATE))
            found = detect_language(model, windows, job.options.candidate_languages)
            language, job.language_probability = found.language, found.probability
        else:
            job.language_probability = 1.0
        job.detected_language = language
        segments: list[Segment] = []
        for chunk in plan(work, config.chunk_minutes):
            samples = media.read_samples(work, chunk.start_frame, chunk.frames)
            self._keep(job, segments, transcribe_samples(model, samples, language=language, options=job.options, config=config, offset_ms=chunk.start_ms))
        return segments

    def _diarize(self, job: Job, work: Path, segments: list[Segment]) -> None:
        job.diarization = self._diarizer.unavailable_reason
        if job.diarization:
            return
        job.state = "DIARIZING"
        name_speakers(segments, self._diarizer.turns(work))
        job.diarization = "DONE"

    def _save(self, job: Job, segments: list[Segment]) -> None:
        result = {
            "job_id": job.id,
            "model": job.model,
            "task": job.options.task,
            "language": job.detected_language,
            "language_probability": job.language_probability,
            "duration_ms": job.audio_ms,
            "diarization": job.diarization,
            "text": " ".join(segment.text for segment in segments),
            "segments": [asdict(segment) for segment in segments],
        }
        (self.results / f"{job.id}.json").write_text(json.dumps(result, ensure_ascii=False), "utf-8")

    def _finish(self, job: Job, state: str, code: str = "", message: str = "") -> None:
        job.finished_at = self._clock()
        job.error_code, job.error_message = code, message
        job.state = state
        if state == "COMPLETED":
            job.progress = 100
            self.totals.completed += 1
            self.totals.audio_ms += job.audio_ms
            self.totals.processing_ms += job.processing_ms
            self.totals.queue_ms += job.queue_ms
        elif state == "FAILED":
            self.totals.failed += 1
        else:
            job.source.unlink(missing_ok=True)
            self.totals.cancelled += 1
        logger.info("job finished", extra={"job_id": job.id, "state": state, "code": code, "audio_ms": job.audio_ms, "processing_ms": job.processing_ms})

    # --- cleanup ---------------------------------------------------------

    def purge(self) -> int:
        """Forget finished jobs, and their results, past the retention period."""
        oldest = self._clock() - self._configs.current.temp_retention_hours * 3600
        expired = [job for job in list(self._jobs.values()) if job.finished_at and job.finished_at < oldest]
        for job in expired:
            self._jobs.pop(job.id, None)
            (self.results / f"{job.id}.json").unlink(missing_ok=True)
        known = set(self._jobs)
        for path in self.results.glob("*.json"):
            # A result from before a restart: nobody can ask for it by a job this process does not know.
            if path.stem not in known:
                path.unlink(missing_ok=True)
        return len(expired)

    def _janitor(self) -> None:
        while not self._stopping.wait(60):
            self.purge()
            self._engine.unload_if_idle(self._configs.current.idle_unload_minutes)
            self.on_sweep()
