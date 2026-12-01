import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import type { MockedResponse } from '@apollo/client/testing';
import { MARKETING_SOCIAL_GUIDE_BUNDLE, flattenCatalogue, useTranslation } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';

const mocks = vi.hoisted(() => ({ notify: vi.fn(), copyToClipboard: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notify: mocks.notify,
}));
vi.mock('@duncit/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/utils')>()),
  copyToClipboard: mocks.copyToClipboard,
}));

import PlatformCard from '../../src/pages/social-accounts-page/accounts/PlatformCard';
import { PLATFORMS } from '../../src/pages/social-accounts-page/copy';
import type { SocialPlatform } from '../../src/pages/social-accounts-page/queries';
import { GUIDE_RULES, GUIDE_STEPS, guideNeeds } from '../../src/pages/social-accounts-page/setup-guide/guide-copy';
import { buildSetupPrompt } from '../../src/pages/social-accounts-page/setup-guide/guide-prompt';
import SetupGuide from '../../src/pages/social-accounts-page/setup-guide/SetupGuide';
import { SOCIAL_SETUP_GUIDE, type SocialSetupGuide } from '../../src/pages/social-accounts-page/setup-guide/setupGuide.queries';

const ENGLISH = flattenCatalogue(MARKETING_SOCIAL_GUIDE_BUNDLE);
const ORIGIN = 'https://marketing.duncit.test';

const makeGuide = (over: Partial<SocialSetupGuide> = {}): SocialSetupGuide => ({
  provider: 'THREADS',
  category: 'SOCIAL_THREADS',
  app_label: 'Threads app',
  console_url: 'https://console.test/apps',
  docs_url: 'https://docs.test/threads',
  callback_url: 'https://server.duncit.test/social/callback',
  permissions: ['threads_basic', 'threads_content_publish'],
  fields: [
    { label: 'Threads App ID', required: true, secret: false },
    { label: 'Threads App Secret', required: true, secret: true },
    { label: 'Webhook verify token', required: false, secret: true },
    { label: 'Threads API Version', required: false, secret: false },
  ],
  webhook: null,
  website_url: 'https://duncit.test',
  privacy_url: 'https://duncit.test/privacy',
  terms_url: 'https://duncit.test/terms',
  ...over,
});

const META_WEBHOOK: SocialSetupGuide['webhook'] = {
  callback_url: 'https://server.duncit.test/social/webhook',
  objects: [
    { object: 'instagram', fields: ['messages', 'comments'] },
    { object: 'page', fields: ['messages', 'feed'] },
  ],
};

const request = (provider: SocialSetupGuide['provider']) => ({ query: SOCIAL_SETUP_GUIDE, variables: { provider } });

const guideMock = (guide: SocialSetupGuide): MockedResponse => ({
  request: request(guide.provider),
  result: {
    data: {
      socialSetupGuide: {
        __typename: 'SocialSetupGuide',
        ...guide,
        fields: guide.fields.map((field) => ({ __typename: 'SocialSetupField', ...field })),
        webhook: guide.webhook && {
          __typename: 'SocialSetupWebhook',
          callback_url: guide.webhook.callback_url,
          objects: guide.webhook.objects.map((row) => ({ __typename: 'SocialSetupWebhookObject', ...row })),
        },
      },
    },
  },
});
const refusedMock = (message: string): MockedResponse => ({ request: request('THREADS'), result: { errors: [new GraphQLError(message)] } });

/** The prompt as the drawer builds it, through the real translator. */
function promptFor(platform: SocialPlatform, guide: SocialSetupGuide): string {
  let built = '';
  function Probe() {
    const { t } = useTranslation();
    built = buildSetupPrompt({ t, platform, guide, origin: ORIGIN });
    return null;
  }
  renderWithProviders(<Probe />);
  return built;
}

afterEach(() => vi.clearAllMocks());

