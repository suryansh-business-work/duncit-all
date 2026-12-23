import express from 'express';
import request from 'supertest';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { intelGmailAccounts } from '@modules/ai/intel/connectors/gmail/gmailAccount.service';
import { googleDriveAccounts } from '@modules/platform/googleDrive/googleDrive.accounts';
import { warmupAccounts } from '@modules/platform/emailWarmup/warmup.accounts';
import { venueGoogle } from '@modules/venues/venueReputation/reputation.googleService';
import { notetakerCalendar } from '@modules/ai/notetaker/notetaker.calendar';
import { oauthStatePurpose } from '../../gmail.oauth';
import { mailAutomationService } from '../../mailAutomation.service';
import { buildGmailOAuthRouter } from '../../mailAutomation.router';

jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));
jest.mock('../../mailAutomation.service', () => ({ mailAutomationService: { completeConnect: jest.fn() } }));
jest.mock('../../gmail.oauth', () => ({ ...jest.requireActual('../../gmail.oauth'), oauthStatePurpose: jest.fn() }));
jest.mock('@modules/ai/intel/connectors/gmail/gmailAccount.service', () => ({ intelGmailAccounts: { callbackRedirect: jest.fn() } }));
jest.mock('@modules/platform/googleDrive/googleDrive.accounts', () => ({ GOOGLE_DRIVE_PURPOSE: 'google_drive_connect', googleDriveAccounts: { callbackRedirect: jest.fn() } }));
jest.mock('@modules/ai/notetaker/notetaker.calendar', () => ({
  calendarSource: (purpose: string | null) => (purpose === 'notetaker_calendar:CRM' ? 'CRM' : null),
  notetakerCalendar: { callbackRedirect: jest.fn() },
}));
jest.mock('@modules/platform/emailWarmup/warmup.accounts', () => ({ warmupAccounts: { callbackRedirect: jest.fn() } }));
jest.mock('@modules/venues/venueReputation/reputation.googleService', () => ({
  // A plain function, so resetAllMocks keeps it: the real check reads only the purpose prefix.
  isVenueGooglePurpose: (purpose: string | null) => !!purpose?.startsWith('venue_google_business:'),
  venueGoogle: { callbackRedirect: jest.fn() },
}));
jest.mock('@observability/log', () => ({ logs: { server: { error: jest.fn() } } }));

const app = express().use('/gmail', buildGmailOAuthRouter());
const complete = mailAutomationService.completeConnect as jest.Mock;
const land = async (query: string) => {
  const res = await request(app).get(`/gmail/oauth/callback${query}`);
  expect(res.status).toBe(302);
  return new URL(res.headers.location);
};

beforeEach(() => {
  jest.resetAllMocks();
  (getUrlConfigs as jest.Mock).mockResolvedValue({ techUrl: 'https://tech.duncit.test//' });
});

describe('the Gmail OAuth callback', () => {
  it('sends the operator back to the configured portal, never to an address from the request', async () => {
    complete.mockResolvedValue({ account: { email: 'help@duncit.com' }, alreadyConnected: false });
    const url = await land('?code=c&state=s&redirect=https://evil.test');
    expect(url.origin + url.pathname).toBe('https://tech.duncit.test/mail-automation');
    expect(url.searchParams.get('connected')).toBe('help@duncit.com');
    expect(url.searchParams.has('reconnected')).toBe(false);
    expect(complete).toHaveBeenCalledWith('c', 's');
  });

  it('flags a mailbox that was already connected', async () => {
    complete.mockResolvedValue({ account: { email: 'help@duncit.com' }, alreadyConnected: true });
    expect((await land('?code=c&state=s')).searchParams.get('reconnected')).toBe('1');
  });

  it('reports the consent being cancelled as it was, without trying to connect', async () => {
    expect((await land('?error=access_denied')).searchParams.get('error')).toBe('access_denied');
    expect(complete).not.toHaveBeenCalled();
  });

  it.each(['', '?code=c', '?state=s', '?code[]=a&state=s'])('treats %s as a missing code', async (query) => {
    expect((await land(query)).searchParams.get('error')).toBe('missing_code');
    expect(complete).not.toHaveBeenCalled();
  });

  it('reads a repeated parameter as absent rather than as whatever came first', async () => {
    expect((await land('?error=a&error=b')).searchParams.get('error')).toBe('missing_code');
  });

  it('reports a failed connection with the reason cut at 700 characters, and logs it', async () => {
    complete.mockRejectedValue(new Error('x'.repeat(900)));
    const url = await land('?code=c&state=s');
    expect(url.searchParams.get('error')).toHaveLength(700);
    expect(logs.server.error).toHaveBeenCalledWith('mail-automation', 'oauthCallback', expect.objectContaining({ error: expect.any(Error) }));
  });

  it('reports a failure that was not an Error by its text', async () => {
    complete.mockRejectedValue('plain failure');
    expect((await land('?code=c&state=s')).searchParams.get('error')).toBe('plain failure');
  });
});

