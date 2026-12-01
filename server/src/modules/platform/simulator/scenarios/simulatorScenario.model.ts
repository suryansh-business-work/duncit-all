import { Schema, model, type Document } from 'mongoose';
import { ACTOR_KINDS, SIMULATOR_ENVIRONMENTS, type ActorKind, type SimulatorEnvironment } from '../simulator.constants';
import type { WorkerStepResult } from '../worker/simulatorWorker.types';
import type { ScenarioStep } from './simulatorScenario.types';

export const SCENARIO_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export type ScenarioStatus = (typeof SCENARIO_STATUSES)[number];

/** A journey through one application, step by step, that can be run again. */
export interface ISimulatorScenario extends Document {
  name: string;
  description: string;
  status: ScenarioStatus;
  application_key: string;
  environment: SimulatorEnvironment;
  role_label: string;
  device_id: string;
  account_id: string;
  preconditions: string;
  expected_result: string;
  narration: string;
  steps: ScenarioStep[];
  variables: { key: string; value: string; label: string }[];
  record: boolean;
  preset: string;
  aspect: string;
  fps: number;
  max_seconds: number;
  retries: number;
  shared: boolean;
  version: number;
  owner_id: string;
  updated_by_id: string;
  last_run_at: Date | null;
  last_run_status: string;
  runs: number;
  passes: number;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '', trim: true };
const number = (value: number) => ({ type: Number, default: value });

const simulatorScenarioSchema = new Schema<ISimulatorScenario>(
  {
    name: { type: String, required: true, trim: true },
    description: text,
    status: { type: String, enum: SCENARIO_STATUSES, default: 'DRAFT' },
    application_key: { type: String, required: true },
    environment: { type: String, enum: SIMULATOR_ENVIRONMENTS, required: true },
    role_label: text,
    device_id: text,
    account_id: text,
    preconditions: text,
    expected_result: text,
    narration: text,
    steps: { type: [Schema.Types.Mixed] as unknown as ScenarioStep[], default: [] },
    variables: { type: [{ key: String, value: String, label: String, _id: false }], default: [] },
    record: { type: Boolean, default: false },
    preset: { type: String, default: '1080P' },
    aspect: { type: String, default: 'DEVICE' },
    fps: number(30),
    max_seconds: number(300),
    retries: number(0),
    shared: { type: Boolean, default: false },
    version: number(1),
    owner_id: { type: String, required: true },
    updated_by_id: text,
    last_run_at: { type: Date, default: null },
    last_run_status: text,
    runs: number(0),
    passes: number(0),
  },
  { collection: 'simulator_scenarios', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorScenarioSchema.index({ application_key: 1, environment: 1, status: 1 });
simulatorScenarioSchema.index({ owner_id: 1, updated_at: -1 });

export const SimulatorScenarioModel = model<ISimulatorScenario>('SimulatorScenario', simulatorScenarioSchema);

/** What a scenario was before each change, so an older version can be read or put back. */
export interface ISimulatorScenarioVersion extends Document {
  scenario_id: string;
  version: number;
  snapshot: Record<string, unknown>;
  saved_by_id: string;
  created_at: Date;
}

const simulatorScenarioVersionSchema = new Schema<ISimulatorScenarioVersion>(
  {
    scenario_id: { type: String, required: true },
    version: { type: Number, required: true },
    snapshot: { type: Schema.Types.Mixed, required: true },
    saved_by_id: { type: String, default: '' },
  },
  { collection: 'simulator_scenario_versions', timestamps: { createdAt: 'created_at', updatedAt: false } }
);
simulatorScenarioVersionSchema.index({ scenario_id: 1, version: -1 }, { unique: true });

export const SimulatorScenarioVersionModel = model<ISimulatorScenarioVersion>('SimulatorScenarioVersion', simulatorScenarioVersionSchema);

export const RUN_STATUSES = ['RUNNING', 'PASSED', 'FAILED', 'CANCELLED'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export interface RunStep extends WorkerStepResult {
  attempts: number;
  note: string;
}

/** One execution of one version of a scenario. */
export interface ISimulatorScenarioRun extends Document {
  scenario_id: string;
  scenario_name: string;
  version: number;
  session_id: string;
  recording_id: string;
  correlation_id: string;
  owner_id: string;
  started_by: ActorKind;
  status: RunStatus;
  total_steps: number;
  steps: RunStep[];
  failed_step: number;
  error_code: string;
  error_message: string;
  cancel_requested: boolean;
  started_at: Date;
  finished_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const runStepSchema = new Schema<RunStep>(
  {
    index: Number,
    action: String,
    ok: Boolean,
    duration_ms: Number,
    code: String,
    message: String,
    attempts: Number,
    note: String,
  },
  { _id: false }
);

const simulatorScenarioRunSchema = new Schema<ISimulatorScenarioRun>(
  {
    scenario_id: { type: String, required: true },
    scenario_name: text,
    version: { type: Number, required: true },
    session_id: { type: String, required: true },
    recording_id: text,
    correlation_id: text,
    owner_id: { type: String, required: true },
    started_by: { type: String, enum: ACTOR_KINDS, required: true },
    status: { type: String, enum: RUN_STATUSES, default: 'RUNNING' },
    total_steps: number(0),
    steps: { type: [runStepSchema], default: [] },
    failed_step: number(-1),
    error_code: text,
    error_message: text,
    cancel_requested: { type: Boolean, default: false },
    started_at: { type: Date, required: true },
    finished_at: { type: Date, default: null },
  },
  { collection: 'simulator_scenario_runs', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorScenarioRunSchema.index({ scenario_id: 1, started_at: -1 });
simulatorScenarioRunSchema.index({ owner_id: 1, started_at: -1 });
simulatorScenarioRunSchema.index({ status: 1, updated_at: 1 });

export const SimulatorScenarioRunModel = model<ISimulatorScenarioRun>('SimulatorScenarioRun', simulatorScenarioRunSchema);
