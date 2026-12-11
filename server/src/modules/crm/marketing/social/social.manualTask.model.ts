import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

/**
 * A job someone has to do by hand in the Instagram app, because Meta's API
 * cannot: adding a story to a Highlight, making a Highlight, changing its
 * cover. The team writes the task here, does it on the phone, then marks it
 * done (or skipped) with a note — so the work is tracked, never automated
 * through unofficial means.
 */
export const MANUAL_TASK_ACTIONS = ['ADD_TO_HIGHLIGHT', 'CREATE_HIGHLIGHT', 'CHANGE_HIGHLIGHT_COVER', 'OTHER'] as const;
export type ManualTaskAction = (typeof MANUAL_TASK_ACTIONS)[number];

export const MANUAL_TASK_STATUSES = ['OPEN', 'DONE', 'SKIPPED'] as const;
export type ManualTaskStatus = (typeof MANUAL_TASK_STATUSES)[number];

const manualTaskSchema = new Schema(
  {
    account_id: { type: String, required: true, index: true },
    action: { type: String, enum: MANUAL_TASK_ACTIONS, required: true },
    /** The Highlight's name, for the Highlight actions. */
    highlight: { type: String, default: '' },
    /** The story or post on Instagram it is about, when there is one. */
    permalink: { type: String, default: '' },
    /** What exactly to do. */
    instructions: { type: String, default: '' },
    status: { type: String, enum: MANUAL_TASK_STATUSES, default: 'OPEN', index: true },
    created_by: { type: String, required: true },
    /** Who marked it done or skipped, when, and what they said. */
    closed_by: { type: String, default: null },
    closed_at: { type: Date, default: null },
    note: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export type SocialManualTaskDoc = InferSchemaType<typeof manualTaskSchema> & { _id: Types.ObjectId };
export const SocialManualTaskModel = model('SocialManualTask', manualTaskSchema, 'social_manual_tasks');
