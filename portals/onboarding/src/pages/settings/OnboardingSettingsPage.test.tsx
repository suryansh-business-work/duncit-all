import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import { PUBLIC_FEATURE_FLAGS } from '@duncit/app-settings';
import OnboardingSettingsPage from './OnboardingSettingsPage';
import {
  ONBOARDING_INTRO_SETTINGS,
  UPDATE_ONBOARDING_INTRO_SETTINGS,
  type OnboardingIntroSettingsValues,
} from './onboarding-intro-settings';

// The rich-text editor is a contenteditable toolbar jsdom cannot drive; a
// textarea with the same value/onChange contract stands in for it.
vi.mock('@duncit/rich-text', () => ({
  DuncitRichTextInput: ({
    value,
    onChange,
    ariaLabel,
  }: {
    value: string;
    onChange: (html: string, text: string) => void;
    ariaLabel?: string;
  }) => (
    <textarea aria-label={ariaLabel} value={value} onChange={(e) => onChange(e.target.value, e.target.value)} />
  ),
}));

const dialogsMock = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: dialogsMock.notifySuccess,
  notifyError: dialogsMock.notifyError,
}));

const saved: OnboardingIntroSettingsValues = {
  host_intro_html: '<p>Host with Duncit</p>',
  venue_intro_html: '',
  ecomm_intro_html: '',
  club_admin_intro_html: '<p>Run a club</p>',
  social_handles: { website_url: 'https://duncit.com' },
};
const edited: OnboardingIntroSettingsValues = { ...saved, venue_intro_html: '<p>List your venue</p>' };

// Server shape: the nested handles object carries its own typename, which the
// form must not send back in the mutation input.
const asIntro = (values: OnboardingIntroSettingsValues) => ({
  __typename: 'OnboardingIntro',
  ...values,
  social_handles: { __typename: 'OnboardingSocialHandles', ...values.social_handles },
});

const introMock = (opts: { failWith?: string } = {}): MockedResponse => ({
  request: { query: ONBOARDING_INTRO_SETTINGS },
  ...(opts.failWith
    ? { result: { errors: [new GraphQLError(opts.failWith)] } }
    : { result: { data: { onboardingIntro: asIntro(saved) } } }),
});

const updateMock = (opts: { failWith?: string; delay?: number } = {}): MockedResponse => ({
  request: { query: UPDATE_ONBOARDING_INTRO_SETTINGS, variables: { input: edited } },
  ...(opts.failWith
    ? { result: { errors: [new GraphQLError(opts.failWith)] } }
    : { result: { data: { updateOnboardingIntro: asIntro(edited) } } }),
  ...(opts.delay ? { delay: opts.delay } : {}),
});

const flagMock = (productVisible: boolean): MockedResponse => ({
  request: { query: PUBLIC_FEATURE_FLAGS },
  result: {
    data: {
      publicFeatureFlags: [{ __typename: 'PublicFeatureFlag', key: 'is_product_visible', enabled: productVisible }],
    },
  },
});

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <OnboardingSettingsPage />
    </MockedProvider>,
  );

const editVenueIntro = async () => {
  const venue = await screen.findByLabelText('Venue intro');
  fireEvent.change(venue, { target: { value: edited.venue_intro_html } });
};

afterEach(() => {
  vi.clearAllMocks();
});

describe('OnboardingSettingsPage', () => {
  it('loads each flow’s intro and only offers Save once something changes', async () => {
    renderPage([introMock()]);
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(await screen.findByLabelText('Host intro')).toHaveValue('<p>Host with Duncit</p>');
    expect(screen.getByLabelText('Club Admin intro')).toHaveValue('<p>Run a club</p>');
    expect(screen.getByRole('textbox', { name: 'Duncit Website' })).toHaveValue('https://duncit.com');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();

    await editVenueIntro();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('saves the intros and says so', async () => {
    // A long enough request that the in-flight state outlives a slow CI tick.
    renderPage([introMock(), updateMock({ delay: 400 })]);
    await editVenueIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // Find and assert in ONE retried step: a find that resolves and a separate
    // assertion can straddle the response, by which time the label is "Save" again.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled());
    await waitFor(
      () => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('Onboarding intro saved.'),
      { timeout: 4000 },
    );
  });

  it('shows a failed save on the page and in a toast', async () => {
    renderPage([introMock(), updateMock({ failWith: 'Intro too long' })]);
    await editVenueIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Intro too long')).toBeInTheDocument();
    expect(dialogsMock.notifyError).toHaveBeenCalledWith('Intro too long');
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('shows why the intros could not be loaded', async () => {
    renderPage([introMock({ failWith: 'Not allowed' })]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Not allowed');
  });

  it('draws the Product intro only while products are visible', async () => {
    renderPage([introMock(), flagMock(true)]);

    expect(await screen.findByLabelText('Product intro')).toHaveValue('');
    expect(screen.getByLabelText('Host intro')).toBeInTheDocument();
  });

  it('hides the Product intro while products are off, but its stored copy still rides along on a save', async () => {
    const withProductCopy = { ...saved, ecomm_intro_html: '<p>List a product</p>' };
    const sent = { ...withProductCopy, venue_intro_html: edited.venue_intro_html };
    renderPage([
      {
        request: { query: ONBOARDING_INTRO_SETTINGS },
        result: { data: { onboardingIntro: asIntro(withProductCopy) } },
      },
      flagMock(false),
      {
        request: { query: UPDATE_ONBOARDING_INTRO_SETTINGS, variables: { input: sent } },
        result: { data: { updateOnboardingIntro: asIntro(sent) } },
      },
    ]);
    await editVenueIntro();
    expect(screen.queryByLabelText('Product intro')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    // The mutation only answers when the hidden Product intro is still in the input.
    await waitFor(() => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('Onboarding intro saved.'));
  });

  it('sets only the website here and says where the network profiles are kept now', async () => {
    renderPage([introMock()]);

    expect(await screen.findByRole('textbox', { name: 'Duncit Website' })).toHaveValue('https://duncit.com');
    expect(screen.getByTestId('social-profiles-moved')).toHaveTextContent('Marketing › Social Accounts › Profile Links');
    expect(screen.queryByRole('textbox', { name: 'X' })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Instagram' })).not.toBeInTheDocument();
  });

  it('refuses a website link that is not an http(s) address, naming the problem, and sends nothing', async () => {
    renderPage([introMock(), updateMock()]);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Duncit Website' }), { target: { value: 'ftp://files.example/duncit' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Enter a full link starting with https://')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Duncit Website' })).toHaveAttribute('aria-invalid', 'true');
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });
});