describe('the setup prompt', () => {
  it('fills in the exact addresses, permissions and form fields the server sent, on this console’s own address', () => {
    const prompt = promptFor('THREADS', makeGuide());
    expect(prompt).toContain('Set up Threads for Duncit from start to finish');
    expect(prompt).toContain('- Developer console: https://console.test/apps');
    expect(prompt).toContain('- Official guide: https://docs.test/threads');
    expect(prompt).toContain(`${ORIGIN}/settings/integrations?selectedtab=SOCIAL_THREADS`);
    expect(prompt).toContain(`(where accounts are connected): ${ORIGIN}/settings/social-accounts\n`);
    expect(prompt).toContain('- OAuth redirect (callback) URL: https://server.duncit.test/social/callback\n');
    expect(prompt).toContain('- App domain: server.duncit.test\n');
    expect(prompt).toContain('- Permissions: threads_basic, threads_content_publish\n');
    expect(prompt).toContain(
      '- Fields of the “Threads app” form in Duncit: Threads App ID (required), Threads App Secret (required, secret), Webhook verify token (secret), Threads API Version\n',
    );
    expect(prompt).toContain('- Privacy policy: https://duncit.test/privacy\n- Terms: https://duncit.test/terms\n');
  });

  it('leaves out what a network does not have: the webhook, the docs link, an app domain that cannot be read', () => {
    const prompt = promptFor('X', makeGuide({ docs_url: null, callback_url: 'not a url' }));
    expect(prompt).not.toContain('Official guide:');
    expect(prompt).not.toContain('App domain:');
    expect(prompt).not.toContain('Webhook callback URL:');
    expect(prompt).not.toContain('Duncit Webhooks:');
  });

  it('names the webhook, its fields and the tab that registers it for a Meta app', () => {
    const prompt = promptFor('INSTAGRAM', makeGuide({ webhook: META_WEBHOOK }));
    expect(prompt).toContain('- Webhook callback URL: https://server.duncit.test/social/webhook');
    expect(prompt).toContain('- Webhook fields for instagram: messages, comments');
    expect(prompt).toContain('- Webhook fields for page: messages, feed');
    expect(prompt).toContain(`- Duncit Webhooks: ${ORIGIN}/settings/social-accounts?selectedtab=webhooks`);
  });

  it.each(PLATFORMS)('%s has its own numbered steps, every rule, and no unfilled placeholder or bare key', (platform) => {
    const prompt = promptFor(platform, makeGuide({ webhook: META_WEBHOOK }));
    GUIDE_STEPS[platform].forEach((key, index) => {
      expect(ENGLISH[key], key).toBeTruthy();
      expect(prompt).toContain(`\n${index + 1}. ${ENGLISH[key].split('{')[0]}`);
    });
    GUIDE_RULES.forEach((key) => expect(prompt).toContain(`- ${ENGLISH[key]}`));
    expect(prompt).not.toMatch(/\{\w+\}/);
    expect(prompt).not.toContain('marketing.social');
  });

  it('is a different prompt for every network', () => {
    const steps = PLATFORMS.map((platform) => GUIDE_STEPS[platform].join('|'));
    expect(new Set(steps).size).toBe(PLATFORMS.length);
  });

  it('saves and tests the keys before it connects an account, and connects before it checks', () => {
    for (const platform of PLATFORMS) {
      const at = (name: string) => GUIDE_STEPS[platform].findIndex((key) => key.endsWith(`.${name}`));
      const saved = Math.max(at('save'), at('metaSave'));
      expect(at('unlock')).toBe(0);
      expect(saved).toBeGreaterThan(0);
      expect(at('test')).toBeGreaterThan(saved);
      expect(at('connect')).toBeGreaterThan(at('test'));
      expect(at('verify')).toBe(at('connect') + 1);
    }
  });

  it('keeps sign-in, secrets, money and submissions with the person, whatever the network', () => {
    const prompt = promptFor('LINKEDIN', makeGuide());
    expect(prompt).toContain('Sign-in, passwords, two-step codes, the Duncit access code, CAPTCHAs');
    expect(prompt).toContain('Never write a secret in this chat, a file, a note or a screenshot.');
    expect(prompt).toContain('Never reset or regenerate a secret that already exists without my yes');
    expect(prompt).toContain('Never pay, add a card, accept terms, submit a review or verification');
  });
});

