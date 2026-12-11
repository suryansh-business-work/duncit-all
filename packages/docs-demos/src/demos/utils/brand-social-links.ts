import { brandSocialUrlIssue, visibleBrandSocialLinks, type BrandSocialLink, type BrandSocialPlatform } from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface BrandSocialRulesMock {
  /** One row as Marketing would save it. */
  platform: BrandSocialPlatform;
  url: string;
  enabled: boolean;
  /** What a client got back from `brandSocialLinks`. */
  answer: Partial<BrandSocialLink>[];
}

export const brandSocialLinksDemos: PackageDemo[] = [
  defineDemo<BrandSocialRulesMock>({
    id: 'brand-social-links-rules',
    title: 'brandSocialUrlIssue / visibleBrandSocialLinks — the rules Marketing, the server and every client share',
    note:
      'Switch enabled on with an empty url: URL_REQUIRED. Use http:// : NOT_HTTPS. Put an Instagram link on X: WRONG_SITE. In the answer, a wrong-site link and a second copy of a network are dropped, and the rest come back in display order.',
    mock: {
      platform: 'X',
      url: 'https://twitter.com/duncit',
      enabled: true,
      answer: [
        { platform: 'X', url: 'https://x.com/duncit', tooltip: '' },
        { platform: 'FACEBOOK', url: 'https://facebook.com/duncitapp', tooltip: 'Events near you' },
        { platform: 'X', url: 'https://x.com/other', tooltip: '' },
      ],
    },
    compute: ({ platform, url, enabled, answer }) => ({
      issue: brandSocialUrlIssue(platform, url, enabled),
      shown: visibleBrandSocialLinks(answer),
    }),
  }),
];
