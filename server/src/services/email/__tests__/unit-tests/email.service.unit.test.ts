/**
 * Unit tests for the dynamic transactional-email logo:
 *  - sendEmail injects `brand_logo_url` (from branding settings) into the vars.
 *  - the post-render swap replaces any leftover legacy hardcoded logo URL.
 *
 * Heavy collaborators (template render, SMTP transport, branding, mail config)
 * are mocked so this stays a pure unit test with no DB or network. Each test
 * re-imports the service via jest.isolateModules so the module-level brand-logo
 * TTL cache starts empty.
 */
const renderMock = jest.fn();
const sendMailMock = jest.fn().mockResolvedValue({ messageId: 'm1' });
const getBrandingMock = jest.fn();
const recordLogMock = jest.fn().mockResolvedValue(undefined);
// An active template by default; the disabled path is exercised separately.
const bySlugMock = jest.fn().mockResolvedValue({ is_active: true });

jest.mock('@modules/content/emailTemplate/emailTemplate.service', () => ({
  emailTemplateService: {
    render: (slug: string, vars: Record<string, string>) => renderMock(slug, vars),
    // Every send now reads the template first, to refuse a disabled one.
    bySlug: (slug: string) => bySlugMock(slug),
  },
}));

jest.mock('@modules/platform/settings/settings.service', () => ({
  settingsService: { getBranding: () => getBrandingMock() },
}));

// sendEmail also resolves the recipient's language and its localized `t:` vars;
// both are mocked for the same reason as branding — no DB in a unit test.
jest.mock('@modules/platform/localization/localization.service', () => ({
  localizationService: {
    defaultLocaleCode: jest.fn().mockResolvedValue('en-IN'),
    publicTranslations: jest.fn().mockResolvedValue([]),
  },
}));

jest.mock('@modules/access/user/user.model', () => ({
  UserModel: {
    findOne: () => ({ select: () => ({ lean: () => Promise.resolve(null) }) }),
  },
}));

jest.mock('../../../../config/url-configs', () => ({
  getMailConfigs: jest.fn().mockResolvedValue({ from: 'noreply@test', host: '', port: 587 }),
  // Every send now also reads the values a header/footer fragment needs.
  // `appUrl` is one of them: the footer's unsubscribe link is built from it, and
  // leaving it out made every send die on `appUrl.replace(...)` inside the try —
  // which surfaced only as a FAILED log row, never as a rendered email.
  getUrlConfigs: jest.fn().mockResolvedValue({
    supportEmail: 'support@test',
    websiteUrl: 'https://test',
    appUrl: 'https://app.test',
  }),
}));

jest.mock('nodemailer', () => ({
  createTransport: () => ({ sendMail: sendMailMock }),
}));

// The provider layer asks the Tech portal which mailbox to use. No entry means
// the json transport, which is exactly the no-network path this test wants.
jest.mock('@modules/platform/envEntry/envEntry.service', () => ({
  envEntryService: { resolveRuntime: jest.fn().mockResolvedValue(null) },
}));

// Two opt-out gates now sit in front of the renderer: the per-CATEGORY one that
// every templated email passes through, and the CHANNEL one that only
// `authentication` pays for. Unmocked they answer undefined, so every send
// short-circuited as SKIPPED and the renderer was never reached at all.
jest.mock('@modules/content/mailPreference/mailPreference.service', () => ({
  mailPreferenceService: {
    // The single-recipient gate (sendEmail)…
    allows: jest.fn().mockResolvedValue(true),
    // …and the list gate sendHtmlEmail uses for a bulk audience.
    allowedRecipients: jest.fn(async (list: string[]) => ({
      allowed: [...list],
      suppressed: [],
    })),
  },
}));
// The E2E "hold all communications" switch is asked BEFORE anything is sent,
// and it reads the database. Unmocked, that read buffers until mongoose gives
// up and every case here timed out at the first line of sendEmail rather than
// at anything it was written to check. Off is the normal state.
jest.mock('@modules/platform/e2eRun/e2eRun.mute', () => ({
  ...jest.requireActual('@modules/platform/e2eRun/e2eRun.mute'),
  communicationsMuted: jest.fn().mockResolvedValue(false),
}));
jest.mock('@modules/access/commPreference/commPreference.service', () => ({
  commPreferenceService: { allowsEmailOtp: jest.fn().mockResolvedValue(true) },
}));
// Every outcome is journalled; the row itself is the email-log contract suite's
// subject, not this one's.
// A code mail first asks the database whether it is addressed to the e2e run account.
jest.mock('@modules/platform/e2eRun/e2eRun.codes', () => ({
  ...jest.requireActual('@modules/platform/e2eRun/e2eRun.codes'),
  holdRunAccountCode: jest.fn().mockResolvedValue(false),
}));

jest.mock('@modules/content/emailLog/emailLog.service', () => ({
  emailLogService: { record: (entry: unknown) => recordLogMock(entry) },
}));

