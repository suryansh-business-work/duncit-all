import type { useTranslation } from '@duncit/app-settings';
import type { StatusColorMap } from '@duncit/ui';
import type { AppRow } from './queries';

export type Translate = ReturnType<typeof useTranslation>['t'];

export const HOOKS = ['answer', 'hangup', 'fallback'] as const;
export type HookName = (typeof HOOKS)[number];

/** The purpose whose application answers with the AI agent's audio stream. */
export const AI_PURPOSE = 'ai_calls';

/** CRM calls, then the support line, then AI calls; custom applications after them. */
const PURPOSE_ORDER = ['crm_calls', 'inbound_support', AI_PURPOSE];

const rank = (purpose: string) => {
  const at = PURPOSE_ORDER.indexOf(purpose);
  return at === -1 ? PURPOSE_ORDER.length : at;
};

export const sortApps = (apps: readonly AppRow[]): AppRow[] => [...apps].sort((a, b) => rank(a.purpose) - rank(b.purpose));

/** A saved application keeps its id; a purpose not saved yet is keyed by its purpose. */
export const appKey = (app: Pick<AppRow, 'id' | 'purpose'>) => app.id ?? `new-${app.purpose}`;

export const SYNC_COLORS: StatusColorMap = { never_synced: 'default', in_sync: 'success', drift: 'warning', error: 'error' };

export function syncLabel(status: string, t: Translate): string {
  switch (status) {
    case 'in_sync':
      return t('tech.environment.vobiz.sync.inSync');
    case 'drift':
      return t('tech.environment.vobiz.sync.drift');
    case 'error':
      return t('tech.environment.vobiz.sync.error');
    default:
      return t('tech.environment.vobiz.sync.neverSynced');
  }
}

export function hookLabel(hook: HookName, t: Translate): string {
  if (hook === 'answer') return t('tech.environment.vobiz.hook.answer');
  if (hook === 'hangup') return t('tech.environment.vobiz.hook.hangup');
  return t('tech.environment.vobiz.hook.fallback');
}

/** The URL this server would give Vobiz without an Override: its base URL plus the route. */
export function computedUrl(baseUrl: string, path: string | null | undefined): string {
  if (!path) return '';
  return `${baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl}${path}`;
}

/** A pushed application: it exists on Vobiz, so a number can be pointed at it. */
export const isPushed = (app: AppRow): app is AppRow & { id: string; remote_app_id: string } => Boolean(app.id && app.remote_app_id);
