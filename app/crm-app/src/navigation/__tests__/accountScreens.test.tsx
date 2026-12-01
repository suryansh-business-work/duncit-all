import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import { fallbackT } from '@/i18n/fallback';
import { accountScreens } from '../accountScreens';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));

/** The portal header's pages are on the stack, titled as in the portal. */

interface ScreenProps {
  name: string;
  component: unknown;
  getId?: (args: { params: { bot: string } }) => string;
  options: { title: string };
}

const screens = (): ScreenProps[] => {
  const group = accountScreens(fallbackT) as ReactElement<{ children: ReactNode }>;
  return Children.toArray(group.props.children)
    .filter((child): child is ReactElement<ScreenProps> => isValidElement(child))
    .map((child) => child.props);
};

describe('accountScreens', () => {
  it('registers each screen once, with its component and the portal’s title', () => {
    expect(screens().map((screen) => [screen.name, screen.options.title])).toEqual([
      ['Profile', 'Your profile'],
      ['Agent', 'Agent'],
      ['AskBots', 'Ask Bot'],
      ['AskBot', 'Ask Bot'],
    ]);
    for (const screen of screens()) expect(typeof screen.component).toBe('function');
  });

  it('opens a new page per bot, so one conversation never shows in another', () => {
    const bot = screens().find((screen) => screen.name === 'AskBot');
    expect(bot?.getId?.({ params: { bot: 'navigation' } })).toBe('navigation');
  });
});
