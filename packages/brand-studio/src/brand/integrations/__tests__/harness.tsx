import type { ReactElement } from 'react';
import { renderWithProviders } from '../../../../__tests__/render';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '../../../../__tests__/scripted-link';

export { connection, integrationStatus } from '../../../../__tests__/brand-fixtures';

/** Mounts a tree under the portal providers with the named operations answered. */
export function mountIntegrations(ui: ReactElement, answers: Record<string, ScriptedAnswer>, sent: SentOperation[] = []) {
  return renderWithProviders(ui, { route: '/ecomm-brand/integrations', link: scriptedLink(answers, sent) });
}