describe('the flows that share the callback', () => {
  it('hands an Email Warm-up mailbox to the warm-up pool, and to nothing else', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue('email_warmup_connect');
    (warmupAccounts.callbackRedirect as jest.Mock).mockResolvedValue('https://communications.duncit.test/emails/warm-up?selectedtab=mailboxes&connected=a%40duncit.test');
    const url = await land('?code=c&state=signed');
    expect(url.pathname).toBe('/emails/warm-up');
    expect(warmupAccounts.callbackRedirect).toHaveBeenCalledWith({ code: 'c', state: 'signed', denied: '' });
    expect(googleDriveAccounts.callbackRedirect).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });

  it('hands a Notetaker calendar connection to the Notetaker, nobody else', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue('notetaker_calendar:CRM');
    (notetakerCalendar.callbackRedirect as jest.Mock).mockResolvedValue('https://crm.duncit.test/notetaker?connected=ravi%40duncit.test');
    const url = await land('?code=c&state=signed');
    expect(url.pathname).toBe('/notetaker');
    expect(notetakerCalendar.callbackRedirect).toHaveBeenCalledWith({ code: 'c', state: 'signed', denied: '' });
    expect(complete).not.toHaveBeenCalled();
    expect(venueGoogle.callbackRedirect).not.toHaveBeenCalled();
  });

  it('hands a Google Drive connection to the Drive accounts with what Google sent', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue('google_drive_connect');
    (googleDriveAccounts.callbackRedirect as jest.Mock).mockResolvedValue('https://marketing.duncit.test/studio/google-drive?tab=accounts&connected=admin%40duncit.test');
    const url = await land('?code=c&state=signed');
    expect(url.pathname).toBe('/studio/google-drive');
    expect(googleDriveAccounts.callbackRedirect).toHaveBeenCalledWith({ code: 'c', state: 'signed', denied: '' });
    expect(oauthStatePurpose).toHaveBeenCalledWith('signed');
    expect(complete).not.toHaveBeenCalled();
    expect(intelGmailAccounts.callbackRedirect).not.toHaveBeenCalled();
  });

  it('hands a Duncit Intel mailbox to Intel', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue('intel_gmail_connect');
    (intelGmailAccounts.callbackRedirect as jest.Mock).mockResolvedValue('https://intel.duncit.test/connectors');
    expect((await land('?error=access_denied&state=signed')).host).toBe('intel.duncit.test');
    expect(intelGmailAccounts.callbackRedirect).toHaveBeenCalledWith({ code: '', state: 'signed', denied: 'access_denied' });
    expect(googleDriveAccounts.callbackRedirect).not.toHaveBeenCalled();
  });

  it('hands a venue Google Business Profile connection to Venue Reputation, cancelled or not', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue(`venue_google_business:${'a'.repeat(24)}`);
    (venueGoogle.callbackRedirect as jest.Mock).mockResolvedValue('https://partners.duncit.test/venues/smart/reputation?google=connected');
    const url = await land('?code=c&state=signed');
    expect(url.pathname).toBe('/venues/smart/reputation');
    expect(venueGoogle.callbackRedirect).toHaveBeenCalledWith({ code: 'c', state: 'signed', denied: '' });
    await land('?error=access_denied&state=signed');
    expect(venueGoogle.callbackRedirect).toHaveBeenLastCalledWith({ code: '', state: 'signed', denied: 'access_denied' });
    expect(complete).not.toHaveBeenCalled();
    expect(googleDriveAccounts.callbackRedirect).not.toHaveBeenCalled();
    expect(intelGmailAccounts.callbackRedirect).not.toHaveBeenCalled();
  });

  it('keeps a purpose that only resembles the venue one on Mail Automation', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue('venue_google_business');
    complete.mockResolvedValue({ account: { email: 'help@duncit.com' }, alreadyConnected: false });
    expect((await land('?code=c&state=signed')).pathname).toBe('/mail-automation');
    expect(venueGoogle.callbackRedirect).not.toHaveBeenCalled();
  });

  it('never reads a purpose without a state, and keeps a forged state on Mail Automation', async () => {
    (oauthStatePurpose as jest.Mock).mockReturnValue(null);
    complete.mockResolvedValue({ account: { email: 'help@duncit.com' }, alreadyConnected: false });
    expect((await land('?code=c&state=forged')).pathname).toBe('/mail-automation');
    await land('?code=c');
    expect(oauthStatePurpose).toHaveBeenCalledTimes(1);
    expect(googleDriveAccounts.callbackRedirect).not.toHaveBeenCalled();
  });
});
