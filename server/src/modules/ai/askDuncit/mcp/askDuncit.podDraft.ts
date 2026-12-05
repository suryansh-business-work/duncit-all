import { getUrlConfigs } from '@config/url-configs';
import type { McpTool } from '@microservices/mcp/tools/tool.types';
import type { ChatToolDef } from '@services/openai/openai.stream';
import { selectedCity } from '../context/askDuncit.account';
import type { TurnContext } from '../turn/askDuncit.context';
import { callTool, type EngineIds, type EngineResult } from './askDuncit.engine';

/**
 * "Make me a badminton pod on Saturday": a host starts a pod from the chat.
 *
 * A pod cannot be published from a sentence. Create Pod asks for a venue
 * slot, a price, pictures and the organiser terms, and those are the host's
 * own choices on that screen. What the chat CAN do is start the pod: it saves
 * a real Create Pod draft with what the host said (title, description, online or in
 * person, free or paid, their city). The host then opens Drafts and carries on from
 * the first step, in mWeb or the app, because both read the same draft.
 *
 * It runs as the `savePodDraft` tool through `callTool`, so nothing is
 * bypassed: the role's capability set, the approval card, the person's
 * overrides and the resolver's own checks all apply as for any other change.
 */

export const START_POD_DRAFT = 'start_pod_draft';

/**
 * The Create Pod stepper version a draft payload is written for. It must equal
 * CREATE_POD_STEPPER_VERSION in packages/utils/src/create-pod-steps.ts (a unit
 * test reads that file), or the apps would open the draft on the wrong step.
 */
export const POD_DRAFT_STEPPER = 2;

const MODES = ['PHYSICAL', 'VIRTUAL'] as const;
const TYPES = ['PAID', 'FREE'] as const;

const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined;

function draftTool(ctx: Pick<TurnContext, 'caps'>): McpTool | undefined {
  return ctx.caps.tools.find((tool) => tool.source === 'graphql' && tool.kind === 'MUTATION' && tool.field === 'savePodDraft');
}

/** Offered only to a host whose capability set holds the draft tool. */
export const podDraftAvailable = (ctx: Pick<TurnContext, 'caps' | 'role'>): boolean => ctx.role === 'HOST' && draftTool(ctx) !== undefined;

export const podDraftDefinition: ChatToolDef = {
  type: 'function',
  function: {
    name: START_POD_DRAFT,
    description:
      'Start a new pod for this host as a Create Pod draft, from what they told you. Ask for the title first if they gave none. Venue, date, price and pictures are chosen on the Create Pod screen, so do not ask for them here.',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 120, description: 'The pod title, in the host’s words.' },
        description: { type: 'string', maxLength: 2000, description: 'What happens at the pod, only if the host said.' },
        mode: { type: 'string', enum: [...MODES], description: 'PHYSICAL (at a place) or VIRTUAL (online). Leave out if not said.' },
        pricing: { type: 'string', enum: [...TYPES], description: 'FREE or PAID. Leave out if not said.' },
        reason: { type: 'string', maxLength: 300, description: 'One sentence: why the host wants this.' },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
};

/** The draft payload in the stepper's own field names, with nothing the host did not say. */
export async function draftPayload(ctx: TurnContext, args: Record<string, unknown>) {
  const city = await selectedCity(ctx);
  const fields: Record<string, unknown> = {
    stepper: POD_DRAFT_STEPPER,
    pod_title: text(args.title, 120),
    pod_description: text(args.description, 2000),
    pod_mode: oneOf(args.mode, MODES),
    pod_type: oneOf(args.pricing, TYPES),
    location_id: city?.id,
  };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined && value !== ''));
}

export async function startPodDraft(ctx: TurnContext, ids: EngineIds, args: Record<string, unknown>): Promise<EngineResult> {
  const tool = draftTool(ctx);
  if (!tool || ctx.role !== 'HOST') {
    return { content: JSON.stringify({ status: 'denied', message: 'Starting a pod needs an approved host profile. Point them to Earn with Duncit.' }) };
  }
  const payload = await draftPayload(ctx, args);
  if (!payload.pod_title) return { content: JSON.stringify({ status: 'error', message: 'Ask the host for the pod title first.' }) };
  const input = { payload: JSON.stringify(payload), pod_title: payload.pod_title, step: 0, ...(payload.pod_mode ? { pod_mode: payload.pod_mode } : {}) };
  const result = await callTool(ctx, ids, tool.name, { input }, args.reason);
  const { mwebUrl } = await getUrlConfigs();
  return {
    ...result,
    content: `${result.content}\nWhen it is saved, the host finishes the pod (venue, date, price, pictures) from their drafts: ${mwebUrl}/host/draft-pods`,
  };
}
