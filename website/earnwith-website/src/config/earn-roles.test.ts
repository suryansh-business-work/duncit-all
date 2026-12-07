import { describe, expect, it, vi } from 'vitest';

vi.mock('@duncit/brand/site-i18n', () => ({ getSiteTranslator: vi.fn() }));

const { earnRole, earnRolePage } = await import('./earn-roles');
const { earnRoleDetails, earnRoleDetailsPage } = await import('./earn-role-details');
const { WEBSITE_FALLBACK_FLAT } = await vi.importActual<typeof import('@duncit/brand/site-i18n')>('@duncit/brand/site-i18n');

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

describe('earn role page details', () => {
  const SLUGS = [
    ['host', 'host'],
    ['venue', 'venue'],
    ['club-admin', 'clubAdmin'],
    ['ecomm', 'ecomm'],
    ['freelancer', 'freelancer'],
  ] as const;

  it.each(SLUGS)('%s reads its own audience, needs, tools, earnings and questions from earnRoles.roles.%s', (slug, key) => {
    const details = earnRoleDetails(t, slug);
    const base = `earnRoles.roles.${key}`;

    expect(details.audience).toEqual([1, 2, 3, 4].map((n) => `${base}.audience${n}`));
    expect(details.needs).toEqual([1, 2, 3, 4].map((n) => `${base}.need${n}`));
    expect(details.tools.map((tool) => [tool.title, tool.text])).toEqual([1, 2, 3, 4].map((n) => [`${base}.tool${n}Title`, `${base}.tool${n}Text`]));
    expect(details.tools.every((tool) => /^fa-[a-z-]+$/.test(tool.icon))).toBe(true);
    expect(new Set(details.tools.map((tool) => tool.icon)).size).toBe(4);
    expect(details.earningsText).toBe(`${base}.earningsText`);
    expect(details.earningsPoints).toEqual([1, 2, 3].map((n) => `${base}.earningsPoint${n}`));
    expect(details.faqs).toEqual([1, 2, 3].map((n) => ({ question: `${base}.faq${n}Question`, answer: `${base}.faq${n}Answer` })));
  });

  it('ships real English copy for every key the details read, so no raw key ever renders', () => {
    const read: string[] = [];
    const recordingT = (key: string) => {
      read.push(key);
      return key;
    };
    for (const [slug] of SLUGS) earnRoleDetails(recordingT, slug);
    earnRoleDetailsPage(recordingT);

    expect(read.length).toBeGreaterThan(100);
    const missing = read.filter((key) => !WEBSITE_FALLBACK_FLAT[key]?.trim());
    expect(missing).toEqual([]);
  });

  it('gives each role six questions in all once the shared three are added', () => {
    const page = earnRolePage(t);
    for (const [slug] of SLUGS) {
      const faqs = [...page.faqs, ...earnRoleDetails(t, slug).faqs];
      expect(faqs).toHaveLength(6);
      expect(new Set(faqs.map((faq) => faq.question)).size).toBe(6);
    }
  });

  it('shares the section headings and the four steps after the call', () => {
    const page = earnRoleDetailsPage(t);

    expect(page.audienceHeading).toBe('earnRoles.page.audienceHeading');
    expect(page.earningsNote).toBe('earnRoles.page.earningsNote');
    expect(page.after.map((step) => step.title)).toEqual([1, 2, 3, 4].map((n) => `earnRoles.page.after${n}Title`));
    expect(page.after.map((step) => step.text)).toEqual([1, 2, 3, 4].map((n) => `earnRoles.page.after${n}Text`));
  });
});
