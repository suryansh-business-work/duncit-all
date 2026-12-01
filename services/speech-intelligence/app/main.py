"""The HTTP face of Duncit Speech Intelligence. Internal only: every route but the probes takes the shared key."""

import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Header, Request
from fastapi.responses import JSONResponse

from . import VERSION, media
from .chunking import plan
from .config import BootConfig, ConfigStore
from .diarize import Diarizer
from .engine import Engine, transcribe_samples
from .errors import SpeechError, too_large
from .jobs import Job, JobManager
from .live import MAX_BYTES, LiveTester
from .logs import configure_logging
from .models import MODEL_NAMES, ModelLibrary
from .options import JobOptions, parse_options
from .resources import container_limit_mb, memory_room_mb, read_gpus, snapshot
from .security import KeyRing

BLOCK = 1024 * 1024
STOP_SECONDS = 25.0


class Services:
    """Everything the routes share, built once. Tests build their own with fakes."""

    def __init__(self, boot: BootConfig, *, library: ModelLibrary | None = None, engine: Engine | None = None, diarizer: Diarizer | None = None, pressure: Any = None, tester: LiveTester | None = None) -> None:
        self.boot = boot
        self.started_at = time.time()
        self.configs = ConfigStore(boot.data_dir / "config.json", MODEL_NAMES)
        self.keys = KeyRing(boot.data_dir / "keys.json", boot.bootstrap_key)
        self.library = library or ModelLibrary(boot.model_dir, boot.hf_token)
        self.engine = engine or Engine(self.library)
        self.diarizer = diarizer or Diarizer(boot.hf_token)
        self.jobs = JobManager(boot.data_dir, self.configs, self.engine, self.diarizer, pressure=pressure)
        self.tester = tester or LiveTester(self.library, self.engine, self.configs, self._memory_room)
        # Real work comes first: a model loaded only to be tested gives way to it.
        self.engine.before_load = self.tester.clear
        self.jobs.on_sweep = self.tester.drop_idle

    def _memory_room(self) -> int:
        return memory_room_mb(snapshot(self.boot.data_dir), container_limit_mb())

    def start(self) -> None:
        self.jobs.start()
        active = self.configs.current.model
        if self.boot.auto_download and not self.library.is_installed(active):
            self.library.start_download(active)

    @property
    def not_ready(self) -> str:
        """Why a job could not run now; empty when one could."""
        if not self.keys.configured:
            return "NO_KEY"
        return "" if self.library.is_installed(self.configs.current.model) else "MODEL_NOT_INSTALLED"


def public_job(job: Job) -> dict[str, Any]:
    return {
        "id": job.id,
        "state": job.state,
        "progress": job.progress,
        "model": job.model,
        "language": job.detected_language,
        "audio_ms": job.audio_ms,
        "queue_ms": job.queue_ms,
        "processing_ms": job.processing_ms,
        "error_code": job.error_code,
        "error_message": job.error_message,
    }


async def receive(request: Request, target: Path, limit_mb: int) -> int:
    """The request's body on disk. Stops reading, and keeps nothing, past the limit."""
    limit = limit_mb * BLOCK
    if int(request.headers.get("content-length") or 0) > limit:
        raise too_large(limit_mb)
    size = 0
    try:
        with target.open("wb") as handle:
            async for block in request.stream():
                size += len(block)
                if size > limit:
                    raise too_large(limit_mb)
                handle.write(block)
    except BaseException:
        target.unlink(missing_ok=True)
        raise
    if size == 0:
        target.unlink(missing_ok=True)
        raise SpeechError("EMPTY_FILE", "The file is empty.", 400)
    return size


async def read_piece(request: Request) -> bytes:
    """The request's body in memory. A piece of live sound is small, and is never written down."""
    body = bytearray()
    async for block in request.stream():
        body.extend(block)
        if len(body) > MAX_BYTES:
            raise SpeechError("AUDIO_TOO_LONG", "Send at most 30 seconds at a time.", 413)
    return bytes(body)


def benchmark(services: Services, source: Path, name: str, options: JobOptions) -> dict[str, Any]:
    """How fast one model reads one recording here. The text comes back so its accuracy can be measured too."""
    config = services.configs.current
    work = source.with_suffix(".wav")
    try:
        media.probe(source)
        audio_ms = media.normalize(source, work, denoise=False, max_minutes=10)
        loading = time.monotonic()
        model = services.engine.acquire(name, config)
        load_ms = round((time.monotonic() - loading) * 1000)
        try:
            running = time.monotonic()
            language = options.whisper_language or "hi"
            texts = [
                segment.text
                for chunk in plan(work, config.chunk_minutes)
                for segment in transcribe_samples(
                    model, media.read_samples(work, chunk.start_frame, chunk.frames),
                    language=language, options=options, config=config, offset_ms=chunk.start_ms,
                )
            ]
            run_ms = round((time.monotonic() - running) * 1000)
        finally:
            services.engine.release()
    finally:
        source.unlink(missing_ok=True)
        work.unlink(missing_ok=True)
    memory = snapshot(services.boot.data_dir).process_memory_mb
    return {
        "model": name,
        "audio_ms": audio_ms,
        "load_ms": load_ms,
        "run_ms": run_ms,
        "real_time_factor": round(run_ms / max(1, audio_ms), 4),
        "memory_mb": memory,
        "text": " ".join(texts),
    }


