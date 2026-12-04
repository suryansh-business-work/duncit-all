import type { WebsiteExperienceConflict, WebsiteExperienceIssue } from '@duncit/gql-types';
import { firstGraphQLError } from '@duncit/utils';
import { asText } from './registry';

/** What the server says when it refuses, as the pages act on it. */

export const VERSION_CONFLICT = 'VERSION_CONFLICT';
export const CONFLICTS = 'CONFLICTS';
export const BAD_USER_INPUT = 'BAD_USER_INPUT';

export const errorCode = (error: unknown): string => asText(firstGraphQLError(error)?.extensions?.code);

const listOf = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

/** Every mistake it found, and where. */
export const issuesOf = (error: unknown): WebsiteExperienceIssue[] => listOf<WebsiteExperienceIssue>(firstGraphQLError(error)?.extensions?.issues);

/** What it would meet on the websites. */
export const conflictsOf = (error: unknown): WebsiteExperienceConflict[] => listOf<WebsiteExperienceConflict>(firstGraphQLError(error)?.extensions?.conflicts);

export const isBlocked = (conflicts: readonly Pick<WebsiteExperienceConflict, 'severity'>[]): boolean => conflicts.some(({ severity }) => severity === 'BLOCKING');

/** The server's path of a value, as the form names it: `components[0].values.heading` is `components.0.values.heading`, and a page of a list is the list. */
export function formPath(path: string): string {
  const dotted = path.replaceAll('[', '.').replaceAll(']', '');
  const parts = dotted.split('.');
  const last = parts.findIndex((part) => part === 'pages' || part === 'exclude_pages');
  return last === -1 ? dotted : parts.slice(0, last + 1).join('.');
}

export const STEP_KEYS = ['basics', 'placement', 'content', 'rules', 'schedule', 'review'] as const;
export type StepKey = (typeof STEP_KEYS)[number];

const TOP_STEP: Readonly<Record<string, StepKey>> = {
  components: 'placement',
  pages: 'placement',
  exclude_pages: 'placement',
  variants: 'content',
  // A campaign's goal is met by what its content holds, so that is where it is put right.
  goal: 'content',
  starts_at: 'schedule',
  ends_at: 'schedule',
  timezone: 'schedule',
  recurrence: 'schedule',
  windows: 'schedule',
};

const COMPONENT_STEP: Readonly<Record<string, StepKey>> = {
  values: 'content',
  site_overrides: 'content',
  placement: 'placement',
  pages: 'placement',
  exclude_pages: 'placement',
  id: 'placement',
};

/** The step a value stands on. */
export function stepOf(path: string): StepKey {
  const [top, index, part] = formPath(path).split('.');
  if (top === 'components' && index && part) return COMPONENT_STEP[part] ?? 'rules';
  return TOP_STEP[top] ?? 'basics';
}
