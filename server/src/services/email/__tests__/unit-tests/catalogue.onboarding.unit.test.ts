import { EMAIL_BY_WA_EVENT } from '@services/email/catalogue';
import { ONBOARDING_COPY_KEYS, ONBOARDING_EMAILS, ONBOARDING_SLUG_BY_AUDIENCE } from '@services/email/catalogue/catalogue.onboarding';
import { EMAIL_FALLBACK } from '@services/email/email-i18n';

/**
 * The onboarding emails per meeting kind. A freelancer books the same
 * interview as a partner, but clearing it drafts no record to approve — so the
 * freelancer gets every step except the approved one.
 */
const slugs = ONBOARDING_EMAILS.map((def) => def.slug);

describe('onboarding email catalogue', () => {
  it('names the template prefix for every meeting kind, the four older ones unchanged', () => {
    expect(ONBOARDING_SLUG_BY_AUDIENCE).toEqual({
      HOST: 'host',
      VENUE: 'venue',
      ECOMM: 'ecomm',
      FREELANCER: 'freelancer',
      CLUB_ADMIN: 'club-admin',
    });
  });

  it('gives a freelancer the booked, interview, rescheduled and rejected emails, and no approved one', () => {
    const freelancer = ONBOARDING_EMAILS.filter((def) => def.slug.startsWith('freelancer-'));
    expect(freelancer.map((def) => def.slug).sort()).toEqual([
      'freelancer-meeting-rescheduled',
      'freelancer-onboarding-booked',
      'freelancer-onboarding-interview',
      'freelancer-onboarding-rejected',
    ]);
    expect(freelancer.every((def) => def.audience === 'USER')).toBe(true);
    // The partners keep theirs.
    expect(slugs).toEqual(expect.arrayContaining(['host-onboarding-approved', 'club-admin-onboarding-approved']));
  });

  it('wires each freelancer email to its WhatsApp event and ships its copy', () => {
    for (const event of ['FREELANCER_ONBOARDING_BOOKED', 'FREELANCER_ONBOARDING_INTERVIEW', 'FREELANCER_ONBOARDING_REJECTED']) {
      expect(EMAIL_BY_WA_EVENT.get(event)?.slug).toMatch(/^freelancer-/);
    }
    expect(ONBOARDING_COPY_KEYS).not.toContain('email.freelancerOnboardingApproved');
    for (const key of ONBOARDING_COPY_KEYS.filter((k) => k.startsWith('email.freelancerOnboarding'))) {
      expect(EMAIL_FALLBACK[`${key}.title`]).toEqual(expect.any(String));
      expect(EMAIL_FALLBACK[`${key}.body`]).toEqual(expect.any(String));
    }
  });
});
