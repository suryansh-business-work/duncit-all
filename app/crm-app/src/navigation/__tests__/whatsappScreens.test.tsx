import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import { fallbackT } from '@/i18n/fallback';
import { whatsappScreens } from '../whatsappScreens';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));

/** Every WhatsApp screen is on the stack, titled, and a new page for another lead or bulk send. */

interface ScreenProps {
  name: string;
  component: unknown;
  getId?: (args: { params: Record<string, unknown> }) => string;
  options: { title: string };
}

const screens = (): ScreenProps[] => {
  const group = whatsappScreens(fallbackT) as ReactElement<{ children: ReactNode }>;
  return Children.toArray(group.props.children)
    .filter((child): child is ReactElement<ScreenProps> => isValidElement(child))
    .map((child) => child.props);
};

describe('whatsappScreens', () => {
  it('registers each screen once, with its component', () => {
    const names = screens().map((screen) => screen.name);
    expect(names).toEqual([
      'WhatsAppGenerator',
      'WaContact',
      'WaSafety',
      'WaLogs',
      'WaGroups',
      'WaGroup',
      'WaGroupCreate',
      'UserLeads',
      'UserLeadDetail',
      'UserLeadEditor',
      'WaBulkSend',
      'WaBroadcast',
    ]);
    for (const screen of screens()) expect(typeof screen.component).toBe('function');
  });

  it('opens a new page per person, lead and bulk send, so none is reused', () => {
    const withId = screens().filter((screen) => screen.getId && screen.name !== 'WaGroup');
    expect(withId.map((screen) => screen.name)).toEqual([
      'WaContact',
      'UserLeadDetail',
      'WaBroadcast',
    ]);
    for (const screen of withId) expect(screen.getId?.({ params: { id: 'x1' } })).toBe('x1');
  });

  it('opens a new page per group of each linked number', () => {
    const group = screens().find((screen) => screen.name === 'WaGroup');
    expect(group?.getId?.({ params: { accountKey: 'b2', group: { group_jid: 'g@g.us' } } })).toBe(
      'b2:g@g.us',
    );
  });

  it('says the same titles as the portal', () => {
    const title = (name: string) => screens().find((s) => s.name === name)?.options.title;
    expect(title('WaSafety')).toBe('Sending limits');
    expect(title('WaLogs')).toBe('Gateway logs');
    expect(title('WaBroadcast')).toBe('Bulk send');
    expect(title('WaGroups')).toBe('WhatsApp Groups');
    expect(title('WaGroupCreate')).toBe('New group');
  });
});
