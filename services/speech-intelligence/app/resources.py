"""What the machine has left, so a transcription never takes it from the production services beside it."""

from __future__ import annotations

import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

import psutil

from .config import RuntimeConfig

MEGABYTE = 1024 * 1024
CGROUP_LIMIT = Path("/sys/fs/cgroup/memory.max")
# Left alone when a model is loaded only to be tested.
HOST_RESERVE_MB = 2048
CONTAINER_RESERVE_MB = 512


@dataclass(frozen=True)
class Gpu:
    name: str
    utilization: float
    memory_used_mb: int
    memory_total_mb: int


@dataclass(frozen=True)
class Snapshot:
    cpu_percent: float
    cpu_count: int
    memory_percent: float
    memory_available_mb: int
    process_memory_mb: int
    disk_free_mb: int
    disk_percent: float


def parse_gpus(text: str) -> list[Gpu]:
    gpus: list[Gpu] = []
    for line in text.splitlines():
        parts = [part.strip() for part in line.split(",")]
        if len(parts) != 4:
            continue
        try:
            gpus.append(Gpu(parts[0], float(parts[1]), int(float(parts[2])), int(float(parts[3]))))
        except ValueError:
            continue
    return gpus


def read_gpus() -> list[Gpu]:
    """Every NVIDIA GPU this container can see; none when there is no driver."""
    binary = shutil.which("nvidia-smi")
    if binary is None:
        return []
    query = "--query-gpu=name,utilization.gpu,memory.used,memory.total"
    try:
        done = subprocess.run([binary, query, "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=5, check=False)
    except (subprocess.TimeoutExpired, OSError):
        return []
    return parse_gpus(done.stdout) if done.returncode == 0 else []


def snapshot(data_dir: Path) -> Snapshot:
    memory = psutil.virtual_memory()
    disk = psutil.disk_usage(str(data_dir))
    return Snapshot(
        cpu_percent=psutil.cpu_percent(interval=None),
        cpu_count=psutil.cpu_count() or 1,
        memory_percent=memory.percent,
        memory_available_mb=round(memory.available / MEGABYTE),
        process_memory_mb=round(psutil.Process().memory_info().rss / MEGABYTE),
        disk_free_mb=round(disk.free / MEGABYTE),
        disk_percent=disk.percent,
    )


def container_limit_mb(path: Path = CGROUP_LIMIT) -> int | None:
    """The memory this container may use; None when it has no limit or runs outside one."""
    try:
        return int(path.read_text("utf-8").strip()) // MEGABYTE
    except (OSError, ValueError):
        return None


def memory_room_mb(state: Snapshot, limit_mb: int | None) -> int:
    """What one more model may take: inside the container's limit, and leaving the host its reserve."""
    on_host = state.memory_available_mb - HOST_RESERVE_MB
    if limit_mb is None:
        return on_host
    return min(on_host, limit_mb - CONTAINER_RESERVE_MB - state.process_memory_mb)


def pressure_of(state: Snapshot, config: RuntimeConfig) -> str:
    """Why batch work should wait right now; empty when there is room."""
    if state.memory_percent >= config.memory_pause_percent:
        return "MEMORY"
    if state.cpu_percent >= config.cpu_pause_percent:
        return "CPU"
    return ""
