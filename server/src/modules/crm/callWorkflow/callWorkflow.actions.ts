import { escapeHtml } from '@utils/html';
import { activeStaffByIds } from '@modules/crm/crmUser/crmUser.service';
import { leadStatusService } from '@modules/crm/leadStage/leadStage.status';
import { reminderService } from '@modules/crm/reminder/reminder.service';
import { manualLogService } from '@modules/crm/manualLog/manualLog.service';
import { CALL_WORKFLOW_LIMITS, DEFAULT_CALLBACK_HOURS } from './callWorkflow.constants';
import type { CallLeadContext } from './callWorkflow.data';
import type { CallWorkflowNodeData } from './callWorkflow.graph';

/**
 * What an action node does when the AI reaches it during a call. Each action
 * goes through the CRM service that owns it (forward-only stages, reminders,
 * manual logs) and runs as the call's owner, who must still be active CRM
 * staff — the same people the CRM's own forms let do it. Nothing here throws:
 * a refusal comes back as words the AI can act on.
 */

export interface ActionArgs {
  /** What the AI heard, for a note or a callback. */
  note?: string | null;
  /** When the person asked to be called back (ISO 8601). */
  callback_at?: string | null;
}

export type ActionResult = { ok: true; detail: string } | { ok: false; error: string };

const HOUR_MS = 60 * 60 * 1000;
const NOT_STAFF = 'The call owner is not active CRM staff, so the AI cannot change this lead.';

const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The action failed');

/** When a callback is due: the time the person gave, or the node's delay from now. */
export function callbackDue(data: CallWorkflowNodeData, args: ActionArgs, now = Date.now()): Date | string {
  if (args.callback_at) {
    const at = Date.parse(args.callback_at);
    if (!Number.isFinite(at)) return 'callback_at is not a date and time';
    if (at <= now) return 'callback_at must be in the future';
    if (at > now + CALL_WORKFLOW_LIMITS.callback_max_days * 24 * HOUR_MS) return `callback_at must be within ${CALL_WORKFLOW_LIMITS.callback_max_days} days`;
    return new Date(at);
  }
  return new Date(now + (data.callback_in_hours ?? DEFAULT_CALLBACK_HOURS) * HOUR_MS);
}

async function setStage(data: CallWorkflowNodeData, ctx: CallLeadContext): Promise<ActionResult> {
  const state = await leadStatusService.set(ctx.entity_type, ctx.lead_id, data.stage ?? '');
  return { ok: true, detail: `Lead stage is now ${state.lead_status}` };
}

async function scheduleCallback(data: CallWorkflowNodeData, args: ActionArgs, ctx: CallLeadContext): Promise<ActionResult> {
  const due = callbackDue(data, args);
  if (typeof due === 'string') return { ok: false, error: due };
  await reminderService.create(
    {
      entity_type: ctx.entity_type,
      lead_id: ctx.lead_id,
      title: data.label || 'Call back',
      due_at: due.toISOString(),
      notes: args.note || data.note || null,
      assigned_to: ctx.agent_id,
    },
    ctx.agent_id
  );
  return { ok: true, detail: `Callback scheduled for ${due.toISOString()}` };
}

async function addNote(data: CallWorkflowNodeData, args: ActionArgs, ctx: CallLeadContext, roles: string[]): Promise<ActionResult> {
  const text = (args.note || data.note || '').trim().slice(0, CALL_WORKFLOW_LIMITS.text);
  if (!text) return { ok: false, error: 'Say what the note should record' };
  await manualLogService.create(
    { entity_type: ctx.entity_type, entity_id: ctx.lead_id, summary: data.label || 'AI call note', body_html: `<p>${escapeHtml(text)}</p>`, body_text: text },
    { id: ctx.agent_id, roles }
  );
  return { ok: true, detail: 'Note added to the lead' };
}

/** Run one action node for this call's lead. */
export async function runCallAction(data: CallWorkflowNodeData, args: ActionArgs, ctx: CallLeadContext): Promise<ActionResult> {
  const staff = (await activeStaffByIds([ctx.agent_id])).get(ctx.agent_id.toLowerCase());
  if (!staff) return { ok: false, error: NOT_STAFF };
  try {
    if (data.action === 'set_lead_stage') return await setStage(data, ctx);
    if (data.action === 'schedule_callback') return await scheduleCallback(data, args, ctx);
    if (data.action === 'add_note') return await addNote(data, args, ctx, staff.roles);
    return { ok: false, error: 'This node has no action' };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}