import { verifyMailPreferenceToken } from '@modules/content/mailPreference/mailPreference.token';

const LEGACY = 'https://duncit.com/duncit-logo.svg';

type EmailModule = typeof import('../../email.service');

/** Fresh module instance so the brand-logo TTL cache starts empty per test. */
function loadService(): EmailModule {
  let mod!: EmailModule;
  jest.isolateModules(() => {
    mod = require('../../email.service');
  });
  return mod;
}

describe('email.service dynamic logo', () => {
  beforeEach(() => {
    renderMock.mockReset();
    sendMailMock.mockClear();
    getBrandingMock.mockReset();
    bySlugMock.mockResolvedValue({ is_active: true });
  });

  it('injects brand_logo_url from branding into the rendered vars', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    await loadService().sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome', vars: { name: 'Bob' } });

    expect(renderMock).toHaveBeenCalledWith(
      'welcome',
      expect.objectContaining({ name: 'Bob', brand_logo_url: 'https://cdn.test/brand.png' })
    );
  });

  it('does not override a caller-provided brand_logo_url', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    await loadService().sendEmail({
      to: 'a@b.com',
      subject: 'Hi',
      template: 'welcome',
      vars: { brand_logo_url: 'https://custom/logo.png' },
    });

    expect(renderMock).toHaveBeenCalledWith(
      'welcome',
      expect.objectContaining({ brand_logo_url: 'https://custom/logo.png' })
    );
  });

  it('post-render swap replaces a leftover legacy logo URL in the html', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: `<img src="${LEGACY}"/>` });

    await loadService().sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });

    const sent = sendMailMock.mock.calls[0][0];
    expect(sent.html).toBe('<img src="https://cdn.test/brand.png"/>');
    expect(sent.html).not.toContain(LEGACY);
  });

  it('falls back to the legacy logo when branding has no logo_url', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: '' });
    renderMock.mockResolvedValue({ html: `<img src="${LEGACY}"/>` });

    await loadService().sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });

    expect(renderMock).toHaveBeenCalledWith('welcome', expect.objectContaining({ brand_logo_url: LEGACY }));
    // No swap needed: html keeps the legacy URL.
    expect(sendMailMock.mock.calls[0][0].html).toContain(LEGACY);
  });

  it('falls back to the legacy logo when getBranding throws', async () => {
    getBrandingMock.mockRejectedValue(new Error('db down'));
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    await loadService().sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });

    expect(renderMock).toHaveBeenCalledWith('welcome', expect.objectContaining({ brand_logo_url: LEGACY }));
  });

  it('caches the branding lookup within the TTL window', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    const svc = loadService();
    await svc.sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });
    await svc.sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });

    expect(getBrandingMock).toHaveBeenCalledTimes(1);
  });

  it('sendHtmlEmail also swaps the legacy logo URL', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });

    await loadService().sendHtmlEmail({ to: 'a@b.com', subject: 'Hi', html: `<img src="${LEGACY}"/>` });

    expect(sendMailMock.mock.calls[0][0].html).toBe('<img src="https://cdn.test/brand.png"/>');
  });

  it('sendHtmlEmail hands the mail server whatever headers it is given', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: '' });
    const headers = { 'List-Unsubscribe': '<https://server.test/t/u/c1?r=k1>', 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };

    await loadService().sendHtmlEmail({ to: 'a@b.com', subject: 'Hi', html: '<p>Hi</p>', headers });
    await loadService().sendHtmlEmail({ to: 'a@b.com', subject: 'Hi', html: '<p>Hi</p>' });

    expect(sendMailMock.mock.calls.map(([message]) => message.headers)).toEqual([headers, undefined]);
  });

  it('sendBackoutSpotFilledEmail renders the pod-backout-spot-filled template', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    await loadService().sendBackoutSpotFilledEmail({
      to: 'a@b.com',
      name: 'Asha',
      pod_title: 'Yoga',
      refund_line: 'Your refund of ₹450 will be processed by our team shortly.',
    });

    expect(renderMock).toHaveBeenCalledWith(
      'pod-backout-spot-filled',
      expect.objectContaining({ name: 'Asha', pod_title: 'Yoga', refund_line: expect.stringContaining('₹450') })
    );
    expect(sendMailMock.mock.calls[0][0].subject).toBe('Your spot was filled — Yoga');
  });

  it('sendEarnMeetingOtpEmail mails the website booking code on its own template', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    const result = await loadService().sendEarnMeetingOtpEmail({ to: 'asha@example.com', name: 'Asha', otp: '482913', expiresMinutes: '10' });

    expect(renderMock).toHaveBeenCalledWith('earn-meeting-otp', expect.objectContaining({ name: 'Asha', otp: '482913', expiresMinutes: '10' }));
    expect(sendMailMock.mock.calls[0][0]).toMatchObject({ to: 'asha@example.com', subject: 'Your Duncit meeting verification code' });
    expect(result.skipped).toBeFalsy();
  });

  it('mails the real code but keeps it out of the email log', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>Code 482913</p>', subject: '482913 is your code' });

    await loadService().sendPortalLoginOtpEmail({ to: 'asha@example.com', name: 'Asha', otp: '482913', expiresMinutes: '5', portal: 'finance' });

    expect(sendMailMock.mock.calls[0][0].html).toContain('482913');
    const logged = recordLogMock.mock.calls.at(-1)?.[0];
    expect(JSON.stringify(logged)).not.toContain('482913');
    expect(logged).toMatchObject({ html: expect.stringContaining('Code ••••••'), vars: { name: 'Asha', otp: '••••••' } });
  });

  it('sendSurveyOtpEmail mails the duncit.com survey code on its own template', async () => {
    getBrandingMock.mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    renderMock.mockResolvedValue({ html: '<p>ok</p>' });

    const result = await loadService().sendSurveyOtpEmail({ to: 'asha@example.com', name: 'Asha', otp: '271828', expiresMinutes: '10' });

    expect(renderMock).toHaveBeenCalledWith('survey-email-otp', expect.objectContaining({ name: 'Asha', otp: '271828', expiresMinutes: '10' }));
    expect(sendMailMock.mock.calls[0][0]).toMatchObject({ to: 'asha@example.com', subject: 'Your Duncit survey verification code' });
    expect(result.skipped).toBeFalsy();
  });
});

