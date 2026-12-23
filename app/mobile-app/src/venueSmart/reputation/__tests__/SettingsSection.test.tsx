import { act, fireEvent, screen } from '@testing-library/react-native';
import { logs } from '@duncit/logs';

import { VenueReplyStyle } from '@/generated/graphql/graphql';
import { renderWithProviders } from '@/utils/test-utils';

import { answerFrom } from '../../cameras/__fixtures__/cameras';
import { SETTINGS } from '../__fixtures__/reputation';
import { VenueSmartReputationSaveSettingsDocument } from '../mutations';
import { VenueSmartReputationSettingsDocument } from '../queries';
import { SettingsSection } from '../settings/SettingsSection';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => undefined }));

const serve = (settings: unknown, save: unknown = new Error('not asked')) =>
  mockRequest.mockImplementation(
    answerFrom(
      new Map<unknown, unknown>([
        [VenueSmartReputationSettingsDocument, settings],
        [VenueSmartReputationSaveSettingsDocument, save],
      ]),
    ),
  );
const render = () => renderWithProviders(<SettingsSection venueId="v1" />);
const press = async (testID: string) => {
  const target = screen.getByTestId(testID);
  await act(async () => {
    fireEvent.press(target);
  });
};
const saved = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartReputationSaveSettingsDocument);

beforeEach(() => {
  mockRequest.mockReset();
  jest.spyOn(logs.mobileApp, 'warn').mockImplementation(() => undefined);
});

describe('Reputation settings', () => {
  it('fills the form with what is saved', async () => {
    serve({ venueReputationSettings: SETTINGS });
    render();
    expect((await screen.findByTestId('field-google_place_id')).props.value).toBe(
      SETTINGS.google_place_id,
    );
    expect(screen.getByTestId('field-brand_voice').props.value).toBe('Warm and brief');
    expect(screen.getByTestId('reputation-settings-ai-switch').props.value).toBe(true);
    expect(screen.getByTestId('reputation-settings-complaints-switch').props.value).toBe(true);
    expect(
      screen.getByTestId(`reputation-settings-style-${VenueReplyStyle.Friendly}`).props[
        'aria-checked'
      ],
    ).toBe(true);
  });

  it('saves every change, trimmed, and says it is saved', async () => {
    const next = {
      google_place_id: 'ChIJ_new_place_1234',
      ai_enabled: false,
      brand_voice: 'Short and kind',
      reply_style: VenueReplyStyle.Concise,
      complaints_enabled: false,
    };
    serve({ venueReputationSettings: SETTINGS }, { saveVenueReputationSettings: next });
    render();
    fireEvent.changeText(
      await screen.findByTestId('field-google_place_id'),
      ' ChIJ_new_place_1234 ',
    );
    fireEvent(screen.getByTestId('reputation-settings-ai-switch'), 'valueChange', false);
    fireEvent.changeText(screen.getByTestId('field-brand_voice'), 'Short and kind ');
    fireEvent.press(screen.getByTestId(`reputation-settings-style-${VenueReplyStyle.Concise}`));
    fireEvent(screen.getByTestId('reputation-settings-complaints-switch'), 'valueChange', false);
    await press('reputation-settings-save');
    expect(mockRequest).toHaveBeenCalledWith(
      VenueSmartReputationSaveSettingsDocument,
      { venue_id: 'v1', input: next },
      { auth: true },
    );
    expect(screen.getByTestId('reputation-settings-done')).toHaveTextContent('Saved');
    expect(screen.getByTestId('reputation-settings-ai-switch').props.value).toBe(false);
  });

  it('refuses a brand voice over 300 characters', async () => {
    serve({ venueReputationSettings: SETTINGS });
    render();
    fireEvent.changeText(await screen.findByTestId('field-brand_voice'), 'v'.repeat(301));
    await press('reputation-settings-save');
    expect(screen.getByTestId('brand_voice-error')).toHaveTextContent(
      'Keep it under 300 characters',
    );
    expect(saved()).toHaveLength(0);
  });

  it('shows the server’s reason when saving fails, and says nothing is saved', async () => {
    serve(
      { venueReputationSettings: SETTINGS },
      new Error('Paste the Google place id exactly as Google shows it'),
    );
    render();
    await screen.findByTestId('reputation-settings-save');
    await press('reputation-settings-save');
    expect(screen.getByTestId('reputation-settings-error')).toHaveTextContent(
      'Paste the Google place id exactly as Google shows it',
    );
    expect(screen.queryByTestId('reputation-settings-done')).toBeNull();
  });

  it('offers Retry when the settings could not load', async () => {
    serve(new Error('Network request failed'));
    render();
    const retry = await screen.findByTestId('reputation-settings-retry');
    serve({ venueReputationSettings: SETTINGS });
    fireEvent.press(retry);
    expect(await screen.findByTestId('field-google_place_id')).toBeTruthy();
  });
});
