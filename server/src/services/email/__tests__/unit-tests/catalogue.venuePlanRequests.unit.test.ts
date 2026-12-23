import { CATALOGUE_CATEGORIES, CATALOGUE_FOOTER_NOTES, CATALOGUE_TEMPLATE_DEFAULTS, EMAIL_BY_SLUG } from '@services/email/catalogue';
import { VENUE_PLAN_REQUEST_EMAILS, VENUE_PLAN_REQUEST_EMAIL_FALLBACK } from '@services/email/catalogue/catalogue.venuePlanRequests';
import { EMAIL_FALLBACK } from '@services/email/email-i18n';
import { SHIPPED_AFTER_REDESIGN } from '@modules/content/emailTemplate/emailTemplate.legacy';
import { PLAN_REQUEST_EMAIL } from '@modules/venues/venuePlanRequest/venuePlanRequest.notify';

/**
 * The confirmation a visitor gets after Contact for purchase on
 * duncit.com/solutions/plans. The send site fills these vars by name, so the
 * row's vars ARE the contract; its copy must ship, or the mail would print keys.
 */
const row = EMAIL_BY_SLUG.get(PLAN_REQUEST_EMAIL);

describe('venue plan request email', () => {
  it('is registered once, for a visitor with no account, seeded with its own body', () => {
    expect(VENUE_PLAN_REQUEST_EMAILS.map((def) => def.slug)).toEqual(['venue-plan-request-received']);
    expect(row).toMatchObject({ audience: 'PUBLIC', category: 'transactional' });
    expect(CATALOGUE_CATEGORIES[PLAN_REQUEST_EMAIL]).toBe('transactional');
    expect(CATALOGUE_FOOTER_NOTES[PLAN_REQUEST_EMAIL]).toBe('{{t:email.venuePlanRequest.footer}}');
    expect(CATALOGUE_TEMPLATE_DEFAULTS.some((tpl) => tpl.slug === PLAN_REQUEST_EMAIL)).toBe(true);
    expect(SHIPPED_AFTER_REDESIGN.has(PLAN_REQUEST_EMAIL)).toBe(true);
  });

  it('declares exactly the vars the send site fills, and uses each of them', () => {
    expect(row?.vars.map((v) => v.key)).toEqual(['name', 'plan_name', 'email', 'phone', 'description']);
    for (const v of row?.vars ?? []) expect(row?.mjml).toContain(`{{${v.key}}}`);
    expect(row?.subject).toContain('{{plan_name}}');
  });

  it('ships every line of copy it renders, and nothing it does not', () => {
    const rendered = [...(row?.mjml ?? '').matchAll(/\{\{t:(email\.venuePlanRequest\.[\w.]+)\}\}/g)].map((m) => m[1]);
    const shipped = Object.keys(VENUE_PLAN_REQUEST_EMAIL_FALLBACK);
    expect(new Set([...rendered, 'email.venuePlanRequest.footer'])).toEqual(new Set(shipped));
    for (const key of shipped) expect(EMAIL_FALLBACK[key]).toBe(VENUE_PLAN_REQUEST_EMAIL_FALLBACK[key]);
  });
});
