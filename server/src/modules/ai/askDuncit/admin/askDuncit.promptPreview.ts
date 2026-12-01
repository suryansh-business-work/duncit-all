import { getUrlConfigs } from '@config/url-configs';
import { getCatalog } from '@microservices/mcp/catalog/catalog';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { appFormat, getAppTimeZone } from '@utils/app-time';
import type { AskDuncitRoleKey, AskDuncitSurface } from '../askDuncit.constants';
import { guideOverview, guideText, guideTopics } from '../context/askDuncit.appGuide';
import { askDuncitContextBlocks } from '../context/askDuncit.contextBlocks';
import { searchKnowledge } from '../knowledge/askDuncit.knowledge';
import { quickToolsFor } from '../mcp/askDuncit.quickTools';
import { rankTools } from '../mcp/askDuncit.search';
import { toolSheet } from '../mcp/askDuncit.toolSheet';
import { approvalRequired, isEngineExcluded, policyAllows } from '../rbac/askDuncit.capabilities';
import { askDuncitSettingsService } from '../settings/askDuncitSettings.service';
import { capabilitiesText, GUARDRAILS, ROLE_LABEL } from '../turn/askDuncit.prompt';

/**
 * Ask Duncit › Prompt Context › Preview: the prompt a role would get for a
 * question, source by source — what it says, where it comes from, how long it
 * is and whether it is switched on. No real person is read: the live sections
 * say what they would hold.
 */

export interface PreviewSection {
  key: string;
  title: string;
  /** Where it is edited: AI_LIBRARY, CONTROL_CENTER, CONTEXT, KNOWLEDGE, BUILT_IN or LIVE. */
  source: string;
  enabled: boolean;
  chars: number;
  content: string;
}

export interface PreviewInput {
  role: AskDuncitRoleKey;
  question?: string | null;
  surface?: AskDuncitSurface | null;
  entity_type?: string | null;
}

const LIVE = {
  account_snapshot: 'Read live for the person asking: username, city, verification, followers, Duncit coins, account health and unread notifications. Phone and email are never included; the assistant reads them only when the person asks for their own.',
  selected_city: 'Read live: the city the person chose in the app’s header.',
  upcoming_bookings: 'Read live: the person’s next three pods.',
  current_page: 'Which page of the app the person is on.',
} as const;

const section = (key: string, title: string, source: string, enabled: boolean, content: string): PreviewSection => ({
  key,
  title,
  source,
  enabled,
  chars: content.length,
  content,
});

export async function promptPreview(input: PreviewInput): Promise<PreviewSection[]> {
  const settings = await askDuncitSettingsService.get();
  const policy = await askDuncitSettingsService.policyFor(input.role);
  const question = String(input.question ?? '').trim().slice(0, 500);
  const { context, features } = settings;
  const tools = getCatalog().tools.filter((tool) => !isEngineExcluded(tool) && policyAllows(tool, policy, policy.allow_write));
  const [{ mwebUrl }, blocks, knowledge] = await Promise.all([
    getUrlConfigs(),
    askDuncitContextBlocks.forTurn({ role: input.role, userId: '', surface: input.surface ?? 'MWEB', entityType: String(input.entity_type ?? '').toUpperCase() }),
    question && features.knowledge_base && context.knowledge_passages > 0
      ? searchKnowledge(question, input.role, context.knowledge_passages, { faqs: context.faqs })
      : [],
  ]);
  const capabilities = capabilitiesText({ caps: { tools, byName: new Map(), canWrite: policy.allow_write, scopes: [], requiresApproval: () => true } });
  const system = await resolvePrompt('ask_duncit.system', {
    role_label: ROLE_LABEL[input.role],
    user_name: '…',
    locale: 'en',
    now: appFormat(new Date(), "EEEE, yyyy-MM-dd'T'HH:mm:ssxxx"),
    time_zone: getAppTimeZone(),
    page_context: input.entity_type || '…',
    capabilities,
    memory: '…',
    knowledge: '…',
    role_instructions: policy.instructions.trim() || 'None.',
  });
  const topics = question ? guideTopics(question, input.role) : [];
  const guide = [topics.length ? guideText(topics, mwebUrl) : '', `You can explain: ${guideOverview(input.role)}.`].filter(Boolean).join('\n');
  const likely = [
    ...quickToolsFor(policy).map((tool) => `- ${tool.name}: ${tool.summary}`),
    ...(question ? rankTools(tools, question, context.likely_tool_count).map(({ tool }) => toolSheet(tool, approvalRequired(tool, policy))) : []),
  ].join('\n');

  return [
    section('system_prompt', 'System prompt', 'AI_LIBRARY', true, system.content),
    section('role_instructions', 'Role instructions', 'CONTROL_CENTER', Boolean(policy.instructions.trim()), policy.instructions.trim()),
    section('custom_blocks', 'Custom context', 'CONTEXT', context.custom_blocks, blocks.map((block) => `[${block.title}]\n${block.body}`).join('\n\n')),
    section('account_snapshot', 'Live account', 'LIVE', context.account_snapshot, LIVE.account_snapshot),
    section('selected_city', 'Selected city', 'LIVE', context.selected_city, LIVE.selected_city),
    section('upcoming_bookings', 'Upcoming bookings', 'LIVE', context.upcoming_bookings, LIVE.upcoming_bookings),
    section('current_page', 'Current page', 'LIVE', context.current_page, LIVE.current_page),
    section('app_guide', 'App guide', 'BUILT_IN', context.app_guide, guide),
    section('knowledge', 'Knowledge base and FAQs', 'KNOWLEDGE', features.knowledge_base && context.knowledge_passages > 0, knowledge.map((p) => `[${p.title}] (${p.source})\n${p.body}`).join('\n\n')),
    section('likely_tools', 'Tools for this request', 'BUILT_IN', context.likely_tools, likely),
    section('guardrails', 'Guardrails', 'BUILT_IN', true, GUARDRAILS),
  ];
}
