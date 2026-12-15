import { Schema, model, type InferSchemaType } from 'mongoose';

/**
 * A "Dynamic Content" block for AI Calls, beside the Static Content prompts
 * (CrmCallPrompt): a conversation drawn in the CRM as a graph, with the plain
 * words that tell the AI when to enter it. `graph` is the React Flow JSON,
 * validated by callWorkflow.graph.ts before every save.
 */
const callWorkflowSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    entry_conditions: { type: String, required: true, trim: true },
    is_active: { type: Boolean, default: true },
    graph: { type: Schema.Types.Mixed, required: true },
    created_by: { type: String, default: null },
    updated_by: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, minimize: false }
);

// The list (active first, A–Z) and the AI call's "active workflows" read both use it.
callWorkflowSchema.index({ is_active: -1, name: 1 });

export type CallWorkflowDoc = InferSchemaType<typeof callWorkflowSchema> & { _id: unknown };
export const CallWorkflowModel = model('CrmCallWorkflow', callWorkflowSchema);