describe('the Setup guide sidebar', () => {
  it('sits at the foot of every platform card and reads nothing until it is opened', () => {
    renderWithProviders(
      <PlatformCard
        platform="THREADS"
        options={[]}
        appsByProvider={new Map()}
        accounts={[]}
        onConnect={vi.fn()}
        onSync={vi.fn()}
        onSetOwner={vi.fn()}
        onDisconnect={vi.fn()}
      />,
    );
    const button = within(screen.getByTestId('social-provider-threads')).getByRole('button', { name: 'Setup guide for Threads' });
    expect(button).toHaveTextContent('Setup guide');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens with how to use it, what to have ready, the links and the prompt, and closes', async () => {
    renderWithProviders(<SetupGuide platform="THREADS" />, { mocks: [guideMock(makeGuide())] });
    fireEvent.click(screen.getByTestId('social-guide-open-threads'));
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    const body = await screen.findByTestId('social-guide-threads');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set up Threads with Claude Cowork' })).toBeInTheDocument();
    expect(within(body).getByText('Copy the prompt below.')).toBeInTheDocument();
    guideNeeds('THREADS').forEach((key) => expect(within(body).getByText(ENGLISH[key])).toBeInTheDocument());
    expect(screen.getByTestId('social-guide-console')).toHaveAttribute('href', 'https://console.test/apps');
    expect(screen.getByTestId('social-guide-console')).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByTestId('social-guide-integrations')).toHaveAttribute('href', '/settings/integrations?selectedtab=SOCIAL_THREADS');
    expect(screen.getByTestId('social-guide-prompt')).toHaveTextContent('Set up Threads for Duncit from start to finish');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('social-guide-threads')).not.toBeInTheDocument());
  });

  it('asks for the platform’s own app', async () => {
    renderWithProviders(<SetupGuide platform="INSTAGRAM" />, {
      mocks: [guideMock(makeGuide({ provider: 'INSTAGRAM', category: 'SOCIAL_INSTAGRAM', webhook: META_WEBHOOK }))],
    });
    fireEvent.click(screen.getByTestId('social-guide-open-instagram'));
    expect(await screen.findByTestId('social-guide-prompt')).toHaveTextContent('Webhook fields for page: messages, feed');
  });

  it('copies the whole prompt it shows and says so', async () => {
    mocks.copyToClipboard.mockResolvedValue(true);
    renderWithProviders(<SetupGuide platform="THREADS" />, { mocks: [guideMock(makeGuide())] });
    fireEvent.click(screen.getByTestId('social-guide-open-threads'));
    fireEvent.click(await screen.findByTestId('social-guide-copy'));
    await waitFor(() => expect(mocks.notify).toHaveBeenCalledWith('Prompt copied. Paste it into Claude Cowork.', 'success'));
    const copied: string = mocks.copyToClipboard.mock.calls[0][0];
    expect(screen.getByTestId('social-guide-prompt').textContent).toBe(copied);
    expect(copied).toContain(`${globalThis.location.origin}/settings/social-accounts`);
  });

  it('never claims a copy the clipboard refused', async () => {
    mocks.copyToClipboard.mockResolvedValue(false);
    renderWithProviders(<SetupGuide platform="THREADS" />, { mocks: [guideMock(makeGuide())] });
    fireEvent.click(screen.getByTestId('social-guide-open-threads'));
    fireEvent.click(await screen.findByTestId('social-guide-copy'));
    await waitFor(() =>
      expect(mocks.notify).toHaveBeenCalledWith('The prompt could not be copied. Select it below and copy it.', 'error'),
    );
  });

  it('says why the guide could not be read, and reads it again on Retry', async () => {
    renderWithProviders(<SetupGuide platform="THREADS" />, { mocks: [refusedMock('Access Denied'), guideMock(makeGuide())] });
    fireEvent.click(screen.getByTestId('social-guide-open-threads'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The guide could not be loaded: Access Denied');
    expect(screen.queryByTestId('social-guide-threads')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('social-guide-retry'));
    expect(await screen.findByTestId('social-guide-threads')).toBeInTheDocument();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('says so when Retry fails too', async () => {
    renderWithProviders(<SetupGuide platform="THREADS" />, { mocks: [refusedMock('Access Denied'), refusedMock('Server is down')] });
    fireEvent.click(screen.getByTestId('social-guide-open-threads'));
    fireEvent.click(await screen.findByTestId('social-guide-retry'));
    await waitFor(() => expect(mocks.notify).toHaveBeenCalledWith('Server is down', 'error'));
  });
});
