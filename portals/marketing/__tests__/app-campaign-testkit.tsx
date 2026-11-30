import { fireEvent, screen, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { audienceCheckMock, campaignListsMock, campaignSettingsMock, makeAudienceCheck } from './mocks';

/** The wizards of a notification, a popup and a status, as somebody walks through them. */

/** Long enough for the pause the audience check waits out before it asks. */
export const SLOW = { timeout: 5_000 };

/** Every active account, all of whom can be reached. */
export const everybody = makeAudienceCheck({
  total: 600,
  reachable: 600,
  skips: [],
  accounts: 600,
  push: [
    { device: 'WEB', count: 100 },
    { device: 'ANDROID', count: 300 },
    { device: 'IOS', count: 150 },
  ],
  without_push: 50,
});

/** What every one of them reads. */
export const base = (check: MockedResponse = audienceCheckMock(everybody), settings: MockedResponse = campaignSettingsMock()): MockedResponse[] => [campaignListsMock(), settings, check];

export const onStep = (step: string) => screen.findByTestId(`campaign-step-${step}`, undefined, SLOW);
export const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
export const type = (name: RegExp | string, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
export const device = (name: string) => screen.getByRole('button', { name });

export const pickAudience = async (name: RegExp | string = 'Every active Duncit account') => {
  fireEvent.mouseDown(await screen.findByRole('combobox', { name: /^Audience/ }, SLOW));
  fireEvent.click(await screen.findByRole('option', { name }));
  await screen.findByTestId('check-sentence', undefined, SLOW);
};

/** From a blank wizard to its content. */
export const toContent = async (name: string) => {
  await pickAudience();
  press('Next');
  await onStep('details');
  type(/Campaign name/, name);
  press('Next');
  await onStep('content');
};

/** Answers the last question before it goes. */
export const confirm = async (name: string) => fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));
