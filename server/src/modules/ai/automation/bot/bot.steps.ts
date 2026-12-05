import { matchesKeywords, renderVars } from '../automation.vars';
import { routesOf, str } from '../automation.graph';
import { DEFAULT_TAKEOVER_HOURS, MAX_TAKEOVER_HOURS } from '../automation.model';
import type { StepContext, StepResult } from '../automation.types';
import { chatOf } from './bot.send';
import { pauseChat } from './bot.state';

/**
 * Two bot steps that send nothing themselves.
 *
 * The keyword router sends the run down the first route whose keywords appear in
 * the message — a menu without an AI call ("1", "price", "book"). Handover hands
 * the chat to a person: every bot on the number stays quiet with this contact for
 * the hours it names, and the run ends.
 */

export function keywordRouterStep(ctx: StepContext): StepResult {
  const text = renderVars(str(ctx.node.data.input) || '{{message.text}}', ctx.vars);
  const routes = routesOf(ctx.node);
  const index = routes.findIndex((keywords) => keywords !== '' && matchesKeywords(text, keywords));
  if (index < 0) return { handle: 'other', status: 'OK', detail: 'No route matched — took Other' };
  return { handle: `route:${index}`, status: 'OK', detail: `Matched route ${index + 1} (${routes[index]})` };
}

function hoursOf(raw: unknown): number {
  const hours = Number(raw);
  if (!Number.isFinite(hours) || hours < 1) return DEFAULT_TAKEOVER_HOURS;
  return Math.min(Math.round(hours), MAX_TAKEOVER_HOURS);
}

export async function handoverStep(ctx: StepContext): Promise<StepResult> {
  const hours = hoursOf(ctx.node.data.hours);
  const note = renderVars(str(ctx.node.data.note), ctx.vars).trim() || 'Handed to a person';
  if (!ctx.live) {
    return { handle: 'next', status: 'OK', detail: `Would pause the bots with this contact for ${hours} h (test — nothing paused)` };
  }
  const until = await pauseChat(chatOf(ctx.run), hours, `${ctx.run.flow_name}: ${note}`);
  return { handle: 'next', status: 'OK', detail: `Handed to a person — bots quiet here until ${until.toISOString()}` };
}
