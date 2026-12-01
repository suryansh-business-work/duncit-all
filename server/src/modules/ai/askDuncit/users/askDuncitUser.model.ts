import { Schema, model, type Types } from 'mongoose';
import type { AskDuncitFeatures } from '../settings/askDuncitSettings.types';

/**
 * One row per person who has used Ask Duncit, or whose access an operator set:
 * what THIS person may do on top of (or instead of) their role's policy, and
 * how they have used the assistant so far.
 *
 * `null` on an override means "as their role says". An override can widen the
 * role policy as well as narrow it; it can never reach past the MCP console
 * rules or a resolver's own permission check.
 */

export const USER_ACCESS_LEVELS = ['ROLE', 'READ_ONLY', 'BLOCKED'] as const;
export type UserAccessLevel = (typeof USER_ACCESS_LEVELS)[number];

export interface AskDuncitUserOverrides {
  /** ROLE = as their role says; READ_ONLY = may look things up, never change; BLOCKED = no assistant. */
  access: UserAccessLevel;
  allowed_categories: string[] | null;
  allowed_tools: string[];
  blocked_tools: string[];
  approval_tools: string[];
  approve_all_writes: boolean | null;
  messages_per_minute: number | null;
  messages_per_day: number | null;
  tokens_per_day: number | null;
  /** '' = the role's model. */
  model: string;
  /** Features switched off for this person. */
  disabled_features: Array<keyof AskDuncitFeatures>;
  /** Extra instructions for this person's conversations. */
  instructions: string;
  /** Why the override exists — for operators only. */
  note: string;
  /** The overrides end by themselves at this moment. */
  expires_at: Date | null;
}

export interface IAskDuncitUser extends AskDuncitUserOverrides {
  _id: Types.ObjectId;
  user_id: string;
  user_name: string;
  role_key: string;
  /** Set by an operator at least once — a row made only by using the assistant is not customized. */
  customized: boolean;
  suspended_until: Date | null;
  suspended_reason: string;
  messages: number;
  violations: number;
  last_used_at: Date | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

const userSchema = new Schema<IAskDuncitUser>(
  {
    user_id: { type: String, required: true, unique: true },
    user_name: { type: String, default: '' },
    role_key: { type: String, default: '' },
    access: { type: String, enum: USER_ACCESS_LEVELS, default: 'ROLE' },
    allowed_categories: { type: [String], default: null },
    allowed_tools: { type: [String], default: [] },
    blocked_tools: { type: [String], default: [] },
    approval_tools: { type: [String], default: [] },
    approve_all_writes: { type: Boolean, default: null },
    messages_per_minute: { type: Number, default: null },
    messages_per_day: { type: Number, default: null },
    tokens_per_day: { type: Number, default: null },
    model: { type: String, default: '' },
    disabled_features: { type: [String], default: [] },
    instructions: { type: String, default: '' },
    note: { type: String, default: '' },
    expires_at: { type: Date, default: null },
    customized: { type: Boolean, default: false },
    suspended_until: { type: Date, default: null },
    suspended_reason: { type: String, default: '' },
    messages: { type: Number, default: 0 },
    violations: { type: Number, default: 0 },
    last_used_at: { type: Date, default: null },
    updated_by: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

userSchema.index({ last_used_at: -1 });
userSchema.index({ access: 1, customized: 1 });
userSchema.index({ suspended_until: 1 });

export const AskDuncitUserModel = model<IAskDuncitUser>('AskDuncitUser', userSchema);
