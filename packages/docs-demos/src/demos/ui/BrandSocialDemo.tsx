import { Paper } from '@mui/material';
import { BrandSocialLinks } from '@duncit/ui';
import type { BrandSocialLink } from '@duncit/utils';
import { defineDemo } from '../../types';

interface BrandSocialMock {
  /** What `brandSocialLinks` answered: the networks Marketing switched on. */
  links: BrandSocialLink[];
  show_title: boolean;
  size: 'small' | 'medium';
}

export const brandSocialDemo = defineDemo<BrandSocialMock>({
  id: 'brand-social-links',
  title: 'BrandSocialLinks — “Follow Duncit” from Marketing › Social Accounts › Profile Links',
  note:
    'Hover an icon for its hover text: Marketing’s own (Instagram here), else “Follow Duncit on …”. Change a URL to another site and its icon drops out; list a network twice and only the first stays; empty the list and nothing is drawn. Icons always follow display order, whatever order the list comes in.',
  mock: {
    links: [
      { platform: 'YOUTUBE', url: 'https://www.youtube.com/@duncit', tooltip: '' },
      { platform: 'INSTAGRAM', url: 'https://www.instagram.com/duncit_app/', tooltip: 'Photos from this week’s pods' },
      { platform: 'LINKEDIN', url: 'https://linkedin.com/company/duncit', tooltip: '' },
    ],
    show_title: true,
    size: 'medium',
  },
  render: (mock) => (
    <Paper sx={{ p: 2 }}>
      <BrandSocialLinks links={mock.links} showTitle={mock.show_title} size={mock.size} testId="demo-brand-social" />
    </Paper>
  ),
});
