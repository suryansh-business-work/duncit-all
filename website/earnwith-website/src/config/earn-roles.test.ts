import { describe, expect, it, vi } from 'vitest';

vi.mock('@duncit/brand/site-i18n', () => ({ getSiteTranslator: vi.fn() }));

const { earnRole, earnRolePage } = await import('./earn-roles');

/** The translator returns the key, so each field shows which key it reads. */
const t = (key: string) => key;

describe('earn role pages', () => {
  it.each([
    ['host', 'HOST', 'host'],
    ['venue', 'VENUE', 'venue'],
    ['club-admin', 'CLUB_ADMIN', 'clubAdmin'],
    ['ecomm', 'ECOMM', 'ecomm'],
    ['freelancer', 'FREELANCER', 'freelancer'],
  ] as const)('%s books a %s meeting and reads its own earnRoles.roles.%s copy', (slug, kind, key) => {
    const role = earnRole(t, slug);

    expect(role.slug).toBe(slug);
    expect(role.kind).toBe(kind);
    expect(role.metaTitle).toBe(`earnRoles.roles.${key}.metaTitle`);
    expect(role.headingAccent).toBe(`earnRoles.roles.${key}.headingAccent`);
    expect(role.perks.map((perk) => perk.title)).toEqual([1, 2, 3].map((n) => `earnRoles.roles.${key}.perk${n}Title`));
    expect(role.image).toMatch(/^https:\/\/images\.pexels\.com\/photos\/\d+\//);
    expect(role.perks.every((perk) => perk.icon.startsWith('fa-'))).toBe(true);
  });

  it('shares three steps and three questions across every role page', () => {
    const page = earnRolePage(t);

    expect(page.steps.map((step) => step.title)).toEqual(['earnRoles.page.step1Title', 'earnRoles.page.step2Title', 'earnRoles.page.step3Title']);
    expect(page.faqs.map((faq) => faq.answer)).toEqual(['earnRoles.page.faq1Answer', 'earnRoles.page.faq2Answer', 'earnRoles.page.faq3Answer']);
    expect(page.bookingHeading).toBe('earnRoles.page.bookingHeading');
  });
});