def create_app(services: Services) -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        services.start()
        yield
        services.jobs.stop(STOP_SECONDS)

    app = FastAPI(title="Duncit Speech Intelligence", version=VERSION, lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(SpeechError)
    async def refused(_request: Request, error: SpeechError) -> JSONResponse:
        headers = {"Retry-After": "30"} if error.status == 429 else None
        return JSONResponse({"code": error.code, "message": error.message}, status_code=error.status, headers=headers)

    def authorised(x_internal_key: Annotated[str, Header()] = "") -> None:
        services.keys.verify(x_internal_key)

    def options_of(x_speech_options: Annotated[str, Header()] = "") -> JobOptions:
        return parse_options(x_speech_options)

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": VERSION}

    @app.get("/ready")
    def ready() -> JSONResponse:
        reason = services.not_ready
        return JSONResponse({"ready": not reason, "reason": reason}, status_code=503 if reason else 200)

    @app.get("/v1/info", dependencies=[Depends(authorised)])
    def info() -> dict[str, Any]:
        config = services.configs.current
        return {
            "version": VERSION,
            "ready": not services.not_ready,
            "reason": services.not_ready,
            "uptime_seconds": round(time.time() - services.started_at),
            "config": asdict(config),
            "active_model": config.model,
            "loaded_model": services.engine.loaded,
            "diarization": services.diarizer.unavailable_reason or "AVAILABLE",
            "queue_length": services.jobs.queue_length("batch"),
            "running": services.jobs.running,
            "deferred": services.jobs.deferred,
        }

    @app.get("/v1/metrics", dependencies=[Depends(authorised)])
    def metrics() -> dict[str, Any]:
        totals = services.jobs.totals
        done = max(1, totals.completed)
        return {
            "resources": asdict(snapshot(services.boot.data_dir)),
            "gpus": [asdict(gpu) for gpu in read_gpus()],
            "totals": asdict(totals),
            "real_time_factor": round(totals.processing_ms / totals.audio_ms, 4) if totals.audio_ms else None,
            "average_queue_ms": round(totals.queue_ms / done),
            "average_processing_ms": round(totals.processing_ms / done),
            "queue_length": services.jobs.queue_length("batch"),
            "interactive_queue_length": services.jobs.queue_length("interactive"),
            "running": services.jobs.running,
            "deferred": services.jobs.deferred,
            "events": list(services.jobs.events),
            "uptime_seconds": round(time.time() - services.started_at),
        }

    @app.put("/v1/config", dependencies=[Depends(authorised)])
    async def configure(request: Request) -> dict[str, Any]:
        patch = await request.json()
        if not isinstance(patch, dict):
            raise SpeechError("INVALID_CONFIG", "Send an object of settings.", 422)
        updated = services.configs.update(patch)
        services.jobs.ensure_workers()
        return asdict(updated)

    @app.post("/v1/keys/rotate", dependencies=[Depends(authorised)])
    async def rotate(request: Request) -> dict[str, bool]:
        body = await request.json()
        services.keys.rotate(str(body.get("key", "")) if isinstance(body, dict) else "")
        return {"rotated": True}

    @app.get("/v1/models", dependencies=[Depends(authorised)])
    def models() -> list[dict[str, object]]:
        return services.library.describe(services.configs.current.model, services.engine.loaded)

    @app.post("/v1/models/{name}/download", dependencies=[Depends(authorised)])
    def download(name: str) -> dict[str, bool]:
        return {"started": services.library.start_download(name)}

    @app.post("/v1/models/{name}/activate", dependencies=[Depends(authorised)])
    def activate(name: str) -> dict[str, Any]:
        if not services.library.is_installed(name):
            raise SpeechError("MODEL_NOT_INSTALLED", f"Download the {name} model first.", 409)
        return asdict(services.configs.update({"model": name}))

    @app.delete("/v1/models/{name}", dependencies=[Depends(authorised)])
    def remove(name: str) -> dict[str, bool]:
        services.library.remove(name, services.configs.current.model)
        services.engine.forget(name)
        services.tester.forget(name)
        return {"removed": True}

    @app.post("/v1/models/{name}/benchmark", dependencies=[Depends(authorised)])
    async def run_benchmark(name: str, request: Request, options: Annotated[JobOptions, Depends(options_of)]) -> dict[str, Any]:
        from starlette.concurrency import run_in_threadpool

        target = services.jobs.new_path()
        await receive(request, target, services.configs.current.max_file_size_mb)
        return await run_in_threadpool(benchmark, services, target, name, options)

    @app.post("/v1/models/{name}/live", dependencies=[Depends(authorised)])
    async def live(name: str, request: Request, options: Annotated[JobOptions, Depends(options_of)]) -> dict[str, Any]:
        from starlette.concurrency import run_in_threadpool

        return await run_in_threadpool(services.tester.run, name, await read_piece(request), options)

    @app.post("/v1/jobs", status_code=202, dependencies=[Depends(authorised)])
    async def submit(request: Request, options: Annotated[JobOptions, Depends(options_of)]) -> dict[str, Any]:
        already = services.jobs.existing(options.client_job_id)
        if already is not None:
            return public_job(already)
        services.jobs.ensure_room(options.lane)
        target = services.jobs.new_path()
        await receive(request, target, services.configs.current.max_file_size_mb)
        try:
            return public_job(services.jobs.submit(target, options))
        except SpeechError:
            target.unlink(missing_ok=True)
            raise

    @app.get("/v1/jobs/{job_id}", dependencies=[Depends(authorised)])
    def job(job_id: str) -> dict[str, Any]:
        return public_job(services.jobs.get(job_id))

    @app.get("/v1/jobs/{job_id}/result", dependencies=[Depends(authorised)])
    def result(job_id: str) -> dict[str, Any]:
        return services.jobs.result(job_id)

    @app.delete("/v1/jobs/{job_id}", dependencies=[Depends(authorised)])
    def cancel(job_id: str) -> dict[str, Any]:
        return public_job(services.jobs.cancel(job_id))

    return app


def build() -> FastAPI:
    """What uvicorn starts (``--factory``)."""
    configure_logging()
    return create_app(Services(BootConfig.from_env()))
