import type { ActorKind } from '../simulator.constants';

/** What the worker answers with. Mirrors simulator/src — the worker owns these shapes. */

export interface WorkerSessionInfo {
  id: string;
  open: boolean;
  url: string;
  title: string;
  tabs: { index: number; url: string; active: boolean }[];
  width: number;
  height: number;
  capture_width: number;
  capture_height: number;
  guard_ok: boolean;
  started_at: string;
  last_activity_at: string;
  frames: number;
  viewers: number;
  last_event: number;
}

export interface WorkerEvent {
  seq: number;
  at: string;
  category: 'SESSION' | 'INTERACTION' | 'CONSOLE' | 'NETWORK' | 'SECURITY' | 'RECORDING' | 'AUTOMATION';
  type: string;
  actor: ActorKind;
  data: Record<string, string | number | boolean>;
}

export interface WorkerStepResult {
  index: number;
  action: string;
  ok: boolean;
  duration_ms: number;
  code: string;
  message: string;
}

export interface WorkerLogin {
  status: 'AUTHENTICATED' | 'AUTHENTICATION_REQUIRED' | 'FAILED';
  code: string;
  identity: { user_id: string; roles: string[] } | null;
}

export interface WorkerFacts {
  duration_ms: number;
  width: number;
  height: number;
  fps: number;
  codec: string;
  size_bytes: number;
  has_audio: boolean;
}

export interface WorkerRecording {
  id: string;
  state: 'RECORDING' | 'PAUSED' | 'FINALIZING' | 'READY' | 'FAILED';
  duration_ms: number;
  segments: number;
  pause_reason: string;
  code: string;
  message: string;
  facts: WorkerFacts | null;
  checksum: string;
  markers: { at_ms: number; label: string }[];
  interactions: { at_ms: number; type: string; actor: ActorKind; x: number; y: number; label: string }[];
  idle: { start_ms: number; end_ms: number }[];
}

export interface WorkerRender {
  id: string;
  phase: 'PREPARING' | 'RENDERING' | 'FINISHING' | 'VALIDATING' | 'READY' | 'FAILED' | 'CANCELLED';
  progress: number;
  code: string;
  message: string;
  facts: WorkerFacts | null;
  checksum: string;
}

export interface WorkerLoad {
  role: 'browser' | 'render';
  version: string;
  uptime_s: number;
  cpu_percent: number;
  memory_mb: number;
  memory_limit_mb: number;
  disk_free_mb: number;
  active: number;
  capacity: number;
}
