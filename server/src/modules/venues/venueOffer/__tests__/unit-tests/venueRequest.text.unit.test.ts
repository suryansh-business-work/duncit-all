/**
 * The deadline sentences a booking request's email, WhatsApp and phone push
 * share: the reader's own wording, the time left in hours and minutes, and the
 * answer time in the platform's format.
 */
jest.mock('@services/email/email-i18n', () => ({ emailTranslationVars: jest.fn(), recipientLocale: jest.fn() }));

import { emailTranslationVars, recipientLocale } from '@services/email/email-i18n';
import { VENUE_REQUEST_FALLBACK } from '@services/email/catalogue/catalogue.venueRequest';
import { appDateTime } from '@utils/app-time';
import { deadlineText, fill, requestDeadline, timeLeftText, translatorFor } from '../../venueRequest.text';

const english = (key: string) => VENUE_REQUEST_FALLBACK[key] ?? key;
const now = new Date('2027-01-02T06:00:00.000Z');
const inMinutes = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

describe('translatorFor', () => {
  it("reads the reader's locale, and answers with the key when it has no wording", async () => {
    (recipientLocale as jest.Mock).mockResolvedValue('hi');
    (emailTranslationVars as jest.Mock).mockResolvedValue({ 't:email.venueRequest.minutes': '{minutes} मिनट' });

    const t = await translatorFor('venue@example.com');

    expect(recipientLocale).toHaveBeenCalledWith('venue@example.com');
    expect(emailTranslationVars).toHaveBeenCalledWith('hi');
    expect(t('email.venueRequest.minutes')).toBe('{minutes} मिनट');
    expect(t('email.venueRequest.hours')).toBe('email.venueRequest.hours');
  });
});

describe('fill', () => {
  it('fills named placeholders and blanks the ones it was not given', () => {
    expect(fill('{pod} at {time}{other}', { pod: 'Jam', time: 6 })).toBe('Jam at 6');
  });
});

describe('timeLeftText', () => {
  it.each([
    [174, '2 h 54 min'],
    [1440, '24 h'],
    [9, '9 min'],
    [0, '1 min'],
    [-30, '1 min'],
  ])('reads %i minutes as %s', (minutes, expected) => {
    expect(timeLeftText(english, inMinutes(minutes), now)).toBe(expected);
  });

  it('counts from the present when no moment is given', () => {
    expect(timeLeftText(english, new Date(Date.now() + 5 * 60_000))).toBe('5 min');
  });
});

describe('requestDeadline', () => {
  const start_at = inMinutes(600);

  it("is the offer's answer time when it has one", () => {
    expect(requestDeadline({ start_at, offer: { expires_at: inMinutes(30) } })).toEqual(inMinutes(30));
  });

  it("is the slot's start for an offer with none, and for a request made before offers", () => {
    expect(requestDeadline({ start_at, offer: { expires_at: null } })).toEqual(start_at);
    expect(requestDeadline({ start_at })).toEqual(start_at);
  });
});

describe('deadlineText', () => {
  it('names the answer time and what is left of it', () => {
    expect(deadlineText(english, 'replyBy', inMinutes(174), {}, now)).toBe(`${appDateTime(inMinutes(174))} (2 h 54 min left)`);
  });

  it('fills what else the sentence names', () => {
    expect(deadlineText(english, 'slotTimeWhatsapp', inMinutes(60), { time: '06:00 PM' }, now)).toBe(
      `06:00 PM (answer by ${appDateTime(inMinutes(60))}, 1 h left, or it is cancelled automatically)`
    );
  });

  it('says in the email, WhatsApp and push wording that silence cancels the request', () => {
    for (const key of ['replyByWhatsapp', 'slotDeadline', 'slotTimeWhatsapp', 'pushBody']) {
      expect(VENUE_REQUEST_FALLBACK[`email.venueRequest.${key}`]).toContain('cancelled automatically');
    }
  });
});
