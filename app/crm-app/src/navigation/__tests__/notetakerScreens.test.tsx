import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import { fallbackT } from '@/i18n/fallback';
import { notetakerScreens } from '../notetakerScreens';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));

/** CRM › Note Taker pages are on the stack, titled as in the portal. */

interface ScreenProps {
  name: string;
  component: unknown;
  getId?: (args: { params: { id: string } }) => string;
  options: { title: string };
}

describe('notetakerScreens', () => {
  const screens = (): ScreenProps[] => {
    const group = notetakerScreens(fallbackT) as ReactElement<{ children: ReactNode }>;
    return Children.toArray(group.props.children)
      .filter((child): child is ReactElement<ScreenProps> => isValidElement(child))
      .map((child) => child.props);
  };

  it('registers the list, Send note taker and a meeting, titled as in the portal', () => {
    expect(screens().map((s) => [s.name, s.options.title])).toEqual([
      ['Notetaker', 'CRM Note Taker'],
      ['NotetakerSchedule', fallbackT('notetaker.schedule.title')],
      ['NotetakerMeeting', ''],
    ]);
    for (const s of screens()) expect(typeof s.component).toBe('function');
  });

  it('opens a new page per meeting', () => {
    const meeting = screens().find((s) => s.name === 'NotetakerMeeting');
    expect(meeting?.getId?.({ params: { id: 'm7' } })).toBe('m7');
  });
});
