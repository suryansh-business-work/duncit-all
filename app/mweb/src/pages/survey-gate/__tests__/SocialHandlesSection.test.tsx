import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { BrandSocialLink } from '@duncit/utils';
import SocialHandlesSection from '../SocialHandlesSection';

const brandLinks: BrandSocialLink[] = [
  { platform: 'YOUTUBE', url: 'https://youtube.com/@duncit', tooltip: '' },
  { platform: 'INSTAGRAM', url: 'https://instagram.com/duncit_app', tooltip: 'See our photos' },
];

describe('SocialHandlesSection', () => {
  it('draws nothing before the intro answers, or when there is no link at all', () => {
    const { container, rerender } = render(<SocialHandlesSection />);
    expect(container.firstChild).toBeNull();
    rerender(<SocialHandlesSection handles={{ website_url: '' }} brandLinks={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows Marketing’s profiles in display order, then the website, each opening in a new tab', () => {
    render(<SocialHandlesSection handles={{ website_url: 'https://duncit.com' }} brandLinks={brandLinks} />);
    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.getAttribute('data-testid'))).toEqual([
      'survey-gate-social-instagram',
      'survey-gate-social-youtube',
      'survey-gate-social-website_url',
    ]);
    expect(screen.getByRole('link', { name: 'Instagram (opens in a new tab)' })).toHaveAttribute('href', 'https://instagram.com/duncit_app');
    expect(screen.getByTestId('survey-gate-social-youtube')).toHaveAttribute('target', '_blank');
    expect(screen.getByTestId('survey-gate-social-youtube')).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByTestId('survey-gate-social-website_url')).toHaveAttribute('href', 'https://duncit.com');
    expect(screen.getByTestId('survey-gate-social-website_url')).toHaveTextContent('Duncit Website');
  });

  it('gives each profile its hover text: Marketing’s own, else “Follow Duncit on …”', async () => {
    render(<SocialHandlesSection brandLinks={brandLinks} />);
    fireEvent.mouseOver(screen.getByTestId('survey-gate-social-instagram'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('See our photos');
    expect(screen.getByTestId('survey-gate-social-instagram')).toHaveAccessibleDescription('See our photos');
    expect(screen.getByTestId('survey-gate-social-youtube')).toHaveAttribute('aria-label', 'YouTube (opens in a new tab)');
  });

  it('leaves out a profile that is not on its own network, and the old network fields of the intro', () => {
    render(
      <SocialHandlesSection
        handles={{ x_url: 'https://x.com/old', website_url: '' }}
        brandLinks={[{ platform: 'X', url: 'https://evil.example/duncit', tooltip: '' }, { platform: 'X' }]}
      />,
    );
    expect(screen.queryByRole('link')).toBeNull();
  });
});
