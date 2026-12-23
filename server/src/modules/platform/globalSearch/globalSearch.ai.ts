import { GraphQLError } from 'graphql';
import type { AuthUser } from '@context';
import { effectiveRoleKeys } from '@modules/access/user/effective-roles';
import { PORTAL_REGISTRY } from '@modules/platform/portalMode/portalMode.registry';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { openAiGraphQLError, openAiInvalidJsonError } from '@services/openai/openai.errors';
import type { UserCaller } from '@utils/execute-as-user';
import {
  AI_MAX_PROVIDERS_PER_SEARCH,
  AI_MAX_QUESTION_CHARS,
  AI_MAX_SEARCHES,
  AI_PLAN_TASK,
  AI_SUMMARY_HITS,
  AI_SUMMARY_TASK,
  MIN_QUERY_CHARS,
} from './globalSearch.constants';
import { cleanSearchText } from './globalSearch.query';
import { providersFor, searchEverywhere, type SearchGroup } from './globalSearch.service';
import type { SearchProvider } from './globalSearch.types';

/** One search the AI asked for: the text to find and, when it named them, the kinds of record to look in. */
export interface PlannedSearch {
  text: string;
  providers: string[];
}

export interface AiSearchRequest {
  caller: UserCaller;
  user: AuthUser;
  question: string;
  perGroup: number;
}

export interface AiSearchPayload {
  question: string;
  interpreted: string[];
  summary: string | null;
  groups: SearchGroup[];
  searched: number;
  skipped: number;
  failed: number;
}

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** What the person typed, within bounds. Keeps the words as written: the model reads them as data. */
export function cleanQuestion(raw: string | null | undefined): string {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (text.length < MIN_QUERY_CHARS) throw badInput(`Ask a question of at least ${MIN_QUERY_CHARS} characters`);
  if (text.length > AI_MAX_QUESTION_CHARS) throw badInput(`Keep the question under ${AI_MAX_QUESTION_CHARS} characters`);
  return text;
}

/** The list the model chooses kinds of record from: only those this person's roles open. */
export function catalogueLines(providers: readonly SearchProvider[]): string {
  const portalName = (key: string) => PORTAL_REGISTRY.find((portal) => portal.key === key)?.name ?? key;
  return providers.map((p) => `${p.key} | ${portalName(p.portal)} | ${p.entityLabel} | ${(p.keywords ?? []).join(', ')}`).join('\n');
}

function jsonObject(content: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(content || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // falls through to the shared "not valid JSON" error
  }
  throw openAiInvalidJsonError();
}

/**
 * The model's plan, kept only as far as it can be trusted: at most a few
 * searches, text cleaned like anything typed in the box, and only kinds of
 * record this person may search. Anything else the model wrote is dropped, so a
 * question that talks it into naming a kind of record the person cannot open
 * changes nothing — the searches would be refused by that console anyway.
 */
