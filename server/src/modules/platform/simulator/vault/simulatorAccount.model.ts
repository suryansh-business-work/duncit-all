import { Schema, model, type Document } from 'mongoose';
import { SIMULATOR_AUTH_TYPES, SIMULATOR_ENVIRONMENTS, type SimulatorAuthType, type SimulatorEnvironment } from '../simulator.constants';

export const ACCOUNT_STATUSES = ['ACTIVE', 'REVOKED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ACCOUNT_OPERATIONS = ['MANUAL', 'AUTOMATION', 'RECORDING'] as const;
export type AccountOperation = (typeof ACCOUNT_OPERATIONS)[number];

/**
 * A demo or test account the simulator may sign in with. What signs it in sits
 * sealed under `secret.*`; everything else is the metadata people and AI see.
 */
export interface ISimulatorAccount extends Document {
  label: string;
  application_key: string;
  environment: SimulatorEnvironment;
  /** What the account is for, as its owner describes it. Never trusted: see expected_roles. */
  role_label: string;
  /** The Duncit roles the application itself must report after sign-in. */
  expected_roles: string[];
  auth_type: SimulatorAuthType;
  /** The identifier with its middle hidden — enough to tell two accounts apart. */
  identifier_hint: string;
  phone_extension: string;
  secret: { identifier: string; password: string };
  owner_id: string;
  authorized_user_ids: string[];
  authorized_roles: string[];
  allowed_operations: AccountOperation[];
  ai_allowed: boolean;
  status: AccountStatus;
  expires_at: Date | null;
  rotated_at: Date;
  /** 0 = no schedule. */
  rotate_every_days: number;
  last_used_at: Date | null;
  last_success_at: Date | null;
  last_failure_at: Date | null;
  last_failure_code: string;
  failures_in_a_row: number;
  revoked_at: Date | null;
  revoked_by_id: string;
  revoke_reason: string;
  notes: string;
  updated_by_id: string;
  created_at: Date;
  updated_at: Date;
}

const text = { type: String, default: '', trim: true };
const date = { type: Date, default: null };

const simulatorAccountSchema = new Schema<ISimulatorAccount>(
  {
    label: { type: String, required: true, trim: true },
    application_key: { type: String, required: true },
    environment: { type: String, enum: SIMULATOR_ENVIRONMENTS, required: true },
    role_label: { type: String, required: true, trim: true },
    expected_roles: { type: [String], default: [] },
    auth_type: { type: String, enum: SIMULATOR_AUTH_TYPES, required: true },
    identifier_hint: text,
    phone_extension: text,
    secret: {
      identifier: { type: String, default: '', select: false },
      password: { type: String, default: '', select: false },
    },
    owner_id: { type: String, required: true },
    authorized_user_ids: { type: [String], default: [] },
    authorized_roles: { type: [String], default: [] },
    allowed_operations: { type: [String], enum: ACCOUNT_OPERATIONS, default: () => [...ACCOUNT_OPERATIONS] },
    ai_allowed: { type: Boolean, default: false },
    status: { type: String, enum: ACCOUNT_STATUSES, default: 'ACTIVE' },
    expires_at: date,
    rotated_at: { type: Date, required: true },
    rotate_every_days: { type: Number, default: 0 },
    last_used_at: date,
    last_success_at: date,
    last_failure_at: date,
    last_failure_code: text,
    failures_in_a_row: { type: Number, default: 0 },
    revoked_at: date,
    revoked_by_id: text,
    revoke_reason: text,
    notes: text,
    updated_by_id: text,
  },
  { collection: 'simulator_accounts', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

simulatorAccountSchema.index({ label: 1, environment: 1 }, { unique: true });
simulatorAccountSchema.index({ application_key: 1, environment: 1, status: 1 });

export const SimulatorAccountModel = model<ISimulatorAccount>('SimulatorAccount', simulatorAccountSchema);