describe('the unsubscribe link an email carries', () => {
  beforeEach(() => {
    renderMock.mockReset().mockResolvedValue({ html: '<p>ok</p>' });
    getBrandingMock.mockReset().mockResolvedValue({ logo_url: 'https://cdn.test/brand.png' });
    bySlugMock.mockResolvedValue({ is_active: true });
  });

  /** The link the template was rendered with. */
  const renderedLink = () => new URL(renderMock.mock.calls[0][1].unsubscribe_url as string);

  it('is one click for the recipient, and names the template it is in', async () => {
    await loadService().sendEmail({ to: 'Asha@B.com', subject: 'Hi', template: 'pod-reminder' });

    const link = renderedLink();
    expect(`${link.origin}${link.pathname}`).toBe('https://app.test/unsubscribe');
    expect(verifyMailPreferenceToken(link.searchParams.get('e') ?? '', link.searchParams.get('t') ?? '')).toBe('asha@b.com');
    expect(link.searchParams.get('r')).toBe('template:pod-reminder');
  });

  it('gives each template its own name in the link', async () => {
    const svc = loadService();
    await svc.sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });
    await svc.sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'receipt' });

    const refs = renderMock.mock.calls.map(([, vars]) => new URL(vars.unsubscribe_url as string).searchParams.get('r'));
    expect(refs).toEqual(['template:welcome', 'template:receipt']);
  });

  it('keeps a caller’s own link untouched', async () => {
    await loadService().sendEmail({
      to: 'a@b.com',
      subject: 'Hi',
      template: 'welcome',
      vars: { unsubscribe_url: 'https://custom/unsubscribe' },
    });
    expect(renderMock.mock.calls[0][1].unsubscribe_url).toBe('https://custom/unsubscribe');
  });

  it('is the plain page in a preview, which has nobody to address', async () => {
    const vars = await loadService().emailPreviewVars();
    expect(vars.unsubscribe_url).toBe('https://app.test/unsubscribe');
    expect(vars.brand_logo_url).toBe('https://cdn.test/brand.png');
  });

  it('supplies the trackable app links, on the website’s own address, to a send and a preview', async () => {
    const links = { ios_app_url: 'https://test/ios', android_app_url: 'https://test/android' };
    const svc = loadService();
    await svc.sendEmail({ to: 'a@b.com', subject: 'Hi', template: 'welcome' });
    expect(renderMock.mock.calls[0][1]).toMatchObject(links);
    expect(await svc.emailPreviewVars()).toMatchObject({
      ...links,
      't:email.appDownload.ios': 'Download on the App Store',
      't:email.appDownload.android': 'Get it on Google Play',
    });
  });

  it('in a preview can name a message, and a person when one is known', async () => {
    const svc = loadService();
    const campaign = new URL((await svc.emailPreviewVars({ ref: 'campaign:diwali' })).unsubscribe_url);
    expect([...campaign.searchParams.entries()]).toEqual([['r', 'campaign:diwali']]);

    const both = new URL((await svc.emailPreviewVars({ to: 'a@b.com', ref: 'campaign:diwali' })).unsubscribe_url);
    expect(verifyMailPreferenceToken(both.searchParams.get('e') ?? '', both.searchParams.get('t') ?? '')).toBe('a@b.com');
    expect(both.searchParams.get('r')).toBe('campaign:diwali');
  });
});
