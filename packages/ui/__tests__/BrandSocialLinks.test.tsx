import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { BRAND_SOCIAL_PLATFORMS } from '@duncit/utils';
import { BrandSocialLinks } from '../src/brand-social/BrandSocialLinks';
import { BRAND_SOCIAL_ICONS } from '../src/brand-social/icons';

const LINKS = [
  { platform: 'X' as const, url: 'https://x.com/duncit', tooltip: '' },
  { platform: 'INSTAGRAM' as const, url: 'https://www.instagram.com/duncit_app/', tooltip: 'Reels every Friday' },
  { platform: 'THREADS' as const, url: 'https://www.threads.net/@duncit', tooltip: '' },
];

describe('BrandSocialLinks', () => {
  it('draws one named link per network, in display order, each opening safely in a new tab', () => {
    render(<BrandSocialLinks links={LINKS} />);
    const nav = screen.getByRole('navigation', { name: 'Follow Duncit' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      'Instagram (opens in a new tab)',
      'Threads (opens in a new tab)',
      'X (opens in a new tab)',
    ]);
    expect(links[0]).toHaveAttribute('href', 'https://www.instagram.com/duncit_app/');
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
    expect(within(nav).getAllByRole('listitem')).toHaveLength(3);
  });

  it("shows Marketing's hover text as a description, keeping the network as the name", async () => {
    render(<BrandSocialLinks links={LINKS} testId="row" />);
    const instagram = screen.getByTestId('row-INSTAGRAM');
    fireEvent.mouseOver(instagram);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Reels every Friday');
    expect(instagram).toHaveAccessibleName('Instagram (opens in a new tab)');
    expect(instagram).toHaveAccessibleDescription('Reels every Friday');
  });

  it('falls back to "Follow Duncit on <network>" when Marketing left the hover text blank', async () => {
    render(<BrandSocialLinks links={LINKS} testId="row" />);
    fireEvent.mouseOver(screen.getByTestId('row-THREADS'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Follow Duncit on Threads');
  });

  it('titles the row when asked, and names the region by that title', () => {
    render(<BrandSocialLinks links={LINKS} showTitle testId="row" />);
    expect(screen.getByRole('heading', { name: 'Follow Duncit' })).toHaveAttribute('id', 'row-title');
    expect(screen.getByRole('navigation', { name: 'Follow Duncit' })).toHaveAttribute('aria-labelledby', 'row-title');
  });

  it('draws small buttons for dense chrome', () => {
    render(<BrandSocialLinks links={LINKS} size="small" testId="row" />);
    expect(screen.getByTestId('row-X').className).toMatch(/sizeSmall/);
    expect(screen.getByTestId('row-X').querySelector('svg')?.getAttribute('class')).toMatch(/fontSizeSmall/);
  });

  it('drops a network it has no mark for, and a link the rules refuse', () => {
    render(
      <BrandSocialLinks
        links={[{ platform: 'MASTODON' as never, url: 'https://mastodon.social/@duncit', tooltip: '' }, { platform: 'YOUTUBE', url: 'https://example.com/x', tooltip: '' }, LINKS[0]]}
        testId="row"
      />
    );
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByTestId('row-X')).toBeInTheDocument();
  });

  it('renders nothing while loading or when every network is switched off', () => {
    const { container, rerender } = render(<BrandSocialLinks links={undefined} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<BrandSocialLinks links={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<BrandSocialLinks links={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('has a mark for every network, drawn as a decorative svg', () => {
    for (const platform of BRAND_SOCIAL_PLATFORMS) expect(BRAND_SOCIAL_ICONS[platform]).toBeTruthy();
    render(
      <BrandSocialLinks
        links={BRAND_SOCIAL_PLATFORMS.map((platform) => ({
          platform,
          url: {
            FACEBOOK: 'https://facebook.com/duncitapp',
            INSTAGRAM: 'https://instagram.com/duncit',
            YOUTUBE: 'https://youtube.com/@duncit',
            THREADS: 'https://threads.net/@duncit',
            X: 'https://x.com/duncit',
            SNAPCHAT: 'https://snapchat.com/add/duncit',
            LINKEDIN: 'https://linkedin.com/company/duncit',
            WHATSAPP: 'https://whatsapp.com/channel/duncit',
            TELEGRAM: 'https://t.me/duncit',
            PINTEREST: 'https://pinterest.com/duncit',
          }[platform],
          tooltip: '',
        }))}
        testId="all"
      />
    );
    for (const platform of BRAND_SOCIAL_PLATFORMS) {
      const svg = screen.getByTestId(`all-${platform}`).querySelector('svg');
      expect(svg, platform).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg?.querySelector('path')?.getAttribute('d')?.length, platform).toBeGreaterThan(10);
    }
  });
});
