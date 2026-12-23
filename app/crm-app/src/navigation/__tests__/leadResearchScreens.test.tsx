import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import { fallbackT } from '@/i18n/fallback';
import { leadResearchScreens } from '../leadResearchScreens';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));

/** CRM › Lead Research pages are on the stack, titled as in the portal. */

interface ScreenProps {
  name: string;
  component: unknown;
  getId?: (args: { params: { id: string } }) => string;
  options: { title: string };
}

describe('leadResearchScreens', () => {
  const screens = (): ScreenProps[] => {
    const group = leadResearchScreens(fallbackT) as ReactElement<{ children: ReactNode }>;
    return Children.toArray(group.props.children)
      .filter((child): child is ReactElement<ScreenProps> => isValidElement(child))
      .map((child) => child.props);
  };

  it('registers the searches, a candidate and finding new leads, titled as in the portal', () => {
    expect(screens().map((s) => [s.name, s.options.title])).toEqual([
      ['LeadResearch', fallbackT('shell.nav.leadResearch')],
      ['Candidate', ''],
      ['LeadDiscovery', fallbackT('crm.leadResearch.discoverTitle')],
    ]);
    for (const s of screens()) expect(typeof s.component).toBe('function');
  });

  it('opens a new page per candidate', () => {
    const candidate = screens().find((s) => s.name === 'Candidate');
    expect(candidate?.getId?.({ params: { id: 'c9' } })).toBe('c9');
  });
});