export function parsePlan(content: string, allowed: ReadonlySet<string>): PlannedSearch[] {
  const raw = jsonObject(content).searches;
  const seen = new Set<string>();
  const plan: PlannedSearch[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (plan.length >= AI_MAX_SEARCHES) break;
    const entry = (item ?? {}) as { text?: unknown; providers?: unknown };
    if (typeof entry.text !== 'string') continue;
    let text: string;
    try {
      text = cleanSearchText(entry.text);
    } catch {
      continue;
    }
    if (seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    const named = Array.isArray(entry.providers) ? entry.providers : [];
    const providers = [...new Set(named.filter((key): key is string => typeof key === 'string' && allowed.has(key)))].slice(
      0,
      AI_MAX_PROVIDERS_PER_SEARCH
    );
    plan.push({ text, providers });
  }
  return plan;
}

/** The groups of several searches as one list: a record found twice is listed once, the best total is kept. */
export function mergeGroups(rounds: readonly (readonly SearchGroup[])[], perGroup: number): SearchGroup[] {
  const merged = new Map<string, SearchGroup>();
  for (const group of rounds.flat()) {
    const have = merged.get(group.provider);
    if (!have) {
      merged.set(group.provider, { ...group, hits: [...group.hits] });
      continue;
    }
    const ids = new Set(have.hits.map((hit) => hit.id));
    have.hits.push(...group.hits.filter((hit) => !ids.has(hit.id)));
    have.total = Math.max(have.total, group.total);
  }
  return [...merged.values()].map((group) => ({ ...group, hits: group.hits.slice(0, perGroup) }));
}

function resultLines(groups: readonly SearchGroup[]): string {
  const counts = groups.map((g) => `${g.entity_label} (${g.portal_name}): ${g.total} found`);
  const hits = groups
    .flatMap((g) => g.hits.map((hit) => `- ${g.entity_label}: ${hit.title}${hit.subtitle ? ` — ${hit.subtitle}` : ''}`))
    .slice(0, AI_SUMMARY_HITS);
  return [...counts, ...hits].join('\n');
}

/**
 * The written answer, or null. It is an extra: when AI is off, over its limit
 * or the model's answer is unusable, the person still has every result, and the
 * reason is logged rather than thrown.
 */
export async function writeSummary(question: string, groups: readonly SearchGroup[]): Promise<string | null> {
  if (groups.length === 0) return null;
  const prompt = await resolvePrompt('search.global_summary', { question, results: resultLines(groups) });
  const res = await openaiChat({
    task: AI_SUMMARY_TASK,
    detail: 'summary',
    model: prompt.model,
    temperature: 0.2,
    json: true,
    messages: [{ role: 'system', content: prompt.content }],
  });
  if (!res.ok) {
    logs.server.warn('globalSearch', 'summaryUnavailable', { code: res.code });
    return null;
  }
  try {
    const summary = jsonObject(res.content).summary;
    return typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 600) : null;
  } catch {
    logs.server.warn('globalSearch', 'summaryInvalid', {});
    return null;
  }
}

/**
 * Asks the header search a question in plain words. The model only plans (what
 * to look for, in which kinds of record); the searches that follow are the same
 * ones the plain box runs, as the person, so this can never show more.
 */
export async function askGlobalSearchAi(request: AiSearchRequest): Promise<AiSearchPayload> {
  const question = cleanQuestion(request.question);
  const roleKeys = await effectiveRoleKeys(request.user.id);
  const providers = providersFor(roleKeys, {});
  const empty: AiSearchPayload = { question, interpreted: [], summary: null, groups: [], searched: providers.length, skipped: 0, failed: 0 };
  if (providers.length === 0) return empty;

  const prompt = await resolvePrompt('search.global_plan', { catalogue: catalogueLines(providers) });
  const res = await openaiChat({
    task: AI_PLAN_TASK,
    detail: 'plan',
    model: prompt.model,
    temperature: 0,
    json: true,
    messages: [
      { role: 'system', content: prompt.content },
      { role: 'user', content: question },
    ],
  });
  if (!res.ok) throw openAiGraphQLError(res);
  const plan = parsePlan(res.content, new Set(providers.map((p) => p.key)));
  if (plan.length === 0) return empty;

  const rounds = [];
  for (const step of plan) {
    rounds.push(
      await searchEverywhere({
        caller: request.caller,
        user: request.user,
        text: step.text,
        perGroup: request.perGroup,
        providers: step.providers,
      })
    );
  }
  const groups = mergeGroups(
    rounds.map((round) => round.groups),
    request.perGroup
  );
  return {
    question,
    interpreted: plan.map((step) => step.text),
    summary: await writeSummary(question, groups),
    groups,
    searched: Math.max(...rounds.map((round) => round.searched)),
    skipped: Math.max(...rounds.map((round) => round.skipped)),
    failed: Math.max(...rounds.map((round) => round.failed)),
  };
}
